"""Create the schema and the first administrator against a target database.

Use this once against the production database (Neon, managed MySQL, etc.):

    cd backend
    DATABASE_URL='postgresql+psycopg://...' \
    SEED_ADMIN_EMAIL='admin@example.org' \
    SEED_ADMIN_PASSWORD='...' \
    python -m scripts.init_db

Safe to re-run: create_all skips existing tables and the bootstrap only
creates an admin when none exists.
"""

from __future__ import annotations

import sys

from sqlalchemy import text

from app.bootstrap import ensure_current_month, ensure_initial_admin
from app.database import Base, SessionLocal, engine


def main() -> int:
    print(f"Target database: {engine.url.render_as_string(hide_password=True)}")
    Base.metadata.create_all(bind=engine)
    print("Schema ready.")

    ensure_initial_admin()
    ensure_current_month()

    db = SessionLocal()
    try:
        users = db.execute(text("SELECT COUNT(*) FROM users")).scalar() or 0
        members = db.execute(text("SELECT COUNT(*) FROM members")).scalar() or 0
        contributions = db.execute(text("SELECT COUNT(*) FROM contributions")).scalar() or 0
    finally:
        db.close()

    print(
        f"Users: {users} | Members: {members} | Contributions: {contributions}"
    )
    print("Done. Sign in with SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
