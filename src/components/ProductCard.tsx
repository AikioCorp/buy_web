import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Heart, ShoppingCart, Eye, Star } from 'lucide-react'
import { useCartStore } from '@/store/cartStore'
import { useFavoritesStore } from '@/store/favoritesStore'
import { useToast } from '@/components/Toast'
import { useSmartNavigation } from '@/hooks/useSmartNavigation'
import { Product, isProductAvailableForClient, isProductOutOfStock } from '@/lib/api/productsService'
import { PromoCountdown } from '@/components/PromoCountdown'
import { IS_CHRISTMAS_THEME } from '@/config/seasonalTheme'

interface ProductCardProps {
  product: Product | any
  showDiscount?: boolean
  dark?: boolean
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'https://buymore-api-production.up.railway.app'

const getImageUrl = (product: any): string | undefined => {
  const mediaArray = product?.media || product?.images || []
  if (!mediaArray || mediaArray.length === 0) return undefined
  const primaryImage = mediaArray.find((m: any) => m.is_primary) || mediaArray[0]
  let url = primaryImage?.image_url || primaryImage?.file
  if (!url) return undefined
  if (url.startsWith('http://')) {
    url = url.replace('http://', 'https://')
  }
  if (url.startsWith('https://')) return url
  return `${API_BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`
}

const formatPrice = (price: string | number) => {
  return new Intl.NumberFormat('fr-FR').format(Number(price))
}

export function ProductCard({ product, showDiscount = false, dark = false }: ProductCardProps) {
  const [isHovered, setIsHovered] = useState(false)
  const addItem = useCartStore((state) => state.addItem)
  const { toggleFavorite, isFavorite } = useFavoritesStore()
  const { showToast } = useToast()
  const { navigateWithScroll } = useSmartNavigation()
  
  const isLiked = isFavorite(product.id)
  const isAvailable = isProductAvailableForClient(product)
  const outOfStock = isProductOutOfStock(product)

  if (!isAvailable) {
    return null
  }

  const basePrice = parseFloat(product.base_price) || 0
  const promoPrice = parseFloat(product.promo_price) || 0
  
  // Vérifier si la promo est active (dans la période de validité)
  const isPromoActive = () => {
    if (promoPrice <= 0 || promoPrice >= basePrice) return false
    
    const now = new Date()
    const startDate = product.promo_start_date ? new Date(product.promo_start_date) : null
    const endDate = product.promo_end_date ? new Date(product.promo_end_date) : null
    
    // Si date de début définie et pas encore atteinte
    if (startDate && now < startDate) return false
    // Si date de fin définie et dépassée
    if (endDate && now > endDate) return false
    
    return true
  }
  
  const hasPromo = isPromoActive()
  const price = hasPromo ? promoPrice : basePrice
  const originalPrice = hasPromo ? basePrice : 0
  const discount = hasPromo ? Math.round(((basePrice - promoPrice) / basePrice) * 100) : 0

  const handleAddToCart = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (!isAvailable) {
      showToast('Ce produit est actuellement indisponible.', 'error')
      return
    }
    if (outOfStock) {
      showToast('Ce produit est en rupture de stock.', 'error')
      return
    }
    if (Array.isArray(product.variants) && product.variants.length > 0) {
      showToast('Veuillez choisir une variante sur la fiche produit.', 'info')
      navigateWithScroll(`/products/${product.slug || product.id}`)
      return
    }
    addItem(product, 1)
    showToast(`${product.name} ajouté au panier !`, 'success')
  }

