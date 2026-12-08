
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base
from sqlalchemy.pool import NullPool

from app.config import settings

DATABASE_URL = settings.database_url

# On Vercel every function invocation is short-lived; NullPool avoids holding
# idle connections open between invocations. Use the provider's pooled
# connection string (Neon pooler, PlanetScale, etc.) in production.
engine_options: dict = {
    "pool_pre_ping": True,
    "echo": False,
}
if settings.is_serverless:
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
