import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { analyticsService, AnalyticsPeriod, PostHogAdminReport } from '../../lib/api/analyticsService'
import { useAuthStore } from '../../stores/authStore'

const format = (n: number) => new Intl.NumberFormat('fr-FR').format(n)

export default function PostHogReport({ period }: { period: AnalyticsPeriod }) {
  const { user } = useAuthStore()
  const accountId = user?.id == null ? null : String(user.id)
  const [report, setReport] = useState<PostHogAdminReport | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    setLoading(true)
    setReport(null)
    setError('')
    analyticsService.getPostHogReport(period, revision > 0).then(data => {
      if (active) setReport(data)
    }).catch(err => {
      if (active) setError(err.message || 'Impossible de charger les rapports PostHog')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [period, revision, accountId])

  const k = report?.kpis
  const max = Math.max(1, ...(report?.daily || []).flatMap(d => [d.visitors, d.pageViews]))
  // Only allow links to the two PostHog Cloud dashboards.
  const dashboard = report?.dashboardUrl && /^https:\/\/(us|eu)\.posthog\.com\/project\/\d+$/.test(report.dashboardUrl) ? report.dashboardUrl : null
  return <section aria-label="Rapports PostHog" className="space-y-4 rounded-xl border border-gray-200 bg-white p-4 md:p-6">
    <div className="flex flex-wrap justify-between items-center gap-3">
      <div><h2 className="text-xl font-bold text-gray-900">Trafic & Parcours d’achat (PostHog)</h2>
        <p className="text-sm text-gray-500">{report?.rangeDays || (period === 'week' ? 7 : period === 'month' ? 30 : 365)} derniers jours, aujourd’hui inclus · heures UTC</p></div>
      <div className="flex items-center gap-3">
        {dashboard && <a href={dashboard} target="_blank" rel="noopener noreferrer" className="text-sm text-indigo-600 hover:underline">Ouvrir PostHog ↗</a>}
        <button type="button" disabled={loading} onClick={() => setRevision(r => r + 1)} className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm disabled:opacity-50"><RefreshCw size={16} className={loading ? 'animate-spin' : ''} />Actualiser les rapports</button>
      </div>
    </div>
    {loading && <p role="status" className="text-sm text-gray-500">Chargement des rapports…</p>}
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {report && !report.configured && <p className="rounded-lg bg-indigo-50 p-4 text-sm text-indigo-800">Rapports à configurer : ajoutez POSTHOG_PERSONAL_API_KEY et POSTHOG_PROJECT_ID=819763 dans les variables de l’API sur Coolify, puis redéployez l’API.</p>}
    {report?.configured && k && <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {([
          ['Visiteurs uniques', k.uniqueVisitors], ['Pages vues', k.pageViews], ['Produits vus', k.productViews], ['Ajouts panier', k.addToCart],
          ['Passages en caisse', k.checkoutStarted], ['Commandes', k.orders], ['Demandes WhatsApp', k.whatsappOrders], ['Recherches', k.searches],
        ] as const).map(([label, value]) => <div key={label} className="rounded-lg bg-gray-50 p-4"><p className="text-sm text-gray-500">{label}</p><p className="mt-1 text-2xl font-bold text-gray-900">{format(value)}</p></div>)}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div><h3 className="mb-2 font-semibold text-gray-900">Parcours d’achat</h3>
          <p className="mb-3 text-xs text-gray-500">Visiteurs distincts par action, en % des visiteurs. Ces étapes ne représentent pas un parcours suivi dans l’ordre.</p>
          <div className="space-y-3">{report.funnel?.map(item => <div key={item.step}>
            <div className="mb-1 flex justify-between gap-2 text-sm"><span>{item.step}</span><span>{format(item.count)} · {item.rate}%</span></div>
            <div className="h-2 overflow-hidden rounded-full bg-gray-100"><div className="h-full rounded-full bg-indigo-500" style={{ width: `${Math.min(100, Math.max(0, item.rate))}%` }} /></div>
          </div>)}</div>
        </div>
        <div><h3 className="font-semibold text-gray-900">Évolution quotidienne</h3><p className="mb-3 text-xs text-gray-500">Visiteurs (indigo) · Pages vues (gris)</p>
          <div className="max-h-72 space-y-2 overflow-y-auto pr-2">{report.daily?.map(day => <div key={day.date} className="flex items-center gap-2 text-xs">
            <span className="w-20 shrink-0">{day.date}</span><div className="flex-1 space-y-1" aria-label={`${day.date} : ${day.visitors} visiteurs, ${day.pageViews} pages vues`}>
              <div className="h-2 rounded bg-indigo-500" style={{ width: `${day.visitors / max * 100}%` }} />
              <div className="h-2 rounded bg-gray-300" style={{ width: `${day.pageViews / max * 100}%` }} />
            </div><span className="w-20 text-right">{format(day.visitors)} / {format(day.pageViews)}</span>
          </div>)}</div>
        </div>
        <div><h3 className="mb-3 font-semibold text-gray-900">Produits les plus consultés</h3>
          {!report.topProducts?.length && <p className="text-sm text-gray-500">Aucun produit consulté sur cette période.</p>}
          <ol className="space-y-2">{report.topProducts?.map(product => <li key={product.productId} className="flex flex-col justify-between gap-1 border-b border-gray-100 py-2 text-sm sm:flex-row sm:gap-3"><span className="min-w-0 break-words">{product.name}</span><span className="shrink-0 text-gray-500">{format(product.views)} vues · {format(product.uniqueViewers)} visiteurs</span></li>)}</ol>
        </div>
        <div><h3 className="mb-3 font-semibold text-gray-900">Recherches des clients</h3>
          {!report.topSearches?.length && <p className="text-sm text-gray-500">Aucune recherche sur cette période.</p>}
          <ol className="space-y-2">{report.topSearches?.map(search => <li key={search.query} className="flex justify-between gap-3 border-b border-gray-100 py-2 text-sm"><span className="break-words">{search.query}</span><span className="text-gray-500">{format(search.count)}</span></li>)}</ol>
        </div>
      </div>
      {report.updatedAt && <p className="text-xs text-gray-400">Mis à jour le {new Date(report.updatedAt).toLocaleString('fr-FR', { timeZone: 'Africa/Bamako' })} (heure de Bamako)</p>}
    </>}
  </section>
}
