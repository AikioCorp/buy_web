import { describe, it, expect, vi, beforeEach } from 'vitest'
import { apiClient } from '../src/lib/api/apiClient'
import { usersService } from '../src/lib/api/usersService'
import { newsletterService } from '../src/lib/api/newsletterService'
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
