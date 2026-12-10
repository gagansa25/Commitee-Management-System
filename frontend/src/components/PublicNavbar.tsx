import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Globe2, Menu, X } from 'lucide-react'
import clsx from 'clsx'
import { Logo } from './Logo'
import { ThemeToggle } from './ThemeToggle'
import { useLanguage } from '../contexts/LanguageContext'
import { useAuth } from '../contexts/AuthContext'

export function PublicNavbar() {
  const { t, language, toggleLanguage } = useLanguage()
  const { isAuthenticated, user } = useAuth()
  const [open, setOpen] = useState(false)

  const links = [
    { href: '/#home', label: t('nav.home') },
    { href: '/#transparency', label: t('nav.transparency') },
    { href: '/#how-it-works', label: t('nav.how.title') },
    { href: '/#events', label: t('nav.events') },
    { href: '/#about', label: t('nav.about') },
  ]

  return (
    <header className="sticky top-0 z-50 border-b border-cream-300/70 bg-cream-50/90 backdrop-blur-xl">
      <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          onClick={() => setOpen(false)}
          aria-label={t('brand.name')}
          className="min-w-0"
        >
          <Logo />
        </Link>

        <nav className="hidden items-center gap-1 xl:flex">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-lg px-3 py-2 text-[13px] font-semibold text-stone-600 transition hover:bg-cream-200 hover:text-maroon-800"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button
            onClick={toggleLanguage}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-cream-300 bg-white/70 px-2.5 text-xs font-bold text-stone-600 transition hover:border-saffron-300 hover:text-maroon-800"
            aria-label="Switch language"
          >
            <Globe2 className="h-4 w-4" />
            <span
              className={clsx(
                'hidden min-[380px]:inline',
                language === 'or' ? 'font-odia' : '',
              )}
            >
              {language === 'en' ? 'ଓଡ଼ିଆ' : 'English'}
            </span>
          </button>

          {isAuthenticated ? (
            <Link
              to={user?.role === 'member' ? '/member' : '/admin'}
              className="hidden h-9 items-center gap-1.5 rounded-lg bg-maroon-700 px-3.5 text-xs font-bold text-white transition hover:bg-maroon-800 sm:inline-flex"
            >
              {t('nav.dashboard')}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="hidden h-9 items-center rounded-lg px-3 text-xs font-bold text-maroon-800 transition hover:bg-cream-200 sm:inline-flex"
              >
                {t('nav.login')}
              </Link>
              <Link
                to="/register"
                className="hidden h-9 items-center gap-1.5 rounded-lg bg-maroon-700 px-3.5 text-xs font-bold text-white transition hover:bg-maroon-800 sm:inline-flex"
              >
                {t('nav.join')}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </>
          )}

          <button
            onClick={() => setOpen((value) => !value)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-cream-300 text-maroon-800 xl:hidden"
            aria-label="Toggle menu"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      <div
        className={clsx(
          'overflow-hidden border-t border-cream-200 bg-cream-50 transition-all xl:hidden',
          open ? 'max-h-[440px] opacity-100' : 'max-h-0 opacity-0',
        )}
      >
        <nav className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-4 sm:px-6">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              className="rounded-xl px-3 py-3 text-sm font-semibold text-stone-700 hover:bg-cream-200"
            >
              {link.label}
            </a>
          ))}
          <div className="mt-2 flex gap-2 border-t border-cream-300 pt-4">
            {isAuthenticated ? (
              <Link
                to={user?.role === 'member' ? '/member' : '/admin'}
                onClick={() => setOpen(false)}
                className="flex flex-1 items-center justify-center rounded-xl bg-maroon-700 px-4 py-3 text-sm font-bold text-white"
              >
                {t('nav.dashboard')}
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setOpen(false)}
                  className="flex flex-1 items-center justify-center rounded-xl border border-maroon-200 bg-white px-4 py-3 text-sm font-bold text-maroon-800"
                >
                  {t('nav.login')}
                </Link>
                <Link
                  to="/register"
                  onClick={() => setOpen(false)}
                  className="flex flex-1 items-center justify-center rounded-xl bg-maroon-700 px-4 py-3 text-sm font-bold text-white"
                >
                  {t('nav.join')}
                </Link>
              </>
            )}
          </div>
        </nav>
      </div>
    </header>
  )
}
