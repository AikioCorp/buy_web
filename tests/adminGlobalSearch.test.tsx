import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import SuperAdminDashboardHeader from '@/components/dashboard/superadmin/SuperAdminDashboardHeader'
import AdminDashboardHeader from '@/components/dashboard/admin/AdminDashboardHeader'
import SuperAdminOrdersPage from '@/pages/dashboard/admin/SuperAdminOrdersPage'
import { useAuthStore } from '@/stores/authStore'
import { ordersService } from '@/lib/api/ordersService'
import { shopsService } from '@/lib/api/shopsService'
import { usersService } from '@/lib/api/usersService'
import { productsService } from '@/lib/api/productsService'

vi.mock('@/components/NotificationBell', () => ({
  default: () => <div data-testid="notification-bell" />,
}))
vi.mock('@/components/Toast', () => ({
  useToast: () => ({ showToast: vi.fn() }),
}))

const LocationProbe = () => {
  const loc = useLocation()
  return <div data-testid="location-probe">{`${loc.pathname}${loc.search}`}</div>
}

const resetAuth = () => {
  useAuthStore.setState({
    user: null,
    isAuthenticated: false,
    isLoading: false,
    error: null,
    role: null,
  })
}

const loginSuperAdmin = () => {
  useAuthStore.setState({
    isAuthenticated: true,
    role: 'super_admin',
    user: {
      id: 'sa-1',
      email: 'salikafamanta@gmail.com',
      is_superuser: true,
      is_staff: true,
      permissions: [],
    } as any,
  })
}

const loginAdminWithPermissions = (permissions: string[]) => {
  useAuthStore.setState({
    isAuthenticated: true,
    role: 'admin',
    user: {
      id: 'adm-1',
      email: 'staff@buymore.ml',
      is_superuser: false,
      is_staff: true,
      permissions,
    } as any,
  })
}

