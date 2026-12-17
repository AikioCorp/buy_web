import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  Eye,
  Filter,
  History,
  Info,
  Loader2,
  ShieldAlert,
  User as UserIcon,
  X,
  XCircle,
} from 'lucide-react'
import {
  auditLogService,
  isAuditNotInitializedError,
  AuditLogRequestError,
  type AuditActorRole,
  type AuditCoverageInfo,
  type AuditLogEntry,
  type AuditLogMetaActor,
  type AuditStatus,
  type AuditSummaryCounts,
} from '../../../lib/api/auditLogService'
import { usePermissions, ALL_PERMISSIONS } from '../../../hooks/usePermissions'
import { useAuthStore } from '../../../stores/authStore'
import { useToast } from '../../../components/Toast'
import { AdminPageHeader } from '../../../components/admin/AdminPageHeader'
import { AdminFilterBar, AdminActiveFilterChip } from '../../../components/admin/AdminFilterBar'
import { AdminSkeleton, AdminEmptyState } from '../../../components/admin/AdminSkeleton'

const PAGE_SIZE = 25

const BAMAKO_DATE_TIME_FORMAT = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Africa/Bamako',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

const BAMAKO_SHORT_FORMAT = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Africa/Bamako',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

export function formatBamakoDateTime(iso: string | null | undefined, detailed = false): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return `${(detailed ? BAMAKO_DATE_TIME_FORMAT : BAMAKO_SHORT_FORMAT).format(date)} (Bamako)`
}

const STATUS_META: Record<
  AuditStatus,
  { label: string; className: string; icon: React.ComponentType<{ className?: string }> }
> = {
  success: {
    label: 'Succès',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: CheckCircle2,
  },
  denied: {
    label: 'Refusé',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: ShieldAlert,
  },
  failure: {
    label: 'Échec',
    className: 'bg-red-50 text-red-700 border-red-200',
    icon: XCircle,
  },
  attempted: {
    label: 'Tentative',
    className: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: Clock,
  },
}

const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  vendor: 'Vendeur',
  client: 'Client',
  system: 'Système',
  anonymous: 'Anonyme',
}

const CATEGORY_LABELS: Record<string, string> = {
  auth: 'Authentification',
  users: 'Utilisateurs',
  permissions: 'Permissions',
  orders: 'Commandes',
  products: 'Produits',
  shops: 'Boutiques',
  payments: 'Paiements',
  withdrawals: 'Retraits',
  commissions: 'Commissions',
  categories: 'Catégories',
  moderation: 'Modération',
  reviews: 'Avis',
  coupons: 'Coupons',
  flash_sales: 'Ventes flash',
  homepage: 'Page d’accueil',
  newsletter: 'Newsletter',
  sms: 'SMS',
  messages: 'Messages',
  notifications: 'Notifications',
  settings: 'Paramètres',
  reports: 'Rapports',
  audit: 'Journal d’activité',
  general: 'Général',
}

const ENTITY_LABELS: Record<string, string> = {
  user: 'Utilisateur',
  users: 'Utilisateur',
  profile: 'Utilisateur',
  permission: 'Permissions',
  permissions: 'Permissions',
  order: 'Commande',
  orders: 'Commande',
  product: 'Produit',
  products: 'Produit',
  shop: 'Boutique',
  shops: 'Boutique',
  store: 'Boutique',
  category: 'Catégorie',
  categories: 'Catégorie',
  coupon: 'Coupon',
  coupons: 'Coupon',
  flash_sale: 'Vente flash',
  homepage: 'Page d’accueil',
  newsletter: 'Newsletter',
  newsletter_subscriber: 'Abonné newsletter',
  sms: 'SMS',
  review: 'Avis',
  message: 'Message',
  notification: 'Notification',
  withdrawal: 'Retrait',
  commission: 'Commission',
  platform_settings: 'Paramètres',
  activity_log: 'Journal d’activité',
}

function getCategoryLabel(category: string): string {
  return CATEGORY_LABELS[category.toLowerCase()] || category
}

function getEntityLabel(entityType: string | null | undefined, category?: string): string {
  if (entityType) {
    return ENTITY_LABELS[entityType.toLowerCase()] || entityType
  }
  if (category) return getCategoryLabel(category)
  return '—'
}

const NOUN_PHRASES: Record<string, string> = {
  product: 'le produit',
  products: 'le produit',
  order: 'la commande',
  orders: 'la commande',
  shop: 'la boutique',
  shops: 'la boutique',
  store: 'la boutique',
  user: 'l’utilisateur',
  users: 'l’utilisateur',
  profile: 'le profil',
  customer: 'le client',
  category: 'la catégorie',
  categories: 'la catégorie',
  coupon: 'le coupon',
  coupons: 'le coupon',
  flash_sale: 'la vente flash',
  homepage: 'la page d’accueil',
  newsletter: 'la newsletter',
  sms: 'les SMS',
  review: 'l’avis',
  withdrawal: 'le retrait',
  commission: 'la commission',
  permission: 'les permissions',
  permissions: 'les permissions',
  settings: 'les paramètres',
  reports: 'les rapports',
  audit: 'le journal d’activité',
}

