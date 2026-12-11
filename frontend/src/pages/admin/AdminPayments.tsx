import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import { api, assetUrl, getErrorMessage } from '../../lib/api'
import { monthNames } from '../../lib/i18n'
import type { MemberWithEmail, Payment, PaymentMethod, PaymentStatus } from '../../types'
import { useLanguage } from '../../contexts/LanguageContext'
import { useToast } from '../../contexts/ToastContext'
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
  TableWrap,
  Td,
  Textarea,
  Th,
} from '../../components/ui'

type RecordMethod = 'upi' | 'cash' | 'bank_transfer' | 'administrative'

interface RecordForm {
  member_id: string
  year: string
  month: string
  amount: string
  method: RecordMethod
  transaction_id: string
  notes: string
}

const emptyRecordForm = (): RecordForm => {
  const today = new Date()
  return {
    member_id: '',
    year: String(today.getFullYear()),
    month: String(today.getMonth() + 1),
    amount: '',
    method: 'cash',
    transaction_id: '',
    notes: '',
  }
}

const tabs: { value: 'all' | PaymentStatus; labelKey: string }[] = [
  { value: 'all', labelKey: 'common.all' },
  { value: 'pending', labelKey: 'common.pending' },
  { value: 'verified', labelKey: 'common.verified' },
  { value: 'rejected', labelKey: 'common.rejected' },
]

