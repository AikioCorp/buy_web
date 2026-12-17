import { apiClient, type ApiResponse } from './apiClient'
import { buildUtf8BomCsv } from '../../utils/csvExport'

export type AuditStatus = 'attempted' | 'success' | 'denied' | 'failure'
export type AuditActorRole = 'super_admin' | 'admin' | 'vendor' | 'client' | 'system' | 'anonymous'

export interface AuditActor {
  id: string | null
  label: string
  email: string | null
  role: AuditActorRole
}

export interface AuditCoverageInfo {
  started_at: string | null
  earliest_event_at: string | null
  has_historical_gap: boolean
  note: string
}

export interface AuditSummaryCounts {
  total: number
  success: number
  denied: number
  failure: number
  attempted: number
}

export interface AuditLogEntry {
  id: number
  created_at: string
  actor: AuditActor
  action: string
  category: string
  entity_type: string | null
  entity_id: string | null
  status: AuditStatus
  summary: string | null
  http_method: string | null
  http_path: string | null
  http_status: number | null
  request_id: string | null
  old_values: Record<string, unknown> | null
  new_values: Record<string, unknown> | null
  metadata: Record<string, unknown>
  ip_address: string | null
  user_agent: string | null
}

export interface AuditLogListResponse {
  count: number
  page: number
  page_size: number
  has_more: boolean
  coverage: AuditCoverageInfo
  summary: AuditSummaryCounts
  results: AuditLogEntry[]
}

export interface AuditLogMetaActor {
  id: string
  label: string
  role: string
}

export interface AuditLogMetaResponse {
  categories: string[]
  statuses: AuditStatus[]
  actor_roles: AuditActorRole[]
  actors: AuditLogMetaActor[]
  coverage: AuditCoverageInfo
}

export interface AuditLogQueryParams {
  page?: number
  page_size?: number
  search?: string
  actor_id?: string
  actor_role?: AuditActorRole | ''
  action?: string
  category?: string
  entity_type?: string
  entity_id?: string
  status?: AuditStatus | ''
  date_from?: string
  date_to?: string
  request_id?: string
  export?: 'true' | 'false'
}

export class AuditLogRequestError extends Error {
  status: number
  code?: string

  constructor(message: string, status: number, code?: string) {
    super(message)
    this.name = 'AuditLogRequestError'
    this.status = status
    this.code = code
  }
}

export function isAuditNotInitializedError(error: unknown): boolean {
  if (error instanceof AuditLogRequestError) {
    return (
      error.status === 503 &&
      (error.code === 'AUDIT_NOT_INITIALIZED' || error.code === 'AUDIT_LOG_NOT_INITIALIZED')
    )
  }
  return false
}

function buildAuditQueryString(params: AuditLogQueryParams): string {
  const sp = new URLSearchParams()
  if (params.page && params.page > 0) sp.set('page', String(params.page))
  if (params.page_size && params.page_size > 0) sp.set('page_size', String(params.page_size))
  if (params.search?.trim()) sp.set('search', params.search.trim())
  if (params.actor_id?.trim()) sp.set('actor_id', params.actor_id.trim())
  if (params.actor_role) sp.set('actor_role', params.actor_role)
  if (params.action?.trim()) sp.set('action', params.action.trim())
  if (params.category?.trim()) sp.set('category', params.category.trim())
  if (params.entity_type?.trim()) sp.set('entity_type', params.entity_type.trim())
  if (params.entity_id?.trim()) sp.set('entity_id', params.entity_id.trim())
  if (params.status) sp.set('status', params.status)
  if (params.date_from?.trim()) sp.set('date_from', params.date_from.trim())
  if (params.date_to?.trim()) sp.set('date_to', params.date_to.trim())
  if (params.request_id?.trim()) sp.set('request_id', params.request_id.trim())
  if (params.export) sp.set('export', params.export)
  const qs = sp.toString()
  return qs ? `?${qs}` : ''
}

function assertSuccess<T>(response: ApiResponse<T>, fallbackMessage: string): T {
  if (response.error || response.data === undefined) {
    throw new AuditLogRequestError(
      response.error || fallbackMessage,
      response.status || 0,
      response.code
    )
  }
  return response.data
}

const BAMAKO_CSV_DATE = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Africa/Bamako',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

