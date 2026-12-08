from typing import Literal

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import require_staff
from ..models import User, utcnow
from ..schemas import ReportSummary
from ..services.reports import (
    build_excel_report,
    build_pdf_report,
    collect_report_data,
    month_range,
    year_range,
)

router = APIRouter(prefix="/reports", tags=["Reports"])


def _download(data: dict, report_format: str, slug: str):
    if report_format == "pdf":
        buffer = build_pdf_report(data)
        media_type = "application/pdf"
        extension = "pdf"
    else:
        buffer = build_excel_report(data)
        media_type = (
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        )
        extension = "xlsx"
    filename = f"MSB-financial-{slug}.{extension}"
    return StreamingResponse(
        buffer,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/monthly")
def monthly_report(
    year: int = Query(ge=2020, le=2100),
    month: int = Query(ge=1, le=12),
    report_format: Literal["pdf", "xlsx"] = Query(default="pdf", alias="format"),
    _: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    start, end, period = month_range(year, month)
    data = collect_report_data(db, start, end, period)
    return _download(data, report_format, f"{year}-{month:02d}")


@router.get("/yearly")
def yearly_report(
    year: int = Query(ge=2020, le=2100),
    report_format: Literal["pdf", "xlsx"] = Query(default="pdf", alias="format"),
    _: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    start, end, period = year_range(year)
    data = collect_report_data(db, start, end, period)
    return _download(data, report_format, str(year))


@router.get("/summary", response_model=ReportSummary)
def report_summary(
    year: int = Query(ge=2020, le=2100),
    month: int | None = Query(default=None, ge=1, le=12),
    _: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    if month:
        start, end, period = month_range(year, month)
    else:
        start, end, period = year_range(year)
    data = collect_report_data(db, start, end, period)
    return ReportSummary(
        period=period,
        total_income=data["income"],
        total_expenses=data["expense_total"],
        net_balance=data["balance"],
        payment_count=len(data["payments"]),
        expense_count=len(data["expenses"]),
        generated_at=utcnow(),
    )
