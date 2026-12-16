/**
 * Service pour gérer le contenu dynamique de la page d'accueil
 */

import { apiClient } from './apiClient';
import { isProductAvailableForClient } from './productsService';

export const SYSTEM_SECTION_SLUGS = ['top_ventes', 'flash_deals', 'populaires'] as const;
export type SystemSectionSlug = (typeof SYSTEM_SECTION_SLUGS)[number];
export type FeaturedProductSection = string;

// Types
export interface HeroSlider {
  id?: number;
  title: string;
  subtitle: string;
  description?: string;
  bg_color: string;
  image_url: string;
  image_position?: string;
  cta_text: string;
  cta_link: string;
  position: number;
  is_active: boolean;
}

export interface PromoBanner {
  id?: number;
  title: string;
  subtitle: string;
  discount?: string;
  bg_color: string;
  image_url: string;
  image_position?: string;
  link?: string;
  position: number;
  is_active: boolean;
}

export interface FeaturedProduct {
  id?: number;
  product_id: number;
  section: FeaturedProductSection;
  position: number;
  is_active: boolean;
  product?: {
    id: number;
    name: string;
    slug: string;
    base_price: string;
    promo_price?: string;
    promo_start_date?: string | null;
    promo_end_date?: string | null;
    stock: number;
    is_active?: boolean;
    is_in_stock?: boolean;
    track_inventory?: boolean;
    store?: { id?: number; name: string } | null;
    shop?: { id?: number; name: string } | null;
    category?: { id?: number; name: string; slug?: string } | null;
    variants?: any[];
    media?: { id: number; image_url?: string; file?: string; is_primary?: boolean }[];
    images?: { id: number; image_url?: string; file?: string; is_primary?: boolean }[];
  };
}

export interface DynamicHomepageSection {
  id?: number;
  slug: string;
  title: string;
  subtitle?: string | null;
  emoji?: string | null;
  badge_text?: string | null;
  bg_color: string;
  accent_color: string;
  position: number;
  is_active: boolean;
  is_system?: boolean;
  show_on_web: boolean;
  show_on_mobile: boolean;
  starts_at?: string | null;
  ends_at?: string | null;
  products?: FeaturedProduct[];
  created_at?: string;
  updated_at?: string;
}

export interface DynamicHomepageSectionInput {
  title: string;
  slug?: string;
  subtitle?: string | null;
  emoji?: string | null;
  badge_text?: string | null;
  bg_color: string;
  accent_color: string;
  position?: number;
  is_active: boolean;
  show_on_web: boolean;
  show_on_mobile: boolean;
  starts_at?: string | null;
  ends_at?: string | null;
}

export interface HomepageContent {
  sliders: HeroSlider[];
  banners: PromoBanner[];
  featuredProducts: Record<string, FeaturedProduct[] | undefined> & {
    top_ventes?: FeaturedProduct[];
    flash_deals?: FeaturedProduct[];
    populaires?: FeaturedProduct[];
    noel?: FeaturedProduct[];
  };
  sections?: DynamicHomepageSection[];
}

export interface PublicSectionResponse {
  section: DynamicHomepageSection;
  products: FeaturedProduct[];
}

/**
 * Sections par défaut utilisées en fallback si l'endpoint /api/homepage/admin/sections
 * n'est pas encore disponible côté API.
 */
