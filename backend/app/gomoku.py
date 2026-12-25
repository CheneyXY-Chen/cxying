"""Gomoku (Five in a Row) game logic – server authoritative."""
import json, time, uuid
from typing import Optional

BOARD_SIZE = 15
EMPTY = 0
BLACK = 1
WHITE = 2

DIRECTIONS = [(1, 0), (0, 1), (1, 1), (1, -1)]


def new_board() -> list[list[int]]:
    return [[EMPTY] * BOARD_SIZE for _ in range(BOARD_SIZE)]


def board_to_str(board: list[list[int]]) -> str:
    return json.dumps(board)


def str_to_board(s: str) -> list[list[int]]:
    return json.loads(s)


def check_win(board: list[list[int]], r: int, c: int, player: int) -> bool:
    for dr, dc in DIRECTIONS:
        count = 1
        for sign in (1, -1):
            nr, nc = r + dr * sign, c + dc * sign
            while 0 <= nr < BOARD_SIZE and 0 <= nc < BOARD_SIZE and board[nr][nc] == player:
                count += 1
                nr += dr * sign
                nc += dc * sign
        if count >= 5:
            return True
    return False


def create_room(player_name: str) -> dict:
    room_id = uuid.uuid4().hex[:8]
    state = {
        "board": board_to_str(new_board()),
        "current_player": BLACK,
        "players": json.dumps({"black": player_name, "white": None}),
        "status": "waiting",
        "winner": None,
        "move_count": 0,
        "created_at": time.time(),
    }
    return room_id, state


def join_room(state: dict, player_name: str) -> Optional[dict]:
    players = json.loads(state["players"])
    # Normalize: empty string from Redis means no player assigned
    if players.get("white") == "":
        players["white"] = None
    if players["black"] == player_name or players["white"] == player_name:
        return state
    if state["status"] != "waiting":
        return None
    if players["white"] is None:
        players["white"] = player_name
        state["players"] = json.dumps(players)
        state["status"] = "playing"
        return state
    return None


def make_move(state: dict, player_name: str, r: int, c: int) -> tuple[Optional[dict], Optional[str]]:
    # Normalize types from Redis (all values are strings with decode_responses=True)
    state["current_player"] = int(state.get("current_player", 1))
    state["move_count"] = int(state.get("move_count", 0))
    if state["status"] != "playing":
        return None, "game_not_active"
    players = json.loads(state["players"])
    current = state["current_player"]
    expected_name = players["black"] if current == BLACK else players["white"]
    if player_name != expected_name:
        return None, "not_your_turn"
    if not (0 <= r < BOARD_SIZE and 0 <= c < BOARD_SIZE):
        return None, "out_of_bounds"
    board = str_to_board(state["board"])
    if board[r][c] != EMPTY:
        return None, "cell_occupied"
    board[r][c] = current
    state["board"] = board_to_str(board)
    state["move_count"] = state.get("move_count", 0) + 1
    if check_win(board, r, c, current):
        state["status"] = "finished"
        state["winner"] = "black" if current == BLACK else "white"
        return state, "win"
    if state["move_count"] >= BOARD_SIZE * BOARD_SIZE:
        state["status"] = "finished"
        state["winner"] = "draw"
        return state, "draw"
    state["current_player"] = WHITE if current == BLACK else BLACK
    return state, "ok"