const SPECIAL_ACTIONS: Record<string, string> = {
  'auth.login_success': 'S’est connecté(e)',
  'auth.login_failed': 'Tentative de connexion échouée',
  'auth.password_changed': 'A changé son mot de passe',
  'auth.profile_updated': 'A modifié son profil',
  'auth.account_deleted': 'A supprimé son compte',
  'access.denied': 'A essayé d’ouvrir une page sans en avoir le droit',
  'privilege_escalation.blocked': 'A essayé de se donner plus de droits (bloqué)',
  'user.password_reset': 'A réinitialisé un mot de passe',
  'user.password_reset_link_sent': 'A envoyé un lien de réinitialisation de mot de passe',
  'user.status_toggled': 'A activé ou désactivé un compte',
  'user.self_delete_blocked': 'A essayé de supprimer son propre compte (bloqué)',
  'order.status_updated': 'A changé le statut d’une commande',
  'order.cancelled': 'A annulé une commande',
  'order.transferred': 'A transféré une commande',
  'withdrawal.status_updated': 'A changé le statut d’un retrait',
  'sms.bulk_sent': 'A envoyé des SMS en masse',
  'sms.settings_updated': 'A modifié les réglages SMS',
  'newsletter.exported': 'A exporté la liste de la newsletter',
  'newsletter.subscriber_deleted': 'A supprimé un abonné de la newsletter',
  'reports.exported': 'A exporté un rapport',
  'audit.exported': 'A exporté le journal d’activité',
  'shop.approved': 'A approuvé une boutique',
  'shop.rejected': 'A refusé une boutique',
  'shop.verified': 'A vérifié une boutique',
  'shop.unverified': 'A retiré la vérification d’une boutique',
}

const VERB_PHRASES: Record<string, string> = {
  created: 'A créé',
  updated: 'A modifié',
  deleted: 'A supprimé',
  exported: 'A exporté',
  approved: 'A approuvé',
  rejected: 'A refusé',
  cancelled: 'A annulé',
  viewed: 'A consulté',
}

const METHOD_VERBS: Record<string, string> = {
  POST: 'A créé',
  PUT: 'A modifié',
  PATCH: 'A modifié',
  DELETE: 'A supprimé',
  GET: 'A consulté',
}

/** Phrase simple en français pour une ligne du journal. */
function describeAction(entry: {
  action: string
  summary?: string | null
  http_method?: string | null
  entity_type?: string | null
  entity_id?: string | null
  status?: string
}): string {
  const action = (entry.action || '').toLowerCase()
  const rawSummary = (entry.summary || '').trim()
  const isTechnical = !rawSummary || /^[A-Z]+\s+\/\S*\s*\(\d+\)$/.test(rawSummary)
  if (!isTechnical) return rawSummary
  if (SPECIAL_ACTIONS[action]) return SPECIAL_ACTIONS[action]

  const [noun, verb] = action.split('.')
  let nounKey = noun
  let verbKey = verb
  if (!verbKey && entry.http_method) {
    // action technique : on lit le chemin dans le résumé (ex. PATCH /api/products/4044)
    const match = (entry.summary || '').match(/\/api\/(?:admin\/)?([a-z_-]+)/i)
    nounKey = (match?.[1] || entry.entity_type || '').replace(/-/g, '_').toLowerCase()
  }
  const nounPhrase =
    NOUN_PHRASES[nounKey] || NOUN_PHRASES[(entry.entity_type || '').toLowerCase()] || 'un élément'
  const idPart = entry.entity_id ? ` n° ${entry.entity_id}` : ''
  const verbPhrase =
    (verbKey && VERB_PHRASES[verbKey]) ||
    (entry.http_method && METHOD_VERBS[entry.http_method.toUpperCase()]) ||
    'A agi sur'

  if (entry.status === 'denied') {
    return `A essayé de modifier ${nounPhrase}${idPart} (refusé)`
  }
  return `${verbPhrase} ${nounPhrase}${idPart}`
}

interface TargetLinkResolution {
  to: string
  label: string
}

