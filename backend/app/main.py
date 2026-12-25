from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends
import asyncpg
from app.database import get_db, init_db
from app.routes import router as api_router
from app.ws_gomoku import router as gomoku_router

@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    yield

app = FastAPI(title="Backend API", lifespan=lifespan)

@app.get("/api/health")
async def health_check():
    return {"status": "ok"}

app.include_router(api_router, prefix="/api")
app.include_router(gomoku_router, prefix="/api")
