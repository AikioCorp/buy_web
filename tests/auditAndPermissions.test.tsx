import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import AdminAuditLogPage, { formatBamakoDateTime } from '../src/pages/dashboard/admin/AdminAuditLogPage'
import { AdminPermissionOutlet } from '../src/components/AdminPermissionOutlet'
import AdminSidebar from '../src/components/dashboard/admin/AdminDashboardSidebar'
import PermissionsManagementPage from '../src/pages/dashboard/admin/PermissionsManagementPage'
import { UserInfoModal } from '../src/pages/dashboard/admin/SuperAdminUsersPage_InfoModal'
import { ADMIN_PERMISSION_GROUPS } from '../src/config/adminPermissionCatalog'
import { ADMIN_PAGE_PERMISSIONS } from '../src/config/adminPagePermissions'
import { ALL_PERMISSIONS } from '../src/hooks/usePermissions'
import { useAuthStore } from '../src/stores/authStore'
import { useAdminCacheStore } from '../src/stores/adminCacheStore'
import { apiClient } from '../src/lib/api/apiClient'
import { buildAuditLogsCsv, type AuditLogEntry } from '../src/lib/api/auditLogService'
import { ToastProvider } from '../src/components/Toast'

function setSession(permissions: string[], role: 'admin' | 'super_admin' = 'admin') {
  useAuthStore.setState({
    isAuthenticated: true,
    isLoading: false,
    role,
    user: {
      id: role === 'super_admin' ? '00000000-0000-4000-8000-000000000001' : '00000000-0000-4000-8000-000000000002',
      email: role === 'super_admin' ? 'super@buymore.ml' : 'mariam.simulee@buymore.ml',
      username: role === 'super_admin' ? 'superadmin' : 'mariam_simulee',
      first_name: role === 'super_admin' ? 'Salika' : 'Mariam',
      last_name: 'Test',
      is_staff: true,
      is_superuser: role === 'super_admin',
      is_seller: false,
      permissions,
    } as any,
  })
}

const SAMPLE_ENTRY: AuditLogEntry = {
  id: 101,
  created_at: '2026-12-17T12:15:00.000Z',
  actor: {
    id: '00000000-0000-4000-8000-000000000002',
    label: 'Mariam Test',
    email: 'mariam.simulee@buymore.ml',
    role: 'admin',
  },
  action: 'orders.status_updated',
  category: 'orders',
  entity_type: 'order',
  entity_id: 'ORD-2026-00572',
  status: 'success',
  summary: 'Statut de la commande ORD-2026-00572 mis à jour',
  http_method: 'PATCH',
  http_path: '/api/orders/572/status',
  http_status: 200,
  request_id: 'req-abc-123',
  old_values: { status: 'pending' },
  new_values: { status: 'confirmed' },
  metadata: { source: 'admin_panel' },
  ip_address: '102.0.0.10',
  user_agent: 'Mozilla/5.0',
}

const SAMPLE_META = {
  categories: ['orders', 'permissions', 'users', 'audit'],
  statuses: ['success', 'denied', 'failure', 'attempted'],
  actor_roles: ['super_admin', 'admin', 'vendor', 'client', 'system'],
  actors: [
    { id: '00000000-0000-4000-8000-000000000002', label: 'Mariam Test', role: 'admin' },
    { id: '00000000-0000-4000-8000-000000000001', label: 'Salika Test', role: 'super_admin' },
  ],
  coverage: {
    started_at: '2026-12-17T08:00:00.000Z',
    earliest_event_at: '2026-12-17T08:00:00.000Z',
    has_historical_gap: true,
    note: 'La journalisation serveur couvre uniquement les actions enregistrées depuis l’activation du journal d’audit.',
  },
}

const SAMPLE_LIST_RESPONSE = {
  count: 26,
  page: 1,
  page_size: 25,
  has_more: true,
  coverage: SAMPLE_META.coverage,
  summary: { total: 26, success: 24, denied: 1, failure: 1, attempted: 0 },
  results: [SAMPLE_ENTRY],
}