export function resolveAuditTargetLink(
  entry: AuditLogEntry,
  basePath: string,
  hasPermission: (p: string) => boolean,
  isSuperAdmin: boolean
): TargetLinkResolution | null {
  const key = (entry.entity_type || entry.category || '').toLowerCase()
  const can = (permission: string) => isSuperAdmin || hasPermission(permission)
  const searchQuery = entry.entity_id ? `?search=${encodeURIComponent(entry.entity_id)}` : ''

  if (key === 'order' || key === 'orders') {
    if (!can(ALL_PERMISSIONS.ORDERS_VIEW)) return null
    return { to: `${basePath}/orders${searchQuery}`, label: 'Ouvrir dans Commandes' }
  }
  if (key === 'user' || key === 'users' || key === 'profile') {
    if (!can(ALL_PERMISSIONS.USERS_VIEW)) return null
    return { to: `${basePath}/users${searchQuery}`, label: 'Ouvrir dans Utilisateurs' }
  }
  if (key === 'permission' || key === 'permissions') {
    if (!isSuperAdmin) return null
    return { to: `${basePath}/permissions`, label: 'Ouvrir Permissions' }
  }
  if (key === 'product' || key === 'products') {
    if (!can(ALL_PERMISSIONS.PRODUCTS_VIEW)) return null
    return { to: `${basePath}/products${searchQuery}`, label: 'Ouvrir dans Produits' }
  }
  if (key === 'shop' || key === 'shops' || key === 'store') {
    if (!can(ALL_PERMISSIONS.SHOPS_VIEW)) return null
    const shopsSegment = basePath === '/superadmin' ? 'businesses' : 'shops'
    return { to: `${basePath}/${shopsSegment}${searchQuery}`, label: 'Ouvrir dans Boutiques' }
  }
  if (key === 'category' || key === 'categories') {
    if (!can(ALL_PERMISSIONS.CATEGORIES_VIEW)) return null
    return { to: `${basePath}/categories`, label: 'Ouvrir dans Catégories' }
  }
  if (key === 'coupon' || key === 'coupons') {
    if (!can(ALL_PERMISSIONS.COUPONS_VIEW)) return null
    return { to: `${basePath}/coupons`, label: 'Ouvrir dans Coupons' }
  }
  if (key === 'flash_sale' || key === 'flash_sales') {
    if (!can(ALL_PERMISSIONS.FLASHSALES_VIEW)) return null
    return { to: `${basePath}/flash-sales`, label: 'Ouvrir dans Ventes flash' }
  }
  if (key === 'homepage') {
    if (!can(ALL_PERMISSIONS.HOMEPAGE_VIEW)) return null
    return { to: `${basePath}/homepage`, label: 'Ouvrir Page d’accueil' }
  }
  if (key === 'newsletter' || key === 'newsletter_subscriber') {
    if (!can(ALL_PERMISSIONS.NEWSLETTER_VIEW)) return null
    return { to: `${basePath}/newsletter`, label: 'Ouvrir Newsletter' }
  }
  if (key === 'sms') {
    if (
      !can(ALL_PERMISSIONS.SMS_VIEW) &&
      !can(ALL_PERMISSIONS.SMS_SEND) &&
      !can(ALL_PERMISSIONS.SMS_SETTINGS)
    ) {
      return null
    }
    return { to: `${basePath}/sms`, label: 'Ouvrir SMS' }
  }
  if (key === 'review' || key === 'reviews') {
    if (!can(ALL_PERMISSIONS.REVIEWS_VIEW)) return null
    return { to: `${basePath}/reviews`, label: 'Ouvrir Avis' }
  }
  if (key === 'message' || key === 'messages') {
    if (!can(ALL_PERMISSIONS.MESSAGES_VIEW)) return null
    return { to: `${basePath}/messages`, label: 'Ouvrir Messages' }
  }
  if (key === 'notification' || key === 'notifications') {
    if (!can(ALL_PERMISSIONS.NOTIFICATIONS_VIEW)) return null
    return { to: `${basePath}/notifications`, label: 'Ouvrir Notifications' }
  }
  if (key === 'withdrawal' || key === 'withdrawals' || key === 'commission' || key === 'commissions') {
    if (!can(ALL_PERMISSIONS.REVENUE_VIEW)) return null
    return { to: `${basePath}/revenue`, label: 'Ouvrir Revenus & Retraits' }
  }
  return null
}

function formatDiffValue(val: unknown): string {
  if (val === undefined) return '—'
  if (val === null) return 'null'
  if (typeof val === 'boolean') return val ? 'Oui' : 'Non'
  if (typeof val === 'string' || typeof val === 'number') return String(val)
  try {
    return JSON.stringify(val, null, 2)
  } catch {
    return String(val)
  }
}

function buildDiffRows(entry: AuditLogEntry): Array<{ field: string; before: unknown; after: unknown }> {
  const beforeObj = entry.old_values && typeof entry.old_values === 'object' ? entry.old_values : {}
  const afterObj = entry.new_values && typeof entry.new_values === 'object' ? entry.new_values : {}
  const keys = Array.from(new Set([...Object.keys(beforeObj), ...Object.keys(afterObj)]))
  return keys.map((field) => ({
    field,
    before: beforeObj[field],
    after: afterObj[field],
  }))
}

function describeAuditError(error: unknown): { title: string; detail: string; notInitialized?: boolean } {
  if (isAuditNotInitializedError(error)) {
    return {
      notInitialized: true,
      title: 'Journal d’activité non encore initialisé côté base de données',
      detail:
        'La migration SQL du journal d’audit n’a pas encore été appliquée sur l’environnement distant. Aucun événement ne peut être affiché tant que cette table n’est pas prête.',
    }
  }
  if (error instanceof AuditLogRequestError) {
    if (error.status === 403) {
      return {
        title: 'Accès refusé par le serveur',
        detail:
          'Votre compte ne dispose pas de la permission « Consulter le journal d’activité » (audit_view).',
      }
    }
    if (error.status === 401) {
      return {
        title: 'Session expirée',
        detail: 'Veuillez vous reconnecter pour consulter le journal d’activité.',
      }
    }
    if (error.status === 404) {
      return {
        title: 'Service de journal d’activité indisponible sur ce serveur',
        detail:
          'La route API /api/admin/audit-logs n’est pas encore déployée sur cet environnement.',
      }
    }
    return {
      title: 'Impossible de charger le journal d’activité',
      detail: error.message || 'Erreur serveur inattendue.',
    }
  }
  return {
    title: 'Impossible de contacter le serveur',
    detail: error instanceof Error ? error.message : 'Vérifiez votre connexion puis réessayez.',
  }
}

