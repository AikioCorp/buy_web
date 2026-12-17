/**
 * Service de gestion des produits
 */

import { apiClient } from './apiClient';
import productCacheService from '../../services/productCache.service';

export interface DeleteProductResult {
  deleted?: boolean;
  archived?: boolean;
  message?: string;
  product?: Product;
}

/**
 * Vérifie si un produit est disponible côté client (actif).
 */
export function isProductAvailableForClient(
  product?: Pick<Product, 'is_active'> | null
): boolean {
  return Boolean(product) && product?.is_active !== false;
}

/**
 * Vérifie si un produit est en rupture de stock (stock <= 0 ou is_in_stock === false).
 */
export function isProductOutOfStock(
  product?: Pick<Product, 'stock' | 'is_in_stock' | 'track_inventory' | 'variants'> | null
): boolean {
  if (!product) return true;
  if (product.is_in_stock === false) return true;

  if (product.stock !== undefined && product.stock !== null) {
    const stockNum = Number(product.stock);
    if (Number.isFinite(stockNum) && stockNum <= 0) {
      return true;
    }
  }

  if (Array.isArray(product.variants) && product.variants.length > 0) {
    const hasAvailableVariant = product.variants.some(
      (v) => v.is_active !== false && Number(v.stock ?? 0) > 0
    );
    if (!hasAvailableVariant) {
      return true;
    }
  }

  return false;
}

/**
 * Parse un entier positif ou nul sans jamais transformer 0 en fallback.
 */
export function parseNonNegativeInt(value: unknown, fallback = 0): number {
  if (value === '' || value === null || value === undefined) return fallback;
  const parsed = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(0, Math.floor(parsed));
}

/**
 * Normalise une date promo (datetime-local ou ISO) vers ISO 8601 ou null.
 */
export function sanitizePromoDate(value?: string | null): string | null {
  if (!value || !String(value).trim()) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

/**
 * Nettoie un payload produit avant envoi à l'API (évite NaN, "", undefined qui empêchent d'effacer un champ, etc.).
 */
export function sanitizeProductPayload<T extends Partial<CreateProductData>>(data: T): T {
  const payload: Record<string, any> = {};

  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined) {
      payload[key] = value;
    }
  }

  if (typeof payload.name === 'string') {
    payload.name = payload.name.trim();
  }
  if (typeof payload.slug === 'string') {
    payload.slug = payload.slug.trim();
  }
  if (typeof payload.sku === 'string') {
    payload.sku = payload.sku.trim() || null;
  }

  if ('base_price' in payload) {
    const num = Number(payload.base_price);
    if (Number.isFinite(num) && num > 0) {
      payload.base_price = String(num);
    }
  }

  if ('promo_price' in payload) {
    if (payload.promo_price === '' || payload.promo_price === null) {
      payload.promo_price = null;
    } else {
      const num = Number(payload.promo_price);
      payload.promo_price = Number.isFinite(num) && num > 0 ? String(num) : null;
    }
  }

  if ('promo_start_date' in payload) {
    payload.promo_start_date = sanitizePromoDate(payload.promo_start_date);
  }
  if ('promo_end_date' in payload) {
    payload.promo_end_date = sanitizePromoDate(payload.promo_end_date);
  }

  if ('stock' in payload) {
    const stockVal = parseNonNegativeInt(payload.stock, 0);
    payload.stock = stockVal;
    if (stockVal === 0 && payload.track_inventory === undefined) {
      payload.track_inventory = true;
    }
  }

  if ('low_stock_threshold' in payload) {
    payload.low_stock_threshold = parseNonNegativeInt(payload.low_stock_threshold, 10);
  }

  if ('category_ids' in payload) {
    if (Array.isArray(payload.category_ids)) {
      payload.category_ids = payload.category_ids
        .map((id: unknown) => Number(id))
        .filter((id: number) => Number.isInteger(id) && id > 0);
    } else {
      delete payload.category_ids;
    }
  }

  if ('category_id' in payload) {
    const catId = Number(payload.category_id);
    if (Number.isInteger(catId) && catId > 0) {
      payload.category_id = catId;
    } else {
      delete payload.category_id;
    }
  }

  if ('category' in payload) {
    const catId = Number(payload.category);
    if (Number.isInteger(catId) && catId > 0) {
      payload.category = catId;
      if (!payload.category_id) {
        payload.category_id = catId;
      }
    } else {
      delete payload.category;
    }
  }

  if ('store_id' in payload) {
    const storeId = Number(payload.store_id);
    if (Number.isInteger(storeId) && storeId > 0) {
      payload.store_id = storeId;
    } else {
      delete payload.store_id;
    }
  }

  if ('images_to_delete' in payload) {
    if (!Array.isArray(payload.images_to_delete) || payload.images_to_delete.length === 0) {
      delete payload.images_to_delete;
    }
  }

  return payload as T;
}

