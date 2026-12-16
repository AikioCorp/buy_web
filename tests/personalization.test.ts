import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearVisitorSignals,
  computeLocalSectionOrder,
  DEFAULT_HOME_SECTION_ORDER,
  getVisitorSignals,
  recordCategoryView,
  recordProductView,
  recordSearch,
  recordShopView,
  SIGNAL_LIMITS,
  VISITOR_SIGNALS_STORAGE_KEY,
} from '@/lib/analytics/visitorSignals'
import analytics from '@/lib/analytics/tracker'
import { personalizationService } from '@/lib/api/personalizationService'
import { apiClient } from '@/lib/api/apiClient'
import type { Product } from '@/lib/api/productsService'

const makeProduct = (id: number, overrides: Partial<Product> = {}): Product =>
  ({
    id,
    name: `Produit ${id}`,
    slug: `produit-${id}`,
    base_price: '15000',
    is_active: true,
    stock: 10,
    ...overrides,
  }) as Product

describe('visitorSignals', () => {
  beforeEach(() => {
    localStorage.clear()
    clearVisitorSignals()
  })

  it('retourne des signaux vides et l’ordre par défaut pour un visiteur neuf', () => {
    const signals = getVisitorSignals()
    expect(signals).toEqual({ viewed: [], categories: [], shops: [], searches: [] })
    expect(computeLocalSectionOrder(signals)).toEqual([...DEFAULT_HOME_SECTION_ORDER])
  })

  it('déduplique et respecte les limites (20 vus, 12 catégories, 10 boutiques, 8 recherches)', () => {
    for (let i = 1; i <= 25; i++) {
      recordProductView({ product_id: i, category_id: 1, ts: 1000 + i })
    }
    // Re-consulter le produit 10 doit le remonter en tête sans doublon
    recordProductView({ product_id: 10, category_id: 1, ts: 5000 })

    for (let i = 1; i <= 15; i++) {
      recordCategoryView(`cat-${i}`, `Cat ${i}`, undefined, 1000 + i)
    }
    recordCategoryView('cat-5', 'Cat 5', undefined, 6000)

    for (let i = 1; i <= 14; i++) {
      recordShopView(i, `shop-${i}`, `Shop ${i}`, 1000 + i)
    }
    recordShopView(6, 'shop-6', 'Shop 6', 7000)

    for (let i = 1; i <= 12; i++) {
      recordSearch(`terme ${i}`, undefined, 1000 + i)
    }
    recordSearch('Terme 7', undefined, 8000)

    const signals = getVisitorSignals()
    expect(signals.viewed).toHaveLength(SIGNAL_LIMITS.viewed)
    expect(signals.viewed[0].product_id).toBe(10)
    expect(signals.viewed.filter((v) => v.product_id === 10)).toHaveLength(1)

    expect(signals.categories).toHaveLength(SIGNAL_LIMITS.categories)
    expect(signals.categories[0].slug).toBe('cat-5')
    expect(signals.categories[0].count).toBe(2)

    expect(signals.shops).toHaveLength(SIGNAL_LIMITS.shops)
    expect(signals.shops[0].shop_id).toBe(6)

    expect(signals.searches).toHaveLength(SIGNAL_LIMITS.searches)
    expect(signals.searches[0].query).toBe('Terme 7')
    expect(signals.searches.filter((s) => s.query.toLowerCase() === 'terme 7')).toHaveLength(1)

    expect(localStorage.getItem(VISITOR_SIGNALS_STORAGE_KEY)).toBeTruthy()
  })

  it('applique la décroissance temporelle et remonte le rayon consulté en #1', () => {
    const now = Date.UTC(2026, 11, 16, 10, 0, 0)
    const twentyDaysAgo = now - 20 * 24 * 60 * 60 * 1000
    const oneHourAgo = now - 60 * 60 * 1000

    // Ancien intérêt pour cuisine (20 jours)
    recordCategoryView('cuisine', 'Cuisine', 4715, twentyDaysAgo)
    recordProductView({ product_id: 101, category_id: 4715, ts: twentyDaysAgo })

    // Intérêt récent pour électronique (1 heure)
    recordCategoryView('electronique', 'Électronique', 1, oneHourAgo)
    recordProductView({ product_id: 202, category_id: 1, ts: oneHourAgo })

    const order = computeLocalSectionOrder(getVisitorSignals(), now)
    expect(order[0]).toBe('electronique')
    expect(order[1]).toBe('cuisine')
    expect(order).toHaveLength(6)
  })

  it('enregistre automatiquement les signaux depuis le tracker analytics', () => {
    analytics.productView(77, 'Mixeur Pro', 'mixeur-pro', 25000, 4715, {
      storeId: 9,
      categoryName: 'Cuisine',
    })
    analytics.categoryView('beaute-sante', 'Beauté & Santé', 18)
    analytics.search('parfum homme', 12, 'beaute')
    analytics.addToCart(88, 'Blender', 1, 30000, { categoryId: 4715, storeId: 9 })

    const signals = getVisitorSignals()
    expect(signals.viewed.map((v) => v.product_id)).toEqual([88, 77])
    expect(signals.categories[0].slug).toBe('beaute-sante')
    expect(signals.searches[0].query).toBe('parfum homme')
  })
})

