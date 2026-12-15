// Réexporter le nouveau store basé sur Django REST API
export {
  useCartStore,
  getEffectivePrice,
  getRegularPrice,
  getCartItemKey,
  getVariantLabel,
  findProductVariant,
  normalizeVariantId,
  normalizeCartItems,
} from '../stores/cartStore'
