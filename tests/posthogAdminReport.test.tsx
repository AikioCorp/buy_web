import { beforeEach, expect, test, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import SuperAdminAnalyticsPage from '../src/pages/dashboard/admin/SuperAdminAnalyticsPage'
import { useAuthStore } from '../src/stores/authStore'
import { analyticsService, PostHogAdminReport } from '../src/lib/api/analyticsService'

const report: PostHogAdminReport = {
  configured: true, period: 'month', rangeDays: 30,
  kpis: { uniqueVisitors: 100, pageViews: 200, productViews: 60, addToCart: 20, checkoutStarted: 10, orders: 5, whatsappOrders: 2, searches: 9 },
  funnel: [{ step: 'Visiteurs', count: 100, rate: 100 }],
  daily: [{ date: '2026-12-16', visitors: 100, pageViews: 200, productViews: 60 }],
  topProducts: [{ productId: '42', name: 'Produit démo', views: 60, uniqueViewers: 40 }],
  topSearches: [{ query: 'chaussures', count: 9 }],
}
function login(role: 'admin' | 'super_admin', permissions: string[] = []) {
  useAuthStore.setState({ role, user: { id: 'admin', permissions } as any, isAuthenticated: true })
}
beforeEach(() => {
  login('admin', ['analytics_view'])
  vi.spyOn(analyticsService, 'getAdminSummary').mockResolvedValue({ period: 'month', totals: {}, growth: {}, series: [], topShops: [], topProducts: [], recentOrders: [] } as any)
  vi.spyOn(analyticsService, 'getPostHogReport').mockResolvedValue(report)
})
test('un admin sans permission ne voit aucun rapport et ne demande aucune donnée PostHog', async () => {
  render(<SuperAdminAnalyticsPage />)
  await waitFor(() => expect(analyticsService.getAdminSummary).toHaveBeenCalled())
  expect(screen.queryByRole('region', { name: 'Rapports PostHog' })).toBeNull()
  expect(analyticsService.getPostHogReport).not.toHaveBeenCalled()
})
test.each(['admin', 'super_admin'] as const)('%s autorisé voit les indicateurs et les classements', async role => {
  login(role, role === 'admin' ? ['analytics_posthog_view'] : [])
  render(<SuperAdminAnalyticsPage />)
  expect(await screen.findByText('Produit démo')).toBeTruthy()
  expect(screen.getByText('chaussures')).toBeTruthy()
  expect(screen.getByText('Visiteurs uniques')).toBeTruthy()
  expect(screen.getByText('Évolution quotidienne')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Semaine' }))
  await waitFor(() => expect(analyticsService.getPostHogReport).toHaveBeenLastCalledWith('week', false))
  await screen.findByText('Produit démo')
  fireEvent.click(screen.getByRole('button', { name: 'Actualiser les rapports' }))
  await waitFor(() => expect(analyticsService.getPostHogReport).toHaveBeenLastCalledWith('week', true))
})
test('configuration manquante affichée sans erreur', async () => {
  login('super_admin')
  vi.mocked(analyticsService.getPostHogReport).mockResolvedValue({ configured: false, period: 'month', rangeDays: 30 })
  render(<SuperAdminAnalyticsPage />)
  expect(await screen.findByText(/Rapports à configurer/)).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})
test('révocation masque immédiatement le bloc et les données', async () => {
  login('admin', ['analytics_posthog_view'])
  const { rerender } = render(<SuperAdminAnalyticsPage />)
  await screen.findByText('Produit démo')
  login('admin')
  rerender(<SuperAdminAnalyticsPage />)
  expect(screen.queryByText('Produit démo')).toBeNull()
})
test('un admin PostHog-only ne charge aucune donnée business', async () => {
  login('admin', ['analytics_posthog_view'])
  render(<SuperAdminAnalyticsPage />)
  expect(await screen.findByText('Produit démo')).toBeTruthy()
  expect(analyticsService.getAdminSummary).not.toHaveBeenCalled()
  expect(screen.queryByRole('button', { name: 'Actualiser' })).toBeNull()
})
test('échec PostHog conserve les statistiques habituelles et permet de réessayer', async () => {
  login('super_admin')
  vi.mocked(analyticsService.getPostHogReport).mockRejectedValue(new Error('Accès PostHog refusé'))
  render(<SuperAdminAnalyticsPage />)
  expect(await screen.findByRole('alert')).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Analytiques' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Actualiser les rapports' })).toBeTruthy()
})
