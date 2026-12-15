import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Percent, Clock, ShoppingCart, Zap, Gift, Tag, ArrowRight } from 'lucide-react'
import { productsService, Product, isProductAvailableForClient } from '../lib/api/productsService'
import { homepageService, getActiveFeaturedProducts } from '../lib/api/homepageService'
import { IS_CHRISTMAS_THEME } from '../config/seasonalTheme'
import { ChristmasSnow } from '../components/ChristmasSnow'
import { formatPrice } from '@/lib/utils'


// Helper to get price as number
const getPrice = (product: Product): number => {
  return parseFloat(product.base_price) || 0
}

// Helper to get promo_price
const getPromoPrice = (product: Product): number => {
  return parseFloat((product as any).promo_price) || 0
}

// Helper to check if product has a real discount (promo_price < base_price) and promo is active
const hasRealDiscount = (product: Product): boolean => {
  const basePrice = getPrice(product)
  const promoPrice = getPromoPrice(product)
  if (promoPrice <= 0 || promoPrice >= basePrice) return false
  
  // Check promo date validity
  const now = new Date()
  const startDate = (product as any).promo_start_date ? new Date((product as any).promo_start_date) : null
  const endDate = (product as any).promo_end_date ? new Date((product as any).promo_end_date) : null
  
  if (startDate && now < startDate) return false
  if (endDate && now > endDate) return false
  
  return true
}

