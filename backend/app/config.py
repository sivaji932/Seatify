import os
from dotenv import load_dotenv

load_dotenv()


def _normalize_database_url(raw_url: str) -> str:
    """Normalize Render/Heroku-style postgres:// URLs for SQLAlchemy + psycopg3."""
    if raw_url.startswith("postgres://"):
        return raw_url.replace("postgres://", "postgresql+psycopg://", 1)
    if raw_url.startswith("postgresql://") and "+psycopg" not in raw_url:
        return raw_url.replace("postgresql://", "postgresql+psycopg://", 1)
    return raw_url


DATABASE_URL = _normalize_database_url(
    os.getenv("DATABASE_URL", "postgresql+psycopg://postgres:sivaji1331@localhost:5432/seatify")
)
HOLD_TTL_SECONDS = int(os.getenv("HOLD_TTL_SECONDS", "120"))
SWEEP_INTERVAL_SECONDS = int(os.getenv("SWEEP_INTERVAL_SECONDS", "15"))
RESET_INTERVAL_HOURS = int(os.getenv("RESET_INTERVAL_HOURS", "6"))
RESET_MINUTE_UTC = int(os.getenv("RESET_MINUTE_UTC", "0"))
CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",")
    if origin.strip()
]
