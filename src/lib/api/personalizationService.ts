import { apiClient } from './apiClient'
import { isProductAvailableForClient, type Product } from './productsService'
import analytics from '../analytics/tracker'
import {
  computeLocalSectionOrder,
  getVisitorSignals,
  normalizeSectionOrder,
  type HomeSectionKey,
  type VisitorSignals,
} from '../analytics/visitorSignals'

export type PersonalizationContext = 'home' | 'product_detail' | 'cart'
export type PersonalizationMode = 'personalized' | 'cold_start'

export interface PersonalizedFeedItem {
  product: Product
  strategy?: string
  badge?: string
  reason?: string
  score?: number
}

export interface PersonalizedFeedResponse {
  mode: PersonalizationMode
  title: string
  section_order: HomeSectionKey[]
  items: PersonalizedFeedItem[]
  fromFallback?: boolean
}

export interface GetPersonalizationFeedParams {
  context: PersonalizationContext
  limit?: number
  product_id?: number
  cart_product_ids?: number[]
  visitor_id?: string
  signals?: VisitorSignals
  fallbackProducts?: Product[]
}

const DEFAULT_TITLES: Record<PersonalizationContext, { personalized: string; cold_start: string }> = {
  home: {
    personalized: 'Sélectionné pour vous',
    cold_start: 'Tendances BuyMore',
  },
  product_detail: {
    personalized: 'Recommandé pour vous',
    cold_start: 'Vous aimerez aussi',
  },
  cart: {
    personalized: 'Complétez votre commande',
    cold_start: 'Complétez votre commande',
  },
}

const STRATEGY_BADGE_MAP: Record<string, string> = {
  recent_views: 'Suite à vos visites',
  category_affinity: 'Suite à vos visites',
  viewed_history: 'Suite à vos visites',
  personalized: 'Suite à vos visites',
  promo: 'En promo pour vous',
  discount: 'En promo pour vous',
  flash_sale: 'En promo pour vous',
  new_arrival: 'Nouveauté',
  newest: 'Nouveauté',
  trending: 'Tendance',
  popular: 'Tendance',
  cold_start: 'Tendance',
  cart_complement: 'Complément idéal',
}

export function resolveFeedBadge(item: Partial<PersonalizedFeedItem>): string {
  if (typeof item.badge === 'string' && item.badge.trim()) {
    return item.badge.trim()
  }
  const strategy = typeof item.strategy === 'string' ? item.strategy.toLowerCase().trim() : ''
  if (strategy && STRATEGY_BADGE_MAP[strategy]) {
    return STRATEGY_BADGE_MAP[strategy]
  }
  const product = item.product as any
  if (product) {
    const bp = Number(product.base_price) || 0
    const pp = Number(product.promo_price) || 0
    if (pp > 0 && pp < bp) {
      return 'En promo pour vous'
    }
  }
  return 'Tendance'
}

function buildFallbackItems(
  products: Product[] | undefined,
  params: GetPersonalizationFeedParams,
  limit: number,
): PersonalizedFeedItem[] {
  if (!Array.isArray(products) || products.length === 0) return []
  const excludedIds = new Set<number>()
  if (typeof params.product_id === 'number') excludedIds.add(params.product_id)
  if (Array.isArray(params.cart_product_ids)) {
    params.cart_product_ids.forEach((id) => excludedIds.add(id))
  }

  return products
    .filter((p) => p && !excludedIds.has(p.id) && isProductAvailableForClient(p))
    .slice(0, limit)
    .map((product) => {
      const bp = Number(product.base_price) || 0
      const pp = Number((product as any).promo_price) || 0
      const hasPromo = pp > 0 && pp < bp
      return {
        product,
        strategy: hasPromo ? 'promo' : 'trending',
        badge: hasPromo ? 'En promo pour vous' : 'Tendance',
        reason: hasPromo ? 'Offre active' : 'Populaire sur BuyMore',
        score: 0,
      }
    })
}

