import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell,
  BookOpenCheck,
  CalendarDays,
  ChevronRight,
  ClipboardCheck,
  FileBarChart,
  Globe2,
  Home,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Menu,
  ReceiptIndianRupee,
  ScrollText,
  ShieldCheck,
  User,
  Users,
  WalletCards,
  X,
} from 'lucide-react'
import clsx from 'clsx'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../contexts/LanguageContext'
import { Logo } from './Logo'
import { PublicFooter } from './PublicFooter'
import { PublicNavbar } from './PublicNavbar'
import { ThemeToggle } from './ThemeToggle'
import { Button, Spinner } from './ui'
import { api } from '../lib/api'
import type { Notification } from '../types'

export function ScrollToTop() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) {
      const element = document.querySelector(hash)
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'start' })
        return
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [pathname, hash])
  return null
}

export function PublicLayout() {
  return (
    <div className="min-h-screen bg-cream-50">
      <PublicNavbar />
      <main>
        <Outlet />
      </main>
      <PublicFooter />
    </div>
  )
}

export function AuthLayout() {
  const { t } = useLanguage()
  return (
    <div className="grid min-h-screen bg-cream-50 lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden overflow-hidden bg-maroon-900 p-10 text-cream-100 lg:flex lg:flex-col lg:justify-between xl:p-14">
        <div className="absolute inset-0 opacity-20 [background-image:radial-gradient(circle_at_15%_20%,#e4a62c_0,transparent_28%),radial-gradient(circle_at_85%_15%,#d48a17_0,transparent_20%),radial-gradient(circle_at_70%_80%,#f5d98b_0,transparent_30%)]" />
        <div className="absolute -right-32 top-20 h-96 w-96 rounded-full border border-saffron-300/20" />
        <div className="absolute -right-20 top-32 h-72 w-72 rounded-full border border-saffron-300/20" />
        <div className="absolute -bottom-40 -left-10 h-96 w-96 rounded-full border border-saffron-300/10" />

        <Link to="/" className="relative z-10">
          <Logo light />
        </Link>

        <div className="relative z-10 my-16 max-w-lg">
          <p className="mb-4 text-xs font-bold uppercase tracking-[0.25em] text-saffron-300">
            {t('hero.eyebrow')}
          </p>
          <h1 className="font-display text-5xl font-semibold leading-[1.12] xl:text-6xl">
            {t('hero.title')}
            <br />
            <span className="text-saffron-300">{t('hero.accent')}</span>
          </h1>
          <p className="mt-6 max-w-md text-sm leading-relaxed text-cream-200/70">
            {t('hero.subtitle')}
          </p>
        </div>

        <div className="relative z-10 grid grid-cols-3 gap-3 border-t border-saffron-300/20 pt-6">
          {[
            ['₹100', t('stats.monthly')],
            ['100%', t('about.pillar1')],
            ['UPI', t('member.upi')],
          ].map(([value, label]) => (
            <div key={label}>
              <p className="font-display text-2xl font-semibold text-saffron-200">{value}</p>
              <p className="mt-1 text-[11px] leading-tight text-cream-300/60">{label}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="flex min-h-screen flex-col">
        <div className="flex items-center justify-between px-5 py-5 sm:px-8 lg:px-12">
          <Link to="/" className="lg:hidden">
            <Logo />
          </Link>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            <LanguageButton />
          </div>
        </div>
        <div className="flex flex-1 items-center justify-center px-5 py-8 sm:px-8 lg:px-12">
          <div className="w-full max-w-md">
            <Outlet />
          </div>
        </div>
        <div className="px-5 py-5 text-center text-[11px] text-stone-400 sm:px-8">
          {t('footer.transparency')}
        </div>
      </section>
    </div>
  )
}

function LanguageButton() {
  const { language, toggleLanguage } = useLanguage()
  return (
    <button
      onClick={toggleLanguage}
      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-cream-300 bg-white px-3 text-xs font-bold text-stone-600 transition hover:border-saffron-300"
    >
      <Globe2 className="h-4 w-4" />
      {language === 'en' ? 'ଓଡ଼ିଆ' : 'English'}
    </button>
  )
}

const navForRole = (
  role: string | undefined,
  t: (key: string) => string,
) => {
  if (role === 'member') {
    return [
      { to: '/member', label: t('nav.dashboard'), icon: LayoutDashboard, end: true },
      { to: '/notifications', label: t('nav.notifications'), icon: Bell },
      { to: '/profile', label: t('nav.profile'), icon: User },
    ]
  }
  const base = [
    { to: '/admin', label: t('nav.dashboard'), icon: LayoutDashboard, end: true },
    { to: '/member', label: t('nav.myContribution'), icon: IndianRupee },
    { to: '/admin/payments', label: t('admin.paymentsNav'), icon: ClipboardCheck },
    { to: '/admin/funds', label: t('admin.fundsNav'), icon: WalletCards },
    { to: '/admin/members', label: t('admin.membersNav'), icon: Users },
    { to: '/admin/expenses', label: t('admin.expensesNav'), icon: ReceiptIndianRupee },
    { to: '/admin/events', label: t('admin.eventsNav'), icon: CalendarDays },
    { to: '/admin/reports', label: t('admin.reportsNav'), icon: FileBarChart },
    { to: '/notifications', label: t('nav.notifications'), icon: Bell },
    { to: '/profile', label: t('nav.profile'), icon: User },
  ]
  if (role === 'admin') {
    base.splice(7, 0, { to: '/admin/audit', label: t('admin.auditNav'), icon: ScrollText })
  }
  return base
}

const pageTitles: Record<string, string> = {
  '/member': 'nav.dashboard',
  '/admin': 'nav.dashboard',
  '/admin/payments': 'admin.paymentsNav',
  '/admin/funds': 'admin.fundsNav',
  '/admin/members': 'admin.membersNav',
  '/admin/expenses': 'admin.expensesNav',
  '/admin/events': 'admin.eventsNav',
  '/admin/reports': 'admin.reportsNav',
  '/admin/audit': 'admin.auditNav',
  '/notifications': 'nav.notifications',
  '/profile': 'nav.profile',
}

export function AppShell() {
  const { user, logout } = useAuth()
  const { t, language, toggleLanguage } = useLanguage()
  const location = useLocation()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [unread, setUnread] = useState(0)

  const nav = useMemo(() => navForRole(user?.role, t), [user?.role, t])
  const titleKey = pageTitles[location.pathname] || 'nav.dashboard'

  useEffect(() => {
    setSidebarOpen(false)
  }, [location.pathname])

  useEffect(() => {
    let active = true
    api
      .get<Notification[]>('/api/member/notifications')
      .then(({ data }) => {
        if (active) setUnread(data.filter((item) => !item.is_read).length)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [location.pathname])

  const initials = (user?.full_name || 'MS')
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  const roleLabel =
    user?.role === 'admin'
      ? t('common.admin')
      : user?.role === 'treasurer'
        ? t('common.treasurer')
        : t('common.member')

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const SidebarContent = () => (
    <div className="flex h-full flex-col">
      <div className="border-b border-white/10 px-5 py-5">
        <Link to="/" aria-label={t('brand.name')}>
          <Logo light />
        </Link>
      </div>

      <div className="mx-4 mt-5 rounded-2xl border border-saffron-300/15 bg-white/[0.06] p-3.5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-saffron-400 font-display text-sm font-bold text-maroon-950">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{user?.full_name}</p>
            <p className="mt-0.5 text-[10px] font-bold uppercase tracking-widest text-saffron-300">
              {roleLabel}
            </p>
          </div>
        </div>
      </div>

      <nav className="mt-5 flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        {nav.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                clsx(
                  'group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13px] font-semibold transition',
                  isActive
                    ? 'bg-saffron-400 text-maroon-950 shadow-sm'
                    : 'text-cream-200/65 hover:bg-white/[0.07] hover:text-white',
                )
              }
            >
              <Icon className="h-[18px] w-[18px] shrink-0" />
              <span className="flex-1">{item.label}</span>
              {item.to === '/notifications' && unread > 0 && (
                <span className="rounded-full bg-maroon-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {unread}
                </span>
              )}
              <ChevronRight className="h-3.5 w-3.5 opacity-0 transition group-hover:opacity-60" />
            </NavLink>
          )
        })}
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="mb-3 flex items-center justify-between gap-2 rounded-xl bg-white/[0.04] px-3 py-2 text-[11px] text-cream-200/50">
          <span className="inline-flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-saffron-400" />
            Role-based secure access
          </span>
          <ThemeToggle className="h-7 w-7 border-white/15 bg-white/10 text-cream-200 hover:border-saffron-300/60 hover:text-white" />
        </div>
        <button
          onClick={handleLogout}
          className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-[13px] font-semibold text-cream-200/60 transition hover:bg-white/[0.07] hover:text-white"
        >
          <LogOut className="h-4 w-4" />
          {t('nav.logout')}
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-cream-100/70">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[266px] bg-maroon-950 lg:block">
        <div className="absolute inset-0 opacity-[0.05] [background-image:radial-gradient(circle_at_20%_10%,#f5d98b_0,transparent_25%),radial-gradient(circle_at_80%_80%,#e4a62c_0,transparent_30%)]" />
        <div className="relative h-full">
          <SidebarContent />
        </div>
      </aside>

      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            className="absolute inset-0 bg-maroon-950/50 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close menu"
          />
          <aside className="relative h-full w-[286px] bg-maroon-950 shadow-2xl">
            <button
              onClick={() => setSidebarOpen(false)}
              className="absolute right-3 top-3 z-10 rounded-lg p-2 text-cream-200/70 hover:bg-white/10"
              aria-label="Close sidebar"
            >
              <X className="h-5 w-5" />
            </button>
            <SidebarContent />
          </aside>
        </div>
      )}

      <div className="lg:pl-[266px]">
        <header className="sticky top-0 z-30 border-b border-cream-300/70 bg-cream-50/85 backdrop-blur-xl">
          <div className="flex h-[70px] items-center gap-2 px-3 sm:gap-3 sm:px-6 lg:px-8">
            <button
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl border border-cream-300 bg-white p-2.5 text-maroon-800 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="hidden text-[10px] font-bold uppercase tracking-[0.2em] text-saffron-700 sm:block">
                {user?.role === 'member' ? t('member.eyebrow') : t('admin.eyebrow')}
              </p>
              <h1 className="truncate font-display text-lg font-semibold text-maroon-900">
                {t(titleKey)}
              </h1>
            </div>
            <button
              onClick={toggleLanguage}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-cream-300 bg-white px-2.5 text-xs font-bold text-stone-600 transition hover:border-saffron-300"
            >
              <Globe2 className="h-4 w-4" />
              <span className="hidden sm:inline">
                {language === 'en' ? 'ଓଡ଼ିଆ' : 'English'}
              </span>
            </button>
            <ThemeToggle />
            <Link
              to="/notifications"
              className="relative rounded-xl border border-cream-300 bg-white p-2.5 text-stone-600 transition hover:border-saffron-300 hover:text-maroon-800"
              aria-label={t('nav.notifications')}
            >
              <Bell className="h-[18px] w-[18px]" />
              {unread > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-maroon-600 px-1 text-[9px] font-bold text-white">
                  {unread > 9 ? '9+' : unread}
                </span>
              )}
            </Link>
            <Link
              to="/profile"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-maroon-700 font-display text-xs font-bold text-white"
              aria-label={t('nav.profile')}
            >
              {initials}
            </Link>
          </div>
        </header>

        <main className="mx-auto max-w-[1500px] px-3 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

export function FullPageLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-cream-50">
      <div className="flex flex-col items-center gap-4">
        <Spinner />
        <p className="text-xs font-semibold uppercase tracking-widest text-stone-400">
          Loading
        </p>
      </div>
    </div>
  )
}

export function AccessDenied() {
  const { t } = useLanguage()
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-maroon-50 text-maroon-700">
        <ShieldCheck className="h-8 w-8" />
      </div>
      <h2 className="mt-5 font-display text-2xl font-semibold text-maroon-900">
        {t('admin.forbiddenTitle')}
      </h2>
      <p className="mt-2 max-w-md text-sm text-stone-500">{t('admin.forbiddenText')}</p>
      <Link to="/" className="mt-6">
        <Button variant="secondary" icon={<Home className="h-4 w-4" />}>
          {t('nav.home')}
        </Button>
      </Link>
    </div>
  )
}

export function TemplatedPage({ children }: { children: ReactNode }) {
  return <div className="animate-fade-up">{children}</div>
}
