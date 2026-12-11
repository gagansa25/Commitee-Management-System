export type Role = 'admin' | 'treasurer' | 'member'
export type PaymentStatus = 'pending' | 'verified' | 'rejected'
export type PaymentMethod =
  | 'upi'
  | 'card'
  | 'netbanking'
  | 'wallet'
  | 'cash'
  | 'bank_transfer'
  | 'razorpay'
  | 'administrative'

export interface User {
  id: number
  email: string
  full_name: string
  role: Role
  is_active: boolean
  created_at: string
}

export interface Member {
  id: number
  user_id: number
  member_code: string
  full_name: string
  phone: string
  address: string | null
  join_date: string
  status: 'active' | 'inactive' | 'pending'
  monthly_contribution: number
  created_at: string
}

export interface MemberWithEmail extends Member {
  email: string
  role: Role
}

export interface AuthResponse {
  access_token: string
  token_type: string
  user: User
  member: Member | null
}

export interface RegisterPendingResponse {
  message: string
  member_code: string
  status: 'pending'
}

export interface PublicEvent {
  id: number
  title: string
  title_or: string | null
  description: string | null
  description_or: string | null
  event_date: string
  location: string
  image_url: string | null
}

export interface MonthlyTotal {
  label: string
  year: number
  month: number
  income: number
  expenses: number
}

export interface PublicDashboard {
  total_fund: number
  total_income: number
  total_expenses: number
  available_balance: number
  total_members: number
  active_members: number
  verified_payments: number
  collection_rate: number
  monthly_contribution: number
  monthly_trend: MonthlyTotal[]
  expense_breakdown: { category: string; amount: number }[]
  recent_events: PublicEvent[]
  last_updated: string
}

export interface UpiInfo {
  upi_id: string
  payee_name: string
  monthly_contribution: number
  qr_url: string
  razorpay_enabled: boolean
}

export interface Contribution {
  id: number
  member_id: number
  year: number
  month: number
  amount_due: number
  due_date: string
  status: 'pending' | 'paid' | 'waived'
  paid_at: string | null
  is_overdue: boolean
}

export interface RazorpayOrder {
  key_id: string
  order_id: string
  payment_id: number
  amount: number
  currency: string
  name: string
  description: string
  prefill_name: string
  prefill_email: string
  prefill_contact: string
  contribution_id: number
  year: number
  month: number
}

export interface Payment {
  id: number
  member_id: number
  contribution_id: number
  amount: number
  method: PaymentMethod
  provider: string
  transaction_id: string | null
  razorpay_order_id: string | null
  razorpay_payment_id: string | null
  method_detail: string | null
  screenshot_url: string | null
  status: PaymentStatus
  notes: string | null
  rejection_reason: string | null
  submitted_at: string
  verified_at: string | null
  member_name: string | null
  member_code: string | null
  year: number | null
  month: number | null
  verifier_name: string | null
}

export interface MemberSummary {
  total_paid: number
  pending_dues: number
  paid_months: number
  pending_amount: number
  current_month_paid: boolean
  current_year: number
  current_month: number
}

export interface MemberDashboard {
  member: Member
  summary: MemberSummary
  contributions: Contribution[]
  payments: Payment[]
  unread_notifications: number
}

export interface Notification {
  id: number
  title_en: string
  title_or: string
  message_en: string
  message_or: string
  type: string
  action_url: string | null
  is_read: boolean
  email_sent: boolean
  whatsapp_sent: boolean
  created_at: string
}

export interface AdminOverview {
  total_income: number
  total_expenses: number
  available_balance: number
  total_members: number
  active_members: number
  pending_payments: number
  pending_amount: number
  overdue_count: number
  current_month_collected: number
  current_month_expected: number
  current_month_collection_rate: number
  recent_payments: Payment[]
  recent_expenses: Expense[]
  monthly_trend: MonthlyTotal[]
}

export interface Expense {
  id: number
  title: string
  category: string
  amount: number
  expense_date: string
  description: string | null
  receipt_url: string | null
  recorded_by: number | null
  created_at: string
}

export interface FundEntry {
  id: number
  title: string
  category: string
  entry_type: 'addition' | 'adjustment'
  amount: number
  entry_date: string
  notes: string | null
  recorded_by: number | null
  recorded_by_name: string | null
  created_at: string
}

export interface FundLedger {
  verified_payments_total: number
  manual_funds_total: number
  total_income: number
  total_expenses: number
  available_balance: number
  entries: FundEntry[]
}

export interface BalanceAdjustResult {
  previous_balance: number
  new_balance: number
  delta: number
  entry: FundEntry
}

export interface EventRecord {
  id: number
  title: string
  title_or: string | null
  description: string | null
  description_or: string | null
  event_date: string
  location: string
  budget: number | null
  image_url: string | null
  is_published: boolean
  created_at: string
}

export interface AuditLog {
  id: number
  user_id: number | null
  action: string
  entity_type: string
  entity_id: number | null
  details: string | null
  ip_address: string | null
  created_at: string
  user_name: string | null
}

export interface ReportSummary {
  period: string
  total_income: number
  total_expenses: number
  net_balance: number
  payment_count: number
  expense_count: number
  generated_at: string
}

export interface ReminderResult {
  due_reminders_sent: number
  overdue_reminders_sent: number
  email_sent: number
  whatsapp_sent: number
  message: string
}

export interface Paginated<T> {
  items: T[]
  total: number
}
