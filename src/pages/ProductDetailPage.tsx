import { useEffect, useState, useCallback, useMemo } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { productsService, Product, isProductAvailableForClient, isProductOutOfStock } from '@/lib/api/productsService'
import { SEO } from '@/components/SEO'
import { useCartStore, getEffectivePrice, getRegularPrice } from '@/store/cartStore'
import { useFavoritesStore } from '@/store/favoritesStore'
import { useAuthStore } from '@/store/authStore'
import { apiClient } from '@/lib/api/apiClient'
import { useToast } from '@/components/Toast'
import { reviewsService } from '@/lib/api/reviewsService'
import { LoginPopup } from '@/components/LoginPopup'
import { useWhatsAppRequest, type GuestWhatsAppInput } from '@/lib/whatsappRequest'
import { WhatsAppRequestResult } from '@/components/WhatsAppRequestResult'
import { WhatsAppPhonePopup } from '@/components/WhatsAppPhonePopup'
import { Button } from '@/components/Button'
import { SmartBackButton } from '@/components/SmartBackButton'
import { Package, Store, ShoppingCart, Heart, Share2, ChevronLeft, ChevronRight, Star, Truck, Shield, RefreshCw, Check, MessageCircle, X, ZoomIn } from 'lucide-react'
import { useProductTracking } from '@/hooks/useAnalytics'
import analytics from '@/lib/analytics/tracker'
import { PromoCountdown } from '@/components/PromoCountdown'
import { formatPrice } from '@/lib/utils'
import { setAuthReturnTo } from '@/lib/authRedirect'

// Cache système pour les produits
const productCache = new Map<string, { data: Product; timestamp: number }>()
const CACHE_DURATION = 5 * 60 * 1000 // 5 minutes

// Interface pour les avis
interface Review {
  id: number
  user: string
  avatar?: string
  rating: number
  comment: string
  date: string
  helpful: number
}