function formatCsvBamako(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return `${BAMAKO_CSV_DATE.format(d)} (Bamako)`
}

export function buildAuditLogsCsv(entries: AuditLogEntry[]): string {
  const headers = [
    'ID',
    'Date (Africa/Bamako)',
    'Auteur',
    'Email auteur',
    'Rôle',
    'Catégorie',
    'Action',
    'Type objet',
    'ID objet',
    'Résultat',
    'Résumé',
    'Méthode HTTP',
    'Chemin HTTP',
    'Statut HTTP',
    'Adresse IP',
    'ID requête',
  ]
  const rows = entries.map((e) => [
    e.id,
    formatCsvBamako(e.created_at),
    e.actor?.label || '',
    e.actor?.email || '',
    e.actor?.role || '',
    e.category || '',
    e.action || '',
    e.entity_type || '',
    e.entity_id || '',
    e.status || '',
    e.summary || '',
    e.http_method || '',
    e.http_path || '',
    e.http_status ?? '',
    e.ip_address || '',
    e.request_id || '',
  ])
  return buildUtf8BomCsv([headers, ...rows])
}

export const auditLogService = {
  async getMeta(): Promise<AuditLogMetaResponse> {
    const response = await apiClient.get<AuditLogMetaResponse>('/api/admin/audit-logs/meta')
    const data = assertSuccess(
      response,
      'Impossible de charger les filtres du journal d’activité.'
    )
    return {
      categories: Array.isArray(data.categories) ? data.categories : [],
      statuses: Array.isArray(data.statuses)
        ? data.statuses
        : ['success', 'denied', 'failure', 'attempted'],
      actor_roles: Array.isArray(data.actor_roles) ? data.actor_roles : [],
      actors: Array.isArray(data.actors) ? data.actors : [],
      coverage: data.coverage || {
        started_at: null,
        earliest_event_at: null,
        has_historical_gap: true,
        note: 'La journalisation serveur couvre uniquement les actions enregistrées depuis l’activation du journal d’audit.',
      },
    }
  },

  async list(params: AuditLogQueryParams = {}): Promise<AuditLogListResponse> {
    const qs = buildAuditQueryString({
      page: params.page ?? 1,
      page_size: params.page_size ?? 25,
      ...params,
    })
    const response = await apiClient.get<AuditLogListResponse>(`/api/admin/audit-logs${qs}`)
    const data = assertSuccess(response, 'Impossible de charger le journal d’activité.')
    return {
      count: typeof data.count === 'number' ? data.count : 0,
      page: typeof data.page === 'number' ? data.page : params.page ?? 1,
      page_size: typeof data.page_size === 'number' ? data.page_size : params.page_size ?? 25,
      has_more: Boolean(data.has_more),
      coverage: data.coverage || {
        started_at: null,
        earliest_event_at: null,
        has_historical_gap: true,
        note: 'La journalisation serveur couvre uniquement les actions enregistrées depuis l’activation du journal d’audit.',
      },
      summary: data.summary || {
        total: typeof data.count === 'number' ? data.count : 0,
        success: 0,
        denied: 0,
        failure: 0,
        attempted: 0,
      },
      results: Array.isArray(data.results) ? data.results : [],
    }
  },

  async getById(id: number | string): Promise<AuditLogEntry> {
    const response = await apiClient.get<{ data: AuditLogEntry } | AuditLogEntry>(
      `/api/admin/audit-logs/${encodeURIComponent(String(id))}`
    )
    const raw = assertSuccess(response, 'Impossible de charger le détail de cette action.')
    if (raw && typeof raw === 'object' && 'data' in raw && raw.data) {
      return (raw as { data: AuditLogEntry }).data
    }
    return raw as AuditLogEntry
  },

  async exportCsv(
    params: Omit<AuditLogQueryParams, 'page' | 'page_size' | 'export'> = {}
  ): Promise<{ blob: Blob; exportedCount: number; totalCount: number; truncated: boolean }> {
    const data = await this.list({
      ...params,
      page: 1,
      page_size: 500,
      export: 'true',
    })
    const csv = buildAuditLogsCsv(data.results)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    return {
      blob,
      exportedCount: data.results.length,
      totalCount: data.count,
      truncated: Boolean(data.has_more),
    }
  },
}
