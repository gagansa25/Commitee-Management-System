"""Idempotent database setup and optional demo data.

Usage:
    python -m app.seed          # creates tables and the first administrator
    python -m app.seed --demo   # also adds realistic sample committee data
"""

import argparse
from calendar import monthrange
from datetime import date, datetime, timedelta
from decimal import Decimal

from sqlalchemy import select

from .bootstrap import ensure_initial_admin
from .config import settings
from .database import Base, SessionLocal, engine
from .models import Contribution, Event, Expense, Member, Payment, User
from .security import hash_password
from .services.contributions import due_date_for
from .timeutils import local_today


def previous_months(count: int) -> list[tuple[int, int]]:
    today = local_today()
    result = []
    year, month = today.year, today.month
    for _ in range(count):
        result.append((year, month))
        month -= 1
        if month == 0:
            month = 12
            year -= 1
    return list(reversed(result))


def create_user_with_member(
    db,
    *,
    email: str,
    password: str,
    full_name: str,
    phone: str,
    role: str,
    join_date: date,
    address: str,
) -> tuple[User, Member] | None:
    existing = db.scalar(select(User).where(User.email == email))
    if existing:
        return None
    user = User(
        email=email,
        password_hash=hash_password(password),
        full_name=full_name,
        role=role,
        is_active=True,
    )
    db.add(user)
    db.flush()
    member = Member(
        user_id=user.id,
        member_code=f"MSB-{join_date.year}-{user.id:05d}",
        full_name=full_name,
        phone=phone,
        address=address,
        join_date=join_date,
        status="active",
        monthly_contribution=settings.monthly_contribution,
    )
    db.add(member)
    db.flush()
    return user, member


