from datetime import datetime
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..models import Expense, FundEntry, Payment
from ..schemas import MonthlyTotal
from ..timeutils import local_today


def month_sequence(count: int = 6) -> list[tuple[int, int]]:
    """Return the last ``count`` (year, month) pairs ending at the current month."""
    today = local_today()
    months: list[tuple[int, int]] = []
    for offset in range(count - 1, -1, -1):
        month = today.month - offset
        year = today.year
        while month <= 0:
            month += 12
            year -= 1
        months.append((year, month))
    return months


def get_financial_totals(db: Session) -> dict[str, Decimal]:
    """Compute live committee totals from verified payments, fund entries, and expenses."""
    verified_payments_total = Decimal(
        db.scalar(
            select(func.coalesce(func.sum(Payment.amount), 0)).where(
                Payment.status == "verified"
            )
        )
        or 0
    )
    manual_funds_total = Decimal(
        db.scalar(select(func.coalesce(func.sum(FundEntry.amount), 0))) or 0
    )
    total_expenses = Decimal(
        db.scalar(select(func.coalesce(func.sum(Expense.amount), 0))) or 0
    )
    total_income = verified_payments_total + manual_funds_total
    return {
        "verified_payments_total": verified_payments_total,
        "manual_funds_total": manual_funds_total,
        "total_income": total_income,
        "total_expenses": total_expenses,
        "available_balance": total_income - total_expenses,
    }


def get_monthly_trend(db: Session, count: int = 6) -> list[MonthlyTotal]:
    """Aggregate monthly income (verified payments + fund entries) and expenses."""
    trend: list[MonthlyTotal] = []
    for year, month in month_sequence(count):
        start = datetime(year, month, 1)
        next_month = month + 1
        next_year = year
        if next_month > 12:
            next_month = 1
            next_year += 1
        end = datetime(next_year, next_month, 1)

        payment_income = Decimal(
            db.scalar(
                select(func.coalesce(func.sum(Payment.amount), 0)).where(
                    Payment.status == "verified",
                    Payment.verified_at >= start,
                    Payment.verified_at < end,
                )
            )
            or 0
        )
        fund_income = Decimal(
            db.scalar(
                select(func.coalesce(func.sum(FundEntry.amount), 0)).where(
                    FundEntry.entry_date >= start.date(),
                    FundEntry.entry_date < end.date(),
                )
            )
            or 0
        )
        expense = Decimal(
            db.scalar(
                select(func.coalesce(func.sum(Expense.amount), 0)).where(
                    Expense.expense_date >= start.date(),
                    Expense.expense_date < end.date(),
                )
            )
            or 0
        )
        trend.append(
            MonthlyTotal(
                label=start.strftime("%b %Y"),
                year=year,
                month=month,
                income=payment_income + fund_income,
                expenses=expense,
            )
        )
    return trend
