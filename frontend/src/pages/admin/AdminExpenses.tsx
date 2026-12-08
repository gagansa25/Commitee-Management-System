import { useEffect, useState, type FormEvent } from 'react'
import {
  AlertCircle,
  CalendarDays,
  Pencil,
  Plus,
  ReceiptIndianRupee,
  RefreshCw,
  Trash2,
  Wallet,
} from 'lucide-react'
import { api, getErrorMessage } from '../../lib/api'
import type { Expense } from '../../types'
import { useAuth } from '../../contexts/AuthContext'
import { useLanguage } from '../../contexts/LanguageContext'
import { useToast } from '../../contexts/ToastContext'
import { monthNames } from '../../lib/i18n'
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
} from '../../components/ui'

interface ExpenseForm {
  title: string
  category: string
  amount: string
  expense_date: string
  description: string
  receipt_url: string
}

const currentDate = () => new Date().toISOString().slice(0, 10)

const emptyForm = (): ExpenseForm => ({
  title: '',
  category: '',
  amount: '',
  expense_date: currentDate(),
  description: '',
  receipt_url: '',
})

export function AdminExpenses() {
  const { t, money, date, language } = useLanguage()
  const { user } = useAuth()
  const { showToast } = useToast()
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [year, setYear] = useState(String(new Date().getFullYear()))
  const [month, setMonth] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Expense | null>(null)
  const [deleting, setDeleting] = useState<Expense | null>(null)
  const [form, setForm] = useState<ExpenseForm>(emptyForm())
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const isAdmin = user?.role === 'admin'

  const load = async () => {
    setLoading(true)
    try {
      const params: Record<string, string | number> = { year: Number(year) }
      if (month) params.month = Number(month)
      const { data } = await api.get<Expense[]>('/api/expenses', { params })
      setExpenses(data)
      setError('')
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [year, month])

  const total = expenses.reduce((sum, item) => sum + Number(item.amount), 0)
  const categories = new Set(expenses.map((item) => item.category)).size

  const openCreate = () => {
    setEditing(null)
    setForm(emptyForm())
    setFormError('')
    setModalOpen(true)
  }

  const openEdit = (expense: Expense) => {
    setEditing(expense)
    setForm({
      title: expense.title,
      category: expense.category,
      amount: String(expense.amount),
      expense_date: expense.expense_date,
      description: expense.description || '',
      receipt_url: expense.receipt_url || '',
    })
    setFormError('')
    setModalOpen(true)
  }

  const update = (key: keyof ExpenseForm) => (value: string) =>
    setForm((current) => ({ ...current, [key]: value }))

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setFormError('')
    setSaving(true)
    try {
      const payload = {
        title: form.title.trim(),
        category: form.category.trim(),
        amount: Number(form.amount),
        expense_date: form.expense_date,
        description: form.description.trim() || null,
        receipt_url: form.receipt_url.trim() || null,
      }
      if (editing) {
        await api.patch(`/api/expenses/${editing.id}`, payload)
        showToast(t('admin.expenseUpdated'), 'success')
      } else {
        await api.post('/api/expenses', payload)
        showToast(t('admin.expenseAdded'), 'success')
      }
      setModalOpen(false)
      await load()
    } catch (requestError) {
      setFormError(getErrorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!deleting) return
    setSaving(true)
    try {
      await api.delete(`/api/expenses/${deleting.id}`)
      showToast(t('admin.expenseDeleted'), 'success')
      setDeleting(null)
      await load()
    } catch (requestError) {
      showToast(getErrorMessage(requestError), 'error')
    } finally {
      setSaving(false)
    }
  }

  const years = Array.from({ length: 5 }, (_, index) => new Date().getFullYear() - index)

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow={t('admin.expensesNav')}
        title={t('admin.expensesTitle')}
        subtitle={t('admin.expensesSubtitle')}
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => load()}
              icon={<RefreshCw className="h-4 w-4" />}
            >
              {t('common.refresh')}
            </Button>
            <Button size="sm" onClick={openCreate} icon={<Plus className="h-4 w-4" />}>
              {t('admin.addExpense')}
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label={t('common.total')}
          value={money(total)}
          icon={<Wallet className="h-[18px] w-[18px]" />}
          tone="gold"
        />
        <StatCard
          label={t('admin.expenseCount')}
          value={String(expenses.length)}
          icon={<ReceiptIndianRupee className="h-[18px] w-[18px]" />}
          tone="maroon"
        />
        <StatCard
          label={t('admin.category')}
          value={String(categories)}
          icon={<CalendarDays className="h-[18px] w-[18px]" />}
          tone="neutral"
        />
      </div>

      <Card className="my-5 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Field label={t('common.year')} className="sm:w-40">
            <Select value={year} onChange={(event) => setYear(event.target.value)}>
              {years.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('common.month')} className="sm:w-48">
            <Select value={month} onChange={(event) => setMonth(event.target.value)}>
              <option value="">{t('common.all')}</option>
              {monthNames(language).map((name, index) => (
                <option key={name} value={index + 1}>
                  {name}
                </option>
              ))}
            </Select>
          </Field>
          <div className="ml-auto rounded-xl bg-cream-100 px-4 py-2.5 text-right">
            <p className="text-[9px] font-bold uppercase tracking-wider text-stone-400">
              {t('common.total')}
            </p>
            <p className="text-sm font-bold text-maroon-800">{money(total)}</p>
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
              <Button variant="secondary" onClick={load}>
                {t('common.refresh')}
              </Button>
            }
          />
        </Card>
      ) : expenses.length ? (
        <Card className="overflow-hidden">
          <TableWrap>
            <thead>
              <tr>
                <Th>{t('common.date')}</Th>
                <Th>{t('admin.expenseTitle')}</Th>
                <Th>{t('admin.category')}</Th>
                <Th>{t('common.amount')}</Th>
                <Th>{t('common.actions')}</Th>
              </tr>
            </thead>
            <tbody>
              {expenses.map((expense) => (
                <tr key={expense.id} className="transition hover:bg-cream-50">
                  <Td>
                    <div className="flex items-center gap-2 text-xs text-stone-500">
                      <CalendarDays className="h-3.5 w-3.5 text-stone-400" />
                      {date(expense.expense_date)}
                    </div>
                  </Td>
                  <Td>
                    <p className="font-semibold text-stone-800">{expense.title}</p>
                    {expense.description && (
                      <p className="mt-0.5 line-clamp-1 max-w-xs text-[10px] text-stone-400">
                        {expense.description}
                      </p>
                    )}
                  </Td>
                  <Td>
                    <Badge status="neutral" label={expense.category} />
                  </Td>
                  <Td className="font-bold text-maroon-800">{money(expense.amount)}</Td>
                  <Td>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => openEdit(expense)}
                        className="rounded-lg border border-cream-300 p-1.5 text-stone-500 transition hover:border-maroon-200 hover:text-maroon-700"
                        aria-label={t('common.edit')}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      {isAdmin && (
                        <button
                          onClick={() => setDeleting(expense)}
                          className="rounded-lg border border-red-200 p-1.5 text-red-500 transition hover:bg-red-50"
                          aria-label={t('common.delete')}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>
      ) : (
        <Card>
          <EmptyState
            icon={<ReceiptIndianRupee className="h-6 w-6" />}
            title={t('common.noData')}
            description={t('admin.expensesSubtitle')}
            action={
              <Button onClick={openCreate} icon={<Plus className="h-4 w-4" />}>
                {t('admin.addExpense')}
              </Button>
            }
          />
        </Card>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t('admin.editExpense') : t('admin.addExpense')}
        subtitle={t('admin.expensesSubtitle')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              loading={saving}
              onClick={() =>
                (document.getElementById('expense-form') as HTMLFormElement | null)?.requestSubmit()
              }
            >
              {t('common.save')}
            </Button>
          </>
        }
      >
        <form id="expense-form" onSubmit={save} className="space-y-4">
          <Field label={t('admin.expenseTitle')} required>
            <Input
              value={form.title}
              onChange={(event) => update('title')(event.target.value)}
              required
              minLength={2}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('admin.category')} required>
              <Input
                value={form.category}
                onChange={(event) => update('category')(event.target.value)}
                placeholder={t('admin.categoryPlaceholder')}
                required
              />
            </Field>
            <Field label={t('common.amount')} required>
              <Input
                type="number"
                min="1"
                step="0.01"
                value={form.amount}
                onChange={(event) => update('amount')(event.target.value)}
                required
              />
            </Field>
          </div>
          <Field label={t('common.date')} required>
            <Input
              type="date"
              value={form.expense_date}
              onChange={(event) => update('expense_date')(event.target.value)}
              required
            />
          </Field>
          <Field label={t('admin.description')}>
            <Textarea
              value={form.description}
              onChange={(event) => update('description')(event.target.value)}
              className="min-h-20"
            />
          </Field>
          <Field label={t('admin.receiptUrl')}>
            <Input
              type="url"
              value={form.receipt_url}
              onChange={(event) => update('receipt_url')(event.target.value)}
              placeholder="https://"
            />
          </Field>
          {formError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
              {formError}
            </div>
          )}
        </form>
      </Modal>

      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={t('admin.deleteExpenseTitle')}
        subtitle={deleting?.title}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" loading={saving} onClick={remove} icon={<Trash2 className="h-4 w-4" />}>
              {t('common.delete')}
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-stone-600">{t('admin.deleteExpenseText')}</p>
      </Modal>
    </div>
  )
}
