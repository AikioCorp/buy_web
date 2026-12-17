import React, { useState, useEffect } from 'react'
import {
  Star, Eye, Trash2, CheckCircle, XCircle, AlertTriangle,
  MessageSquare, Store, ThumbsUp, Lock, Clock
} from 'lucide-react'
import { useToast } from '../../../components/Toast'
import { reviewsService, Review } from '../../../lib/api/reviewsService'
import { usePermissions } from '../../../hooks/usePermissions'
import { AdminPageHeader } from '../../../components/admin/AdminPageHeader'
import { AdminKpiCard } from '../../../components/admin/AdminKpiCard'
import { AdminFilterBar, AdminActiveFilterChip } from '../../../components/admin/AdminFilterBar'
import { AdminSkeleton, AdminEmptyState } from '../../../components/admin/AdminSkeleton'

const getReviewerName = (review: any): string => {
  if (review?.user?.name) return review.user.name
  const full = `${review?.user?.first_name || ''} ${review?.user?.last_name || ''}`.trim()
  return full || review?.user?.email || 'Utilisateur'
}

const getShopName = (review: any): string | undefined => {
  return review?.shop?.name || review?.store?.name
}

const AdminReviewsPage: React.FC = () => {
  const { showToast } = useToast()
  const { canViewReviews, canModerateReviews, isSuperAdmin, hasPermission } = usePermissions()
  const [reviews, setReviews] = useState<Review[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [selectedReview, setSelectedReview] = useState<Review | null>(null)
  const [isViewModalOpen, setIsViewModalOpen] = useState(false)

  const hasAccess = isSuperAdmin || canViewReviews()
  const canModerate = isSuperAdmin || canModerateReviews()

  const loadReviews = async (silent = false) => {
    try {
      if (silent) setRefreshing(true)
      else setLoading(true)
      setError(null)

      const response = await reviewsService.getAllReviews({ limit: 100 })
      if (response.error) {
        setError(response.error)
        showToast(response.error, 'error')
        setReviews([])
        return
      }

      const rawResults = response.data?.results || []
      const normalized = rawResults.map((r: any) => ({
        ...r,
        status: r.status || 'pending',
        comment: r.comment || '',
        helpful_count: r.helpful_count ?? 0,
        user: {
          id: r.user?.id ?? r.user_id ?? 0,
          name: getReviewerName(r),
          email: r.user?.email || '',
        },
        shop: getShopName(r) ? { id: r.shop?.id ?? r.store?.id ?? r.store_id ?? 0, name: getShopName(r)! } : undefined,
      }))
      setReviews(normalized)
    } catch (err: any) {
      const errMsg = err?.message || 'Erreur de chargement des avis'
      setError(errMsg)
      showToast(errMsg, 'error')
      setReviews([])
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    if (hasAccess) {
      loadReviews()
    }
  }, [hasAccess])

  const handleApprove = async (review: Review) => {
    if (!canModerate) {
      showToast('Permission insuffisante', 'error')
      return
    }
    try {
      const res = await reviewsService.approveReview(review.id)
      if (res.error) throw new Error(res.error)
      setReviews(prev => prev.map(r => r.id === review.id ? { ...r, status: 'approved' } : r))
      showToast('Avis approuvé', 'success')
    } catch (err: any) {
      showToast(err?.message || "Erreur lors de l'approbation", 'error')
    }
  }

  const handleReject = async (review: Review) => {
    if (!canModerate) {
      showToast('Permission insuffisante', 'error')
      return
    }
    const reason = window.prompt('Raison du rejet (facultatif) :')
    if (reason === null) return
    try {
      const res = await reviewsService.rejectReview(review.id, reason)
      if (res.error) throw new Error(res.error)
      setReviews(prev => prev.map(r => r.id === review.id ? { ...r, status: 'rejected' } : r))
      showToast('Avis rejeté', 'success')
    } catch (err: any) {
      showToast(err?.message || 'Erreur lors du rejet', 'error')
    }
  }

  const handleDelete = async (review: Review) => {
    if (!hasPermission('reviews_delete')) {
      showToast('Permission insuffisante', 'error')
      return
    }
    if (!window.confirm('Êtes-vous sûr de vouloir supprimer définitivement cet avis ?')) return
    try {
      const res = await reviewsService.deleteReviewAdmin(review.id)
      if (res.error) throw new Error(res.error)
      setReviews(prev => prev.filter(r => r.id !== review.id))
      showToast('Avis supprimé définitivement', 'success')
    } catch (err: any) {
      showToast(err?.message || 'Erreur lors de la suppression', 'error')
    }
  }

  // Permission denied view (after hooks!)
  if (!hasAccess) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] p-6">
        <div className="w-20 h-20 rounded-full bg-red-100 flex items-center justify-center mb-6">
          <Lock className="w-10 h-10 text-red-500" />
        </div>
        <h2 className="text-2xl font-bold text-gray-900 mb-2">Accès refusé</h2>
        <p className="text-gray-500 text-center max-w-md">
          Vous n'avez pas la permission d'accéder à cette page.
          Contactez un administrateur pour obtenir les droits nécessaires.
        </p>
      </div>
    )
  }

  const pendingCount = reviews.filter(r => r.status === 'pending').length
  const approvedCount = reviews.filter(r => r.status === 'approved').length
  const rejectedCount = reviews.filter(r => r.status === 'rejected').length
  const pct = (part: number) => (reviews.length > 0 ? Math.round((part / reviews.length) * 100) : 0)

  const filteredReviews = reviews.filter(review => {
    const q = searchQuery.trim().toLowerCase()
    const matchesSearch = !q || (
      (review.user?.name || '').toLowerCase().includes(q) ||
      (review.comment || '').toLowerCase().includes(q) ||
      (review.product?.name || '').toLowerCase().includes(q) ||
      (review.shop?.name || '').toLowerCase().includes(q)
    )
    const matchesStatus = statusFilter === 'all' || review.status === statusFilter
    return matchesSearch && matchesStatus
  })

  const activeChips: AdminActiveFilterChip[] = []
  if (statusFilter !== 'all') {
    const labels: Record<string, string> = {
      pending: 'En attente',
      approved: 'Approuvés',
      rejected: 'Rejetés',
    }
    activeChips.push({
      id: 'status',
      label: `Statut : ${labels[statusFilter] || statusFilter}`,
      onRemove: () => setStatusFilter('all'),
    })
  }
  if (searchQuery.trim()) {
    activeChips.push({
      id: 'search',
      label: `Recherche : "${searchQuery.trim()}"`,
      onRemove: () => setSearchQuery(''),
    })
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'approved': return { icon: CheckCircle, label: 'Approuvé', bg: 'bg-emerald-50 text-emerald-700' }
      case 'rejected': return { icon: XCircle, label: 'Rejeté', bg: 'bg-red-50 text-red-700' }
      default: return { icon: AlertTriangle, label: 'En attente', bg: 'bg-amber-50 text-amber-700' }
    }
  }

  const renderStars = (rating: number) => {
    return Array.from({ length: 5 }).map((_, i) => (
      <Star
        key={i}
        size={16}
        className={i < rating ? 'text-amber-400 fill-amber-400' : 'text-gray-200'}
      />
    ))
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      <AdminPageHeader
        icon={<Star className="w-5 h-5" />}
        title="Gestion des Avis"
        subtitle="Modérez les avis clients sur les produits et les boutiques."
        count={reviews.length}
        countLabel="avis"
        onRefresh={() => loadReviews(true)}
        refreshing={refreshing}
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <AdminKpiCard
          label="Total"
          value={reviews.length}
          icon={<MessageSquare className="w-5 h-5" />}
          tone="indigo"
          active={statusFilter === 'all'}
          proportion={100}
          onClick={() => setStatusFilter('all')}
        />
        <AdminKpiCard
          label="En attente"
          value={pendingCount}
          icon={<Clock className="w-5 h-5" />}
          tone="amber"
          pulse
          active={statusFilter === 'pending'}
          proportion={pct(pendingCount)}
          onClick={() => setStatusFilter(prev => prev === 'pending' ? 'all' : 'pending')}
        />
        <AdminKpiCard
          label="Approuvés"
          value={approvedCount}
          icon={<CheckCircle className="w-5 h-5" />}
          tone="emerald"
          active={statusFilter === 'approved'}
          proportion={pct(approvedCount)}
          onClick={() => setStatusFilter(prev => prev === 'approved' ? 'all' : 'approved')}
        />
        <AdminKpiCard
          label="Rejetés"
          value={rejectedCount}
          icon={<XCircle className="w-5 h-5" />}
          tone="red"
          active={statusFilter === 'rejected'}
          proportion={pct(rejectedCount)}
          onClick={() => setStatusFilter(prev => prev === 'rejected' ? 'all' : 'rejected')}
        />
      </div>

      {/* Filters */}
      <AdminFilterBar
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Rechercher par client, commentaire, produit ou boutique..."
        pills={[
          { id: 'all', label: 'Tous', count: reviews.length },
          { id: 'pending', label: 'En attente', count: pendingCount },
          { id: 'approved', label: 'Approuvés', count: approvedCount },
          { id: 'rejected', label: 'Rejetés', count: rejectedCount },
        ]}
        activePillId={statusFilter}
        onPillChange={setStatusFilter}
        chips={activeChips}
        onResetAll={() => {
          setStatusFilter('all')
          setSearchQuery('')
        }}
      />

      {/* Reviews List */}
      {loading ? (
        <AdminSkeleton variant="list" count={6} />
      ) : error ? (
        <div className="bg-white rounded-2xl border border-red-100 shadow-sm p-8 text-center">
          <p className="text-red-600 text-sm font-medium">{error}</p>
          <button
            type="button"
            onClick={() => loadReviews(false)}
            className="mt-4 px-4 py-2 text-sm font-medium bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors"
          >
            Réessayer
          </button>
        </div>
      ) : filteredReviews.length === 0 ? (
        <AdminEmptyState
          icon={<MessageSquare className="w-6 h-6" />}
          title="Aucun avis trouvé"
          description="Il n'y a pas d'avis correspondant à vos critères."
          action={
            activeChips.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all')
                  setSearchQuery('')
                }}
                className="px-4 py-2 text-sm font-medium bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors"
              >
                Réinitialiser les filtres
              </button>
            )
          }
        />
      ) : (
        <div className="space-y-4">
          {filteredReviews.map((review) => {
            const statusInfo = getStatusBadge(review.status)
            const StatusIcon = statusInfo.icon
            const reviewerName = review.user?.name || 'Utilisateur'

            return (
              <div key={review.id} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 hover:shadow-md transition-all">
                <div className="flex items-start gap-4">
                  {/* User Avatar */}
                  <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white font-bold flex-shrink-0 uppercase">
                    {reviewerName.charAt(0)}
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="min-w-0">
                        <h3 className="font-bold text-gray-900 truncate">{reviewerName}</h3>
                        {review.user?.email && <p className="text-xs text-gray-500 truncate">{review.user.email}</p>}
                      </div>
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold shrink-0 ${statusInfo.bg}`}>
                        <StatusIcon size={14} />
                        {statusInfo.label}
                      </span>
                    </div>

                    {/* Product / Shop Info */}
                    {(review.product || review.shop) && (
                      <div className="flex items-center gap-2 mb-2.5 text-xs sm:text-sm text-gray-600 flex-wrap">
                        {review.shop && (
                          <span className="inline-flex items-center gap-1">
                            <Store size={14} className="text-gray-400" />
                            {review.shop.name}
                          </span>
                        )}
                        {review.shop && review.product && <span className="text-gray-300">•</span>}
                        {review.product && <span className="font-medium text-gray-800">{review.product.name}</span>}
                      </div>
                    )}

                    {/* Rating */}
                    <div className="flex items-center gap-2 mb-2.5">
                      <div className="flex">{renderStars(review.rating)}</div>
                      <span className="text-xs text-gray-500">({review.rating}/5)</span>
                    </div>

                    {/* Comment */}
                    {review.comment && <p className="text-sm text-gray-700 mb-4">{review.comment}</p>}
                    
                    {/* Footer */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-4 text-sm text-gray-500">
                        <span>{new Date(review.created_at).toLocaleDateString('fr-FR')}</span>
                        <span className="flex items-center gap-1">
                          <ThumbsUp size={14} />
                          {review.helpful_count} utile
                        </span>
                      </div>
                      
                      {/* Actions */}
                      <div className="flex items-center gap-2">
                        {canModerate && review.status === 'pending' && (
                          <>
                            <button
                              onClick={() => handleApprove(review)}
                              className="flex items-center gap-1.5 px-3 py-1.5 bg-green-50 text-green-600 rounded-lg hover:bg-green-100 transition-colors text-sm font-medium"
                            >
                              <CheckCircle size={14} />
                              Approuver
                            </button>
                            <button
                              onClick={() => handleReject(review)}
                              className="flex items-center gap-1.5 px-3 py-1.5 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition-colors text-sm font-medium"
                            >
                              <XCircle size={14} />
                              Rejeter
                            </button>
                          </>
                        )}
                        <button
                          onClick={() => { setSelectedReview(review); setIsViewModalOpen(true) }}
                          className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                        >
                          <Eye size={18} className="text-gray-500" />
                        </button>
                        {hasPermission('reviews_delete') && (
                          <button
                            onClick={() => handleDelete(review)}
                            className="p-2 hover:bg-red-50 text-gray-500 hover:text-red-600 rounded-lg transition-colors"
                          >
                            <Trash2 size={18} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* View Modal */}
      {isViewModalOpen && selectedReview && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg">
            <div className="p-6 border-b border-gray-100">
              <h2 className="text-xl font-bold text-gray-900">Détails de l'avis</h2>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-yellow-400 to-orange-500 flex items-center justify-center text-white font-bold">
                  {selectedReview.user.name.charAt(0)}
                </div>
                <div>
                  <p className="font-bold text-gray-900">{selectedReview.user.name}</p>
                  <p className="text-sm text-gray-500">{selectedReview.user.email}</p>
                </div>
              </div>
              
              <div className="flex">{renderStars(selectedReview.rating)}</div>
              
              <p className="text-gray-700 bg-gray-50 p-4 rounded-xl">{selectedReview.comment}</p>
              
              <div className="text-sm text-gray-500">
                Publié le {new Date(selectedReview.created_at).toLocaleDateString('fr-FR')}
              </div>
            </div>
            <div className="p-6 border-t border-gray-100 flex justify-end">
              <button
                onClick={() => setIsViewModalOpen(false)}
                className="px-6 py-2.5 bg-gray-100 text-gray-700 rounded-xl hover:bg-gray-200 transition-colors font-medium"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default AdminReviewsPage
