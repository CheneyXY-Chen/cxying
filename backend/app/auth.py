import io
import base64
import random
import string
import uuid
from datetime import datetime, timedelta
from typing import Optional

from passlib.context import CryptContext
from jose import jwt, JWTError
from PIL import Image, ImageDraw, ImageFont

SECRET_KEY = "projects-auth-secret-key-change-in-production"
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 1440  # 24 hours

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# In-memory captcha store: {captcha_id: {"answer": str, "expires": datetime}}
_captcha_store: dict = {}


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain: str, hashed: str) -> bool:
    return pwd_context.verify(plain, hashed)


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    expire = datetime.utcnow() + (expires_delta or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES))
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


def decode_access_token(token: str) -> Optional[dict]:
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        return payload
    except JWTError:
        return None


def generate_captcha() -> dict:
    """Generate a math captcha image, return {captcha_id, image_base64}."""
    captcha_id = str(uuid.uuid4())
    operators = ["+", "-", "*"]
    op = random.choice(operators)
    if op == "+":
        a, b = random.randint(1, 20), random.randint(1, 20)
        answer = str(a + b)
    elif op == "-":
        a, b = random.randint(10, 30), random.randint(1, 9)
        answer = str(a - b)
    else:
        a, b = random.randint(2, 9), random.randint(2, 9)
        answer = str(a * b)

    text = f"{a} {op} {b} = ?"

    # Create image
    width, height = 160, 50
    img = Image.new("RGB", (width, height), color=(30, 30, 60))
    draw = ImageDraw.Draw(img)

    # Draw noise lines
    for _ in range(6):
        x1, y1 = random.randint(0, width), random.randint(0, height)
        x2, y2 = random.randint(0, width), random.randint(0, height)
        c = tuple(random.randint(80, 180) for _ in range(3))
        draw.line([(x1, y1), (x2, y2)], fill=c, width=1)

    # Draw noise dots
    for _ in range(80):
        x, y = random.randint(0, width - 1), random.randint(0, height - 1)
        c = tuple(random.randint(100, 200) for _ in range(3))
        draw.point((x, y), fill=c)

    # Draw text with slight offset variation
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 28)
    except (IOError, OSError):
        font = ImageFont.load_default()

    bbox = draw.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    tx = (width - tw) // 2 + random.randint(-3, 3)
    ty = (height - th) // 2 + random.randint(-3, 3)

    colors = [(0, 200, 255), (0, 255, 180), (255, 200, 0), (200, 100, 255)]
    draw.text((tx, ty), text, fill=random.choice(colors), font=font)

    buf = io.BytesIO()
    img.save(buf, format="PNG")
    image_base64 = base64.b64encode(buf.getvalue()).decode("utf-8")

    # Store with 5-minute expiry
    _captcha_store[captcha_id] = {
        "answer": answer,
        "expires": datetime.utcnow() + timedelta(minutes=5),
    }

    # Cleanup expired entries periodically
    now = datetime.utcnow()
    expired_keys = [k for k, v in _captcha_store.items() if v["expires"] < now]
    for k in expired_keys:
        del _captcha_store[k]

    return {"captcha_id": captcha_id, "image_base64": image_base64}


def verify_captcha(captcha_id: str, answer: str) -> bool:
    entry = _captcha_store.pop(captcha_id, None)
    if not entry:
        return False
    if datetime.utcnow() > entry["expires"]:
        return False
    return entry["answer"].strip() == answer.strip()