describe('personalizationService', () => {
  beforeEach(() => {
    localStorage.clear()
    clearVisitorSignals()
    apiClient.setToken(null)
  })

  it('envoie les signaux en mode anonyme et supporte la réponse enveloppée data', async () => {
    recordCategoryView('beaute', 'Beauté', 4)

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        data: {
          mode: 'personalized',
          title: 'Sélectionné pour vous',
          section_order: ['beaute', 'femmes', 'electronique'],
          items: [
            {
              product: makeProduct(11),
              strategy: 'recent_views',
              badge: 'Suite à vos visites',
              reason: 'Catégorie Beauté',
              score: 0.94,
            },
            {
              product: makeProduct(12, { promo_price: '12000' } as any),
              strategy: 'promo',
            },
          ],
        },
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const feed = await personalizationService.getFeed({ context: 'home', limit: 8 })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('/api/analytics/recommendations/feed')
    expect(init.method).toBe('POST')
    const sentBody = JSON.parse(init.body)
    expect(sentBody.context).toBe('home')
    expect(sentBody.visitor_id).toBeTruthy()
    expect(sentBody.limit).toBe(8)
    expect(sentBody.signals.categories[0].slug).toBe('beaute')

    expect(feed.mode).toBe('personalized')
    expect(feed.title).toBe('Sélectionné pour vous')
    expect(feed.section_order[0]).toBe('beaute')
    expect(feed.section_order).toHaveLength(6)
    expect(feed.items).toHaveLength(2)
    expect(feed.items[0].badge).toBe('Suite à vos visites')
    expect(feed.items[1].badge).toBe('En promo pour vous')
  })

  it('tolère une réponse sans enveloppe data et exclut les produits déjà dans le panier', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        mode: 'personalized',
        title: 'Complétez votre commande',
        section_order: ['alimentation', 'cuisine'],
        items: [
          { product: makeProduct(50), strategy: 'cart_complement' },
          { product: makeProduct(51), strategy: 'cart_complement', badge: 'Complément idéal' },
        ],
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const feed = await personalizationService.getFeed({
      context: 'cart',
      cart_product_ids: [50],
      limit: 6,
    })

    expect(feed.mode).toBe('personalized')
    expect(feed.items.map((i) => i.product.id)).toEqual([51])
    expect(feed.items[0].badge).toBe('Complément idéal')
  })

  it('retombe proprement sur le fallback local en cas d’erreur réseau', async () => {
    recordCategoryView('electronique', 'Électronique', 1)

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network down')))

    const fallbackProducts = [makeProduct(1), makeProduct(2, { promo_price: '9900' } as any)]
    const feed = await personalizationService.getFeed({
      context: 'home',
      limit: 6,
      fallbackProducts,
    })

    expect(feed.fromFallback).toBe(true)
    expect(feed.mode).toBe('cold_start')
    expect(feed.title).toBe('Tendances BuyMore')
    expect(feed.section_order[0]).toBe('electronique')
    expect(feed.items).toHaveLength(2)
    expect(feed.items[1].badge).toBe('En promo pour vous')
  })
})
