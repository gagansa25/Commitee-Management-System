import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  Bell,
  CalendarCheck2,
  Camera,
  CheckCircle2,
  Copy,
  CreditCard,
  FileText,
  IndianRupee,
  QrCode,
  ReceiptText,
  ShieldCheck,
  Smartphone,
  TrendingDown,
  TrendingUp,
  Upload,
  Wallet,
  X,
} from 'lucide-react'
import { api, assetUrl, getErrorMessage } from '../lib/api'
import type {
  Contribution,
  MemberDashboard as MemberDashboardType,
  PublicDashboard,
  UpiInfo,
} from '../types'
import { useLanguage } from '../contexts/LanguageContext'
import { useToast } from '../contexts/ToastContext'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Skeleton,
  StatCard,
  TableWrap,
  Td,
  Textarea,
  Th,
} from '../components/ui'

export function MemberDashboard() {
  const { t, money, date, monthYear } = useLanguage()
  const { showToast } = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const [data, setData] = useState<MemberDashboardType | null>(null)
  const [committee, setCommittee] = useState<PublicDashboard | null>(null)
  const [upi, setUpi] = useState<UpiInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [selectedId, setSelectedId] = useState('')
  const [method, setMethod] = useState<'upi' | 'cash' | 'bank_transfer'>('upi')
  const [transactionId, setTransactionId] = useState('')
  const [notes, setNotes] = useState('')
  const [proofUrl, setProofUrl] = useState('')
  const [proofName, setProofName] = useState('')
  const [proofUploading, setProofUploading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')
  const [successOpen, setSuccessOpen] = useState(false)
  const [submittedPayment, setSubmittedPayment] = useState<{
    amount: number
    label: string
  } | null>(null)
  const scanInputRef = useRef<HTMLInputElement>(null)
  const uploadInputRef = useRef<HTMLInputElement>(null)

  const load = async () => {
    try {
      const [dashboardResponse, upiResponse, committeeResponse] = await Promise.all([
        api.get<MemberDashboardType>('/api/member/dashboard'),
        api.get<UpiInfo>('/api/public/payment-info'),
        api
          .get<PublicDashboard>('/api/public/dashboard')
          .catch(() => null),
      ])
      setData(dashboardResponse.data)
      setUpi(upiResponse.data)
      setCommittee(committeeResponse?.data ?? null)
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

  const pending = useMemo(
    () =>
      (data?.contributions || [])
        .filter((item) => item.status === 'pending')
        .sort((a, b) => a.year - b.year || a.month - b.month),
    [data],
  )

  const selected = useMemo(
    () => pending.find((item) => String(item.id) === selectedId) || pending[0],
    [pending, selectedId],
  )

  const currentContribution = data?.contributions.find(
    (item) =>
      item.year === data.summary.current_year && item.month === data.summary.current_month,
  )

  const openPayment = (contribution?: Contribution) => {
    const target = contribution || currentContribution || pending[0]
    setSelectedId(target ? String(target.id) : '')
    setMethod('upi')
    setTransactionId('')
    setNotes('')
    setProofUrl('')
    setProofName('')
    setProofUploading(false)
    setFormError('')
    setModalOpen(true)
  }

  useEffect(() => {
    if (searchParams.get('due') && data && pending.length && !modalOpen) {
      openPayment(pending[0])
      const next = new URLSearchParams(searchParams)
      next.delete('due')
      setSearchParams(next, { replace: true })
    }
  }, [data, searchParams, pending.length])

  const methodLabel = (method: string) => {
    switch (method) {
      case 'upi':
        return t('member.upi')
      case 'cash':
        return t('member.cash')
      case 'bank_transfer':
        return t('member.bank')
      case 'administrative':
        return t('member.administrative')
      default:
        return method.replaceAll('_', ' ')
    }
  }

  const copyUpi = async () => {
    if (!upi) return
    await navigator.clipboard.writeText(upi.upi_id)
    showToast(t('common.copied'), 'success')
  }

  const uploadProof = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setFormError('')
    if (file.size > 4 * 1024 * 1024) {
      setFormError('The receipt must be 4 MB or smaller.')
      return
    }
    const body = new FormData()
    body.append('file', file)
    setProofUploading(true)
    try {
      const { data: uploaded } = await api.post<{ url: string }>(
        '/api/uploads/payment-proof',
        body,
        { headers: { 'Content-Type': 'multipart/form-data' } },
      )
      setProofUrl(uploaded.url)
      setProofName(file.name)
      showToast(t('member.proofUploaded'), 'success')
    } catch (requestError) {
      setFormError(getErrorMessage(requestError))
    } finally {
      setProofUploading(false)
    }
  }

  const submitPayment = async (event: FormEvent) => {
    event.preventDefault()
    if (!selected) return
    setFormError('')
    setSubmitting(true)
    try {
      await api.post('/api/payments', {
        year: selected.year,
        month: selected.month,
        amount: Number(selected.amount_due),
        method,
        transaction_id: method === 'cash' ? null : transactionId.trim(),
        screenshot_url: proofUrl || null,
        notes: notes.trim() || null,
      })
      setSubmittedPayment({
        amount: Number(selected.amount_due),
        label: monthYear(selected.year, selected.month),
      })
      setModalOpen(false)
      setSuccessOpen(true)
      showToast(t('member.submitted'), 'success')
      await load()
    } catch (requestError) {
      setFormError(getErrorMessage(requestError))
    } finally {
      setSubmitting(false)
    }
  }

  const currentLabel = data
    ? monthYear(data.summary.current_year, data.summary.current_month)
    : ''

  if (loading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-36 w-full" />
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
            <Button variant="secondary" onClick={load}>
              {t('common.refresh')}
            </Button>
          }
        />
      </Card>
    )
  }

  const currentUnpaid = currentContribution?.status === 'pending'
  const nextPayment = currentUnpaid ? currentContribution : pending[0]

  return (
    <div className="space-y-6 animate-fade-up">
      <PageHeader
        eyebrow={t('member.eyebrow')}
        title={t('member.greeting', { name: data.member.full_name.split(' ')[0] })}
        subtitle={t('member.subtitle')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-xl border border-cream-300 bg-white px-3.5 py-2">
              <p className="text-[9px] font-bold uppercase tracking-widest text-stone-400">
                {t('member.id')}
              </p>
              <p className="text-xs font-bold text-maroon-800">{data.member.member_code}</p>
            </div>
            {nextPayment ? (
              <Button onClick={() => openPayment(nextPayment)} icon={<CreditCard className="h-4 w-4" />}>
                {t('member.payNow', { amount: Number(nextPayment.amount_due) })}
              </Button>
            ) : (
              <Badge status="active" label={t('member.allClear')} />
            )}
          </div>
        }
      />

      {/* Current status banner */}
      <div
        className={`relative overflow-hidden rounded-3xl border p-6 text-white shadow-soft sm:p-7 ${
          currentUnpaid
            ? 'border-maroon-800 bg-gradient-to-br from-maroon-900 via-maroon-800 to-maroon-700'
            : 'border-forest-800 bg-gradient-to-br from-forest-900 via-forest-800 to-forest-700'
        }`}
      >
        <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full border border-white/10" />
        <div className="absolute -right-4 -top-8 h-44 w-44 rounded-full border border-white/10" />
        <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-saffron-300">
              {currentLabel}
            </p>
            <h2 className="mt-2 font-display text-3xl font-semibold">
              {currentUnpaid
                ? t('member.currentPending', { month: currentLabel })
                : t('member.currentPaid', { month: currentLabel })}
            </h2>
            <p className="mt-2 max-w-xl text-xs leading-relaxed text-white/60">
              {currentUnpaid ? t('member.reminderText') : t('member.allClearText')}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-[11px] font-semibold">
                <CalendarCheck2 className="h-3.5 w-3.5" />
                {t('member.since')}: {date(data.member.join_date)}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-[11px] font-semibold">
                <Wallet className="h-3.5 w-3.5" />
                {money(data.member.monthly_contribution)} / {t('common.month')}
              </span>
            </div>
          </div>
          <div className="shrink-0 md:text-right">
            <p className="text-[10px] font-bold uppercase tracking-widest text-white/50">
              {currentUnpaid ? t('common.due') : t('common.paid')}
            </p>
            <p className="mt-1 font-display text-4xl font-semibold">
              {money(currentContribution?.amount_due ?? data.member.monthly_contribution)}
            </p>
            {currentUnpaid ? (
              <Button
                variant="gold"
                className="mt-4"
                onClick={() => openPayment(currentContribution)}
                icon={<ArrowRight className="h-4 w-4" />}
              >
                {t('member.payNow', {
                  amount: Number(currentContribution?.amount_due || 100),
                })}
              </Button>
            ) : (
              <div className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-xs font-bold">
                <CheckCircle2 className="h-4 w-4 text-forest-200" />
                {t('common.verified')}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t('member.totalPaid')}
          value={money(data.summary.total_paid)}
          icon={<IndianRupee className="h-[18px] w-[18px]" />}
          tone="forest"
        />
        <StatCard
          label={t('member.pendingDues')}
          value={String(data.summary.pending_dues)}
          hint={money(data.summary.pending_amount)}
          icon={<AlertCircle className="h-[18px] w-[18px]" />}
          tone={data.summary.pending_dues ? 'gold' : 'forest'}
        />
        <StatCard
          label={t('member.paidMonths')}
          value={String(data.summary.paid_months)}
          icon={<BadgeCheck className="h-[18px] w-[18px]" />}
          tone="maroon"
        />
        <StatCard
          label={t('member.outstanding')}
          value={money(data.summary.pending_amount)}
          icon={<Wallet className="h-[18px] w-[18px]" />}
          tone="neutral"
        />
      </div>

      {committee && (
        <section>
          <div className="mb-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-saffron-700">
              {t('member.committeeEyebrow')}
            </p>
            <h2 className="mt-1 font-display text-xl font-semibold text-maroon-900">
              {t('member.committeeTitle')}
            </h2>
            <p className="mt-1 text-xs text-stone-500">{t('member.committeeSubtitle')}</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              label={t('stats.income')}
              value={money(committee.total_income)}
              icon={<TrendingUp className="h-[18px] w-[18px]" />}
              tone="forest"
            />
            <StatCard
              label={t('stats.expenses')}
              value={money(committee.total_expenses)}
              icon={<TrendingDown className="h-[18px] w-[18px]" />}
              tone="gold"
            />
            <StatCard
              label={t('stats.balance')}
              value={money(committee.available_balance)}
              icon={<Wallet className="h-[18px] w-[18px]" />}
              tone="maroon"
            />
          </div>
        </section>
      )}

      {pending.length > 0 && (
        <Card className="flex flex-col gap-4 border-saffron-200 bg-saffron-50/70 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-saffron-200/70 text-saffron-800">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-saffron-950">{t('member.reminderTitle')}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-saffron-900/65">
                {pending.length} {t('member.pendingDues').toLowerCase()} ·{' '}
                {money(data.summary.pending_amount)}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {pending.slice(0, 3).map((contribution) => (
              <button
                key={contribution.id}
                onClick={() => openPayment(contribution)}
                className="rounded-lg border border-saffron-300 bg-white px-3 py-2 text-[11px] font-bold text-saffron-900 transition hover:bg-saffron-100"
              >
                {monthYear(contribution.year, contribution.month)}
              </button>
            ))}
            {pending.length > 3 && (
              <span className="rounded-lg px-2 py-2 text-[11px] font-semibold text-saffron-800">
                +{pending.length - 3}
              </span>
            )}
          </div>
        </Card>
      )}

      <div className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-cream-200 px-5 py-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-maroon-900">
                {t('member.paymentHistory')}
              </h2>
              <p className="mt-0.5 text-[11px] text-stone-500">
                {t('member.paymentHistoryText')}
              </p>
            </div>
            <ReceiptText className="h-5 w-5 text-stone-300" />
          </div>
          {data.payments.length ? (
            <TableWrap>
              <thead>
                <tr>
                  <Th>{t('common.month')}</Th>
                  <Th>{t('common.amount')}</Th>
                  <Th>{t('member.paymentMethod')}</Th>
                  <Th>{t('admin.txn')}</Th>
                  <Th>{t('common.status')}</Th>
                  <Th>{t('common.date')}</Th>
                </tr>
              </thead>
              <tbody>
                {data.payments.map((payment) => (
                  <tr key={payment.id} className="transition hover:bg-cream-50">
                    <Td className="font-semibold text-stone-800">
                      {payment.year && payment.month
                        ? monthYear(payment.year, payment.month)
                        : '—'}
                    </Td>
                    <Td className="font-bold text-maroon-800">{money(payment.amount)}</Td>
                    <Td className="capitalize">{methodLabel(payment.method)}</Td>
                    <Td>
                      <span className="font-mono text-[11px] text-stone-500">
                        {payment.transaction_id || '—'}
                      </span>
                    </Td>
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
                      {payment.status === 'rejected' && payment.rejection_reason && (
                        <p className="mt-1 max-w-[180px] text-[10px] text-red-600">
                          {payment.rejection_reason}
                        </p>
                      )}
                    </Td>
                    <Td className="text-xs text-stone-500">{date(payment.submitted_at)}</Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          ) : (
            <EmptyState
              icon={<ReceiptText className="h-6 w-6" />}
              title={t('member.noPayments')}
              description={t('member.paymentHistoryText')}
              action={
                pending.length ? (
                  <Button onClick={() => openPayment()}>{t('member.payTitle')}</Button>
                ) : undefined
              }
            />
          )}
        </Card>

        <div className="space-y-5">
          <Card className="overflow-hidden">
            <div className="border-b border-cream-200 px-5 py-4">
              <h2 className="font-display text-lg font-semibold text-maroon-900">
                {t('member.ledger')}
              </h2>
              <p className="mt-0.5 text-[11px] text-stone-500">{t('member.ledgerText')}</p>
            </div>
            <div className="max-h-[430px] overflow-y-auto p-3">
              {data.contributions.length ? (
                <div className="space-y-1.5">
                  {data.contributions.map((contribution) => (
                    <div
                      key={contribution.id}
                      className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 transition hover:bg-cream-100"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-9 w-9 items-center justify-center rounded-lg text-xs font-bold ${
                            contribution.status === 'paid'
                              ? 'bg-forest-50 text-forest-700'
                              : contribution.is_overdue
                                ? 'bg-red-50 text-red-600'
                                : 'bg-saffron-50 text-saffron-700'
                          }`}
                        >
                          {new Date(contribution.year, contribution.month - 1).toLocaleString(
                            'en-US',
                            { month: 'short' },
                          )}
                        </div>
                        <div>
                          <p className="text-xs font-bold text-stone-800">
                            {monthYear(contribution.year, contribution.month)}
                          </p>
                          <p className="text-[10px] text-stone-400">
                            {t('common.due')} {date(contribution.due_date)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {contribution.status === 'paid' ? (
                          <Badge status="paid" label={t('common.paid')} />
                        ) : contribution.is_overdue ? (
                          <button onClick={() => openPayment(contribution)}>
                            <Badge
                              status="overdue"
                              label={`${t('common.overdue')} · ${money(contribution.amount_due)}`}
                            />
                          </button>
                        ) : (
                          <button onClick={() => openPayment(contribution)}>
                            <Badge
                              status="pending"
                              label={`${t('common.due')} · ${money(contribution.amount_due)}`}
                            />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState title={t('member.noDues')} description={t('member.ledgerText')} />
              )}
            </div>
          </Card>

          <Card className="border-forest-200 bg-forest-50/70 p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-forest-700 shadow-sm">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-forest-900">{t('auth.secure')}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-forest-700/75">
                  {t('footer.transparency')}
                </p>
              </div>
            </div>
          </Card>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={t('member.payTitle')}
        subtitle={t('member.paySubtitle')}
        size="lg"
      >
        {pending.length ? (
          <form onSubmit={submitPayment} className="grid gap-6 md:grid-cols-[0.9fr_1.1fr]">
            <div className="rounded-2xl border border-cream-300 bg-cream-100/60 p-4 text-center">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-saffron-700">
                {t('member.scan')}
              </p>
              <div className="mx-auto mt-3 w-fit rounded-2xl border border-cream-300 bg-white p-2.5 shadow-sm">
                {upi ? (
                  <img
                    src={assetUrl(
                      `${upi.qr_url}?amount=${selected?.amount_due || upi.monthly_contribution}`,
                    )}
                    alt={t('member.scan')}
                    className="h-44 w-44 rounded-lg object-contain"
                  />
                ) : (
                  <div className="flex h-44 w-44 items-center justify-center text-xs text-stone-400">
                    {t('member.qrUnavailable')}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={copyUpi}
                className="mt-3 inline-flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-[11px] font-semibold text-stone-600 shadow-sm"
              >
                <Copy className="h-3.5 w-3.5" />
                {upi?.upi_id || '—'}
              </button>
              <div className="mt-4 rounded-xl bg-maroon-800 px-4 py-3 text-white">
                <p className="text-[9px] font-bold uppercase tracking-widest text-saffron-300">
                  {t('member.payAmount')}
                </p>
                <p className="mt-1 font-display text-2xl font-semibold">
                  {money(selected?.amount_due || upi?.monthly_contribution || 100)}
                </p>
              </div>
              <p className="mt-3 text-[10px] leading-relaxed text-stone-400">
                {t('member.upiId')}: {upi?.upi_id}
              </p>
            </div>

            <div className="space-y-4">
              <Field label={t('member.chooseMonth')} required>
                <Select
                  value={selected ? String(selected.id) : ''}
                  onChange={(event) => setSelectedId(event.target.value)}
                >
                  {pending.map((contribution) => (
                    <option key={contribution.id} value={contribution.id}>
                      {monthYear(contribution.year, contribution.month)} ·{' '}
                      {money(contribution.amount_due)}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label={t('member.paymentMethod')} required>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { value: 'upi', label: t('member.upi'), icon: Smartphone },
                    { value: 'cash', label: t('member.cash'), icon: Wallet },
                    { value: 'bank_transfer', label: t('member.bank'), icon: CreditCard },
                  ].map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setMethod(option.value as typeof method)}
                      className={`flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-[11px] font-bold transition ${
                        method === option.value
                          ? 'border-maroon-500 bg-maroon-50 text-maroon-800'
                          : 'border-cream-300 bg-white text-stone-500 hover:border-maroon-200'
                      }`}
                    >
                      <option.icon className="h-4 w-4" />
                      {option.label}
                    </button>
                  ))}
                </div>
              </Field>

              {method !== 'cash' && (
                <Field label={t('member.txnId')} required>
                  <Input
                    value={transactionId}
                    onChange={(event) => setTransactionId(event.target.value)}
                    placeholder={t('member.txnPlaceholder')}
                    required
                  />
                </Field>
              )}

              <Field
                label={`${t('member.proof')} · ${t('common.optional')}`}
                hint={t('member.proofHint')}
              >
                {proofUrl ? (
                  <div className="flex items-center gap-3 rounded-xl border border-cream-300 bg-white p-3">
                    {proofUrl.toLowerCase().endsWith('.pdf') ? (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-maroon-50 text-maroon-700">
                        <FileText className="h-6 w-6" />
                      </div>
                    ) : (
                      <img
                        src={assetUrl(proofUrl)}
                        alt={t('member.proof')}
                        className="h-12 w-12 shrink-0 rounded-lg border border-cream-200 object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-stone-700">
                        {proofName || t('member.proofUploaded')}
                      </p>
                      <a
                        href={assetUrl(proofUrl)}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] font-semibold text-maroon-700 underline-offset-2 hover:underline"
                      >
                        {t('common.view')}
                      </a>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProofUrl('')
                        setProofName('')
                      }}
                      aria-label={t('member.removeProof')}
                      className="rounded-lg p-1.5 text-stone-400 transition hover:bg-red-50 hover:text-red-600"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={proofUploading}
                      onClick={() => scanInputRef.current?.click()}
                      className="inline-flex items-center gap-2 rounded-xl border border-maroon-200 bg-maroon-50 px-3 py-2.5 text-xs font-bold text-maroon-800 transition hover:border-maroon-400 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Camera className="h-4 w-4" />
                      {proofUploading ? t('member.uploadingProof') : t('member.scanReceipt')}
                    </button>
                    <button
                      type="button"
                      disabled={proofUploading}
                      onClick={() => uploadInputRef.current?.click()}
                      className="inline-flex items-center gap-2 rounded-xl border border-cream-300 bg-white px-3 py-2.5 text-xs font-bold text-stone-600 transition hover:border-maroon-200 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Upload className="h-4 w-4" />
                      {t('member.uploadReceipt')}
                    </button>
                  </div>
                )}
              </Field>

              <Field label={t('member.notes')}>
                <Textarea
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder={t('member.notesPlaceholder')}
                  className="min-h-20"
                />
              </Field>

              {formError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[11px] font-medium text-red-700">
                  {formError}
                </div>
              )}

              <Button
                type="submit"
                loading={submitting}
                disabled={proofUploading}
                className="w-full"
              >
                {t('member.submit')}
                {!submitting && <ArrowRight className="h-4 w-4" />}
              </Button>
              <p className="flex items-center justify-center gap-1.5 text-center text-[10px] text-stone-400">
                <QrCode className="h-3.5 w-3.5" />
                {t('footer.transparency')}
              </p>
              <input
                ref={scanInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={uploadProof}
              />
              <input
                ref={uploadInputRef}
                type="file"
                accept="image/*,application/pdf"
                className="hidden"
                onChange={uploadProof}
              />
            </div>
          </form>
        ) : (
          <EmptyState
            icon={<CheckCircle2 className="h-6 w-6" />}
            title={t('member.noDues')}
            description={t('member.allClearText')}
          />
        )}
      </Modal>

      <Modal
        open={successOpen}
        onClose={() => setSuccessOpen(false)}
        title={t('member.paymentSuccessTitle')}
        size="sm"
        footer={
          <Button onClick={() => setSuccessOpen(false)}>
            {t('member.done')}
          </Button>
        }
      >
        <div className="text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-forest-50 text-forest-700">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <p className="mx-auto mt-4 max-w-sm text-sm leading-relaxed text-stone-600">
            {t('member.paymentSuccessText')}
          </p>

          {submittedPayment && (
            <div className="mt-5 rounded-2xl border border-cream-300 bg-white p-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone-400">
                {submittedPayment.label}
              </p>
              <p className="mt-1 font-display text-3xl font-semibold text-maroon-900">
                {money(submittedPayment.amount)}
              </p>
              <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-saffron-100 px-3 py-1 text-[11px] font-bold text-saffron-800">
                <BadgeCheck className="h-3.5 w-3.5" />
                {t('member.paymentSuccessStatus')}
              </span>
            </div>
          )}
        </div>
      </Modal>
    </div>
  )
}