function buildFallbackFeed(
  params: GetPersonalizationFeedParams,
  signals: VisitorSignals,
  limit: number,
): PersonalizedFeedResponse {
  const localOrder = computeLocalSectionOrder(signals)
  const fallbackItems = buildFallbackItems(params.fallbackProducts, params, limit)
  return {
    mode: 'cold_start',
    title: DEFAULT_TITLES[params.context].cold_start,
    section_order: localOrder,
    items: fallbackItems,
    fromFallback: true,
  }
}

function unwrapFeedPayload(raw: any): any {
  if (!raw || typeof raw !== 'object') return null
  if (
    raw.data &&
    typeof raw.data === 'object' &&
    !Array.isArray(raw.data) &&
    ('items' in raw.data || 'mode' in raw.data || 'section_order' in raw.data)
  ) {
    return raw.data
  }
  return raw
}

export const personalizationService = {
  /**
   * Fetch personalized recommendations feed for both anonymous and logged-in visitors.
   * Never throws and cleanly falls back to local ordering + optional fallback products.
   */
  async getFeed(params: GetPersonalizationFeedParams): Promise<PersonalizedFeedResponse> {
    const limit = typeof params.limit === 'number' && params.limit > 0 ? params.limit : 10
    const signals = params.signals || getVisitorSignals()
    const visitorId =
      params.visitor_id ||
      (typeof analytics?.getVisitorId === 'function' ? analytics.getVisitorId() : 'anonymous')

    const requestBody: Record<string, any> = {
      context: params.context,
      visitor_id: visitorId,
      limit,
      signals,
    }
    if (typeof params.product_id === 'number') {
      requestBody.product_id = params.product_id
    }
    if (Array.isArray(params.cart_product_ids) && params.cart_product_ids.length > 0) {
      requestBody.cart_product_ids = params.cart_product_ids
    }

    try {
      const response = await apiClient.post<any>(
        '/api/analytics/recommendations/feed',
        requestBody,
      )

      if (response.error || !response.data) {
        return buildFallbackFeed(params, signals, limit)
      }

      const payload = unwrapFeedPayload(response.data)
      if (!payload || typeof payload !== 'object') {
        return buildFallbackFeed(params, signals, limit)
      }

      const mode: PersonalizationMode =
        payload.mode === 'personalized' ? 'personalized' : 'cold_start'

      const rawSectionOrder = Array.isArray(payload.section_order) && payload.section_order.length > 0
        ? normalizeSectionOrder(payload.section_order)
        : computeLocalSectionOrder(signals)

      const excludedIds = new Set<number>()
      if (typeof params.product_id === 'number') excludedIds.add(params.product_id)
      if (Array.isArray(params.cart_product_ids)) {
        params.cart_product_ids.forEach((id) => excludedIds.add(id))
      }

      const rawItems = Array.isArray(payload.items) ? payload.items : []
      const normalizedItems: PersonalizedFeedItem[] = rawItems
        .map((entry: any) => {
          const product = entry?.product || (entry?.id ? entry : null)
          if (!product || typeof product !== 'object') return null
          return {
            product: product as Product,
            strategy: typeof entry?.strategy === 'string' ? entry.strategy : undefined,
            badge: resolveFeedBadge({
              product: product as Product,
              strategy: entry?.strategy,
              badge: entry?.badge,
            }),
            reason: typeof entry?.reason === 'string' ? entry.reason : undefined,
            score: typeof entry?.score === 'number' ? entry.score : undefined,
          }
        })
        .filter((entry: PersonalizedFeedItem | null): entry is PersonalizedFeedItem =>
          Boolean(
            entry &&
              entry.product &&
              !excludedIds.has(entry.product.id) &&
              isProductAvailableForClient(entry.product),
          ),
        )
        .slice(0, limit)

      const finalItems =
        normalizedItems.length > 0
          ? normalizedItems
          : buildFallbackItems(params.fallbackProducts, params, limit)

      const title =
        typeof payload.title === 'string' && payload.title.trim()
          ? payload.title.trim()
          : DEFAULT_TITLES[params.context][mode]

      return {
        mode,
        title,
        section_order: rawSectionOrder,
        items: finalItems,
        fromFallback: normalizedItems.length === 0,
      }
    } catch {
      return buildFallbackFeed(params, signals, limit)
    }
  },
}

export default personalizationService
