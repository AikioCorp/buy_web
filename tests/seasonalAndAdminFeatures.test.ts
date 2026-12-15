import { describe, it, expect, vi, beforeEach } from 'vitest'
import { apiClient } from '../src/lib/api/apiClient'
import { usersService } from '../src/lib/api/usersService'
import { ordersService } from '../src/lib/api/ordersService'
import { newsletterService } from '../src/lib/api/newsletterService'
import {
  homepageService,
  getActiveFeaturedProducts,
  FeaturedProduct,
} from '../src/lib/api/homepageService'
import { buildAnalyticsReportCsv } from '../src/pages/dashboard/admin/SuperAdminReportsPage'
import { buildNewsletterCsv } from '../src/pages/dashboard/admin/SuperAdminNewsletterPage'
import { escapeCsvCell } from '../src/utils/csvExport'
import {
  isPostHogEnabled,
  initPostHog,
  capturePostHogPageView,
} from '../src/lib/analytics/posthog'

describe('usersService error handling', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('lève une erreur réelle si updateUser retourne response.error', async () => {
    vi.spyOn(apiClient, 'patch').mockResolvedValue({
      error: 'Permission refusée',
      status: 403,
    })

    await expect(
      usersService.updateUser('user-1', { is_staff: true })
    ).rejects.toThrow('Permission refusée')
  })

  it('lève une erreur réelle si createUser ou deleteUser retourne response.error', async () => {
    vi.spyOn(apiClient, 'post').mockResolvedValue({
      error: 'Email déjà utilisé',
      status: 400,
    })
    vi.spyOn(apiClient, 'delete').mockResolvedValue({
      error: 'Utilisateur introuvable',
      status: 404,
    })

    await expect(
      usersService.createUser({
        username: 'test',
        email: 'test@example.com',
        password: 'password123',
      })
    ).rejects.toThrow('Email déjà utilisé')

    await expect(usersService.deleteUser('user-404')).rejects.toThrow(
      'Utilisateur introuvable'
    )
  })
})

describe('CSV exports (Rapports & Newsletter)', () => {
  it('génère un CSV UTF-8 BOM valide pour les rapports analytiques', () => {
    const csv = buildAnalyticsReportCsv({
      period: 'month',
      totals: {
        totalUsers: 120,
        totalOrders: 45,
        totalShops: 12,
        totalProducts: 300,
        totalRevenue: 1500000,
        newsletterSubscribers: 88,
        pendingOrders: 5,
        confirmedOrders: 10,
        processingOrders: 4,
        shippedOrders: 6,
        deliveredOrders: 18,
        cancelledOrders: 2,
      },
      growth: {
        revenueChange: 12.5,
        ordersChange: 4.2,
        usersChange: null,
        shopsChange: 0,
        productsChange: 8,
      },
      series: [{ label: 'S1', revenue: 500000, orders: 15, users: 20 }],
      topShops: [{ id: 1, name: 'Boutique Bamako', revenue: 900000, orders: 20 }],
      topProducts: [{ id: 2, name: 'Téléphone Pro', quantitySold: 10, revenue: 750000 }],
      recentOrders: [],
    })

    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv).toContain('Revenus totaux (FCFA),1500000,12.5')
    expect(csv).toContain('Abonnés Newsletter,88,')
    expect(csv).toContain('Boutique Bamako,20,900000')
    expect(csv).toContain('Téléphone Pro,10,750000')
  })

  it('génère un CSV UTF-8 BOM valide pour les abonnés newsletter', () => {
    const csv = buildNewsletterCsv([
      {
        id: 1,
        email: 'client@buymore.ml',
        source: 'homepage',
        is_active: true,
        created_at: '2026-12-15T10:00:00Z',
      },
    ])

    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv).toContain('client@buymore.ml,homepage,Actif')
  })

  it('neutralise les injections de formules CSV (=, +, -, @, tab, cr)', () => {
    expect(escapeCsvCell('=1+1')).toBe("'=1+1")
    expect(escapeCsvCell('+SUM(A1:A2)')).toBe("'+SUM(A1:A2)")
    expect(escapeCsvCell('-2+3')).toBe("'-2+3")
    expect(escapeCsvCell('@HYPERLINK("http://x")')).toBe(`"'@HYPERLINK(""http://x"")"`)
    expect(escapeCsvCell('  =1+1')).toBe("'  =1+1")

    const csv = buildNewsletterCsv([
      {
        id: 2,
        email: '=1+1@evil.test',
        source: '+cmd',
        is_active: true,
      },
    ])
    expect(csv).toContain("'=1+1@evil.test,'+cmd,Actif")
  })
})

