import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  UserRound,
  Wallet,
} from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../contexts/LanguageContext'
import { useToast } from '../contexts/ToastContext'
import { getErrorMessage } from '../lib/api'
import { Button, Field, Input } from '../components/ui'

function PasswordInput({
  value,
  onChange,
  placeholder,
  autoComplete = 'current-password',
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  autoComplete?: string
}) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <Input
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required
        className="pr-11"
      />
      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-stone-400 transition hover:text-maroon-700"
        aria-label={visible ? 'Hide password' : 'Show password'}
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  )
}

export function LoginPage() {
  const { t } = useLanguage()
  const { login, isAuthenticated, user } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (isAuthenticated && user) {
      navigate(user.role === 'member' ? '/member' : '/admin', { replace: true })
    }
  }, [isAuthenticated, user, navigate])

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const session = await login(email.trim(), password)
      showToast(t('success.login'), 'success')
      const destination = (location.state as { from?: string } | null)?.from
      const fallback = session.user.role === 'member' ? '/member' : '/admin'
      navigate(destination && destination !== '/login' ? destination : fallback, {
        replace: true,
      })
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="animate-fade-up">
      <div className="mb-7">
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-maroon-50 text-maroon-700">
          <LockKeyhole className="h-6 w-6" />
        </div>
        <h1 className="font-display text-3xl font-semibold text-maroon-900">{t('auth.welcome')}</h1>
        <p className="mt-2 text-sm leading-relaxed text-stone-500">{t('auth.loginSubtitle')}</p>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label={t('auth.email')} required>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <Input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              required
              className="pl-10"
            />
          </div>
        </Field>
        <Field label={t('auth.password')} required>
          <PasswordInput value={password} onChange={setPassword} placeholder="••••••••" />
        </Field>

        <Button type="submit" size="lg" loading={submitting} className="w-full">
          {t('auth.login')}
          {!submitting && <ArrowRight className="h-4 w-4" />}
        </Button>
      </form>

      <div className="mt-6 rounded-xl border border-cream-300 bg-cream-100/70 px-4 py-3">
        <p className="flex items-start gap-2 text-[11px] leading-relaxed text-stone-500">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest-600" />
          {t('auth.demoHint')}
        </p>
      </div>

      <p className="mt-7 text-center text-sm text-stone-500">
        {t('auth.noAccount')}{' '}
        <Link to="/register" className="font-bold text-maroon-700 hover:underline">
          {t('auth.create')}
        </Link>
      </p>
    </div>
  )
}

export function RegisterPage() {
  const { t } = useLanguage()
  const { register, isAuthenticated, user } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    address: '',
    password: '',
    confirmPassword: '',
  })
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [pendingApproval, setPendingApproval] = useState<string | null>(null)

  useEffect(() => {
    if (isAuthenticated && user) {
      navigate(user.role === 'member' ? '/member' : '/admin', { replace: true })
    }
  }, [isAuthenticated, user, navigate])

  const update = (key: keyof typeof form) => (value: string) =>
    setForm((current) => ({ ...current, [key]: value }))

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    if (form.password !== form.confirmPassword) {
      setError(t('error.passwordMismatch'))
      return
    }
    setSubmitting(true)
    try {
      const result = await register({
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        address: form.address.trim() || undefined,
        password: form.password,
      })
      showToast(t('success.registerPending'), 'success')
      setPendingApproval(result.member_code)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setSubmitting(false)
    }
  }

  if (pendingApproval) {
    return (
      <div className="animate-fade-up">
        <div className="mb-6">
          <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-forest-50 text-forest-700">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h1 className="font-display text-3xl font-semibold text-maroon-900">
            {t('auth.pendingTitle')}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-stone-500">
            {t('auth.pendingBody')}
          </p>
        </div>

        <div className="mb-5 rounded-xl border border-cream-300 bg-cream-100/70 px-4 py-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-stone-400">
            {t('admin.memberId')}
          </p>
          <p className="font-mono text-sm font-semibold text-maroon-900">{pendingApproval}</p>
        </div>

        <Button size="lg" className="w-full" onClick={() => navigate('/login')}>
          {t('auth.backToLogin')}
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    )
  }

  return (
    <div className="animate-fade-up">
      <div className="mb-6">
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-saffron-50 text-saffron-700">
          <UserRound className="h-6 w-6" />
        </div>
        <h1 className="font-display text-3xl font-semibold text-maroon-900">
          {t('auth.registerTitle')}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-stone-500">{t('auth.registerSubtitle')}</p>
      </div>

      <div className="mb-5 flex items-center gap-3 rounded-xl border border-saffron-200 bg-saffron-50 px-4 py-3">
        <Wallet className="h-5 w-5 shrink-0 text-saffron-700" />
        <div>
          <p className="text-xs font-bold text-saffron-900">
            ₹100 / {t('common.month')}
          </p>
          <p className="text-[10px] text-saffron-800/70">{t('stats.monthly')}</p>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label={t('auth.fullName')} required>
          <div className="relative">
            <UserRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <Input
              value={form.full_name}
              onChange={(event) => update('full_name')(event.target.value)}
              placeholder="Ramesh Sahu"
              autoComplete="name"
              required
              minLength={2}
              className="pl-10"
            />
          </div>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('auth.email')} required>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <Input
                type="email"
                value={form.email}
                onChange={(event) => update('email')(event.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                required
                className="pl-10"
              />
            </div>
          </Field>
          <Field label={t('auth.phone')} required>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <Input
                type="tel"
                value={form.phone}
                onChange={(event) => update('phone')(event.target.value)}
                placeholder="+91 98111 10001"
                autoComplete="tel"
                required
                className="pl-10"
              />
            </div>
          </Field>
        </div>
        <Field label={t('auth.address')}>
          <div className="relative">
            <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <Input
              value={form.address}
              onChange={(event) => update('address')(event.target.value)}
              placeholder="Dulhapali, Bargarh, Odisha"
              autoComplete="street-address"
              className="pl-10"
            />
          </div>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('auth.password')} hint={t('auth.passwordHint')} required>
            <PasswordInput
              value={form.password}
              onChange={update('password')}
              autoComplete="new-password"
            />
          </Field>
          <Field label={t('common.confirmPassword')} required>
            <PasswordInput
              value={form.confirmPassword}
              onChange={update('confirmPassword')}
              autoComplete="new-password"
            />
          </Field>
        </div>

        <div className="rounded-xl border border-cream-300 bg-white px-4 py-3">
          {[t('auth.memberPerk1'), t('auth.memberPerk2'), t('auth.memberPerk3')].map(
            (perk) => (
              <div key={perk} className="flex items-start gap-2 py-1">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest-600" />
                <span className="text-[11px] text-stone-500">{perk}</span>
              </div>
            ),
          )}
        </div>

        <Button type="submit" size="lg" loading={submitting} className="w-full">
          {t('auth.register')}
          {!submitting && <ArrowRight className="h-4 w-4" />}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-stone-500">
        {t('auth.haveAccount')}{' '}
        <Link to="/login" className="font-bold text-maroon-700 hover:underline">
          {t('auth.signIn')}
        </Link>
      </p>
    </div>
  )
}
