import { useEffect, useState } from 'react'
import {
  AlertCircle,
  Download,
  FileBarChart,
  FileSpreadsheet,
  FileText,
  IndianRupee,
  ReceiptText,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { api, downloadReport, getErrorMessage } from '../../lib/api'
import type { ReportSummary } from '../../types'
import { useLanguage } from '../../contexts/LanguageContext'
import { useToast } from '../../contexts/ToastContext'
import { monthNames } from '../../lib/i18n'
import {
  Button,
  Card,
  EmptyState,
  Field,
  PageHeader,
  Select,
  Skeleton,
  StatCard,
} from '../../components/ui'

export function AdminReports() {
  const { t, money, date, language } = useLanguage()
  const { showToast } = useToast()
  const now = new Date()
  const [reportType, setReportType] = useState<'monthly' | 'yearly'>('monthly')
  const [year, setYear] = useState(String(now.getFullYear()))
  const [month, setMonth] = useState(String(now.getMonth() + 1))
  const [summary, setSummary] = useState<ReportSummary | null>(null)
  const [loading, setLoading] = useState(false)
  const [downloading, setDownloading] = useState<'pdf' | 'xlsx' | null>(null)
  const [error, setError] = useState('')

  const loadSummary = async () => {
    setLoading(true)
    setError('')
    try {
      const params: Record<string, string | number> = { year: Number(year) }
      if (reportType === 'monthly') params.month = Number(month)
      const { data } = await api.get<ReportSummary>('/api/reports/summary', { params })
      setSummary(data)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadSummary()
  }, [reportType, year, month])

  const download = async (format: 'pdf' | 'xlsx') => {
    setDownloading(format)
    try {
      const path =
        reportType === 'monthly'
          ? `/api/reports/monthly?year=${year}&month=${month}&format=${format}`
          : `/api/reports/yearly?year=${year}&format=${format}`
      const slug = reportType === 'monthly' ? `${year}-${month.padStart(2, '0')}` : year
      await downloadReport(path, `MSB-financial-${slug}.${format}`)
      showToast(t('admin.reportHint'), 'success')
    } catch (requestError) {
      showToast(getErrorMessage(requestError), 'error')
    } finally {
      setDownloading(null)
    }
  }

  const years = Array.from({ length: 6 }, (_, index) => now.getFullYear() - index)

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow={t('admin.reportsNav')}
        title={t('admin.reportsTitle')}
        subtitle={t('admin.reportsSubtitle')}
      />

      <div className="grid gap-5 xl:grid-cols-[0.75fr_1.25fr]">
        <Card className="p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-maroon-50 text-maroon-700">
              <FileBarChart className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-maroon-900">
                {t('admin.generateReport')}
              </h2>
              <p className="text-[11px] text-stone-500">{t('admin.reportHint')}</p>
            </div>
          </div>

          <div className="mt-6 space-y-4">
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-cream-100 p-1">
              {(['monthly', 'yearly'] as const).map((value) => (
                <button
                  key={value}
                  onClick={() => setReportType(value)}
                  className={`rounded-lg px-3 py-2 text-xs font-bold transition ${
                    reportType === value
                      ? 'bg-white text-maroon-800 shadow-sm'
                      : 'text-stone-500'
                  }`}
                >
                  {value === 'monthly' ? t('admin.monthlyReport') : t('admin.yearlyReport')}
                </button>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('common.year')}>
                <Select value={year} onChange={(event) => setYear(event.target.value)}>
                  {years.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </Select>
              </Field>
              {reportType === 'monthly' && (
                <Field label={t('common.month')}>
                  <Select value={month} onChange={(event) => setMonth(event.target.value)}>
                    {monthNames(language).map((name, index) => (
                      <option key={name} value={index + 1}>
                        {name}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <Button
                variant="secondary"
                loading={downloading === 'pdf'}
                onClick={() => download('pdf')}
                icon={<FileText className="h-4 w-4" />}
              >
                {t('admin.downloadPdf')}
              </Button>
              <Button
                variant="gold"
                loading={downloading === 'xlsx'}
                onClick={() => download('xlsx')}
                icon={<FileSpreadsheet className="h-4 w-4" />}
              >
                {t('admin.downloadExcel')}
              </Button>
            </div>
          </div>

          <div className="mt-6 rounded-2xl border border-forest-200 bg-forest-50 p-4">
            <p className="flex items-start gap-2 text-[11px] leading-relaxed text-forest-700">
              <Download className="mt-0.5 h-4 w-4 shrink-0" />
              {t('footer.transparency')}
            </p>
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-saffron-700">
                {t('admin.period')}
              </p>
              <h2 className="mt-1 font-display text-2xl font-semibold text-maroon-900">
                {summary?.period ||
                  (reportType === 'monthly'
                    ? `${monthNames(language)[Number(month) - 1]} ${year}`
                    : year)}
              </h2>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-saffron-50 text-saffron-700">
              <ReceiptText className="h-5 w-5" />
            </div>
          </div>

          {loading ? (
            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              {[0, 1, 2, 3].map((item) => (
                <Skeleton key={item} className="h-24 w-full" />
              ))}
            </div>
          ) : error ? (
            <EmptyState
              icon={<AlertCircle className="h-6 w-6" />}
              title={t('error.generic')}
              description={error}
              action={
                <Button variant="secondary" onClick={loadSummary}>
                  {t('common.refresh')}
                </Button>
              }
            />
          ) : summary ? (
            <>
              <div className="mt-7 grid gap-4 sm:grid-cols-2">
                <StatCard
                  label={t('admin.totalIncome')}
                  value={money(summary.total_income)}
                  icon={<TrendingUp className="h-[18px] w-[18px]" />}
                  tone="forest"
                />
                <StatCard
                  label={t('admin.totalExpenses')}
                  value={money(summary.total_expenses)}
                  icon={<TrendingDown className="h-[18px] w-[18px]" />}
                  tone="gold"
                />
                <StatCard
                  label={t('admin.netBalance')}
                  value={money(summary.net_balance)}
                  icon={<Wallet className="h-[18px] w-[18px]" />}
                  tone="maroon"
                />
                <StatCard
                  label={t('admin.paymentCount')}
                  value={String(summary.payment_count)}
                  hint={`${summary.expense_count} ${t('admin.expenseCount')}`}
                  icon={<IndianRupee className="h-[18px] w-[18px]" />}
                  tone="neutral"
                />
              </div>
              <div className="mt-6 flex items-center justify-between rounded-xl border border-cream-300 bg-cream-50 px-4 py-3 text-[11px] text-stone-500">
                <span>{t('admin.reportHint')}</span>
                <span>{summary.generated_at ? date(summary.generated_at) : ''}</span>
              </div>
            </>
          ) : null}
        </Card>
      </div>
    </div>
  )
}
