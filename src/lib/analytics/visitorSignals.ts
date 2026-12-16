/**
 * Visitor Signals Collector for BuyMore Personalization
 * Stores lightweight behavioral signals in localStorage for both anonymous
 * and authenticated visitors, and computes instant local section ordering.
 */

export const VISITOR_SIGNALS_STORAGE_KEY = 'buymore_visitor_signals'

export const DEFAULT_HOME_SECTION_ORDER = [
  'hommes',
  'femmes',
  'electronique',
  'alimentation',
  'beaute',
  'cuisine',
] as const

export type HomeSectionKey = (typeof DEFAULT_HOME_SECTION_ORDER)[number]

export const SIGNAL_LIMITS = {
  viewed: 20,
  categories: 12,
  shops: 10,
  searches: 8,
} as const

// Half-life for time decay in milliseconds (7 days)
const DECAY_HALF_LIFE_MS = 7 * 24 * 60 * 60 * 1000
// Ignore signals older than 60 days for section scoring
const MAX_SIGNAL_AGE_MS = 60 * 24 * 60 * 60 * 1000

export interface ViewedProductSignal {
  product_id: number
  category_id?: number
  category_slug?: string
  category_name?: string
  store_id?: number
  ts: number
}

export interface CategorySignal {
  slug: string
  name?: string
  category_id?: number
  count: number
  ts: number
}

export interface ShopSignal {
  shop_id: number
  slug?: string
  name?: string
  ts: number
}

export interface SearchSignal {
  query: string
  category_slug?: string
  ts: number
}

export interface VisitorSignals {
  viewed: ViewedProductSignal[]
  categories: CategorySignal[]
  shops: ShopSignal[]
  searches: SearchSignal[]
}

export interface RecordProductViewInput {
  product_id?: number
  productId?: number
  category_id?: number
  categoryId?: number
  category_slug?: string
  categorySlug?: string
  category_name?: string
  categoryName?: string
  store_id?: number
  storeId?: number
  ts?: number
}

const EMPTY_SIGNALS: VisitorSignals = {
  viewed: [],
  categories: [],
  shops: [],
  searches: [],
}

function safeReadRaw(): string | null {
  try {
    return typeof localStorage !== 'undefined'
      ? localStorage.getItem(VISITOR_SIGNALS_STORAGE_KEY)
      : null
  } catch {
    return null
  }
}

function safeWriteSignals(signals: VisitorSignals): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(VISITOR_SIGNALS_STORAGE_KEY, JSON.stringify(signals))
    }
  } catch {
    // Ignore quota / private browsing errors
  }
}

function normalizeText(value?: string | null): string {
  if (!value) return ''
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

function isPositiveFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}

export function getVisitorSignals(): VisitorSignals {
  const raw = safeReadRaw()
  if (!raw) {
    return { viewed: [], categories: [], shops: [], searches: [] }
  }

  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') {
      return { viewed: [], categories: [], shops: [], searches: [] }
    }

    const viewed: ViewedProductSignal[] = Array.isArray(parsed.viewed)
      ? parsed.viewed
          .filter((item: any) => item && isPositiveFiniteNumber(Number(item.product_id)))
          .map((item: any) => ({
            product_id: Number(item.product_id),
            ...(isPositiveFiniteNumber(Number(item.category_id))
              ? { category_id: Number(item.category_id) }
              : {}),
            ...(typeof item.category_slug === 'string' && item.category_slug.trim()
              ? { category_slug: item.category_slug.trim() }
              : {}),
            ...(typeof item.category_name === 'string' && item.category_name.trim()
              ? { category_name: item.category_name.trim() }
              : {}),
            ...(isPositiveFiniteNumber(Number(item.store_id))
              ? { store_id: Number(item.store_id) }
              : {}),
            ts: isPositiveFiniteNumber(Number(item.ts)) ? Number(item.ts) : Date.now(),
          }))
          .slice(0, SIGNAL_LIMITS.viewed)
      : []

    const categories: CategorySignal[] = Array.isArray(parsed.categories)
      ? parsed.categories
          .filter((item: any) => item && typeof item.slug === 'string' && item.slug.trim())
          .map((item: any) => ({
            slug: item.slug.trim(),
            ...(typeof item.name === 'string' && item.name.trim() ? { name: item.name.trim() } : {}),
            ...(isPositiveFiniteNumber(Number(item.category_id))
              ? { category_id: Number(item.category_id) }
              : {}),
            count: isPositiveFiniteNumber(Number(item.count)) ? Number(item.count) : 1,
            ts: isPositiveFiniteNumber(Number(item.ts)) ? Number(item.ts) : Date.now(),
          }))
          .slice(0, SIGNAL_LIMITS.categories)
      : []

    const shops: ShopSignal[] = Array.isArray(parsed.shops)
      ? parsed.shops
          .filter((item: any) => item && isPositiveFiniteNumber(Number(item.shop_id)))
          .map((item: any) => ({
            shop_id: Number(item.shop_id),
            ...(typeof item.slug === 'string' && item.slug.trim() ? { slug: item.slug.trim() } : {}),
            ...(typeof item.name === 'string' && item.name.trim() ? { name: item.name.trim() } : {}),
            ts: isPositiveFiniteNumber(Number(item.ts)) ? Number(item.ts) : Date.now(),
          }))
          .slice(0, SIGNAL_LIMITS.shops)
      : []

    const searches: SearchSignal[] = Array.isArray(parsed.searches)
      ? parsed.searches
          .filter((item: any) => item && typeof item.query === 'string' && item.query.trim())
          .map((item: any) => ({
            query: item.query.trim(),
            ...(typeof item.category_slug === 'string' && item.category_slug.trim()
              ? { category_slug: item.category_slug.trim() }
              : {}),
            ts: isPositiveFiniteNumber(Number(item.ts)) ? Number(item.ts) : Date.now(),
          }))
          .slice(0, SIGNAL_LIMITS.searches)
      : []

    return { viewed, categories, shops, searches }
  } catch {
    return { ...EMPTY_SIGNALS, viewed: [], categories: [], shops: [], searches: [] }
  }
}

