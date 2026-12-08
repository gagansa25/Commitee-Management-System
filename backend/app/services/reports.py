from calendar import monthrange
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from io import BytesIO

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from ..config import settings
from ..models import Expense, FundEntry, Payment


def month_range(year: int, month: int) -> tuple[date, date, str]:
    start = date(year, month, 1)
    end = date(year, month, monthrange(year, month)[1])
    return start, end, start.strftime("%B %Y")


def year_range(year: int) -> tuple[date, date, str]:
    return date(year, 1, 1), date(year, 12, 31), f"Year {year}"


def collect_report_data(db: Session, start: date, end: date, period: str) -> dict:
    payments = db.scalars(
        select(Payment)
        .options(joinedload(Payment.member), joinedload(Payment.contribution))
        .where(
            Payment.status == "verified",
            Payment.verified_at >= datetime.combine(start, datetime.min.time()),
            Payment.verified_at
            < datetime.combine(end + timedelta(days=1), datetime.min.time()),
        )
        .order_by(Payment.verified_at)
    ).unique().all()
    expenses = db.scalars(
        select(Expense)
        .where(Expense.expense_date >= start, Expense.expense_date <= end)
        .order_by(Expense.expense_date)
    ).all()
    fund_entries = db.scalars(
        select(FundEntry)
        .where(FundEntry.entry_date >= start, FundEntry.entry_date <= end)
        .order_by(FundEntry.entry_date, FundEntry.id)
    ).all()
    payment_income = sum((payment.amount for payment in payments), Decimal("0.00"))
    fund_income = sum((entry.amount for entry in fund_entries), Decimal("0.00"))
    income = payment_income + fund_income
    expense_total = sum((expense.amount for expense in expenses), Decimal("0.00"))
    return {
        "period": period,
        "start": start,
        "end": end,
        "payments": payments,
        "fund_entries": fund_entries,
        "expenses": expenses,
        "income": income,
        "expense_total": expense_total,
        "balance": income - expense_total,
        "generated_at": datetime.now(timezone.utc).replace(tzinfo=None),
    }


def _money(value: Decimal | int | float) -> str:
    return f"INR {Decimal(value):,.2f}"


def _pdf_footer(canvas, document):
    canvas.saveState()
    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(colors.HexColor("#6b6257"))
    canvas.drawString(
        18 * mm, 12 * mm, "Maa Singha Bahini Committee, Dulhapali - Financial Report"
    )
    canvas.drawRightString(192 * mm, 12 * mm, f"Page {document.page}")
    canvas.restoreState()


