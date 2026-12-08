"""List members and users so you can see who has registered.

Run from the backend directory:

    python -m scripts.list_members

It reads whatever DATABASE_URL is configured (SQLite dev.db by default).
"""

from __future__ import annotations

import sys

from sqlalchemy import select

from app.database import SessionLocal, engine
from app.models import Member, User


def main() -> int:
    print(f"Database: {engine.url.render_as_string(hide_password=True)}\n")

    db = SessionLocal()
    try:
        members = db.scalars(
            select(Member).order_by(Member.created_at.desc(), Member.id.desc())
        ).all()
        users = db.scalars(select(User).order_by(User.id)).all()

        counts: dict[str, int] = {}
        for member in members:
            counts[member.status] = counts.get(member.status, 0) + 1

        print(f"Members: {len(members)}")
        for status in ("pending", "active", "inactive"):
            if counts.get(status):
                print(f"  {status:<9} {counts[status]}")
        print()

        if members:
            print(
                f"{'CODE':<18} {'NAME':<22} {'EMAIL':<30} {'STATUS':<10} {'JOINED':<12}"
            )
            print("-" * 96)
            for member in members:
                email = member.user.email if member.user else "(no login)"
                joined = member.join_date.isoformat() if member.join_date else "-"
                print(
                    f"{member.member_code:<18} {member.full_name[:22]:<22} "
                    f"{email[:30]:<30} {member.status:<10} {joined:<12}"
                )

        staff = [user for user in users if user.role in ("admin", "treasurer")]
        if staff:
            print("\nStaff accounts:")
            for user in staff:
                state = "active" if user.is_active else "disabled"
                print(f"  {user.role:<9} {user.email:<30} {state}")

        member_user_ids = {member.user_id for member in members}
        orphan_users = [
            user
            for user in users
            if user.role == "member" and user.id not in member_user_ids
        ]
        if orphan_users:
            print("\nMember logins without a member record:")
            for user in orphan_users:
                print(f"  {user.email}")
    finally:
        db.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
