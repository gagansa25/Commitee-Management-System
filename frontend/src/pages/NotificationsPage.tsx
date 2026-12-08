import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  Bell,
  BellRing,
  CheckCheck,
  CheckCircle2,
  Clock,
  Mail,
  Megaphone,
  MessageCircle,
  Send,
} from 'lucide-react'
import { api, getErrorMessage } from '../lib/api'
import type { Notification } from '../types'
import { formatDateTime } from '../lib/i18n'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../contexts/LanguageContext'
import { useToast } from '../contexts/ToastContext'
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
  Textarea,
} from '../components/ui'

const typeIcon = (type: string) => {
  if (type === 'payment_overdue') return AlertCircle
  if (type === 'payment_verified') return CheckCircle2
  if (type === 'payment_rejected') return AlertCircle
  if (type === 'announcement') return Megaphone
  if (type === 'event') return BellRing
  return Clock
}

export function NotificationsPage() {
  const { t, language } = useLanguage()
  const { user } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const [items, setItems] = useState<Notification[]>([])
  const [loading, setLoading] = useState(true)
  const [marking, setMarking] = useState(false)
  const [showAnnouncement, setShowAnnouncement] = useState(false)
  const [sending, setSending] = useState(false)
  const [formError, setFormError] = useState('')
  const [form, setForm] = useState({
    title_en: '',
    title_or: '',
    message_en: '',
    message_or: '',
    audience: 'all',
  })

  const load = async () => {
    try {
      const { data } = await api.get<Notification[]>('/api/member/notifications')
      setItems(data)
    } catch (error) {
      showToast(getErrorMessage(error), 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const markAll = async () => {
    setMarking(true)
    try {
      await api.post('/api/member/notifications/read-all')
      setItems((current) => current.map((item) => ({ ...item, is_read: true })))
      showToast(t('notifications.allRead'), 'success')
    } catch (error) {
      showToast(getErrorMessage(error), 'error')
    } finally {
      setMarking(false)
    }
  }

  const openNotification = async (notification: Notification) => {
    if (!notification.is_read) {
      try {
        await api.patch(`/api/member/notifications/${notification.id}/read`)
        setItems((current) =>
          current.map((item) =>
            item.id === notification.id ? { ...item, is_read: true } : item,
          ),
        )
      } catch {
        // Navigation is more important than marking read.
      }
    }
    if (notification.action_url) navigate(notification.action_url)
  }

  const sendAnnouncement = async (event: FormEvent) => {
    event.preventDefault()
    setFormError('')
    setSending(true)
    try {
      await api.post('/api/admin/announcements', form)
      setShowAnnouncement(false)
      setForm({
        title_en: '',
        title_or: '',
        message_en: '',
        message_or: '',
        audience: 'all',
      })
      showToast(t('notifications.sent'), 'success')
      await load()
    } catch (error) {
      setFormError(getErrorMessage(error))
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow={t('nav.notifications')}
        title={t('notifications.title')}
        subtitle={t('notifications.subtitle')}
        actions={
          <>
            {items.some((item) => !item.is_read) && (
              <Button
                variant="secondary"
                size="sm"
                loading={marking}
                onClick={markAll}
                icon={<CheckCheck className="h-4 w-4" />}
              >
                {t('notifications.markAll')}
              </Button>
            )}
            {user?.role === 'admin' && (
              <Button
                size="sm"
                onClick={() => setShowAnnouncement(true)}
                icon={<Megaphone className="h-4 w-4" />}
              >
                {t('notifications.send')}
              </Button>
            )}
          </>
        }
      />

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2, 3].map((item) => (
            <Skeleton key={item} className="h-28 w-full" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Bell className="h-6 w-6" />}
            title={t('notifications.empty')}
            description={t('notifications.subtitle')}
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((notification) => {
            const Icon = typeIcon(notification.type)
            const title = language === 'or' ? notification.title_or : notification.title_en
            const message = language === 'or' ? notification.message_or : notification.message_en
            return (
              <button
                key={notification.id}
                onClick={() => openNotification(notification)}
                className={`group flex w-full items-start gap-4 rounded-2xl border p-4 text-left transition hover:shadow-card sm:p-5 ${
                  notification.is_read
                    ? 'border-cream-300 bg-white/75'
                    : 'border-saffron-200 bg-white shadow-sm'
                }`}
              >
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                    notification.type === 'payment_verified'
                      ? 'bg-forest-50 text-forest-700'
                      : notification.type === 'payment_overdue' ||
                          notification.type === 'payment_rejected'
                        ? 'bg-red-50 text-red-600'
                        : 'bg-saffron-50 text-saffron-700'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h3
                        className={`text-sm ${
                          notification.is_read
                            ? 'font-semibold text-stone-700'
                            : 'font-bold text-maroon-900'
                        }`}
                      >
                        {title}
                      </h3>
                      {!notification.is_read && (
                        <span className="h-2 w-2 rounded-full bg-saffron-500" />
                      )}
                    </div>
                    <span className="text-[10px] text-stone-400">
                      {formatDateTime(notification.created_at, language)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-stone-500">{message}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Badge status="neutral" label={notification.type.replaceAll('_', ' ')} />
                    {notification.email_sent && (
                      <span className="inline-flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wide text-forest-600">
                        <Mail className="h-3 w-3" /> Email
                      </span>
                    )}
                    {notification.whatsapp_sent && (
                      <span className="inline-flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wide text-forest-600">
                        <MessageCircle className="h-3 w-3" /> WhatsApp
                      </span>
                    )}
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      )}

      <Modal
        open={showAnnouncement}
        onClose={() => setShowAnnouncement(false)}
        title={t('notifications.sendTitle')}
        subtitle={t('notifications.subtitle')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowAnnouncement(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              loading={sending}
              onClick={() => {
                const formElement = document.getElementById(
                  'announcement-form',
                ) as HTMLFormElement | null
                formElement?.requestSubmit()
              }}
              icon={<Send className="h-4 w-4" />}
            >
              {t('notifications.send')}
            </Button>
          </>
        }
      >
        <form id="announcement-form" onSubmit={sendAnnouncement} className="space-y-4">
          <Field label={t('notifications.audience')}>
            <Select
              value={form.audience}
              onChange={(event) =>
                setForm((current) => ({ ...current, audience: event.target.value }))
              }
            >
              <option value="all">{t('notifications.everyone')}</option>
              <option value="members">{t('notifications.membersOnly')}</option>
              <option value="staff">{t('notifications.staffOnly')}</option>
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('notifications.titleEn')} required>
              <Input
                value={form.title_en}
                onChange={(event) =>
                  setForm((current) => ({ ...current, title_en: event.target.value }))
                }
                required
              />
            </Field>
            <Field label={t('notifications.titleOr')} required>
              <Input
                value={form.title_or}
                onChange={(event) =>
                  setForm((current) => ({ ...current, title_or: event.target.value }))
                }
                className="font-odia"
                required
              />
            </Field>
          </div>
          <Field label={t('notifications.messageEn')} required>
            <Textarea
              value={form.message_en}
              onChange={(event) =>
                setForm((current) => ({ ...current, message_en: event.target.value }))
              }
              required
            />
          </Field>
          <Field label={t('notifications.messageOr')} required>
            <Textarea
              value={form.message_or}
              onChange={(event) =>
                setForm((current) => ({ ...current, message_or: event.target.value }))
              }
              className="font-odia"
              required
            />
          </Field>
          {formError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
              {formError}
            </div>
          )}
        </form>
      </Modal>
    </div>
  )
}
