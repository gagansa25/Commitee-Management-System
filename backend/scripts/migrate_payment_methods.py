"""Allow the ``administrative`` payment method on an existing database.

New databases get the updated check constraint from ``app.models``. Existing
SQLite, MySQL, and PostgreSQL databases keep their old constraint until this
one-off migration is applied.

Run from the backend directory:

    python -m scripts.migrate_payment_methods
"""

from __future__ import annotations

import sqlite3
from pathlib import Path

from sqlalchemy import text

from app.config import settings
from app.database import engine

METHOD_CHECK = (
    "method IN ('upi','card','netbanking','wallet','cash','bank_transfer',"
    "'razorpay','administrative')"
)

PAYMENT_COLUMNS = (
    "id, member_id, contribution_id, amount, method, provider, transaction_id, "
    "razorpay_order_id, razorpay_payment_id, razorpay_signature, method_detail, "
    "screenshot_url, status, notes, rejection_reason, submitted_at, verified_by, "
    "verified_at, created_at"
)

SQLITE_REBUILD = f"""
BEGIN;

CREATE TABLE payments_new (
    id INTEGER NOT NULL,
    member_id INTEGER NOT NULL,
    contribution_id INTEGER NOT NULL,
    amount NUMERIC(12, 2) NOT NULL,
    method VARCHAR(20) NOT NULL,
    provider VARCHAR(30) DEFAULT 'manual' NOT NULL,
    transaction_id VARCHAR(120),
    razorpay_order_id VARCHAR(120),
    razorpay_payment_id VARCHAR(120),
    razorpay_signature VARCHAR(500),
    method_detail VARCHAR(80),
    screenshot_url VARCHAR(500),
    status VARCHAR(20) NOT NULL,
    notes VARCHAR(500),
    rejection_reason VARCHAR(500),
    submitted_at DATETIME NOT NULL,
    verified_by INTEGER,
    verified_at DATETIME,
    created_at DATETIME NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT ck_payments_amount CHECK (amount > 0),
    CONSTRAINT ck_payments_method CHECK ({METHOD_CHECK}),
    CONSTRAINT ck_payments_status CHECK (status IN ('pending','verified','rejected')),
    FOREIGN KEY (member_id) REFERENCES members (id) ON DELETE CASCADE,
    FOREIGN KEY (contribution_id) REFERENCES contributions (id) ON DELETE RESTRICT,
    FOREIGN KEY (verified_by) REFERENCES users (id) ON DELETE SET NULL
);

INSERT INTO payments_new ({PAYMENT_COLUMNS})
SELECT {PAYMENT_COLUMNS} FROM payments;

DROP TABLE payments;

ALTER TABLE payments_new RENAME TO payments;

CREATE INDEX ix_payments_contribution_id ON payments (contribution_id);
CREATE INDEX ix_payments_member_id ON payments (member_id);
CREATE UNIQUE INDEX ix_payments_razorpay_payment_id ON payments (razorpay_payment_id);
CREATE INDEX ix_payments_status_submitted ON payments (status, submitted_at);
CREATE UNIQUE INDEX ix_payments_razorpay_order_id ON payments (razorpay_order_id);
CREATE UNIQUE INDEX ix_payments_transaction_id ON payments (transaction_id);

COMMIT;
"""


def _sqlite_database_path() -> Path | None:
    url = settings.database_url
    if not url.startswith("sqlite:///"):
        return None
    path = url.removeprefix("sqlite:///").split("?", 1)[0]
    if not path or path == ":memory:":
        return None
    return Path(path).expanduser().resolve()


def _migrate_sqlite() -> None:
    path = _sqlite_database_path()
    if not path or not path.exists():
        print("No SQLite database file found; nothing to migrate.")
        return

    connection = sqlite3.connect(path)
    try:
        row = connection.execute(
            "SELECT sql FROM sqlite_master WHERE type='table' AND name='payments'"
        ).fetchone()
        if not row:
            print("The payments table does not exist yet; nothing to migrate.")
            return
        if "'administrative'" in (row[0] or ""):
            print("The payments table already supports the administrative method.")
            return

        connection.execute("PRAGMA foreign_keys=OFF")
        connection.executescript(SQLITE_REBUILD)
        connection.execute("PRAGMA foreign_keys=ON")
        print(f"SQLite payments table migrated: {path}")
    finally:
        connection.close()


def _migrate_mysql() -> None:
    with engine.begin() as conn:
        checks = set(
            conn.execute(
                text(
                    """
                    SELECT CONSTRAINT_NAME
                    FROM information_schema.TABLE_CONSTRAINTS
                    WHERE TABLE_SCHEMA = DATABASE()
                      AND TABLE_NAME = 'payments'
                      AND CONSTRAINT_TYPE = 'CHECK'
                    """
                )
            ).scalars()
        )
        if "ck_payments_method" in checks:
            conn.execute(text("ALTER TABLE payments DROP CHECK ck_payments_method"))
        conn.execute(
            text(
                "ALTER TABLE payments ADD CONSTRAINT ck_payments_method "
                f"CHECK ({METHOD_CHECK})"
            )
        )
    print("MySQL payments method constraint updated.")


def _migrate_postgres() -> None:
    with engine.begin() as conn:
        conn.execute(
            text("ALTER TABLE payments DROP CONSTRAINT IF EXISTS ck_payments_method")
        )
        conn.execute(
            text(
                "ALTER TABLE payments ADD CONSTRAINT ck_payments_method "
                f"CHECK ({METHOD_CHECK})"
            )
        )
    print("PostgreSQL payments method constraint updated.")


def main() -> None:
    dialect = engine.dialect.name
    if dialect == "sqlite":
        _migrate_sqlite()
    elif dialect in ("mysql", "mariadb"):
        _migrate_mysql()
    elif dialect in ("postgresql", "postgres"):
        _migrate_postgres()
    else:
        print(f"Unsupported database dialect: {dialect}")
        return
    print("Payment method migration complete.")


if __name__ == "__main__":
    main()