export function AdminPayments() {
  const { t, money, date, monthYear, language } = useLanguage()
  const { showToast } = useToast()
  const [payments, setPayments] = useState<Payment[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<'all' | PaymentStatus>('pending')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Payment | null>(null)
  const [action, setAction] = useState<'verify' | 'reject' | null>(null)
  const [reason, setReason] = useState('')
  const [notes, setNotes] = useState('')
  const [processing, setProcessing] = useState(false)
  const [formError, setFormError] = useState('')
  const [recordOpen, setRecordOpen] = useState(false)
  const [members, setMembers] = useState<MemberWithEmail[]>([])
  const [membersLoading, setMembersLoading] = useState(false)
  const [recordForm, setRecordForm] = useState<RecordForm>(emptyRecordForm)
  const [recording, setRecording] = useState(false)
  const [recordError, setRecordError] = useState('')

  const methodLabel = (method: PaymentMethod) =>
    method === 'administrative' ? t('admin.methodAdministrative') : method.replaceAll('_', ' ')

  const load = async (term = search) => {
    setLoading(true)
    try {
      const params: Record<string, string | number> = { limit: 500 }
      if (term.trim()) params.search = term.trim()
      const { data } = await api.get<Payment[]>('/api/payments', { params })
      setPayments(data)
      setError('')
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => load(search), 300)
    return () => window.clearTimeout(timer)
  }, [search])

  const filtered = useMemo(() => {
    if (tab === 'all') return payments
    return payments.filter((payment) => payment.status === tab)
  }, [payments, tab])

  const counts = useMemo(
    () => ({
      all: payments.length,
      pending: payments.filter((payment) => payment.status === 'pending').length,
      verified: payments.filter((payment) => payment.status === 'verified').length,
      rejected: payments.filter((payment) => payment.status === 'rejected').length,
    }),
    [payments],
  )

  const openAction = (payment: Payment, type: 'verify' | 'reject') => {
    setSelected(payment)
    setAction(type)
    setReason('')
    setNotes('')
    setFormError('')
  }

  const closeAction = () => {
    setSelected(null)
    setAction(null)
    setFormError('')
  }

  const openRecord = async () => {
    setRecordForm(emptyRecordForm())
    setRecordError('')
    setRecordOpen(true)
    setMembersLoading(true)
    try {
      const { data } = await api.get<MemberWithEmail[]>('/api/admin/members', {
        params: { status: 'active' },
      })
      setMembers(data)
    } catch (requestError) {
      setRecordError(getErrorMessage(requestError))
    } finally {
      setMembersLoading(false)
    }
  }

  const selectMember = (memberId: string) => {
    const member = members.find((item) => String(item.id) === memberId)
    setRecordForm((current) => ({
      ...current,
      member_id: memberId,
      amount: member ? String(member.monthly_contribution) : current.amount,
    }))
  }

  const saveRecordedPayment = async (event: FormEvent) => {
    event.preventDefault()
    setRecordError('')
    if (!recordForm.member_id) {
      setRecordError(t('admin.selectMember'))
      return
    }
    setRecording(true)
    try {
      await api.post('/api/admin/payments', {
        member_id: Number(recordForm.member_id),
        year: Number(recordForm.year),
        month: Number(recordForm.month),
        amount: recordForm.amount ? Number(recordForm.amount) : null,
        method: recordForm.method,
        transaction_id:
          recordForm.method === 'upi' || recordForm.method === 'bank_transfer'
            ? recordForm.transaction_id.trim()
            : null,
        notes: recordForm.notes.trim() || null,
      })
      showToast(t('admin.paymentRecorded'), 'success')
      setRecordOpen(false)
      await load()
    } catch (requestError) {
      setRecordError(getErrorMessage(requestError))
    } finally {
      setRecording(false)
    }
  }

  const submitAction = async () => {
    if (!selected || !action) return
    setFormError('')
    setProcessing(true)
    try {
      if (action === 'verify') {
        await api.post(`/api/payments/${selected.id}/verify`, {
          notes: notes.trim() || null,
        })
        showToast(t('admin.verified'), 'success')
      } else {
        if (reason.trim().length < 3) {
          setFormError(t('error.required'))
          setProcessing(false)
          return
        }
        await api.post(`/api/payments/${selected.id}/reject`, {
          reason: reason.trim(),
        })
        showToast(t('admin.rejected'), 'success')
      }
      closeAction()
      await load()
    } catch (requestError) {
      setFormError(getErrorMessage(requestError))
    } finally {
      setProcessing(false)
    }
  }

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow={t('admin.paymentsNav')}
        title={t('admin.paymentsTitle')}
        subtitle={t('admin.paymentsSubtitle')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              onClick={openRecord}
              icon={<Plus className="h-4 w-4" />}
            >
              {t('admin.recordPayment')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => load()}
              icon={<RefreshCw className="h-4 w-4" />}
            >
              {t('common.refresh')}
            </Button>
          </div>
        }
      />

      <Card className="mb-5 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {tabs.map((item) => (
              <button
                key={item.value}
                onClick={() => setTab(item.value)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  tab === item.value
                    ? 'bg-maroon-700 text-white shadow-sm'
                    : 'bg-cream-100 text-stone-500 hover:bg-cream-200'
                }`}
              >
                {t(item.labelKey)}
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[9px] ${
                    tab === item.value ? 'bg-white/20' : 'bg-white'
                  }`}
                >
                  {counts[item.value]}
                </span>
              </button>
            ))}
          </div>
          <div className="relative w-full lg:max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('admin.searchPayments')}
              className="pl-10"
            />
          </div>
        </div>
      </Card>

      {loading ? (
        <Card>
          <div className="space-y-3 p-5">
            {[0, 1, 2, 3, 4].map((item) => (
              <Skeleton key={item} className="h-14 w-full" />
            ))}
          </div>
        </Card>
      ) : error ? (
        <Card>
          <EmptyState
            icon={<AlertCircle className="h-6 w-6" />}
            title={t('error.generic')}
            description={error}
            action={
              <Button variant="secondary" onClick={() => load()}>
                {t('common.refresh')}
              </Button>
            }
          />
        </Card>
      ) : filtered.length ? (
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-cream-200 px-5 py-3.5">
            <p className="text-[11px] font-semibold text-stone-500">
              {t('common.showing')} {filtered.length}
            </p>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-stone-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              Treasurer verification
            </span>
          </div>
          <TableWrap>
            <thead>
              <tr>
                <Th>{t('common.member')}</Th>
                <Th>{t('admin.paymentMonth')}</Th>
                <Th>{t('common.amount')}</Th>
                <Th>{t('member.paymentMethod')}</Th>
                <Th>{t('admin.txn')}</Th>
                <Th>{t('admin.proof')}</Th>
                <Th>{t('admin.submitted')}</Th>
                <Th>{t('common.status')}</Th>
                <Th>{t('common.actions')}</Th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((payment) => (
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
                  <Td>
                    <span className="inline-flex items-center gap-1.5 text-xs capitalize">
                      <CreditCard className="h-3 w-3 text-stone-400" />
                      {methodLabel(payment.method)}
                    </span>
                  </Td>
                  <Td>
                    <span className="font-mono text-[10px] text-stone-500">
                      {payment.transaction_id || '—'}
                    </span>
                  </Td>
                  <Td>
                    {payment.screenshot_url ? (
                      <a
                        href={assetUrl(payment.screenshot_url)}
                        target="_blank"
                        rel="noreferrer"
                        title={t('admin.viewProof')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-maroon-200 bg-maroon-50 px-2 py-1 text-[10px] font-bold text-maroon-700 transition hover:border-maroon-400"
                      >
                        <ReceiptText className="h-3.5 w-3.5" />
                        {t('common.view')}
                      </a>
                    ) : (
                      <span className="text-[10px] text-stone-400">—</span>
                    )}
                  </Td>
                  <Td className="text-xs text-stone-500">{date(payment.submitted_at)}</Td>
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
                      <p className="mt-1 max-w-[160px] text-[10px] text-red-600">
                        {payment.rejection_reason}
                      </p>
                    )}
                  </Td>
                  <Td>
                    {payment.status === 'pending' ? (
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="secondary"
                          className="h-8 px-2.5 text-[10px]"
                          onClick={() => openAction(payment, 'verify')}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {t('admin.verify')}
                        </Button>
                        <button
                          onClick={() => openAction(payment, 'reject')}
                          className="rounded-lg border border-red-200 p-1.5 text-red-600 transition hover:bg-red-50"
                          aria-label={t('admin.reject')}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <span className="text-[10px] text-stone-400">
                        {payment.verifier_name || '—'}
                      </span>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>
      ) : (
        <Card>
          <EmptyState
            icon={<Clock className="h-6 w-6" />}
            title={t('common.noData')}
            description={t('admin.pendingQueueText')}
            action={
              <Button onClick={openRecord} icon={<Plus className="h-4 w-4" />}>
                {t('admin.recordPayment')}
              </Button>
            }
          />
        </Card>
      )}

      <Modal
        open={Boolean(selected && action)}
        onClose={closeAction}
        title={action === 'verify' ? t('admin.verifyTitle') : t('admin.rejectTitle')}
        subtitle={
          selected
            ? `${selected.member_name} · ${money(selected.amount)} · ${
                selected.year && selected.month
                  ? monthYear(selected.year, selected.month)
                  : ''
              }`
            : undefined
        }
        footer={
          <>
            <Button variant="ghost" onClick={closeAction}>
              {t('common.cancel')}
            </Button>
            <Button
              variant={action === 'verify' ? 'primary' : 'danger'}
              loading={processing}
              onClick={submitAction}
              icon={
                action === 'verify' ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <XCircle className="h-4 w-4" />
                )
              }
            >
              {action === 'verify' ? t('admin.verify') : t('admin.reject')}
            </Button>
          </>
        }
      >
        {selected && (
          <div className="space-y-4">
            <div className="grid gap-2 rounded-xl border border-cream-300 bg-white p-4 text-xs sm:grid-cols-2">
              <p className="text-stone-500">
                {t('common.member')}:{' '}
                <span className="font-semibold text-stone-800">{selected.member_name}</span>
              </p>
              <p className="text-stone-500">
                {t('member.id')}:{' '}
                <span className="font-semibold text-stone-800">{selected.member_code}</span>
              </p>
              <p className="text-stone-500">
                {t('admin.txn')}:{' '}
                <span className="font-mono font-semibold text-stone-800">
                  {selected.transaction_id || '—'}
                </span>
              </p>
              <p className="text-stone-500">
                {t('member.paymentMethod')}:{' '}
                <span className="font-semibold capitalize text-stone-800">
                  {methodLabel(selected.method)}
                </span>
              </p>
              {selected.notes && (
                <p className="text-stone-500 sm:col-span-2">
                  {t('member.notes')}: {selected.notes}
                </p>
              )}
            </div>

            {selected.screenshot_url && (
              <div className="rounded-xl border border-cream-300 bg-white p-3">
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-stone-500">
                  {t('admin.proof')}
                </p>
                {selected.screenshot_url.toLowerCase().endsWith('.pdf') ? (
                  <a
                    href={assetUrl(selected.screenshot_url)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg border border-maroon-200 bg-maroon-50 px-3 py-2 text-xs font-bold text-maroon-700"
                  >
                    <FileText className="h-4 w-4" />
                    {t('admin.viewProof')}
                  </a>
                ) : (
                  <a
                    href={assetUrl(selected.screenshot_url)}
                    target="_blank"
                    rel="noreferrer"
                    className="block overflow-hidden rounded-lg border border-cream-200"
                  >
                    <img
                      src={assetUrl(selected.screenshot_url)}
                      alt={t('admin.proof')}
                      className="max-h-60 w-full object-contain"
                    />
                  </a>
                )}
              </div>
            )}

            {action === 'verify' ? (
              <>
                <p className="text-sm leading-relaxed text-stone-600">{t('admin.verifyText')}</p>
                <Field label={t('member.notes')}>
                  <Textarea
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder={t('member.notesPlaceholder')}
                    className="min-h-20"
                  />
                </Field>
              </>
            ) : (
              <Field label={t('admin.rejectReason')} required>
                <Textarea
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder={t('admin.rejectPlaceholder')}
                  required
                />
              </Field>
            )}
            {formError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
                {formError}
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={recordOpen}
        onClose={() => setRecordOpen(false)}
        title={t('admin.recordPaymentTitle')}
        subtitle={t('admin.recordPaymentText')}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRecordOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              loading={recording}
              icon={<Plus className="h-4 w-4" />}
              onClick={() =>
                (
                  document.getElementById('record-payment-form') as HTMLFormElement | null
                )?.requestSubmit()
              }
            >
              {t('admin.recordPayment')}
            </Button>
          </>
        }
      >
        <form
          id="record-payment-form"
          onSubmit={saveRecordedPayment}
          className="space-y-4"
        >
          <Field label={t('admin.selectMember')} required>
            <Select
              value={recordForm.member_id}
              onChange={(event) => selectMember(event.target.value)}
              disabled={membersLoading}
              required
            >
              <option value="">
                {membersLoading
                  ? t('common.loading')
                  : t('admin.selectMemberPlaceholder')}
              </option>
              {members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.full_name} · {member.member_code}
                </option>
              ))}
            </Select>
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('admin.paymentMonth')} required>
              <div className="grid grid-cols-2 gap-2">
                <Select
                  value={recordForm.month}
                  onChange={(event) =>
                    setRecordForm((current) => ({
                      ...current,
                      month: event.target.value,
                    }))
                  }
                >
                  {monthNames(language).map((name, index) => (
                    <option key={name} value={index + 1}>
                      {name}
                    </option>
                  ))}
                </Select>
                <Input
                  type="number"
                  min="2020"
                  max={new Date().getFullYear()}
                  value={recordForm.year}
                  onChange={(event) =>
                    setRecordForm((current) => ({
                      ...current,
                      year: event.target.value,
                    }))
                  }
                  required
                />
              </div>
            </Field>
            <Field label={t('common.amount')} hint={t('admin.amountOptionalHint')}>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={recordForm.amount}
                onChange={(event) =>
                  setRecordForm((current) => ({
                    ...current,
                    amount: event.target.value,
                  }))
                }
                placeholder="0.00"
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('member.paymentMethod')} required>
              <Select
                value={recordForm.method}
                onChange={(event) =>
                  setRecordForm((current) => ({
                    ...current,
                    method: event.target.value as RecordMethod,
                  }))
                }
              >
                <option value="cash">{t('member.cash')}</option>
                <option value="upi">{t('member.upi')}</option>
                <option value="bank_transfer">{t('member.bank')}</option>
                <option value="administrative">
                  {t('admin.methodAdministrative')}
                </option>
              </Select>
            </Field>
            {(recordForm.method === 'upi' || recordForm.method === 'bank_transfer') && (
              <Field label={t('admin.txn')} required>
                <Input
                  value={recordForm.transaction_id}
                  onChange={(event) =>
                    setRecordForm((current) => ({
                      ...current,
                      transaction_id: event.target.value,
                    }))
                  }
                  required
                />
              </Field>
            )}
          </div>

          <Field label={t('member.notes')}>
            <Textarea
              value={recordForm.notes}
              onChange={(event) =>
                setRecordForm((current) => ({
                  ...current,
                  notes: event.target.value,
                }))
              }
              placeholder={t('member.notesPlaceholder')}
              className="min-h-20"
            />
          </Field>

          <p className="rounded-xl border border-cream-300 bg-cream-50 px-3 py-2.5 text-[11px] leading-relaxed text-stone-500">
            {t('admin.recordPaymentHelp')}
          </p>

          {recordError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
              {recordError}
            </div>
          )}
        </form>
      </Modal>
    </div>
  )
}
