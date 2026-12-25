"""WebSocket endpoint for Gomoku rooms with JWT auth, Redis state, and AI bot."""
import json, os, asyncio
from typing import Dict
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Query
from redis.asyncio import Redis
from app.auth import decode_access_token
from app.gomoku import create_room, join_room, make_move, BOARD_SIZE, str_to_board, WHITE, BLACK
from app.gomoku_ai import ai_choose_move, AI_NAME

router = APIRouter()
REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6379")
ROOM_TTL = 3600
AI_JOIN_DELAY = 10  # seconds before AI auto-joins

_connections: Dict[str, Dict[str, WebSocket]] = {}
_ai_tasks: Dict[str, asyncio.Task] = {}


def _get_redis() -> Redis:
    return Redis.from_url(REDIS_URL, encoding="utf-8", decode_responses=True)


async def _save_room(redis: Redis, room_id: str, state: dict):
    # Convert all values to strings for Redis hset compatibility (decode_responses=True)
    clean_state = {}
    for k, v in state.items():
        if v is None:
            clean_state[k] = ""
        elif isinstance(v, (int, float)):
            clean_state[k] = str(v)
        else:
            clean_state[k] = v
    key = f"gomoku:{room_id}"
    await redis.hset(key, mapping=clean_state)
    await redis.expire(key, ROOM_TTL)


async def _load_room(redis: Redis, room_id: str) -> dict | None:
    key = f"gomoku:{room_id}"
    data = await redis.hgetall(key)
    if not data:
        return None
    # Normalize types from Redis (decode_responses=True makes everything str)
    if "current_player" in data:
        data["current_player"] = int(data["current_player"])
    if "move_count" in data:
        data["move_count"] = int(data["move_count"])
    if "winner" in data and data["winner"] == "":
        data["winner"] = None
    # Normalize players: empty string means no player assigned
    if "players" in data:
        players = json.loads(data["players"])
        if players.get("white") == "":
            players["white"] = None
        data["players"] = json.dumps(players)
    return data


async def _list_rooms(redis: Redis) -> list[dict]:
    keys = await redis.keys("gomoku:*")
    rooms = []
    for k in keys:
        data = await redis.hgetall(k)
        if data:
            players = json.loads(data.get("players", "{}"))
            rooms.append({
                "room_id": k.split(":")[1],
                "status": data.get("status"),
                "black": players.get("black"),
                "white": players.get("white"),
                "move_count": int(data.get("move_count", 0)),
            })
    return rooms


def _broadcast(room_id: str, msg: dict, exclude: str | None = None):
    conns = _connections.get(room_id, {})
    payload = json.dumps(msg)
    for uname, ws in list(conns.items()):
        if uname != exclude:
            try:
                asyncio.create_task(ws.send_text(payload))
            except Exception:
                pass


async def _ai_join_and_play(room_id: str, redis: Redis):
    """AI joins the room after delay if still waiting, then plays when it's AI's turn."""
    try:
        await asyncio.sleep(AI_JOIN_DELAY)
        state = await _load_room(redis, room_id)
        if not state or state["status"] != "waiting":
            return
        players = json.loads(state["players"])
        if players.get("white") is not None:
            return  # Real player already joined
        # AI joins as white
        players["white"] = AI_NAME
        state["players"] = json.dumps(players)
        state["status"] = "playing"
        await _save_room(redis, room_id, state)
        _broadcast(room_id, {
            "type": "player_joined",
            "username": AI_NAME,
            "players": players,
            "status": "playing",
            "is_ai": True,
        })
        # If AI is black (unlikely but handle), make first move
        if int(state["current_player"]) == BLACK and players["black"] == AI_NAME:
            await _do_ai_move(room_id, redis, state, BLACK)
    except asyncio.CancelledError:
        pass
    except Exception as e:
        print(f"[AI] Error in ai_join_and_play for {room_id}: {e}")


async def _do_ai_move(room_id: str, redis: Redis, state: dict, ai_color: int):
    """Execute an AI move and broadcast."""
    board = str_to_board(state["board"])
    r, c = ai_choose_move(board, ai_color)
    new_state, result = make_move(state, AI_NAME, r, c)
    if result in ("ok", "win", "draw"):
        state = new_state
        await _save_room(redis, room_id, state)
        _broadcast(room_id, {
            "type": "move",
            "r": r, "c": c,
            "player": ai_color,
            "current_player": int(state["current_player"]),
            "status": state["status"],
            "winner": state.get("winner"),
            "is_ai": True,
        })
    return state


