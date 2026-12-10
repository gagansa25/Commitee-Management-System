import { useId } from 'react'
import clsx from 'clsx'
import { useLanguage } from '../contexts/LanguageContext'

export function Emblem({ className }: { className?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const maroonId = `emblem-maroon-${uid}`
  const goldId = `emblem-gold-${uid}`

  return (
    <svg
      viewBox="0 0 64 64"
      className={clsx('shrink-0', className)}
      role="img"
      aria-label="Maa Singha Bahini Committee emblem"
    >
      <defs>
        <linearGradient id={maroonId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#a13f38" />
          <stop offset="1" stopColor="#3c1012" />
        </linearGradient>
        <linearGradient id={goldId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f5d98b" />
          <stop offset="1" stopColor="#d48a17" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill={`url(#${maroonId})`} />
      <circle cx="32" cy="32" r="23" fill="none" stroke={`url(#${goldId})`} strokeWidth="1.1" opacity=".65" />
      <path
        d="M32 10.5c4.2 7.3 5.3 12.6 5.3 17.8 0 5.1-1.9 9.4-5.3 13.5-3.4-4.1-5.3-8.4-5.3-13.5 0-5.2 1.1-10.5 5.3-17.8Z"
        fill={`url(#${goldId})`}
      />
      <path
        d="M12.2 30.1c7.8.1 13.2 1.9 17.7 5.3-3.7 3.4-7.9 5.4-13.2 5.4-4 0-7.5-1.2-10.5-3.2 1.7-3 3.7-5.6 6-7.5Zm39.6 0c-7.8.1-13.2 1.9-17.7 5.3 3.7 3.4 7.9 5.4 13.2 5.4 4 0 7.5-1.2 10.5-3.2-1.7-3-3.7-5.6-6-7.5Z"
        fill="#f5d98b"
        opacity=".88"
      />
      <circle cx="32" cy="32" r="4.8" fill="#fffdf8" />
      <circle cx="32" cy="32" r="2.2" fill="#d48a17" />
      <path d="M20.5 49h23" stroke={`url(#${goldId})`} strokeWidth="2" strokeLinecap="round" />
      <circle cx="17.5" cy="49" r="1.5" fill="#f5d98b" />
      <circle cx="46.5" cy="49" r="1.5" fill="#f5d98b" />
    </svg>
  )
}

export function Logo({
  compact = false,
  light = false,
  className,
}: {
  compact?: boolean
  light?: boolean
  className?: string
}) {
  const { t } = useLanguage()
  return (
    <div className={clsx('flex items-center gap-3', className)}>
      <Emblem className="h-11 w-11" />
      {!compact && (
        <div className="leading-tight">
          <p
            className={clsx(
              'font-display text-[15px] font-semibold leading-tight tracking-tight sm:text-[17px]',
              light ? 'text-cream-50' : 'text-maroon-900',
            )}
          >
            {t('brand.name')}
          </p>
          <p
            className={clsx(
              'mt-0.5 hidden text-[10px] font-semibold uppercase tracking-[0.18em] min-[380px]:block',
              light ? 'text-saffron-200' : 'text-saffron-700',
            )}
          >
            {t('brand.place')}
          </p>
        </div>
      )}
    </div>
  )
}
