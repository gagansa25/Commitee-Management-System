"""Set a user's password from the server console.

Usage (run from the backend directory):

    python -m scripts.set_password admin@example.org
    python -m scripts.set_password admin@example.org --activate

Omit --password to be prompted securely (recommended; keeps the password out
of shell history). --password is available for automation only.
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
    parser = argparse.ArgumentParser(description="Set a committee user's password.")
    parser.add_argument("email", help="Email address of the user")
    parser.add_argument(
        "--password",
        help="Password (avoid: visible in shell history). Omit for a secure prompt.",
    )
    parser.add_argument(
        "--activate",
        action="store_true",
        help="Also mark the account active.",
    )
    args = parser.parse_args()

    password = args.password
    if not password:
        password = getpass.getpass("New password: ")
        confirm = getpass.getpass("Confirm password: ")
        if password != confirm:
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
        if not user:
            print(f"No user found with email {email}.", file=sys.stderr)
            return 1
        user.password_hash = hash_password(password)
        if args.activate:
            user.is_active = True
        db.commit()
        print(f"Password updated for {user.email} ({user.role}).")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    sys.exit(main())
