import { act, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { useAuthStore } from '../src/stores/authStore'
import { useDashboardStore } from '../src/stores/dashboardStore'
import { useAdminCacheStore } from '../src/stores/adminCacheStore'
import { authService } from '../src/lib/api'
import { apiClient } from '../src/lib/api/apiClient'
import { homepageService } from '../src/lib/api/homepageService'
import { flashSalesService } from '../src/lib/api/flashSalesService'
import { vendorService } from '../src/lib/api/vendorService'
import { moderationService } from '../src/lib/api/moderationService'
import { shopsService } from '../src/lib/api/shopsService'
import { productsService } from '../src/lib/api/productsService'
import { usersService } from '../src/lib/api/usersService'
import { ordersService } from '../src/lib/api/ordersService'
import HomepageManagementPage from '../src/pages/dashboard/admin/HomepageManagementPage'
import FlashSalesManagementPage from '../src/pages/dashboard/admin/FlashSalesManagementPage'
import SuperAdminCouponsPage from '../src/pages/dashboard/admin/SuperAdminCouponsPage'
import AdminRevenuePage from '../src/pages/dashboard/admin/AdminRevenuePage'
import AdminModerationPage from '../src/pages/dashboard/admin/AdminModerationPage'
import { useDashboardCache } from '../src/hooks/useDashboardCache'
import { useOrderNotificationAlert } from '../src/hooks/useOrderNotificationAlert'

vi.mock('../src/components/Toast', () => ({ useToast: () => ({ showToast: vi.fn() }) }))
vi.mock('../src/components/ConfirmModal', () => ({ useConfirm: () => ({ confirm: vi.fn(), alert: vi.fn() }) }))

function loginAdmin(permissions: string[], id = 'admin-1', role: 'admin' | 'super_admin' = 'admin') {
  useAuthStore.setState({
    role,
    isAuthenticated: true,
    isLoading: false,
    user: { id, is_staff: true, is_superuser: role === 'super_admin', permissions } as any,
  })
}

describe('Contrôles lecture seule des pages admin', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    useDashboardStore.getState().clearCache()
    useAdminCacheStore.getState().clearCache()
  })

  test('HomepageManagementPage en lecture seule masque toutes les écritures et ne charge pas 1000 produits', async () => {
    loginAdmin(['homepage_view'])
    vi.spyOn(homepageService, 'getSliders').mockResolvedValue({ data: [{ id: 1, title: 'Slider RO', subtitle: 'Sub', bg_color: '', image_url: '', cta_text: 'Go', cta_link: '/', position: 1, is_active: true }] as any })
    vi.spyOn(homepageService, 'getBanners').mockResolvedValue({ data: [] as any })
    vi.spyOn(homepageService, 'getFeaturedProducts').mockResolvedValue({ data: [] as any })
    vi.spyOn(homepageService, 'getSections').mockResolvedValue({ data: [] as any })
    const getProductsSpy = vi.spyOn(productsService, 'getProducts').mockResolvedValue({ data: { results: [] } } as any)

    render(<HomepageManagementPage />)
    await screen.findByText('Slider RO')
    expect(screen.queryByRole('button', { name: /Ajouter/i })).toBeNull()
    expect(getProductsSpy).not.toHaveBeenCalled()
  })

  test('FlashSalesManagementPage en lecture seule masque création, édition, suppression et ajout produits', async () => {
    loginAdmin(['flashsales_view'])
    vi.spyOn(flashSalesService, 'getFlashSales').mockResolvedValue({
      data: [{
        id: 1, title: 'Flash RO', description: 'Desc',
        start_date: '2026-12-01T00:00:00Z', end_date: '2026-12-31T00:00:00Z',
        is_active: true, product_source_type: 'manual',
      }] as any,
    })
    const getProductsSpy = vi.spyOn(productsService, 'getProducts').mockResolvedValue({ data: { results: [] } } as any)
    const getShopsSpy = vi.spyOn(shopsService, 'getAllShopsAdmin').mockResolvedValue({ data: { count: 0, next: null, previous: null, results: [] } })

    render(<FlashSalesManagementPage />)
    await screen.findByText('Flash RO')
    expect(screen.queryByRole('button', { name: /Nouvelle Flash Sale/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /Modifier/i })).toBeNull()
    expect(getProductsSpy).not.toHaveBeenCalled()
    expect(getShopsSpy).not.toHaveBeenCalled()
  })

  test('SuperAdminCouponsPage en lecture seule masque création, modification, suppression et toggle', async () => {
    loginAdmin(['coupons_view'])
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      status: 200,
      data: {
        count: 1,
        data: [{
          id: 1, code: 'PROMO10', description: 'Test', discount_type: 'percentage',
          discount_value: 10, coupon_scope: 'global', store_id: null, coupon_type: 'standard',
          max_uses: 100, max_uses_per_user: 1, current_uses: 2, usage_count: 2,
          min_order_amount: 0, max_discount_amount: null, start_date: '2026-12-01T00:00:00Z',
          end_date: null, is_active: true, is_stackable: false, first_order_only: false,
          applicable_to: 'all', applicable_ids: [], created_at: '2026-12-01T00:00:00Z',
        }],
      },
    })

    render(<SuperAdminCouponsPage />)
    await screen.findByText('PROMO10')
    expect(screen.queryByRole('button', { name: /Créer un coupon/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /Modifier/i })).toBeNull()
    expect(screen.queryByTitle('Désactiver')).toBeNull()
    expect(screen.getByRole('button', { name: /Suivi/i })).toBeTruthy()
  })

  test('AdminRevenuePage en lecture seule masque les actions approuver/rejeter les retraits', async () => {
    loginAdmin(['revenue_view'])
    vi.spyOn(vendorService, 'getAdminRevenueStats').mockResolvedValue({
      status: 200,
      data: { total_revenue: 50000, month_revenue: 10000, delivered_orders: 5, total_orders: 6, pending_withdrawals_amount: 10000, pending_withdrawals_count: 1, platform_balance: 40000, total_paid_out: 10000 } as any,
    })
    vi.spyOn(vendorService, 'getAllWithdrawals').mockResolvedValue({
      status: 200,
      data: {
        total: 1,
        withdrawals: [{ id: 7, shop_id: 2, amount: 10000, transfer_fee: 0, net_amount: 10000, method: 'orange_money', method_name: 'Orange Money', status: 'pending', created_at: '2026-12-16T10:00:00Z' }],
      } as any,
    })
    vi.spyOn(vendorService, 'getRevenueByShop').mockResolvedValue({ status: 200, data: { total: 0, shops: [] } as any })

    render(<AdminRevenuePage />)
    await screen.findByText(/Boutique #2/)
    expect(screen.queryByTitle('Approuver')).toBeNull()
    expect(screen.queryByTitle('Rejeter')).toBeNull()
  })

  test('AdminModerationPage en lecture seule masque Approuver/Rejeter et ne charge pas boutiques/produits sans droit', async () => {
    loginAdmin(['moderation_view'])
    vi.spyOn(moderationService, 'getReports').mockResolvedValue({
      status: 200,
      data: {
        results: [{ id: 1, type: 'product', target_name: 'Produit signalé', reason: 'Spam', status: 'pending', priority: 'high', created_at: '2026-12-16T10:00:00Z' }],
      } as any,
    })
    const shopsSpy = vi.spyOn(shopsService, 'getAllShopsAdmin')
    const productsSpy = vi.spyOn(productsService, 'getAllProductsAdmin')

    render(<AdminModerationPage />)
    await screen.findByText('Produit signalé')
    expect(screen.queryByRole('button', { name: /Approuver/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /Rejeter/i })).toBeNull()
    expect(shopsSpy).not.toHaveBeenCalled()
    expect(productsSpy).not.toHaveBeenCalled()
  })
})

