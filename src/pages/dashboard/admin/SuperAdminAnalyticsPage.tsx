import React, { useState, useEffect, useCallback, useRef } from 'react'
import { usePermissions, ALL_PERMISSIONS } from '../../../hooks/usePermissions'
import { useAuthStore } from '../../../stores/authStore'
import PostHogReport from '../../../components/admin/PostHogReport'
import {
  TrendingUp,
  TrendingDown,
  Users,
  ShoppingBag,
  Store,
  Package,
  DollarSign,
  ArrowUp,
  ArrowDown,
  Mail,
  RefreshCw,
  AlertCircle,
  Loader2,
} from 'lucide-react'
import {
  analyticsService,
  AdminAnalyticsSummary,
  AnalyticsPeriod,
} from '../../../lib/api/analyticsService'

const ORDER_STATUS_LABELS: Record<string, { label: string; badgeClass: string }> = {
  pending: { label: 'En attente', badgeClass: 'bg-yellow-100 text-yellow-800' },
  confirmed: { label: 'Confirmée', badgeClass: 'bg-blue-100 text-blue-800' },
  processing: { label: 'En préparation', badgeClass: 'bg-indigo-100 text-indigo-800' },
  shipped: { label: 'Expédiée', badgeClass: 'bg-purple-100 text-purple-800' },
  delivered: { label: 'Livrée', badgeClass: 'bg-green-100 text-green-800' },
  cancelled: { label: 'Annulée', badgeClass: 'bg-red-100 text-red-800' },
}

const formatNumber = (value: number) => new Intl.NumberFormat('fr-FR').format(Math.round(value || 0))

const formatPercent = (value: number | null | undefined) => {
  if (value === null || value === undefined || Number.isNaN(value)) return null
  const rounded = Math.round(value * 10) / 10
  return `${rounded > 0 ? '+' : ''}${rounded}%`
}