def build_pdf_report(data: dict) -> BytesIO:
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=16 * mm,
        bottomMargin=20 * mm,
        title=f"Maa Singha Bahini Committee - {data['period']}",
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "ReportTitle",
        parent=styles["Title"],
        fontName="Helvetica-Bold",
        fontSize=18,
        leading=23,
        textColor=colors.HexColor("#701a1a"),
        alignment=TA_CENTER,
        spaceAfter=3,
    )
    subtitle_style = ParagraphStyle(
        "Subtitle",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=10,
        leading=14,
        textColor=colors.HexColor("#6b6257"),
        alignment=TA_CENTER,
    )
    section_style = ParagraphStyle(
        "Section",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=12,
        textColor=colors.HexColor("#701a1a"),
        spaceBefore=10,
        spaceAfter=6,
    )
    small_style = ParagraphStyle(
        "Small",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=8,
        leading=10,
    )
    story = [
        Paragraph(settings.app_name, title_style),
        Paragraph("Financial Transparency Report", subtitle_style),
        Paragraph(data["period"], subtitle_style),
        Spacer(1, 8 * mm),
    ]

    summary_data = [
        ["Total Income", "Total Expenses", "Net Balance"],
        [
            _money(data["income"]),
            _money(data["expense_total"]),
            _money(data["balance"]),
        ],
    ]
    summary = Table(summary_data, colWidths=[58 * mm, 58 * mm, 58 * mm])
    summary.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#701a1a")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTNAME", (0, 1), (-1, 1), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 10),
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("BACKGROUND", (0, 1), (-1, 1), colors.HexColor("#fbf6ec")),
                ("TEXTCOLOR", (0, 1), (-1, 1), colors.HexColor("#2d2a26")),
                ("BOX", (0, 0), (-1, -1), 0.6, colors.HexColor("#d9cdb8")),
                ("INNERGRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#d9cdb8")),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
            ]
        )
    )
    story.extend([summary, Spacer(1, 6 * mm)])

    story.append(Paragraph("Verified Contributions", section_style))
    if data["payments"]:
        rows = [["Date", "Member", "Member ID", "Month", "Txn ID", "Amount"]]
        for payment in data["payments"]:
            month_label = (
                f"{payment.contribution.month:02d}/{payment.contribution.year}"
                if payment.contribution
                else "-"
            )
            rows.append(
                [
                    payment.verified_at.strftime("%d-%m-%Y")
                    if payment.verified_at
                    else "-",
                    Paragraph(payment.member.full_name, small_style),
                    payment.member.member_code,
                    month_label,
                    payment.transaction_id or "Cash",
                    _money(payment.amount),
                ]
            )
        table = Table(
            rows,
            colWidths=[20 * mm, 42 * mm, 28 * mm, 19 * mm, 39 * mm, 26 * mm],
            repeatRows=1,
        )
        table.setStyle(_table_style())
        story.append(table)
    else:
        story.append(Paragraph("No verified contributions in this period.", small_style))

    if data.get("fund_entries"):
        story.extend([Spacer(1, 5 * mm), Paragraph("Fund Additions & Adjustments", section_style)])
        rows = [["Date", "Title / Reason", "Category", "Type", "Amount"]]
        for entry in data["fund_entries"]:
            rows.append(
                [
                    entry.entry_date.strftime("%d-%m-%Y"),
                    Paragraph(entry.title, small_style),
                    entry.category,
                    entry.entry_type.title(),
                    _money(entry.amount),
                ]
            )
        table = Table(
            rows,
            colWidths=[24 * mm, 64 * mm, 38 * mm, 24 * mm, 33 * mm],
            repeatRows=1,
        )
        table.setStyle(_table_style())
        story.append(table)

    story.extend([Spacer(1, 5 * mm), Paragraph("Expenses", section_style)])
    if data["expenses"]:
        rows = [["Date", "Title", "Category", "Amount"]]
        for expense in data["expenses"]:
            rows.append(
                [
                    expense.expense_date.strftime("%d-%m-%Y"),
                    Paragraph(expense.title, small_style),
                    expense.category,
                    _money(expense.amount),
                ]
            )
        table = Table(rows, colWidths=[25 * mm, 78 * mm, 48 * mm, 32 * mm], repeatRows=1)
        table.setStyle(_table_style())
        story.append(table)
    else:
        story.append(Paragraph("No expenses in this period.", small_style))

    story.extend(
        [
            Spacer(1, 8 * mm),
            Paragraph(
                f"Report generated on {data['generated_at'].strftime('%d %b %Y, %I:%M %p')} "
                f"| {len(data['payments'])} verified payments | "
                f"{len(data['expenses'])} expense entries",
                subtitle_style,
            ),
        ]
    )
    doc.build(story, onFirstPage=_pdf_footer, onLaterPages=_pdf_footer)
    buffer.seek(0)
    return buffer


def _table_style() -> TableStyle:
    return TableStyle(
        [
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#ede2cf")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#701a1a")),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTNAME", (0, 1), (-1, -1), "Helvetica"),
            ("FONTSIZE", (0, 0), (-1, -1), 7.5),
            ("ALIGN", (0, 0), (-1, -1), "LEFT"),
            ("ALIGN", (-1, 0), (-1, -1), "RIGHT"),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#d9cdb8")),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#fdfaf5")]),
            ("TOPPADDING", (0, 0), (-1, -1), 4),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ]
    )