def seed_demo() -> None:
    Base.metadata.create_all(bind=engine)
    ensure_initial_admin()
    db = SessionLocal()
    try:
        staff = create_user_with_member(
            db,
            email="treasurer@maasinghabahini.org",
            password="Treasurer@2026",
            full_name="Susmita Pradhan",
            phone="+919876543210",
            role="treasurer",
            join_date=local_today().replace(day=1),
            address="Dulhapali, Bargarh, Odisha",
        )
        treasurer = db.scalar(select(User).where(User.email == "treasurer@maasinghabahini.org"))

        names = [
            ("Ramesh Sahu", "ramesh@example.com", "+919811110001", "Dulhapali"),
            ("Sunita Behera", "sunita@example.com", "+919811110002", "Dulhapali"),
            ("Prakash Panigrahi", "prakash@example.com", "+919811110003", "Khuntpali"),
            ("Mamata Nayak", "mamata@example.com", "+919811110004", "Dulhapali"),
            ("Bikash Bhoi", "bikash@example.com", "+919811110005", "Sohela"),
            ("Jyoti Pradhan", "jyoti@example.com", "+919811110006", "Dulhapali"),
            ("Ajay Barik", "ajay@example.com", "+919811110007", "Bargarh"),
            ("Lipsa Das", "lipsa@example.com", "+919811110008", "Dulhapali"),
            ("Sanjay Kumbhar", "sanjay@example.com", "+919811110009", "Khuntpali"),
            ("Rina Mishra", "rina@example.com", "+919811110010", "Dulhapali"),
            ("Deepak Sahu", "deepak@example.com", "+919811110011", "Sohela"),
            ("Puja Sethi", "puja@example.com", "+919811110012", "Dulhapali"),
        ]
        months = previous_months(8)
        first_year, first_month = months[0]
        join_date = date(first_year, first_month, 1)
        created_members: list[Member] = []
        for index, (name, email, phone, village) in enumerate(names):
            created = create_user_with_member(
                db,
                email=email,
                password="Member@2026",
                full_name=name,
                phone=phone,
                role="member",
                join_date=join_date,
                address=f"{village}, Dulhapali, Odisha",
            )
            if created:
                created_members.append(created[1])

        all_members = db.scalars(select(Member).order_by(Member.id)).all()
        paid_by = treasurer
        for member_index, member in enumerate(all_members):
            for month_index, (year, month) in enumerate(months):
                if date(year, month, monthrange(year, month)[1]) < member.join_date:
                    continue
                existing = db.scalar(
                    select(Contribution).where(
                        Contribution.member_id == member.id,
                        Contribution.year == year,
                        Contribution.month == month,
                    )
                )
                if existing:
                    continue
                contribution = Contribution(
                    member_id=member.id,
                    year=year,
                    month=month,
                    amount_due=settings.monthly_contribution,
                    due_date=due_date_for(year, month),
                    status="pending",
                )
                db.add(contribution)
                db.flush()
                is_current = (year, month) == months[-1]
                should_pay = not (
                    (is_current and member_index % 4 == 0)
                    or (month_index == 3 and member_index % 7 == 0)
                )
                if should_pay:
                    paid_at = datetime(year, month, min(6 + member_index % 4, 28), 11, 30)
                    contribution.status = "paid"
                    contribution.paid_at = paid_at
                    db.add(
                        Payment(
                            member_id=member.id,
                            contribution_id=contribution.id,
                            amount=settings.monthly_contribution,
                            method="upi" if member_index % 3 else "cash",
                            transaction_id=(
                                None
                                if member_index % 3 == 0
                                else f"UPI-{year}{month:02d}-{member.id:03d}"
                            ),
                            status="verified",
                            submitted_at=paid_at - timedelta(hours=2),
                            verified_at=paid_at,
                            verified_by=paid_by.id if paid_by else None,
                            notes="Demo verified contribution",
                        )
                    )

        # Leave one pending submission in the treasurer's verification queue.
        pending_member = all_members[4] if len(all_members) > 4 else all_members[0]
        current_year, current_month = months[-1]
        pending_contribution = db.scalar(
            select(Contribution).where(
                Contribution.member_id == pending_member.id,
                Contribution.year == current_year,
                Contribution.month == current_month,
            )
        )
        if pending_contribution and pending_contribution.status == "pending":
            has_pending = db.scalar(
                select(Payment.id).where(
                    Payment.contribution_id == pending_contribution.id,
                    Payment.status == "pending",
                )
            )
            if not has_pending:
                db.add(
                    Payment(
                        member_id=pending_member.id,
                        contribution_id=pending_contribution.id,
                        amount=settings.monthly_contribution,
                        method="upi",
                        transaction_id=f"UPI-DEMO-{pending_contribution.id:04d}",
                        status="pending",
                        notes="Demo payment awaiting verification",
                    )
                )

        if not db.scalar(select(Expense.id).limit(1)):
            expense_rows = [
                ("Durga Puja cultural programme", "Events", "1800.00", 18),
                ("Community hall rent", "Venue", "1200.00", 15),
                ("Refreshments and prasad", "Refreshments", "850.00", 12),
                ("Sound system hire", "Equipment", "600.00", 8),
                ("Printing and stationery", "Administration", "340.00", 4),
                ("Tree plantation drive", "Community", "500.00", 1),
            ]
            for title, category, amount, days_ago in expense_rows:
                db.add(
                    Expense(
                        title=title,
                        category=category,
                        amount=Decimal(amount),
                        expense_date=local_today() - timedelta(days=days_ago),
                        description="Recorded demo committee expense.",
                        recorded_by=treasurer.id if treasurer else None,
                    )
                )

        if not db.scalar(select(Event.id).limit(1)):
            admin = db.scalar(select(User).where(User.role == "admin"))
            db.add_all(
                [
                    Event(
                        title="Monthly Community Meeting",
                        title_or="ମାସିକ ସମୁଦାୟ ସଭା",
                        description=(
                            "Review of monthly contributions, expenses, and upcoming "
                            "committee activities. All members are invited."
                        ),
                        description_or=(
                            "ମାସିକ ଚାନ୍ଦା, ଖର୍ଚ୍ଚ ଏବଂ ଆସନ୍ତା କାର୍ଯ୍ୟକ୍ରମର ସମୀକ୍ଷା। "
                            "ସମସ୍ତ ସଦସ୍ୟଙ୍କୁ ନିମନ୍ତ୍ରଣ କରାଯାଉଛି।"
                        ),
                        event_date=local_today() + timedelta(days=18),
                        location="Community Hall, Dulhapali",
                        budget=Decimal("500.00"),
                        is_published=True,
                        created_by=admin.id if admin else None,
                    ),
                    Event(
                        title="Maa Singha Bahini Annual Puja",
                        title_or="ମା’ ସିଂହ ବାହିନୀ ବାର୍ଷିକ ପୂଜା",
                        description=(
                            "Annual devotional gathering with cultural performances, "
                            "community feast, and felicitation of senior members."
                        ),
                        description_or=(
                            "ସାଂସ୍କୃତିକ କାର୍ଯ୍ୟକ୍ରମ, ସାମୂହିକ ଭୋଜନ ଏବଂ ବରିଷ୍ଠ ସଦସ୍ୟଙ୍କ "
                            "ସମ୍ମାନ ସହ ବାର୍ଷିକ ପୂଜା।"
                        ),
                        event_date=local_today() + timedelta(days=52),
                        location="Maa Singha Bahini Mandap, Dulhapali",
                        budget=Decimal("6000.00"),
                        is_published=True,
                        created_by=admin.id if admin else None,
                    ),
                ]
            )

        db.commit()
        print("Demo data ready.")
        print(
            f"Admin:     {settings.seed_admin_email} / "
            f"{settings.seed_admin_password} (from environment)"
        )
        print("Treasurer: treasurer@maasinghabahini.org / Treasurer@2026")
        print("Members:   ramesh@example.com / Member@2026 (and 11 more sample members)")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def main() -> None:
    parser = argparse.ArgumentParser(description="Prepare the committee database.")
    parser.add_argument("--demo", action="store_true", help="Insert sample committee data.")
    args = parser.parse_args()
    Base.metadata.create_all(bind=engine)
    ensure_initial_admin()
    if args.demo:
        seed_demo()
    else:
        print("Database tables and initial administrator are ready.")


if __name__ == "__main__":
    main()
