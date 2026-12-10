import { useEffect, useState, type FormEvent } from 'react'
import {
  CalendarDays,
  KeyRound,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  UserRound,
  Wallet,
} from 'lucide-react'
import { api, getErrorMessage } from '../lib/api'
import type { Member } from '../types'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../contexts/LanguageContext'
import { useToast } from '../contexts/ToastContext'
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  PageHeader,
  Textarea,
} from '../components/ui'

export function ProfilePage() {
  const { t, money, date } = useLanguage()
  const { user, member, refreshProfile } = useAuth()
  const { showToast } = useToast()
  const [phone, setPhone] = useState(member?.phone || '')
  const [address, setAddress] = useState(member?.address || '')
  const [profileSaving, setProfileSaving] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [passwords, setPasswords] = useState({ current: '', next: '', confirm: '' })
  const [passwordSaving, setPasswordSaving] = useState(false)
  const [passwordError, setPasswordError] = useState('')

  useEffect(() => {
    setPhone(member?.phone || '')
    setAddress(member?.address || '')
  }, [member])

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault()
    setProfileError('')
    setProfileSaving(true)
    try {
      await api.patch<Member>('/api/member/profile', {
        phone: phone.trim(),
        address: address.trim(),
      })
      await refreshProfile()
      showToast(t('profile.updated'), 'success')
    } catch (error) {
      setProfileError(getErrorMessage(error))
    } finally {
      setProfileSaving(false)
    }
  }

  const changePassword = async (event: FormEvent) => {
    event.preventDefault()
    setPasswordError('')
    if (passwords.next !== passwords.confirm) {
      setPasswordError(t('error.passwordMismatch'))
      return
    }
    setPasswordSaving(true)
    try {
      await api.post('/api/auth/change-password', {
        current_password: passwords.current,
        new_password: passwords.next,
      })
      setPasswords({ current: '', next: '', confirm: '' })
      showToast(t('profile.passwordChanged'), 'success')
    } catch (error) {
      setPasswordError(getErrorMessage(error))
    } finally {
      setPasswordSaving(false)
    }
  }

  const roleLabel =
    user?.role === 'admin'
      ? t('common.admin')
      : user?.role === 'treasurer'
        ? t('common.treasurer')
        : t('common.member')

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow={t('nav.profile')}
        title={t('profile.title')}
        subtitle={t('profile.subtitle')}
      />

      <div className="grid gap-5 xl:grid-cols-[1fr_0.9fr]">
        <Card className="overflow-hidden">
          <div className="relative overflow-hidden bg-maroon-900 p-6 text-white">
            <div className="absolute -right-10 -top-16 h-44 w-44 rounded-full border border-saffron-300/20" />
            <div className="relative flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-saffron-400 font-display text-xl font-bold text-maroon-950">
                {user?.full_name
                  .split(' ')
                  .map((part) => part[0])
                  .slice(0, 2)
                  .join('')
                  .toUpperCase()}
              </div>
              <div className="min-w-0">
                <h2 className="break-words font-display text-xl font-semibold sm:text-2xl">
                  {user?.full_name}
                </h2>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-cream-200/70">
                  <Mail className="h-3.5 w-3.5" />
                  {user?.email}
                  <Badge status={user?.role || 'member'} label={roleLabel} />
                </div>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6">
            <h3 className="font-display text-lg font-semibold text-maroon-900">
              {t('profile.details')}
            </h3>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {member && (
                <>
                  <div className="rounded-xl border border-cream-300 bg-cream-50 p-3.5">
                    <p className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-wider text-stone-400">
                      <UserRound className="h-3 w-3" />
                      {t('member.id')}
                    </p>
                    <p className="mt-1 text-sm font-bold text-maroon-800">
                      {member.member_code}
                    </p>
                  </div>
                  <div className="rounded-xl border border-cream-300 bg-cream-50 p-3.5">
                    <p className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-wider text-stone-400">
                      <CalendarDays className="h-3 w-3" />
                      {t('member.since')}
                    </p>
                    <p className="mt-1 text-sm font-bold text-stone-800">
                      {date(member.join_date)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-cream-300 bg-cream-50 p-3.5">
                    <p className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-wider text-stone-400">
                      <Wallet className="h-3 w-3" />
                      {t('admin.contribution')}
                    </p>
                    <p className="mt-1 text-sm font-bold text-stone-800">
                      {money(member.monthly_contribution)} / {t('common.month')}
                    </p>
                  </div>
                  <div className="rounded-xl border border-cream-300 bg-cream-50 p-3.5">
                    <p className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-wider text-stone-400">
                      <ShieldCheck className="h-3 w-3" />
                      {t('common.status')}
                    </p>
                    <div className="mt-1">
                      <Badge
                        status={member.status}
                        label={
                          member.status === 'active' ? t('common.active') : t('common.inactive')
                        }
                      />
                    </div>
                  </div>
                </>
              )}
            </div>

            {member ? (
              <form onSubmit={saveProfile} className="mt-6 space-y-4 border-t border-cream-200 pt-5">
                <h4 className="text-xs font-bold uppercase tracking-wide text-stone-500">
                  {t('profile.update')}
                </h4>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t('common.phone')}>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                      <Input
                        value={phone}
                        onChange={(event) => setPhone(event.target.value)}
                        className="pl-10"
                      />
                    </div>
                  </Field>
                  <Field label={t('common.address')}>
                    <div className="relative">
                      <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                      <Input
                        value={address}
                        onChange={(event) => setAddress(event.target.value)}
                        className="pl-10"
                      />
                    </div>
                  </Field>
                </div>
                <p className="text-[10px] text-stone-400">{t('profile.emailHelp')}</p>
                {profileError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
                    {profileError}
                  </div>
                )}
                <Button type="submit" loading={profileSaving} size="sm">
                  {t('common.save')}
                </Button>
              </form>
            ) : (
              <div className="mt-5 rounded-xl border border-cream-300 bg-cream-50 p-4 text-xs text-stone-500">
                {t('auth.demoHint')}
              </div>
            )}
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-maroon-50 text-maroon-700">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-lg font-semibold text-maroon-900">
                {t('profile.security')}
              </h3>
              <p className="text-[11px] text-stone-500">{t('auth.secureText')}</p>
            </div>
          </div>

          <form onSubmit={changePassword} className="mt-6 space-y-4">
            <Field label={t('profile.currentPassword')} required>
              <Input
                type="password"
                value={passwords.current}
                onChange={(event) =>
                  setPasswords((current) => ({ ...current, current: event.target.value }))
                }
                autoComplete="current-password"
                required
              />
            </Field>
            <Field label={t('profile.newPassword')} hint={t('auth.passwordHint')} required>
              <Input
                type="password"
                value={passwords.next}
                onChange={(event) =>
                  setPasswords((current) => ({ ...current, next: event.target.value }))
                }
                autoComplete="new-password"
                required
                minLength={8}
              />
            </Field>
            <Field label={t('common.confirmPassword')} required>
              <Input
                type="password"
                value={passwords.confirm}
                onChange={(event) =>
                  setPasswords((current) => ({ ...current, confirm: event.target.value }))
                }
                autoComplete="new-password"
                required
                minLength={8}
              />
            </Field>
            {passwordError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
                {passwordError}
              </div>
            )}
            <Button type="submit" loading={passwordSaving} className="w-full">
              {t('profile.changePassword')}
            </Button>
          </form>

          <div className="mt-5 rounded-xl border border-forest-200 bg-forest-50 p-3.5">
            <p className="flex items-start gap-2 text-[11px] leading-relaxed text-forest-700">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
              {t('auth.secureText')}
            </p>
          </div>
        </Card>
      </div>
    </div>
  )
}