describe('Révocation, isolation des comptes et optimisation dashboard mobile', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    useDashboardStore.getState().clearCache()
    useAdminCacheStore.getState().clearCache()
  })

  test('authStore.loadUser applique immédiatement une révocation serveur (permissions=[] et is_staff=false)', async () => {
    loginAdmin(['sms_view', 'sms_send'], 'admin-1', 'admin')
    vi.spyOn(authService, 'isAuthenticated').mockReturnValue(true)
    vi.spyOn(authService, 'getCurrentUser').mockResolvedValue({
      status: 200,
      data: { id: 'admin-1', is_staff: false, is_superuser: false, is_seller: false, permissions: [] } as any,
    })

    await useAuthStore.getState().loadUser()

    const state = useAuthStore.getState()
    expect(state.role).toBe('client')
    expect((state.user as any)?.permissions).toEqual([])
    expect(state.user?.is_staff).toBe(false)
  })

  test('authStore.logout purge les caches dashboard et admin', async () => {
    useDashboardStore.getState().setData({ stats: { totalUsers: 42, totalOrders: 10, totalShops: 3, totalProducts: 50, totalRevenue: 1000, pendingOrders: 1, activeVendors: 2 }, recentOrders: [] }, 'admin-1')
    useAdminCacheStore.getState().setCache('users', [{ id: '1' }], 1)
    vi.spyOn(authService, 'logout').mockResolvedValue(undefined as any)

    await useAuthStore.getState().logout()

    expect(useDashboardStore.getState().data).toBeNull()
    expect(useAdminCacheStore.getState().users).toBeNull()
  })

  test('useDashboardCache utilise des requêtes allégées pour mobile et isole par compte', async () => {
    loginAdmin([], 'super-1', 'super_admin')
    const usersSpy = vi.spyOn(usersService, 'getAllUsers').mockResolvedValue({
      status: 200,
      data: { count: 120, next: null, previous: null, results: [], counts: { total: 120, active: 118, suspended: 2, clients: 100, vendors: 15, admins: 4, super_admins: 1 } },
    })
    const ordersSpy = vi.spyOn(ordersService, 'getAllOrdersAdmin').mockResolvedValue({
      status: 200,
      data: { count: 40, next: null, previous: null, results: [] },
    })
    const shopsSpy = vi.spyOn(shopsService, 'getAllShopsAdmin').mockResolvedValue({
      status: 200,
      data: { count: 12, next: null, previous: null, results: [], counts: { total: 12, active: 10, pending: 2 } },
    })
    const productsSpy = vi.spyOn(productsService, 'getAllProductsAdmin').mockResolvedValue({
      status: 200,
      data: { count: 800, next: null, previous: null, results: [] },
    })

    function Probe() {
      const { data } = useDashboardCache()
      return <div>{data ? `users:${data.stats.totalUsers}|vendors:${data.stats.activeVendors}|products:${data.stats.totalProducts}` : 'none'}</div>
    }

    const { rerender } = render(<Probe />)
    await screen.findByText('users:120|vendors:15|products:800')
    expect(usersSpy).toHaveBeenCalledWith({ page: 1, pageSize: 1 })
    expect(ordersSpy).toHaveBeenCalledWith({ page: 1, page_size: 10 })
    expect(ordersSpy).toHaveBeenCalledWith({ page: 1, page_size: 1, status: 'pending' })
    expect(shopsSpy).toHaveBeenCalledWith({ page: 1, page_size: 1 })
    expect(productsSpy).toHaveBeenCalledWith({ page: 1, page_size: 1, light: true })

    // Changement de compte : les données du compte 1 ne doivent pas fuiter
    await act(async () => { loginAdmin([], 'super-2', 'super_admin') })
    rerender(<Probe />)
    await waitFor(() => expect(usersSpy).toHaveBeenCalledTimes(2))
  })

  test('useOrderNotificationAlert ne poll pas les commandes sans permission orders_view', async () => {
    vi.useFakeTimers()
    loginAdmin(['sms_view'], 'admin-sms', 'admin')
    const ordersSpy = vi.spyOn(ordersService, 'getAllOrdersAdmin').mockResolvedValue({
      status: 200,
      data: { count: 0, next: null, previous: null, results: [] },
    })

    function AlertProbe() {
      useOrderNotificationAlert()
      return null
    }

    render(<AlertProbe />)
    await act(async () => { vi.advanceTimersByTime(65_000) })
    expect(ordersSpy).not.toHaveBeenCalled()
    vi.useRealTimers()
  })
})