export function clearVisitorSignals(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(VISITOR_SIGNALS_STORAGE_KEY)
    }
  } catch {
    // Ignore
  }
}

export function recordProductView(
  input: number | RecordProductViewInput,
  extra?: Omit<RecordProductViewInput, 'product_id' | 'productId'>,
): VisitorSignals {
  const payload: RecordProductViewInput =
    typeof input === 'number' ? { product_id: input, ...(extra || {}) } : input

  const productId = Number(payload.product_id ?? payload.productId)
  const signals = getVisitorSignals()
  if (!isPositiveFiniteNumber(productId)) {
    return signals
  }

  const categoryId = Number(payload.category_id ?? payload.categoryId)
  const storeId = Number(payload.store_id ?? payload.storeId)
  const categorySlug = (payload.category_slug ?? payload.categorySlug)?.trim()
  const categoryName = (payload.category_name ?? payload.categoryName)?.trim()
  const ts = isPositiveFiniteNumber(payload.ts) ? payload.ts : Date.now()

  const existing = signals.viewed.find((item) => item.product_id === productId)
  const entry: ViewedProductSignal = {
    product_id: productId,
    ...(isPositiveFiniteNumber(categoryId)
      ? { category_id: categoryId }
      : existing?.category_id
        ? { category_id: existing.category_id }
        : {}),
    ...(categorySlug
      ? { category_slug: categorySlug }
      : existing?.category_slug
        ? { category_slug: existing.category_slug }
        : {}),
    ...(categoryName
      ? { category_name: categoryName }
      : existing?.category_name
        ? { category_name: existing.category_name }
        : {}),
    ...(isPositiveFiniteNumber(storeId)
      ? { store_id: storeId }
      : existing?.store_id
        ? { store_id: existing.store_id }
        : {}),
    ts,
  }

  const updated: VisitorSignals = {
    ...signals,
    viewed: [entry, ...signals.viewed.filter((item) => item.product_id !== productId)].slice(
      0,
      SIGNAL_LIMITS.viewed,
    ),
  }

  safeWriteSignals(updated)
  return updated
}

