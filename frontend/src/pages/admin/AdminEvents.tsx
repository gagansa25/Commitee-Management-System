import { useEffect, useState, type FormEvent } from 'react'
import {
  AlertCircle,
  CalendarDays,
  Eye,
  EyeOff,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Wallet,
} from 'lucide-react'
import { api, getErrorMessage } from '../../lib/api'
import type { EventRecord } from '../../types'
import { useAuth } from '../../contexts/AuthContext'
import { useLanguage } from '../../contexts/LanguageContext'
import { useToast } from '../../contexts/ToastContext'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  Skeleton,
  Textarea,
} from '../../components/ui'

interface EventForm {
  title: string
  title_or: string
  description: string
  description_or: string
  event_date: string
  location: string
  budget: string
  image_url: string
  is_published: boolean
}

const emptyForm = (): EventForm => ({
  title: '',
  title_or: '',
  description: '',
  description_or: '',
  event_date: new Date().toISOString().slice(0, 10),
  location: 'Dulhapali, Odisha',
  budget: '',
  image_url: '',
  is_published: true,
})

export function AdminEvents() {
  const { t, money, date, language } = useLanguage()
  const { user } = useAuth()
  const { showToast } = useToast()
  const [events, setEvents] = useState<EventRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<EventRecord | null>(null)
  const [deleting, setDeleting] = useState<EventRecord | null>(null)
  const [form, setForm] = useState<EventForm>(emptyForm())
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const isAdmin = user?.role === 'admin'

  const load = async () => {
    setLoading(true)
    try {
      const { data } = await api.get<EventRecord[]>('/api/events')
      setEvents(data)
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

  const openCreate = () => {
    setEditing(null)
    setForm(emptyForm())
    setFormError('')
    setModalOpen(true)
  }

  const openEdit = (event: EventRecord) => {
    setEditing(event)
    setForm({
      title: event.title,
      title_or: event.title_or || '',
      description: event.description || '',
      description_or: event.description_or || '',
      event_date: event.event_date,
      location: event.location,
      budget: event.budget ? String(event.budget) : '',
      image_url: event.image_url || '',
      is_published: event.is_published,
    })
    setFormError('')
    setModalOpen(true)
  }

  const update = (key: keyof EventForm) => (value: string | boolean) =>
    setForm((current) => ({ ...current, [key]: value }))

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setFormError('')
    setSaving(true)
    try {
      const payload = {
        title: form.title.trim(),
        title_or: form.title_or.trim() || null,
        description: form.description.trim() || null,
        description_or: form.description_or.trim() || null,
        event_date: form.event_date,
        location: form.location.trim(),
        budget: form.budget ? Number(form.budget) : null,
        image_url: form.image_url.trim() || null,
        is_published: form.is_published,
      }
      if (editing) {
        await api.patch(`/api/events/${editing.id}`, payload)
        showToast(t('admin.eventUpdated'), 'success')
      } else {
        await api.post('/api/events', payload)
        showToast(t('admin.eventAdded'), 'success')
      }
      setModalOpen(false)
      await load()
    } catch (requestError) {
      setFormError(getErrorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!deleting) return
    setSaving(true)
    try {
      await api.delete(`/api/events/${deleting.id}`)
      showToast(t('admin.eventDeleted'), 'success')
      setDeleting(null)
      await load()
    } catch (requestError) {
      showToast(getErrorMessage(requestError), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow={t('admin.eventsNav')}
        title={t('admin.eventsTitle')}
        subtitle={t('admin.eventsSubtitle')}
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
            {isAdmin && (
              <Button size="sm" onClick={openCreate} icon={<Plus className="h-4 w-4" />}>
                {t('admin.addEvent')}
              </Button>
            )}
          </>
        }
      />

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <Skeleton key={item} className="h-64 w-full" />
          ))}
        </div>
      ) : error ? (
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
      ) : events.length ? (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {events.map((event) => (
            <Card key={event.id} className="overflow-hidden">
              <div className="relative h-32 overflow-hidden bg-gradient-to-br from-maroon-800 to-saffron-800">
                <div className="absolute inset-0 opacity-20 [background-image:radial-gradient(circle_at_20%_30%,#f5d98b_0,transparent_35%),radial-gradient(circle_at_80%_70%,#fff_0,transparent_20%)]" />
                <div className="absolute bottom-3 left-4 flex items-center gap-2">
                  <div className="rounded-xl bg-white/95 px-3 py-1.5 text-center">
                    <p className="text-[9px] font-bold uppercase text-maroon-600">
                      {new Date(event.event_date).toLocaleString('en-IN', { month: 'short' })}
                    </p>
                    <p className="font-display text-lg font-bold text-maroon-900">
                      {new Date(event.event_date).getDate()}
                    </p>
                  </div>
                  <Badge
                    status={event.is_published ? 'active' : 'inactive'}
                    label={event.is_published ? t('admin.published') : t('common.inactive')}
                  />
                </div>
              </div>
              <div className="p-5">
                <h3 className="font-display text-xl font-semibold leading-snug text-maroon-900">
                  {language === 'or' && event.title_or ? event.title_or : event.title}
                </h3>
                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-stone-500">
                  {language === 'or' && event.description_or
                    ? event.description_or
                    : event.description || t('events.empty')}
                </p>
                <div className="mt-4 space-y-1.5 text-[11px] text-stone-500">
                  <p className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-saffron-600" />
                    {event.location}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <CalendarDays className="h-3.5 w-3.5 text-saffron-600" />
                    {date(event.event_date)}
                  </p>
                  {event.budget && (
                    <p className="flex items-center gap-1.5">
                      <Wallet className="h-3.5 w-3.5 text-saffron-600" />
                      {money(event.budget)}
                    </p>
                  )}
                </div>
                {isAdmin && (
                  <div className="mt-4 flex items-center gap-2 border-t border-cream-200 pt-3">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => openEdit(event)}
                      icon={<Pencil className="h-3.5 w-3.5" />}
                    >
                      {t('common.edit')}
                    </Button>
                    <button
                      onClick={() => setDeleting(event)}
                      className="ml-auto rounded-lg border border-red-200 p-2 text-red-500 transition hover:bg-red-50"
                      aria-label={t('common.delete')}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    {event.is_published ? (
                      <Eye className="h-4 w-4 text-forest-600" />
                    ) : (
                      <EyeOff className="h-4 w-4 text-stone-400" />
                    )}
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState
            icon={<CalendarDays className="h-6 w-6" />}
            title={t('common.noData')}
            description={t('admin.eventsSubtitle')}
            action={
              isAdmin ? (
                <Button onClick={openCreate} icon={<Plus className="h-4 w-4" />}>
                  {t('admin.addEvent')}
                </Button>
              ) : undefined
            }
          />
        </Card>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t('admin.editEvent') : t('admin.addEvent')}
        subtitle={t('admin.eventsSubtitle')}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              loading={saving}
              onClick={() =>
                (document.getElementById('event-form') as HTMLFormElement | null)?.requestSubmit()
              }
            >
              {t('common.save')}
            </Button>
          </>
        }
      >
        <form id="event-form" onSubmit={save} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('admin.eventTitleEn')} required>
              <Input
                value={form.title}
                onChange={(event) => update('title')(event.target.value)}
                required
                minLength={2}
              />
            </Field>
            <Field label={t('admin.eventTitleOr')}>
              <Input
                value={form.title_or}
                onChange={(event) => update('title_or')(event.target.value)}
                className="font-odia"
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('admin.eventDescriptionEn')}>
              <Textarea
                value={form.description}
                onChange={(event) => update('description')(event.target.value)}
                className="min-h-24"
              />
            </Field>
            <Field label={t('admin.eventDescriptionOr')}>
              <Textarea
                value={form.description_or}
                onChange={(event) => update('description_or')(event.target.value)}
                className="min-h-24 font-odia"
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('admin.eventDate')} required>
              <Input
                type="date"
                value={form.event_date}
                onChange={(event) => update('event_date')(event.target.value)}
                required
              />
            </Field>
            <Field label={t('admin.location')} required>
              <Input
                value={form.location}
                onChange={(event) => update('location')(event.target.value)}
                required
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('admin.budget')}>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={form.budget}
                onChange={(event) => update('budget')(event.target.value)}
              />
            </Field>
            <Field label={t('admin.receiptUrl')}>
              <Input
                type="url"
                value={form.image_url}
                onChange={(event) => update('image_url')(event.target.value)}
                placeholder="https://"
              />
            </Field>
          </div>
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-cream-300 bg-white px-4 py-3">
            <input
              type="checkbox"
              checked={form.is_published}
              onChange={(event) => update('is_published')(event.target.checked)}
              className="h-4 w-4 rounded border-stone-300 text-maroon-700 focus:ring-maroon-300"
            />
            <span className="text-xs font-semibold text-stone-700">{t('admin.published')}</span>
          </label>
          {formError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
              {formError}
            </div>
          )}
        </form>
      </Modal>

      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={t('admin.eventDeleted')}
        subtitle={deleting?.title}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" loading={saving} onClick={remove} icon={<Trash2 className="h-4 w-4" />}>
              {t('common.delete')}
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-stone-600">{t('admin.deleteExpenseText')}</p>
      </Modal>
    </div>
  )
}