@router.websocket("/ws/gomoku/{room_id}")
async def ws_gomoku(websocket: WebSocket, room_id: str, token: str = Query(None)):
    if not token:
        await websocket.close(code=4001, reason="missing_token")
        return
    payload = decode_access_token(token)
    if not payload or "sub" not in payload:
        await websocket.close(code=4001, reason="invalid_token")
        return
    username = payload["sub"]
    await websocket.accept()
    redis = _get_redis()
    ai_task = None
    try:
        state = await _load_room(redis, room_id)
        if state is None:
            rid, state = create_room(username)
            room_id = rid
            await _save_room(redis, room_id, state)
            # Schedule AI auto-join
            ai_task = asyncio.create_task(_ai_join_and_play(room_id, redis))
            _ai_tasks[room_id] = ai_task
        else:
            result = join_room(state, username)
            if result is None:
                await websocket.send_text(json.dumps({"type": "error", "message": "room_full_or_started"}))
                await websocket.close(code=4003)
                return
            state = result
            await _save_room(redis, room_id, state)
            # Cancel pending AI join if real player joined
            if room_id in _ai_tasks:
                _ai_tasks[room_id].cancel()
                del _ai_tasks[room_id]

        # Register connection
        if room_id not in _connections:
            _connections[room_id] = {}
        _connections[room_id][username] = websocket

        # Send initial state
        players = json.loads(state["players"])
        my_color = "black" if players["black"] == username else ("white" if players["white"] == username else "spectator")
        await websocket.send_text(json.dumps({
            "type": "init",
            "room_id": room_id,
            "board": json.loads(state["board"]),
            "current_player": int(state["current_player"]),
            "players": players,
            "status": state["status"],
            "winner": state.get("winner"),
            "my_color": my_color,
            "board_size": BOARD_SIZE,
        }))

        _broadcast(room_id, {"type": "player_joined", "username": username, "players": players, "status": state["status"]}, exclude=username)

        # Message loop
        while True:
            raw = await websocket.receive_text()
            try:
                msg = json.loads(raw)
            except json.JSONDecodeError:
                continue
            action = msg.get("action")
            if action == "move":
                r, c = msg.get("r"), msg.get("c")
                if r is None or c is None:
                    continue
                # Reload state from Redis to get latest status (e.g. after AI join)
                state = await _load_room(redis, room_id)
                if not state:
                    continue
                new_state, result = make_move(state, username, int(r), int(c))
                if result in ("ok", "win", "draw"):
                    state = new_state
                    await _save_room(redis, room_id, state)
                    _broadcast(room_id, {
                        "type": "move",
                        "r": int(r), "c": int(c),
                        "player": int(state["current_player"]) if result == "ok" else (1 if state["winner"] == "black" else 2),
                        "current_player": int(state["current_player"]),
                        "status": state["status"],
                        "winner": state.get("winner"),
                    })
                    # Check if next turn is AI
                    if state["status"] == "playing":
                        players = json.loads(state["players"])
                        current = int(state["current_player"])
                        current_name = players["black"] if current == BLACK else players["white"]
                        if current_name == AI_NAME:
                            await asyncio.sleep(0.5)  # Small delay for natural feel
                            state = await _do_ai_move(room_id, redis, state, current)
                else:
                    await websocket.send_text(json.dumps({"type": "error", "message": result}))
            elif action == "chat":
                text = (msg.get("text") or "")[:200]
                if text:
                    _broadcast(room_id, {"type": "chat", "username": username, "text": text})
            elif action == "restart":
                if state["status"] == "finished":
                    _, new_state = create_room(username)
                    players = json.loads(state["players"])
                    # Keep AI if it was playing
                    has_ai = AI_NAME in (players.get("black"), players.get("white"))
                    if has_ai:
                        new_state["players"] = json.dumps(players)
                        new_state["status"] = "playing"
                    else:
                        new_state["players"] = json.dumps(players)
                        new_state["status"] = "waiting"
                    state = new_state
                    await _save_room(redis, room_id, state)
                    _broadcast(room_id, {
                        "type": "restart",
                        "board": json.loads(state["board"]),
                        "current_player": int(state["current_player"]),
                        "status": state["status"],
                        "winner": None,
                    })
                    # If AI goes first after restart
                    if state["status"] == "playing":
                        players = json.loads(state["players"])
                        current = int(state["current_player"])
                        current_name = players["black"] if current == BLACK else players["white"]
                        if current_name == AI_NAME:
                            await asyncio.sleep(0.5)
                            state = await _do_ai_move(room_id, redis, state, current)
    except WebSocketDisconnect:
        pass
    finally:
        if room_id in _connections:
            _connections[room_id].pop(username, None)
            if not _connections[room_id]:
                del _connections[room_id]
                # Cancel AI task if room empty
                if room_id in _ai_tasks:
                    _ai_tasks[room_id].cancel()
                    del _ai_tasks[room_id]
        _broadcast(room_id, {"type": "player_left", "username": username})
        await redis.aclose()


@router.get("/gomoku/rooms")
async def list_rooms():
    redis = _get_redis()
    try:
        rooms = await _list_rooms(redis)
        return {"rooms": rooms}
    finally:
        await redis.aclose()
