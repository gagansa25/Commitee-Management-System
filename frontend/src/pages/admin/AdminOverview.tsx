import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  BellRing,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileBarChart,
  IndianRupee,
  Plus,
  ReceiptIndianRupee,
  RefreshCw,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react'
import { api, getErrorMessage } from '../../lib/api'
import type { AdminOverview as AdminOverviewType, Payment, ReminderResult } from '../../types'
import { useAuth } from '../../contexts/AuthContext'
import { useLanguage } from '../../contexts/LanguageContext'
import { useToast } from '../../contexts/ToastContext'
import { CashflowChart } from '../../components/Charts'
import { AddMoneyModal, ChangeBalanceModal } from '../../components/FundModals'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  ProgressBar,
  Skeleton,
  StatCard,
  TableWrap,
  Td,
  Th,
} from '../../components/ui'

export function AdminOverview() {
  const { t, money, date, monthYear } = useLanguage()
  const { user } = useAuth()
  const { showToast } = useToast()
  const [data, setData] = useState<AdminOverviewType | null>(null)
  const [pending, setPending] = useState<Payment[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [runningReminders, setRunningReminders] = useState(false)
  const [addMoneyOpen, setAddMoneyOpen] = useState(false)
  const [changeBalanceOpen, setChangeBalanceOpen] = useState(false)

  const load = async () => {
    try {
      const [overviewResponse, pendingResponse] = await Promise.all([
        api.get<AdminOverviewType>('/api/admin/overview'),
        api.get<Payment[]>('/api/payments?status=pending&limit=6'),
      ])
      setData(overviewResponse.data)
      setPending(pendingResponse.data)
      setError('')
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const runReminders = async () => {
    setRunningReminders(true)
    try {
      const { data: result } = await api.post<ReminderResult>('/api/admin/reminders/run')
      showToast(
        t('admin.remindersDone', {
          due: result.due_reminders_sent,
          overdue: result.overdue_reminders_sent,
        }),
        'success',
      )
    } catch (requestError) {
      showToast(getErrorMessage(requestError), 'error')
    } finally {
      setRunningReminders(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-24 w-full" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <Skeleton key={item} className="h-28 w-full" />
          ))}
        </div>
        <Skeleton className="h-96 w-full" />
      </div>
    )
  }

  if (error || !data) {
    return (
      <Card>
        <EmptyState
          icon={<AlertCircle className="h-6 w-6" />}
          title={t('error.generic')}
          description={error}
          action={
            <Button variant="secondary" onClick={load} icon={<RefreshCw className="h-4 w-4" />}>
              {t('common.refresh')}
            </Button>
          }
        />
      </Card>
    )
  }

  const isAdmin = user?.role === 'admin'

  return (
    <div className="space-y-6 animate-fade-up">
      <PageHeader
        eyebrow={t('admin.eyebrow')}
        title={isAdmin ? t('admin.title') : t('admin.treasurerTitle')}
        subtitle={isAdmin ? t('admin.subtitle') : t('admin.treasurerSubtitle')}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setChangeBalanceOpen(true)}
              icon={<SlidersHorizontal className="h-4 w-4" />}
            >
              {t('admin.changeBalance')}
            </Button>
            <Button
              variant="gold"
              size="sm"
              onClick={() => setAddMoneyOpen(true)}
              icon={<Plus className="h-4 w-4" />}
            >
              {t('admin.addMoney')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={runningReminders}
              onClick={runReminders}
              icon={<BellRing className="h-4 w-4" />}
            >
              {t('admin.runReminders')}
            </Button>
            <Link to="/admin/payments">
              <Button size="sm" icon={<ClipboardCheck className="h-4 w-4" />}>
                {data.pending_payments} {t('admin.pendingVerification')}
              </Button>
            </Link>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t('admin.totalIncome')}
          value={money(data.total_income)}
          icon={<TrendingUp className="h-[18px] w-[18px]" />}
          tone="forest"
          hint={t('stats.publicNote')}
        />
        <StatCard
          label={t('admin.totalExpenses')}
          value={money(data.total_expenses)}
          icon={<TrendingDown className="h-[18px] w-[18px]" />}
          tone="gold"
        />
        <StatCard
          label={t('admin.balance')}
          value={money(data.available_balance)}
          icon={<Wallet className="h-[18px] w-[18px]" />}
          tone="maroon"
        />
        <StatCard
          label={t('admin.totalMembers')}
          value={String(data.active_members)}
          hint={`${data.total_members} total · ${data.overdue_count} overdue`}
          icon={<Users className="h-[18px] w-[18px]" />}
          tone="neutral"
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Card className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold text-maroon-900">
                {t('transparency.cashflow')}
              </h2>
              <p className="mt-1 text-[11px] text-stone-500">
                {t('stats.publicNote')}
              </p>
            </div>
            <div className="flex items-center gap-4 text-[10px] font-semibold text-stone-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-maroon-700" />
                {t('transparency.income')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-saffron-400" />
                {t('transparency.expenses')}
              </span>
            </div>
          </div>
          <div className="mt-5">
            <CashflowChart data={data.monthly_trend} height={280} />
          </div>
        </Card>

        <div className="space-y-5">
          <Card className="overflow-hidden bg-maroon-900 p-5 text-white sm:p-6">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-saffron-300">
                {t('admin.collectionProgress')}
              </p>
              <CalendarDays className="h-5 w-5 text-saffron-300" />
            </div>
            <p className="mt-3 font-display text-2xl font-semibold">
              {monthYear(new Date().getFullYear(), new Date().getMonth() + 1)}
            </p>
            <div className="mt-5 flex items-end justify-between">
              <div>
                <p className="text-[10px] text-cream-200/50">{t('admin.monthCollected')}</p>
                <p className="mt-1 font-display text-3xl font-semibold text-saffron-200">
                  {money(data.current_month_collected)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] text-cream-200/50">{t('admin.expected')}</p>
                <p className="mt-1 text-sm font-bold">{money(data.current_month_expected)}</p>
              </div>
            </div>
            <ProgressBar
              value={data.current_month_collection_rate}
              tone="gold"
              className="mt-4 bg-white/10"
            />
            <div className="mt-2 flex items-center justify-between text-[10px] text-cream-200/50">
              <span>{t('admin.collectionProgressText')}</span>
              <span className="font-bold text-saffron-300">
                {data.current_month_collection_rate}%
              </span>
            </div>
          </Card>

          <div className="grid grid-cols-2 gap-3">
            <Link
              to="/admin/payments"
              className="group rounded-2xl border border-cream-300 bg-white p-4 transition hover:border-saffron-300 hover:shadow-card"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-saffron-50 text-saffron-700">
                <Clock className="h-4 w-4" />
              </div>
              <p className="mt-3 font-display text-2xl font-semibold text-maroon-900">
                {data.pending_payments}
              </p>
              <p className="mt-0.5 text-[10px] font-semibold text-stone-500">
                {t('admin.pendingVerification')}
              </p>
              <p className="mt-1 text-[10px] text-stone-400">{money(data.pending_amount)}</p>
            </Link>
            <Link
              to="/admin/members"
              className="group rounded-2xl border border-cream-300 bg-white p-4 transition hover:border-saffron-300 hover:shadow-card"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-red-600">
                <AlertCircle className="h-4 w-4" />
              </div>
              <p className="mt-3 font-display text-2xl font-semibold text-maroon-900">
                {data.overdue_count}
              </p>
              <p className="mt-0.5 text-[10px] font-semibold text-stone-500">
                {t('admin.overdueDues')}
              </p>
              <p className="mt-1 text-[10px] text-stone-400">{t('admin.runReminders')}</p>
            </Link>
          </div>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.3fr_1fr]">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-cream-200 px-5 py-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-maroon-900">
                {t('admin.pendingQueue')}
              </h2>
              <p className="mt-0.5 text-[11px] text-stone-500">{t('admin.pendingQueueText')}</p>
            </div>
            <Link
              to="/admin/payments"
              className="inline-flex items-center gap-1 text-[11px] font-bold text-maroon-700 hover:underline"
            >
              {t('admin.viewAll')} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {pending.length ? (
            <TableWrap>
              <thead>
                <tr>
                  <Th>{t('common.member')}</Th>
                  <Th>{t('admin.paymentMonth')}</Th>
                  <Th>{t('common.amount')}</Th>
                  <Th>{t('admin.submitted')}</Th>
                  <Th>{t('common.status')}</Th>
                </tr>
              </thead>
              <tbody>
                {pending.map((payment) => (
                  <tr key={payment.id} className="transition hover:bg-cream-50">
                    <Td>
                      <p className="font-semibold text-stone-800">{payment.member_name}</p>
                      <p className="text-[10px] text-stone-400">{payment.member_code}</p>
                    </Td>
                    <Td className="text-xs">
                      {payment.year && payment.month
                        ? monthYear(payment.year, payment.month)
                        : '—'}
                    </Td>
                    <Td className="font-bold text-maroon-800">{money(payment.amount)}</Td>
                    <Td className="text-xs text-stone-500">{date(payment.submitted_at)}</Td>
                    <Td>
                      <Badge status="pending" label={t('common.pending')} />
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          ) : (
            <EmptyState
              icon={<CheckCircle2 className="h-6 w-6" />}
              title={t('admin.pendingQueue')}
              description={t('admin.pendingQueueText')}
            />
          )}
        </Card>

        <div className="space-y-5">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-cream-200 px-5 py-4">
              <h2 className="font-display text-lg font-semibold text-maroon-900">
                {t('admin.recentExpenses')}
              </h2>
              <Link
                to="/admin/expenses"
                className="text-maroon-700 transition hover:text-maroon-900"
              >
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="divide-y divide-cream-200">
              {data.recent_expenses.length ? (
                data.recent_expenses.map((expense) => (
                  <div key={expense.id} className="flex items-center gap-3 px-5 py-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-cream-100 text-maroon-600">
                      <ReceiptIndianRupee className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-stone-800">
                        {expense.title}
                      </p>
                      <p className="text-[10px] text-stone-400">
                        {expense.category} · {date(expense.expense_date)}
                      </p>
                    </div>
                    <p className="text-xs font-bold text-stone-800">{money(expense.amount)}</p>
                  </div>
                ))
              ) : (
                <p className="px-5 py-8 text-center text-xs text-stone-400">
                  {t('common.noData')}
                </p>
              )}
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="font-display text-lg font-semibold text-maroon-900">
              {t('admin.quickActions')}
            </h2>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAddMoneyOpen(true)}
                className="flex w-full flex-col items-start gap-2 rounded-xl border border-cream-300 p-3 text-left transition hover:border-maroon-200 hover:bg-cream-50"
              >
                <Plus className="h-4 w-4 text-forest-700" />
                <span className="text-[11px] font-bold text-stone-700">
                  {t('admin.addMoney')}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setChangeBalanceOpen(true)}
                className="flex w-full flex-col items-start gap-2 rounded-xl border border-cream-300 p-3 text-left transition hover:border-maroon-200 hover:bg-cream-50"
              >
                <SlidersHorizontal className="h-4 w-4 text-maroon-600" />
                <span className="text-[11px] font-bold text-stone-700">
                  {t('admin.changeBalance')}
                </span>
              </button>
              <Link to="/admin/expenses">
                <button className="flex w-full flex-col items-start gap-2 rounded-xl border border-cream-300 p-3 text-left transition hover:border-maroon-200 hover:bg-cream-50">
                  <ReceiptIndianRupee className="h-4 w-4 text-maroon-600" />
                  <span className="text-[11px] font-bold text-stone-700">
                    {t('admin.addExpense')}
                  </span>
                </button>
              </Link>
              <Link to="/member">
                <button className="flex w-full flex-col items-start gap-2 rounded-xl border border-cream-300 p-3 text-left transition hover:border-maroon-200 hover:bg-cream-50">
                  <IndianRupee className="h-4 w-4 text-maroon-600" />
                  <span className="text-[11px] font-bold text-stone-700">
                    {t('nav.myContribution')}
                  </span>
                </button>
              </Link>
              <Link to="/admin/payments">
                <button className="flex w-full flex-col items-start gap-2 rounded-xl border border-cream-300 p-3 text-left transition hover:border-maroon-200 hover:bg-cream-50">
                  <ClipboardCheck className="h-4 w-4 text-maroon-600" />
                  <span className="text-[11px] font-bold text-stone-700">
                    {t('admin.recordPayment')}
                  </span>
                </button>
              </Link>
              <Link to="/admin/reports">
                <button className="flex w-full flex-col items-start gap-2 rounded-xl border border-cream-300 p-3 text-left transition hover:border-maroon-200 hover:bg-cream-50">
                  <FileBarChart className="h-4 w-4 text-maroon-600" />
                  <span className="text-[11px] font-bold text-stone-700">
                    {t('admin.reportsNav')}
                  </span>
                </button>
              </Link>
              {isAdmin && (
                <Link to="/admin/members" className="col-span-2">
                  <button className="flex w-full items-center gap-2 rounded-xl border border-cream-300 p-3 text-left transition hover:border-maroon-200 hover:bg-cream-50">
                    <Users className="h-4 w-4 text-maroon-600" />
                    <span className="text-[11px] font-bold text-stone-700">
                      {t('admin.addMember')}
                    </span>
                  </button>
                </Link>
              )}
            </div>
          </Card>
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-cream-200 px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-maroon-900">
              {t('admin.recentPayments')}
            </h2>
            <p className="mt-0.5 text-[11px] text-stone-500">
              {t('stats.verifiedPayments')}
            </p>
          </div>
          <Link
            to="/admin/payments"
            className="inline-flex items-center gap-1 text-[11px] font-bold text-maroon-700 hover:underline"
          >
            {t('admin.viewAll')} <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        {data.recent_payments.length ? (
          <TableWrap>
            <thead>
              <tr>
                <Th>{t('common.member')}</Th>
                <Th>{t('admin.paymentMonth')}</Th>
                <Th>{t('admin.txn')}</Th>
                <Th>{t('common.amount')}</Th>
                <Th>{t('common.status')}</Th>
                <Th>{t('admin.submitted')}</Th>
              </tr>
            </thead>
            <tbody>
              {data.recent_payments.map((payment) => (
                <tr key={payment.id} className="transition hover:bg-cream-50">
                  <Td>
                    <p className="font-semibold text-stone-800">{payment.member_name}</p>
                    <p className="text-[10px] text-stone-400">{payment.member_code}</p>
                  </Td>
                  <Td className="text-xs">
                    {payment.year && payment.month
                      ? monthYear(payment.year, payment.month)
                      : '—'}
                  </Td>
                  <Td>
                    <span className="font-mono text-[10px] text-stone-500">
                      {payment.transaction_id || '—'}
                    </span>
                  </Td>
                  <Td className="font-bold text-maroon-800">{money(payment.amount)}</Td>
                  <Td>
                    <Badge
                      status={payment.status}
                      label={
                        payment.status === 'pending'
                          ? t('common.pending')
                          : payment.status === 'verified'
                            ? t('common.verified')
                            : t('common.rejected')
                      }
                    />
                  </Td>
                  <Td className="text-xs text-stone-500">{date(payment.submitted_at)}</Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        ) : (
          <EmptyState title={t('common.noData')} icon={<IndianRupee className="h-6 w-6" />} />
        )}
      </Card>
      <AddMoneyModal
        open={addMoneyOpen}
        onClose={() => setAddMoneyOpen(false)}
        currentBalance={Number(data.available_balance)}
        onSuccess={load}
      />

      <ChangeBalanceModal
        open={changeBalanceOpen}
        onClose={() => setChangeBalanceOpen(false)}
        currentBalance={Number(data.available_balance)}
        onSuccess={load}
      />
    </div>
  )
}
