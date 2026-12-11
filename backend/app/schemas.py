from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- Auth ----------
class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    phone: str = Field(min_length=7, max_length=20)
    address: str | None = Field(default=None, max_length=500)

    @field_validator("password")
    @classmethod
    def password_strength(cls, value: str) -> str:
        if not any(c.isalpha() for c in value) or not any(c.isdigit() for c in value):
            raise ValueError("Password must contain at least one letter and one number.")
        return value


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)


class UserOut(ORMModel):
    id: int
    email: EmailStr
    full_name: str
    role: Literal["admin", "treasurer", "member"]
    is_active: bool
    created_at: datetime


class MemberOut(ORMModel):
    id: int
    user_id: int
    member_code: str
    full_name: str
    phone: str
    address: str | None
    join_date: date
    status: Literal["active", "inactive", "pending"]
    monthly_contribution: Decimal
    created_at: datetime


class MemberWithEmail(MemberOut):
    email: EmailStr
    role: Literal["admin", "treasurer", "member"]


class RegisterPendingOut(BaseModel):
    message: str
    member_code: str
    status: Literal["pending"] = "pending"


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut
    member: MemberOut | None = None


# ---------- Contributions / payments ----------
class ContributionOut(ORMModel):
    id: int
    member_id: int
    year: int
    month: int
    amount_due: Decimal
    due_date: date
    status: Literal["pending", "paid", "waived"]
    paid_at: datetime | None
    is_overdue: bool = False


class PaymentCreate(BaseModel):
    year: int = Field(ge=2020, le=2100)
    month: int = Field(ge=1, le=12)
    amount: Decimal = Field(gt=0)
    method: Literal["upi", "cash", "bank_transfer"] = "upi"
    transaction_id: str | None = Field(default=None, max_length=120)
    screenshot_url: str | None = Field(default=None, max_length=500)
    notes: str | None = Field(default=None, max_length=500)


class AdminPaymentCreate(BaseModel):
    """A monthly payment recorded by an administrator or treasurer."""

    member_id: int = Field(gt=0)
    year: int = Field(ge=2020, le=2100)
    month: int = Field(ge=1, le=12)
    amount: Decimal | None = Field(default=None, gt=0)
    method: Literal[
        "upi", "cash", "bank_transfer", "administrative"
    ] = "cash"
    transaction_id: str | None = Field(default=None, max_length=120)
    screenshot_url: str | None = Field(default=None, max_length=500)
    notes: str | None = Field(default=None, max_length=500)


class RazorpayOrderCreate(BaseModel):
    year: int = Field(ge=2020, le=2100)
    month: int = Field(ge=1, le=12)


class RazorpayOrderOut(BaseModel):
    key_id: str
    order_id: str
    payment_id: int
    amount: int
    currency: str = "INR"
    name: str
    description: str
    prefill_name: str
    prefill_email: EmailStr
    prefill_contact: str
    contribution_id: int
    year: int
    month: int


class RazorpayVerifyRequest(BaseModel):
    razorpay_order_id: str = Field(min_length=4, max_length=120)
    razorpay_payment_id: str = Field(min_length=4, max_length=120)
    razorpay_signature: str = Field(min_length=16, max_length=500)


class PaymentOut(ORMModel):
    id: int
    member_id: int
    contribution_id: int
    amount: Decimal
    method: Literal[
        "upi",
        "card",
        "netbanking",
        "wallet",
        "cash",
        "bank_transfer",
        "razorpay",
        "administrative",
    ]
    provider: str = "manual"
    transaction_id: str | None
    razorpay_order_id: str | None = None
    razorpay_payment_id: str | None = None
    method_detail: str | None = None
    screenshot_url: str | None
    status: Literal["pending", "verified", "rejected"]
    notes: str | None
    rejection_reason: str | None
    submitted_at: datetime
    verified_at: datetime | None
    member_name: str | None = None
    member_code: str | None = None
    year: int | None = None
    month: int | None = None
    verifier_name: str | None = None


class PaymentVerifyRequest(BaseModel):
    notes: str | None = Field(default=None, max_length=500)


class PaymentRejectRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


# ---------- Member dashboard ----------
class MemberSummary(BaseModel):
    total_paid: Decimal
    pending_dues: int
    paid_months: int
    pending_amount: Decimal
    current_month_paid: bool
    current_year: int
    current_month: int


class MemberDashboard(BaseModel):
    member: MemberOut
    summary: MemberSummary
    contributions: list[ContributionOut]
    payments: list[PaymentOut]
    unread_notifications: int


class UpiInfo(BaseModel):
    upi_id: str
    payee_name: str
    monthly_contribution: Decimal
    qr_url: str
    razorpay_enabled: bool = False


class MemberProfileUpdate(BaseModel):
    phone: str | None = Field(default=None, min_length=7, max_length=20)
    address: str | None = Field(default=None, max_length=500)


# ---------- Admin ----------
class AdminMemberCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    phone: str = Field(min_length=7, max_length=20)
    address: str | None = Field(default=None, max_length=500)
    role: Literal["member", "treasurer", "admin"] = "member"
    join_date: date | None = None
    monthly_contribution: Decimal = Field(default=Decimal("100.00"), gt=0)


class AdminMemberUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=150)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, min_length=7, max_length=20)
    address: str | None = Field(default=None, max_length=500)
    status: Literal["active", "inactive"] | None = None
    role: Literal["member", "treasurer", "admin"] | None = None
    monthly_contribution: Decimal | None = Field(default=None, gt=0)
    new_password: str | None = Field(default=None, min_length=8, max_length=128)


