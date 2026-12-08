from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base
from sqlalchemy.pool import NullPool, StaticPool

from app.config import settings

DATABASE_URL = settings.database_url

# On Vercel every function invocation is short-lived; NullPool avoids holding
# idle connections open between invocations. Use the provider's pooled
# connection string (Neon pooler, PlanetScale, etc.) in production.
engine_options: dict = {
    "pool_pre_ping": True,
    "echo": False,
}

if settings.is_sqlite:
    # SQLite is for local development only. It must not be used on Vercel,
    # where the filesystem is ephemeral and not shared between invocations.
    if DATABASE_URL.startswith("sqlite:///"):
        raw_path = DATABASE_URL.removeprefix("sqlite:///").split("?", 1)[0]
        if raw_path and raw_path != ":memory:":
            Path(raw_path).expanduser().resolve().parent.mkdir(parents=True, exist_ok=True)
    # FastAPI runs synchronous endpoints in a thread pool, so the same SQLite
    # connection can be touched from a different thread than the one that
    # opened it.
    engine_options["connect_args"] = {"check_same_thread": False}
    if ":memory:" in DATABASE_URL:
        engine_options["poolclass"] = StaticPool
elif settings.is_serverless:
    engine_options["poolclass"] = NullPool
else:
    engine_options["pool_recycle"] = 3600

engine = create_engine(DATABASE_URL, **engine_options)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)

Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
