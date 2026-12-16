import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, test, vi } from 'vitest'
import Dashboard from '../src/pages/dashboard/admin/SuperAdminDashboardPage'
import { useAuthStore } from '../src/stores/authStore'
import { analyticsService, PostHogAdminReport } from '../src/lib/api/analyticsService'
import { apiClient } from '../src/lib/api/apiClient'

const refreshStats = vi.hoisted(() => vi.fn(async () => {}))
vi.mock('../src/hooks/useDashboardCache', () => ({
  useDashboardCache: () => ({
    data: { stats: { totalRevenue: 163000, totalUsers: 1139, totalOrders: 363, totalShops: 41, totalProducts: 8786, pendingOrders: 15, activeVendors: 1 }, recentOrders: [] },
    loading: false, isDataStale: false, refreshStats,
  }),
}))
const report: PostHogAdminReport = {
  configured: true, period: 'week', rangeDays: 7,
  kpis: { uniqueVisitors: 123, pageViews: 200, productViews: 67, addToCart: 20, checkoutStarted: 10, orders: 90, whatsappOrders: 2, searches: 9 },
  funnel: [{ step: 'Visiteurs', count: 123, rate: 100 }, { step: 'Commandes / WhatsApp', count: 6, rate: 4.9 }],
  topProducts: [{ productId: '42', name: 'Produit PostHog', views: 67, uniqueViewers: 40 }],
  topSearches: [{ query: 'recherche PostHog', count: 9 }],
}
function login(role: 'admin' | 'super_admin', permissions: string[] = [], id = 'user-1') {
  useAuthStore.setState({ role, user: { id, first_name: 'Salika', permissions } as any, isAuthenticated: true })
}
function show() { return render(<MemoryRouter><Dashboard /></MemoryRouter>) }
beforeEach(() => {
  login('super_admin')
  refreshStats.mockClear()
  vi.spyOn(analyticsService, 'getPostHogReport').mockResolvedValue(report)
  vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { kpis: { unique_visitors: 0, product_views: 0, conversion_rate: '0.00' } } })
})
test('le tableau principal lit PostHog, affiche ses classements et conserve les chiffres métier', async () => {
  show()
  expect(await screen.findByText('Produit PostHog')).toBeTruthy()
  expect(screen.getByText('123')).toBeTruthy()
  expect(screen.getByText('4,9%')).toBeTruthy()
  expect(screen.getByText('recherche PostHog', { exact: false })).toBeTruthy()
  expect(screen.getByText('8786 produits')).toBeTruthy()
  expect(analyticsService.getPostHogReport).toHaveBeenCalledWith('week', false)
  expect(apiClient.get).not.toHaveBeenCalled()
})
test('un admin sans droit ne voit ni cartes ni classements et ne fait aucun appel', async () => {
  login('admin')
  show()
  await act(async () => {})
  expect(screen.queryByText('Visiteurs Uniques')).toBeNull()
  expect(screen.queryByText('Top Produits Vus')).toBeNull()
  expect(screen.queryByText('Top Recherches')).toBeNull()
  expect(analyticsService.getPostHogReport).not.toHaveBeenCalled()
  expect(apiClient.get).not.toHaveBeenCalled()
  expect(screen.getByText('8786 produits')).toBeTruthy()
})
test('un admin autorisé voit les données', async () => {
  login('admin', ['analytics_posthog_view'])
  show()
  expect(await screen.findByText('Produit PostHog')).toBeTruthy()
})
test.each(['configuration', 'réseau'])('une indisponibilité %s affiche un message, jamais des faux zéros', async reason => {
  if (reason === 'configuration') vi.mocked(analyticsService.getPostHogReport).mockResolvedValue({ configured: false, period: 'week', rangeDays: 7 })
  else vi.mocked(analyticsService.getPostHogReport).mockRejectedValue(new Error('Service indisponible'))
  show()
  expect(await screen.findByText(/Données indisponibles/)).toBeTruthy()
  expect(screen.queryByText('0.00')).toBeNull()
  expect(screen.queryByText('0%')).toBeNull()
  expect(screen.queryByText('Aucune recherche sur cette période.')).toBeNull()
  expect(screen.getByText('8786 produits')).toBeTruthy()
})
test('les vrais zéros restent affichés quand PostHog répond sans activité', async () => {
  vi.mocked(analyticsService.getPostHogReport).mockResolvedValue({ ...report, kpis: { ...report.kpis!, uniqueVisitors: 0, productViews: 0 }, funnel: [], topProducts: [], topSearches: [] })
  show()
  expect(await screen.findByText('Aucun produit consulté sur cette période.')).toBeTruthy()
  expect(screen.getAllByText('0')).toHaveLength(2)
  expect(screen.getByText('—')).toBeTruthy()
  expect(screen.queryByText(/Données indisponibles/)).toBeNull()
})
test('Actualiser demande un rapport neuf et recharge les chiffres métier', async () => {
  show()
  await screen.findByText('Produit PostHog')
  fireEvent.click(screen.getByRole('button', { name: 'Actualiser' }))
  await waitFor(() => expect(analyticsService.getPostHogReport).toHaveBeenLastCalledWith('week', true))
  expect(refreshStats).toHaveBeenCalledTimes(1)
})
test('une révocation masque les données et ignore une réponse encore en cours', async () => {
  let resolve!: (value: PostHogAdminReport) => void
  vi.mocked(analyticsService.getPostHogReport).mockReturnValue(new Promise(r => { resolve = r }))
  show()
  await act(async () => { login('admin') })
  await act(async () => { resolve(report) })
  expect(screen.queryByText('Produit PostHog')).toBeNull()
  expect(screen.queryByText('Visiteurs Uniques')).toBeNull()
})
test('un échec après actualisation retire les anciens chiffres', async () => {
  show()
  await screen.findByText('Produit PostHog')
  vi.mocked(analyticsService.getPostHogReport).mockRejectedValue(new Error('Service indisponible'))
  fireEvent.click(screen.getByRole('button', { name: 'Actualiser' }))
  await screen.findByText(/Données indisponibles/)
  expect(screen.queryByText('Produit PostHog')).toBeNull()
  expect(screen.queryByText('123')).toBeNull()
})