class MonthlyTotal(BaseModel):
    label: str
    year: int
    month: int
    income: Decimal
    expenses: Decimal


class ExpenseBreakdown(BaseModel):
    category: str
    amount: Decimal


class PublicEvent(BaseModel):
    id: int
    title: str
    title_or: str | None
    description: str | None
    description_or: str | None
    event_date: date
    location: str
    image_url: str | None


class PublicDashboard(BaseModel):
    total_fund: Decimal
    total_income: Decimal
    total_expenses: Decimal
    available_balance: Decimal
    total_members: int
    active_members: int
    verified_payments: int
    collection_rate: float
    monthly_contribution: Decimal
    monthly_trend: list[MonthlyTotal]
    expense_breakdown: list[ExpenseBreakdown]
    recent_events: list[PublicEvent]
    last_updated: datetime


class AdminOverview(BaseModel):
    total_income: Decimal
    total_expenses: Decimal
    available_balance: Decimal
    total_members: int
    active_members: int
    pending_payments: int
    pending_amount: Decimal
    overdue_count: int
    current_month_collected: Decimal
    current_month_expected: Decimal
    current_month_collection_rate: float
    recent_payments: list[PaymentOut]
    recent_expenses: list["ExpenseOut"]
    monthly_trend: list[MonthlyTotal]


# ---------- Expenses ----------
class ExpenseCreate(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    category: str = Field(min_length=2, max_length=80)
    amount: Decimal = Field(gt=0)
    expense_date: date
    description: str | None = Field(default=None, max_length=1000)
    receipt_url: str | None = Field(default=None, max_length=500)


class ExpenseUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=200)
    category: str | None = Field(default=None, min_length=2, max_length=80)
    amount: Decimal | None = Field(default=None, gt=0)
    expense_date: date | None = None
    description: str | None = Field(default=None, max_length=1000)
    receipt_url: str | None = Field(default=None, max_length=500)


class ExpenseOut(ORMModel):
    id: int
    title: str
    category: str
    amount: Decimal
    expense_date: date
    description: str | None
    receipt_url: str | None
    recorded_by: int | None
    created_at: datetime


# ---------- Funds & Balance ----------
class FundAddCreate(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    category: str = Field(default="Manual Fund", min_length=2, max_length=80)
    amount: Decimal = Field(gt=0)
    entry_date: date | None = None
    notes: str | None = Field(default=None, max_length=1000)


class BalanceAdjustCreate(BaseModel):
    target_balance: Decimal = Field(ge=0)
    reason: str = Field(default="Balance adjustment", min_length=2, max_length=200)
    entry_date: date | None = None
    notes: str | None = Field(default=None, max_length=1000)


class FundEntryOut(ORMModel):
    id: int
    title: str
    category: str
    entry_type: Literal["addition", "adjustment"]
    amount: Decimal
    entry_date: date
    notes: str | None
    recorded_by: int | None
    recorded_by_name: str | None = None
    created_at: datetime


class FundLedgerOut(BaseModel):
    verified_payments_total: Decimal
    manual_funds_total: Decimal
    total_income: Decimal
    total_expenses: Decimal
    available_balance: Decimal
    entries: list[FundEntryOut]


class BalanceAdjustOut(BaseModel):
    previous_balance: Decimal
    new_balance: Decimal
    delta: Decimal
    entry: FundEntryOut


# ---------- Events ----------
class EventCreate(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    title_or: str | None = Field(default=None, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    description_or: str | None = Field(default=None, max_length=2000)
    event_date: date
    location: str = Field(min_length=2, max_length=250)
    budget: Decimal | None = Field(default=None, ge=0)
    image_url: str | None = Field(default=None, max_length=500)
    is_published: bool = True


class EventUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=200)
    title_or: str | None = Field(default=None, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    description_or: str | None = Field(default=None, max_length=2000)
    event_date: date | None = None
    location: str | None = Field(default=None, min_length=2, max_length=250)
    budget: Decimal | None = Field(default=None, ge=0)
    image_url: str | None = Field(default=None, max_length=500)
    is_published: bool | None = None


class EventOut(ORMModel):
    id: int
    title: str
    title_or: str | None
    description: str | None
    description_or: str | None
    event_date: date
    location: str
    budget: Decimal | None
    image_url: str | None
    is_published: bool
    created_at: datetime


# ---------- Notifications & audit ----------
class NotificationOut(ORMModel):
    id: int
    title_en: str
    title_or: str
    message_en: str
    message_or: str
    type: str
    action_url: str | None
    is_read: bool
    email_sent: bool
    whatsapp_sent: bool
    created_at: datetime


class AnnouncementCreate(BaseModel):
    title_en: str = Field(min_length=2, max_length=200)
    title_or: str = Field(min_length=2, max_length=300)
    message_en: str = Field(min_length=2, max_length=1500)
    message_or: str = Field(min_length=2, max_length=2000)
    audience: Literal["all", "members", "staff"] = "all"


class AuditLogOut(ORMModel):
    id: int
    user_id: int | None
    action: str
    entity_type: str
    entity_id: int | None
    details: str | None
    ip_address: str | None
    created_at: datetime
    user_name: str | None = None


class ReminderRunResult(BaseModel):
    due_reminders_sent: int
    overdue_reminders_sent: int
    email_sent: int
    whatsapp_sent: int
    message: str


class ReportSummary(BaseModel):
    period: str
    total_income: Decimal
    total_expenses: Decimal
    net_balance: Decimal
    payment_count: int
    expense_count: int
    generated_at: datetime


class MessageResponse(BaseModel):
    message: str


AdminOverview.model_rebuild()
