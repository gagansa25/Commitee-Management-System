"""Add Razorpay Checkout fields to an existing MySQL database.

Run from the backend directory:

    python -m scripts.migrate_razorpay
"""

from sqlalchemy import text

from app.database import engine

NEW_COLUMNS = {
    "provider": "VARCHAR(30) NOT NULL DEFAULT 'manual'",
    "razorpay_order_id": "VARCHAR(120) NULL",
    "razorpay_payment_id": "VARCHAR(120) NULL",
    "razorpay_signature": "VARCHAR(500) NULL",
    "method_detail": "VARCHAR(80) NULL",
}

NEW_INDEXES = {
    "ux_payments_razorpay_order_id": "razorpay_order_id",
    "ux_payments_razorpay_payment_id": "razorpay_payment_id",
}

METHOD_CHECK = (
    "method IN ('upi','card','netbanking','wallet','cash','bank_transfer',"
    "'razorpay','administrative')"
)


def main() -> None:
    with engine.begin() as conn:
        columns = {
            row[0]
            for row in conn.execute(text("SHOW COLUMNS FROM payments")).all()
        }
        for name, definition in NEW_COLUMNS.items():
            if name not in columns:
                print(f"adding column payments.{name}")
                conn.execute(text(f"ALTER TABLE payments ADD COLUMN {name} {definition}"))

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
            print("replacing check constraint ck_payments_method")
            conn.execute(text("ALTER TABLE payments DROP CHECK ck_payments_method"))
        conn.execute(
            text(
                "ALTER TABLE payments ADD CONSTRAINT ck_payments_method "
                f"CHECK ({METHOD_CHECK})"
            )
        )

        index_names = {
            row[2]
            for row in conn.execute(text("SHOW INDEX FROM payments")).all()
        }
        for name, column in NEW_INDEXES.items():
            if name not in index_names:
                print(f"adding unique index {name}")
                conn.execute(
                    text(
                        f"ALTER TABLE payments ADD UNIQUE INDEX {name} ({column})"
                    )
                )

    print("Razorpay migration complete.")


if __name__ == "__main__":
    main()
