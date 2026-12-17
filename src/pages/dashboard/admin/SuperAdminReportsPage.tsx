import { usePermissions } from '../../../hooks/usePermissions'
import { useState, useEffect, useCallback } from 'react'
import {
  FileText,
  Download,
  Calendar,
  TrendingUp,
  TrendingDown,
  DollarSign,
  ShoppingCart,
  Users,
  Store,
  Filter,
  RefreshCw,
  Loader2,
  Package,
  Mail,
  AlertCircle,
} from 'lucide-react'
import {
  analyticsService,
  AdminAnalyticsSummary,
  AnalyticsPeriod,
} from '../../../lib/api/analyticsService'
import { useToast } from '../../../components/Toast'
import { buildUtf8BomCsv } from '../../../utils/csvExport'

const PERIOD_LABELS: Record<AnalyticsPeriod, string> = {
  week: 'Cette semaine',
  month: 'Ce mois',
  year: 'Cette année',
}

const STATUS_LABELS: Record<string, string> = {
  pending: 'En attente',
  confirmed: 'Confirmée',
  processing: 'En préparation',
  shipped: 'Expédiée',
  delivered: 'Livrée',
  cancelled: 'Annulée',
}

export const buildAnalyticsReportCsv = (summary: AdminAnalyticsSummary): string => {
  const rows: unknown[][] = []
  const addRow = (cells: unknown[] = []) => {
    rows.push(cells)
  }

  addRow(['Rapport Buy More', PERIOD_LABELS[summary.period] || summary.period])
  addRow(['Généré le', new Date().toLocaleString('fr-FR')])
  addRow([])

  // Section 1: KPIs
  addRow(['RESUME KPI'])
  addRow(['Indicateur', 'Valeur', 'Evolution (%)'])
  addRow(['Revenus totaux (FCFA)', summary.totals.totalRevenue, summary.growth.revenueChange ?? ''])
  addRow(['Commandes', summary.totals.totalOrders, summary.growth.ordersChange ?? ''])
  addRow(['Utilisateurs', summary.totals.totalUsers, summary.growth.usersChange ?? ''])
  addRow(['Boutiques', summary.totals.totalShops, summary.growth.shopsChange ?? ''])
  addRow(['Produits', summary.totals.totalProducts, summary.growth.productsChange ?? ''])
  addRow(['Abonnés Newsletter', summary.totals.newsletterSubscribers, ''])
  addRow([])

  // Section 2: Order statuses
  addRow(['REPARTITION DES STATUTS DE COMMANDES'])
  addRow(['Statut', 'Nombre'])
  addRow(['En attente', summary.totals.pendingOrders])
  addRow(['Confirmées', summary.totals.confirmedOrders])
  addRow(['En préparation', summary.totals.processingOrders])
  addRow(['Expédiées', summary.totals.shippedOrders])
  addRow(['Livrées', summary.totals.deliveredOrders])
  addRow(['Annulées', summary.totals.cancelledOrders])
  addRow([])

  // Section 3: Time series
  addRow(['SERIE TEMPORELLE'])
  addRow(['Période', 'Revenus (FCFA)', 'Commandes', 'Utilisateurs'])
  summary.series.forEach((point) => {
    addRow([point.label, point.revenue, point.orders, point.users])
  })
  addRow([])

  // Section 4: Top shops
  addRow(['TOP BOUTIQUES'])
  addRow(['Boutique', 'Commandes', 'Revenus (FCFA)'])
  summary.topShops.forEach((shop) => {
    addRow([shop.name, shop.orders, shop.revenue])
  })
  addRow([])

  // Section 5: Top products
  addRow(['TOP PRODUITS'])
  addRow(['Produit', 'Quantité vendue', 'Revenus (FCFA)'])
  summary.topProducts.forEach((product) => {
    addRow([product.name, product.quantitySold, product.revenue])
  })

  return buildUtf8BomCsv(rows)
}

