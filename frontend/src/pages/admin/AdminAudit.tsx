import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, RefreshCw, ScrollText, Search, ShieldCheck } from 'lucide-react'
import { api, getErrorMessage } from '../../lib/api'
import type { AuditLog } from '../../types'
import { formatDateTime } from '../../lib/i18n'
import { useLanguage } from '../../contexts/LanguageContext'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  Skeleton,
  TableWrap,
  Td,
  Th,
} from '../../components/ui'

export function AdminAudit() {
  const { t, language } = useLanguage()
  const [logs, setLogs] = useState<AuditLog[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const { data } = await api.get<AuditLog[]>('/api/admin/audit-logs?limit=300')
      setLogs(data)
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

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return logs
    return logs.filter(
      (log) =>
        log.action.toLowerCase().includes(term) ||
        log.user_name?.toLowerCase().includes(term) ||
        log.entity_type.toLowerCase().includes(term) ||
        log.details?.toLowerCase().includes(term),
    )
  }, [logs, search])

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow={t('admin.auditNav')}
        title={t('admin.auditTitle')}
        subtitle={t('admin.auditSubtitle')}
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={load}
            icon={<RefreshCw className="h-4 w-4" />}
          >
            {t('common.refresh')}
          </Button>
        }
      />

      <Card className="mb-5 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('admin.auditAction')}
            className="pl-10"
          />
        </div>
        <div className="inline-flex items-center gap-2 rounded-xl bg-forest-50 px-3.5 py-2.5 text-[11px] font-semibold text-forest-700">
          <ShieldCheck className="h-4 w-4" />
          {filtered.length} {t('common.showing').toLowerCase()}
        </div>
      </Card>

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
              <Button variant="secondary" onClick={load}>
                {t('common.refresh')}
              </Button>
            }
          />
        </Card>
      ) : filtered.length ? (
        <Card className="overflow-hidden">
          <TableWrap>
            <thead>
              <tr>
                <Th>{t('common.date')}</Th>
                <Th>{t('admin.auditAction')}</Th>
                <Th>{t('admin.auditUser')}</Th>
                <Th>{t('admin.auditEntity')}</Th>
                <Th>{t('admin.auditIp')}</Th>
                <Th>{t('admin.auditDetails')}</Th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((log) => (
                <tr key={log.id} className="transition hover:bg-cream-50">
                  <Td>
                    <span className="whitespace-nowrap text-xs text-stone-500">
                      {formatDateTime(log.created_at, language)}
                    </span>
                  </Td>
                  <Td>
                    <Badge status="neutral" label={log.action} />
                  </Td>
                  <Td className="text-xs font-semibold text-stone-700">
                    {log.user_name || 'System'}
                  </Td>
                  <Td className="text-xs text-stone-500">
                    {log.entity_type}
                    {log.entity_id ? ` #${log.entity_id}` : ''}
                  </Td>
                  <Td>
                    <span className="font-mono text-[10px] text-stone-400">
                      {log.ip_address || '—'}
                    </span>
                  </Td>
                  <Td>
                    {log.details ? (
                      <details className="max-w-xs">
                        <summary className="cursor-pointer text-[10px] font-semibold text-maroon-700">
                          {t('common.view')}
                        </summary>
                        <pre className="mt-1 max-h-28 overflow-auto whitespace-pre-wrap rounded-lg bg-cream-100 p-2 text-[9px] leading-relaxed text-stone-500">
                          {log.details}
                        </pre>
                      </details>
                    ) : (
                      <span className="text-xs text-stone-400">—</span>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>
      ) : (
        <Card>
          <EmptyState
            icon={<ScrollText className="h-6 w-6" />}
            title={t('common.noData')}
            description={t('admin.auditSubtitle')}
          />
        </Card>
      )}
    </div>
  )
}