export const DEFAULT_HOMEPAGE_SECTIONS: DynamicHomepageSection[] = [
  {
    id: -1,
    slug: 'top_ventes',
    title: 'Top Ventes',
    subtitle: 'Les meilleures ventes BuyMore',
    emoji: '🔥',
    badge_text: 'Top Ventes',
    bg_color: '#0f4c2b',
    accent_color: '#e8d20c',
    position: 1,
    is_active: true,
    is_system: true,
    show_on_web: true,
    show_on_mobile: true,
  },
  {
    id: -2,
    slug: 'flash_deals',
    title: 'Flash Deals',
    subtitle: 'Offres limitées du moment',
    emoji: '⚡',
    badge_text: 'Flash',
    bg_color: '#dc2626',
    accent_color: '#fde047',
    position: 2,
    is_active: true,
    is_system: true,
    show_on_web: true,
    show_on_mobile: true,
  },
  {
    id: -3,
    slug: 'populaires',
    title: 'Populaires',
    subtitle: 'Les coups de cœur des clients',
    emoji: '⭐',
    badge_text: 'Populaire',
    bg_color: '#1d4ed8',
    accent_color: '#facc15',
    position: 3,
    is_active: true,
    is_system: true,
    show_on_web: true,
    show_on_mobile: true,
  },
  {
    id: -4,
    slug: 'noel',
    title: 'Spécial Noël',
    subtitle: 'Nos meilleures idées cadeaux choisies pour célébrer les fêtes de fin d’année',
    emoji: '🎄',
    badge_text: 'Sélection Fêtes',
    bg_color: '#7f1119',
    accent_color: '#f4d35e',
    position: 4,
    is_active: true,
    is_system: false,
    show_on_web: true,
    show_on_mobile: true,
  },
];

/**
 * Normalise une couleur hexadécimale (avec fallback sûr).
 */