describe('newsletterService pagination et export complet', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('récupère toutes les pages dans getAllSubscribers jusqu’à count', async () => {
    const getSpy = vi
      .spyOn(apiClient, 'get')
      .mockResolvedValueOnce({
        status: 200,
        data: {
          count: 3,
          results: [
            { id: 1, email: 'a@buymore.ml', source: 'homepage' },
            { id: 2, email: 'b@buymore.ml', source: 'homepage' },
          ],
        },
      })
      .mockResolvedValueOnce({
        status: 200,
        data: {
          count: 3,
          results: [{ id: 3, email: 'c@buymore.ml', source: 'homepage' }],
        },
      })

    const all = await newsletterService.getAllSubscribers(undefined, 2)
    expect(all).toHaveLength(3)
    expect(all.map((x) => x.email)).toEqual([
      'a@buymore.ml',
      'b@buymore.ml',
      'c@buymore.ml',
    ])
    expect(getSpy).toHaveBeenCalledTimes(2)
  })
})

describe('PostHog optionnel', () => {
  it('reste inactif et sans erreur quand VITE_POSTHOG_KEY est vide', () => {
    expect(isPostHogEnabled()).toBe(false)
    expect(initPostHog()).toBe(false)
    expect(() => capturePostHogPageView('/products')).not.toThrow()
  })
})