def build_excel_report(data: dict) -> BytesIO:
    workbook = Workbook()
    summary = workbook.active
    summary.title = "Summary"
    summary["A1"] = settings.app_name
    summary["A1"].font = Font(bold=True, size=16, color="701A1A")
    summary["A2"] = f"Financial Report - {data['period']}"
    summary["A2"].font = Font(bold=True, size=11, color="6B6257")
    summary["A4"] = "Total Income"
    summary["B4"] = float(data["income"])
    summary["A5"] = "Total Expenses"
    summary["B5"] = float(data["expense_total"])
    summary["A6"] = "Net Balance"
    summary["B6"] = float(data["balance"])
    summary["A8"] = "Generated"
    summary["B8"] = data["generated_at"].strftime("%d-%b-%Y %I:%M %p")
    for cell in ("A4", "A5", "A6", "A8"):
        summary[cell].font = Font(bold=True)
    for cell in ("B4", "B5", "B6"):
        summary[cell].number_format = '₹#,##0.00'
    summary.column_dimensions["A"].width = 24
    summary.column_dimensions["B"].width = 30

    payments_sheet = workbook.create_sheet("Contributions")
    payment_headers = [
        "Verified date",
        "Member",
        "Member ID",
        "Contribution month",
        "Method",
        "Transaction ID",
        "Amount (INR)",
    ]
    payments_sheet.append(payment_headers)
    for payment in data["payments"]:
        payment_month = (
            f"{payment.contribution.month:02d}/{payment.contribution.year}"
            if payment.contribution
            else ""
        )
        payments_sheet.append(
            [
                payment.verified_at.strftime("%d-%m-%Y") if payment.verified_at else "",
                payment.member.full_name,
                payment.member.member_code,
                payment_month,
                payment.method,
                payment.transaction_id or "Cash",
                float(payment.amount),
            ]
        )
    _style_sheet(payments_sheet, 7)

    expenses_sheet = workbook.create_sheet("Expenses")
    expenses_sheet.append(["Date", "Title", "Category", "Description", "Amount (INR)"])
    for expense in data["expenses"]:
        expenses_sheet.append(
            [
                expense.expense_date.strftime("%d-%m-%Y"),
                expense.title,
                expense.category,
                expense.description or "",
                float(expense.amount),
            ]
        )
    _style_sheet(expenses_sheet, 5)

    if data.get("fund_entries"):
        funds_sheet = workbook.create_sheet("Fund Adjustments")
        funds_sheet.append(["Date", "Title / Reason", "Category", "Type", "Notes", "Amount (INR)"])
        for entry in data["fund_entries"]:
            funds_sheet.append(
                [
                    entry.entry_date.strftime("%d-%m-%Y"),
                    entry.title,
                    entry.category,
                    entry.entry_type,
                    entry.notes or "",
                    float(entry.amount),
                ]
            )
        _style_sheet(funds_sheet, 6)

    buffer = BytesIO()
    workbook.save(buffer)
    buffer.seek(0)
    return buffer


def _style_sheet(sheet, column_count: int) -> None:
    header_fill = PatternFill("solid", fgColor="701A1A")
    for cell in sheet[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = header_fill
        cell.alignment = Alignment(vertical="center")
    sheet.freeze_panes = "A2"
    sheet.auto_filter.ref = sheet.dimensions
    for index in range(1, column_count + 1):
        letter = get_column_letter(index)
        max_length = max(
            (len(str(cell.value)) for cell in sheet[letter] if cell.value is not None),
            default=12,
        )
        sheet.column_dimensions[letter].width = min(max(max_length + 3, 12), 42)
    for row in sheet.iter_rows(min_row=2):
        for cell in row:
            cell.alignment = Alignment(vertical="top", wrap_text=True)