export function normalizeHexColor(value: string | null | undefined, fallback: string): string {
  if (!value || typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed) || /^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

/**
 * Calcule une couleur de texte lisible (#111827 ou #ffffff) pour un fond hex donné.
 */
export function getReadableTextColor(hexColor?: string | null): '#111827' | '#ffffff' {
  const hex = normalizeHexColor(hexColor, '#0f4c2b').slice(1);
  const fullHex = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
  const r = parseInt(fullHex.slice(0, 2), 16);
  const g = parseInt(fullHex.slice(2, 4), 16);
  const b = parseInt(fullHex.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#111827' : '#ffffff';
}

/**
 * Assombrit ou éclaircit une couleur hexadécimale pour composer un dégradé harmonieux.
 */
export function shiftHexColor(hexColor: string | null | undefined, amount: number): string {
  const hex = normalizeHexColor(hexColor, '#0f4c2b').slice(1);
  const fullHex = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp(parseInt(fullHex.slice(0, 2), 16) + amount);
  const g = clamp(parseInt(fullHex.slice(2, 4), 16) + amount);
  const b = clamp(parseInt(fullHex.slice(4, 6), 16) + amount);
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Extrait les produits actifs et disponibles côté client d'une liste de produits vedettes,
 * triés par position croissante et dédupliqués par product.id.
 * Accepte aussi des produits déjà dépliés (compatibilité API).
 */
export function getActiveFeaturedProducts(
  items?: (FeaturedProduct | NonNullable<FeaturedProduct['product']>)[] | null
): NonNullable<FeaturedProduct['product']>[] {
  if (!Array.isArray(items) || items.length === 0) return [];

  const sorted = [...items].sort((a: any, b: any) => (a?.position ?? 0) - (b?.position ?? 0));
  const seen = new Set<number>();
  const result: NonNullable<FeaturedProduct['product']>[] = [];

  for (const rawItem of sorted as any[]) {
    if (!rawItem) continue;
    const isWrapped = 'product' in rawItem || 'product_id' in rawItem;
    if (isWrapped && rawItem.is_active === false) continue;

    const product = isWrapped ? rawItem.product : rawItem;
    if (!product || typeof product.id !== 'number') continue;
    if (!isProductAvailableForClient(product)) continue;
    if (seen.has(product.id)) continue;
    seen.add(product.id);
    result.push(product);
  }

  return result;
}

export const homepageService = {
  // ==================== PUBLIC ====================

  /**
   * Récupérer tout le contenu de la page d'accueil
   */
  async getHomepageContent(
    platform: 'web' | 'mobile' = 'web'
  ): Promise<{ data: HomepageContent | null; error?: string }> {
    const response = await apiClient.get<HomepageContent>(
      `/api/homepage/content?platform=${encodeURIComponent(platform)}`
    );
    return { ...response, data: response.data ?? null, error: response.error };
  },

  /**
   * Récupérer une section dynamique publique et ses produits par slug
   */
  async getPublicSectionBySlug(
    slug: string,
    platform: 'web' | 'mobile' = 'web'
  ): Promise<{ data: PublicSectionResponse | null; error?: string }> {
    const response = await apiClient.get<PublicSectionResponse>(
      `/api/homepage/sections/${encodeURIComponent(slug)}?platform=${encodeURIComponent(platform)}`
    );
    return { ...response, data: response.data ?? null, error: response.error };
  },

  // ==================== ADMIN - SECTIONS DYNAMIQUES ====================

  /**
   * Récupérer toutes les sections de la page d'accueil (admin)
   */
  async getSections(): Promise<{ data: DynamicHomepageSection[] | null; error?: string }> {
    const response = await apiClient.get<DynamicHomepageSection[]>('/api/homepage/admin/sections');
    return { ...response, data: response.data ?? null, error: response.error };
  },

  /**
   * Créer une nouvelle section dynamique
   */
  async createSection(
    section: DynamicHomepageSectionInput
  ): Promise<{ data: DynamicHomepageSection | null; error?: string }> {
    const response = await apiClient.post<DynamicHomepageSection>('/api/homepage/admin/sections', section);
    return { ...response, data: response.data ?? null, error: response.error };
  },

  /**
   * Mettre à jour une section dynamique
   */
  async updateSection(
    id: number,
    section: Partial<DynamicHomepageSectionInput>
  ): Promise<{ data: DynamicHomepageSection | null; error?: string }> {
    const response = await apiClient.put<DynamicHomepageSection>(`/api/homepage/admin/sections/${id}`, section);
    return { ...response, data: response.data ?? null, error: response.error };
  },

  /**
   * Supprimer une section dynamique (refusé pour is_system=true côté API)
   */
  async deleteSection(id: number): Promise<{ error?: string }> {
    const response = await apiClient.delete(`/api/homepage/admin/sections/${id}`);
    return { ...response, error: response.error };
  },

  /**
   * Réordonner les sections dynamiques
   */
  async reorderSections(orderedIds: number[]): Promise<{ error?: string }> {
    const response = await apiClient.post('/api/homepage/admin/sections/reorder', { orderedIds });
    return { ...response, error: response.error };
  },

  // ==================== ADMIN - SLIDERS ====================

  /**
   * Récupérer tous les sliders (admin)
   */
  async getSliders(includeInactive = true): Promise<{ data: HeroSlider[] | null; error?: string }> {
    const response = await apiClient.get<HeroSlider[]>(`/api/homepage/admin/sliders?include_inactive=${includeInactive}`);
    return { ...response, data: response.data ?? null };
  },

  /**
   * Créer un slider
   */
  async createSlider(slider: Omit<HeroSlider, 'id'>): Promise<{ data: HeroSlider | null; error?: string }> {
    const response = await apiClient.post<HeroSlider>('/api/homepage/admin/sliders', slider);
    return { ...response, data: response.data ?? null };
  },

  /**
   * Mettre à jour un slider
   */
  async updateSlider(id: number, slider: Partial<HeroSlider>): Promise<{ data: HeroSlider | null; error?: string }> {
    const response = await apiClient.put<HeroSlider>(`/api/homepage/admin/sliders/${id}`, slider);
    return { ...response, data: response.data ?? null };
  },

  /**
   * Supprimer un slider
   */
  async deleteSlider(id: number): Promise<{ error?: string }> {
    return apiClient.delete(`/api/homepage/admin/sliders/${id}`);
  },

  /**
   * Upload image pour un slider
   */
  async uploadSliderImage(id: number, file: File): Promise<{ data: HeroSlider | null; error?: string }> {
    const response = await apiClient.upload<HeroSlider>(`/api/homepage/admin/sliders/${id}/upload`, file, 'image');
    return { ...response, data: response.data ?? null };
  },

  /**
   * Réordonner les sliders
   */
  async reorderSliders(orderedIds: number[]): Promise<{ error?: string }> {
    return apiClient.post('/api/homepage/admin/sliders/reorder', { orderedIds });
  },

  // ==================== ADMIN - BANNERS ====================

  /**
   * Récupérer toutes les bannières (admin)
   */
  async getBanners(includeInactive = true): Promise<{ data: PromoBanner[] | null; error?: string }> {
    const response = await apiClient.get<PromoBanner[]>(`/api/homepage/admin/banners?include_inactive=${includeInactive}`);
    return { ...response, data: response.data ?? null };
  },

  /**
   * Créer une bannière
   */
  async createBanner(banner: Omit<PromoBanner, 'id'>): Promise<{ data: PromoBanner | null; error?: string }> {
    const response = await apiClient.post<PromoBanner>('/api/homepage/admin/banners', banner);
    return { ...response, data: response.data ?? null };
  },

  /**
   * Mettre à jour une bannière
   */
  async updateBanner(id: number, banner: Partial<PromoBanner>): Promise<{ data: PromoBanner | null; error?: string }> {
    const response = await apiClient.put<PromoBanner>(`/api/homepage/admin/banners/${id}`, banner);
    return { ...response, data: response.data ?? null };
  },

  /**
   * Supprimer une bannière
   */
  async deleteBanner(id: number): Promise<{ error?: string }> {
    return apiClient.delete(`/api/homepage/admin/banners/${id}`);
  },

  /**
   * Upload image pour une bannière
   */
  async uploadBannerImage(id: number, file: File): Promise<{ data: PromoBanner | null; error?: string }> {
    const response = await apiClient.upload<PromoBanner>(`/api/homepage/admin/banners/${id}/upload`, file, 'image');
    return { ...response, data: response.data ?? null };
  },

  // ==================== ADMIN - FEATURED PRODUCTS ====================

  /**
   * Récupérer les produits mis en avant (admin)
   */
  async getFeaturedProducts(
    section?: FeaturedProductSection,
    includeInactive = true
  ): Promise<{ data: FeaturedProduct[] | null; error?: string }> {
    let url = `/api/homepage/admin/featured?include_inactive=${includeInactive}`;
    if (section) url += `&section=${encodeURIComponent(section)}`;
    const response = await apiClient.get<FeaturedProduct[]>(url);
    return { ...response, data: response.data ?? null, error: response.error };
  },

  /**
   * Ajouter un produit en vedette
   */
  async addFeaturedProduct(
    productId: number,
    section: FeaturedProductSection,
    position?: number
  ): Promise<{ data: FeaturedProduct | null; error?: string }> {
    const response = await apiClient.post<FeaturedProduct>('/api/homepage/admin/featured', {
      product_id: productId,
      section,
      position
    });
    return { ...response, data: response.data ?? null, error: response.error };
  },

  /**
   * Mettre à jour un produit en vedette
   */
  async updateFeaturedProduct(
    id: number,
    data: Partial<FeaturedProduct>
  ): Promise<{ data: FeaturedProduct | null; error?: string }> {
    const response = await apiClient.put<FeaturedProduct>(`/api/homepage/admin/featured/${id}`, data);
    return { ...response, data: response.data ?? null, error: response.error };
  },

  /**
   * Retirer un produit des vedettes
   */
  async removeFeaturedProduct(id: number): Promise<{ error?: string }> {
    const response = await apiClient.delete(`/api/homepage/admin/featured/${id}`);
    return { ...response, error: response.error };
  },

  /**
   * Alias de removeFeaturedProduct
   */
  async deleteFeaturedProduct(id: number): Promise<{ error?: string }> {
    return this.removeFeaturedProduct(id);
  },

  /**
   * Réordonner les produits en vedette
   */
  async reorderFeaturedProducts(
    section: FeaturedProductSection,
    orderedIds: number[]
  ): Promise<{ error?: string }> {
    const response = await apiClient.post('/api/homepage/admin/featured/reorder', {
      section,
      orderedIds,
    });
    return { ...response, error: response.error };
  },
};