describe('Section Spécial Noël (homepageService & filtrage client)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('filtre les produits indisponibles, inactifs ou dupliqués et respecte l’ordre de position', () => {
    const items: FeaturedProduct[] = [
      {
        id: 1,
        product_id: 101,
        section: 'noel',
        position: 2,
        is_active: true,
        product: {
          id: 101,
          name: 'Coffret Parfum Fêtes',
          slug: 'coffret-parfum-fetes',
          base_price: '25000',
          stock: 10,
          is_active: true,
        },
      },
      {
        id: 2,
        product_id: 102,
        section: 'noel',
        position: 1,
        is_active: true,
        product: {
          id: 102,
          name: 'Montre Dorée Noël',
          slug: 'montre-doree-noel',
          base_price: '45000',
          promo_price: '35000',
          stock: 5,
          is_active: true,
        },
      },
      {
        id: 3,
        product_id: 103,
        section: 'noel',
        position: 3,
        is_active: true,
        product: {
          id: 103,
          name: 'Produit archivé',
          slug: 'produit-archive',
          base_price: '15000',
          stock: 8,
          is_active: false,
        },
      },
      {
        id: 4,
        product_id: 104,
        section: 'noel',
        position: 4,
        is_active: false,
        product: {
          id: 104,
          name: 'Entrée vedette désactivée',
          slug: 'entree-desactivee',
          base_price: '12000',
          stock: 3,
          is_active: true,
        },
      },
      {
        id: 5,
        product_id: 102,
        section: 'noel',
        position: 5,
        is_active: true,
        product: {
          id: 102,
          name: 'Montre Dorée Noël (doublon)',
          slug: 'montre-doree-noel',
          base_price: '45000',
          stock: 5,
          is_active: true,
        },
      },
    ]

    const active = getActiveFeaturedProducts(items)
    expect(active.map((p) => p.id)).toEqual([102, 101])
    expect(getActiveFeaturedProducts(undefined)).toEqual([])
    expect(getActiveFeaturedProducts([])).toEqual([])
  })

  it('accepte la section noel dans les méthodes admin et remonte response.error', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({
      status: 200,
      data: [{ id: 10, product_id: 42, section: 'noel', position: 1, is_active: true }],
    })
    const postSpy = vi
      .spyOn(apiClient, 'post')
      .mockResolvedValueOnce({ status: 400, error: 'Produit déjà présent dans noel' })
      .mockResolvedValueOnce({ status: 500, error: 'Erreur de réordonnancement' })
    const deleteSpy = vi.spyOn(apiClient, 'delete').mockResolvedValue({
      status: 404,
      error: 'Entrée vedette introuvable',
    })

    const listRes = await homepageService.getFeaturedProducts('noel', true)
    expect(getSpy).toHaveBeenCalledWith('/api/homepage/admin/featured?include_inactive=true&section=noel')
    expect(listRes.data).toHaveLength(1)
    expect(listRes.error).toBeUndefined()

    const addRes = await homepageService.addFeaturedProduct(42, 'noel')
    expect(postSpy).toHaveBeenNthCalledWith(1, '/api/homepage/admin/featured', {
      product_id: 42,
      section: 'noel',
      position: undefined,
    })
    expect(addRes.error).toBe('Produit déjà présent dans noel')
    expect(addRes.data).toBeNull()

    const reorderRes = await homepageService.reorderFeaturedProducts('noel', [2, 1])
    expect(postSpy).toHaveBeenNthCalledWith(2, '/api/homepage/admin/featured/reorder', {
      section: 'noel',
      orderedIds: [2, 1],
    })
    expect(reorderRes.error).toBe('Erreur de réordonnancement')

    const delRes = await homepageService.deleteFeaturedProduct(10)
    expect(deleteSpy).toHaveBeenCalledWith('/api/homepage/admin/featured/10')
    expect(delRes.error).toBe('Entrée vedette introuvable')
  })
})

describe('Filtres serveur Admin Utilisateurs & Commandes', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('envoie role, is_active, search et pagination à l’API dans usersService.getAllUsers et retourne counts globaux', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({
      status: 200,
      data: {
        count: 3,
        next: null,
        previous: null,
        results: [],
        counts: {
          total: 1138,
          active: 1100,
          suspended: 38,
          clients: 1050,
          vendors: 80,
          admins: 6,
          super_admins: 2,
        },
      },
    })

    const res = await usersService.getAllUsers({
      page: 2,
      pageSize: 24,
      role: 'admin',
      isActive: true,
      search: '70112233',
    })

    expect(getSpy).toHaveBeenCalledWith(
      '/api/admin/users/?page=2&page_size=24&search=70112233&role=admin&is_active=true'
    )
    expect(res.data?.counts?.total).toBe(1138)
    expect(res.data?.counts?.admins).toBe(6)
    expect(res.data?.counts?.active).toBe(1100)
  })

  it('envoie store_id, search, status et hide_cancelled=true à l’API dans ordersService.getAllOrdersAdmin', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({
      status: 200,
      data: {
        count: 2,
        next: null,
        previous: null,
        results: [],
        status_counts: {
          all: 5,
          pending: 2,
          processing: 1,
          shipped: 0,
          delivered: 1,
          cancelled: 1,
        },
      },
    })

    const res = await ordersService.getAllOrdersAdmin({
      page: 1,
      page_size: 20,
      store_id: 42,
      search: '#572',
      hide_cancelled: true,
    })

    expect(getSpy).toHaveBeenCalledWith(
      '/api/orders/?page=1&page_size=20&search=%23572&store_id=42&hide_cancelled=true'
    )
    expect((res.data as any)?.status_counts?.cancelled).toBe(1)
  })
})