// Helper to calculate discount percentage
const getDiscountPercent = (product: Product): number => {
  const basePrice = getPrice(product)
  const promoPrice = getPromoPrice(product)
  if (promoPrice > 0 && promoPrice < basePrice) {
    return Math.round(((basePrice - promoPrice) / basePrice) * 100)
  }
  return 0
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'https://buymore-api-production.up.railway.app'

// Helper to get image URL
const getImageUrl = (product: Product): string | undefined => {
  const mediaArray = product.media || product.images || []
  if (!mediaArray || mediaArray.length === 0) return undefined
  const primaryImage = mediaArray.find(m => m.is_primary) || mediaArray[0]
  let url = primaryImage?.image_url || primaryImage?.file
  if (!url) return undefined
  // Convertir http:// en https:// pour éviter le blocage mixed content
  if (url.startsWith('http://')) {
    url = url.replace('http://', 'https://')
  }
  if (url.startsWith('https://')) return url
  return `${API_BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`
}

export function DealsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [products, setProducts] = useState<Product[]>([])
  const [christmasProducts, setChristmasProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)

  const requestedNoelSection = IS_CHRISTMAS_THEME && searchParams.get('section') === 'noel'
  const showNoelTab = IS_CHRISTMAS_THEME && christmasProducts.length > 0
  const isNoelActive = requestedNoelSection && christmasProducts.length > 0

  const handleSelectSection = (nextSection: 'all' | 'noel') => {
    const nextParams = new URLSearchParams(searchParams)
    if (nextSection === 'noel') {
      nextParams.set('section', 'noel')
    } else {
      nextParams.delete('section')
    }
    setSearchParams(nextParams, { replace: true })
  }

  useEffect(() => {
    loadProducts()
  }, [])

  const loadProducts = async () => {
    try {
      setLoading(true)
      // Charger en parallèle les promotions et la sélection Spécial Noël de la homepage
      const [response, homepageRes] = await Promise.all([
        productsService.getProducts({ page: 1, limit: 100, is_on_promo: true }),
        IS_CHRISTMAS_THEME
          ? homepageService.getHomepageContent().catch(() => ({ data: null }))
          : Promise.resolve({ data: null }),
      ])

      let allProducts: Product[] = []
      if (response.data?.results && response.data.results.length > 0) {
        allProducts = response.data.results
      } else if (Array.isArray(response.data) && response.data.length > 0) {
        allProducts = response.data as Product[]
      }

      // Filtrer côté client aussi pour vérifier la disponibilité et la validité des dates de promo
      const validPromos = allProducts.filter((p) => isProductAvailableForClient(p) && hasRealDiscount(p))
      setProducts(validPromos)

      const activeNoel = getActiveFeaturedProducts(homepageRes.data?.featuredProducts?.noel) as unknown as Product[]
      setChristmasProducts(activeNoel)
    } catch (error) {
      console.error('DealsPage error:', error)
      setProducts([])
      setChristmasProducts([])
    } finally {
      setLoading(false)
    }
  }

  // Countdown timer component
  const CountdownTimer = () => {
    const [timeLeft, setTimeLeft] = useState({
      hours: 23,
      minutes: 59,
      seconds: 59
    })

    useEffect(() => {
      const timer = setInterval(() => {
        setTimeLeft(prev => {
          if (prev.seconds > 0) {
            return { ...prev, seconds: prev.seconds - 1 }
          } else if (prev.minutes > 0) {
            return { ...prev, minutes: prev.minutes - 1, seconds: 59 }
          } else if (prev.hours > 0) {
            return { hours: prev.hours - 1, minutes: 59, seconds: 59 }
          }
          return { hours: 23, minutes: 59, seconds: 59 }
        })
      }, 1000)
      return () => clearInterval(timer)
    }, [])

    return (
      <div className="flex items-center gap-2">
        <div className="bg-white text-[#0f4c2b] px-3 py-2 rounded-lg font-bold text-xl">
          {String(timeLeft.hours).padStart(2, '0')}
        </div>
        <span className="text-white text-2xl font-bold">:</span>
        <div className="bg-white text-[#0f4c2b] px-3 py-2 rounded-lg font-bold text-xl">
          {String(timeLeft.minutes).padStart(2, '0')}
        </div>
        <span className="text-white text-2xl font-bold">:</span>
        <div className="bg-white text-[#0f4c2b] px-3 py-2 rounded-lg font-bold text-xl">
          {String(timeLeft.seconds).padStart(2, '0')}
        </div>
      </div>
    )
  }

  const promoCategories = [
    { icon: <Zap className="w-6 h-6" />, title: 'Flash Sale', discount: '-70%', color: 'from-orange-500 to-red-500' },
    { icon: <Gift className="w-6 h-6" />, title: 'Nouveautés', discount: '-30%', color: 'from-purple-500 to-pink-500' },
    { icon: <Tag className="w-6 h-6" />, title: 'Déstockage', discount: '-50%', color: 'from-blue-500 to-cyan-500' },
    { icon: <Percent className="w-6 h-6" />, title: 'Offres Spéciales', discount: '-40%', color: 'from-green-500 to-emerald-500' },
  ]

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Hero Section with Countdown */}
      <div className={`text-white relative overflow-hidden ${
        isNoelActive
          ? 'bg-gradient-to-br from-[#7f1119] via-[#b91c28] to-[#0f4c2b]'
          : 'bg-gradient-to-br from-red-600 via-orange-500 to-yellow-500'
      }`}>
        {isNoelActive && <ChristmasSnow variant="subtle" />}
        {/* Animated Background */}
        <div className="absolute inset-0 opacity-20">
          <div className="absolute top-10 left-10 w-32 h-32 bg-white rounded-full blur-3xl animate-pulse"></div>
          <div className="absolute bottom-10 right-10 w-48 h-48 bg-white rounded-full blur-3xl animate-pulse delay-1000"></div>
        </div>
        
        <div className="container mx-auto px-4 py-16 relative z-10">
          <div className="max-w-4xl mx-auto text-center">
            <div className="inline-flex items-center gap-2 px-4 py-2 bg-white/20 backdrop-blur rounded-full mb-6">
              {isNoelActive ? (
                <>
                  <span>🎄</span>
                  <span className="font-semibold text-[#f4d35e]">Sélection Fêtes de Fin d’Année</span>
                </>
              ) : (
                <>
                  <Zap className="w-5 h-5 text-yellow-300" />
                  <span className="font-semibold">Offres limitées</span>
                </>
              )}
            </div>
            
            <h1 className="text-4xl md:text-6xl font-black mb-4">
              {isNoelActive ? (
                <>
                  🎄 SPÉCIAL <span className="text-[#f4d35e]">NOËL</span>
                </>
              ) : (
                <>
                  MEGA <span className="text-yellow-300">PROMOTIONS</span>
                </>
              )}
            </h1>
            <p className="text-xl text-white/90 mb-8">
              {isNoelActive
                ? 'Découvrez notre sélection dédiée d’idées cadeaux et offres festives pour Noël !'
                : "Jusqu'à -70% sur une sélection de produits. Dépêchez-vous !"}
            </p>
            
            {/* Countdown */}
            <div className="flex flex-col items-center gap-4">
              <div className="flex items-center gap-2 text-white/80">
                <Clock className="w-5 h-5" />
                <span className="font-medium">Fin de l'offre dans</span>
              </div>
              <CountdownTimer />
            </div>
          </div>
        </div>
        
        {/* Wave */}
        <div className="h-16 bg-gray-50" style={{ 
          clipPath: 'ellipse(70% 100% at 50% 100%)',
          marginTop: '-1px'
        }}></div>
      </div>

      {/* Promo Categories */}
      <div className="container mx-auto px-4 -mt-8 relative z-20">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {promoCategories.map((cat, index) => (
            <div
              key={index}
              className={`bg-gradient-to-br ${cat.color} p-6 rounded-2xl text-white shadow-lg hover:shadow-xl transition-all cursor-pointer transform hover:-translate-y-1`}
            >
              <div className="flex items-center justify-between mb-4">
                <div className="p-2 bg-white/20 rounded-lg">
                  {cat.icon}
                </div>
                <span className="text-2xl font-black">{cat.discount}</span>
              </div>
              <h3 className="font-bold text-lg">{cat.title}</h3>
            </div>
          ))}
        </div>
      </div>

      {/* Onglets de filtre Spécial Noël / Toutes les promotions */}
      {(showNoelTab || (!loading && requestedNoelSection && christmasProducts.length === 0)) && (
        <div className="container mx-auto px-4 pt-8">
          {showNoelTab && (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => handleSelectSection('noel')}
                className={`px-5 py-2.5 rounded-full text-sm font-bold transition-all flex items-center gap-2 ${
                  isNoelActive
                    ? 'bg-gradient-to-r from-[#7f1119] to-[#b91c28] text-[#f4d35e] shadow-md ring-2 ring-[#f4d35e]/70'
                    : 'bg-white text-[#7f1119] border border-red-200 hover:bg-red-50'
                }`}
              >
                <span>🎄 Spécial Noël</span>
                <span className={`text-xs px-2 py-0.5 rounded-full ${isNoelActive ? 'bg-white/20 text-[#f4d35e]' : 'bg-red-100 text-[#7f1119]'}`}>
                  {christmasProducts.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectSection('all')}
                className={`px-5 py-2.5 rounded-full text-sm font-bold transition-all flex items-center gap-2 ${
                  !isNoelActive
                    ? 'bg-[#0f4c2b] text-white shadow-md'
                    : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-100'
                }`}
              >
                <Zap className="w-4 h-4" />
                <span>Toutes les promotions</span>
                <span className={`text-xs px-2 py-0.5 rounded-full ${!isNoelActive ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-600'}`}>
                  {products.length}
                </span>
              </button>
            </div>
          )}

          {!loading && requestedNoelSection && christmasProducts.length === 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm text-amber-900 flex items-center justify-between gap-3">
              <span>
                🎄 La sélection <strong>Spécial Noël</strong> arrive bientôt. En attendant, découvrez toutes nos promotions en cours ci-dessous.
              </span>
              <button
                type="button"
                onClick={() => handleSelectSection('all')}
                className="shrink-0 text-xs font-semibold text-[#0f4c2b] hover:underline"
              >
                Fermer
              </button>
            </div>
          )}
        </div>
      )}

      {/* Section dédiée Spécial Noël quand ?section=noel est actif et non vide */}
      {isNoelActive && (
        <div className="container mx-auto px-4 pt-8 pb-4">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-gradient-to-br from-[#7f1119] to-[#b91c28] rounded-xl text-xl shadow-sm border border-[#f4d35e]/50">
                🎄
              </div>
              <div>
                <h2 className="text-2xl font-bold text-gray-900">Spécial Noël &amp; Idées Cadeaux</h2>
                <p className="text-gray-500 text-sm">
                  {christmasProducts.length} produit{christmasProducts.length > 1 ? 's' : ''} sélectionné{christmasProducts.length > 1 ? 's' : ''} pour les fêtes
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleSelectSection('all')}
              className="flex items-center gap-1.5 text-sm font-medium text-[#0f4c2b] hover:underline"
            >
              Voir toutes les promos <ArrowRight size={16} />
            </button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {christmasProducts.map((product) => {
              const hasDiscount = hasRealDiscount(product)
              const discount = hasDiscount ? getDiscountPercent(product) : 0
              const originalPrice = getPrice(product)
              const promoPrice = getPromoPrice(product)
              const displayPrice = hasDiscount ? promoPrice : originalPrice

              return (
                <Link
                  key={product.id}
                  to={`/products/${product.slug || product.id}`}
                  className="group bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-xl border border-[#f4d35e]/40 transition-all duration-300"
                >
                  <div className="relative aspect-square bg-gray-100 overflow-hidden">
                    {getImageUrl(product) ? (
                      <img
                        src={getImageUrl(product)}
                        alt={product.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-gray-100 to-gray-200">
                        <ShoppingCart className="w-12 h-12 text-gray-300" />
                      </div>
                    )}

                    {hasDiscount && (
                      <div className="absolute top-2 left-2 px-2 py-1 bg-red-600 text-white text-xs font-bold rounded-full">
                        -{discount}%
                      </div>
                    )}

                    <div className="absolute top-2 right-2 px-2 py-0.5 bg-gradient-to-r from-[#7f1119] to-[#b91c28] text-[#f4d35e] border border-[#f4d35e]/60 text-[11px] font-bold rounded-full shadow">
                      🎄 Noël
                    </div>
                  </div>

                  <div className="p-4">
                    <h3 className="font-medium text-gray-900 line-clamp-2 text-sm group-hover:text-[#7f1119] transition-colors">
                      {product.name}
                    </h3>

                    <div className="mt-2 flex items-baseline gap-2 flex-wrap">
                      <span className="font-bold text-lg text-[#0f4c2b]">
                        {formatPrice(displayPrice)}
                      </span>
                      {hasDiscount && (
                        <span className="text-sm text-gray-400 line-through">
                          {formatPrice(originalPrice)}
                        </span>
                      )}
                    </div>

                    {hasDiscount && (
                      <div className="mt-1">
                        <span className="text-xs text-green-600 font-medium">
                          Économisez {formatPrice(originalPrice - promoPrice)}
                        </span>
                      </div>
                    )}
                  </div>
                </Link>
              )
            })}
          </div>
        </div>
      )}

      {/* Flash Deals Section */}
      {!isNoelActive && (
      <div className="container mx-auto px-4 py-12">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-red-100 rounded-lg">
              <Zap className="w-6 h-6 text-red-500" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-gray-900">Ventes Flash</h2>
              <p className="text-gray-500">Offres à durée limitée</p>
            </div>
          </div>
          <Link 
            to="/products" 
            className="flex items-center gap-2 text-[#0f4c2b] font-medium hover:underline"
          >
            Voir tout <ArrowRight size={18} />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {[...Array(10)].map((_, i) => (
              <div key={i} className="bg-white rounded-2xl overflow-hidden shadow-sm animate-pulse">
                <div className="aspect-square bg-gray-200"></div>
                <div className="p-4">
                  <div className="h-4 bg-gray-200 rounded w-3/4 mb-2"></div>
                  <div className="h-6 bg-gray-200 rounded w-1/2"></div>
                </div>
              </div>
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="text-center py-20 bg-white rounded-2xl">
            <Percent className="w-20 h-20 text-gray-300 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-gray-600 mb-2">Aucune promotion disponible</h3>
            <p className="text-gray-500">Revenez bientôt pour découvrir nos offres</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {products.slice(0, 10).map((product) => {
              const discount = getDiscountPercent(product)
              const originalPrice = getPrice(product) // base_price est le prix original
              const promoPrice = getPromoPrice(product) // promo_price est le prix réduit
              
              return (
                <Link
                  key={product.id}
                  to={`/products/${product.slug || product.id}`}
                  className="group bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300"
                >
                  {/* Image */}
                  <div className="relative aspect-square bg-gray-100 overflow-hidden">
                    {getImageUrl(product) ? (
                      <img
                        src={getImageUrl(product)}
                        alt={product.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-gray-100 to-gray-200">
                        <ShoppingCart className="w-12 h-12 text-gray-300" />
                      </div>
                    )}
                    
                    {/* Discount Badge */}
                    <div className="absolute top-2 left-2 px-2 py-1 bg-red-500 text-white text-xs font-bold rounded-full">
                      -{discount}%
                    </div>
                    
                    {/* Timer Badge */}
                    <div className="absolute bottom-2 left-2 right-2 px-2 py-1 bg-black/70 text-white text-xs rounded-lg flex items-center justify-center gap-1">
                      <Clock size={12} />
                      <span>Offre limitée</span>
                    </div>
                  </div>
                  
                  {/* Content */}
                  <div className="p-4">
                    <h3 className="font-medium text-gray-900 line-clamp-2 text-sm group-hover:text-[#0f4c2b] transition-colors">
                      {product.name}
                    </h3>
                    
                    {/* Price */}
                    <div className="mt-2">
                      <span className="font-bold text-lg text-red-500">
                        {formatPrice(promoPrice)}
                      </span>
                      <span className="text-sm text-gray-400 line-through ml-2">
                        {formatPrice(originalPrice)}
                      </span>
                    </div>
                    
                    {/* Savings */}
                    <div className="mt-2">
                      <span className="text-xs text-green-600 font-medium">
                        Économisez {formatPrice(originalPrice - promoPrice)}
                      </span>
                    </div>
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </div>
      )}

      {/* Banner */}
      <div className="container mx-auto px-4 py-8">
        <div className="bg-gradient-to-r from-[#0f4c2b] to-[#1a5f3a] rounded-3xl p-8 md:p-12 text-white relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-[#e8d20c]/20 rounded-full blur-3xl"></div>
          <div className="relative z-10 max-w-2xl">
            <h2 className="text-3xl md:text-4xl font-bold mb-4">
              Inscrivez-vous pour des offres exclusives
            </h2>
            <p className="text-white/80 mb-6">
              Recevez en avant-première nos meilleures promotions et codes promo
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="email"
                placeholder="Votre adresse email"
                className="flex-1 px-4 py-3 rounded-lg text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#e8d20c]"
              />
              <button className="px-6 py-3 bg-[#e8d20c] text-[#0f4c2b] font-bold rounded-lg hover:bg-[#d4c00b] transition-colors">
                S'inscrire
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* All Deals */}
      {!isNoelActive && (
      <div className="container mx-auto px-4 py-12">
        <div className="flex items-center gap-3 mb-8">
          <div className="p-2 bg-green-100 rounded-lg">
            <Tag className="w-6 h-6 text-green-600" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-gray-900">Toutes les promotions</h2>
            <p className="text-gray-500">Découvrez toutes nos offres en cours</p>
          </div>
        </div>

        {!loading && products.length > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            {products.map((product) => {
              const discount = getDiscountPercent(product)
              const originalPrice = getPrice(product) // base_price est le prix original
              const promoPrice = getPromoPrice(product) // promo_price est le prix réduit
              
              return (
                <Link
                  key={product.id}
                  to={`/products/${product.slug || product.id}`}
                  className="group bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300"
                >
                  <div className="relative aspect-square bg-gray-100 overflow-hidden">
                    {getImageUrl(product) ? (
                      <img
                        src={getImageUrl(product)}
                        alt={product.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <ShoppingCart className="w-12 h-12 text-gray-300" />
                      </div>
                    )}
                    <div className="absolute top-2 left-2 px-2 py-1 bg-green-500 text-white text-xs font-bold rounded-full">
                      -{discount}%
                    </div>
                  </div>
                  
                  <div className="p-4">
                    {product.category && (
                      <span className="text-xs text-gray-500 uppercase tracking-wide">
                        {product.category.name}
                      </span>
                    )}
                    <h3 className="font-medium text-gray-900 line-clamp-2 mt-1 text-sm group-hover:text-[#0f4c2b] transition-colors">
                      {product.name}
                    </h3>
                    <div className="mt-2 flex items-center gap-2">
                      <span className="font-bold text-[#0f4c2b]">
                        {formatPrice(promoPrice)}
                      </span>
                      <span className="text-sm text-gray-400 line-through">
                        {formatPrice(originalPrice)}
                      </span>
                    </div>
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </div>
      )}
    </div>
  )
}

export default DealsPage