export function recordCategoryView(
  slug: string,
  name?: string,
  categoryId?: number,
  ts: number = Date.now(),
): VisitorSignals {
  const trimmedSlug = (slug || '').trim()
  const signals = getVisitorSignals()
  if (!trimmedSlug) {
    return signals
  }

  const normalizedSlug = normalizeText(trimmedSlug)
  const existing = signals.categories.find(
    (item) => normalizeText(item.slug) === normalizedSlug,
  )

  const entry: CategorySignal = {
    slug: trimmedSlug,
    ...(name?.trim() ? { name: name.trim() } : existing?.name ? { name: existing.name } : {}),
    ...(isPositiveFiniteNumber(categoryId)
      ? { category_id: categoryId }
      : existing?.category_id
        ? { category_id: existing.category_id }
        : {}),
    count: (existing?.count || 0) + 1,
    ts: isPositiveFiniteNumber(ts) ? ts : Date.now(),
  }

  const updated: VisitorSignals = {
    ...signals,
    categories: [
      entry,
      ...signals.categories.filter((item) => normalizeText(item.slug) !== normalizedSlug),
    ].slice(0, SIGNAL_LIMITS.categories),
  }

  safeWriteSignals(updated)
  return updated
}

export function recordShopView(
  shopId: number,
  slug?: string,
  name?: string,
  ts: number = Date.now(),
): VisitorSignals {
  const numericId = Number(shopId)
  const signals = getVisitorSignals()
  if (!isPositiveFiniteNumber(numericId)) {
    return signals
  }

  const existing = signals.shops.find((item) => item.shop_id === numericId)
  const entry: ShopSignal = {
    shop_id: numericId,
    ...(slug?.trim() ? { slug: slug.trim() } : existing?.slug ? { slug: existing.slug } : {}),
    ...(name?.trim() ? { name: name.trim() } : existing?.name ? { name: existing.name } : {}),
    ts: isPositiveFiniteNumber(ts) ? ts : Date.now(),
  }

  const updated: VisitorSignals = {
    ...signals,
    shops: [entry, ...signals.shops.filter((item) => item.shop_id !== numericId)].slice(
      0,
      SIGNAL_LIMITS.shops,
    ),
  }

  safeWriteSignals(updated)
  return updated
}

export function recordSearch(
  query: string,
  categorySlug?: string,
  ts: number = Date.now(),
): VisitorSignals {
  const trimmed = (query || '').trim()
  const signals = getVisitorSignals()
  if (!trimmed) {
    return signals
  }

  const normalizedQuery = normalizeText(trimmed)
  const entry: SearchSignal = {
    query: trimmed,
    ...(categorySlug?.trim() ? { category_slug: categorySlug.trim() } : {}),
    ts: isPositiveFiniteNumber(ts) ? ts : Date.now(),
  }

  const updated: VisitorSignals = {
    ...signals,
    searches: [
      entry,
      ...signals.searches.filter((item) => normalizeText(item.query) !== normalizedQuery),
    ].slice(0, SIGNAL_LIMITS.searches),
  }

  safeWriteSignals(updated)
  return updated
}

// === Local Section Ordering ===

const CATEGORY_ID_TO_SECTION: Record<number, HomeSectionKey> = {
  // Électronique
  1: 'electronique',
  // Beauté & Santé
  4: 'beaute',
  21: 'beaute',
  4708: 'beaute',
  4709: 'beaute',
  4743: 'beaute',
  // Alimentation
  6: 'alimentation',
  26: 'alimentation',
  4710: 'alimentation',
  4711: 'alimentation',
  4712: 'alimentation',
  4723: 'alimentation',
  4725: 'alimentation',
  4727: 'alimentation',
  // Cuisine & Électroménager
  3: 'cuisine',
  2052: 'cuisine',
  4705: 'cuisine',
  4715: 'cuisine',
  4732: 'cuisine',
  4734: 'cuisine',
  4736: 'cuisine',
  4737: 'cuisine',
  4738: 'cuisine',
  4739: 'cuisine',
  4740: 'cuisine',
}

const SECTION_KEYWORDS: Record<HomeSectionKey, string[]> = {
  hommes: [
    'homme',
    'hommes',
    'mode-homme',
    'masculin',
    'costume',
    'chemise homme',
    'pantalon homme',
    'boubou homme',
    'mens',
  ],
  femmes: [
    'femme',
    'femmes',
    'mode-femme',
    'feminin',
    'robe',
    'jupe',
    'sac a main',
    'bijou',
    'lingerie',
    'talon',
    'womens',
  ],
  electronique: [
    'electronique',
    'smartphone',
    'telephone',
    'iphone',
    'samsung',
    'ordinateur',
    'laptop',
    'pc',
    'tablette',
    'audio',
    'casque',
    'ecouteur',
    'tv',
    'ecran',
    'console',
    'jeux-video',
    'photo',
    'tech',
    'high-tech',
  ],
  alimentation: [
    'alimentation',
    'alimentaire',
    'epicerie',
    'boisson',
    'fruit',
    'legume',
    'frais',
    'surgele',
    'snack',
    'cafe',
    'the',
    'lait',
    'viande',
    'poisson',
    'riz',
    'huile',
    'biscuit',
    'jus',
  ],
  beaute: [
    'beaute',
    'sante',
    'parfum',
    'maquillage',
    'soin',
    'soins',
    'cheveu',
    'cheveux',
    'visage',
    'corps',
    'cosmetique',
    'hygiene',
    'creme',
    'serum',
  ],
  cuisine: [
    'cuisine',
    'culinaire',
    'ustensile',
    'electromenager',
    'marmite',
    'poele',
    'mixeur',
    'blender',
    'vaisselle',
    'assiette',
    'tasse',
    'mug',
    'cuisson',
    'friteuse',
    'four',
  ],
}

