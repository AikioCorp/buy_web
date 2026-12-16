/**
 * Store Zustand pour le panier d'achats
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Product, ProductVariant } from '../lib/api';
import { isProductAvailableForClient, isProductOutOfStock } from '../lib/api/productsService';
import analytics from '../lib/analytics/tracker';

export interface CartItem {
  product: Product;
  quantity: number;
  variant_id?: number;
}

export function normalizeVariantId(variantId?: number | null): number | undefined {
  if (typeof variantId === 'number' && Number.isSafeInteger(variantId) && variantId > 0) {
    return variantId;
  }
  return undefined;
}

export function getCartItemKey(productId: number, variantId?: number | null): string {
  return `${productId}:${normalizeVariantId(variantId) ?? 0}`;
}

export function findProductVariant(product: Product, variantId?: number | null): ProductVariant | undefined {
  const normalizedId = normalizeVariantId(variantId);
  if (!normalizedId || !Array.isArray(product?.variants)) return undefined;
  return product.variants.find((variant) => variant.id === normalizedId);
}

export function getVariantLabel(product: Product, variantId?: number | null): string | null {
  const normalizedId = normalizeVariantId(variantId);
  if (!normalizedId) return null;
  const variant = findProductVariant(product, normalizedId);
  if (variant) {
    if (variant.option_values && typeof variant.option_values === 'object') {
      const formatted = Object.entries(variant.option_values)
        .filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '')
        .map(([key, value]) => `${key}: ${value}`)
        .join(', ');
      if (formatted) return formatted;
    }
    if (variant.sku) return variant.sku;
  }
  return `Variante #${normalizedId}`;
}

/**
 * Retourne le prix effectif d'un produit ou d'une variante
 * (aligné sur le calcul serveur : prix fixe variante sinon promo active/base + price_modifier)
 */
export function getEffectivePrice(product: Product, variantId?: number | null): number {
  const base = Number(product.base_price) || 0;
  const promo = Number((product as any).promo_price) || 0;
  let effective = base;

  if (promo > 0 && promo < base) {
    const now = Date.now();
    const start = (product as any).promo_start_date ? Date.parse((product as any).promo_start_date) : Number.NaN;
    const end = (product as any).promo_end_date ? Date.parse((product as any).promo_end_date) : Number.NaN;
    const afterStart = Number.isNaN(start) || now >= start;
    const beforeEnd = Number.isNaN(end) || now <= end;
    if (afterStart && beforeEnd) {
      effective = promo;
    }
  }

  const variant = findProductVariant(product, variantId);
  if (variant) {
    const fixedPrice = (variant as any).price;
    if (fixedPrice !== undefined && fixedPrice !== null && fixedPrice !== '' && Number.isFinite(Number(fixedPrice))) {
      return Math.max(0, Math.round(Number(fixedPrice)));
    }
    const modifier = Number(variant.price_modifier || 0);
    return Math.max(0, Math.round(effective + (Number.isFinite(modifier) ? modifier : 0)));
  }

  return effective;
}

/**
 * Retourne le prix normal hors promotion pour l'affichage barré (incluant price_modifier de variante)
 */
export function getRegularPrice(product: Product, variantId?: number | null): number {
  const base = Number(product.base_price) || 0;
  const variant = findProductVariant(product, variantId);
  if (variant) {
    const fixedPrice = (variant as any).price;
    if (fixedPrice !== undefined && fixedPrice !== null && fixedPrice !== '' && Number.isFinite(Number(fixedPrice))) {
      return Math.max(0, Math.round(Number(fixedPrice)));
    }
    const modifier = Number(variant.price_modifier || 0);
    return Math.max(0, Math.round(base + (Number.isFinite(modifier) ? modifier : 0)));
  }
  return base;
}

/**
 * Normalise et déduplique les lignes du panier (compatibilité localStorage historique sans variant_id)
 */
export function normalizeCartItems(rawItems: unknown): CartItem[] {
  if (!Array.isArray(rawItems)) return [];
  const merged = new Map<string, CartItem>();

  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Partial<CartItem>;
    const product = item.product;
    const quantity = Number(item.quantity);
    if (!product || !Number.isSafeInteger(product.id) || product.id <= 0) continue;
    if (!Number.isSafeInteger(quantity) || quantity <= 0) continue;

    const variantId = normalizeVariantId((item as any).variant_id);
    const key = getCartItemKey(product.id, variantId);
    const existing = merged.get(key);

    if (existing) {
      merged.set(key, {
        ...existing,
        product: product.variants?.length ? product : existing.product,
        quantity: existing.quantity + quantity,
      });
    } else {
      merged.set(key, {
        product,
        quantity,
        ...(variantId ? { variant_id: variantId } : {}),
      });
    }
  }

  return Array.from(merged.values());
}

