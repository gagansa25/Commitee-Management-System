from calendar import monthrange
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import require_admin, require_staff
from ..models import Expense, User
from ..schemas import ExpenseCreate, ExpenseOut, ExpenseUpdate, MessageResponse
from ..services.audit import record_audit

router = APIRouter(prefix="/expenses", tags=["Expenses"])


@router.get("", response_model=list[ExpenseOut])
def list_expenses(
    year: int | None = Query(default=None, ge=2020, le=2100),
    month: int | None = Query(default=None, ge=1, le=12),
    limit: int = Query(default=200, ge=1, le=1000),
    _: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    query = select(Expense).order_by(Expense.expense_date.desc(), Expense.id.desc())
    if year and month:
        start = date(year, month, 1)
        end = date(year, month, monthrange(year, month)[1])
        query = query.where(Expense.expense_date >= start, Expense.expense_date <= end)
    elif year:
        query = query.where(
            Expense.expense_date >= date(year, 1, 1), Expense.expense_date <= date(year, 12, 31)
        )
    expenses = db.scalars(query.limit(limit)).all()
    return [ExpenseOut.model_validate(expense) for expense in expenses]


@router.post("", response_model=ExpenseOut, status_code=status.HTTP_201_CREATED)
def create_expense(
    payload: ExpenseCreate,
    request: Request,
    staff: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    expense = Expense(
        title=payload.title.strip(),
        category=payload.category.strip(),
        amount=payload.amount,
        expense_date=payload.expense_date,
        description=payload.description,
        receipt_url=payload.receipt_url,
        recorded_by=staff.id,
    )
    db.add(expense)
    db.flush()
    record_audit(
        db,
        staff,
        "expense.created",
        "expense",
        expense.id,
        {"title": expense.title, "amount": str(expense.amount)},
        request.client.host if request.client else None,
    )
    db.commit()
    db.refresh(expense)
    return ExpenseOut.model_validate(expense)


@router.patch("/{expense_id}", response_model=ExpenseOut)
def update_expense(
    expense_id: int,
    payload: ExpenseUpdate,
    request: Request,
    staff: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    expense = db.get(Expense, expense_id)
    if not expense:
        raise HTTPException(status_code=404, detail="Expense not found.")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(expense, field, value)
    record_audit(
        db,
        staff,
        "expense.updated",
        "expense",
        expense.id,
        payload.model_dump(exclude_unset=True),
        request.client.host if request.client else None,
    )
    db.commit()
    db.refresh(expense)
    return ExpenseOut.model_validate(expense)


@router.delete("/{expense_id}", response_model=MessageResponse)
def delete_expense(
    expense_id: int,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    expense = db.get(Expense, expense_id)
    if not expense:
        raise HTTPException(status_code=404, detail="Expense not found.")
    title = expense.title
    amount = expense.amount
    db.delete(expense)
    record_audit(
        db,
        admin,
        "expense.deleted",
        "expense",
        expense_id,
        {"title": title, "amount": str(amount)},
        request.client.host if request.client else None,
    )
    db.commit()
    return MessageResponse(message="Expense deleted.")