export function resolveSectionFromSignal(input: {
  categoryId?: number
  slug?: string
  name?: string
  query?: string
}): HomeSectionKey | null {
  if (isPositiveFiniteNumber(input.categoryId) && CATEGORY_ID_TO_SECTION[input.categoryId]) {
    return CATEGORY_ID_TO_SECTION[input.categoryId]
  }

  const haystack = normalizeText(
    [input.slug, input.name, input.query].filter(Boolean).join(' '),
  )
  if (!haystack) return null

  for (const section of DEFAULT_HOME_SECTION_ORDER) {
    const keywords = SECTION_KEYWORDS[section]
    if (keywords.some((kw) => haystack.includes(kw))) {
      return section
    }
  }

  return null
}

function decayWeight(ts: number, now: number): number {
  const age = Math.max(0, now - ts)
  if (age > MAX_SIGNAL_AGE_MS) return 0
  return Math.pow(0.5, age / DECAY_HALF_LIFE_MS)
}

/**
 * Computes an instant local ordering of the 6 home sections based on
 * visitor behavioral signals with exponential recency decay.
 * Preserves the default order when there are no signals or on ties.
 */
export function computeLocalSectionOrder(
  signals: VisitorSignals = getVisitorSignals(),
  now: number = Date.now(),
): HomeSectionKey[] {
  const scores: Record<HomeSectionKey, number> = {
    hommes: 0,
    femmes: 0,
    electronique: 0,
    alimentation: 0,
    beaute: 0,
    cuisine: 0,
  }

  for (const cat of signals.categories || []) {
    const section = resolveSectionFromSignal({
      categoryId: cat.category_id,
      slug: cat.slug,
      name: cat.name,
    })
    if (!section) continue
    const boost = 1 + Math.min(Math.max(0, (cat.count || 1) - 1) * 0.5, 2)
    scores[section] += 3.0 * boost * decayWeight(cat.ts, now)
  }

  for (const item of signals.viewed || []) {
    const section = resolveSectionFromSignal({
      categoryId: item.category_id,
      slug: item.category_slug,
      name: item.category_name,
    })
    if (!section) continue
    scores[section] += 2.0 * decayWeight(item.ts, now)
  }

  for (const search of signals.searches || []) {
    const section = resolveSectionFromSignal({
      slug: search.category_slug,
      query: search.query,
    })
    if (!section) continue
    scores[section] += 1.5 * decayWeight(search.ts, now)
  }

  return [...DEFAULT_HOME_SECTION_ORDER].sort((a, b) => {
    const diff = scores[b] - scores[a]
    if (Math.abs(diff) > 1e-6) return diff
    return DEFAULT_HOME_SECTION_ORDER.indexOf(a) - DEFAULT_HOME_SECTION_ORDER.indexOf(b)
  })
}

export function normalizeSectionOrder(order?: string[] | null): HomeSectionKey[] {
  const validSet = new Set<string>(DEFAULT_HOME_SECTION_ORDER)
  const seen = new Set<HomeSectionKey>()
  const result: HomeSectionKey[] = []

  if (Array.isArray(order)) {
    for (const key of order) {
      const normalized = normalizeText(key)
      if (validSet.has(normalized) && !seen.has(normalized as HomeSectionKey)) {
        seen.add(normalized as HomeSectionKey)
        result.push(normalized as HomeSectionKey)
      }
    }
  }

  for (const fallback of DEFAULT_HOME_SECTION_ORDER) {
    if (!seen.has(fallback)) {
      seen.add(fallback)
      result.push(fallback)
    }
  }

  return result
}
