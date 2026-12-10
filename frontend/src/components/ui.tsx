import {
  forwardRef,
  useEffect,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import { cn } from '../lib/cn'
import { Loader2, X } from 'lucide-react'

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold' | 'outline'
type ButtonSize = 'sm' | 'md' | 'lg'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  icon?: ReactNode
}

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    'bg-maroon-700 text-white shadow-sm hover:bg-maroon-800 focus-visible:ring-maroon-300 disabled:bg-maroon-300',
  secondary:
    'bg-cream-200 text-maroon-800 hover:bg-cream-300 focus-visible:ring-saffron-300 border border-cream-300',
  ghost:
    'bg-transparent text-ink-700 hover:bg-cream-200 focus-visible:ring-saffron-300',
  danger:
    'bg-red-700 text-white hover:bg-red-800 focus-visible:ring-red-300 disabled:bg-red-300',
  gold: 'bg-saffron-400 text-maroon-950 shadow-sm hover:bg-saffron-500 focus-visible:ring-saffron-300 disabled:bg-saffron-200',
  outline:
    'border border-maroon-200 bg-white/80 text-maroon-800 hover:border-maroon-400 hover:bg-maroon-50 focus-visible:ring-maroon-200',
}

const buttonSizes: Record<ButtonSize, string> = {
  sm: 'h-9 px-3.5 text-xs gap-1.5',
  md: 'h-11 px-5 text-sm gap-2',
  lg: 'h-12 px-6 text-sm gap-2.5',
}

export function Button({
  className,
  variant = 'primary',
  size = 'md',
  loading,
  icon,
  children,
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center rounded-xl font-semibold tracking-tight transition-all focus:outline-none focus-visible:ring-4 disabled:cursor-not-allowed',
        buttonVariants[variant],
        buttonSizes[size],
        className,
      )}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
      {children}
    </button>
  )
}

export function Card({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-cream-300/80 bg-white/90 shadow-card backdrop-blur',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export function SectionHeading({
  eyebrow,
  title,
  subtitle,
  align = 'left',
  className,
}: {
  eyebrow?: string
  title: string
  subtitle?: string
  align?: 'left' | 'center'
  className?: string
}) {
  return (
    <div
      className={clsx(
        'max-w-2xl',
        align === 'center' && 'mx-auto text-center',
        className,
      )}
    >
      {eyebrow && (
        <p className="mb-3 text-xs font-bold uppercase tracking-[0.22em] text-saffron-700">
          {eyebrow}
        </p>
      )}
      <h2 className="font-display text-3xl font-semibold leading-tight text-maroon-900 sm:text-4xl">
        {title}
      </h2>
      {subtitle && (
        <p className="mt-4 text-[15px] leading-relaxed text-stone-600">{subtitle}</p>
      )}
    </div>
  )
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow?: string
  title: string
  subtitle?: string
  actions?: ReactNode
}) {
  return (
    <div className="mb-7 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        {eyebrow && (
          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.2em] text-saffron-700">
            {eyebrow}
          </p>
        )}
        <h1 className="font-display text-3xl font-semibold text-maroon-900">{title}</h1>
        {subtitle && <p className="mt-2 max-w-2xl text-sm text-stone-600">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

const badgeStyles: Record<string, string> = {
  paid: 'bg-forest-50 text-forest-700 border-forest-200',
  verified: 'bg-forest-50 text-forest-700 border-forest-200',
  active: 'bg-forest-50 text-forest-700 border-forest-200',
  pending: 'bg-saffron-50 text-saffron-800 border-saffron-200',
  due: 'bg-saffron-50 text-saffron-800 border-saffron-200',
  overdue: 'bg-red-50 text-red-700 border-red-200',
  rejected: 'bg-red-50 text-red-700 border-red-200',
  inactive: 'bg-stone-100 text-stone-600 border-stone-200',
  waived: 'bg-blue-50 text-blue-700 border-blue-200',
  admin: 'bg-maroon-50 text-maroon-800 border-maroon-200',
  treasurer: 'bg-saffron-50 text-saffron-800 border-saffron-200',
  member: 'bg-slate-100 text-slate-700 border-slate-200',
  neutral: 'bg-stone-100 text-stone-600 border-stone-200',
}

export function Badge({
  status,
  label,
  className,
}: {
  status: string
  label?: string
  className?: string
}) {
  const normalized = status.toLowerCase().replaceAll(' ', '_')
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold capitalize tracking-wide',
        badgeStyles[normalized] || badgeStyles.neutral,
        className,
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {label || status.replaceAll('_', ' ')}
    </span>
  )
}

interface FieldProps {
  label?: string
  hint?: string
  error?: string
  required?: boolean
  children: ReactNode
  className?: string
}

export function Field({ label, hint, error, required, children, className }: FieldProps) {
  return (
    <label className={clsx('block', className)}>
      {label && (
        <span className="mb-1.5 flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-stone-600">
          {label}
          {required && <span className="text-maroon-600">*</span>}
        </span>
      )}
      {children}
      {hint && !error && <span className="mt-1.5 block text-xs text-stone-500">{hint}</span>}
      {error && <span className="mt-1.5 block text-xs font-medium text-red-600">{error}</span>}
    </label>
  )
}