export interface Product {
  id: number;
  name: string;
  slug: string;
  description?: string;
  base_price: string;
  promo_price?: string;
  promo_start_date?: string;
  promo_end_date?: string;
  compare_at_price?: string;
  stock?: number;
  track_inventory?: boolean;
  low_stock_threshold?: number;
  is_active?: boolean;
  is_in_stock?: boolean;
  is_low_stock?: boolean;
  // SEO fields
  meta_title?: string;
  meta_description?: string;
  tags?: string[];
  category: Category;
  store: Store;
  shop?: Store;
  media: ProductMedia[];
  images?: ProductMedia[];
  options?: ProductOption[];
  variants?: ProductVariant[];
  features?: ProductFeature[];
  related_products?: Product[];
  average_rating?: number;
  total_reviews?: number;
  created_at?: string;
  updated_at?: string;
}

export interface ProductFeature {
  id: number;
  product_id: number;
  name: string;
  value: string;
  sort_order?: number;
}

export interface ProductOption {
  id: number;
  product_id: number;
  name: string;
  values: string[];
  sort_order?: number;
}

export interface ProductVariant {
  id: number;
  product_id: number;
  sku?: string;
  option_values: Record<string, string>;
  price_modifier: number;
  stock: number;
  image_url?: string;
  is_active: boolean;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  parent: number | null;
  children: Category[];
}

export interface Store {
  id: number;
  name: string;
  slug: string;
  description?: string;
  logo?: string | null;
  is_active?: boolean;
}

export interface ProductMedia {
  id?: number;
  file?: string;
  image_url?: string;
  media_type?: string;
  is_primary?: boolean;
}

export interface ProductsResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: Product[];
}

export interface CreateProductData {
  name: string;
  slug: string;
  description: string;
  base_price: string;
  promo_price?: string | null;
  promo_start_date?: string | null;
  promo_end_date?: string | null;
  category?: number;
  category_id?: number;
  category_ids?: number[];
  store_id?: number;
  stock?: number;
  track_inventory?: boolean;
  low_stock_threshold?: number;
  is_active?: boolean;
  sku?: string | null;
  // Product features
  delivery_time?: string;
  warranty_duration?: string;
  return_policy?: string;
  is_authentic?: boolean;
  // SEO fields
  meta_title?: string;
  meta_description?: string;
  tags?: string[];
  // Images to delete on update
  images_to_delete?: string[];
}

