import { useEffect, useMemo, useState } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { shopsService, Shop } from '@/lib/api/shopsService'
import { productsService, Product, isProductAvailableForClient, isProductOutOfStock } from '@/lib/api/productsService'
import { CardContent } from '@/components/Card'
import { SmartBackButton } from '@/components/SmartBackButton'
import { Package, Store, Star, ShoppingBag, Heart, ShoppingCart, Eye, ChevronRight, MapPin, ArrowLeft, MessageCircle, X } from 'lucide-react'
import { useFavoritesStore } from '@/store/favoritesStore'
import { useCartStore } from '@/store/cartStore'
import { useToast } from '@/components/Toast'
import { useAuthStore } from '@/store/authStore'
import { formatPrice } from '@/lib/utils'
import { apiClient } from '@/lib/api/apiClient'
import { recordShopView } from '@/lib/analytics/visitorSignals'

// Système de cache moderne en mémoire pour les pages boutique (TTL 3 minutes)
const shopPageCache = new Map<string, {
  shop: any;
  products: any[];
  totalCount: number;
  timestamp: number;
}>();
const CACHE_TTL = 3 * 60 * 1000;

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'https://buymore-api-production.up.railway.app'

const getProductImage = (product: Product | any): string | undefined => {
  // Backend returns 'images' from product_media, but interface uses 'media'
  const mediaArray = product.media || product.images || []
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

const getProductPrice = (product: Product | any): number => {
  return parseFloat(product.base_price) || 0
}

export function ShopDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [shop, setShop] = useState<Shop | any>(null)
  const [products, setProducts] = useState<(Product | any)[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('')
  const [loading, setLoading] = useState(true)
  const [hoveredProduct, setHoveredProduct] = useState<number | null>(null)
  const { toggleFavorite, isFavorite } = useFavoritesStore()
  const addItem = useCartStore((state) => state.addItem)
  const { showToast } = useToast()

  // Nouveaux états pour la pagination, le scroll infini et les avis
  const [totalCount, setTotalCount] = useState(0)
  const [currentPage, setCurrentPage] = useState(1)
  const [hasMore, setHasMore] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [showReviewsModal, setShowReviewsModal] = useState(false)
  const [shopReviews, setShopReviews] = useState<any[]>([])
  const [loadingReviews, setLoadingReviews] = useState(false)

  const { user } = useAuthStore()
  const [showAddReview, setShowAddReview] = useState(false)
  const [newReview, setNewReview] = useState({ rating: 0, comment: '' })
  const [submittingReview, setSubmittingReview] = useState(false)

  const handleSubmitShopReview = async () => {
    if (!user) {
      showToast('Veuillez vous connecter pour laisser un avis.', 'error')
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
      setSubmittingReview(true)
      const { reviewsService } = await import('@/lib/api/reviewsService')
      const response = await reviewsService.createShopReview(shop.id, newReview.rating, newReview.comment)
      
      if (!response.error) {
        showToast((response.data as any)?.message || (response as any).message || 'Votre avis a été soumis avec succès.', 'success')
        setNewReview({ rating: 0, comment: '' })
        setShowAddReview(false)
        // Refresh reviews list
        const refreshed = await reviewsService.getShopReviews(shop.id)
        if (refreshed.data?.results) {
          setShopReviews(refreshed.data.results)
        }
      } else {
        showToast(response.error, 'error')
      }
    } catch (err: any) {
      showToast(err.message || 'Erreur lors de la soumission de l\'avis', 'error')
    } finally {
      setSubmittingReview(false)
    }
  }

  const categoryOptions = useMemo(() => {
    const seen = new Map<string, string>()
    for (const product of products) {
      const slug = product.category?.slug || product.category_slug
      const name = product.category?.name || product.category_name
      if (slug && name && !seen.has(slug)) {
        seen.set(slug, name)
      }
    }
    return Array.from(seen.entries()).map(([slug, name]) => ({ slug, name }))
  }, [products])

  const filteredProducts = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase()
    return products.filter((product) => {
      const matchesCategory = !selectedCategory
        ? true
        : ((product.category?.slug || product.category_slug || '') === selectedCategory)
      const haystack = [
        product.name,
        product.category?.name,
        product.category_name,
        product.description,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      const matchesSearch = normalizedQuery.length === 0 || haystack.includes(normalizedQuery)
      return matchesCategory && matchesSearch
    })
  }, [products, searchQuery, selectedCategory])

  useEffect(() => {
    if (id) {
      // Réinitialiser les états lors du changement de boutique
      setShop(null)
      setProducts([])
      setTotalCount(0)
      setCurrentPage(1)
      setHasMore(true)
      setShopReviews([])
      loadShopData(1, false)
    }
  }, [id])

  useEffect(() => {
    if (shop?.id) {
      recordShopView(Number(shop.id), shop.slug, shop.name)
    }
  }, [shop?.id, shop?.slug, shop?.name])

  // Détecter le défilement pour le scroll infini
  useEffect(() => {
    const handleScroll = () => {
      if (!hasMore || loadingMore || loading) return

      const threshold = 400 // Charger 400px avant la fin
      const position = window.innerHeight + window.scrollY
      const height = document.documentElement.scrollHeight

      if (height - position < threshold) {
        loadShopData(currentPage + 1, true)
      }
    }

    window.addEventListener('scroll', handleScroll)
    return () => window.removeEventListener('scroll', handleScroll)
  }, [currentPage, hasMore, loadingMore, loading, id, products.length])

  const loadShopData = async (pageNum = 1, append = false) => {
    try {
      if (pageNum === 1 && !append) {
        // Tenter de lire dans le cache en mémoire
        const cached = shopPageCache.get(id!)
        if (cached && (Date.now() - cached.timestamp) < CACHE_TTL) {
          setShop(cached.shop)
          setProducts(cached.products)
          setTotalCount(cached.totalCount)
          setHasMore(cached.products.length < cached.totalCount)
          setLoading(false)
          return
        }
        setLoading(true)
      } else {
        setLoadingMore(true)
      }

      // 1. Récupérer la boutique
      let currentShop = shop
      if (!currentShop) {
        const shopResponse = await shopsService.getShopBySlugOrId(id!)
        if (shopResponse.data) {
          currentShop = shopResponse.data
          setShop(currentShop)
        } else {
          setShop(null)
          setProducts([])
          setLoading(false)
          return
        }
      }

      // 2. Charger les produits de cette page
      const productsResponse = await productsService.getProducts({ 
        store_id: currentShop.id,
        page: pageNum,
        page_size: 40,
        light: true
      })

      if (productsResponse.data) {
        const newProducts = productsResponse.data.results || (Array.isArray(productsResponse.data) ? productsResponse.data : [])
        const total = productsResponse.data.count || newProducts.length

        setProducts(prev => {
          const combined = append ? [...prev, ...newProducts] : newProducts
          const unique = combined.filter((p, i, self) => self.findIndex(t => t.id === p.id) === i)

          // Mettre en cache
          shopPageCache.set(id!, {
            shop: currentShop,
            products: unique,
            totalCount: total,
            timestamp: Date.now()
          })

          return unique
        })

        setTotalCount(total)
        setHasMore((append ? products.length + newProducts.length : newProducts.length) < total)
        setCurrentPage(pageNum)
      }
    } catch (err) {
      console.error('Error loading shop data:', err)
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }

  // Ouvrir le modal des avis de la boutique
  const handleOpenReviewsModal = async () => {
    setShowReviewsModal(true)
    if (shopReviews.length === 0 && shop?.id) {
      try {
        setLoadingReviews(true)
        const { reviewsService: apiReviewsService } = await import('@/lib/api/reviewsService')
        const response = await apiReviewsService.getShopReviews(shop.id)
        if (response.data?.results) {
          setShopReviews(response.data.results)
        }
      } catch (err) {
        console.error('Error fetching shop reviews:', err)
      } finally {
        setLoadingReviews(false)
      }
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="animate-pulse">
          <div className="h-48 md:h-64 bg-gray-200"></div>
          <div className="container mx-auto px-4 py-8">
            <div className="flex items-start gap-4 -mt-16">
              <div className="w-24 h-24 md:w-32 md:h-32 bg-gray-300 rounded-xl"></div>
              <div className="space-y-2 pt-20">
                <div className="h-8 bg-gray-200 rounded w-48"></div>
                <div className="h-4 bg-gray-200 rounded w-64"></div>
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="bg-gray-200 rounded-xl aspect-square"></div>
              ))}
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!shop) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <Store className="h-24 w-24 text-gray-300 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-gray-700 mb-2">Boutique introuvable</h2>
          <p className="text-gray-500 mb-6">Cette boutique n'existe pas ou a été supprimée.</p>
          <Link to="/shops" className="text-green-600 hover:underline font-medium">
            ← Retour aux boutiques
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Banner */}
      <div 
        className="h-48 md:h-64 bg-gradient-to-br from-green-600 via-green-500 to-emerald-600 relative"
        style={(shop.banner_url || shop.banner) ? { 
          backgroundImage: `url(${shop.banner_url || shop.banner})`, 
          backgroundSize: 'cover', 
          backgroundPosition: 'center' 
        } : {}}
      >
        <div className="absolute inset-0 bg-black/30"></div>
        {/* Smart Back Button */}
        <div className="absolute top-4 left-4 z-20">
          <SmartBackButton 
            className="bg-white/90 hover:bg-white text-gray-800 rounded-full shadow-lg" 
          />
        </div>
      </div>

      <div className="container mx-auto px-4">
        {/* Shop Header */}
        <div className="flex flex-col md:flex-row items-start gap-4 md:gap-6 -mt-12 md:-mt-16 relative z-10 mb-6">
          {/* Logo */}
          <div className="w-24 h-24 md:w-32 md:h-32 bg-white rounded-2xl shadow-xl overflow-hidden border-4 border-white flex-shrink-0">
            {(shop.logo_url || shop.logo) ? (
              <img src={shop.logo_url || shop.logo || ''} alt={shop.name} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-green-500 to-emerald-600 text-white">
                <Store className="h-10 w-10 md:h-12 md:w-12" />
              </div>
            )}
          </div>

          {/* Info */}
          <div className="flex-1 pt-2 md:pt-16">
            <div className="flex items-start justify-between">
              <div>
                <h1 className="text-2xl md:text-3xl font-bold text-gray-900 mb-1">{shop.name}</h1>
                {shop.description && (
                  <p className="text-gray-600 mb-3 max-w-2xl text-sm md:text-base">{shop.description}</p>
                )}
              </div>
              {shop.rating && (
                <button 
                  onClick={handleOpenReviewsModal}
                  className="flex items-center gap-1 bg-yellow-100 hover:bg-yellow-200 px-3 py-1 rounded-full transition-colors cursor-pointer group"
                  title="Voir les avis de la boutique"
                >
                  <Star className="w-4 h-4 text-yellow-500 fill-yellow-500 group-hover:scale-110 transition-transform" />
                  <span className="font-semibold text-yellow-700">{shop.rating}</span>
                </button>
              )}
            </div>
            
            <div className="flex flex-wrap items-center gap-3 text-sm text-gray-500">
              <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full ${
                shop.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
              }`}>
                <span className={`w-2 h-2 rounded-full ${shop.is_active ? 'bg-green-500' : 'bg-red-500'}`}></span>
                {shop.is_active ? 'Ouvert' : 'Fermé'}
              </span>
              <span className="flex items-center gap-1">
                <ShoppingBag className="w-4 h-4" />
                {totalCount} produit{totalCount > 1 ? 's' : ''}
              </span>
              {shop.address && (
                <span className="flex items-center gap-1">
                  <MapPin className="w-4 h-4" />
                  {shop.address}
                </span>
              )}
              <a 
                href="https://wa.me/22370796969" 
                target="_blank" 
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-green-600 hover:text-green-700 transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                +223 70 79 69 69
              </a>
            </div>
          </div>
        </div>

        {/* Products Section */}
        <div className="pb-12">
          <div className="flex flex-col gap-4 mb-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl md:text-2xl font-bold text-gray-900">Produits de la boutique</h2>
              <Link to="/shops" className="flex items-center gap-1 text-green-600 hover:text-green-700 text-sm font-medium">
                Toutes les boutiques <ChevronRight className="w-4 h-4" />
              </Link>
            </div>

            {products.length > 0 && (
              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 md:p-5">
                <div className="flex flex-col md:flex-row md:items-center gap-3 md:gap-4">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Rechercher dans cette boutique..."
                      className="w-full rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-800 outline-none transition focus:border-green-500 focus:bg-white focus:ring-4 focus:ring-green-100"
                    />
                  </div>
                  <div className="text-sm text-gray-500 whitespace-nowrap font-medium">
                    {filteredProducts.length} affiché{filteredProducts.length > 1 ? 's' : ''} sur un total de {totalCount}
                  </div>
                </div>

                {categoryOptions.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-2 pb-1">
                    <button
                      type="button"
                      onClick={() => setSelectedCategory('')}
                      className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium transition-all ${
                        !selectedCategory
                          ? 'bg-gradient-to-r from-green-600 to-emerald-500 text-white shadow-lg shadow-green-200'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      Toutes
                    </button>
                    {categoryOptions.map((category) => (
                      <button
                        key={category.slug}
                        type="button"
                        onClick={() => setSelectedCategory(category.slug)}
                        className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium transition-all ${
                          selectedCategory === category.slug
                            ? 'bg-gradient-to-r from-green-600 to-emerald-500 text-white shadow-lg shadow-green-200'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                        }`}
                      >
                        {category.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
          
          {products.length === 0 ? (
            <div className="text-center py-16 bg-white rounded-2xl shadow-sm">
              <Package className="h-16 w-16 text-gray-300 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-700 mb-2">Aucun produit disponible</h3>
              <p className="text-gray-500">Cette boutique n'a pas encore ajouté de produits.</p>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="text-center py-16 bg-white rounded-2xl shadow-sm">
              <Package className="h-16 w-16 text-gray-300 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-700 mb-2">Aucun produit ne correspond</h3>
              <p className="text-gray-500">Essayez une autre catégorie ou une autre recherche.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {filteredProducts.filter(isProductAvailableForClient).map((product) => {
                const outOfStock = isProductOutOfStock(product)
                return (
                <Link 
                  key={product.id} 
                  to={`/products/${product.slug || product.id}`}
                  className="group bg-white rounded-xl overflow-hidden hover:shadow-lg transition-all duration-300 border border-gray-100"
                  onMouseEnter={() => setHoveredProduct(product.id)}
                  onMouseLeave={() => setHoveredProduct(null)}
                >
                  <div className="relative aspect-square bg-gray-100 overflow-hidden">
                    {outOfStock && (
                      <span className="absolute top-2 left-2 z-10 bg-red-600 text-white text-xs font-bold px-2.5 py-1 rounded-full shadow">
                        Rupture de stock
                      </span>
                    )}
                    {getProductImage(product) ? (
                      <img
                        src={getProductImage(product)}
                        alt={product.name}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-gray-300">
                        <Package className="h-12 w-12" />
                      </div>
                    )}
                    
                    {/* Quick Actions */}
                    <div className={`absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-2 transition-all duration-300 ${
                      hoveredProduct === product.id ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
                    }`}>
                      <button 
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          const added = toggleFavorite(product);
                          showToast(added ? 'Ajouté aux favoris !' : 'Retiré des favoris', 'success');
                        }}
                        className={`w-8 h-8 rounded-full shadow flex items-center justify-center transition-colors ${
                          isFavorite(product.id) ? 'bg-red-500 text-white' : 'bg-white hover:bg-red-500 hover:text-white'
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${isFavorite(product.id) ? 'fill-current' : ''}`} />
                      </button>
                      {!outOfStock && (
                        <button
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (isProductOutOfStock(product)) {
                              showToast('Ce produit est en rupture de stock.', 'error');
                              return;
                            }
                            if (Array.isArray((product as any).variants) && (product as any).variants.length > 0) {
                              showToast('Veuillez choisir une variante sur la fiche produit.', 'info');
                              navigate(`/products/${product.slug || product.id}`);
                              return;
                            }
                            addItem(product, 1);
                            showToast(`${product.name} ajouté au panier !`, 'success');
                          }}
                          className="w-8 h-8 rounded-full bg-white shadow flex items-center justify-center hover:bg-green-500 hover:text-white transition-colors"
                        >
                          <ShoppingCart className="w-4 h-4" />
                        </button>
                      )}
                      <button 
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          navigate(`/products/${product.slug || product.id}`);
                        }}
                        className="w-8 h-8 rounded-full bg-white shadow flex items-center justify-center hover:bg-blue-500 hover:text-white transition-colors"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <CardContent className="p-3">
                    <h3 className="font-medium text-gray-900 text-sm mb-1 line-clamp-2 group-hover:text-green-600 transition-colors">
                      {product.name}
                    </h3>
                    <div className="flex items-center gap-1 mb-1">
                      {[...Array(5)].map((_, i) => (
                        <Star key={i} className={`w-3 h-3 ${i < 4 ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300'}`} />
                      ))}
                    </div>
                    <p className="text-green-600 font-bold">
                      {formatPrice(getProductPrice(product))}
                    </p>
                  </CardContent>
                </Link>
              )})}
            </div>
          )}

          {/* Indicateur de chargement de la pagination */}
          {loadingMore && (
            <div className="flex justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#0f4c2b]"></div>
            </div>
          )}
        </div>
      </div>

      {/* Modal des avis de la boutique */}
      {showReviewsModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[150] p-4" onClick={() => setShowReviewsModal(false)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl animate-in fade-in zoom-in duration-200 overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="p-5 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-gray-900">Avis clients - {shop.name}</h3>
                <p className="text-xs text-gray-400 mt-0.5">Note globale : {(shop.rating !== undefined && shop.rating !== null) ? Number(shop.rating).toFixed(1) : '0.0'} / 5 ({shop.reviews_count || 0} avis)</p>
              </div>
              <button onClick={() => setShowReviewsModal(false)} className="p-2 hover:bg-gray-100 rounded-xl transition-colors text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            {showAddReview ? (
              <div className="p-5 space-y-4">
                <h4 className="font-semibold text-gray-900 text-base">Rédiger un avis sur la boutique</h4>
                
                {/* Note */}
                <div>
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Votre note</label>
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
                <div>
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Votre commentaire</label>
                  <textarea
                    value={newReview.comment}
                    onChange={(e) => setNewReview({ ...newReview, comment: e.target.value })}
                    placeholder="Partagez votre expérience avec cette boutique..."
                    className="w-full border border-gray-200 rounded-xl p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#0f4c2b] min-h-[100px]"
                  />
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    onClick={handleSubmitShopReview}
                    disabled={submittingReview}
                    className="flex-1 bg-[#0f4c2b] hover:bg-[#0b3820] text-white py-2 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50"
                  >
                    {submittingReview ? 'Envoi...' : 'Publier mon avis'}
                  </button>
                  <button
                    onClick={() => setShowAddReview(false)}
                    className="px-4 py-2 border border-gray-300 text-gray-700 rounded-xl text-sm font-medium hover:bg-gray-50 transition-colors"
                  >
                    Annuler
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-5 max-h-[400px] overflow-y-auto space-y-4">
                {loadingReviews ? (
                  <div className="flex justify-center py-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-600"></div>
                  </div>
                ) : shopReviews.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    <Star className="w-12 h-12 text-gray-200 mx-auto mb-2" />
                    <p>Aucun avis n'a encore été publié pour cette boutique.</p>
                  </div>
                ) : (
                  shopReviews.map((r) => (
                    <div key={r.id} className="pb-4 border-b border-gray-100 last:border-0 last:pb-0">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-semibold text-gray-900 text-sm">
                          {r.user ? `${r.user.first_name || ''} ${r.user.last_name?.charAt(0) || ''}.` : 'Anonyme'}
                        </span>
                        <span className="text-xs text-gray-400">{new Date(r.created_at).toLocaleDateString()}</span>
                      </div>
                      <div className="flex items-center gap-1 mb-1.5">
                        {[...Array(5)].map((_, i) => (
                          <Star key={i} className={`w-3.5 h-3.5 ${i < r.rating ? 'text-yellow-400 fill-yellow-400' : 'text-gray-200'}`} />
                        ))}
                      </div>
                      {r.product && (
                        <p className="text-xs text-green-700 font-medium mb-1.5">Produit : {r.product.name}</p>
                      )}
                      <p className="text-sm text-gray-600 leading-relaxed">{r.comment}</p>
                    </div>
                  ))
                )}
              </div>
            )}
            <div className="p-4 border-t border-gray-100 bg-gray-50 flex justify-between items-center">
              {!showAddReview && user && (
                <button
                  onClick={() => setShowAddReview(true)}
                  className="px-4 py-2 bg-yellow-100 hover:bg-yellow-200 text-yellow-800 rounded-xl text-sm font-semibold transition-colors flex items-center gap-1.5"
                >
                  <Star className="w-4 h-4 fill-yellow-500 text-yellow-500" />
                  Rédiger un avis
                </button>
              )}
              <div className="flex-1 flex justify-end">
                <button onClick={() => setShowReviewsModal(false)} className="px-5 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-xl text-sm font-medium transition-colors">
                  Fermer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