  const handleLike = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const added = toggleFavorite(product)
    showToast(added ? 'Ajouté aux favoris !' : 'Retiré des favoris', 'success')
  }

  const handleQuickView = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    navigateWithScroll(`/products/${product.slug || product.id}`)
  }

  const handleProductClick = (e: React.MouseEvent) => {
    e.preventDefault()
    navigateWithScroll(`/products/${product.slug || product.id}`)
  }

  return (
    <div
      onClick={handleProductClick}
      className={`group rounded-xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1 cursor-pointer ${dark ? 'bg-white/10 backdrop-blur-sm' : 'bg-white'}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Image Container */}
      <div className="relative aspect-square overflow-hidden bg-gray-100">
        <img
          src={getImageUrl(product) || 'https://via.placeholder.com/400'}
          alt={product.name}
          className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
        />
        
        {/* Badges - Promo & Rupture de stock */}
        <div className="absolute top-2 left-2 flex flex-col gap-1 z-10">
          {outOfStock && (
            <div className="bg-red-600 text-white text-xs font-bold px-2.5 py-1 rounded-full shadow">
              Rupture de stock
            </div>
          )}
          {hasPromo && !outOfStock && (
            <div
              className={`${
                IS_CHRISTMAS_THEME ? 'bg-[#c81e2b] ring-1 ring-[#f4d35e]/80' : 'bg-red-500'
              } text-white text-xs font-bold px-2 py-1 rounded-full`}
            >
              -{discount}%
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className={`absolute top-2 right-2 flex flex-col gap-2 transition-all duration-300 ${isHovered ? 'opacity-100 translate-x-0' : 'opacity-0 translate-x-4'}`}>
          <button
            onClick={handleLike}
            className={`w-9 h-9 rounded-full flex items-center justify-center shadow-lg transition-all ${
              isLiked 
                ? 'bg-red-500 text-white' 
                : 'bg-white text-gray-600 hover:bg-red-500 hover:text-white'
            }`}
          >
            <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
          </button>
          
          {!outOfStock && (
            <button
              onClick={handleAddToCart}
              className="w-9 h-9 rounded-full bg-white text-gray-600 hover:bg-green-500 hover:text-white flex items-center justify-center shadow-lg transition-all"
            >
              <ShoppingCart className="w-4 h-4" />
            </button>
          )}
          
          <button
            onClick={handleQuickView}
            className="w-9 h-9 rounded-full bg-white text-gray-600 hover:bg-blue-500 hover:text-white flex items-center justify-center shadow-lg transition-all"
          >
            <Eye className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Add Button */}
        <div className={`absolute bottom-0 left-0 right-0 transition-all duration-300 ${isHovered || outOfStock ? 'translate-y-0 opacity-100' : 'translate-y-full opacity-0'}`}>
          <button
            onClick={handleAddToCart}
            disabled={outOfStock}
            className={`w-full py-3 font-semibold transition-colors flex items-center justify-center gap-2 ${
              outOfStock
                ? 'bg-gray-600/90 text-white cursor-not-allowed'
                : 'bg-[#0f4c2b] text-white hover:bg-[#1a5f3a]'
            }`}
          >
            <ShoppingCart className="w-4 h-4" />
            {outOfStock ? 'Rupture de stock' : 'Ajouter au panier'}
          </button>
        </div>
      </div>

      {/* Product Info */}
      <div className="p-4">
        {/* Category */}
        {product.category && (
          <span className={`text-xs uppercase tracking-wide ${dark ? 'text-white/70' : 'text-gray-500'}`}>
            {product.category.name || product.category}
          </span>
        )}
        
        {/* Name */}
        <h3 className={`font-semibold mt-1 line-clamp-2 transition-colors ${dark ? 'text-white group-hover:text-white/80' : 'text-gray-900 group-hover:text-[#0f4c2b]'}`}>
          {product.name}
        </h3>
        
        {/* Rating */}
        <div className="flex items-center gap-1 mt-2">
          {[...Array(5)].map((_, i) => {
            const ratingValue = Number(product.average_rating) || 0;
            return (
              <Star
                key={i}
                className={`w-3 h-3 ${
                  i < Math.round(ratingValue)
                    ? 'text-yellow-400 fill-yellow-400'
                    : dark
                    ? 'text-white/30'
                    : 'text-gray-300'
                }`}
              />
            );
          })}
          <span className={`text-xs ml-1 ${dark ? 'text-white/60' : 'text-gray-500'}`}>
            {product.reviews_count && product.reviews_count > 0
              ? `(${Number(product.average_rating).toFixed(1)})`
              : '(0.0)'}
          </span>
        </div>
        
        {/* Price */}
        <div className="mt-2 flex items-center gap-2">
          <span className={`text-lg font-bold ${hasPromo ? 'text-red-500' : dark ? 'text-white' : 'text-[#0f4c2b]'}`}>
            {formatPrice(price)} FCFA
          </span>
          {hasPromo && (
            <span className={`text-sm line-through ${dark ? 'text-white/50' : 'text-gray-400'}`}>
              {formatPrice(originalPrice)} FCFA
            </span>
          )}
        </div>

        {/* Countdown pour les promos avec date de fin */}
        {hasPromo && product.promo_end_date && (
          <div className="mt-2">
            <PromoCountdown endDate={product.promo_end_date} compact={true} />
          </div>
        )}

        {/* Store */}
        {product.store && (
          <p className={`text-xs mt-2 ${dark ? 'text-white/60' : 'text-gray-500'}`}>
            Vendu par <span className={`font-medium ${dark ? 'text-white/80' : 'text-gray-700'}`}>{product.store.name}</span>
          </p>
        )}
      </div>
    </div>
  )
}