export default function SuperAdminReportsPage() {
  const { hasPermission } = usePermissions()
  const canExport = hasPermission('reports_export')
  const { showToast } = useToast()
  const [dateRange, setDateRange] = useState<AnalyticsPeriod>('month')
  const [reportType, setReportType] = useState<'all' | 'sales' | 'shops' | 'products' | 'orders'>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [summary, setSummary] = useState<AdminAnalyticsSummary | null>(null)

  const loadStats = useCallback(
    async (period: AnalyticsPeriod) => {
      try {
        setLoading(true)
        setError(null)
        const data = await analyticsService.getAdminSummary(period)
        setSummary(data)
      } catch (err: any) {
        const message = err?.message || 'Erreur lors du chargement des rapports'
        setError(message)
        showToast(message, 'error')
      } finally {
        setLoading(false)
      }
    },
    [showToast]
  )

  useEffect(() => {
    loadStats(dateRange)
  }, [dateRange, loadStats])

  const formatNumber = (num: number) => new Intl.NumberFormat('fr-FR').format(Math.round(num || 0))
  const formatCurrency = (num: number) => `${formatNumber(num)} FCFA`

  const handleExportCsv = () => {
    if (!canExport) return
    if (!summary) {
      showToast('Aucune donnée à exporter', 'error')
      return
    }
    const csvContent = buildAnalyticsReportCsv(summary)
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    const dateStamp = new Date().toISOString().slice(0, 10)
    link.href = url
    link.setAttribute('download', `rapport-buymore-${dateRange}-${dateStamp}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    showToast('Rapport CSV exporté avec succès', 'success')
  }

  if (loading && !summary) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <Loader2 className="w-12 h-12 text-blue-600 animate-spin mx-auto mb-4" />
          <p className="text-gray-500">Chargement des rapports...</p>
        </div>
      </div>
    )
  }

  const totals = summary?.totals
  const growth = summary?.growth
  const series = summary?.series || []
  const topShops = summary?.topShops || []
  const topProducts = summary?.topProducts || []
  const recentOrders = summary?.recentOrders || []
  const maxSeriesRevenue = Math.max(...series.map((s) => Number(s.revenue) || 0), 1)

  const reportSummaries = [
    {
      title: 'Revenus totaux',
      value: formatCurrency(totals?.totalRevenue || 0),
      change: growth?.revenueChange ?? null,
      icon: DollarSign,
      iconBg: 'bg-green-100',
      iconColor: 'text-green-600',
    },
    {
      title: 'Commandes',
      value: formatNumber(totals?.totalOrders || 0),
      change: growth?.ordersChange ?? null,
      icon: ShoppingCart,
      iconBg: 'bg-blue-100',
      iconColor: 'text-blue-600',
    },
    {
      title: 'Utilisateurs',
      value: formatNumber(totals?.totalUsers || 0),
      change: growth?.usersChange ?? null,
      icon: Users,
      iconBg: 'bg-purple-100',
      iconColor: 'text-purple-600',
    },
    {
      title: 'Boutiques',
      value: formatNumber(totals?.totalShops || 0),
      change: growth?.shopsChange ?? null,
      icon: Store,
      iconBg: 'bg-orange-100',
      iconColor: 'text-orange-600',
    },
    {
      title: 'Produits',
      value: formatNumber(totals?.totalProducts || 0),
      change: growth?.productsChange ?? null,
      icon: Package,
      iconBg: 'bg-indigo-100',
      iconColor: 'text-indigo-600',
    },
    {
      title: 'Newsletter',
      value: formatNumber(totals?.newsletterSubscribers || 0),
      change: null,
      icon: Mail,
      iconBg: 'bg-rose-100',
      iconColor: 'text-rose-600',
    },
  ]

  const orderStats = [
    { label: 'En attente', value: totals?.pendingOrders || 0, color: 'bg-yellow-500', text: 'text-yellow-700' },
    { label: 'Confirmées', value: totals?.confirmedOrders || 0, color: 'bg-blue-500', text: 'text-blue-700' },
    { label: 'En préparation', value: totals?.processingOrders || 0, color: 'bg-indigo-500', text: 'text-indigo-700' },
    { label: 'Expédiées', value: totals?.shippedOrders || 0, color: 'bg-purple-500', text: 'text-purple-700' },
    { label: 'Livrées', value: totals?.deliveredOrders || 0, color: 'bg-green-500', text: 'text-green-700' },
    { label: 'Annulées', value: totals?.cancelledOrders || 0, color: 'bg-red-500', text: 'text-red-700' },
  ]

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center">
              <FileText className="w-5 h-5 text-white" />
            </div>
            Rapports et Analyses
          </h1>
          <p className="text-gray-500 mt-1">
            Données réelles exportables en CSV pour Excel ({PERIOD_LABELS[dateRange]})
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => loadStats(dateRange)}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2.5 bg-gray-100 text-gray-700 rounded-xl hover:bg-gray-200 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Actualiser
          </button>
          <button
            onClick={handleExportCsv}
              disabled={!canExport || loading || !summary}
            className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-xl hover:from-blue-700 hover:to-indigo-700 transition-colors shadow-lg shadow-blue-500/25 disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            Exporter CSV
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-red-700">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <span className="text-sm font-medium">{error}</span>
          </div>
          <button
            onClick={() => loadStats(dateRange)}
            className="px-3 py-1.5 text-sm font-medium bg-red-600 text-white rounded-lg hover:bg-red-700"
          >
            Réessayer
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
        <div className="flex flex-col md:flex-row gap-4">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-gray-400" />
            <select
              aria-label="Période du rapport"
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as AnalyticsPeriod)}
              className="px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-100 focus:border-blue-400 bg-gray-50"
            >
              <option value="week">Cette semaine</option>
              <option value="month">Ce mois</option>
              <option value="year">Cette année</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <Filter className="w-5 h-5 text-gray-400" />
            <select
              aria-label="Section du rapport"
              value={reportType}
              onChange={(e) => setReportType(e.target.value as any)}
              className="px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-100 focus:border-blue-400 bg-gray-50"
            >
              <option value="all">Toutes les sections</option>
              <option value="sales">Ventes & revenus</option>
              <option value="shops">Top boutiques</option>
              <option value="products">Top produits</option>
              <option value="orders">Commandes récentes</option>
            </select>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {reportSummaries.map((item, index) => (
          <div
            key={index}
            className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm hover:shadow-md transition-shadow"
          >
            <div className="flex items-center justify-between mb-3">
              <div className={`w-11 h-11 rounded-xl ${item.iconBg} flex items-center justify-center`}>
                <item.icon className={`w-5 h-5 ${item.iconColor}`} />
              </div>
              {item.change !== null ? (
                <div
                  className={`flex items-center gap-1 text-xs font-medium ${
                    item.change >= 0 ? 'text-green-600' : 'text-red-600'
                  }`}
                >
                  {item.change >= 0 ? (
                    <TrendingUp className="w-3.5 h-3.5" />
                  ) : (
                    <TrendingDown className="w-3.5 h-3.5" />
                  )}
                  {Math.abs(Math.round(item.change * 10) / 10)}%
                </div>
              ) : (
                <span className="text-xs text-gray-400">—</span>
              )}
            </div>
            <p className="text-xl font-bold text-gray-900 break-words">{item.value}</p>
            <p className="text-xs text-gray-500 mt-1">{item.title}</p>
          </div>
        ))}
      </div>

      {/* Order Status Breakdown */}
      {(reportType === 'all' || reportType === 'orders' || reportType === 'sales') && (
        <div className="bg-white rounded-2xl border border-gray-100 p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Répartition des statuts de commandes</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {orderStats.map((stat) => (
              <div key={stat.label} className="text-center p-3 rounded-xl bg-gray-50">
                <div
                  className={`w-12 h-12 mx-auto rounded-full ${stat.color} bg-opacity-15 flex items-center justify-center mb-2`}
                >
                  <span className={`text-lg font-bold ${stat.text}`}>{formatNumber(stat.value)}</span>
                </div>
                <p className="text-xs font-medium text-gray-600">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Time Series Table & Chart */}
      {(reportType === 'all' || reportType === 'sales') && (
        <div className="bg-white rounded-2xl border border-gray-100 p-6 shadow-sm">
          <div className="flex items-center justify-between mb-5">
            <h3 className="text-lg font-semibold text-gray-900">
              Série temporelle ({PERIOD_LABELS[dateRange]})
            </h3>
            <span className="text-sm font-semibold text-blue-600">
              Total : {formatCurrency(totals?.totalRevenue || 0)}
            </span>
          </div>

          {series.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-8">
              Aucune donnée temporelle disponible pour cette période.
            </p>
          ) : (
            <div className="space-y-3">
              {series.map((point, idx) => {
                const widthPct = Math.round(((Number(point.revenue) || 0) / maxSeriesRevenue) * 100)
                return (
                  <div key={`${point.label}-${idx}`} className="grid grid-cols-12 items-center gap-3 text-sm">
                    <span className="col-span-3 sm:col-span-2 font-medium text-gray-700 truncate">
                      {point.label}
                    </span>
                    <div className="col-span-5 sm:col-span-6 bg-gray-100 rounded-full h-3 overflow-hidden">
                      <div
                        className="h-3 rounded-full bg-gradient-to-r from-blue-500 to-indigo-600"
                        style={{ width: `${Math.max(widthPct, point.revenue > 0 ? 4 : 0)}%` }}
                      />
                    </div>
                    <div className="col-span-4 text-right">
                      <span className="font-semibold text-gray-900">
                        {formatCurrency(point.revenue)}
                      </span>
                      <span className="text-xs text-gray-500 ml-2 hidden sm:inline">
                        ({point.orders} cmd)
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Top Shops & Top Products */}
      {(reportType === 'all' || reportType === 'shops' || reportType === 'products') && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {(reportType === 'all' || reportType === 'shops') && (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="p-5 border-b border-gray-100">
                <h3 className="text-lg font-semibold text-gray-900">Top Boutiques</h3>
              </div>
              {topShops.length === 0 ? (
                <p className="p-6 text-sm text-gray-400 text-center">Aucune donnée boutique.</p>
              ) : (
                <div className="divide-y divide-gray-100">
                  {topShops.map((shop) => (
                    <div key={shop.id} className="px-5 py-3.5 flex items-center justify-between">
                      <div>
                        <p className="font-medium text-gray-900">{shop.name}</p>
                        <p className="text-xs text-gray-500">{formatNumber(shop.orders)} commandes</p>
                      </div>
                      <span className="font-semibold text-gray-900">{formatCurrency(shop.revenue)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {(reportType === 'all' || reportType === 'products') && (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="p-5 border-b border-gray-100">
                <h3 className="text-lg font-semibold text-gray-900">Top Produits</h3>
              </div>
              {topProducts.length === 0 ? (
                <p className="p-6 text-sm text-gray-400 text-center">Aucune donnée produit.</p>
              ) : (
                <div className="divide-y divide-gray-100">
                  {topProducts.map((product) => (
                    <div key={product.id} className="px-5 py-3.5 flex items-center justify-between">
                      <div>
                        <p className="font-medium text-gray-900">{product.name}</p>
                        <p className="text-xs text-gray-500">
                          {formatNumber(product.quantitySold)} vendu{product.quantitySold > 1 ? 's' : ''}
                        </p>
                      </div>
                      <span className="font-semibold text-gray-900">
                        {formatCurrency(product.revenue)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Recent Orders */}
      {(reportType === 'all' || reportType === 'orders') && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-gray-100">
            <h3 className="text-lg font-semibold text-gray-900">Commandes récentes</h3>
          </div>
          {recentOrders.length === 0 ? (
            <p className="p-6 text-sm text-gray-400 text-center">Aucune commande récente.</p>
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
                  {recentOrders.map((order) => (
                    <tr key={order.id} className="hover:bg-gray-50">
                      <td className="px-5 py-3 font-medium text-gray-900">
                        {order.order_number || `#${order.id}`}
                      </td>
                      <td className="px-5 py-3 text-gray-700">{order.customer_name || 'Client'}</td>
                      <td className="px-5 py-3 font-semibold text-gray-900">
                        {formatCurrency(Number(order.total_amount) || 0)}
                      </td>
                      <td className="px-5 py-3 text-gray-700">
                        {STATUS_LABELS[order.status] || order.status}
                      </td>
                      <td className="px-5 py-3 text-gray-500">
                        {order.created_at
                          ? new Date(order.created_at).toLocaleDateString('fr-FR')
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
