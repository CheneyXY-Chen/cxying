from fastapi import APIRouter, Depends, HTTPException, Header
from typing import Optional
import asyncpg

from app.database import get_db
from app.auth import (
    hash_password, verify_password, create_access_token,
    decode_access_token, generate_captcha, verify_captcha,
)

router = APIRouter()


# ── Auth dependency ──────────────────────────────────────────────
async def get_current_user(authorization: Optional[str] = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid token")
    token = authorization.split(" ", 1)[1]
    payload = decode_access_token(token)
    if not payload or "sub" not in payload:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    return {"username": payload["sub"], "user_id": payload.get("uid")}


# ── Captcha ──────────────────────────────────────────────────────
@router.get("/captcha")
async def get_captcha():
    return generate_captcha()


# ── Register ─────────────────────────────────────────────────────
@router.post("/auth/register")
async def register(payload: dict, db: asyncpg.Connection = Depends(get_db)):
    username = (payload.get("username") or "").strip()
    password = payload.get("password") or ""
    captcha_id = payload.get("captcha_id") or ""
    captcha_answer = payload.get("captcha_answer") or ""

    if not username or len(username) < 3:
        raise HTTPException(status_code=400, detail="Username must be at least 3 characters")
    if len(password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    if not verify_captcha(captcha_id, captcha_answer):
        raise HTTPException(status_code=400, detail="Invalid or expired captcha")

    existing = await db.fetchrow("SELECT id FROM users WHERE username = $1", username)
    if existing:
        raise HTTPException(status_code=409, detail="Username already exists")

    pw_hash = hash_password(password)
    row = await db.fetchrow(
        "INSERT INTO users (username, password_hash) VALUES ($1, $2) RETURNING id, username, created_at",
        username, pw_hash,
    )
    return {"id": row["id"], "username": row["username"], "created_at": str(row["created_at"])}


# ── Login ────────────────────────────────────────────────────────
@router.post("/auth/login")
async def login(payload: dict, db: asyncpg.Connection = Depends(get_db)):
    username = (payload.get("username") or "").strip()
    password = payload.get("password") or ""

    user = await db.fetchrow("SELECT id, username, password_hash FROM users WHERE username = $1", username)
    if not user or not verify_password(password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid username or password")

    token = create_access_token({"sub": user["username"], "uid": user["id"]})
    return {"access_token": token, "token_type": "bearer", "username": user["username"]}


# ── Me ───────────────────────────────────────────────────────────
@router.get("/auth/me")
async def me(current_user: dict = Depends(get_current_user)):
    return {"username": current_user["username"], "user_id": current_user["user_id"]}


# ── Items (protected) ────────────────────────────────────────────
@router.get("/items")
async def list_items(
    db: asyncpg.Connection = Depends(get_db),
    _current_user: dict = Depends(get_current_user),
):
    rows = await db.fetch("SELECT id, name, description, created_at FROM items ORDER BY id DESC")
    return [{"id": r["id"], "name": r["name"], "description": r["description"], "created_at": str(r["created_at"])} for r in rows]


@router.post("/items")
async def create_item(
    payload: dict,
    db: asyncpg.Connection = Depends(get_db),
    _current_user: dict = Depends(get_current_user),
):
    name = payload.get("name")
    if not name:
        raise HTTPException(status_code=400, detail="name is required")
    desc = payload.get("description", "")
    row = await db.fetchrow(
        "INSERT INTO items (name, description) VALUES ($1, $2) RETURNING id, name, description, created_at",
        name, desc,
    )
    return {"id": row["id"], "name": row["name"], "description": row["description"], "created_at": str(row["created_at"])}


@router.delete("/items/{item_id}")
async def delete_item(
    item_id: int,
    db: asyncpg.Connection = Depends(get_db),
    _current_user: dict = Depends(get_current_user),
):
    result = await db.execute("DELETE FROM items WHERE id = $1", item_id)
    if result == "DELETE 0":
        raise HTTPException(status_code=404, detail="item not found")
    return {"deleted": item_id}
