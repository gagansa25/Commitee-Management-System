"""Copy the current database into a local SQLite file (backend/dev.db).

Use this once to move your existing MySQL data into the visible SQLite file:

    cd backend
    SOURCE_DATABASE_URL='mysql+pymysql://msb_user:msb_password@127.0.0.1:3306/maa_singha_bahini?charset=utf8mb4' \
      python -m scripts.migrate_to_sqlite

Then set ``DATABASE_URL=sqlite:///./dev.db`` in backend/.env.

The script creates the schema, clears the target tables, and copies every row
while preserving primary keys. It is safe to re-run. Never point the target at
a database you cannot afford to overwrite.
"""

from __future__ import annotations

import argparse
import os
import sys

from sqlalchemy import create_engine, select

from app.config import normalize_database_url
from app.database import Base
from app import models  # noqa: F401  (registers all tables on Base.metadata)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--source",
        default=os.getenv("SOURCE_DATABASE_URL", ""),
        help="Source SQLAlchemy URL (default: $SOURCE_DATABASE_URL)",
    )
    parser.add_argument(
        "--target",
        default=os.getenv("TARGET_DATABASE_URL", "sqlite:///./dev.db"),
        help="Target SQLAlchemy URL (default: sqlite:///./dev.db)",
    )
    args = parser.parse_args()

    if not args.source:
        print(
            "Missing --source (or SOURCE_DATABASE_URL). Example:\n"
            "  SOURCE_DATABASE_URL='mysql+pymysql://...' python -m scripts.migrate_to_sqlite",
            file=sys.stderr,
        )
        return 2

    source_url = normalize_database_url(args.source)
    target_url = normalize_database_url(args.target)

    if source_url == target_url:
        print("Source and target are the same database; nothing to do.")
        return 0

    source_engine = create_engine(source_url)
    target_engine = create_engine(
        target_url,
        connect_args={"check_same_thread": False} if target_url.startswith("sqlite") else {},
    )

    Base.metadata.create_all(bind=target_engine)

    tables = list(Base.metadata.sorted_tables)
    copied: dict[str, int] = {}

    with source_engine.connect() as source, target_engine.begin() as target:
        # Clear the target in reverse dependency order so re-runs are clean.
        for table in reversed(tables):
            target.execute(table.delete())

        for table in tables:
            rows = source.execute(select(table)).mappings().all()
            if rows:
                target.execute(table.insert(), [dict(row) for row in rows])
            copied[table.name] = len(rows)

    print(f"Source: {source_engine.url.render_as_string(hide_password=True)}")
    print(f"Target: {target_engine.url.render_as_string(hide_password=True)}")
    for name, count in copied.items():
        print(f"  {name:<16} {count:>5} row(s)")
    print("\nDone. Start the backend from backend/ and it will use dev.db.")
    print("List members with: python -m scripts.list_members")
    return 0


if __name__ == "__main__":
    sys.exit(main())
