import { useEffect, useState } from 'react'
import {
  AlertCircle,
  CalendarDays,
  IndianRupee,
  Landmark,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { api, getErrorMessage } from '../../lib/api'
import type { FundEntry, FundLedger } from '../../types'
import { useAuth } from '../../contexts/AuthContext'
import { useLanguage } from '../../contexts/LanguageContext'
import { useToast } from '../../contexts/ToastContext'
import { AddMoneyModal, ChangeBalanceModal } from '../../components/FundModals'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  PageHeader,
  Skeleton,
  StatCard,
  TableWrap,
  Td,
  Th,
} from '../../components/ui'

export function AdminFunds() {
  const { t, money, date } = useLanguage()
  const { user } = useAuth()
  const { showToast } = useToast()
  const [ledger, setLedger] = useState<FundLedger | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [adjustOpen, setAdjustOpen] = useState(false)
  const [deleting, setDeleting] = useState<FundEntry | null>(null)
  const [saving, setSaving] = useState(false)

  const isAdmin = user?.role === 'admin'

  const load = async () => {
    setLoading(true)
    try {
      const { data } = await api.get<FundLedger>('/api/funds')
      setLedger(data)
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

  const remove = async () => {
    if (!deleting) return
    setSaving(true)
    try {
      await api.delete(`/api/funds/${deleting.id}`)
      showToast(t('admin.fundDeleted'), 'success')
      setDeleting(null)
      await load()
    } catch (requestError) {
      showToast(getErrorMessage(requestError), 'error')
    } finally {
      setSaving(false)
    }
  }

  const currentBalance = Number(ledger?.available_balance ?? 0)

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow={t('admin.fundsNav')}
        title={t('admin.fundsTitle')}
        subtitle={t('admin.fundsSubtitle')}
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={load}
              icon={<RefreshCw className="h-4 w-4" />}
            >
              {t('common.refresh')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAdjustOpen(true)}
              icon={<SlidersHorizontal className="h-4 w-4" />}
              disabled={!ledger}
            >
              {t('admin.changeBalance')}
            </Button>
            <Button
              size="sm"
              onClick={() => setAddOpen(true)}
              icon={<Plus className="h-4 w-4" />}
              disabled={!ledger}
            >
              {t('admin.addMoney')}
            </Button>
          </>
        }
      />

      {loading ? (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((item) => (
              <Skeleton key={item} className="h-28 w-full" />
            ))}
          </div>
          <Skeleton className="h-64 w-full" />
        </div>
      ) : error || !ledger ? (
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
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label={t('admin.balance')}
              value={money(ledger.available_balance)}
              icon={<Wallet className="h-[18px] w-[18px]" />}
              tone="maroon"
            />
            <StatCard
              label={t('admin.totalIncome')}
              value={money(ledger.total_income)}
              icon={<TrendingUp className="h-[18px] w-[18px]" />}
              tone="forest"
            />
            <StatCard
              label={t('admin.verifiedContributionsTotal')}
              value={money(ledger.verified_payments_total)}
              icon={<IndianRupee className="h-[18px] w-[18px]" />}
              tone="neutral"
            />
            <StatCard
              label={t('admin.manualFundsTotal')}
              value={money(ledger.manual_funds_total)}
              icon={<Landmark className="h-[18px] w-[18px]" />}
              tone="gold"
              hint={`${ledger.entries.length} ${t('admin.fundEntriesCount')}`}
            />
          </div>

          <Card className="mt-6 overflow-hidden">
            {ledger.entries.length ? (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>{t('common.date')}</Th>
                    <Th>{t('admin.fundSourceTitle')}</Th>
                    <Th>{t('admin.category')}</Th>
                    <Th>{t('common.status')}</Th>
                    <Th>{t('admin.recordedBy')}</Th>
                    <Th>{t('common.amount')}</Th>
                    {isAdmin && <Th>{t('common.actions')}</Th>}
                  </tr>
                </thead>
                <tbody>
                  {ledger.entries.map((entry) => {
                    const amount = Number(entry.amount)
                    return (
                      <tr key={entry.id} className="transition hover:bg-cream-50">
                        <Td>
                          <div className="flex items-center gap-2 text-xs text-stone-500">
                            <CalendarDays className="h-3.5 w-3.5 text-stone-400" />
                            {date(entry.entry_date)}
                          </div>
                        </Td>
                        <Td>
                          <p className="font-semibold text-stone-800">{entry.title}</p>
                          {entry.notes && (
                            <p className="mt-0.5 line-clamp-1 max-w-xs text-[10px] text-stone-400">
                              {entry.notes}
                            </p>
                          )}
                        </Td>
                        <Td>
                          <Badge status="neutral" label={entry.category} />
                        </Td>
                        <Td>
                          <Badge
                            status={entry.entry_type === 'addition' ? 'verified' : 'pending'}
                            label={
                              entry.entry_type === 'addition'
                                ? t('admin.fundTypeAddition')
                                : t('admin.fundTypeAdjustment')
                            }
                          />
                        </Td>
                        <Td className="text-xs text-stone-600">
                          {entry.recorded_by_name || '—'}
                        </Td>
                        <Td
                          className={`font-bold ${
                            amount >= 0 ? 'text-forest-700' : 'text-red-700'
                          }`}
                        >
                          {amount > 0 ? '+' : ''}
                          {money(amount)}
                        </Td>
                        {isAdmin && (
                          <Td>
                            <button
                              onClick={() => setDeleting(entry)}
                              className="rounded-lg border border-red-200 p-1.5 text-red-500 transition hover:bg-red-50"
                              aria-label={t('common.delete')}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </Td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </TableWrap>
            ) : (
              <EmptyState
                icon={<Wallet className="h-6 w-6" />}
                title={t('common.noData')}
                description={t('admin.fundsSubtitle')}
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button
                      variant="outline"
                      onClick={() => setAdjustOpen(true)}
                      icon={<SlidersHorizontal className="h-4 w-4" />}
                    >
                      {t('admin.changeBalance')}
                    </Button>
                    <Button onClick={() => setAddOpen(true)} icon={<Plus className="h-4 w-4" />}>
                      {t('admin.addMoney')}
                    </Button>
                  </div>
                }
              />
            )}
          </Card>
        </>
      )}

      <AddMoneyModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        currentBalance={currentBalance}
        onSuccess={load}
      />

      <ChangeBalanceModal
        open={adjustOpen}
        onClose={() => setAdjustOpen(false)}
        currentBalance={currentBalance}
        onSuccess={load}
      />

      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={t('admin.deleteFundTitle')}
        subtitle={deleting?.title}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              loading={saving}
              onClick={remove}
              icon={<Trash2 className="h-4 w-4" />}
            >
              {t('common.delete')}
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-stone-600">{t('admin.deleteFundText')}</p>
      </Modal>
    </div>
  )
}