describe('Barre de recherche globale Admin / Super Admin', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    resetAuth()
    vi.spyOn(shopsService, 'getAllShopsAdmin').mockResolvedValue({
      data: { count: 0, next: null, previous: null, results: [] },
      status: 200,
    })
    vi.spyOn(shopsService, 'getAllShops').mockResolvedValue({
      data: { count: 0, next: null, previous: null, results: [] },
      status: 200,
    } as any)
    vi.spyOn(usersService, 'getAllUsers').mockResolvedValue({
      data: { count: 0, next: null, previous: null, results: [] },
      status: 200,
    } as any)
    vi.spyOn(productsService, 'getAllProductsAdmin').mockResolvedValue({
      data: { count: 0, next: null, previous: null, results: [] },
      status: 200,
    } as any)
  })

  afterEach(() => {
    resetAuth()
  })

  test('SuperAdmin : saisir ORD-2026-00572 + Entrée appelle la recherche paginée commandes, ne détourne pas vers produits, et ouvre le détail de la commande', async () => {
    loginSuperAdmin()

    const matchedOrder = {
      id: 572,
      order_number: 'ORD-2026-00572',
      status: 'pending',
      total_amount: '15000',
      shipping_full_name: 'Aminata Traoré',
      shipping_phone: '+22370001122',
      shipping_commune: 'Commune IV',
      shipping_quartier: 'Hamdallaye',
      created_at: '2026-12-17T09:00:00Z',
      updated_at: '2026-12-17T09:00:00Z',
      customer: 12,
      user: 12,
      shipping_address: 1,
      items: [],
      order_items: [],
    } as any

    const ordersSpy = vi.spyOn(ordersService, 'getAllOrdersAdmin').mockResolvedValue({
      data: { count: 1, next: null, previous: null, results: [matchedOrder] },
      status: 200,
    })
    const productsSpy = vi.spyOn(productsService, 'getAllProductsAdmin')

    render(
      <MemoryRouter initialEntries={['/superadmin/newsletter']}>
        <SuperAdminDashboardHeader toggleSidebar={() => {}} isSidebarOpen={true} />
        <LocationProbe />
        <Routes>
          <Route path="/superadmin/newsletter" element={<div>Newsletter</div>} />
          <Route path="/superadmin/orders" element={<SuperAdminOrdersPage />} />
        </Routes>
      </MemoryRouter>
    )

    const searchInput = screen.getByPlaceholderText(/rechercher/i) as HTMLInputElement
    fireEvent.change(searchInput, { target: { value: 'ORD-2026-00572' } })
    fireEvent.submit(searchInput.closest('form')!)

    await waitFor(() => {
      expect(ordersSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          page: 1,
          page_size: 5,
          search: 'ORD-2026-00572',
        })
      )
    })

    // Une référence commande ne doit pas détourner vers la recherche produits
    expect(productsSpy).not.toHaveBeenCalled()

    await waitFor(() => {
      expect(screen.getByTestId('location-probe').textContent).toBe(
        '/superadmin/orders?search=ORD-2026-00572&orderId=572'
      )
    })

    // La modale détail de la commande s'ouvre automatiquement sur la route existante
    expect(await screen.findByRole('heading', { name: 'Commande ORD-2026-00572' })).toBeTruthy()
    expect((await screen.findAllByText(/Aminata Traoré/)).length).toBeGreaterThanOrEqual(1)
  })

  test('recherche partielle (00572) affiche le résultat dans la liste déroulante et la navigation clavier / clic ouvre la commande', async () => {
    loginSuperAdmin()

    const matchedOrder = {
      id: 572,
      order_number: 'ORD-2026-00572',
      status: 'confirmed',
      total_amount: '24500',
      shipping_full_name: 'Moussa Diarra',
      created_at: '2026-12-17T10:00:00Z',
      updated_at: '2026-12-17T10:00:00Z',
      customer: 15,
      user: 15,
      shipping_address: 1,
      items: [],
    } as any

    vi.spyOn(ordersService, 'getAllOrdersAdmin').mockResolvedValue({
      data: { count: 1, next: null, previous: null, results: [matchedOrder] },
      status: 200,
    })

    render(
      <MemoryRouter initialEntries={['/superadmin']}>
        <SuperAdminDashboardHeader toggleSidebar={() => {}} isSidebarOpen={true} />
        <LocationProbe />
      </MemoryRouter>
    )

    const input = screen.getByPlaceholderText(/rechercher/i)
    fireEvent.change(input, { target: { value: '00572' } })

    const option = await screen.findByRole('option')
    expect(option.textContent).toContain('ORD-2026-00572')
    expect(option.textContent).toContain('Moussa Diarra')

    // Sélection clavier (Flèche bas + Entrée)
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    fireEvent.keyDown(input, { key: 'Enter' })

    await waitFor(() => {
      expect(screen.getByTestId('location-probe').textContent).toBe(
        '/superadmin/orders?search=ORD-2026-00572&orderId=572'
      )
    })
  })

  test('Admin sans permission orders_view : bloque la recherche de référence commande sans appel API commandes ni fuite de données', async () => {
    loginAdminWithPermissions(['products_view'])
    const ordersSpy = vi.spyOn(ordersService, 'getAllOrdersAdmin')

    render(
      <MemoryRouter initialEntries={['/admin/products']}>
        <AdminDashboardHeader toggleSidebar={() => {}} isSidebarOpen={true} />
        <LocationProbe />
      </MemoryRouter>
    )

    const input = screen.getByPlaceholderText(/rechercher/i)
    fireEvent.change(input, { target: { value: 'ORD-2026-00572' } })
    fireEvent.submit(input.closest('form')!)

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('permission')
    expect(ordersSpy).not.toHaveBeenCalled()
    expect(screen.getByTestId('location-probe').textContent).toBe('/admin/products')
  })

  test('Admin avec permission orders_view : navigue vers /admin/orders (et non /superadmin/orders)', async () => {
    loginAdminWithPermissions(['orders_view'])
    vi.spyOn(ordersService, 'getAllOrdersAdmin').mockResolvedValue({
      data: {
        count: 1,
        next: null,
        previous: null,
        results: [{ id: 572, order_number: 'ORD-2026-00572', status: 'pending', total_amount: '9000', shipping_full_name: 'Client Test' } as any],
      },
      status: 200,
    })

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <AdminDashboardHeader toggleSidebar={() => {}} isSidebarOpen={true} />
        <LocationProbe />
      </MemoryRouter>
    )

    const input = screen.getByPlaceholderText(/rechercher/i)
    fireEvent.change(input, { target: { value: 'ORD-2026-00572' } })
    fireEvent.submit(input.closest('form')!)

    await waitFor(() => {
      expect(screen.getByTestId('location-probe').textContent).toBe(
        '/admin/orders?search=ORD-2026-00572&orderId=572'
      )
    })
  })

  test('état aucun résultat et état erreur API : clairement distingués sans faux résultats', async () => {
    loginSuperAdmin()
    const ordersSpy = vi
      .spyOn(ordersService, 'getAllOrdersAdmin')
      .mockResolvedValueOnce({
        data: { count: 0, next: null, previous: null, results: [] },
        status: 200,
      })
      .mockResolvedValueOnce({
        data: undefined as any,
        error: 'Erreur serveur temporaire',
        status: 500,
      })

    render(
      <MemoryRouter initialEntries={['/superadmin']}>
        <SuperAdminDashboardHeader toggleSidebar={() => {}} isSidebarOpen={true} />
      </MemoryRouter>
    )

    const input = screen.getByPlaceholderText(/rechercher/i)

    // Cas aucun résultat
    fireEvent.change(input, { target: { value: 'ORD-9999-99999' } })
    fireEvent.submit(input.closest('form')!)
    expect((await screen.findByRole('status')).textContent).toContain('Aucun résultat')

    // Cas erreur API
    fireEvent.change(input, { target: { value: 'ORD-2026-00572' } })
    fireEvent.submit(input.closest('form')!)
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Erreur serveur temporaire')
    expect(screen.queryByText(/aucun résultat/i)).toBeNull()
    expect(ordersSpy).toHaveBeenCalledTimes(2)
  })

  test('isolement strict client/vendeur et changement de session : aucun appel API admin autorisé ni fuite de résultats', async () => {
    useAuthStore.setState({
      isAuthenticated: true,
      role: 'vendor',
      user: { id: 'vendor-1', email: 'vendeur@buymore.ml', is_seller: true } as any,
    })
    const ordersSpy = vi.spyOn(ordersService, 'getAllOrdersAdmin')
    const usersSpy = vi.spyOn(usersService, 'getAllUsers')

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <AdminDashboardHeader toggleSidebar={() => {}} isSidebarOpen={true} />
      </MemoryRouter>
    )

    const input = screen.getByPlaceholderText(/rechercher/i) as HTMLInputElement
    fireEvent.change(input, { target: { value: 'ORD-2026-00572' } })
    fireEvent.submit(input.closest('form')!)

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('permission')
    expect(ordersSpy).not.toHaveBeenCalled()
    expect(usersSpy).not.toHaveBeenCalled()
  })
})
