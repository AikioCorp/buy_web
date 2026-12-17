import { usePermissions } from '../../../hooks/usePermissions'
import React, { useState, useEffect, useCallback } from 'react'
import {
  Mail,
  Search,
  Trash2,
  Download,
  RefreshCw,
  Loader2,
  AlertCircle,
  Users,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import {
  newsletterService,
  NewsletterSubscriber,
} from '../../../lib/api/newsletterService'
import { useToast } from '../../../components/Toast'
import { useConfirm } from '../../../components/ConfirmModal'
import { buildUtf8BomCsv } from '../../../utils/csvExport'

const PAGE_SIZE = 50

export const buildNewsletterCsv = (subscribers: NewsletterSubscriber[]): string => {
  const rows: unknown[][] = [
    ['ID', 'Email', 'Source', 'Statut', "Date d'inscription"],
  ]
  subscribers.forEach((sub) => {
    const dateRaw = sub.created_at || sub.subscribed_at || ''
    const formattedDate = dateRaw ? new Date(dateRaw).toLocaleString('fr-FR') : ''
    rows.push([
      sub.id,
      sub.email,
      sub.source || 'homepage',
      sub.is_active === false ? 'Inactif' : 'Actif',
      formattedDate,
    ])
  })
  return buildUtf8BomCsv(rows)
}

const SuperAdminNewsletterPage: React.FC = () => {
  const { hasPermission } = usePermissions()
  const canExport = hasPermission('newsletter_export')
  const canManage = hasPermission('newsletter_manage')
  const { showToast } = useToast()
  const { confirm } = useConfirm()
  const [subscribers, setSubscribers] = useState<NewsletterSubscriber[]>([])
  const [totalCount, setTotalCount] = useState<number | null>(null)
  const [currentPage, setCurrentPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [deletingId, setDeletingId] = useState<string | number | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim())
      setCurrentPage(1)
    }, 350)
    return () => clearTimeout(timer)
  }, [searchQuery])

  const loadSubscribers = useCallback(async (page: number, search: string) => {
    try {
      setLoading(true)
      setError(null)
      const data = await newsletterService.getSubscribers({
        page,
        pageSize: PAGE_SIZE,
        search: search || undefined,
      })
      setSubscribers(data.results)
      setTotalCount(data.count)
      setHasMore(data.hasMore)
    } catch (err: any) {
      const message = err?.message || 'Impossible de charger les abonnés newsletter'
      setError(message)
      setSubscribers([])
      setTotalCount(null)
      setHasMore(false)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadSubscribers(currentPage, debouncedSearch)
  }, [currentPage, debouncedSearch, loadSubscribers])

  const totalPages = Math.max(1, Math.ceil((totalCount || 0) / PAGE_SIZE))

  const handleDelete = async (subscriber: NewsletterSubscriber) => {
    if (!canManage) return
    const ok = await confirm({
      title: 'Supprimer cet abonné ?',
      message: `Voulez-vous retirer ${subscriber.email} de la liste newsletter ?`,
      confirmText: 'Supprimer',
      cancelText: 'Annuler',
      type: 'danger',
    })
    if (!ok) return

    try {
      setDeletingId(subscriber.id)
      await newsletterService.deleteSubscriber(subscriber.id)
      showToast('Abonné supprimé avec succès', 'success')
      const nextPage =
        subscribers.length === 1 && currentPage > 1 ? currentPage - 1 : currentPage
      if (nextPage !== currentPage) {
        setCurrentPage(nextPage)
      } else {
        await loadSubscribers(currentPage, debouncedSearch)
      }
    } catch (err: any) {
      showToast(err?.message || "Erreur lors de la suppression de l'abonné", 'error')
    } finally {
      setDeletingId(null)
    }
  }

  const handleExportCsv = async () => {
    if (!canExport) return
    try {
      setExporting(true)
      const allSubscribers = await newsletterService.getAllSubscribers(
        debouncedSearch || undefined
      )
      if (allSubscribers.length === 0) {
        showToast('Aucun abonné à exporter', 'error')
        return
      }
      const csv = buildNewsletterCsv(allSubscribers)
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      const dateStamp = new Date().toISOString().slice(0, 10)
      link.href = url
      link.setAttribute('download', `newsletter-buymore-${dateStamp}.csv`)
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
      showToast(`${allSubscribers.length} abonné(s) exporté(s) en CSV`, 'success')
    } catch (err: any) {
      showToast(err?.message || "Erreur lors de l'export CSV", 'error')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-green-600 flex items-center justify-center">
              <Mail className="w-5 h-5 text-white" />
            </div>
            Newsletter
          </h1>
          <p className="text-gray-500 mt-1">
            Gestion des inscrits et export CSV complet pour vos campagnes email
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => loadSubscribers(currentPage, debouncedSearch)}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2.5 bg-gray-100 text-gray-700 rounded-xl hover:bg-gray-200 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Actualiser
          </button>
          <button
            onClick={handleExportCsv}
            disabled={!canExport || exporting || loading || Boolean(error) || !totalCount}
            className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-emerald-600 to-green-600 text-white rounded-xl hover:from-emerald-700 hover:to-green-700 transition-colors shadow-lg shadow-emerald-500/25 disabled:opacity-50"
          >
            {exporting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            {exporting ? 'Export...' : 'Exporter CSV'}
          </button>
        </div>
      </div>

      {/* Counter + Search */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-100 flex items-center justify-center">
            <Users className="w-6 h-6 text-emerald-600" />
          </div>
          <div>
            <p className="text-sm text-gray-500">Total inscrits</p>
            <p className="text-2xl font-bold text-gray-900">
              {loading ? '…' : totalCount === null ? '—' : new Intl.NumberFormat('fr-FR').format(totalCount)}
            </p>
          </div>
        </div>

        <div className="md:col-span-2 bg-white rounded-2xl border border-gray-100 p-5 shadow-sm flex items-center">
          <div className="relative w-full">
            <Search className="w-5 h-5 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher par email ou source..."
              className="w-full pl-11 pr-4 py-2.5 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-200 focus:border-emerald-500"
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-red-700">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <span className="text-sm font-medium">{error}</span>
          </div>
          <button
            onClick={() => loadSubscribers(currentPage, debouncedSearch)}
            className="px-3 py-1.5 text-sm font-medium bg-red-600 text-white rounded-lg hover:bg-red-700"
          >
            Réessayer
          </button>
        </div>
      )}

      {/* Subscribers Table */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        {loading && subscribers.length === 0 ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-8 h-8 text-emerald-600 animate-spin" />
          </div>
        ) : error ? (
          <div className="text-center py-16 text-gray-500">
            <AlertCircle className="w-10 h-10 text-gray-300 mx-auto mb-3" />
            <p className="font-medium">Liste des inscrits indisponible.</p>
          </div>
        ) : subscribers.length === 0 ? (
          <div className="text-center py-16 text-gray-500">
            <Mail className="w-10 h-10 text-gray-300 mx-auto mb-3" />
            <p className="font-medium">
              {debouncedSearch
                ? 'Aucun abonné ne correspond à votre recherche.'
                : 'Aucun inscrit pour le moment.'}
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-gray-50 text-gray-600 text-xs uppercase">
                  <tr>
                    <th className="px-5 py-3">Email</th>
                    <th className="px-5 py-3">Source</th>
                    <th className="px-5 py-3">Statut</th>
                    <th className="px-5 py-3">Date d'inscription</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {subscribers.map((sub) => {
                    const rawDate = sub.created_at || sub.subscribed_at
                    return (
                      <tr key={sub.id} className="hover:bg-gray-50">
                        <td className="px-5 py-3.5 font-medium text-gray-900">{sub.email}</td>
                        <td className="px-5 py-3.5 text-gray-600">
                          <span className="px-2.5 py-0.5 rounded-full text-xs bg-gray-100 text-gray-700">
                            {sub.source || 'homepage'}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                              sub.is_active === false
                                ? 'bg-gray-100 text-gray-600'
                                : 'bg-green-100 text-green-700'
                            }`}
                          >
                            {sub.is_active === false ? 'Inactif' : 'Actif'}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-gray-500">
                          {rawDate ? new Date(rawDate).toLocaleDateString('fr-FR') : '—'}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            onClick={() => handleDelete(sub)}
                            disabled={!canManage || deletingId === sub.id}
                            className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50"
                            title="Supprimer cet abonné"
                            aria-label={`Supprimer ${sub.email}`}
                          >
                            {deletingId === sub.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Trash2 className="w-4 h-4" />
                            )}
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="px-5 py-3.5 border-t border-gray-100 flex items-center justify-between text-sm text-gray-600">
                <span>
                  Page <strong>{currentPage}</strong> sur <strong>{totalPages}</strong> ({totalCount} inscrits)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={loading || currentPage <= 1}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-50"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    Précédent
                  </button>
                  <button
                    onClick={() => setCurrentPage((p) => p + 1)}
                    disabled={loading || !hasMore || currentPage >= totalPages}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-50"
                  >
                    Suivant
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

export default SuperAdminNewsletterPage
