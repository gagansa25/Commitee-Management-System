"""Create or promote an administrator from the console.

Usage (run from the backend directory):

    python -m scripts.create_admin gagansa.2005@gmail.com
    python -m scripts.create_admin gagansa.2005@gmail.com --name "Gagan Sa"
    python -m scripts.create_admin someone@example.org --password 'Secret@123'

Omit --password to be prompted securely. Point it at any database by setting
DATABASE_URL in the environment, e.g. the Neon production URL:

    DATABASE_URL='postgresql://...' python -m scripts.create_admin ...
"""

from __future__ import annotations

import argparse
import getpass
import sys

from sqlalchemy import select

from app.database import SessionLocal
from app.models import User
from app.security import hash_password


def validate(password: str) -> str | None:
    if len(password) < 8:
        return "Password must be at least 8 characters."
    if not any(char.isalpha() for char in password):
        return "Password must contain at least one letter."
    if not any(char.isdigit() for char in password):
        return "Password must contain at least one number."
    return None


def main() -> int:
    parser = argparse.ArgumentParser(description="Create or promote a committee administrator.")
    parser.add_argument("email", help="Email address of the administrator")
    parser.add_argument("--password", help="Password (omit for a secure prompt)")
    parser.add_argument("--name", default="", help="Display name (defaults to the email)")
    parser.add_argument(
        "--demote-other-admins",
        action="store_true",
        help="Downgrade every other admin account to 'treasurer'.",
    )
    args = parser.parse_args()

    password = args.password
    if not password:
        password = getpass.getpass("Password: ")
        if password != getpass.getpass("Confirm password: "):
            print("Passwords do not match.", file=sys.stderr)
            return 1

    problem = validate(password)
    if problem:
        print(problem, file=sys.stderr)
        return 1

    email = args.email.lower().strip()
    db = SessionLocal()
    try:
        user = db.scalar(select(User).where(User.email == email))
        action = "updated"
        if user is None:
            user = User(
                email=email,
                password_hash=hash_password(password),
                full_name=args.name.strip() or email,
                role="admin",
                is_active=True,
            )
            db.add(user)
            action = "created"
        else:
            user.password_hash = hash_password(password)
            user.role = "admin"
            user.is_active = True
            if args.name.strip():
                user.full_name = args.name.strip()

        if args.demote_other_admins:
            for other in db.scalars(
                select(User).where(User.role == "admin", User.email != email)
            ).all():
                other.role = "treasurer"
                print(f"Demoted {other.email} to treasurer.")

        db.commit()
        db.refresh(user)
        print(f"Admin {action}: {user.email} (id={user.id}, role={user.role}, active={user.is_active})")
        return 0
    except Exception as exc:  # pragma: no cover - console helper
        db.rollback()
        print(f"Failed: {exc}", file=sys.stderr)
        return 1
    finally:
        db.close()


if __name__ == "__main__":
    sys.exit(main())
