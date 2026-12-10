import { useEffect, useState, type FormEvent } from 'react'
import {
  AlertCircle,
  Check,
  Mail,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import { api, getErrorMessage } from '../../lib/api'
import type { MemberWithEmail, Role } from '../../types'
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
  Select,
  Skeleton,
  TableWrap,
  Td,
  Textarea,
  Th,
} from '../../components/ui'

interface MemberFormState {
  full_name: string
  email: string
  password: string
  phone: string
  address: string
  role: Role
  join_date: string
  monthly_contribution: string
  status: 'active' | 'inactive'
  new_password: string
}

const emptyForm = (): MemberFormState => ({
  full_name: '',
  email: '',
  password: '',
  phone: '',
  address: '',
  role: 'member',
  join_date: new Date().toISOString().slice(0, 10),
  monthly_contribution: '100',
  status: 'active',
  new_password: '',
})

export function AdminMembers() {
  const { t, money, date } = useLanguage()
  const { user } = useAuth()
  const { showToast } = useToast()
  const [members, setMembers] = useState<MemberWithEmail[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<MemberWithEmail | null>(null)
  const [form, setForm] = useState<MemberFormState>(emptyForm())
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [actionId, setActionId] = useState<number | null>(null)

  const isAdmin = user?.role === 'admin'
  const pendingCount = members.filter((member) => member.status === 'pending').length

  const load = async (term = search, status = statusFilter) => {
    setLoading(true)
    try {
      const params: Record<string, string> = {}
      if (term.trim()) params.search = term.trim()
      if (status) params.status = status
      const { data } = await api.get<MemberWithEmail[]>('/api/admin/members', { params })
      setMembers(data)
      setError('')
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => load(search, statusFilter), 300)
    return () => window.clearTimeout(timer)
  }, [search, statusFilter])

  const openCreate = () => {
    setEditing(null)
    setForm(emptyForm())
    setFormError('')
    setModalOpen(true)
  }

  const openEdit = (member: MemberWithEmail) => {
    setEditing(member)
    setForm({
      full_name: member.full_name,
      email: member.email,
      password: '',
      phone: member.phone,
      address: member.address || '',
      role: member.role || (member.email.includes('treasurer') ? 'treasurer' : 'member'),
      join_date: member.join_date,
      monthly_contribution: String(member.monthly_contribution),
      status: member.status === 'pending' ? 'active' : member.status,
      new_password: '',
    })
    setFormError('')
    setModalOpen(true)
  }

  const update = (key: keyof MemberFormState) => (value: string) =>
    setForm((current) => ({ ...current, [key]: value }))

  const approve = async (member: MemberWithEmail) => {
    setActionId(member.id)
    try {
      await api.post(`/api/admin/members/${member.id}/approve`)
      showToast(t('admin.memberApproved'), 'success')
      await load()
    } catch (requestError) {
      showToast(getErrorMessage(requestError), 'error')
    } finally {
      setActionId(null)
    }
  }

  const reject = async (member: MemberWithEmail) => {
    if (!window.confirm(t('admin.confirmReject'))) return
    setActionId(member.id)
    try {
      await api.post(`/api/admin/members/${member.id}/reject`)
      showToast(t('admin.memberRejected'), 'success')
      await load()
    } catch (requestError) {
      showToast(getErrorMessage(requestError), 'error')
    } finally {
      setActionId(null)
    }
  }

  const remove = async (member: MemberWithEmail) => {
    if (!window.confirm(t('admin.confirmRemove', { name: member.full_name }))) return
    setActionId(member.id)
    try {
      await api.delete(`/api/admin/members/${member.id}`)
      showToast(t('admin.memberRemoved'), 'success')
      await load()
    } catch (requestError) {
      showToast(getErrorMessage(requestError), 'error')
    } finally {
      setActionId(null)
    }
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setFormError('')
    setSaving(true)
    try {
      if (editing) {
        const payload: Record<string, unknown> = {
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          address: form.address.trim(),
          role: form.role,
          status: form.status,
          monthly_contribution: Number(form.monthly_contribution),
        }
        if (form.new_password.trim()) payload.new_password = form.new_password
        await api.patch(`/api/admin/members/${editing.id}`, payload)
        showToast(t('admin.memberUpdated'), 'success')
      } else {
        await api.post('/api/admin/members', {
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          password: form.password,
          phone: form.phone.trim(),
          address: form.address.trim() || null,
          role: form.role,
          join_date: form.join_date,
          monthly_contribution: Number(form.monthly_contribution),
        })
        showToast(t('admin.memberAdded'), 'success')
      }
      setModalOpen(false)
      await load()
    } catch (requestError) {
      setFormError(getErrorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow={t('admin.membersNav')}
        title={t('admin.membersTitle')}
        subtitle={t('admin.membersSubtitle')}
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => load()}
              icon={<RefreshCw className="h-4 w-4" />}
            >
              {t('common.refresh')}
            </Button>
            {isAdmin && (
              <Button size="sm" onClick={openCreate} icon={<UserPlus className="h-4 w-4" />}>
                {t('admin.addMember')}
              </Button>
            )}
          </>
        }
      />

      <Card className="mb-5 p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('admin.searchMembers')}
              className="pl-10"
            />
          </div>
          <Select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="sm:w-44"
          >
            <option value="">{t('admin.allStatuses')}</option>
            <option value="active">{t('common.active')}</option>
            <option value="inactive">{t('common.inactive')}</option>
            <option value="pending">{t('common.pendingApproval')}</option>
          </Select>
        </div>
      </Card>

      {pendingCount > 0 && (
        <button
          type="button"
          onClick={() => setStatusFilter('pending')}
          className="mb-5 flex w-full items-center gap-3 rounded-xl border border-saffron-200 bg-saffron-50 px-4 py-3 text-left transition hover:border-saffron-300"
        >
          <UserPlus className="h-5 w-5 shrink-0 text-saffron-700" />
          <p className="flex-1 text-xs font-medium text-saffron-900">
            {t('admin.pendingBanner', { count: pendingCount })}
          </p>
          <span className="shrink-0 text-[10px] font-bold uppercase tracking-widest text-saffron-700">
            {t('admin.reviewPending')}
          </span>
        </button>
      )}

      {loading ? (
        <Card>
          <div className="space-y-3 p-5">
            {[0, 1, 2, 3, 4].map((item) => (
              <Skeleton key={item} className="h-14 w-full" />
            ))}
          </div>
        </Card>
      ) : error ? (
        <Card>
          <EmptyState
            icon={<AlertCircle className="h-6 w-6" />}
            title={t('error.generic')}
            description={error}
            action={
              <Button variant="secondary" onClick={() => load()}>
                {t('common.refresh')}
              </Button>
            }
          />
        </Card>
      ) : members.length ? (
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-cream-200 px-5 py-3.5">
            <p className="text-[11px] font-semibold text-stone-500">
              {t('common.showing')} {members.length} {t('admin.membersNav').toLowerCase()}
            </p>
            <div className="flex items-center gap-2 text-[10px] text-stone-400">
              <Users className="h-3.5 w-3.5" />
              {members.filter((member) => member.status === 'active').length}{' '}
              {t('common.active')}
            </div>
          </div>
          <TableWrap>
            <thead>
              <tr>
                <Th>{t('common.member')}</Th>
                <Th>{t('admin.memberId')}</Th>
                <Th>{t('common.phone')}</Th>
                <Th>{t('common.role')}</Th>
                <Th>{t('admin.joined')}</Th>
                <Th>{t('admin.contribution')}</Th>
                <Th>{t('common.status')}</Th>
                {isAdmin && <Th>{t('common.actions')}</Th>}
              </tr>
            </thead>
            <tbody>
              {members.map((member) => (
                <tr key={member.id} className="transition hover:bg-cream-50">
                  <Td>
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-maroon-50 font-display text-xs font-bold text-maroon-700">
                        {member.full_name
                          .split(' ')
                          .map((part) => part[0])
                          .slice(0, 2)
                          .join('')
                          .toUpperCase()}
                      </div>
                      <div>
                        <p className="font-semibold text-stone-800">{member.full_name}</p>
                        <p className="flex items-center gap-1 text-[10px] text-stone-400">
                          <Mail className="h-2.5 w-2.5" />
                          {member.email}
                        </p>
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <span className="font-mono text-[10px] text-stone-500">
                      {member.member_code}
                    </span>
                  </Td>
                  <Td>
                    <span className="inline-flex items-center gap-1 text-xs">
                      <Phone className="h-3 w-3 text-stone-400" />
                      {member.phone}
                    </span>
                  </Td>
                  <Td>
                    <Badge
                      status={member.role}
                      label={
                        member.role === 'admin'
                          ? t('common.admin')
                          : member.role === 'treasurer'
                            ? t('common.treasurer')
                            : t('common.member')
                      }
                    />
                  </Td>
                  <Td className="text-xs text-stone-500">{date(member.join_date)}</Td>
                  <Td className="font-semibold text-stone-700">
                    {money(member.monthly_contribution)}
                  </Td>
                  <Td>
                    <Badge
                      status={member.status}
                      label={
                        member.status === 'active'
                          ? t('common.active')
                          : member.status === 'pending'
                            ? t('common.pendingApproval')
                            : t('common.inactive')
                      }
                    />
                  </Td>
                  {isAdmin && (
                    <Td>
                      {member.status === 'pending' ? (
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            loading={actionId === member.id}
                            onClick={() => approve(member)}
                            icon={<Check className="h-3.5 w-3.5" />}
                          >
                            {t('common.approve')}
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={actionId === member.id}
                            onClick={() => reject(member)}
                            icon={<X className="h-3.5 w-3.5" />}
                          >
                            {t('common.reject')}
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => openEdit(member)}
                            className="rounded-lg border border-cream-300 p-2 text-stone-500 transition hover:border-maroon-200 hover:text-maroon-700"
                            aria-label={t('admin.editMember')}
                            title={t('admin.editMember')}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {member.email !== user?.email && (
                            <button
                              onClick={() => remove(member)}
                              disabled={actionId === member.id}
                              className="rounded-lg border border-cream-300 p-2 text-stone-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                              aria-label={t('admin.removeMember')}
                              title={t('admin.removeMember')}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>
      ) : (
        <Card>
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title={t('common.noData')}
            description={t('admin.searchMembers')}
            action={
              isAdmin ? (
                <Button onClick={openCreate} icon={<Plus className="h-4 w-4" />}>
                  {t('admin.addMember')}
                </Button>
              ) : undefined
            }
          />
        </Card>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t('admin.editMember') : t('admin.addMember')}
        subtitle={t('admin.membersSubtitle')}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              loading={saving}
              onClick={() =>
                (document.getElementById('member-form') as HTMLFormElement | null)?.requestSubmit()
              }
            >
              {editing ? t('common.save') : t('admin.addMember')}
            </Button>
          </>
        }
      >
        <form id="member-form" onSubmit={save} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('common.name')} required>
              <Input
                value={form.full_name}
                onChange={(event) => update('full_name')(event.target.value)}
                required
                minLength={2}
              />
            </Field>
            <Field label={t('common.email')} required>
              <Input
                type="email"
                value={form.email}
                onChange={(event) => update('email')(event.target.value)}
                required
              />
            </Field>
            <Field label={t('common.phone')} required>
              <Input
                type="tel"
                value={form.phone}
                onChange={(event) => update('phone')(event.target.value)}
                required
              />
            </Field>
            <Field label={t('common.role')}>
              <Select
                value={form.role}
                onChange={(event) => update('role')(event.target.value)}
              >
                <option value="member">{t('common.member')}</option>
                <option value="treasurer">{t('common.treasurer')}</option>
                <option value="admin">{t('common.admin')}</option>
              </Select>
            </Field>
          </div>
          <Field label={t('common.address')}>
            <Textarea
              value={form.address}
              onChange={(event) => update('address')(event.target.value)}
              className="min-h-20"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            {!editing && (
              <Field label={t('common.password')} hint={t('auth.passwordHint')} required>
                <Input
                  type="password"
                  value={form.password}
                  onChange={(event) => update('password')(event.target.value)}
                  required
                  minLength={8}
                  autoComplete="new-password"
                />
              </Field>
            )}
            {editing && (
              <Field label={t('admin.newPassword')} hint={t('admin.newPasswordHelp')}>
                <Input
                  type="password"
                  value={form.new_password}
                  onChange={(event) => update('new_password')(event.target.value)}
                  autoComplete="new-password"
                />
              </Field>
            )}
            <Field label={t('admin.contribution')}>
              <Input
                type="number"
                min="1"
                step="1"
                value={form.monthly_contribution}
                onChange={(event) => update('monthly_contribution')(event.target.value)}
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {!editing ? (
              <Field label={t('admin.joined')}>
                <Input
                  type="date"
                  value={form.join_date}
                  onChange={(event) => update('join_date')(event.target.value)}
                />
              </Field>
            ) : (
              <Field label={t('common.status')}>
                <Select
                  value={form.status}
                  onChange={(event) => update('status')(event.target.value)}
                >
                  <option value="active">{t('common.active')}</option>
                  <option value="inactive">{t('common.inactive')}</option>
                </Select>
              </Field>
            )}
          </div>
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