export default function AdminAuditLogPage() {
  const { showToast } = useToast()
  const { hasPermission, canExportAudit, isSuperAdmin } = usePermissions()
  const { role } = useAuthStore()
  const [searchParams, setSearchParams] = useSearchParams()

  const basePath = role === 'super_admin' || isSuperAdmin ? '/superadmin' : '/admin'

  // Filters synced with URL for actor_id / actor_label / search
  const [searchInput, setSearchInput] = useState(() => searchParams.get('search') || '')
  const [debouncedSearch, setDebouncedSearch] = useState(() => searchParams.get('search') || '')
  const [actorIdFilter, setActorIdFilter] = useState(() => searchParams.get('actor_id') || '')
  const [actorLabelFilter, setActorLabelFilter] = useState(() => searchParams.get('actor_label') || '')
  const [actorRoleFilter, setActorRoleFilter] = useState<AuditActorRole | ''>('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [actionFilter, setActionFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState<AuditStatus | ''>('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)

  // Metadata from /api/admin/audit-logs/meta
  const [metaCategories, setMetaCategories] = useState<string[]>([])
  const [metaActors, setMetaActors] = useState<AuditLogMetaActor[]>([])
  const [metaRoles, setMetaRoles] = useState<AuditActorRole[]>([])

  // Data state
  const [entries, setEntries] = useState<AuditLogEntry[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [summary, setSummary] = useState<AuditSummaryCounts | null>(null)
  const [coverage, setCoverage] = useState<AuditCoverageInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorInfo, setErrorInfo] = useState<{
    title: string
    detail: string
    notInitialized?: boolean
  } | null>(null)
  const [exporting, setExporting] = useState(false)

  // Detail slide-over
  const [selectedEntry, setSelectedEntry] = useState<AuditLogEntry | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const closeDrawerButtonRef = useRef<HTMLButtonElement | null>(null)

  const allowExport = canExportAudit()

  // Sync URL query params when navigating from Users or Permissions page
  useEffect(() => {
    const urlActorId = searchParams.get('actor_id') || ''
    const urlActorLabel = searchParams.get('actor_label') || ''
    const urlSearch = searchParams.get('search') || ''
    setActorIdFilter(urlActorId)
    setActorLabelFilter(urlActorLabel)
    if (urlSearch && urlSearch !== searchInput) {
      setSearchInput(urlSearch)
      setDebouncedSearch(urlSearch)
    }
    setPage(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams.toString()])

  // Debounce search input
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  // Load metadata once (categories, actors, roles, coverage)
  useEffect(() => {
    let active = true
    auditLogService
      .getMeta()
      .then((meta) => {
        if (!active) return
        setMetaCategories(meta.categories)
        setMetaActors(meta.actors)
        setMetaRoles(meta.actor_roles)
        setCoverage((prev) => prev || meta.coverage)
      })
      .catch(() => {
        // Non-blocking: main list fetch handles and renders persistent errors.
      })
    return () => {
      active = false
    }
  }, [])

  const fetchLogs = useCallback(async () => {
    setLoading(true)
    setErrorInfo(null)
    try {
      const response = await auditLogService.list({
        page,
        page_size: PAGE_SIZE,
        search: debouncedSearch || undefined,
        actor_id: actorIdFilter || undefined,
        actor_role: actorRoleFilter || undefined,
        category: categoryFilter || undefined,
        action: actionFilter.trim() || undefined,
        status: statusFilter || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      })
      setEntries(response.results)
      setTotalCount(response.count)
      setHasMore(response.has_more)
      setSummary(response.summary)
      setCoverage(response.coverage)
    } catch (err) {
      setEntries([])
      setTotalCount(0)
      setHasMore(false)
      setSummary(null)
      setErrorInfo(describeAuditError(err))
    } finally {
      setLoading(false)
    }
  }, [
    page,
    debouncedSearch,
    actorIdFilter,
    actorRoleFilter,
    categoryFilter,
    actionFilter,
    statusFilter,
    dateFrom,
    dateTo,
  ])

  useEffect(() => {
    void fetchLogs()
  }, [fetchLogs])

  // Close drawer on Escape
  useEffect(() => {
    if (!selectedEntry) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedEntry(null)
        setDetailError(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    closeDrawerButtonRef.current?.focus()
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedEntry])

  const openDetail = async (entry: AuditLogEntry) => {
    setSelectedEntry(entry)
    setDetailError(null)
    setDetailLoading(true)
    try {
      const fresh = await auditLogService.getById(entry.id)
      setSelectedEntry(fresh)
    } catch (err) {
      setDetailError(
        err instanceof Error ? err.message : 'Impossible de charger le détail complet.'
      )
    } finally {
      setDetailLoading(false)
    }
  }

  const applyActorFilter = (actorId: string, actorLabel: string) => {
    setActorIdFilter(actorId)
    setActorLabelFilter(actorLabel)
    setPage(1)
    const next = new URLSearchParams(searchParams)
    if (actorId) {
      next.set('actor_id', actorId)
      if (actorLabel) next.set('actor_label', actorLabel)
      else next.delete('actor_label')
    } else {
      next.delete('actor_id')
      next.delete('actor_label')
    }
    setSearchParams(next, { replace: true })
  }

  const resetAllFilters = () => {
    setSearchInput('')
    setDebouncedSearch('')
    setActorIdFilter('')
    setActorLabelFilter('')
    setActorRoleFilter('')
    setCategoryFilter('')
    setActionFilter('')
    setStatusFilter('')
    setDateFrom('')
    setDateTo('')
    setPage(1)
    setSearchParams({}, { replace: true })
  }

  const handleExportCsv = async () => {
    if (!allowExport || exporting) return
    setExporting(true)
    try {
      const { blob, exportedCount, totalCount: total, truncated } = await auditLogService.exportCsv({
        search: debouncedSearch || undefined,
        actor_id: actorIdFilter || undefined,
        actor_role: actorRoleFilter || undefined,
        category: categoryFilter || undefined,
        action: actionFilter.trim() || undefined,
        status: statusFilter || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      const stamp = new Date().toISOString().slice(0, 10)
      link.href = url
      link.download = `buymore-journal-activite-${stamp}.csv`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
      showToast(
        truncated
          ? `Export CSV téléchargé (${exportedCount} premiers événements sur ${total}).`
          : `Export CSV téléchargé (${exportedCount} événement${exportedCount > 1 ? 's' : ''}).`,
        'success'
      )
    } catch (err) {
      const info = describeAuditError(err)
      showToast(info.detail || info.title, 'error')
    } finally {
      setExporting(false)
    }
  }

  const resolvedActorChipLabel = useMemo(() => {
    if (actorLabelFilter) return actorLabelFilter
    const found = metaActors.find((a) => a.id === actorIdFilter)
    return found?.label || actorIdFilter
  }, [actorIdFilter, actorLabelFilter, metaActors])

  const activeChips = useMemo<AdminActiveFilterChip[]>(() => {
    const chips: AdminActiveFilterChip[] = []
    if (actorIdFilter) {
      chips.push({
        id: 'actor',
        label: `Personne : ${resolvedActorChipLabel}`,
        onRemove: () => applyActorFilter('', ''),
      })
    }
    if (actorRoleFilter) {
      chips.push({
        id: 'actor_role',
        label: `Rôle : ${ROLE_LABELS[actorRoleFilter] || actorRoleFilter}`,
        onRemove: () => {
          setActorRoleFilter('')
          setPage(1)
        },
      })
    }
    if (categoryFilter) {
      chips.push({
        id: 'category',
        label: `Module : ${getCategoryLabel(categoryFilter)}`,
        onRemove: () => {
          setCategoryFilter('')
          setPage(1)
        },
      })
    }
    if (actionFilter.trim()) {
      chips.push({
        id: 'action',
        label: `Action : ${actionFilter.trim()}`,
        onRemove: () => {
          setActionFilter('')
          setPage(1)
        },
      })
    }
    if (statusFilter) {
      chips.push({
        id: 'status',
        label: `Résultat : ${STATUS_META[statusFilter].label}`,
        onRemove: () => {
          setStatusFilter('')
          setPage(1)
        },
      })
    }
    if (dateFrom) {
      chips.push({
        id: 'date_from',
        label: `Depuis : ${dateFrom}`,
        onRemove: () => {
          setDateFrom('')
          setPage(1)
        },
      })
    }
    if (dateTo) {
      chips.push({
        id: 'date_to',
        label: `Jusqu’au : ${dateTo}`,
        onRemove: () => {
          setDateTo('')
          setPage(1)
        },
      })
    }
    return chips
  }, [
    actorIdFilter,
    resolvedActorChipLabel,
    actorRoleFilter,
    categoryFilter,
    actionFilter,
    statusFilter,
    dateFrom,
    dateTo,
  ])

  const hasFilters = Boolean(debouncedSearch || activeChips.length > 0)
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))
  const selectedDiffRows = useMemo(
    () => (selectedEntry ? buildDiffRows(selectedEntry) : []),
    [selectedEntry]
  )
  const selectedTargetLink = useMemo(
    () =>
      selectedEntry
        ? resolveAuditTargetLink(selectedEntry, basePath, hasPermission, isSuperAdmin)
        : null,
    [selectedEntry, basePath, hasPermission, isSuperAdmin]
  )

  return (
    <div className="space-y-5">
      <AdminPageHeader
        icon={<History className="h-5 w-5 text-indigo-600" />}
        title="Journal d’activité"
        subtitle="Traçabilité serveur des actions effectuées par les comptes et administrateurs (heure de Bamako, GMT+0)."
        count={!loading && !errorInfo ? totalCount : undefined}
        countLabel={`événement${totalCount > 1 ? 's' : ''}`}
        onRefresh={() => void fetchLogs()}
        refreshing={loading}
        actions={
          allowExport ? (
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={exporting || loading || Boolean(errorInfo)}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {exporting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              <span>Exporter CSV</span>
            </button>
          ) : null
        }
      />

      {/* Real coverage transparency notice (no retroactive history claimed) */}
      <div
        role="note"
        className="flex items-start gap-3 rounded-xl border border-indigo-100 bg-indigo-50/70 px-4 py-3 text-sm text-indigo-950"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
        <div className="space-y-0.5">
          <p className="font-medium">
            {coverage?.started_at
              ? `Journalisation active depuis le ${formatBamakoDateTime(coverage.started_at)}`
              : 'Couverture du journal d’activité'}
          </p>
          <p className="text-xs text-indigo-900/80">
            {coverage?.note ||
              'Seules les actions enregistrées par le serveur après l’activation de ce journal apparaissent ici. Les opérations antérieures ne sont pas reconstituées rétroactivement.'}{' '}
            Les mots de passe, jetons et données sensibles sont expurgés avant enregistrement.
          </p>
        </div>
      </div>

      {/* Real server status breakdown pills (no decorative charts) */}
      {!errorInfo && summary && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full border border-gray-200 bg-white px-3 py-1 font-medium text-gray-700">
            Total filtré : <strong>{summary.total}</strong>
          </span>
          <button
            type="button"
            onClick={() => {
              setStatusFilter(statusFilter === 'success' ? '' : 'success')
              setPage(1)
            }}
            className={`rounded-full border px-3 py-1 font-medium transition-colors ${
              statusFilter === 'success'
                ? 'border-emerald-400 bg-emerald-100 text-emerald-900'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
            }`}
          >
            Succès : <strong>{summary.success}</strong>
          </button>
          <button
            type="button"
            onClick={() => {
              setStatusFilter(statusFilter === 'denied' ? '' : 'denied')
              setPage(1)
            }}
            className={`rounded-full border px-3 py-1 font-medium transition-colors ${
              statusFilter === 'denied'
                ? 'border-amber-400 bg-amber-100 text-amber-950'
                : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
            }`}
          >
            Refusés : <strong>{summary.denied}</strong>
          </button>
          <button
            type="button"
            onClick={() => {
              setStatusFilter(statusFilter === 'failure' ? '' : 'failure')
              setPage(1)
            }}
            className={`rounded-full border px-3 py-1 font-medium transition-colors ${
              statusFilter === 'failure'
                ? 'border-red-400 bg-red-100 text-red-900'
                : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
            }`}
          >
            Échecs : <strong>{summary.failure}</strong>
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <AdminFilterBar
        searchValue={searchInput}
        onSearchChange={setSearchInput}
        searchPlaceholder="Rechercher une personne, un résumé, une action ou un identifiant..."
        chips={activeChips}
        onResetAll={hasFilters ? resetAllFilters : undefined}
        secondaryRow={
          <div className="grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
            <div>
              <label
                htmlFor="audit-actor-filter"
                className="mb-1 block text-xs font-medium text-gray-600"
              >
                Personne / Admin
              </label>
              <select
                id="audit-actor-filter"
                value={actorIdFilter}
                onChange={(e) => {
                  const id = e.target.value
                  const match = metaActors.find((a) => a.id === id)
                  applyActorFilter(id, match?.label || '')
                }}
                className="w-full rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-sm text-gray-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="">Toutes les personnes</option>
                {actorIdFilter && !metaActors.some((a) => a.id === actorIdFilter) && (
                  <option value={actorIdFilter}>{resolvedActorChipLabel}</option>
                )}
                {metaActors.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label} ({ROLE_LABELS[a.role] || a.role})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="audit-category-filter"
                className="mb-1 block text-xs font-medium text-gray-600"
              >
                Module / Type
              </label>
              <select
                id="audit-category-filter"
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value)
                  setPage(1)
                }}
                className="w-full rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-sm text-gray-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="">Tous les modules</option>
                {(metaCategories.length > 0 ? metaCategories : Object.keys(CATEGORY_LABELS)).map(
                  (cat) => (
                    <option key={cat} value={cat}>
                      {getCategoryLabel(cat)}
                    </option>
                  )
                )}
              </select>
            </div>

            <div>
              <label
                htmlFor="audit-action-filter"
                className="mb-1 block text-xs font-medium text-gray-600"
              >
                Action exacte / préfixe
              </label>
              <input
                id="audit-action-filter"
                type="text"
                value={actionFilter}
                onChange={(e) => {
                  setActionFilter(e.target.value)
                  setPage(1)
                }}
                placeholder="ex: orders. ou permissions.updated"
                className="w-full rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-sm text-gray-800 placeholder:text-gray-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="audit-status-filter"
                className="mb-1 block text-xs font-medium text-gray-600"
              >
                Résultat
              </label>
              <select
                id="audit-status-filter"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as AuditStatus | '')
                  setPage(1)
                }}
                className="w-full rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-sm text-gray-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="">Tous les résultats</option>
                <option value="success">Succès</option>
                <option value="denied">Refusé (droits)</option>
                <option value="failure">Échec</option>
                <option value="attempted">Tentative</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="audit-date-from"
                className="mb-1 flex items-center gap-1 text-xs font-medium text-gray-600"
              >
                <Calendar className="h-3.5 w-3.5 text-gray-400" />
                Du
              </label>
              <input
                id="audit-date-from"
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value)
                  setPage(1)
                }}
                className="w-full rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-sm text-gray-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="audit-date-to"
                className="mb-1 flex items-center gap-1 text-xs font-medium text-gray-600"
              >
                <Calendar className="h-3.5 w-3.5 text-gray-400" />
                Au
              </label>
              <input
                id="audit-date-to"
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value)
                  setPage(1)
                }}
                className="w-full rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-sm text-gray-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            {metaRoles.length > 0 && (
              <div className="sm:col-span-2 lg:col-span-2">
                <label
                  htmlFor="audit-role-filter"
                  className="mb-1 block text-xs font-medium text-gray-600"
                >
                  Rôle de l’auteur
                </label>
                <select
                  id="audit-role-filter"
                  value={actorRoleFilter}
                  onChange={(e) => {
                    setActorRoleFilter(e.target.value as AuditActorRole | '')
                    setPage(1)
                  }}
                  className="w-full rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-sm text-gray-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="">Tous les rôles</option>
                  {metaRoles.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r] || r}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        }
      />

      {/* Persistent Error Banner — never disguised as empty */}
      {errorInfo && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-5 text-red-900 shadow-sm"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
              <div>
                <h2 className="text-sm font-semibold">{errorInfo.title}</h2>
                <p className="mt-1 text-sm text-red-800/90">{errorInfo.detail}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void fetchLogs()}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-red-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-red-700"
            >
              Réessayer
            </button>
          </div>
        </div>
      )}

      {/* Loading skeleton */}
      {loading && !errorInfo && <AdminSkeleton variant="table" count={8} columns={6} />}

      {/* True empty state (ONLY when loaded without error) */}
      {!loading && !errorInfo && entries.length === 0 && (
        <AdminEmptyState
          icon={<History className="h-10 w-10 text-gray-400" />}
          title={
            hasFilters
              ? 'Aucune action ne correspond à vos filtres'
              : 'Aucune action enregistrée pour le moment'
          }
          description={
            hasFilters
              ? 'Essayez d’élargir la plage de dates ou de réinitialiser les filtres actifs.'
              : 'Les actions administratives et sensibles réalisées à partir de maintenant apparaîtront ici.'
          }
          action={
            hasFilters ? (
              <button
                type="button"
                onClick={resetAllFilters}
                className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Réinitialiser les filtres
              </button>
            ) : undefined
          }
        />
      )}

      {/* Results — Desktop table + Mobile cards */}
      {!loading && !errorInfo && entries.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
              <thead className="bg-gray-50/80 text-xs font-semibold uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3">Date (Bamako)</th>
                  <th className="px-4 py-3">Personne</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Élément concerné</th>
                  <th className="px-4 py-3">Résultat</th>
                  <th className="px-4 py-3 text-right">Détail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {entries.map((entry) => {
                  const statusCfg = STATUS_META[entry.status] || STATUS_META.success
                  const StatusIcon = statusCfg.icon
                  const actorName = entry.actor?.label || 'Système'
                  const actorRole = ROLE_LABELS[entry.actor?.role || ''] || entry.actor?.role || '—'
                  return (
                    <tr
                      key={entry.id}
                      onClick={() => void openDetail(entry)}
                      className="cursor-pointer transition-colors hover:bg-indigo-50/40"
                    >
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-600">
                        <div className="flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-gray-400" />
                          <span>{formatBamakoDateTime(entry.created_at)}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-700">
                            <UserIcon className="h-3.5 w-3.5" />
                          </div>
                          <div className="min-w-0">
                            <div className="truncate font-medium text-gray-900">{actorName}</div>
                            <div className="truncate text-xs text-gray-500">
                              {actorRole}
                              {entry.actor?.email ? ` · ${entry.actor.email}` : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-gray-900">
                          {describeAction(entry)}
                        </div>
                        <div className="text-xs text-gray-500">
                          <span className="font-mono">{entry.action}</span>
                          {entry.http_method && (
                            <span className="ml-2 rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] text-gray-600">
                              {entry.http_method}
                              {entry.http_status ? ` ${entry.http_status}` : ''}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-xs font-medium text-gray-800">
                          {getEntityLabel(entry.entity_type, entry.category)}
                        </div>
                        {entry.entity_id && (
                          <div className="max-w-[200px] truncate font-mono text-xs text-gray-500">
                            {entry.entity_id}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusCfg.className}`}
                        >
                          <StatusIcon className="h-3.5 w-3.5" />
                          {statusCfg.label}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            void openDetail(entry)
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:border-indigo-300 hover:text-indigo-700"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Voir
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="divide-y divide-gray-100 md:hidden">
            {entries.map((entry) => {
              const statusCfg = STATUS_META[entry.status] || STATUS_META.success
              const StatusIcon = statusCfg.icon
              const actorName = entry.actor?.label || 'Système'
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => void openDetail(entry)}
                  className="block w-full p-4 text-left transition-colors hover:bg-gray-50"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-gray-900">
                        {describeAction(entry)}
                      </p>
                      <p className="mt-0.5 text-xs text-gray-600">{actorName}</p>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusCfg.className}`}
                    >
                      <StatusIcon className="h-3 w-3" />
                      {statusCfg.label}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
                    <span>
                      {getEntityLabel(entry.entity_type, entry.category)}
                      {entry.entity_id ? ` · ${entry.entity_id}` : ''}
                    </span>
                    <span>{formatBamakoDateTime(entry.created_at)}</span>
                  </div>
                </button>
              )
            })}
          </div>

          {/* Server pagination */}
          <div className="flex flex-col items-center justify-between gap-3 border-t border-gray-200 bg-gray-50/70 px-4 py-3 text-xs text-gray-600 sm:flex-row">
            <div>
              Page <span className="font-semibold text-gray-900">{page}</span> sur{' '}
              <span className="font-semibold text-gray-900">{totalPages}</span> ({totalCount}{' '}
              événement{totalCount > 1 ? 's' : ''})
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1 || loading}
                className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-1.5 font-medium text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ChevronLeft className="h-4 w-4" />
                Précédent
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => p + 1)}
                disabled={(!hasMore && page >= totalPages) || loading}
                className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-1.5 font-medium text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Suivant
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Action Detail Slide-over Drawer */}
      {selectedEntry && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="audit-detail-title"
          onClick={() => {
            setSelectedEntry(null)
            setDetailError(null)
          }}
        >
          <div
            className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-gray-200 px-5 py-4">
              <div className="min-w-0">
                <p className="text-xs font-medium uppercase tracking-wide text-indigo-600">
                  Détail de l’action #{selectedEntry.id}
                </p>
                <h2
                  id="audit-detail-title"
                  className="mt-0.5 truncate text-base font-bold text-gray-900"
                >
                  {describeAction(selectedEntry)}
                </h2>
                <p className="mt-0.5 text-xs text-gray-500">
                  {formatBamakoDateTime(selectedEntry.created_at, true)}
                </p>
              </div>
              <button
                ref={closeDrawerButtonRef}
                type="button"
                onClick={() => {
                  setSelectedEntry(null)
                  setDetailError(null)
                }}
                aria-label="Fermer le détail"
                className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 text-sm">
              {detailLoading && (
                <div className="flex items-center gap-2 rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                  Actualisation du détail serveur...
                </div>
              )}
              {detailError && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  {detailError}
                </div>
              )}

              {/* Author & Target metadata */}
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-gray-200 bg-gray-50/70 p-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-medium text-gray-500">Auteur</p>
                  <p className="mt-0.5 font-semibold text-gray-900">
                    {selectedEntry.actor?.label || 'Système'}
                  </p>
                  {selectedEntry.actor?.email && (
                    <p className="text-xs text-gray-600">{selectedEntry.actor.email}</p>
                  )}
                  <p className="mt-0.5 text-xs text-gray-500">
                    Rôle : {ROLE_LABELS[selectedEntry.actor?.role || ''] || selectedEntry.actor?.role || '—'}
                  </p>
                  {selectedEntry.actor?.id && (
                    <button
                      type="button"
                      onClick={() => {
                        applyActorFilter(
                          selectedEntry.actor.id!,
                          selectedEntry.actor.label || selectedEntry.actor.email || selectedEntry.actor.id!
                        )
                        setSelectedEntry(null)
                      }}
                      className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-800"
                    >
                      <Filter className="h-3 w-3" />
                      Filtrer sur cette personne
                    </button>
                  )}
                </div>

                <div>
                  <p className="text-xs font-medium text-gray-500">Élément concerné</p>
                  <p className="mt-0.5 font-semibold text-gray-900">
                    {getEntityLabel(selectedEntry.entity_type, selectedEntry.category)}
                  </p>
                  <p className="text-xs text-gray-500">
                    Module : {getCategoryLabel(selectedEntry.category)}
                  </p>
                  {selectedEntry.entity_id && (
                    <p className="mt-0.5 break-all font-mono text-xs text-gray-600">
                      ID : {selectedEntry.entity_id}
                    </p>
                  )}
                  {selectedTargetLink && (
                    <Link
                      to={selectedTargetLink.to}
                      onClick={() => setSelectedEntry(null)}
                      className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-800"
                    >
                      <ExternalLink className="h-3 w-3" />
                      {selectedTargetLink.label}
                    </Link>
                  )}
                </div>

                <div>
                  <p className="text-xs font-medium text-gray-500">Action & Résultat</p>
                  <p className="mt-0.5 font-mono text-xs text-gray-800">{selectedEntry.action}</p>
                  <div className="mt-1">
                    {(() => {
                      const cfg = STATUS_META[selectedEntry.status] || STATUS_META.success
                      const Icon = cfg.icon
                      return (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${cfg.className}`}
                        >
                          <Icon className="h-3 w-3" />
                          {cfg.label}
                        </span>
                      )
                    })()}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-medium text-gray-500">Requête serveur</p>
                  <p className="mt-0.5 break-all font-mono text-xs text-gray-700">
                    {selectedEntry.http_method || '—'} {selectedEntry.http_path || ''}
                    {selectedEntry.http_status ? ` (${selectedEntry.http_status})` : ''}
                  </p>
                  {selectedEntry.ip_address && (
                    <p className="mt-0.5 text-xs text-gray-500">IP : {selectedEntry.ip_address}</p>
                  )}
                  {selectedEntry.request_id && (
                    <p className="mt-0.5 break-all font-mono text-[11px] text-gray-400">
                      Req : {selectedEntry.request_id}
                    </p>
                  )}
                </div>
              </div>

              {/* Redacted Before / After diff */}
              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Changements enregistrés (expurgés côté serveur)
                </h3>
                {selectedDiffRows.length > 0 ? (
                  <div className="overflow-hidden rounded-xl border border-gray-200">
                    <table className="min-w-full divide-y divide-gray-200 text-xs">
                      <thead className="bg-gray-50 text-left font-semibold text-gray-600">
                        <tr>
                          <th className="px-3 py-2">Champ</th>
                          <th className="px-3 py-2">Avant</th>
                          <th className="px-3 py-2">Après</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {selectedDiffRows.map((row) => (
                          <tr key={row.field}>
                            <td className="align-top px-3 py-2 font-mono font-medium text-gray-800">
                              {row.field}
                            </td>
                            <td className="align-top whitespace-pre-wrap break-all px-3 py-2 font-mono text-red-700">
                              {formatDiffValue(row.before)}
                            </td>
                            <td className="align-top whitespace-pre-wrap break-all px-3 py-2 font-mono text-emerald-700">
                              {formatDiffValue(row.after)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="rounded-lg border border-dashed border-gray-200 bg-gray-50 px-3.5 py-3 text-xs text-gray-500">
                    Aucun champ avant/après détaillé pour cette action.
                  </p>
                )}
              </div>

              {/* Safe Metadata */}
              {selectedEntry.metadata && Object.keys(selectedEntry.metadata).length > 0 && (
                <div>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Métadonnées autorisées
                  </h3>
                  <pre className="overflow-x-auto rounded-xl border border-gray-200 bg-gray-50 p-3 font-mono text-xs text-gray-700">
                    {JSON.stringify(selectedEntry.metadata, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