const SuperAdminAnalyticsPage: React.FC = () => {
  const { user } = useAuthStore()
  const accountId = user?.id == null ? null : String(user.id)
  const { hasPermission } = usePermissions()
  const canViewBusinessStats = hasPermission('analytics_view') || hasPermission('statistics_view')
  const canViewPostHog = hasPermission(ALL_PERMISSIONS.ANALYTICS_POSTHOG_VIEW)
  const [summary, setSummary] = useState<AdminAnalyticsSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [period, setPeriod] = useState<AnalyticsPeriod>('month')
  const statsRequestSeqRef = useRef(0)

  const loadStats = useCallback(async (selectedPeriod: AnalyticsPeriod) => {
    const reqId = ++statsRequestSeqRef.current
    if (!canViewBusinessStats) { setSummary(null); setError(null); setLoading(false); return }
    try {
      setLoading(true)
      setError(null)
      const data = await analyticsService.getAdminSummary(selectedPeriod)
      if (reqId === statsRequestSeqRef.current) {
        setSummary(data)
      }
    } catch (err: any) {
      if (reqId === statsRequestSeqRef.current) {
        console.error('Erreur chargement analytiques:', err)
        setError(err?.message || 'Impossible de charger les analytiques')
      }
    } finally {
      if (reqId === statsRequestSeqRef.current) {
        setLoading(false)
      }
    }
  }, [canViewBusinessStats, accountId])

  useEffect(() => {
    loadStats(period)
    return () => { statsRequestSeqRef.current += 1 }
  }, [period, loadStats])

  const totals = summary?.totals
  const growth = summary?.growth
  const series = summary?.series || []
  const topShops = summary?.topShops || []
  const topProducts = summary?.topProducts || []
  const recentOrders = summary?.recentOrders || []

  const maxRevenue = Math.max(...series.map((s) => Number(s.revenue) || 0), 1)
  const nonCancelledOrders = Math.max(
    (totals?.totalOrders || 0) - (totals?.cancelledOrders || 0),
    0
  )
  const avgBasket =
    nonCancelledOrders > 0 ? Math.round((totals?.totalRevenue || 0) / nonCancelledOrders) : 0
  const deliveryRate =
    totals && totals.totalOrders > 0
      ? Math.round((totals.deliveredOrders / totals.totalOrders) * 1000) / 10
      : 0
  const cancellationRate =
    totals && totals.totalOrders > 0
      ? Math.round((totals.cancelledOrders / totals.totalOrders) * 1000) / 10
      : 0

  const renderGrowthBadge = (value: number | null | undefined) => {
    const formatted = formatPercent(value)
    if (!formatted || value === null || value === undefined) {
      return <span className="text-xs text-gray-400 mt-2 block">Pas de comparaison</span>
    }
    const isPositive = value >= 0
    return (
      <div
        className={`flex items-center gap-1 mt-2 text-xs font-medium ${
          isPositive ? 'text-green-600' : 'text-red-600'
        }`}
      >
        {isPositive ? <ArrowUp size={13} /> : <ArrowDown size={13} />}
        <span>{formatted} vs période préc.</span>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900">Analytiques</h1>
          <p className="text-gray-600 mt-1">
            Données réelles de la plateforme pour la période sélectionnée
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(['week', 'month', 'year'] as const).map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                period === p
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {p === 'week' ? 'Semaine' : p === 'month' ? 'Mois' : 'Année'}
            </button>
          ))}
          {canViewBusinessStats && (
            <button
              onClick={() => loadStats(period)}
              disabled={loading}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Actualiser
            </button>
          )}
        </div>
      </div>

      {canViewPostHog && <PostHogReport period={period} />}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-red-700">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <span className="text-sm font-medium">{error}</span>
          </div>
          <button
            onClick={() => loadStats(period)}
            className="px-3 py-1.5 text-sm font-medium bg-red-600 text-white rounded-lg hover:bg-red-700"
          >
            Réessayer
          </button>
        </div>
      )}

      {canViewBusinessStats && (loading && !summary ? (
        <div className="flex items-center justify-center min-h-[45vh]">
          <div className="text-center">
            <Loader2 className="w-10 h-10 text-indigo-600 animate-spin mx-auto mb-3" />
            <p className="text-gray-500 text-sm">Chargement des analytiques...</p>
          </div>
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            <div className="bg-white rounded-xl shadow-sm p-5 border border-gray-100">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-500">Revenu Total</p>
                  <p className="text-xl font-bold text-gray-900 mt-1">
                    {formatNumber(totals?.totalRevenue || 0)}
                  </p>
                  <p className="text-xs text-gray-500">FCFA</p>
                  {renderGrowthBadge(growth?.revenueChange)}
                </div>
                <div className="w-11 h-11 rounded-full bg-emerald-100 flex items-center justify-center flex-shrink-0">
                  <DollarSign className="w-5 h-5 text-emerald-600" />
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm p-5 border border-gray-100">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-500">Commandes</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">
                    {formatNumber(totals?.totalOrders || 0)}
                  </p>
                  {renderGrowthBadge(growth?.ordersChange)}
                </div>
                <div className="w-11 h-11 rounded-full bg-green-100 flex items-center justify-center flex-shrink-0">
                  <ShoppingBag className="w-5 h-5 text-green-600" />
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm p-5 border border-gray-100">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-500">Utilisateurs</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">
                    {formatNumber(totals?.totalUsers || 0)}
                  </p>
                  {renderGrowthBadge(growth?.usersChange)}
                </div>
                <div className="w-11 h-11 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                  <Users className="w-5 h-5 text-blue-600" />
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm p-5 border border-gray-100">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-500">Boutiques</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">
                    {formatNumber(totals?.totalShops || 0)}
                  </p>
                  {renderGrowthBadge(growth?.shopsChange)}
                </div>
                <div className="w-11 h-11 rounded-full bg-purple-100 flex items-center justify-center flex-shrink-0">
                  <Store className="w-5 h-5 text-purple-600" />
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm p-5 border border-gray-100">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-500">Produits</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">
                    {formatNumber(totals?.totalProducts || 0)}
                  </p>
                  {renderGrowthBadge(growth?.productsChange)}
                </div>
                <div className="w-11 h-11 rounded-full bg-orange-100 flex items-center justify-center flex-shrink-0">
                  <Package className="w-5 h-5 text-orange-600" />
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm p-5 border border-gray-100">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-500">Newsletter</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">
                    {formatNumber(totals?.newsletterSubscribers || 0)}
                  </p>
                  <span className="text-xs text-gray-500 mt-2 block">Abonnés actifs</span>
                </div>
                <div className="w-11 h-11 rounded-full bg-rose-100 flex items-center justify-center flex-shrink-0">
                  <Mail className="w-5 h-5 text-rose-600" />
                </div>
              </div>
            </div>
          </div>

          {/* Chart & Computed Indicators */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Revenue Chart */}
            <div className="lg:col-span-2 bg-white rounded-xl shadow-sm p-6 border border-gray-100">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="text-lg font-bold text-gray-900">Évolution des Revenus</h2>
                  <p className="text-sm text-gray-500">
                    Revenus et commandes réels sur la période ({period === 'week' ? '7 jours' : period === 'month' ? 'mois' : 'année'})
                  </p>
                </div>
                {growth?.revenueChange !== null && growth?.revenueChange !== undefined && (
                  <div
                    className={`flex items-center gap-1.5 font-semibold ${
                      growth.revenueChange >= 0 ? 'text-green-600' : 'text-red-600'
                    }`}
                  >
                    {growth.revenueChange >= 0 ? (
                      <TrendingUp size={20} />
                    ) : (
                      <TrendingDown size={20} />
                    )}
                    <span>{formatPercent(growth.revenueChange)}</span>
                  </div>
                )}
              </div>

              {series.length === 0 ? (
                <div className="h-64 flex items-center justify-center text-gray-400 text-sm">
                  Aucune donnée de revenus sur cette période.
                </div>
              ) : (
                <div className="h-64 flex items-end justify-between gap-2 pt-6">
                  {series.map((point, idx) => {
                    const value = Number(point.revenue) || 0
                    const height = Math.max(Math.round((value / maxRevenue) * 200), value > 0 ? 12 : 4)
                    return (
                      <div key={`${point.label}-${idx}`} className="flex-1 min-w-0 flex flex-col items-center group">
                        <div
                          className="w-full max-w-[44px] bg-gradient-to-t from-indigo-600 to-indigo-400 rounded-t-lg hover:from-indigo-700 hover:to-indigo-500 transition-all cursor-pointer relative"
                          style={{ height: `${height}px` }}
                        >
                          <div className="hidden group-hover:block absolute -top-14 left-1/2 -translate-x-1/2 bg-gray-900 text-white text-xs px-2.5 py-1.5 rounded-lg whitespace-nowrap z-20 shadow-lg">
                            <p className="font-semibold">{formatNumber(value)} FCFA</p>
                            <p className="text-gray-300">
                              {point.orders} cmd • {point.users} inscr.
                            </p>
                          </div>
                        </div>
                        <span className="text-[11px] text-gray-500 mt-2 truncate max-w-full">
                          {point.label}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Computed Indicators */}
            <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
              <h2 className="text-lg font-bold text-gray-900 mb-6">Indicateurs clés</h2>

              <div className="space-y-5">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-sm font-medium text-gray-700">Panier moyen</span>
                    <span className="text-sm font-bold text-indigo-600">
                      {formatNumber(avgBasket)} FCFA
                    </span>
                  </div>
                  <p className="text-xs text-gray-500">
                    Calculé sur {formatNumber(nonCancelledOrders)} commandes non annulées
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-sm font-medium text-gray-700">Taux de livraison</span>
                    <span className="text-sm font-bold text-green-600">{deliveryRate}%</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="h-2 rounded-full bg-green-500"
                      style={{ width: `${Math.min(deliveryRate, 100)}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-sm font-medium text-gray-700">Taux d'annulation</span>
                    <span className="text-sm font-bold text-red-600">{cancellationRate}%</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="h-2 rounded-full bg-red-500"
                      style={{ width: `${Math.min(cancellationRate, 100)}%` }}
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-gray-100 grid grid-cols-2 gap-3 text-sm">
                  <div className="bg-yellow-50 rounded-lg p-3">
                    <p className="text-xs text-yellow-700">En attente</p>
                    <p className="text-lg font-bold text-yellow-900">
                      {formatNumber(totals?.pendingOrders || 0)}
                    </p>
                  </div>
                  <div className="bg-blue-50 rounded-lg p-3">
                    <p className="text-xs text-blue-700">Confirmées / Prépa</p>
                    <p className="text-lg font-bold text-blue-900">
                      {formatNumber((totals?.confirmedOrders || 0) + (totals?.processingOrders || 0))}
                    </p>
                  </div>
                  <div className="bg-purple-50 rounded-lg p-3">
                    <p className="text-xs text-purple-700">Expédiées</p>
                    <p className="text-lg font-bold text-purple-900">
                      {formatNumber(totals?.shippedOrders || 0)}
                    </p>
                  </div>
                  <div className="bg-green-50 rounded-lg p-3">
                    <p className="text-xs text-green-700">Livrées</p>
                    <p className="text-lg font-bold text-green-900">
                      {formatNumber(totals?.deliveredOrders || 0)}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Top Shops & Top Products */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
              <div className="p-5 border-b border-gray-100">
                <h2 className="text-lg font-bold text-gray-900">Top Boutiques</h2>
              </div>
              {topShops.length === 0 ? (
                <div className="p-6 text-center text-sm text-gray-400">
                  Aucune vente boutique sur cette période.
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {topShops.map((shop, index) => (
                    <div key={shop.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-7 h-7 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold flex items-center justify-center flex-shrink-0">
                          {index + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="font-medium text-gray-900 truncate">{shop.name}</p>
                          <p className="text-xs text-gray-500">
                            {formatNumber(shop.orders)} commande{shop.orders > 1 ? 's' : ''}
                          </p>
                        </div>
                      </div>
                      <span className="font-semibold text-gray-900 whitespace-nowrap">
                        {formatNumber(shop.revenue)} FCFA
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
              <div className="p-5 border-b border-gray-100">
                <h2 className="text-lg font-bold text-gray-900">Top Produits</h2>
              </div>
              {topProducts.length === 0 ? (
                <div className="p-6 text-center text-sm text-gray-400">
                  Aucun produit vendu sur cette période.
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {topProducts.map((product, index) => (
                    <div key={product.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-7 h-7 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold flex items-center justify-center flex-shrink-0">
                          {index + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="font-medium text-gray-900 truncate">{product.name}</p>
                          <p className="text-xs text-gray-500">
                            {formatNumber(product.quantitySold)} vendu{product.quantitySold > 1 ? 's' : ''}
                          </p>
                        </div>
                      </div>
                      <span className="font-semibold text-gray-900 whitespace-nowrap">
                        {formatNumber(product.revenue)} FCFA
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Recent Orders */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="p-5 border-b border-gray-100">
              <h2 className="text-lg font-bold text-gray-900">Commandes récentes</h2>
            </div>
            {recentOrders.length === 0 ? (
              <div className="p-6 text-center text-sm text-gray-400">
                Aucune commande récente sur cette période.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-gray-50 text-gray-600 text-xs uppercase">
                    <tr>
                      <th className="px-5 py-3">Commande</th>
                      <th className="px-5 py-3">Client</th>
                      <th className="px-5 py-3">Montant</th>
                      <th className="px-5 py-3">Statut</th>
                      <th className="px-5 py-3">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {recentOrders.map((order) => {
                      const statusMeta = ORDER_STATUS_LABELS[order.status] || {
                        label: order.status,
                        badgeClass: 'bg-gray-100 text-gray-700',
                      }
                      return (
                        <tr key={order.id} className="hover:bg-gray-50">
                          <td className="px-5 py-3 font-medium text-gray-900">
                            {order.order_number || `#${order.id}`}
                          </td>
                          <td className="px-5 py-3 text-gray-700">
                            {order.customer_name || 'Client'}
                          </td>
                          <td className="px-5 py-3 font-semibold text-gray-900">
                            {formatNumber(Number(order.total_amount) || 0)} FCFA
                          </td>
                          <td className="px-5 py-3">
                            <span
                              className={`px-2.5 py-1 rounded-full text-xs font-medium ${statusMeta.badgeClass}`}
                            >
                              {statusMeta.label}
                            </span>
                          </td>
                          <td className="px-5 py-3 text-gray-500">
                            {order.created_at
                              ? new Date(order.created_at).toLocaleDateString('fr-FR')
                              : '—'}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ))}
    </div>
  )
}

export default SuperAdminAnalyticsPage
