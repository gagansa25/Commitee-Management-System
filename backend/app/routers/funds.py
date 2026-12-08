from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from ..database import get_db
from ..deps import require_admin, require_staff
from ..models import FundEntry, User
from ..schemas import (
    BalanceAdjustCreate,
    BalanceAdjustOut,
    FundAddCreate,
    FundEntryOut,
    FundLedgerOut,
    MessageResponse,
)
from ..services.audit import record_audit
from ..services.finance import get_financial_totals
from ..timeutils import local_today

router = APIRouter(prefix="/funds", tags=["Funds & Balance"])


def _entry_out(entry: FundEntry) -> FundEntryOut:
    return FundEntryOut(
        id=entry.id,
        title=entry.title,
        category=entry.category,
        entry_type=entry.entry_type,  # type: ignore[arg-type]
        amount=entry.amount,
        entry_date=entry.entry_date,
        notes=entry.notes,
        recorded_by=entry.recorded_by,
        recorded_by_name=entry.recorder.full_name if entry.recorder else None,
        created_at=entry.created_at,
    )


@router.get("", response_model=FundLedgerOut)
def get_funds(
    limit: int = Query(default=200, ge=1, le=1000),
    _: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    totals = get_financial_totals(db)
    entries = (
        db.scalars(
            select(FundEntry)
            .options(joinedload(FundEntry.recorder))
            .order_by(FundEntry.entry_date.desc(), FundEntry.id.desc())
            .limit(limit)
        )
        .unique()
        .all()
    )
    return FundLedgerOut(
        verified_payments_total=totals["verified_payments_total"],
        manual_funds_total=totals["manual_funds_total"],
        total_income=totals["total_income"],
        total_expenses=totals["total_expenses"],
        available_balance=totals["available_balance"],
        entries=[_entry_out(entry) for entry in entries],
    )


@router.post("/add", response_model=FundEntryOut, status_code=status.HTTP_201_CREATED)
def add_money(
    payload: FundAddCreate,
    request: Request,
    staff: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    entry = FundEntry(
        title=payload.title.strip(),
        category=payload.category.strip() or "Manual Fund",
        entry_type="addition",
        amount=Decimal(payload.amount).quantize(Decimal("0.01")),
        entry_date=payload.entry_date or local_today(),
        notes=payload.notes.strip() if payload.notes else None,
        recorded_by=staff.id,
    )
    db.add(entry)
    db.flush()
    totals = get_financial_totals(db)
    record_audit(
        db,
        staff,
        "fund.added",
        "fund_entry",
        entry.id,
        {
            "title": entry.title,
            "category": entry.category,
            "amount": str(entry.amount),
            "available_balance": str(totals["available_balance"]),
        },
        request.client.host if request.client else None,
    )
    db.commit()
    db.refresh(entry)
    entry_with_recorder = db.scalar(
        select(FundEntry).options(joinedload(FundEntry.recorder)).where(FundEntry.id == entry.id)
    )
    return _entry_out(entry_with_recorder or entry)


@router.post("/adjust-balance", response_model=BalanceAdjustOut, status_code=status.HTTP_201_CREATED)
def adjust_balance(
    payload: BalanceAdjustCreate,
    request: Request,
    staff: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    totals = get_financial_totals(db)
    previous_balance = totals["available_balance"].quantize(Decimal("0.01"))
    target_balance = Decimal(payload.target_balance).quantize(Decimal("0.01"))
    delta = (target_balance - previous_balance).quantize(Decimal("0.01"))

    if delta == Decimal("0.00"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Available balance is already set to this amount.",
        )

    reason = payload.reason.strip() or "Balance adjustment"
    entry = FundEntry(
        title=reason,
        category="Balance Adjustment",
        entry_type="adjustment",
        amount=delta,
        entry_date=payload.entry_date or local_today(),
        notes=payload.notes.strip() if payload.notes else None,
        recorded_by=staff.id,
    )
    db.add(entry)
    db.flush()
    record_audit(
        db,
        staff,
        "fund.balance_adjusted",
        "fund_entry",
        entry.id,
        {
            "reason": reason,
            "previous_balance": str(previous_balance),
            "new_balance": str(target_balance),
            "delta": str(delta),
        },
        request.client.host if request.client else None,
    )
    db.commit()
    entry_with_recorder = db.scalar(
        select(FundEntry).options(joinedload(FundEntry.recorder)).where(FundEntry.id == entry.id)
    )
    return BalanceAdjustOut(
        previous_balance=previous_balance,
        new_balance=target_balance,
        delta=delta,
        entry=_entry_out(entry_with_recorder or entry),
    )


@router.delete("/{entry_id}", response_model=MessageResponse)
def delete_fund_entry(
    entry_id: int,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    entry = db.get(FundEntry, entry_id)
    if not entry:
        raise HTTPException(status_code=404, detail="Fund entry not found.")
    title = entry.title
    amount = entry.amount
    db.delete(entry)
    record_audit(
        db,
        admin,
        "fund.deleted",
        "fund_entry",
        entry_id,
        {"title": title, "amount": str(amount)},
        request.client.host if request.client else None,
    )
    db.commit()
    return MessageResponse(message="Fund entry deleted.")