interface CartState {
  items: CartItem[];

  // Actions
  addItem: (product: Product, quantity?: number, variantId?: number) => void;
  removeItem: (productId: number, variantId?: number) => void;
  updateQuantity: (productId: number, quantity: number, variantId?: number) => void;
  clearCart: () => void;

  // Getters
  getItemCount: () => number;
  getTotal: () => number;
  getItem: (productId: number, variantId?: number) => CartItem | undefined;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],

      addItem: (product: Product, quantity: number = 1, variantId?: number) => {
        if (!Number.isSafeInteger(quantity) || quantity <= 0) return;
        if (!isProductAvailableForClient(product)) return;
        const normalizedVariantId = normalizeVariantId(variantId);
        if (normalizedVariantId) {
          const variant = findProductVariant(product, normalizedVariantId);
          if (variant && (variant.is_active === false || Number(variant.stock ?? 0) <= 0)) return;
        } else if (isProductOutOfStock(product)) {
          return;
        }
        const targetKey = getCartItemKey(product.id, normalizedVariantId);
        const items = normalizeCartItems(get().items);
        const existingItem = items.find((item) => getCartItemKey(item.product.id, item.variant_id) === targetKey);

        if (existingItem) {
          set({
            items: items.map((item) =>
              getCartItemKey(item.product.id, item.variant_id) === targetKey
                ? {
                    ...item,
                    product: product.variants?.length ? product : item.product,
                    quantity: item.quantity + quantity,
                  }
                : item,
            ),
          });
        } else {
          set({
            items: [
              ...items,
              {
                product,
                quantity,
                ...(normalizedVariantId ? { variant_id: normalizedVariantId } : {}),
              },
            ],
          });
        }

        const effectivePrice = getEffectivePrice(product, normalizedVariantId);
        const categoryId = (product as any).category_id ?? (product as any).category?.id;
        const storeId = (product as any).store_id ?? (product as any).shop_id ?? (product as any).shop?.id;
        analytics.addToCart?.(product.id, product.name, quantity, effectivePrice, {
          categoryId,
          storeId,
          variantId: normalizedVariantId,
        });
      },

      removeItem: (productId: number, variantId?: number) => {
        const normalizedVariantId = normalizeVariantId(variantId);
        const targetKey = getCartItemKey(productId, normalizedVariantId);
        const currentItems = normalizeCartItems(get().items);
        const removedItem = currentItems.find(
          (item) => getCartItemKey(item.product.id, item.variant_id) === targetKey,
        );
        set({
          items: currentItems.filter(
            (item) => getCartItemKey(item.product.id, item.variant_id) !== targetKey,
          ),
        });
        if (removedItem) {
          const effectivePrice = getEffectivePrice(removedItem.product, removedItem.variant_id);
          const categoryId = (removedItem.product as any).category_id ?? (removedItem.product as any).category?.id;
          const storeId =
            (removedItem.product as any).store_id ??
            (removedItem.product as any).shop_id ??
            (removedItem.product as any).shop?.id;
          analytics.removeFromCart?.(
            removedItem.product.id,
            removedItem.product.name,
            removedItem.quantity,
            effectivePrice,
            {
              categoryId,
              storeId,
              variantId: removedItem.variant_id,
            },
          );
        }
      },

      updateQuantity: (productId: number, quantity: number, variantId?: number) => {
        if (!Number.isSafeInteger(quantity)) return;
        if (quantity <= 0) {
          get().removeItem(productId, variantId);
          return;
        }

        const targetKey = getCartItemKey(productId, variantId);
        set({
          items: normalizeCartItems(get().items).map((item) =>
            getCartItemKey(item.product.id, item.variant_id) === targetKey ? { ...item, quantity } : item,
          ),
        });
      },

      clearCart: () => {
        set({ items: [] });
      },

      getItemCount: () => {
        return get().items.reduce((total, item) => total + item.quantity, 0);
      },

      getTotal: () => {
        return get().items.reduce((total, item) => {
          const price = getEffectivePrice(item.product, item.variant_id);
          return total + price * item.quantity;
        }, 0);
      },

      getItem: (productId: number, variantId?: number) => {
        const targetKey = getCartItemKey(productId, variantId);
        return get().items.find((item) => getCartItemKey(item.product.id, item.variant_id) === targetKey);
      },
    }),
    {
      name: 'cart-storage',
      merge: (persistedState, currentState) => {
        const persisted = persistedState as Partial<CartState> | undefined;
        return {
          ...currentState,
          ...persisted,
          items: normalizeCartItems(persisted?.items ?? currentState.items),
        };
      },
    },
  ),
);