export function ProductDetailPage() {
  const { id } = useParams()
  const [product, setProduct] = useState<Product | null>(null)
  const [quantity, setQuantity] = useState(1)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [selectedVariantId, setSelectedVariantId] = useState<number | undefined>()
  useEffect(() => { setSelectedVariantId(undefined) }, [id])
  const [selectedImageIndex, setSelectedImageIndex] = useState(0)
  const [showLoginPopup, setShowLoginPopup] = useState(false)
  const [reviews, setReviews] = useState<Review[]>([])
  const [newReview, setNewReview] = useState({ rating: 0, comment: '' })
  const [showReviewForm, setShowReviewForm] = useState(false)
  const [similarProducts, setSimilarProducts] = useState<Product[]>([])
  const [showImageModal, setShowImageModal] = useState(false)
  const [modalImageIndex, setModalImageIndex] = useState(0)
  const [imageLoading, setImageLoading] = useState(false)
  const addItem = useCartStore((state) => state.addItem)
  const { toggleFavorite, isFavorite } = useFavoritesStore()
  const user = useAuthStore((state) => state.user)
  const { showToast } = useToast()
  const navigate = useNavigate()

  // Track product view
  useProductTracking(product)

  useEffect(() => {
    if (id) {
      loadProduct()
      // Refresh silencieux toutes les 2 minutes si la page est active
      const refreshInterval = setInterval(() => {
        if (document.visibilityState === 'visible') {
          refreshProductSilently()
        }
      }, 2 * 60 * 1000)

      return () => clearInterval(refreshInterval)
    }
  }, [id])

  // Charger les avis du produit depuis l'API
  useEffect(() => {
    const fetchReviews = async () => {
      if (product?.id) {
        try {
          const response = await apiClient.get<any>(`/api/reviews?product_id=${product.id}&status=approved`)
          if (response.data?.results) {
            const formatted = response.data.results.map((r: any) => ({
              id: r.id,
              user: r.user ? `${r.user.first_name || ''} ${r.user.last_name?.charAt(0) || ''}.` : 'Anonyme',
              rating: r.rating,
              comment: r.comment || '',
              date: new Date(r.created_at).toISOString().split('T')[0],
              helpful: r.helpful_count || 0
            }))
            setReviews(formatted)
          }
        } catch (error) {
          console.error('Error fetching reviews:', error)
        }
      }
    }
    fetchReviews()
  }, [product?.id])

  const loadProduct = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true)
      else setRefreshing(true)

      // Vérifier le cache d'abord
      const cacheKey = `product_${id}`
      const cached = productCache.get(cacheKey)
      const now = Date.now()

      if (cached && (now - cached.timestamp) < CACHE_DURATION) {
        // Utiliser le cache
        setProduct(cached.data)
        if (!silent) {
          setLoading(false)
          loadSimilarProducts(cached.data)
        }
        // Refresh en arrière-plan si le cache a plus de 1 minute
        if ((now - cached.timestamp) > 60 * 1000) {
          refreshProductSilently()
        }
        return
      }

      // Charger depuis l'API
      const response = await productsService.getProduct(id!)
      if (response.data) {
        setProduct(response.data)
        // Mettre en cache
        productCache.set(cacheKey, { data: response.data, timestamp: now })
        // Load similar products based on category
        if (!silent) loadSimilarProducts(response.data)
      } else if (response.error || response.status === 404) {
        console.warn('Product not found:', id)
        productCache.delete(cacheKey)
        setProduct(null)
      }
    } catch (error) {
      console.error('Error loading product:', error)
      if (!silent) setProduct(null)
    } finally {
      if (!silent) setLoading(false)
      else setRefreshing(false)
    }
  }, [id])

  const refreshProductSilently = useCallback(() => {
    loadProduct(true)
  }, [loadProduct])

  const loadSimilarProducts = async (currentProduct: Product) => {
    try {
      if (user) {
        const personalizedResponse = await apiClient.get<any>(
          '/api/analytics/recommendations/me?limit=6',
        )
        const personalizedPayload =
          personalizedResponse.data?.data || personalizedResponse.data
        const personalizedResults = Array.isArray(personalizedPayload?.results)
          ? personalizedPayload.results
          : []
        const personalizedProducts = personalizedResults
          .map((item: any) => item?.product || item)
          .filter((item: Product) => item && item.id !== currentProduct.id && isProductAvailableForClient(item))
          .slice(0, 4)

        if (personalizedProducts.length > 0) {
          setSimilarProducts(personalizedProducts)
          return
        }
      }

      const categoryId = currentProduct.category?.id || (currentProduct as any).category_id
      if (categoryId) {
        const response = await productsService.getProducts({
          category_id: categoryId,
          page_size: 5,
          light: true,
        })
        if (response.data?.results) {
          // Filter out the current product and inactive products
          const filtered = response.data.results.filter(
            (p: Product) => p.id !== currentProduct.id && isProductAvailableForClient(p)
          )
          setSimilarProducts(filtered.slice(0, 4))
        }
      }
    } catch (error) {
      console.error('Error loading similar products:', error)
    }
  }

  // Get product images from media array (backend returns 'images' from product_media)
  const getImages = () => {
    const mediaArray = product?.media || (product as any)?.images || []
    if (!mediaArray || mediaArray.length === 0) {
      return []
    }
    const baseUrl = import.meta.env.VITE_API_BASE_URL || 'https://buymore-api-production.up.railway.app'
    return mediaArray.map((m: any) => {
      let url = m.image_url || m.file
      if (!url) return null
      // Convertir http:// en https:// pour éviter le blocage mixed content
      if (url.startsWith('http://')) {
        url = url.replace('http://', 'https://')
      }
      if (url.startsWith('https://')) return url
      return `${baseUrl}${url.startsWith('/') ? '' : '/'}${url}`
    }).filter(Boolean) as string[]
  }

  // Get product price (returns promo_price if available, otherwise base_price)
  const getBasePrice = () => {
    return parseFloat(product?.base_price || '0')
  }
  
  const getPromoPrice = () => {
    return parseFloat((product as any)?.promo_price || '0')
  }
  
  // Vérifier si la promo est active (dans la période de validité)
  const isPromoActive = () => {
    const base = getBasePrice()
    const promo = getPromoPrice()
    if (promo <= 0 || promo >= base) return false
    
    const now = new Date()
    const startDate = (product as any)?.promo_start_date ? new Date((product as any).promo_start_date) : null
    const endDate = (product as any)?.promo_end_date ? new Date((product as any).promo_end_date) : null
    
    if (startDate && now < startDate) return false
    if (endDate && now > endDate) return false
    
    return true
  }
  
  const hasPromo = () => isPromoActive()
  
  const getPromoEndDate = () => {
    return (product as any)?.promo_end_date ? new Date((product as any).promo_end_date) : null
  }
  
  const getPromoTimeRemaining = () => {
    const endDate = getPromoEndDate()
    if (!endDate || !hasPromo()) return null
    
    const now = new Date()
    const diff = endDate.getTime() - now.getTime()
    if (diff <= 0) return null
    
    const days = Math.floor(diff / (1000 * 60 * 60 * 24))
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60))
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60))
    
    if (days > 0) return `${days}j ${hours}h restants`
    if (hours > 0) return `${hours}h ${minutes}min restants`
    return `${minutes} min restants`
  }
  
  const getPrice = () => {
    if (!product) return 0
    return getEffectivePrice(product, selectedVariantId)
  }

  const getRegularDisplayPrice = () => {
    if (!product) return getBasePrice()
    return getRegularPrice(product, selectedVariantId)
  }
  
  const getDiscountPercent = () => {
    const regular = getRegularDisplayPrice()
    const current = getPrice()
    if (!hasPromo() || regular <= 0 || current >= regular) return 0
    return Math.round(((regular - current) / regular) * 100)
  }

  const productAvailable = isProductAvailableForClient(product)
  const productOutOfStock = isProductOutOfStock(product)
  const canOrder = productAvailable && !productOutOfStock

  const requireOrderable = () => {
    if (!productAvailable) {
      showToast('Ce produit est actuellement indisponible.', 'error')
      return false
    }
    if (productOutOfStock) {
      showToast('Ce produit est en rupture de stock.', 'error')
      return false
    }
    return true
  }

  const requireVariant = () => {
    if ((product as any)?.variants?.length && !(product as any).variants.some((v: any) => v.id === selectedVariantId && v.stock > 0 && v.is_active !== false)) {
      showToast('Choisissez une variante avant de continuer.', 'error')
      return false
    }
    return true
  }
  const handleAddToCart = () => {
    if (product && requireOrderable() && requireVariant()) {
      addItem(product, quantity, selectedVariantId)
      analytics.addToCart(product.id, product.name, quantity, getPrice())
      showToast(`${product.name} ajouté au panier !`, 'success')
    }
  }

  const handleBuyNow = () => {
    if (product && requireOrderable() && requireVariant()) {
      analytics.addToCart(product.id, product.name, quantity, getPrice())
      addItem(product, quantity, selectedVariantId)
      if (!user) {
        // Mémoriser le retour checkout (filet de sécurité si reload pendant l'OTP)
        setAuthReturnTo('/checkout')
        setShowLoginPopup(true)
        return
      }
      navigate('/checkout')
    }
  }

  const handleLoginSuccess = () => {
    // window.location.href au lieu de navigate() :
    // évite la race condition où CheckoutPage se monte alors qu'isAuthenticated
    // n'est pas encore propagé dans React, ce qui le redirige vers /login puis
    // vers le dashboard (/superadmin pour super_admin).
    // Le rechargement complet garantit que le store est synchronisé.
    window.location.href = '/checkout'
  }

  const [showPhonePopup, setShowPhonePopup] = useState(false)
  const requestItems = useMemo(
    () =>
      product
        ? [{ product_id: product.id, quantity, ...(selectedVariantId ? { variant_id: selectedVariantId } : {}) }]
        : [],
    [product, quantity, selectedVariantId],
  )
  const request = useWhatsAppRequest(requestItems, !!user)
  const whatsappLoading = request.loading
  const handleWhatsAppOrder = async () => {
    if (!product || !requireOrderable() || !requireVariant() || request.loading || request.submitted) return
    if (!user) { setShowPhonePopup(true); return }
    await request.submit()
  }
  const handlePhoneSubmit = async (contact: GuestWhatsAppInput) => {
    if (await request.submit(contact)) setShowPhonePopup(false)
  }

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: product?.name,
          text: `Découvrez ${product?.name} sur BuyMore`,
          url: window.location.href,
        })
      } catch (err) {
        // User cancelled
      }
    } else {
      navigator.clipboard.writeText(window.location.href)
      showToast('Lien copié dans le presse-papier !', 'info')
    }
  }

  const handleLike = () => {
    if (product) {
      const added = toggleFavorite(product)
      showToast(added ? 'Ajouté aux favoris !' : 'Retiré des favoris', 'success')
    }
  }

  const handleSubmitReview = async () => {
    if (!user) {
      setShowLoginPopup(true)
      return
    }
    if (newReview.rating === 0) {
      showToast('Veuillez sélectionner une note', 'error')
      return
    }
    if (!newReview.comment.trim()) {
      showToast('Veuillez écrire un commentaire', 'error')
      return
    }
    try {
      const response = await reviewsService.createProductReview(product!.id, newReview.rating, newReview.comment)
      
      if (!response.error) {
        const review: Review = {
          id: (response as any).data?.id || (response as any).data?.data?.id || Date.now(),
          user: user.first_name ? `${user.first_name} ${user.last_name?.charAt(0) || ''}.` : user.email.split('@')[0],
          rating: newReview.rating,
          comment: newReview.comment,
          date: new Date().toISOString().split('T')[0],
          helpful: 0
        }
        setReviews([review, ...reviews])
        setNewReview({ rating: 0, comment: '' })
        setShowReviewForm(false)
        showToast('Merci ! Votre avis a été publié avec succès.', 'success')
      } else {
        showToast(response.error, 'error')
      }
    } catch (err: any) {
      showToast(err.message || 'Erreur de connexion', 'error')
    }
  }

  const averageRating = reviews.length > 0
    ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
    : '0'

  const ratingDistribution = [5, 4, 3, 2, 1].map(star => ({
    star,
    count: reviews.filter(r => r.rating === star).length,
    percentage: reviews.length > 0 ? (reviews.filter(r => r.rating === star).length / reviews.length) * 100 : 0
  }))

  const images = getImages()
  const currentImage = images[selectedImageIndex] || null
  const isLiked = product ? isFavorite(product.id) : false

  // Keyboard navigation for image modal
  useEffect(() => {
    if (!showImageModal) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowImageModal(false)
      } else if (e.key === 'ArrowLeft') {
        setModalImageIndex(prev => prev > 0 ? prev - 1 : images.length - 1)
      } else if (e.key === 'ArrowRight') {
        setModalImageIndex(prev => prev < images.length - 1 ? prev + 1 : 0)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [showImageModal, images.length])

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="container mx-auto px-4 py-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="animate-pulse">
              <div className="aspect-square bg-gray-200 rounded-2xl"></div>
              <div className="grid grid-cols-4 gap-2 mt-4">
                {[1, 2, 3, 4].map(i => <div key={i} className="aspect-square bg-gray-200 rounded-lg"></div>)}
              </div>
            </div>
            <div className="animate-pulse space-y-4">
              <div className="h-8 bg-gray-200 rounded w-3/4"></div>
              <div className="h-6 bg-gray-200 rounded w-1/2"></div>
              <div className="h-12 bg-gray-200 rounded w-1/3"></div>
              <div className="h-32 bg-gray-200 rounded"></div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!product) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <Package className="h-24 w-24 text-gray-300 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-gray-700 mb-2">Produit introuvable ou indisponible</h2>
          <p className="text-gray-500 mb-6">Ce produit n'existe pas, a été désactivé ou n'est plus disponible.</p>
          <Link to="/products" className="text-[#0f4c2b] hover:underline font-medium">
            ← Retour aux produits
          </Link>
        </div>
      </div>
    )
  }

  // Get first image URL for SEO
  const getFirstImageUrl = () => {
    const mediaArray = product?.media || (product as any)?.images || []
    if (!mediaArray || mediaArray.length === 0) return null
    const baseUrl = import.meta.env.VITE_API_BASE_URL || 'https://buymore-api-production.up.railway.app'
    const firstMedia = mediaArray[0]
    let url = firstMedia?.image_url || firstMedia?.file
    if (!url) return null
    if (url.startsWith('http://')) url = url.replace('http://', 'https://')
    if (url.startsWith('https://')) return url
    return `${baseUrl}${url.startsWith('/') ? '' : '/'}${url}`
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* SEO Component */}
      <SEO
        title={product?.meta_title || product.name}
        description={product?.meta_description || product.description?.slice(0, 160) || `Achetez ${product.name} sur BuyMore Mali`}
        image={getFirstImageUrl() || undefined}
        url={`${window.location.origin}/products/${product.slug || product.id}`}
        type="product"
        product={{
          name: product.name,
          price: parseFloat(product.base_price),
          currency: 'XOF',
          availability: canOrder ? 'in_stock' : 'out_of_stock',
          category: product.category?.name,
          brand: product.store?.name || product.shop?.name,
          rating: product.average_rating,
          reviewCount: product.total_reviews
        }}
      />

      <div className="container mx-auto px-4 py-8">
        {/* Breadcrumb */}
        <nav className="text-sm text-gray-500 mb-6">
          <Link to="/" className="hover:text-[#0f4c2b]">Accueil</Link>
          <span className="mx-2">/</span>
          <Link to="/products" className="hover:text-[#0f4c2b]">Produits</Link>
          <span className="mx-2">/</span>
          <span className="text-gray-900">{product.name}</span>
        </nav>

        {/* Smart Back Button */}
        <div className="mb-6">
          <SmartBackButton />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
          {/* Images Section */}
          <div>
            {/* Main Image - Square Format with Premium Design */}
            <div className="relative">
              <div className="aspect-square bg-gradient-to-br from-gray-50 to-gray-100 rounded-3xl overflow-hidden shadow-2xl relative group cursor-zoom-in" onClick={() => { if (currentImage) { setModalImageIndex(selectedImageIndex); setShowImageModal(true); } }}>
                {currentImage ? (
                  <img
                    src={currentImage}
                    alt={product.name}
                    className="w-full h-full object-cover transition-all duration-700 group-hover:scale-110 group-hover:rotate-1"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-gray-300 bg-gradient-to-br from-gray-100 to-gray-200">
                    <Package className="h-32 w-32 opacity-30" />
                  </div>
                )}

                {/* Overlay gradient on hover */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>

                {/* Zoom indicator - Enhanced */}
                {currentImage && (
                  <div className="absolute top-6 right-6 bg-gradient-to-br from-[#0f4c2b] to-[#1a5f3a] text-white p-3 rounded-2xl opacity-0 group-hover:opacity-100 transition-all duration-300 shadow-lg backdrop-blur-sm transform group-hover:scale-110">
                    <ZoomIn className="w-6 h-6" />
                  </div>
                )}

                {/* Navigation arrows - Enhanced */}
                {images.length > 1 && (
                  <>
                    <button
                      onClick={(e) => { e.stopPropagation(); setSelectedImageIndex(prev => prev > 0 ? prev - 1 : images.length - 1); }}
                      className="absolute left-4 top-1/2 -translate-y-1/2 bg-white/95 hover:bg-white p-4 rounded-2xl shadow-2xl opacity-0 group-hover:opacity-100 transition-all duration-300 hover:scale-110 border border-gray-200"
                    >
                      <ChevronLeft className="w-6 h-6 text-gray-800" />
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); setSelectedImageIndex(prev => prev < images.length - 1 ? prev + 1 : 0); }}
                      className="absolute right-4 top-1/2 -translate-y-1/2 bg-white/95 hover:bg-white p-4 rounded-2xl shadow-2xl opacity-0 group-hover:opacity-100 transition-all duration-300 hover:scale-110 border border-gray-200"
                    >
                      <ChevronRight className="w-6 h-6 text-gray-800" />
                    </button>
                  </>
                )}

                {/* Badges - Enhanced */}
                <div className="absolute top-6 left-6 flex flex-col gap-3 z-10">
                  {!productAvailable && (
                    <span className="px-4 py-2 bg-gray-800/90 text-white text-sm font-bold rounded-full shadow-lg backdrop-blur-sm">
                      Indisponible
                    </span>
                  )}
                  {productAvailable && productOutOfStock && (
                    <span className="px-4 py-2 bg-red-600 text-white text-sm font-bold rounded-full shadow-lg backdrop-blur-sm">
                      Rupture de stock
                    </span>
                  )}
                  {hasPromo() && canOrder && (
                    <span className="px-4 py-2 bg-gradient-to-r from-red-500 to-red-600 text-white text-sm font-bold rounded-full shadow-lg backdrop-blur-sm animate-pulse">
                      -{getDiscountPercent()}% OFF
                    </span>
                  )}
                  {canOrder && (
                    <span className="px-4 py-2 bg-gradient-to-r from-green-500 to-green-600 text-white text-sm font-bold rounded-full shadow-lg backdrop-blur-sm flex items-center gap-2">
                      <span className="w-2 h-2 bg-white rounded-full animate-pulse"></span>
                      En stock
                    </span>
                  )}
                </div>

              </div>
            </div>

            {/* Thumbnails - Single horizontal line */}
            <div className="flex gap-3 mt-4 overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-gray-100">
              {images.slice(0, 5).map((img, idx) => (
                <button
                  key={idx}
                  onClick={() => setSelectedImageIndex(idx)}
                  className={`flex-shrink-0 w-20 h-20 bg-white rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${selectedImageIndex === idx ? 'border-[#0f4c2b] shadow-lg ring-2 ring-[#0f4c2b]/20 scale-110' : 'border-gray-200 hover:border-gray-400 hover:scale-105'
                    }`}
                >
                  <img src={img} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          </div>

          {/* Product Info */}
          <div className="space-y-5">
            {/* Category badges — primary + extra from product_categories */}
            {(() => {
              const allCategories: { id: number; name: string; slug: string }[] = []
              if (product.category && typeof product.category === 'object') {
                allCategories.push(product.category as any)
              }
              const extras: any[] = (product as any).extra_categories || []
              extras.forEach((ec: any) => {
                const cat = ec.category
                if (cat && !allCategories.find(c => c.id === cat.id)) {
                  allCategories.push(cat)
                }
              })
              if (allCategories.length === 0 && product.category) {
                return (
                  <span className="inline-block px-3 py-1 bg-[#0f4c2b]/10 text-[#0f4c2b] text-sm font-medium rounded-full">
                    {typeof product.category === 'string' ? product.category : (product.category as any).name}
                  </span>
                )
              }
              return (
                <div className="flex flex-wrap gap-2">
                  {allCategories.map(cat => (
                    <span key={cat.id} className="inline-block px-3 py-1 bg-[#0f4c2b]/10 text-[#0f4c2b] text-sm font-medium rounded-full">
                      {cat.name}
                    </span>
                  ))}
                </div>
              )
            })()}

            <h1 className="text-2xl lg:text-3xl font-bold text-gray-900">{product.name}</h1>

            {/* Rating */}
            {reviews.length > 0 && (
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1">
                  {[...Array(5)].map((_, i) => (
                    <Star key={i} className={`w-5 h-5 ${i < Math.round(parseFloat(averageRating)) ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300'}`} />
                  ))}
                </div>
                <span className="text-sm text-gray-500">({reviews.length} avis)</span>
              </div>
            )}

            {/* Store link */}
            {(product.shop || product.store) && (
              <Link
                to={`/shops/${(product.shop || product.store).slug || (product.shop || product.store).id}`}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-gray-50 border border-gray-100 hover:border-gray-200 rounded-2xl text-gray-700 hover:bg-gray-100 transition-all font-medium text-sm w-fit mt-1"
              >
                <Store className="h-4.5 w-4.5 text-green-600" />
                <span>Vendu par : <strong className="text-gray-900">{(product.shop || product.store).name}</strong></span>
                <ChevronRight className="w-4 h-4 text-gray-400" />
              </Link>
            )}

            {/* Price */}
            <div className="py-4 border-y border-gray-200">
              <div className="flex items-baseline gap-3">
                <span className={`text-3xl font-black ${hasPromo() ? 'text-red-500' : 'text-[#0f4c2b]'}`}>
                  {formatPrice(getPrice())}
                </span>
                {hasPromo() && getPrice() < getRegularDisplayPrice() && (
                  <>
                    <span className="text-lg text-gray-400 line-through">
                      {formatPrice(getRegularDisplayPrice())}
                    </span>
                    <span className="px-2 py-1 bg-red-100 text-red-600 text-sm font-bold rounded">
                      -{getDiscountPercent()}%
                    </span>
                  </>
                )}
              </div>
              {/* Promo countdown */}
              {hasPromo() && (product as any)?.promo_end_date && (
                <div className="mt-3">
                  <p className="text-xs text-orange-600 font-medium mb-2">⏰ Offre limitée :</p>
                  <PromoCountdown endDate={(product as any).promo_end_date} />
                </div>
              )}
            </div>

            {/* Description */}
            <div>
              <h3 className="font-semibold text-gray-900 mb-2">Description</h3>
              <p className="text-gray-600 leading-relaxed text-sm">
                {product.description || 'Aucune description disponible pour ce produit.'}
              </p>
            </div>

            {/* Product Characteristics/Features */}
            {(product as any).features && (product as any).features.length > 0 && (
              <div className="bg-gray-50 rounded-xl p-4 space-y-2">
                <h3 className="font-semibold text-gray-900 mb-3">Caractéristiques</h3>
                <div className="space-y-2">
                  {(product as any).features.map((feature: any) => (
                    <div key={feature.id} className="flex justify-between items-center py-2 border-b border-gray-200 last:border-0">
                      <span className="text-sm font-medium text-gray-700">{feature.name}</span>
                      <span className="text-sm text-gray-900 font-semibold">{feature.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Product Features/Characteristics */}
            <div className="grid grid-cols-2 gap-3">
              {(product as any).delivery_time && (
                <div className="flex items-center gap-2 p-2 bg-gray-50 rounded-lg">
                  <Truck className="w-5 h-5 text-green-600" />
                  <div>
                    <p className="text-xs font-medium text-gray-900">Livraison rapide</p>
                    <p className="text-xs text-gray-500">Sous {(product as any).delivery_time}</p>
                  </div>
                </div>
              )}
              {(product as any).warranty_duration && (
                <div className="flex items-center gap-2 p-2 bg-gray-50 rounded-lg">
                  <Shield className="w-5 h-5 text-green-600" />
                  <div>
                    <p className="text-xs font-medium text-gray-900">Garantie</p>
                    <p className="text-xs text-gray-500">{(product as any).warranty_duration}</p>
                  </div>
                </div>
              )}
              {(product as any).return_policy && (
                <div className="flex items-center gap-2 p-2 bg-gray-50 rounded-lg">
                  <RefreshCw className="w-5 h-5 text-green-600" />
                  <div>
                    <p className="text-xs font-medium text-gray-900">Retour facile</p>
                    <p className="text-xs text-gray-500">Sous {(product as any).return_policy}</p>
                  </div>
                </div>
              )}
              {(product as any).is_authentic && (
                <div className="flex items-center gap-2 p-2 bg-gray-50 rounded-lg">
                  <Check className="w-5 h-5 text-green-600" />
                  <div>
                    <p className="text-xs font-medium text-gray-900">Authentique</p>
                    <p className="text-xs text-gray-500">100% original</p>
                  </div>
                </div>
              )}
            </div>

            {/* Product Variants */}
            {(product as any).variants && (product as any).variants.length > 0 && (
              <div className="space-y-4">
                <h3 className="font-semibold text-gray-900">Variantes disponibles</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(product as any).variants.map((variant: any) => {
                    const optionValues = variant.option_values || {}
                    const variantName = Object.entries(optionValues).map(([key, value]) => `${key}: ${value}`).join(', ')
                    const priceModifier = parseFloat(variant.price_modifier || '0')
                    const finalPrice = getEffectivePrice(product, variant.id)
                    const isVariantAvailable = variant.stock > 0 && variant.is_active !== false

                    return (
                      <button
                        type="button"
                        aria-pressed={selectedVariantId === variant.id}
                        disabled={whatsappLoading || !isVariantAvailable}
                        onClick={() => setSelectedVariantId(variant.id)}
                        key={variant.id}
                        className={`border-2 rounded-xl p-3 text-left hover:border-[#0f4c2b] transition-all cursor-pointer group disabled:opacity-50 ${selectedVariantId === variant.id ? 'border-[#0f4c2b] bg-green-50' : 'border-gray-200'}`}
                      >
                        <div className="flex items-start gap-3">
                          {/* Variant Image */}
                          {variant.image_url && (
                            <div className="w-16 h-16 rounded-lg overflow-hidden bg-gray-100 flex-shrink-0">
                              <img
                                src={variant.image_url}
                                alt={variantName}
                                className="w-full h-full object-cover"
                              />
                            </div>
                          )}

                          {/* Variant Info */}
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-gray-900 text-sm truncate">
                              {variantName || variant.sku || 'Variante'}
                            </p>

                            {/* Price */}
                            <div className="flex items-center gap-2 mt-1">
                              <span className="text-[#0f4c2b] font-bold text-sm">
                                {formatPrice(finalPrice)}
                              </span>
                              {priceModifier !== 0 && (
                                <span className={`text-xs ${priceModifier > 0 ? 'text-orange-600' : 'text-green-600'}`}>
                                  {priceModifier > 0 ? '+' : ''}{formatPrice(priceModifier)}
                                </span>
                              )}
                            </div>

                            {/* Stock */}
                            <div className="flex items-center gap-2 mt-1">
                              {variant.stock > 0 ? (
                                <span className="text-xs text-green-600 font-medium">
                                  ✓ En stock ({variant.stock} unités)
                                </span>
                              ) : (
                                <span className="text-xs text-red-600 font-medium">
                                  ✗ Rupture de stock
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Product Options */}
            {(product as any).options && (product as any).options.length > 0 && (
              <div className="space-y-3">
                {(product as any).options.map((option: any) => (
                  <div key={option.id}>
                    <h3 className="font-semibold text-gray-900 text-sm mb-2">{option.name}</h3>
                    <div className="flex flex-wrap gap-2">
                      {option.values && option.values.map((value: string, idx: number) => (
                        <button
                          key={idx}
                          className="px-3 py-1.5 border-2 border-gray-200 rounded-lg text-sm hover:border-[#0f4c2b] transition-colors"
                        >
                          {value}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Unavailable / Out-of-stock notice */}
            {!productAvailable ? (
              <div className="p-4 bg-gray-100 border border-gray-300 rounded-xl text-gray-800">
                <p className="font-semibold text-sm">Produit actuellement indisponible</p>
                <p className="text-xs text-gray-600 mt-0.5">
                  Ce produit a été temporairement retiré de la vente par le vendeur et ne peut pas être commandé.
                </p>
              </div>
            ) : productOutOfStock ? (
              <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-800">
                <p className="font-semibold text-sm">Rupture de stock</p>
                <p className="text-xs text-red-600 mt-0.5">
                  Ce produit n'est plus disponible en stock pour le moment.
                </p>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-green-500 animate-pulse"></div>
                <span className="text-sm text-gray-600">En stock</span>
              </div>
            )}

            {/* Quantity selector */}
            <div className="flex items-center gap-4">
              <label className="font-medium text-gray-700 text-sm">Quantité :</label>
              <div className="flex items-center border border-gray-300 rounded-lg overflow-hidden">
                <button
                  disabled={!canOrder}
                  onClick={() => setQuantity(q => Math.max(1, q - 1))}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 transition-colors font-bold disabled:opacity-50"
                >
                  -
                </button>
                <input
                  type="number"
                  min="1"
                  max="100"
                  disabled={!canOrder}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.min(100, Math.max(1, parseInt(e.target.value, 10) || 1)))}
                  className="w-16 px-2 py-2 text-center border-0 focus:outline-none focus:ring-0 font-semibold disabled:opacity-50"
                />
                <button
                  disabled={!canOrder}
                  onClick={() => setQuantity(q => Math.min(100, q + 1))}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 transition-colors font-bold disabled:opacity-50"
                >
                  +
                </button>
              </div>
            </div>

            {/* Action buttons */}
            <div className="space-y-3 pt-2">
              <div className="flex gap-3">
                <Button
                  onClick={handleAddToCart}
                  disabled={!canOrder}
                  className="flex-1 bg-[#0f4c2b] hover:bg-[#1a5f3a] text-white py-3 rounded-xl font-semibold transition-all hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
                  size="lg"
                >
                  <ShoppingCart className="h-5 w-5 mr-2" />
                  {!productAvailable ? 'Indisponible' : productOutOfStock ? 'Rupture de stock' : 'Ajouter au panier'}
                </Button>
                <Button
                  onClick={handleBuyNow}
                  disabled={!canOrder}
                  className="flex-1 bg-orange-500 hover:bg-orange-600 text-white py-3 rounded-xl font-semibold transition-all hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
                  size="lg"
                >
                  Commander
                </Button>
              </div>

              <button
                onClick={handleWhatsAppOrder}
                disabled={!canOrder || whatsappLoading || request.submitted}
                className="w-full flex items-center justify-center gap-2 bg-green-500 hover:bg-green-600 text-white py-3 rounded-xl font-semibold transition-all hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <MessageCircle className="h-5 w-5" />
                Demander via WhatsApp
              </button>
              <p className="mt-2 text-sm text-gray-600">Demande à confirmer, stock non réservé.</p>
              {request.error && !showPhonePopup && <p role="alert" className="mt-2 text-red-600">{request.error}</p>}
              {request.receipt && <WhatsAppRequestResult receipt={request.receipt} />}

              <div className="flex gap-3">
                <button
                  onClick={handleLike}
                  className={`flex-1 flex items-center justify-center gap-2 p-3 border-2 rounded-xl transition-all ${isLiked
                    ? 'border-red-500 bg-red-50 text-red-500'
                    : 'border-gray-200 hover:border-red-300 hover:bg-red-50 hover:text-red-500'
                    }`}
                >
                  <Heart className={`h-5 w-5 ${isLiked ? 'fill-current' : ''}`} />
                  <span className="text-sm font-medium">{isLiked ? 'Favori' : 'Ajouter aux favoris'}</span>
                </button>
                <button
                  onClick={handleShare}
                  className="flex-1 flex items-center justify-center gap-2 p-3 border-2 border-gray-200 rounded-xl hover:border-blue-300 hover:bg-blue-50 hover:text-blue-500 transition-all"
                >
                  <Share2 className="h-5 w-5" />
                  <span className="text-sm font-medium">Partager</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Section Avis et Commentaires */}
        <div className="mt-16 bg-white rounded-2xl shadow-sm p-6 md:p-8">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
            <div>
              <h2 className="text-2xl font-bold text-gray-900">Avis clients</h2>
              <p className="text-gray-500">{reviews.length} avis sur ce produit</p>
            </div>
            <button
              onClick={() => user ? setShowReviewForm(!showReviewForm) : setShowLoginPopup(true)}
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#0f4c2b] text-white rounded-full font-semibold hover:bg-[#1a5f3a] transition-colors"
            >
              <Star className="w-5 h-5" />
              Donner mon avis
            </button>
          </div>

          {/* Résumé des notes */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-8 pb-8 border-b border-gray-100">
            {/* Note moyenne */}
            <div className="text-center md:text-left">
              <div className="flex items-center justify-center md:justify-start gap-2 mb-2">
                <span className="text-5xl font-bold text-gray-900">{averageRating}</span>
                <div className="flex flex-col">
                  <div className="flex">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`w-5 h-5 ${star <= Math.round(Number(averageRating)) ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300'}`}
                      />
                    ))}
                  </div>
                  <span className="text-sm text-gray-500">{reviews.length} avis</span>
                </div>
              </div>
            </div>

            {/* Distribution des notes */}
            <div className="col-span-2">
              {ratingDistribution.map(({ star, count, percentage }) => (
                <div key={star} className="flex items-center gap-3 mb-2">
                  <span className="text-sm text-gray-600 w-12">{star} étoile{star > 1 ? 's' : ''}</span>
                  <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-yellow-400 rounded-full transition-all"
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                  <span className="text-sm text-gray-500 w-8">{count}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Formulaire d'avis */}
          {showReviewForm && (
            <div className="mb-8 p-6 bg-gray-50 rounded-xl">
              <h3 className="font-semibold text-gray-900 mb-4">Partagez votre expérience</h3>

              {/* Sélection des étoiles */}
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">Votre note</label>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setNewReview({ ...newReview, rating: star })}
                      className="p-1 hover:scale-110 transition-transform"
                    >
                      <Star
                        className={`w-8 h-8 ${star <= newReview.rating ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300 hover:text-yellow-300'}`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              {/* Commentaire */}
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">Votre commentaire</label>
                <textarea
                  value={newReview.comment}
                  onChange={(e) => setNewReview({ ...newReview, comment: e.target.value })}
                  placeholder="Partagez votre expérience avec ce produit..."
                  rows={4}
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0f4c2b]/20 focus:border-[#0f4c2b] resize-none"
                />
              </div>

              {/* Boutons */}
              <div className="flex gap-3">
                <button
                  onClick={handleSubmitReview}
                  className="px-6 py-2 bg-[#0f4c2b] text-white rounded-full font-medium hover:bg-[#1a5f3a] transition-colors"
                >
                  Publier mon avis
                </button>
                <button
                  onClick={() => setShowReviewForm(false)}
                  className="px-6 py-2 border border-gray-200 rounded-full font-medium hover:bg-gray-50 transition-colors"
                >
                  Annuler
                </button>
              </div>
            </div>
          )}

          {/* Liste des avis */}
          <div className="space-y-6">
            {reviews.map((review) => (
              <div key={review.id} className="pb-6 border-b border-gray-100 last:border-0">
                <div className="flex items-start gap-4">
                  {/* Avatar */}
                  <div className="flex-shrink-0">
                    {review.avatar ? (
                      <img src={review.avatar} alt={review.user} className="w-12 h-12 rounded-full object-cover" />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#0f4c2b] to-[#1a5f3a] flex items-center justify-center text-white font-semibold">
                        {review.user.charAt(0)}
                      </div>
                    )}
                  </div>

                  {/* Contenu */}
                  <div className="flex-1">
                    <div className="flex items-center justify-between mb-1">
                      <h4 className="font-semibold text-gray-900">{review.user}</h4>
                      <span className="text-sm text-gray-400">
                        {new Date(review.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}
                      </span>
                    </div>

                    {/* Étoiles */}
                    <div className="flex gap-0.5 mb-2">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className={`w-4 h-4 ${star <= review.rating ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300'}`}
                        />
                      ))}
                    </div>

                    {/* Commentaire */}
                    <p className="text-gray-600 mb-3">{review.comment}</p>

                    {/* Actions */}
                    <div className="flex items-center gap-4">
                      <button className="text-sm text-gray-500 hover:text-[#0f4c2b] flex items-center gap-1">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 10h4.764a2 2 0 011.789 2.894l-3.5 7A2 2 0 0115.263 21h-4.017c-.163 0-.326-.02-.485-.06L7 20m7-10V5a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.905 0 .714-.211 1.412-.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5" />
                        </svg>
                        Utile ({review.helpful})
                      </button>
                      <button className="text-sm text-gray-500 hover:text-red-500">
                        Signaler
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Voir plus d'avis */}
          {reviews.length > 4 && (
            <div className="text-center mt-6">
              <button className="text-[#0f4c2b] font-medium hover:underline">
                Voir tous les avis ({reviews.length})
              </button>
            </div>
          )}
        </div>

        {/* Similar Products */}
        {similarProducts.length > 0 && (
          <div className="mt-16">
            <h2 className="text-2xl font-bold text-gray-900 mb-6">Produits similaires</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {similarProducts.map((relProduct) => {
                const productImages = relProduct.media || (relProduct as any).images || []
                const imageUrl = productImages[0]?.image_url || productImages[0]?.file
                const baseUrl = import.meta.env.VITE_API_BASE_URL || 'https://buymore-api-production.up.railway.app'
                const fullImageUrl = imageUrl ? (imageUrl.startsWith('http') ? imageUrl : `${baseUrl}${imageUrl.startsWith('/') ? '' : '/'}${imageUrl}`) : null

                return (
                  <Link
                    key={relProduct.id}
                    to={`/products/${relProduct.slug || relProduct.id}`}
                    className="group bg-white rounded-xl overflow-hidden shadow-sm hover:shadow-lg transition-all"
                  >
                    <div className="aspect-square bg-gray-100 overflow-hidden">
                      {fullImageUrl ? (
                        <img
                          src={fullImageUrl}
                          alt={relProduct.name}
                          className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Package className="w-12 h-12 text-gray-300" />
                        </div>
                      )}
                    </div>
                    <div className="p-3">
                      <h3 className="font-medium text-gray-900 text-sm line-clamp-2 group-hover:text-green-600 transition-colors">{relProduct.name}</h3>
                      <p className="text-green-600 font-bold text-sm mt-1">{formatPrice(relProduct.base_price)}</p>
                    </div>
                  </Link>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* Image Zoom Modal */}
      {showImageModal && (
        <div
          className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center animate-in fade-in duration-200"
          onClick={() => setShowImageModal(false)}
        >
          {/* Close button with tooltip */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              setShowImageModal(false);
            }}
            className="absolute top-4 right-4 text-white hover:text-red-400 p-3 bg-red-500/80 hover:bg-red-600 rounded-full backdrop-blur-sm transition-all z-[60] shadow-lg"
            title="Fermer (Esc)"
          >
            <X className="w-6 h-6" />
          </button>

          {/* Navigation arrows with keyboard hints */}
          {images.length > 1 && (
            <>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setModalImageIndex(prev => prev > 0 ? prev - 1 : images.length - 1);
                }}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-white hover:text-gray-300 p-4 bg-white/10 hover:bg-white/20 rounded-full backdrop-blur-sm transition-all hover:scale-110 z-[60] shadow-lg"
                title="Précédent (←)"
              >
                <ChevronLeft className="w-8 h-8" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setModalImageIndex(prev => prev < images.length - 1 ? prev + 1 : 0);
                }}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-white hover:text-gray-300 p-4 bg-white/10 hover:bg-white/20 rounded-full backdrop-blur-sm transition-all hover:scale-110 z-[60] shadow-lg"
                title="Suivant (→)"
              >
                <ChevronRight className="w-8 h-8" />
              </button>
            </>
          )}

          {/* Image counter with product name */}
          <div className="absolute top-4 left-1/2 -translate-x-1/2 text-white bg-black/70 px-6 py-2 rounded-full backdrop-blur-sm shadow-lg z-[60] pointer-events-none">
            <div className="text-center">
              <div className="text-sm font-medium">{product?.name}</div>
              <div className="text-xs text-gray-300 mt-0.5">{modalImageIndex + 1} / {images.length}</div>
            </div>
          </div>

          {/* Main image with loading state */}
          <div className="max-w-7xl max-h-[90vh] w-full h-full flex items-center justify-center p-4">
            <div className="relative">
              {imageLoading && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white"></div>
                </div>
              )}
              <img
                src={images[modalImageIndex]}
                alt={product?.name}
                className="max-w-full max-h-full object-contain transition-opacity duration-300"
                onLoadStart={() => setImageLoading(true)}
                onLoad={() => setImageLoading(false)}
                style={{ opacity: imageLoading ? 0.5 : 1 }}
              />
            </div>
          </div>

          {/* Thumbnails with smooth scrolling */}
          {images.length > 1 && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2 max-w-[90vw] overflow-x-auto px-4 pb-2 scrollbar-hide">
              {images.map((img, idx) => (
                <button
                  key={idx}
                  onClick={(e) => {
                    e.stopPropagation();
                    setModalImageIndex(idx);
                  }}
                  className={`w-20 h-20 flex-shrink-0 rounded-lg overflow-hidden border-2 transition-all ${modalImageIndex === idx
                    ? 'border-white scale-110 shadow-lg shadow-white/50'
                    : 'border-white/30 hover:border-white/60 hover:scale-105'
                    }`}
                >
                  <img src={img} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}

          {/* Help text */}
          <div className="absolute bottom-24 left-1/2 -translate-x-1/2 text-white/60 text-xs text-center">
            Utilisez les flèches ← → pour naviguer • Esc pour fermer
          </div>
        </div>
      )}

      {/* Login Popup */}
      <LoginPopup
        isOpen={showLoginPopup}
        onClose={() => setShowLoginPopup(false)}
        onSuccess={handleLoginSuccess}
        onGuestContinue={() => { setShowLoginPopup(false); navigate('/cart') }}
        message="Connectez-vous pour finaliser votre commande"
      />

      {/* WhatsApp Phone Popup for guests */}
      <WhatsAppPhonePopup
        isOpen={showPhonePopup}
        onClose={() => { if (!whatsappLoading) setShowPhonePopup(false) }}
        onSubmit={handlePhoneSubmit}
        isLoading={whatsappLoading}
        requestError={request.error}
      />
    </div>
  )
}