export const productsService = {
  /**
   * Récupérer la liste des produits avec pagination et filtres
   */
  async getProducts(params?: {
    page?: number;
    page_size?: number;
    limit?: number;
    offset?: number;
    category_id?: number;
    category_slug?: string;
    search?: string;
    store_id?: number;
    light?: boolean;
    is_on_promo?: boolean;
  }) {
    const queryParams = new URLSearchParams();

    if (params?.page) queryParams.append('page', params.page.toString());
    if (params?.page_size) queryParams.append('page_size', params.page_size.toString());
    if (params?.limit) queryParams.append('limit', params.limit.toString());
    if (params?.offset) queryParams.append('offset', params.offset.toString());
    if (params?.category_id) queryParams.append('category_id', params.category_id.toString());
    if (params?.category_slug) queryParams.append('category_slug', params.category_slug);
    if (params?.search) queryParams.append('search', params.search);
    if (params?.store_id) queryParams.append('store_id', params.store_id.toString());
    if (params?.light) queryParams.append('light', '1');
    if (params?.is_on_promo) queryParams.append('is_on_promo', 'true');

    const endpoint = `/api/products${queryParams.toString() ? `?${queryParams}` : ''}`;
    return apiClient.get<ProductsResponse>(endpoint);
  },

  /**
   * Récupérer un échantillon équilibré de produits pour la homepage
   */
  async getHomepageProducts() {
    return apiClient.get<ProductsResponse>('/api/products/homepage');
  },

  /**
   * Récupérer les détails d'un produit par ID ou slug
   */
  async getProduct(idOrSlug: number | string) {
    return apiClient.get<Product>(`/api/products/${idOrSlug}`);
  },

  /**
   * Créer un nouveau produit (vendeur uniquement)
   */
  async createProduct(data: CreateProductData) {
    const payload = sanitizeProductPayload(data);
    const response = await apiClient.post<Product>('/api/my-products', payload);
    if (!response.error) {
      productCacheService.clearCache();
    }
    return response;
  },

  /**
   * Mettre à jour un produit (vendeur uniquement)
   */
  async updateProduct(id: number, data: Partial<CreateProductData>) {
    const payload = sanitizeProductPayload(data);
    const response = await apiClient.patch<Product>(`/api/my-products/${id}`, payload);
    if (!response.error) {
      productCacheService.clearCache();
    }
    return response;
  },

  /**
   * Supprimer un produit (vendeur uniquement)
   */
  async deleteProduct(id: number) {
    const response = await apiClient.delete<DeleteProductResult>(`/api/my-products/${id}`);
    if (!response.error) {
      productCacheService.clearCache();
    }
    return response;
  },

  /**
   * Récupérer mes produits (vendeur uniquement)
   */
  async getMyProducts(params?: { page?: number; page_size?: number }) {
    const queryParams = new URLSearchParams();
    if (params?.page) queryParams.append('page', params.page.toString());
    if (params?.page_size) queryParams.append('page_size', params.page_size.toString());
    queryParams.append('include_inactive', 'true');
    const endpoint = `/api/my-products${queryParams.toString() ? `?${queryParams}` : ''}`;
    return apiClient.get<ProductsResponse | Product[]>(endpoint);
  },

  /**
   * Upload d'image pour un produit via l'API backend
   * POST /api/my-products/{product_id}/upload-image/
   */
  async uploadProductImage(productId: number, file: File) {
    return apiClient.upload(`/api/my-products/${productId}/upload-image`, file, 'image');
  },

  /**
   * Upload de plusieurs images pour un produit (Vendeur)
   * POST /api/my-products/{product_id}/upload-image/
   */
  async uploadProductImages(productId: number, images: File[]) {
    const endpoint = `/api/my-products/${productId}/upload-image`;
    const results = [];
    const errors = [];

    for (const image of images) {
      try {
        const response = await apiClient.upload(endpoint, image, 'image');
        
        if (response.error) {
          if (import.meta.env.DEV) {
          console.error('Erreur upload image:', response.error);
        }
          errors.push(response.error);
        } else {
          results.push(response);
        }
      } catch (error: any) {
        if (import.meta.env.DEV) {
          console.error('Erreur upload image:', error);
        }
        errors.push(error.message || 'Erreur inconnue');
      }
    }

    return {
      data: results.map(r => r.data).filter(Boolean),
      errors,
      status: errors.length === 0 ? 200 : (results.length > 0 ? 207 : 400)
    };
  },

  /**
   * Sauvegarder les variantes d'un produit
   */
  async saveProductVariants(productId: number, variants: Array<{
    name: string;
    value: string;
    price_modifier: number;
    stock: number;
  }>) {
    return apiClient.post(`/api/my-products/${productId}/variants`, { variants });
  },

  /**
   * Récupérer les variantes d'un produit
   */
  async getProductVariants(productId: number) {
    return apiClient.get(`/api/my-products/${productId}/variants`);
  },

  // ========== ADMIN ENDPOINTS ==========

  /**
   * Récupérer tous les produits (Admin)
   */
  async getAllProductsAdmin(params?: {
    page?: number;
    page_size?: number;
    search?: string;
    category_id?: number;
    store_id?: number;
    is_on_promo?: boolean;
    include_inactive?: boolean;
    is_active?: boolean;
    light?: boolean;
  }) {
    try {
      const queryParams = new URLSearchParams();
      if (params?.page) queryParams.append('page', params.page.toString());
      if (params?.page_size) {
        queryParams.append('page_size', params.page_size.toString());
        queryParams.append('limit', params.page_size.toString());
        // Ajouter offset pour les backends qui utilisent offset au lieu de page
        if (params?.page && params.page > 1) {
          const offset = (params.page - 1) * params.page_size;
          queryParams.append('offset', offset.toString());
        }
      }
      if (params?.search) queryParams.append('search', params.search);
      if (params?.category_id) queryParams.append('category_id', params.category_id.toString());
      if (params?.store_id) queryParams.append('store_id', params.store_id.toString());
      if (params?.is_on_promo) queryParams.append('is_on_promo', 'true');
      if (params?.include_inactive !== false) queryParams.append('include_inactive', 'true');
      if (params?.is_active !== undefined) queryParams.append('is_active', String(params.is_active));
      
      // Par défaut light=false pour obtenir tous les champs (promo_price, promo_start_date, promo_end_date, etc.),
      // mais autorise light=true pour les comptages rapides du dashboard.
      queryParams.append('light', params?.light ? 'true' : 'false');

      // Essayer l'endpoint admin d'abord
      const endpoint = `/api/products${queryParams.toString() ? `?${queryParams}` : ''}`;
      if (import.meta.env.DEV) {
        console.log('📡 API Request:', endpoint);
      }
      const response = await apiClient.get<ProductsResponse | Product[]>(endpoint);
      if (import.meta.env.DEV) {
        console.log('📦 API Raw Response:', response.data);
      }

      if (response.error) {
        return {
          data: { count: 0, next: null, previous: null, results: [] },
          error: response.error,
          status: response.status
        };
      }

      // Gérer les deux formats de réponse
      if (Array.isArray(response.data)) {
        return {
          data: {
            count: response.data.length,
            next: null,
            previous: null,
            results: response.data
          },
          status: response.status
        };
      }
      return { data: response.data, status: response.status };
    } catch (error: any) {
      if (import.meta.env.DEV) {
        console.error('Erreur getAllProductsAdmin:', error);
      }
      return {
        data: { count: 0, next: null, previous: null, results: [] },
        error: error?.message || 'Erreur lors du chargement des produits',
        status: error.response?.status || 500
      };
    }
  },

  /**
   * Créer un produit (Admin)
   */
  async createProductAdmin(data: CreateProductData) {
    const payload = sanitizeProductPayload(data);
    const response = await apiClient.post<Product>('/api/products', payload);
    if (response.error) {
      throw new Error(response.error);
    }
    productCacheService.clearCache();
    return { data: response.data, status: response.status };
  },

  /**
   * Modifier un produit (Admin)
   */
  async updateProductAdmin(id: number, data: Partial<CreateProductData>) {
    const payload = sanitizeProductPayload(data);
    const response = await apiClient.patch<Product>(`/api/products/${id}`, payload);
    if (response.error) {
      throw new Error(response.error);
    }
    productCacheService.clearCache();
    return { data: response.data, status: response.status };
  },

  /**
   * Supprimer un produit (Admin)
   */
  async deleteProductAdmin(id: number) {
    const response = await apiClient.delete<DeleteProductResult>(`/api/products/${id}`);
    if (response.error) {
      throw new Error(response.error);
    }
    productCacheService.clearCache();
    return { data: response.data, status: response.status };
  },

  /**
   * Upload des images pour un produit (Admin) via l'API backend
   */
  async uploadProductImagesAdmin(productId: number, images: File[]) {
    const endpoint = `/api/products/${productId}/upload-image`;
    const results = [];

    for (const image of images) {
      let lastError = '';
      let success = false;

      // Retry up to 3 times for transient errors
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const response = await apiClient.upload(endpoint, image, 'image');

          if (response.error) {
            lastError = response.error;
            console.warn(`⚠️ Upload attempt ${attempt + 1} for ${image.name} failed:`, response.error);
            if (attempt < 2) {
              await new Promise(r => setTimeout(r, 1500 * (attempt + 1)));
              continue;
            }
          } else {
            results.push(response);
            success = true;
            break;
          }
        } catch (error: any) {
          lastError = error.message || 'Erreur réseau';
          console.warn(`⚠️ Upload attempt ${attempt + 1} for ${image.name} exception:`, lastError);
          if (attempt < 2) {
            await new Promise(r => setTimeout(r, 1500 * (attempt + 1)));
          }
        }
      }

      if (!success) {
        throw new Error(`Échec upload "${image.name}": ${lastError}`);
      }
    }

    return {
      data: results.map(r => r.data).filter(Boolean),
      status: 200
    };
  },
};

/**
 * Récupère l'URL de l'image produit depuis l'API backend
 */
export function getProductImageUrl(product: Product): string {
  // Chercher dans les médias
  if (product.media && product.media.length > 0) {
    const primaryMedia = product.media.find(m => m.is_primary) || product.media[0];
    // Priorité: image_url (URL externe) puis file (fichier local)
    if (primaryMedia.image_url) {
      return primaryMedia.image_url;
    }
    if (primaryMedia.file) {
      return primaryMedia.file;
    }
  }
  // Image par défaut
  return '/placeholder-product.png';
}
