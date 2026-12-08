import { useEffect, useState, type FormEvent } from 'react'
import { api, getErrorMessage } from '../lib/api'
import { useLanguage } from '../contexts/LanguageContext'
import { useToast } from '../contexts/ToastContext'
import { Button, Field, Input, Modal, Textarea } from './ui'

const todayISO = () => new Date().toISOString().slice(0, 10)

interface AddMoneyModalProps {
  open: boolean
  onClose: () => void
  currentBalance: number
  onSuccess: () => Promise<void> | void
}

export function AddMoneyModal({
  open,
  onClose,
  currentBalance,
  onSuccess,
}: AddMoneyModalProps) {
  const { t, money } = useLanguage()
  const { showToast } = useToast()
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('Donation')
  const [amount, setAmount] = useState('')
  const [entryDate, setEntryDate] = useState(todayISO())
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (open) {
      setTitle('')
      setCategory('Donation')
      setAmount('')
      setEntryDate(todayISO())
      setNotes('')
      setError('')
    }
  }, [open])

  const parsedAmount = Number(amount)
  const projectedBalance =
    Number.isFinite(parsedAmount) && parsedAmount > 0
      ? Number(currentBalance) + parsedAmount
      : Number(currentBalance)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError(t('error.required'))
      return
    }
    setSaving(true)
    try {
      await api.post('/api/funds/add', {
        title: title.trim(),
        category: category.trim() || 'Manual Fund',
        amount: parsedAmount,
        entry_date: entryDate,
        notes: notes.trim() || null,
      })
      showToast(t('admin.moneyAdded'), 'success')
      onClose()
      await onSuccess()
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('admin.addMoney')}
      subtitle={t('admin.addMoneySubtitle')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            loading={saving}
            onClick={() =>
              (document.getElementById('add-money-form') as HTMLFormElement | null)?.requestSubmit()
            }
          >
            {t('admin.addMoney')}
          </Button>
        </>
      }
    >
      <form id="add-money-form" onSubmit={submit} className="space-y-4">
        <div className="flex items-center justify-between rounded-xl border border-cream-300 bg-cream-50 px-4 py-3 text-xs">
          <div>
            <p className="text-stone-500">{t('admin.currentBalance')}</p>
            <p className="mt-0.5 font-display text-lg font-semibold text-maroon-900">
              {money(currentBalance)}
            </p>
          </div>
          {parsedAmount > 0 && (
            <div className="text-right">
              <p className="text-stone-500">{t('admin.newBalance')}</p>
              <p className="mt-0.5 font-display text-lg font-semibold text-forest-700">
                {money(projectedBalance)}
              </p>
            </div>
          )}
        </div>

        <Field label={t('admin.fundSourceTitle')} required>
          <Input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={t('admin.fundSourcePlaceholder')}
            required
            minLength={2}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('admin.category')} required>
            <Input
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              placeholder={t('admin.fundCategoryPlaceholder')}
              required
              minLength={2}
            />
          </Field>
          <Field label={t('common.amount')} required>
            <Input
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="500.00"
              required
            />
          </Field>
        </div>

        <Field label={t('common.date')} required>
          <Input
            type="date"
            value={entryDate}
            onChange={(event) => setEntryDate(event.target.value)}
            required
          />
        </Field>

        <Field label={t('admin.notesOptional')}>
          <Textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            className="min-h-20"
          />
        </Field>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
            {error}
          </div>
        )}
      </form>
    </Modal>
  )
}

interface ChangeBalanceModalProps {
  open: boolean
  onClose: () => void
  currentBalance: number
  onSuccess: () => Promise<void> | void
}

export function ChangeBalanceModal({
  open,
  onClose,
  currentBalance,
  onSuccess,
}: ChangeBalanceModalProps) {
  const { t, money } = useLanguage()
  const { showToast } = useToast()
  const [targetBalance, setTargetBalance] = useState('')
  const [reason, setReason] = useState('Balance adjustment')
  const [entryDate, setEntryDate] = useState(todayISO())
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (open) {
      setTargetBalance(String(Number(currentBalance).toFixed(2)))
      setReason('Balance adjustment')
      setEntryDate(todayISO())
      setNotes('')
      setError('')
    }
  }, [open, currentBalance])

  const parsedTarget = Number(targetBalance)
  const delta = Number.isFinite(parsedTarget)
    ? parsedTarget - Number(currentBalance)
    : 0

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    if (!Number.isFinite(parsedTarget) || parsedTarget < 0) {
      setError(t('error.required'))
      return
    }
    setSaving(true)
    try {
      await api.post('/api/funds/adjust-balance', {
        target_balance: parsedTarget,
        reason: reason.trim() || 'Balance adjustment',
        entry_date: entryDate,
        notes: notes.trim() || null,
      })
      showToast(t('admin.balanceUpdated'), 'success')
      onClose()
      await onSuccess()
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('admin.changeBalance')}
      subtitle={t('admin.changeBalanceSubtitle')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            loading={saving}
            onClick={() =>
              (
                document.getElementById('change-balance-form') as HTMLFormElement | null
              )?.requestSubmit()
            }
          >
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form id="change-balance-form" onSubmit={submit} className="space-y-4">
        <div className="flex items-center justify-between rounded-xl border border-cream-300 bg-cream-50 px-4 py-3 text-xs">
          <div>
            <p className="text-stone-500">{t('admin.currentBalance')}</p>
            <p className="mt-0.5 font-display text-lg font-semibold text-maroon-900">
              {money(currentBalance)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-stone-500">{t('admin.balanceDifference')}</p>
            <p
              className={`mt-0.5 font-display text-lg font-semibold ${
                delta > 0
                  ? 'text-forest-700'
                  : delta < 0
                    ? 'text-red-700'
                    : 'text-stone-500'
              }`}
            >
              {delta > 0 ? '+' : ''}
              {money(delta)}
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('admin.newBalance')} required>
            <Input
              type="number"
              min="0"
              step="0.01"
              value={targetBalance}
              onChange={(event) => setTargetBalance(event.target.value)}
              required
            />
          </Field>
          <Field label={t('common.date')} required>
            <Input
              type="date"
              value={entryDate}
              onChange={(event) => setEntryDate(event.target.value)}
              required
            />
          </Field>
        </div>

        <Field label={t('admin.adjustReason')} required>
          <Input
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder={t('admin.adjustReasonPlaceholder')}
            required
            minLength={2}
          />
        </Field>

        <Field label={t('admin.notesOptional')}>
          <Textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            className="min-h-20"
          />
        </Field>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
            {error}
          </div>
        )}
      </form>
    </Modal>
  )
}