describe('Audit log & permissions hardening', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    useAdminCacheStore.getState().clearCache()
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('aligne le catalogue de permissions (audit_view/audit_export présents, fantômes retirés)', () => {
    const allIds = Object.values(ADMIN_PERMISSION_GROUPS)
      .flat()
      .map((p) => p.id)

    expect(allIds).toContain(ALL_PERMISSIONS.AUDIT_VIEW)
    expect(allIds).toContain(ALL_PERMISSIONS.AUDIT_EXPORT)
    expect(allIds).toContain(ALL_PERMISSIONS.PRODUCTS_MODERATE)
    expect(allIds).toContain(ALL_PERMISSIONS.CATEGORIES_VIEW)
    expect(allIds).toContain(ALL_PERMISSIONS.REPORTS_EXPORT)

    expect(allIds).not.toContain('statistics_export')
    expect(allIds).not.toContain('settings_view')
    expect(allIds).not.toContain('settings_edit')
    expect(ADMIN_PAGE_PERMISSIONS.audit).toEqual(['audit_view'])
    expect(ADMIN_PAGE_PERMISSIONS.settings).toEqual(['super_admin_only'])
  })

  it('profil admin simulé sans aucune case cochée : menu vide, URLs directes refusées y compris /admin/audit', () => {
    setSession([], 'admin')

    const { container, unmount } = render(
      <MemoryRouter initialEntries={['/admin']}>
        <AdminSidebar isOpen />
      </MemoryRouter>
    )

    expect(container.querySelector('a[href="/admin/audit"]')).toBeNull()
    expect(container.querySelector('a[href="/admin/orders"]')).toBeNull()
    expect(container.querySelector('a[href="/admin/users"]')).toBeNull()
    expect(container.querySelector('a[href="/admin/shop-requests"]')).toBeNull()
    expect(container.querySelector('a[href="/admin/profile"]')).toBeTruthy()
    unmount()

    const loaded = vi.fn()
    function DummyPage() {
      loaded()
      return <p>Contenu sensible</p>
    }

    for (const section of Object.keys(ADMIN_PAGE_PERMISSIONS)) {
      loaded.mockClear()
      const view = render(
        <MemoryRouter initialEntries={[`/admin/${section}`]}>
          <Routes>
            <Route element={<AdminPermissionOutlet />}>
              <Route path="/admin/:section" element={<DummyPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      )
      expect(screen.getByRole('alert')).toBeTruthy()
      expect(loaded).not.toHaveBeenCalled()
      view.unmount()
    }
  })

  it('invalide les droits et le cache dans la même session après un 403 serveur', async () => {
    setSession(['orders_view'], 'admin')
    useAdminCacheStore.getState().setCache('orders', [{ id: 1 }], 1)
    expect(useAdminCacheStore.getState().orders?.data.length).toBe(1)

    const loadUserSpy = vi.spyOn(useAuthStore.getState(), 'loadUser').mockImplementation(async () => {
      useAdminCacheStore.getState().clearCache()
      useAuthStore.setState((state) => ({
        user: state.user ? { ...state.user, permissions: [] } : null,
      }))
    })

    const mounted = vi.fn()
    function OrdersMock() {
      mounted()
      return <div>Liste commandes autorisée</div>
    }

    render(
      <MemoryRouter initialEntries={['/admin/orders']}>
        <Routes>
          <Route element={<AdminPermissionOutlet />}>
            <Route path="/admin/orders" element={<OrdersMock />} />
          </Route>
        </Routes>
      </MemoryRouter>
    )

    expect(screen.getByText('Liste commandes autorisée')).toBeTruthy()
    expect(mounted).toHaveBeenCalledTimes(1)

    window.dispatchEvent(new CustomEvent('buymore:forbidden', { detail: { endpoint: '/api/orders' } }))

    await waitFor(() => {
      expect(loadUserSpy).toHaveBeenCalled()
      expect(screen.getByRole('alert')).toBeTruthy()
    })
    expect(useAdminCacheStore.getState().orders).toBeNull()
  })

  it('AdminAuditLogPage charge /meta + liste, applique filtres serveur, pagination, détail Avant/Après, lien conditionnel et export CSV', async () => {
    setSession(['audit_view'], 'admin')

    const getSpy = vi.spyOn(apiClient, 'get').mockImplementation(async (endpoint: string) => {
      if (endpoint === '/api/admin/audit-logs/meta') {
        return { data: SAMPLE_META, status: 200 }
      }
      if (endpoint.startsWith('/api/admin/audit-logs/101')) {
        return { data: { data: SAMPLE_ENTRY }, status: 200 }
      }
      if (endpoint.startsWith('/api/admin/audit-logs?')) {
        return { data: SAMPLE_LIST_RESPONSE, status: 200 }
      }
      return { data: undefined, error: 'Not found', status: 404 }
    })

    const renderPage = () =>
      render(
        <ToastProvider>
          <MemoryRouter initialEntries={['/admin/audit']}>
            <AdminAuditLogPage />
          </MemoryRouter>
        </ToastProvider>
      )

    const { unmount } = renderPage()

    await waitFor(() => {
      expect(screen.getAllByText('Statut de la commande ORD-2026-00572 mis à jour').length).toBeGreaterThan(0)
    })

    // Bamako timezone label & non-retroactive notice
    expect(formatBamakoDateTime('2026-12-17T12:15:00.000Z', true)).toContain('12:15:00')
    expect(formatBamakoDateTime('2026-12-17T12:15:00.000Z', true)).toContain('(Bamako)')
    expect(screen.getByRole('note').textContent).toContain('Journalisation active depuis le')

    // Sans audit_export : bouton export absent
    expect(screen.queryByRole('button', { name: /Exporter CSV/i })).toBeNull()

    // Filtre par résultat "Refusé" -> appelle status=denied côté serveur
    fireEvent.change(screen.getByLabelText('Résultat'), { target: { value: 'denied' } })
    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith(expect.stringContaining('status=denied'))
    })

    // Pagination page suivante
    fireEvent.click(screen.getByRole('button', { name: /Suivant/i }))
    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith(expect.stringContaining('page=2'))
    })

    // Ouvrir le détail : affiche Avant/Après expurgé, et SANS orders_view aucun lien vers Commandes
    fireEvent.click(screen.getAllByRole('button', { name: /Voir/i })[0])
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeTruthy()
      expect(screen.getByText('pending')).toBeTruthy()
      expect(screen.getByText('confirmed')).toBeTruthy()
    })
    expect(screen.queryByRole('link', { name: /Ouvrir dans Commandes/i })).toBeNull()
    unmount()

    // Avec audit_view + audit_export + orders_view : lien vers Commandes visible et export CSV via ?export=true
    setSession(['audit_view', 'audit_export', 'orders_view'], 'admin')
    const origCreateObjectURL = (URL as any).createObjectURL
    const origRevokeObjectURL = (URL as any).revokeObjectURL
    const createObjectUrlSpy = vi.fn().mockReturnValue('blob:audit-csv')
    const revokeObjectUrlSpy = vi.fn()
    ;(URL as any).createObjectURL = createObjectUrlSpy
    ;(URL as any).revokeObjectURL = revokeObjectUrlSpy

    try {
      renderPage()
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Exporter CSV/i })).toBeTruthy()
      })

      fireEvent.click(screen.getAllByRole('button', { name: /Voir/i })[0])
      await waitFor(() => {
        const link = screen.getByRole('link', { name: /Ouvrir dans Commandes/i })
        expect(link.getAttribute('href')).toContain('/admin/orders?search=ORD-2026-00572')
      })

      fireEvent.click(screen.getByRole('button', { name: /Exporter CSV/i }))
      await waitFor(() => {
        expect(getSpy).toHaveBeenCalledWith(expect.stringContaining('export=true'))
        expect(createObjectUrlSpy).toHaveBeenCalled()
      })
    } finally {
      ;(URL as any).createObjectURL = origCreateObjectURL
      ;(URL as any).revokeObjectURL = origRevokeObjectURL
    }
  })

  it('neutralise les formules CSV dans buildAuditLogsCsv', () => {
    const csv = buildAuditLogsCsv([
      {
        ...SAMPLE_ENTRY,
        summary: '=CMD|"calc"!A0',
        actor: { ...SAMPLE_ENTRY.actor, label: '+Admin' },
      },
    ])
    expect(csv).toContain("'=CMD")
    expect(csv).toContain("'+Admin")
  })

  it('distingue 503 AUDIT_NOT_INITIALIZED d’une liste vide et propose Réessayer', async () => {
    setSession(['audit_view'], 'admin')
    let attempt = 0

    vi.spyOn(apiClient, 'get').mockImplementation(async (endpoint: string) => {
      if (endpoint === '/api/admin/audit-logs/meta') {
        return { data: undefined, error: 'Non initialisé', status: 503, code: 'AUDIT_NOT_INITIALIZED' }
      }
      attempt += 1
      if (attempt === 1) {
        return {
          data: undefined,
          error: 'Le journal d’audit n’est pas encore initialisé dans la base de données.',
          status: 503,
          code: 'AUDIT_NOT_INITIALIZED',
        }
      }
      return {
        data: {
          ...SAMPLE_LIST_RESPONSE,
          count: 0,
          has_more: false,
          summary: { total: 0, success: 0, denied: 0, failure: 0, attempted: 0 },
          results: [],
        },
        status: 200,
      }
    })

    render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/admin/audit']}>
          <AdminAuditLogPage />
        </MemoryRouter>
      </ToastProvider>
    )

    await waitFor(() => {
      const alert = screen.getByRole('alert')
      expect(alert.textContent).toContain('non encore initialisé')
    })
    expect(screen.queryByText(/Aucune action enregistrée/i)).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /Réessayer/i }))
    await waitFor(() => {
      expect(screen.getByText(/Aucune action enregistrée pour le moment/i)).toBeTruthy()
    })
  })

  it('propose le lien vers l’historique filtré dans PermissionsManagementPage et UserInfoModal selon audit_view', async () => {
    setSession([], 'super_admin')

    vi.spyOn(apiClient, 'get').mockImplementation(async (endpoint: string) => {
      if (endpoint.includes('/api/admin/users') && endpoint.includes('role=admin')) {
        return {
          data: {
            results: [
              {
                id: '00000000-0000-4000-8000-000000000002',
                username: 'mariam_simulee',
                email: 'mariam.simulee@buymore.ml',
                first_name: 'Mariam',
                last_name: 'Test',
                is_staff: true,
                is_superuser: false,
                is_active: true,
                permissions: ['orders_view'],
              },
            ],
            count: 1,
          },
          status: 200,
        }
      }
      if (endpoint.includes('/permissions')) {
        return { data: { permissions: ['orders_view'] }, status: 200 }
      }
      return { data: {}, status: 200 }
    })

    const permView = render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/superadmin/permissions']}>
          <PermissionsManagementPage />
        </MemoryRouter>
      </ToastProvider>
    )

    await waitFor(() => {
      expect(screen.getByText('Mariam Test')).toBeTruthy()
    })
    fireEvent.click(screen.getByText('Mariam Test'))
    await waitFor(() => {
      const activityLink = screen.getByRole('link', { name: /Voir son activité/i })
      expect(activityLink.getAttribute('href')).toContain(
        '/superadmin/audit?actor_id=00000000-0000-4000-8000-000000000002'
      )
    })
    permView.unmount()

    const onOpenAudit = vi.fn()
    const modalAllowed = render(
      <UserInfoModal
        isOpen
        userShop={null}
        loadingShop={false}
        onSave={vi.fn()}
        onToggleActive={vi.fn()}
        onToggleSeller={vi.fn()}
        onToggleStaff={vi.fn()}
        onSendNotification={vi.fn()}
        onSendMessage={vi.fn()}
        onDelete={vi.fn()}
        user={{
          id: '00000000-0000-4000-8000-000000000002',
          username: 'mariam_simulee',
          email: 'mariam.simulee@buymore.ml',
          first_name: 'Mariam',
          last_name: 'Test',
          is_active: true,
          is_staff: true,
        }}
        canViewAudit
        onClose={vi.fn()}
        onResetPassword={vi.fn()}
        onViewAudit={onOpenAudit}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: /Journal d.activité/i }))
    expect(onOpenAudit).toHaveBeenCalledTimes(1)
    modalAllowed.unmount()

    const modalDenied = render(
      <UserInfoModal
        isOpen
        userShop={null}
        loadingShop={false}
        onSave={vi.fn()}
        onToggleActive={vi.fn()}
        onToggleSeller={vi.fn()}
        onToggleStaff={vi.fn()}
        onSendNotification={vi.fn()}
        onSendMessage={vi.fn()}
        onDelete={vi.fn()}
        user={{
          id: '00000000-0000-4000-8000-000000000002',
          username: 'mariam_simulee',
          email: 'mariam.simulee@buymore.ml',
          first_name: 'Mariam',
          last_name: 'Test',
          is_active: true,
          is_staff: true,
        }}
        canViewAudit={false}
        onClose={vi.fn()}
        onResetPassword={vi.fn()}
        onViewAudit={onOpenAudit}
      />
    )
    expect(screen.queryByRole('button', { name: /Journal d.activité/i })).toBeNull()
    modalDenied.unmount()
  })
})
