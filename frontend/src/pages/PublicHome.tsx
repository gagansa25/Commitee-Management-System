import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Copy,
  Eye,
  HeartHandshake,
  Landmark,
  LockKeyhole,
  MapPin,
  QrCode,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react'
import { api, assetUrl } from '../lib/api'
import type { PublicDashboard, UpiInfo } from '../types'
import { useLanguage } from '../contexts/LanguageContext'
import { useToast } from '../contexts/ToastContext'
import { CashflowChart, ExpenseDonut, ExpenseLegend } from '../components/Charts'
import { Badge, Button, Card, ProgressBar, SectionHeading, Skeleton } from '../components/ui'
import { Emblem } from '../components/Logo'

function Ornament({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
      <circle cx="60" cy="60" r="58" stroke="currentColor" strokeWidth="1" />
      <circle cx="60" cy="60" r="44" stroke="currentColor" strokeWidth=".7" />
      {Array.from({ length: 12 }).map((_, index) => (
        <ellipse
          key={index}
          cx="60"
          cy="26"
          rx="7"
          ry="16"
          stroke="currentColor"
          strokeWidth=".8"
          transform={`rotate(${index * 30} 60 60)`}
        />
      ))}
      <circle cx="60" cy="60" r="8" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  )
}

export function PublicHome() {
  const { t, money, date, monthYear } = useLanguage()
  const { showToast } = useToast()
  const [data, setData] = useState<PublicDashboard | null>(null)
  const [upi, setUpi] = useState<UpiInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([
      api.get<PublicDashboard>('/api/public/dashboard'),
      api.get<UpiInfo>('/api/public/payment-info'),
    ])
      .then(([dashboardResponse, upiResponse]) => {
        if (!active) return
        setData(dashboardResponse.data)
        setUpi(upiResponse.data)
      })
      .catch(() => {
        if (active) setError('Unable to load the public ledger. Please ensure the API is running.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const copyUpi = async () => {
    if (!upi) return
    await navigator.clipboard.writeText(upi.upi_id)
    showToast(t('common.copied'), 'success')
  }

  return (
    <div id="home" className="overflow-hidden">
      {/* Hero */}
      <section className="relative bg-cream-50">
        <div className="pointer-events-none absolute inset-0 opacity-50 [background-image:radial-gradient(circle_at_10%_10%,rgba(228,166,44,0.18),transparent_26%),radial-gradient(circle_at_88%_20%,rgba(112,26,26,0.10),transparent_28%)]" />
        <div className="pointer-events-none absolute -left-20 top-32 hidden h-80 w-80 text-saffron-400/20 lg:block">
          <Ornament className="h-full w-full animate-[spin_60s_linear_infinite]" />
        </div>
        <div className="pointer-events-none absolute -right-24 top-8 hidden h-96 w-96 text-maroon-700/[0.08] xl:block">
          <Ornament className="h-full w-full" />
        </div>

        <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-4 pb-20 pt-14 sm:px-6 lg:grid-cols-[1.08fr_0.92fr] lg:px-8 lg:pb-28 lg:pt-20">
          <div className="animate-fade-up">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-saffron-300/60 bg-saffron-50 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-saffron-800">
              <Sparkles className="h-3.5 w-3.5" />
              {t('hero.eyebrow')}
            </div>
            <h1 className="font-display text-[2.7rem] font-semibold leading-[1.06] tracking-tight text-maroon-950 sm:text-6xl lg:text-[4.1rem]">
              {t('hero.title')}
              <br />
              <span className="relative inline-block text-maroon-700">
                {t('hero.accent')}
                <svg
                  viewBox="0 0 300 12"
                  preserveAspectRatio="none"
                  className="absolute -bottom-1 left-0 h-2.5 w-full text-saffron-400"
                >
                  <path
                    d="M2 9c55-7 95-7 148-3 53 4 96 2 148-4"
                    stroke="currentColor"
                    strokeWidth="4"
                    strokeLinecap="round"
                    fill="none"
                  />
                </svg>
              </span>
            </h1>
            <p className="mt-7 max-w-xl text-[15px] leading-relaxed text-stone-600 sm:text-base">
              {t('hero.subtitle')}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to="/register">
                <Button size="lg" icon={<HeartHandshake className="h-4 w-4" />}>
                  {t('hero.join')}
                </Button>
              </Link>
              <a href="#transparency">
                <Button
                  size="lg"
                  variant="outline"
                  icon={<Eye className="h-4 w-4" />}
                >
                  {t('hero.explore')}
                </Button>
              </a>
            </div>
            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3 text-[11px] font-semibold text-stone-500">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-forest-600" />
                {t('hero.trustText')}
              </span>
              <span className="hidden h-1 w-1 rounded-full bg-stone-300 sm:block" />
              <span>{t('hero.trust')}</span>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-md animate-fade-up [animation-delay:150ms]">
            <div className="absolute -inset-4 rounded-[2.2rem] bg-maroon-700/5 blur-xl" />
            <Card className="relative overflow-hidden rounded-[2rem] border-maroon-100 p-0 shadow-soft">
              <div className="relative overflow-hidden bg-maroon-900 px-6 pb-7 pt-6 text-white">
                <div className="absolute -right-16 -top-16 h-52 w-52 rounded-full border border-saffron-300/20" />
                <div className="absolute -right-6 -top-6 h-36 w-36 rounded-full border border-saffron-300/15" />
                <div className="relative flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Emblem className="h-9 w-9" />
                    <div>
                      <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-saffron-300">
                        {t('brand.place')}
                      </p>
                      <p className="text-xs font-semibold text-cream-100">{t('brand.name')}</p>
                    </div>
                  </div>
                  <span className="rounded-full border border-forest-300/30 bg-forest-400/20 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-forest-100">
                    Live ledger
                  </span>
                </div>
                <p className="relative mt-8 text-[10px] font-bold uppercase tracking-[0.2em] text-cream-300/60">
                  {t('stats.balance')}
                </p>
                <p className="relative mt-1 font-display text-5xl font-semibold tracking-tight text-cream-50">
                  {data ? money(data.available_balance) : loading ? '₹ —' : '₹0'}
                </p>
                <div className="relative mt-6 flex items-center justify-between text-[11px]">
                  <span className="text-cream-300/60">{t('transparency.collectionRate')}</span>
                  <span className="font-bold text-saffron-300">
                    {data?.collection_rate ?? 0}%
                  </span>
                </div>
                <div className="relative mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-saffron-500 to-saffron-300 transition-all duration-1000"
                    style={{ width: `${Math.min(data?.collection_rate ?? 0, 100)}%` }}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 divide-x divide-cream-200 bg-white">
                <div className="p-5">
                  <div className="flex items-center gap-2 text-forest-700">
                    <TrendingUp className="h-3.5 w-3.5" />
                    <span className="text-[9px] font-bold uppercase tracking-[0.13em] text-stone-500">
                      {t('stats.income')}
                    </span>
                  </div>
                  <p className="mt-2 font-display text-xl font-semibold text-stone-900">
                    {data ? money(data.total_income) : '—'}
                  </p>
                </div>
                <div className="p-5">
                  <div className="flex items-center gap-2 text-maroon-600">
                    <TrendingDown className="h-3.5 w-3.5" />
                    <span className="text-[9px] font-bold uppercase tracking-[0.13em] text-stone-500">
                      {t('stats.expenses')}
                    </span>
                  </div>
                  <p className="mt-2 font-display text-xl font-semibold text-stone-900">
                    {data ? money(data.total_expenses) : '—'}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-cream-200 bg-cream-100/70 px-5 py-3.5 text-[10px] text-stone-500">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-maroon-600" />
                  {data?.active_members ?? 0} {t('stats.members')}
                </span>
                <span>{data ? `${data.verified_payments} ${t('stats.verifiedPayments')}` : ''}</span>
              </div>
            </Card>
            <div className="absolute -bottom-8 -left-6 hidden rotate-[-4deg] rounded-2xl border border-cream-300 bg-white px-4 py-3 shadow-soft sm:block">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-forest-50 text-forest-700">
                  <CheckCircle2 className="h-4.5 w-4.5" />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-stone-400">
                    {t('stats.monthly')}
                  </p>
                  <p className="font-display text-lg font-semibold text-maroon-900">
                    ₹{data?.monthly_contribution ?? 100}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Stats strip */}
      <section className="relative z-10 mx-auto -mt-4 max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid overflow-hidden rounded-2xl border border-cream-300 bg-white shadow-soft sm:grid-cols-2 lg:grid-cols-5">
          {[
            {
              icon: Landmark,
              label: t('stats.fund'),
              value: data ? money(data.total_fund) : '—',
            },
            {
              icon: TrendingUp,
              label: t('stats.income'),
              value: data ? money(data.total_income) : '—',
            },
            {
              icon: TrendingDown,
              label: t('stats.expenses'),
              value: data ? money(data.total_expenses) : '—',
            },
            {
              icon: Wallet,
              label: t('stats.balance'),
              value: data ? money(data.available_balance) : '—',
            },
            {
              icon: Users,
              label: t('stats.members'),
              value: data ? String(data.active_members) : '—',
            },
          ].map((stat, index) => (
            <div
              key={stat.label}
              className={`flex items-center gap-3.5 p-5 ${
                index !== 4 ? 'border-b border-cream-200 sm:border-r lg:border-b-0' : ''
              }`}
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cream-100 text-maroon-700">
                <stat.icon className="h-[18px] w-[18px]" />
              </div>
              <div className="min-w-0">
                <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-stone-400">
                  {stat.label}
                </p>
                <p className="mt-1 truncate font-display text-xl font-semibold text-maroon-900">
                  {loading ? <Skeleton className="h-6 w-20" /> : stat.value}
                </p>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-center text-[10px] font-medium text-stone-400">
          {t('stats.publicNote')} · {t('stats.updated')}{' '}
          {data ? date(data.last_updated) : '—'}
        </p>
      </section>

      {/* Transparency */}
      <section id="transparency" className="relative py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
            <SectionHeading
              eyebrow={t('transparency.eyebrow')}
              title={t('transparency.title')}
              subtitle={t('transparency.subtitle')}
            />
            <div className="flex items-center gap-2 rounded-2xl border border-forest-200 bg-forest-50 px-4 py-3 text-forest-700">
              <LockKeyhole className="h-4 w-4 shrink-0" />
              <p className="max-w-xs text-[11px] leading-relaxed">{t('footer.transparency')}</p>
            </div>
          </div>

          {error && (
            <div className="mt-8 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="mt-10 grid gap-5 lg:grid-cols-[1.62fr_1fr]">
            <Card className="p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-xl font-semibold text-maroon-900">
                    {t('transparency.cashflow')}
                  </h3>
                  <p className="mt-1 text-xs text-stone-500">
                    {data?.monthly_trend.map((item) => monthYear(item.year, item.month)).slice(-1)}
                  </p>
                </div>
                <div className="flex items-center gap-4 text-[11px] font-semibold text-stone-500">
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
                {loading ? (
                  <Skeleton className="h-[280px] w-full" />
                ) : (
                  <CashflowChart data={data?.monthly_trend || []} />
                )}
              </div>
            </Card>

            <div className="grid gap-5">
              <Card className="p-5 sm:p-6">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-semibold text-maroon-900">
                    {t('transparency.categories')}
                  </h3>
                  <span className="rounded-lg bg-cream-100 p-1.5 text-maroon-700">
                    <ReceiptText className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-3">
                  {loading ? (
                    <Skeleton className="h-[180px] w-full" />
                  ) : (
                    <ExpenseDonut data={data?.expense_breakdown || []} />
                  )}
                </div>
                <ExpenseLegend data={data?.expense_breakdown || []} />
              </Card>

              <Card className="relative overflow-hidden bg-maroon-900 p-5 text-cream-50 sm:p-6">
                <div className="absolute -right-12 -top-12 h-40 w-40 rounded-full border border-saffron-300/20" />
                <div className="relative">
                  <div className="flex items-center justify-between">
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-saffron-300">
                      {t('transparency.collectionRate')}
                    </p>
                    <CheckCircle2 className="h-5 w-5 text-forest-300" />
                  </div>
                  <div className="mt-3 flex items-end gap-2">
                    <span className="font-display text-5xl font-semibold">
                      {data?.collection_rate ?? 0}
                    </span>
                    <span className="mb-2 text-lg text-saffron-300">%</span>
                  </div>
                  <p className="mt-2 text-xs text-cream-200/60">
                    {t('transparency.collectionText')}
                  </p>
                  <ProgressBar
                    value={data?.collection_rate || 0}
                    tone="gold"
                    className="mt-4 bg-white/10"
                  />
                </div>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section
        id="how-it-works"
        className="relative overflow-hidden border-y border-cream-300 bg-cream-100/65 py-20 sm:py-24"
      >
        <div className="pointer-events-none absolute inset-0 bg-jhoti bg-[length:20px_20px] opacity-50" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading
            align="center"
            eyebrow={t('how.eyebrow')}
            title={t('how.title')}
            subtitle={t('how.step2.text')}
          />

          <div className="mt-14 grid items-center gap-10 lg:grid-cols-[1fr_0.8fr_1fr]">
            <div className="space-y-5">
              {[
                { icon: QrCode, title: t('how.step1.title'), text: t('how.step1.text') },
                { icon: ReceiptText, title: t('how.step2.title'), text: t('how.step2.text') },
              ].map((step, index) => (
                <Card key={step.title} className="relative p-5">
                  <span className="absolute -left-3 -top-3 flex h-7 w-7 items-center justify-center rounded-full bg-maroon-700 text-xs font-bold text-white">
                    {index + 1}
                  </span>
                  <div className="flex gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-maroon-50 text-maroon-700">
                      <step.icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-semibold text-maroon-900">
                        {step.title}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-stone-500">{step.text}</p>
                    </div>
                  </div>
                </Card>
              ))}
            </div>

            <div className="relative mx-auto w-full max-w-[290px]">
              <div className="absolute inset-5 rounded-full bg-saffron-300/25 blur-3xl" />
              <Card className="relative overflow-hidden p-5 text-center">
                <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-maroon-50 text-maroon-700">
                  <QrCode className="h-5 w-5" />
                </div>
                <p className="mt-3 font-display text-lg font-semibold text-maroon-900">
                  {t('member.scan')}
                </p>
                <div className="mx-auto mt-4 w-fit rounded-2xl border border-cream-300 bg-white p-2.5">
                  {upi ? (
                    <img
                      src={assetUrl(upi.qr_url)}
                      alt="UPI QR code for committee contributions"
                      className="h-40 w-40 rounded-lg object-contain"
                    />
                  ) : (
                    <Skeleton className="h-40 w-40" />
                  )}
                </div>
                <button
                  onClick={copyUpi}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-cream-100 px-3 py-2 text-[11px] font-semibold text-stone-600 transition hover:bg-cream-200"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {upi?.upi_id || '—'}
                </button>
                <p className="mt-3 text-[10px] font-bold uppercase tracking-widest text-saffron-700">
                  ₹{data?.monthly_contribution ?? 100} / month
                </p>
              </Card>
            </div>

            <div className="space-y-5">
              <Card className="relative p-5">
                <span className="absolute -left-3 -top-3 flex h-7 w-7 items-center justify-center rounded-full bg-maroon-700 text-xs font-bold text-white">
                  3
                </span>
                <div className="flex gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-forest-50 text-forest-700">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-lg font-semibold text-maroon-900">
                      {t('how.step3.title')}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-stone-500">
                      {t('how.step3.text')}
                    </p>
                  </div>
                </div>
              </Card>
              <div className="rounded-2xl border border-forest-200 bg-forest-50/80 p-5">
                <div className="flex items-center gap-2 text-forest-800">
                  <ShieldCheck className="h-5 w-5" />
                  <p className="text-xs font-bold uppercase tracking-wide">{t('auth.secure')}</p>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-forest-700/80">
                  {t('auth.secureText')}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Events */}
      <section id="events" className="py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <SectionHeading
              eyebrow={t('events.eyebrow')}
              title={t('events.title')}
              subtitle={t('events.subtitle')}
            />
            <CalendarDays className="hidden h-12 w-12 text-saffron-300 sm:block" />
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {loading &&
              [0, 1, 2].map((item) => <Skeleton key={item} className="h-64 w-full" />)}
            {!loading && !data?.recent_events.length && (
              <Card className="col-span-full flex flex-col items-center px-6 py-16 text-center">
                <CalendarDays className="h-10 w-10 text-cream-300" />
                <p className="mt-4 text-sm text-stone-500">{t('events.empty')}</p>
              </Card>
            )}
            {data?.recent_events.map((event, index) => (
              <Card
                key={event.id}
                className="group overflow-hidden transition hover:-translate-y-1 hover:shadow-soft"
              >
                <div className="relative h-40 overflow-hidden bg-gradient-to-br from-maroon-800 via-maroon-700 to-saffron-700">
                  <div className="absolute inset-0 opacity-30 [background-image:radial-gradient(circle_at_20%_30%,#f5d98b_0,transparent_30%),radial-gradient(circle_at_80%_80%,#fff_0,transparent_20%)]" />
                  <div className="absolute -right-8 -top-8 h-36 w-36 rounded-full border border-saffron-200/30" />
                  <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between">
                    <div className="rounded-xl bg-white/95 px-3 py-2 text-center shadow">
                      <p className="text-[9px] font-bold uppercase tracking-wider text-maroon-600">
                        {new Date(event.event_date).toLocaleString('en-IN', { month: 'short' })}
                      </p>
                      <p className="font-display text-xl font-bold text-maroon-900">
                        {new Date(event.event_date).getDate()}
                      </p>
                    </div>
                    <Badge status="active" label={t('events.upcoming')} />
                  </div>
                </div>
                <div className="p-5">
                  <h3 className="font-display text-xl font-semibold leading-snug text-maroon-900">
                    {index === 0 ? event.title_or || event.title : event.title}
                  </h3>
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-stone-500">
                    {event.description || t('events.empty')}
                  </p>
                  <div className="mt-4 flex items-center justify-between border-t border-cream-200 pt-3 text-[11px] text-stone-500">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-saffron-600" />
                      {event.location}
                    </span>
                    <ArrowUpRight className="h-4 w-4 text-maroon-600 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* About */}
      <section
        id="about"
        className="relative overflow-hidden bg-maroon-950 py-20 text-cream-50 sm:py-24"
      >
        <div className="absolute inset-0 opacity-[0.07] [background-image:radial-gradient(circle_at_20%_20%,#f5d98b_0,transparent_25%),radial-gradient(circle_at_80%_20%,#e4a62c_0,transparent_25%),radial-gradient(circle_at_50%_90%,#f5d98b_0,transparent_30%)]" />
        <div className="pointer-events-none absolute -right-24 top-0 h-[420px] w-[420px] text-saffron-400/10">
          <Ornament className="h-full w-full" />
        </div>
        <div className="relative mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:items-center lg:px-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-saffron-300">
              {t('about.eyebrow')}
            </p>
            <h2 className="mt-4 max-w-lg font-display text-4xl font-semibold leading-tight sm:text-5xl">
              {t('about.title')}
            </h2>
            <p className="mt-6 max-w-xl text-sm leading-relaxed text-cream-200/65">
              {t('about.text')}
            </p>
            <Link to="/register" className="mt-8 inline-block">
              <Button variant="gold" size="lg" icon={<ArrowRight className="h-4 w-4" />}>
                {t('hero.join')}
              </Button>
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-saffron-300/20 bg-white/[0.06] p-6 sm:col-span-2">
              <p className="font-odia text-xl leading-relaxed text-saffron-200">
                {t('about.quote')}
              </p>
              <p className="mt-3 text-xs text-cream-300/55">{t('about.quoteText')}</p>
            </div>
            {[
              { icon: LockKeyhole, title: t('about.pillar1'), text: t('about.pillar1Text') },
              {
                icon: HeartHandshake,
                title: t('about.pillar2'),
                text: t('about.pillar2Text'),
              },
              {
                icon: Landmark,
                title: t('about.pillar3'),
                text: t('about.pillar3Text'),
              },
            ].map((pillar) => (
              <div
                key={pillar.title}
                className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 transition hover:bg-white/[0.07]"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-saffron-400/15 text-saffron-300">
                  <pillar.icon className="h-4.5 w-4.5" />
                </div>
                <h3 className="mt-4 text-sm font-bold text-cream-100">{pillar.title}</h3>
                <p className="mt-1.5 text-[11px] leading-relaxed text-cream-300/50">
                  {pillar.text}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-cream-50 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-3xl border border-saffron-300/50 bg-gradient-to-br from-saffron-100 via-cream-100 to-cream-50 px-6 py-10 sm:px-10 sm:py-12">
            <div className="pointer-events-none absolute -right-10 -top-24 h-64 w-64 text-saffron-600/15">
              <Ornament className="h-full w-full" />
            </div>
            <div className="relative flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-saffron-700">
                  {t('hero.trust')}
                </p>
                <h2 className="mt-2 max-w-xl font-display text-3xl font-semibold text-maroon-900 sm:text-4xl">
                  {t('member.allClear')} — {t('hero.accent')}
                </h2>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link to="/login">
                  <Button variant="outline" size="lg">
                    {t('nav.login')}
                  </Button>
                </Link>
                <Link to="/register">
                  <Button size="lg" icon={<ArrowRight className="h-4 w-4" />}>
                    {t('nav.join')}
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