const inputClass =
  'w-full rounded-xl border border-stone-300/90 bg-white px-3.5 py-2.5 text-sm text-stone-800 shadow-sm outline-none transition placeholder:text-stone-400 focus:border-maroon-400 focus:ring-4 focus:ring-maroon-100 disabled:bg-stone-100 disabled:text-stone-500'

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input ref={ref} className={cn(inputClass, className)} {...props} />
  ),
)
Input.displayName = 'Input'

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea ref={ref} className={cn(inputClass, 'min-h-24 resize-y', className)} {...props} />
))
Textarea.displayName = 'Textarea'

export const Select = forwardRef<
  HTMLSelectElement,
  SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <select ref={ref} className={cn(inputClass, 'cursor-pointer', className)} {...props}>
    {children}
  </select>
))
Select.displayName = 'Select'

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  size = 'md',
}: {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string
  children: ReactNode
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

  if (!open) return null
  const widths = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' }

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <button
        className="absolute inset-0 cursor-default bg-maroon-950/45 backdrop-blur-[2px]"
        onClick={onClose}
        aria-label="Close modal"
      />
      <div
        role="dialog"
        aria-modal="true"
        className={clsx(
          'relative z-10 flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl bg-cream-50 shadow-2xl animate-fade-up sm:rounded-3xl',
          widths[size],
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-cream-300 bg-white px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-display text-xl font-semibold text-maroon-900">{title}</h2>
            {subtitle && <p className="mt-1 text-xs text-stone-500">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-2 text-stone-400 transition hover:bg-cream-200 hover:text-maroon-800"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer && (
          <div className="flex flex-wrap justify-end gap-2 border-t border-cream-300 bg-white px-5 py-4 sm:px-6">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      {icon && (
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-cream-200 text-maroon-700">
          {icon}
        </div>
      )}
      <h3 className="font-display text-lg font-semibold text-stone-800">{title}</h3>
      {description && <p className="mt-2 max-w-sm text-sm text-stone-500">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function Spinner({ className }: { className?: string }) {
  return (
    <div className={clsx('flex items-center justify-center py-16', className)}>
      <Loader2 className="h-7 w-7 animate-spin text-maroon-600" />
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={clsx('block animate-pulse rounded-xl bg-cream-300/60', className)}
    />
  )
}

export function ProgressBar({
  value,
  className,
  tone = 'maroon',
}: {
  value: number
  className?: string
  tone?: 'maroon' | 'forest' | 'gold'
}) {
  const tones = {
    maroon: 'bg-maroon-700',
    forest: 'bg-forest-600',
    gold: 'bg-saffron-400',
  }
  return (
    <div className={cn('h-2 overflow-hidden rounded-full bg-cream-300', className)}>
      <div
        className={clsx('h-full rounded-full transition-all duration-700', tones[tone])}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  )
}

export function StatCard({
  label,
  value,
  icon,
  hint,
  tone = 'maroon',
}: {
  label: string
  value: string
  icon?: ReactNode
  hint?: string
  tone?: 'maroon' | 'forest' | 'gold' | 'neutral'
}) {
  const icons = {
    maroon: 'bg-maroon-50 text-maroon-700',
    forest: 'bg-forest-50 text-forest-700',
    gold: 'bg-saffron-50 text-saffron-700',
    neutral: 'bg-stone-100 text-stone-600',
  }
  return (
    <Card className="group relative overflow-hidden p-5 transition hover:-translate-y-0.5 hover:shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.13em] text-stone-500">
            {label}
          </p>
          <p className="mt-2 truncate font-display text-2xl font-semibold text-maroon-900">
            {value}
          </p>
          {hint && <p className="mt-1.5 text-[11px] text-stone-500">{hint}</p>}
        </div>
        {icon && (
          <div
            className={clsx(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
              icons[tone],
            )}
          >
            {icon}
          </div>
        )}
      </div>
    </Card>
  )
}

export function TableWrap({
  children,
  stack = true,
}: {
  children: ReactNode
  /** On phones, turn each row into a labelled card instead of scrolling. */
  stack?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const root = ref.current
    if (!root) return
    const headers = Array.from(root.querySelectorAll('thead th')).map((th) =>
      (th.textContent || '').trim(),
    )
    if (!headers.some(Boolean)) return
    root.querySelectorAll('tbody tr').forEach((row) => {
      Array.from(row.children).forEach((cell, index) => {
        const label = headers[index]
        if (label) cell.setAttribute('data-label', label)
      })
    })
  })

  return (
    <div
      ref={ref}
      className={clsx(
        'table-scroll overflow-x-auto overscroll-x-contain',
        stack && 'table-stack',
      )}
    >
      <table className="w-full min-w-[620px] border-collapse text-left text-sm">
        {children}
      </table>
    </div>
  )
}

export function Th({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <th
      className={cn(
        'whitespace-nowrap border-b border-cream-300 bg-cream-100/80 px-3 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-stone-500 sm:px-4',
        className,
      )}
    >
      {children}
    </th>
  )
}

export function Td({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <td
      className={cn(
        'border-b border-cream-200/80 px-3 py-3 text-stone-700 sm:px-4 sm:py-3.5',
        className,
      )}
    >
      {children}
    </td>
  )
}
