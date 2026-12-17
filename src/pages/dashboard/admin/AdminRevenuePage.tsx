import React, { useState, useEffect } from 'react'
import {
  Wallet, TrendingUp, Store, Clock, CheckCircle, XCircle,
  Loader2, AlertTriangle, Banknote, ArrowDownCircle
} from 'lucide-react'
import { vendorService, WithdrawalRequest, ShopRevenue, AdminRevenueStats } from '../../../lib/api/vendorService'
import { AdminPageHeader } from '../../../components/admin/AdminPageHeader'
import { AdminKpiCard } from '../../../components/admin/AdminKpiCard'
import { AdminFilterBar, AdminActiveFilterChip } from '../../../components/admin/AdminFilterBar'
import { AdminSkeleton, AdminEmptyState } from '../../../components/admin/AdminSkeleton'
import { usePermissions } from '../../../hooks/usePermissions'

const AdminRevenuePage: React.FC = () => {
  const { hasPermission } = usePermissions()
  const canManage = hasPermission('revenue_manage')
  const [activeTab, setActiveTab] = useState<'overview' | 'shops'>('overview')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [stats, setStats] = useState<AdminRevenueStats | null>(null)
  const [shops, setShops] = useState<ShopRevenue[]>([])
  const [shopsTotal, setShopsTotal] = useState(0)
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([])
  const [withdrawalsTotal, setWithdrawalsTotal] = useState(0)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  // Action modal
  const [actionModal, setActionModal] = useState<{ withdrawal: WithdrawalRequest; action: string } | null>(null)
  const [adminNotes, setAdminNotes] = useState('')
  const [actionLoading, setActionLoading] = useState(false)

  useEffect(() => {
    loadData()
  }, [])

  useEffect(() => {
    if (loading) return
    if (activeTab === 'overview') loadWithdrawals()
    if (activeTab === 'shops') loadShops()
  }, [activeTab, statusFilter])

  const loadData = async (silent = false) => {
    try {
      if (silent) setRefreshing(true)
      else setLoading(true)
      const [statsRes, withdrawalsRes, shopsRes] = await Promise.all([
        vendorService.getAdminRevenueStats(),
        vendorService.getAllWithdrawals({ status: statusFilter || undefined, search: searchQuery || undefined }),
        vendorService.getRevenueByShop({ search: searchQuery || undefined }),
      ])

      if (statsRes.data) {
        const d = (statsRes.data as any).data || statsRes.data
        setStats(d)
      }
      if (withdrawalsRes.data) {
        const d = (withdrawalsRes.data as any).data || withdrawalsRes.data
        setWithdrawals(d.withdrawals || [])
        setWithdrawalsTotal(d.total || 0)
      }
      if (shopsRes.data) {
        const d = (shopsRes.data as any).data || shopsRes.data
        setShops(d.shops || [])
        setShopsTotal(d.total || 0)
      }
    } catch (error) {
      console.error('Error loading revenue data:', error)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  const loadWithdrawals = async () => {
    try {
      const res = await vendorService.getAllWithdrawals({
        status: statusFilter || undefined,
        search: searchQuery || undefined,
      })
      if (res.data) {
        const d = (res.data as any).data || res.data
        setWithdrawals(d.withdrawals || [])
        setWithdrawalsTotal(d.total || 0)
      }
    } catch (error) {
      console.error('Error loading withdrawals:', error)
    }
  }

  const loadShops = async () => {
    try {
      const res = await vendorService.getRevenueByShop({ search: searchQuery || undefined })
      if (res.data) {
        const d = (res.data as any).data || res.data
        setShops(d.shops || [])
        setShopsTotal(d.total || 0)
      }
    } catch (error) {
      console.error('Error loading shops revenue:', error)
    }
  }

  useEffect(() => {
    if (!canManage) {
      setActionModal(null)
    }
  }, [canManage])

  const handleAction = async () => {
    if (!canManage || !actionModal) return
    try {
      setActionLoading(true)
      await vendorService.updateWithdrawalStatus(
        actionModal.withdrawal.id,
        actionModal.action,
        adminNotes || undefined
      )
      setActionModal(null)
      setAdminNotes('')
      loadData()
    } catch (error: any) {
      console.error('Error updating withdrawal:', error)
    } finally {
      setActionLoading(false)
    }
  }

  const fmt = (a: number) => a.toLocaleString('fr-FR') + ' XOF'
  const fmtDate = (d: string) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })

  const getStatusBadge = (status: string) => {
    const config: Record<string, { label: string; cls: string }> = {
      pending: { label: 'En attente', cls: 'bg-yellow-100 text-yellow-800' },
      approved: { label: 'Approuvé', cls: 'bg-green-100 text-green-800' },
      rejected: { label: 'Rejeté', cls: 'bg-red-100 text-red-800' },
      processing: { label: 'En cours', cls: 'bg-blue-100 text-blue-800' },
      completed: { label: 'Effectué', cls: 'bg-emerald-100 text-emerald-800' },
    }
    const c = config[status] || config.pending
    return <span className={`px-2 py-1 rounded-full text-xs font-medium ${c.cls}`}>{c.label}</span>
  }

  const withdrawalChips: AdminActiveFilterChip[] = []
  if (statusFilter) {
    const statusLabels: Record<string, string> = {
      pending: 'En attente',
      approved: 'Approuvé',
      processing: 'En cours',
      completed: 'Effectué',
      rejected: 'Rejeté',
    }
    withdrawalChips.push({
      id: 'status',
      label: `Statut : ${statusLabels[statusFilter] || statusFilter}`,
      onRemove: () => setStatusFilter(''),
    })
  }
  if (searchQuery.trim()) {
    withdrawalChips.push({
      id: 'search',
      label: `Recherche : "${searchQuery.trim()}"`,
      onRemove: () => setSearchQuery(''),
    })
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <AdminPageHeader
        icon={<Wallet className="w-5 h-5" />}
        title="Revenus & Retraits"
        subtitle="Vue globale des revenus de la plateforme et gestion des demandes de retrait."
        count={activeTab === 'overview' ? withdrawalsTotal : shopsTotal}
        countLabel={activeTab === 'overview' ? 'retraits' : 'boutiques'}
        onRefresh={() => loadData(true)}
        refreshing={refreshing}
      />

      {loading ? (
        <div className="space-y-6">
          <AdminSkeleton variant="kpi" count={4} />
          <AdminSkeleton variant="list" count={6} />
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          {stats && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <AdminKpiCard
                label="Revenu total"
                value={fmt(stats.total_revenue)}
                subtitle={`${stats.delivered_orders} commandes livrées`}
                icon={<TrendingUp className="w-5 h-5" />}
                tone="indigo"
                onClick={() => setActiveTab('shops')}
              />
              <AdminKpiCard
                label="Ce mois"
                value={fmt(stats.month_revenue)}
                subtitle={`${stats.total_orders} commandes totales`}
                icon={<Banknote className="w-5 h-5" />}
                tone="blue"
                proportion={
                  stats.total_revenue > 0
                    ? Math.round((stats.month_revenue / stats.total_revenue) * 100)
                    : 0
                }
              />
              <AdminKpiCard
                label="Retraits en attente"
                value={fmt(stats.pending_withdrawals_amount)}
                subtitle={`${stats.pending_withdrawals_count} demande${stats.pending_withdrawals_count > 1 ? 's' : ''}`}
                icon={<Clock className="w-5 h-5" />}
                tone="amber"
                pulse={stats.pending_withdrawals_count > 0}
                active={activeTab === 'overview' && statusFilter === 'pending'}
                onClick={() => {
                  setActiveTab('overview')
                  setStatusFilter('pending')
                }}
              />
              <AdminKpiCard
                label="Solde plateforme"
                value={fmt(stats.platform_balance)}
                subtitle={`${fmt(stats.total_paid_out)} déjà versé`}
                icon={<Wallet className="w-5 h-5" />}
                tone="emerald"
              />
            </div>
          )}

          {/* Tabs */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="flex border-b border-gray-100">
              {[
                { id: 'overview', label: 'Demandes de retrait', icon: <ArrowDownCircle size={16} /> },
                { id: 'shops', label: 'Revenus par boutique', icon: <Store size={16} /> },
              ].map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as 'overview' | 'shops')}
                  className={`flex-1 py-4 text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
                    activeTab === tab.id ? 'text-indigo-600 border-b-2 border-indigo-600 bg-indigo-50/40' : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  {tab.icon} {tab.label}
                </button>
              ))}
            </div>

            <div className="p-4 sm:p-6 space-y-5">
              {/* Withdrawals Tab */}
              {activeTab === 'overview' && (
                <div className="space-y-4">
                  <AdminFilterBar
                    searchValue={searchQuery}
                    onSearchChange={setSearchQuery}
                    searchPlaceholder="Rechercher une boutique, un téléphone..."
                    pills={[
                      { id: '', label: 'Tous' },
                      { id: 'pending', label: 'En attente', count: stats?.pending_withdrawals_count },
                      { id: 'approved', label: 'Approuvé' },
                      { id: 'processing', label: 'En cours' },
                      { id: 'completed', label: 'Effectué' },
                      { id: 'rejected', label: 'Rejeté' },
                    ]}
                    activePillId={statusFilter}
                    onPillChange={(id) => setStatusFilter(id)}
                    chips={withdrawalChips}
                    onResetAll={() => {
                      setStatusFilter('')
                      setSearchQuery('')
                    }}
                    rightSlot={
                      <button
                        type="button"
                        onClick={loadWithdrawals}
                        className="px-3.5 py-2 text-xs sm:text-sm font-medium bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors"
                      >
                        Filtrer
                      </button>
                    }
                  />

                  {withdrawals.length === 0 ? (
                    <AdminEmptyState
                      icon={<Wallet className="w-6 h-6" />}
                      title="Aucune demande de retrait"
                      description="Aucune demande ne correspond à vos filtres actuels."
                      action={
                        withdrawalChips.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setStatusFilter('')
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
                    <div className="space-y-3">
                      {withdrawals.map(w => (
                        <div key={w.id} className="flex flex-col sm:flex-row sm:items-center justify-between p-4 bg-gray-50/70 border border-gray-100 rounded-xl gap-4 hover:bg-gray-50 transition-colors">
                          <div className="flex items-center gap-4">
                            <div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center flex-shrink-0">
                              <ArrowDownCircle size={20} className="text-indigo-600" />
                            </div>
                            <div>
                              <p className="font-semibold text-gray-900 text-sm">
                                {(w as any).stores?.name || `Boutique #${w.shop_id}`}
                              </p>
                              <p className="text-xs sm:text-sm text-gray-500">
                                {w.method_name || w.method} {w.phone_number && `• ${w.phone_number}`} {w.account_name && `• ${w.account_name}`}
                              </p>
                              <p className="text-xs text-gray-400">{fmtDate(w.created_at)}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-4">
                            <div className="text-right">
                              <p className="font-bold text-gray-900">{fmt(w.amount)}</p>
                              {w.transfer_fee > 0 && (
                                <p className="text-xs text-gray-500">Frais: {fmt(w.transfer_fee)} • Net: {fmt(w.net_amount)}</p>
                              )}
                              <div className="mt-1">{getStatusBadge(w.status)}</div>
                            </div>
                            {canManage && w.status === 'pending' && (
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => { setActionModal({ withdrawal: w, action: 'approved' }); setAdminNotes('') }}
                                  className="p-2 bg-emerald-100 text-emerald-700 rounded-lg hover:bg-emerald-200 transition-colors"
                                  title="Approuver"
                                >
                                  <CheckCircle size={18} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => { setActionModal({ withdrawal: w, action: 'rejected' }); setAdminNotes('') }}
                                  className="p-2 bg-red-100 text-red-700 rounded-lg hover:bg-red-200 transition-colors"
                                  title="Rejeter"
                                >
                                  <XCircle size={18} />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Shops Revenue Tab */}
              {activeTab === 'shops' && (
                <div className="space-y-4">
                  <AdminFilterBar
                    searchValue={searchQuery}
                    onSearchChange={setSearchQuery}
                    searchPlaceholder="Rechercher une boutique..."
                    rightSlot={
                      <button
                        type="button"
                        onClick={loadShops}
                        className="px-3.5 py-2 text-xs sm:text-sm font-medium bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors"
                      >
                        Filtrer
                      </button>
                    }
                  />

                  {shops.length === 0 ? (
                    <AdminEmptyState
                      icon={<Store className="w-6 h-6" />}
                      title="Aucune boutique trouvée"
                      description="Aucune boutique ne correspond à votre recherche."
                    />
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="min-w-full">
                        <thead>
                          <tr className="border-b border-gray-200">
                            <th className="text-left py-3 px-4 text-xs font-medium text-gray-500 uppercase">Boutique</th>
                            <th className="text-right py-3 px-4 text-xs font-medium text-gray-500 uppercase">Revenu total</th>
                            <th className="text-right py-3 px-4 text-xs font-medium text-gray-500 uppercase">Versé</th>
                            <th className="text-right py-3 px-4 text-xs font-medium text-gray-500 uppercase">En attente</th>
                            <th className="text-right py-3 px-4 text-xs font-medium text-gray-500 uppercase">Solde dispo</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {shops.map(shop => (
                            <tr key={shop.id} className="hover:bg-indigo-50/20 transition-colors">
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-3">
                                  <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center flex-shrink-0">
                                    <Store size={16} className="text-indigo-600" />
                                  </div>
                                  <div>
                                    <p className="font-medium text-gray-900 text-sm">{shop.name}</p>
                                    <p className="text-xs text-gray-500">{shop.is_active ? 'Active' : 'Inactive'}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-4 text-right font-medium text-sm">{fmt(shop.total_revenue)}</td>
                              <td className="py-3 px-4 text-right text-sm text-emerald-600">{fmt(shop.total_paid_out)}</td>
                              <td className="py-3 px-4 text-right text-sm text-amber-600">{fmt(shop.pending_payout)}</td>
                              <td className="py-3 px-4 text-right font-bold text-sm">{fmt(shop.available_balance)}</td>
                            </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
            </div>
          </div>
        </>
      )}

      {/* Action Modal */}
      {canManage && actionModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="p-6 border-b border-gray-200">
              <h2 className="text-lg font-bold text-gray-900">
                {actionModal.action === 'approved' ? 'Approuver le retrait' : 'Rejeter le retrait'}
              </h2>
              <p className="text-sm text-gray-500 mt-1">
                {(actionModal.withdrawal as any).stores?.name || `Boutique #${actionModal.withdrawal.shop_id}`} — {fmt(actionModal.withdrawal.amount)}
              </p>
            </div>
            <div className="p-6">
              <div className="bg-gray-50 rounded-xl p-4 mb-4 text-sm space-y-1">
                <div className="flex justify-between"><span className="text-gray-500">Méthode</span><span>{actionModal.withdrawal.method_name}</span></div>
                {actionModal.withdrawal.phone_number && (
                  <div className="flex justify-between"><span className="text-gray-500">Téléphone</span><span>{actionModal.withdrawal.phone_number}</span></div>
                )}
                <div className="flex justify-between"><span className="text-gray-500">Montant</span><span className="font-bold">{fmt(actionModal.withdrawal.amount)}</span></div>
                {actionModal.withdrawal.transfer_fee > 0 && (
                  <>
                    <div className="flex justify-between text-red-600"><span>Frais</span><span>-{fmt(actionModal.withdrawal.transfer_fee)}</span></div>
                    <div className="flex justify-between font-bold border-t pt-1"><span>Net à verser</span><span>{fmt(actionModal.withdrawal.net_amount)}</span></div>
                  </>
                )}
              </div>

              {actionModal.action === 'rejected' && (
                <div className="flex items-start gap-2 p-3 bg-red-50 rounded-lg text-sm text-red-700 mb-4">
                  <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
                  <span>Le vendeur sera notifié du rejet. Le montant sera remis dans son solde disponible.</span>
                </div>
              )}

              <label className="block text-sm font-medium text-gray-700 mb-2">
                Note {actionModal.action === 'rejected' ? '(raison du rejet)' : '(optionnel)'}
              </label>
              <textarea
                value={adminNotes}
                onChange={e => setAdminNotes(e.target.value)}
                rows={3}
                placeholder={actionModal.action === 'rejected' ? 'Raison du rejet...' : 'Note pour le vendeur...'}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              />
            </div>
            <div className="p-6 border-t border-gray-200 flex justify-end gap-3">
              <button
                onClick={() => setActionModal(null)}
                className="px-4 py-2.5 border border-gray-300 rounded-xl text-gray-700 hover:bg-gray-50"
                disabled={actionLoading}
              >
                Annuler
              </button>
              <button
                onClick={handleAction}
                disabled={actionLoading || (actionModal.action === 'rejected' && !adminNotes)}
                className={`px-6 py-2.5 rounded-xl font-medium text-white flex items-center gap-2 disabled:opacity-50 ${
                  actionModal.action === 'approved' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {actionLoading ? <Loader2 className="animate-spin" size={16} /> : null}
                {actionModal.action === 'approved' ? 'Approuver' : 'Rejeter'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default AdminRevenuePage
