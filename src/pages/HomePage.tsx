import { useEffect, useState, useMemo, useRef, useCallback } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Package, ShoppingCart, Star, ChevronRight, Truck, Shield,
  Clock, ArrowRight, Heart, Eye, ChevronLeft, RefreshCw,
  ShoppingBag, Sparkles, UtensilsCrossed, Store,
  Smartphone, Home, Shirt, Dumbbell, Laptop, Zap, Gift, Percent, Tag,
  Headphones, Monitor, Watch, Camera, FolderTree
} from 'lucide-react'
import { Product, productsService, isProductAvailableForClient, isProductOutOfStock } from '../lib/api/productsService'
import { categoriesService } from '../lib/api/categoriesService'
import { shopsService, Shop } from '../lib/api/shopsService'
import {
  homepageService,
  HeroSlider,
  PromoBanner,
  FeaturedProduct,
  DynamicHomepageSection,
  DEFAULT_HOMEPAGE_SECTIONS,
  getActiveFeaturedProducts,
  normalizeHexColor,
  getReadableTextColor,
  shiftHexColor,
} from '../lib/api/homepageService'
import { flashSalesService, ActiveFlashSale } from '../lib/api/flashSalesService'
import { newsletterService } from '../lib/api/newsletterService'
import { useCartStore } from '../store/cartStore'
import { useFavoritesStore } from '../store/favoritesStore'
import { useToast } from '../components/Toast'
import { formatAmount } from '@/lib/utils'
import { IS_CHRISTMAS_THEME } from '../config/seasonalTheme'
import { ChristmasSnow } from '../components/ChristmasSnow'
import {
  personalizationService,
  resolveFeedBadge,
  type PersonalizedFeedItem,
  type PersonalizationMode,
} from '../lib/api/personalizationService'
import {
  computeLocalSectionOrder,
  recordProductView,
  type HomeSectionKey,
} from '../lib/analytics/visitorSignals'

// Composant de chargement progressif - les sections ne se rendent que quand elles sont visibles
const LazySection = ({ children, fallback, rootMargin = '200px' }: { children: React.ReactNode, fallback?: React.ReactNode, rootMargin?: string }) => {
  const ref = useRef<HTMLDivElement>(null)
  const [isVisible, setIsVisible] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={ref}>
      {isVisible ? children : (fallback || <div className="py-8"><div className="container mx-auto px-4"><div className="animate-pulse flex gap-4">{[...Array(4)].map((_, i) => <div key={i} className="h-48 bg-gray-200 rounded-xl flex-1 min-w-[160px]" />)}</div></div></div>)}
    </div>
  )
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'https://buymore-api-production.up.railway.app'

const getImageUrl = (product: Product): string | null => {
  // Backend returns 'images' from product_media, but interface uses 'media'
  const mediaArray = product.media || (product as any).images || []
  if (!mediaArray || mediaArray.length === 0) return null
  const primaryImage = mediaArray.find((m: any) => m.is_primary) || mediaArray[0]
  let url = primaryImage?.image_url || primaryImage?.file
  if (!url) return null
  if (url.startsWith('http://')) url = url.replace('http://', 'https://')
  if (url.startsWith('https://')) return url
  return `${API_BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`
}

// Grandes catégories BuyMore avec sous-catégories
const megaMenuCategories = [
  { 
    id: 1, 
    name: 'Électronique', 
    slug: 'electronique', 
    icon: '💻',
    image: 'https://images.unsplash.com/photo-1498049794561-7780e7231661?w=500&h=400&fit=crop',
    subcategories: [
      { name: 'Smartphones', slug: 'smartphones' },
      { name: 'Ordinateurs', slug: 'ordinateurs' },
      { name: 'Tablettes', slug: 'tablettes' },
      { name: 'TV & Écrans', slug: 'tv-ecrans' },
      { name: 'Audio & Casques', slug: 'audio-casques' },
      { name: 'Appareils Photo', slug: 'appareils-photo' },
      { name: 'Accessoires', slug: 'accessoires-electronique' },
      { name: 'Jeux Vidéo', slug: 'jeux-video' },
    ]
  },
  { 
    id: 2, 
    name: 'Mode & Vêtements', 
    slug: 'mode-vetements', 
    icon: '👕',
    image: 'https://images.unsplash.com/photo-1445205170230-053b83016050?w=500&h=400&fit=crop',
    subcategories: [
      { name: 'Homme', slug: 'homme' },
      { name: 'Femme', slug: 'femme' },
      { name: 'Enfants', slug: 'enfants' },
      { name: 'Chaussures', slug: 'chaussures' },
      { name: 'Sacs & Bagages', slug: 'sacs-bagages' },
      { name: 'Montres', slug: 'montres' },
      { name: 'Bijoux', slug: 'bijoux' },
      { name: 'Accessoires', slug: 'accessoires-mode' },
    ]
  },
  { 
    id: 3, 
    name: 'Maison & Jardin', 
    slug: 'maison-jardin', 
    icon: '🏠',
    image: 'https://images.unsplash.com/photo-1556912173-46c336c7fd55?w=500&h=400&fit=crop',
    subcategories: [
      { name: 'Meubles', slug: 'meubles' },
      { name: 'Décoration', slug: 'decoration' },
      { name: 'Literie', slug: 'literie' },
      { name: 'Cuisine', slug: 'cuisine' },
      { name: 'Salle de bain', slug: 'salle-de-bain' },
      { name: 'Jardin', slug: 'jardin' },
      { name: 'Éclairage', slug: 'eclairage' },
      { name: 'Rangement', slug: 'rangement' },
    ]
  },
  { 
    id: 4, 
    name: 'Beauté & Santé', 
    slug: 'beaute-sante', 
    icon: '💄',
    image: 'https://images.unsplash.com/photo-1596755389378-c31d21fd1273?w=500&h=400&fit=crop',
    subcategories: [
      { name: 'Maquillage', slug: 'maquillage' },
      { name: 'Soins Visage', slug: 'soins-visage' },
      { name: 'Soins Corps', slug: 'soins-corps' },
      { name: 'Parfums', slug: 'parfums' },
      { name: 'Cheveux', slug: 'cheveux' },
      { name: 'Santé', slug: 'sante' },
      { name: 'Bien-être', slug: 'bien-etre' },
      { name: 'Hygiène', slug: 'hygiene' },
    ]
  },
  { 
    id: 5, 
    name: 'Sport & Loisirs', 
    slug: 'sport-loisirs', 
    icon: '⚽',
    image: 'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?w=500&h=400&fit=crop',
    subcategories: [
      { name: 'Fitness', slug: 'fitness' },
      { name: 'Football', slug: 'football' },
      { name: 'Basketball', slug: 'basketball' },
      { name: 'Natation', slug: 'natation' },
      { name: 'Cyclisme', slug: 'cyclisme' },
      { name: 'Camping', slug: 'camping' },
      { name: 'Yoga', slug: 'yoga' },
      { name: 'Équipements', slug: 'equipements-sport' },
    ]
  },
  { 
    id: 6, 
    name: 'Alimentation', 
    slug: 'alimentation', 
    icon: '🍎',
    image: 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=500&h=400&fit=crop',
    subcategories: [
      { name: 'Épicerie', slug: 'epicerie' },
      { name: 'Boissons', slug: 'boissons' },
      { name: 'Fruits & Légumes', slug: 'fruits-legumes' },
      { name: 'Produits Frais', slug: 'produits-frais' },
      { name: 'Surgelés', slug: 'surgeles' },
      { name: 'Bio', slug: 'bio' },
      { name: 'Snacks', slug: 'snacks' },
      { name: 'Bébé', slug: 'alimentation-bebe' },
    ]
  },
  { 
    id: 7, 
    name: 'Bébé & Enfant', 
    slug: 'bebe-enfant', 
    icon: '👶',
    image: 'https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?w=500&h=400&fit=crop',
    subcategories: [
      { name: 'Vêtements Bébé', slug: 'vetements-bebe' },
      { name: 'Jouets', slug: 'jouets' },
      { name: 'Puériculture', slug: 'puericulture' },
      { name: 'Alimentation', slug: 'alimentation-bebe' },
      { name: 'Hygiène Bébé', slug: 'hygiene-bebe' },
      { name: 'Mobilier Bébé', slug: 'mobilier-bebe' },
      { name: 'Jeux Éducatifs', slug: 'jeux-educatifs' },
      { name: 'Sécurité', slug: 'securite-bebe' },
    ]
  },
  { 
    id: 8, 
    name: 'Auto & Moto', 
    slug: 'auto-moto', 
    icon: '🚗',
    image: 'https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?w=500&h=400&fit=crop',
    subcategories: [
      { name: 'Pièces Auto', slug: 'pieces-auto' },
      { name: 'Accessoires Auto', slug: 'accessoires-auto' },
      { name: 'Pneus', slug: 'pneus' },
      { name: 'Entretien', slug: 'entretien-auto' },
      { name: 'Pièces Moto', slug: 'pieces-moto' },
      { name: 'Casques', slug: 'casques' },
      { name: 'GPS & Navigation', slug: 'gps-navigation' },
      { name: 'Outillage', slug: 'outillage-auto' },
    ]
  },
]

// Format pour compatibilité mobile
const mainCategories = megaMenuCategories.map(cat => ({
  name: cat.name,
  slug: cat.slug,
  icon: Laptop,
  color: 'bg-green-600',
  image: cat.image
}))

// Couleurs pour les boutiques en vedette
const shopColors = [
  'from-green-500 to-emerald-600',
  'from-blue-500 to-cyan-600',
  'from-purple-500 to-pink-600',
  'from-orange-500 to-red-600',
  'from-teal-500 to-green-600',
  'from-indigo-500 to-purple-600',
  'from-rose-500 to-pink-600',
  'from-amber-500 to-orange-600',
]


interface DynamicCategory {
  id: number
  name: string
  slug: string
  icon?: string
  image?: string
  parent?: number | null
  children?: DynamicCategory[]
}

// Données par défaut (fallback)
const defaultHeroBanners = [
  { title: 'Nouvelle Collection', subtitle: 'Mode Africaine 2025', description: 'Découvrez les dernières tendances', bg_color: 'from-purple-600 to-pink-600', image_url: 'https://images.unsplash.com/photo-1558171813-4c088753af8f?w=800&h=400&fit=crop', cta_text: 'Découvrir', cta_link: '/shops?category=mode' },
  { title: 'Flash Sale', subtitle: 'Jusqu\'à -70%', description: 'Offres limitées sur l\'électronique', bg_color: 'from-red-600 to-orange-500', image_url: 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=800&h=400&fit=crop', cta_text: 'En profiter', cta_link: '/deals' },
  { title: 'Livraison Gratuite', subtitle: 'Sur +50 000 FCFA', description: 'Partout à Bamako', bg_color: 'from-green-600 to-emerald-500', image_url: 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=800&h=400&fit=crop', cta_text: 'Commander', cta_link: '/shops' },
]

const defaultPromoBanners = [
  { title: 'Smartphones', subtitle: 'Dernière génération', discount: '-30%', bg_color: 'from-blue-600 to-indigo-700', image_url: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=400&h=200&fit=crop' },
  { title: 'Électroménager', subtitle: 'Qualité premium', discount: '-25%', bg_color: 'from-orange-500 to-red-600', image_url: 'https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?w=400&h=200&fit=crop' },
  { title: 'Mode Africaine', subtitle: 'Créations uniques', discount: '-40%', bg_color: 'from-purple-600 to-pink-600', image_url: 'https://images.unsplash.com/photo-1590735213920-68192a487bc2?w=400&h=200&fit=crop' },
]

// Nombre max de produits par section pour optimiser les performances
const MAX_PRODUCTS_PER_SECTION = 20
const MAX_KIDS_PRODUCTS_SECTION = 8

const RECENTLY_VIEWED_KEY = 'buymore_recently_viewed_products'

// Skeleton loader pour les produits
const ProductSkeleton = () => (
  <div className="w-[165px] sm:w-[195px] md:w-[215px] flex-shrink-0 bg-white rounded-xl overflow-hidden border border-gray-100 animate-pulse">
    <div className="aspect-square bg-gray-200"></div>
    <div className="p-3 space-y-2">
      <div className="h-4 bg-gray-200 rounded w-3/4"></div>
      <div className="h-3 bg-gray-200 rounded w-1/2"></div>
      <div className="h-5 bg-gray-200 rounded w-1/3"></div>
    </div>
  </div>
)

// Section skeleton pour le chargement initial
const SectionSkeleton = ({ count = 6 }: { count?: number }) => (
  <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide">
    {[...Array(count)].map((_, i) => <ProductSkeleton key={i} />)}
  </div>
)

export function HomePage() {
  const [apiProducts, setApiProducts] = useState<any[]>([])
  const [productsLoading, setProductsLoading] = useState(true)
  const [hoveredProduct, setHoveredProduct] = useState<number | null>(null)
  const [newsletterEmail, setNewsletterEmail] = useState('')
  const [newsletterLoading, setNewsletterLoading] = useState(false)
  const [newsletterFeedback, setNewsletterFeedback] = useState<{
    type: 'success' | 'info' | 'error'
    text: string
  } | null>(null)

  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = newsletterEmail.trim()
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!trimmed || !emailRegex.test(trimmed)) {
      setNewsletterFeedback({
        type: 'error',
        text: 'Veuillez saisir une adresse email valide.',
      })
      return
    }

    try {
      setNewsletterLoading(true)
      setNewsletterFeedback(null)
      const res = await newsletterService.subscribe(trimmed, 'homepage')
      if (res.alreadySubscribed || res.already_subscribed) {
        setNewsletterFeedback({
          type: 'info',
          text: res.message || 'Cette adresse email est déjà inscrite à notre newsletter.',
        })
      } else {
        setNewsletterFeedback({
          type: 'success',
          text: res.message || 'Merci ! Votre inscription à la newsletter est confirmée.',
        })
        setNewsletterEmail('')
      }
    } catch (err: any) {
      setNewsletterFeedback({
        type: 'error',
        text: err?.message || "Impossible d'enregistrer votre inscription pour le moment.",
      })
    } finally {
      setNewsletterLoading(false)
    }
  }
  const [currentBanner, setCurrentBanner] = useState(0)
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)
  const [dynamicCategories, setDynamicCategories] = useState<DynamicCategory[]>([])
  const [shops, setShops] = useState<Shop[]>([])
  const [hoveredCategory, setHoveredCategory] = useState<DynamicCategory | null>(null)
  const [isContentLoaded, setIsContentLoaded] = useState(false)
  const navigate = useNavigate()
  const addItem = useCartStore((state) => state.addItem)
  const { toggleFavorite, isFavorite } = useFavoritesStore()
  const { showToast } = useToast()

  // États pour le contenu dynamique de la homepage
  const [heroSliders, setHeroSliders] = useState<any[]>(defaultHeroBanners)
  const [promoBannersData, setPromoBannersData] = useState<any[]>(defaultPromoBanners)
  const [currentPromoBanner, setCurrentPromoBanner] = useState(0)
  const [featuredTopVentes, setFeaturedTopVentes] = useState<any[]>([])
  const [featuredNoel, setFeaturedNoel] = useState<FeaturedProduct[]>([])
  const [dynamicSections, setDynamicSections] = useState<DynamicHomepageSection[] | null>(null)
  const [activeFlashSales, setActiveFlashSales] = useState<ActiveFlashSale[]>([])
  const [apiPromoProducts, setApiPromoProducts] = useState<any[]>([])

  const [countdown, setCountdown] = useState({ days: 0, hours: 0, minutes: 0, seconds: 0 })
  const [popularScrollRef, setPopularScrollRef] = useState<HTMLDivElement | null>(null)
  const dynamicSectionScrollRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const [menScrollRef, setMenScrollRef] = useState<HTMLDivElement | null>(null)
  const [womenScrollRef, setWomenScrollRef] = useState<HTMLDivElement | null>(null)
  const [electronicsScrollRef, setElectronicsScrollRef] = useState<HTMLDivElement | null>(null)
  const [featuredShopsScrollRef, setFeaturedShopsScrollRef] = useState<HTMLDivElement | null>(null)
  const [kidsScrollRef, setKidsScrollRef] = useState<HTMLDivElement | null>(null)
  const [foodScrollRef, setFoodScrollRef] = useState<HTMLDivElement | null>(null)
  const [beautyScrollRef, setBeautyScrollRef] = useState<HTMLDivElement | null>(null)
  const [kitchenScrollRef, setKitchenScrollRef] = useState<HTMLDivElement | null>(null)
  const [recentlyViewedProducts, setRecentlyViewedProducts] = useState<any[]>([])
  const [recentScrollRef, setRecentScrollRef] = useState<HTMLDivElement | null>(null)
  const [personalizedScrollRef, setPersonalizedScrollRef] = useState<HTMLDivElement | null>(null)
  const [personalizedFeed, setPersonalizedFeed] = useState<{
    mode: PersonalizationMode
    title: string
    items: PersonalizedFeedItem[]
  }>({
    mode: 'cold_start',
    title: 'Tendances BuyMore',
    items: [],
  })
  const [sectionOrder, setSectionOrder] = useState<HomeSectionKey[]>(() =>
    computeLocalSectionOrder(),
  )
  const [isAutoScrollPaused, setIsAutoScrollPaused] = useState(false)

  const loadHomepageProducts = async () => {
    setProductsLoading(true)
    try {
      // Endpoint optimisé : ~200 produits, champs réduits, cache serveur 5min
      const response = await productsService.getHomepageProducts()
      if (!response.error && response.data?.results && response.data.results.length > 20) {
        if (import.meta.env.DEV) {
          console.log('📦 Homepage products loaded:', response.data.results.length)
          const categoryBreakdown = response.data.results.reduce((acc: any, p: any) => {
            acc[p.category_id] = (acc[p.category_id] || 0) + 1
            return acc
          }, {})
          console.log('📊 Category breakdown:', categoryBreakdown)
        }
        setApiProducts(response.data.results)
        return
      }
      // Fallback si endpoint pas encore déployé
      const fallback = await productsService.getProducts({ limit: 400, light: true })
      if (fallback.data?.results) {
        if (import.meta.env.DEV) {
          console.log('📦 Fallback products loaded:', fallback.data.results.length)
        }
        setApiProducts(shuffleArray(fallback.data.results))
      }
    } catch (err) {
      try {
        const fallback = await productsService.getProducts({ limit: 400, light: true })
        if (fallback.data?.results) {
          if (import.meta.env.DEV) {
            console.log('📦 Error fallback products loaded:', fallback.data.results.length)
          }
          setApiProducts(shuffleArray(fallback.data.results))
        }
      } catch (e) { console.error('Error loading homepage products:', e) }
    } finally {
      setProductsLoading(false)
    }
  }

  const loadPromoProducts = async () => {
    try {
      const response = await productsService.getProducts({ page: 1, limit: 30, is_on_promo: true })
      let results: any[] = []
      if (response.data?.results && response.data.results.length > 0) {
        results = response.data.results
      } else if (Array.isArray(response.data) && (response.data as any[]).length > 0) {
        results = response.data as any[]
      }
      // Filtrer côté client pour vérifier la validité des dates de promo
      const now = new Date()
      const valid = results.filter((p: any) => {
        const bp = Number(p.base_price) || 0
        const pp = Number(p.promo_price) || 0
        if (pp <= 0 || pp >= bp) return false
        const start = p.promo_start_date ? new Date(p.promo_start_date) : null
        const end = p.promo_end_date ? new Date(p.promo_end_date) : null
        if (start && now < start) return false
        if (end && now > end) return false
        return true
      })
      setApiPromoProducts(valid)
    } catch { /* silent */ }
  }

  useEffect(() => {
    let cancelled = false
    const loadCriticalContent = async () => {
      // Charger le contenu critique en priorité
      await Promise.all([
        loadHomepageProducts(),
        loadHomepageContent(),
        loadActiveFlashSales(),
        loadPromoProducts()
      ])
      if (!cancelled) setIsContentLoaded(true)
    }

    const loadDeferredContent = () => {
      if (cancelled) return
      Promise.all([
        loadCategories(),
        loadShops()
      ]).catch(() => undefined)
    }

    loadCriticalContent()
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      ;(window as any).requestIdleCallback(loadDeferredContent)
    } else {
      setTimeout(loadDeferredContent, 1200)
    }

    return () => { cancelled = true }
  }, [])

  const loadHomepageContent = async () => {
    try {
      const response = await homepageService.getHomepageContent()
      if (response.data) {
        if (response.data.sliders && response.data.sliders.length > 0) {
          setHeroSliders(response.data.sliders)
        }
        if (response.data.banners && response.data.banners.length > 0) {
          setPromoBannersData(response.data.banners)
        }
        // Charger les produits vedettes
        if (response.data.featuredProducts) {
          if (response.data.featuredProducts.top_ventes) {
            setFeaturedTopVentes(response.data.featuredProducts.top_ventes)
          }
          if (response.data.featuredProducts.noel) {
            setFeaturedNoel(response.data.featuredProducts.noel)
          }
        }
        // Charger les sections dynamiques (Noël + futures sections créées en admin)
        if (Array.isArray(response.data.sections)) {
          setDynamicSections(response.data.sections)
        }
      }
    } catch (error) {
      console.error('Erreur chargement contenu homepage:', error)
    }
  }

  const loadActiveFlashSales = async () => {
    try {
      const response = await flashSalesService.getActiveFlashSales()
      if (response.data && response.data.length > 0) {
        setActiveFlashSales(response.data)
      }
    } catch (error) {
      console.error('Erreur chargement Flash Sales:', error)
    }
  }

  // Pas d'auto-scroll pour les sections produits horizontales

  // Countdown dynamique pour Flash Sale (utilise la première flash sale active)
  const firstFlashSale = activeFlashSales[0] || null
  useEffect(() => {
    if (!firstFlashSale?.flashSale?.end_date) return

    const updateCountdown = () => {
      const now = new Date().getTime()
      const end = new Date(firstFlashSale.flashSale.end_date).getTime()
      const diff = end - now

      if (diff <= 0) {
        setCountdown({ days: 0, hours: 0, minutes: 0, seconds: 0 })
        return
      }

      const days = Math.floor(diff / (1000 * 60 * 60 * 24))
      const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60))
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60))
      const seconds = Math.floor((diff % (1000 * 60)) / 1000)

      setCountdown({ days, hours, minutes, seconds })
    }

    updateCountdown()
    const interval = setInterval(updateCountdown, 1000)
    return () => clearInterval(interval)
  }, [firstFlashSale])

  const loadCategories = async () => {
    try {
      const response = await categoriesService.getCategories()
      if (response.data && Array.isArray(response.data)) {
        setDynamicCategories(response.data)
      }
    } catch (error) {
      console.error('Error loading categories:', error)
    }
  }

  const loadShops = async () => {
    try {
      // Load a larger page so admin-selected featured shops are not missed.
      const response = await shopsService.getPublicShops(1, 100)
      if (response.data?.results && response.data.results.length > 0) {
        setShops(response.data.results)
      } else if (Array.isArray(response.data) && response.data.length > 0) {
        setShops(response.data)
      }
    } catch (error) {
      console.error('Error loading shops:', error)
    }
  }

  // Boutiques en vedette: strictly admin-controlled via is_featured.
  const featuredShops = shops.filter((s: any) => s.is_featured).slice(0, 8)
  // Toutes les boutiques
  const allShopsData = shops

  const getCategoryImage = (cat: DynamicCategory): string => {
    if (cat.icon) return cat.icon
    if (cat.image) return cat.image
    // Fallback images by slug
    const fallbackImages: Record<string, string> = {
      'mode': 'https://images.unsplash.com/photo-1445205170230-053b83016050?w=200&h=200&fit=crop',
      'alimentaire': 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=200&h=200&fit=crop',
      'parfumerie': 'https://images.unsplash.com/photo-1541643600914-78b084683601?w=200&h=200&fit=crop',
      'cuisine': 'https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?w=200&h=200&fit=crop',
      'electronique': 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=200&h=200&fit=crop',
      'telephones': 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=200&h=200&fit=crop',
      'sport': 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=200&h=200&fit=crop',
      'maison': 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=200&h=200&fit=crop',
    }
    return fallbackImages[cat.slug] || 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=200&h=200&fit=crop'
  }

  // Filtrer uniquement les catégories parentes (parent === null)
  const parentCategories = dynamicCategories.filter(cat => cat.parent === null || cat.parent === undefined)

  // Obtenir les produits d'une catégorie (incluant les sous-catégories)
  const getCategoryProducts = (cat: DynamicCategory) => {
    const childSlugs = cat.children?.map(c => c.slug) || []
    return allProducts.filter((p: any) => 
      p.category?.slug === cat.slug || 
      p.category?.id === cat.id ||
      childSlugs.includes(p.category?.slug)
    ).slice(0, 6)
  }


  useEffect(() => {
    if (isAutoScrollPaused) return
    const interval = setInterval(() => setCurrentBanner(prev => (prev + 1) % heroSliders.length), 5000)
    return () => clearInterval(interval)
  }, [heroSliders.length, isAutoScrollPaused])

  // Charger le flux de personnalisation (non bloquant, anonyme + connecté)
  useEffect(() => {
    let cancelled = false
    personalizationService
      .getFeed({ context: 'home', limit: 12 })
      .then((feed) => {
        if (cancelled) return
        setSectionOrder(feed.section_order)
        setPersonalizedFeed({
          mode: feed.mode,
          title: feed.title,
          items: feed.items,
        })
      })
      .catch(() => {
        // Fallback déjà initialisé localement
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Charger les produits vus récemment depuis le localStorage au chargement
  useEffect(() => {
    try {
      const stored = localStorage.getItem(RECENTLY_VIEWED_KEY)
      if (stored) {
        const parsed = JSON.parse(stored)
        if (Array.isArray(parsed)) {
          setRecentlyViewedProducts(parsed)
        }
      }
    } catch (error) {
      console.warn('Erreur chargement produits vus récemment', error)
    }
  }, [])

  // Auto-slide pour bannières promo si > 3
  useEffect(() => {
    if (promoBannersData.length <= 3) return
    if (isAutoScrollPaused) return
    const interval = setInterval(() => {
      setCurrentPromoBanner(prev => (prev + 1) % promoBannersData.length)
    }, 4000)
    return () => clearInterval(interval)
  }, [promoBannersData.length, isAutoScrollPaused])

  const allProducts = apiProducts || []

  const handleProductClick = (product: any) => {
    try {
      const minimal = {
        id: product.id,
        slug: product.slug,
        name: product.name,
        base_price: product.base_price,
        promo_price: (product as any).promo_price,
        promo_start_date: (product as any).promo_start_date,
        promo_end_date: (product as any).promo_end_date,
        media: product.media || (product as any).images || [],
        store: product.store || product.shop || null,
        shop: product.shop || product.store || null,
      }

      const existingRaw = localStorage.getItem(RECENTLY_VIEWED_KEY)
      let existing: any[] = []
      if (existingRaw) {
        try {
          const parsed = JSON.parse(existingRaw)
          if (Array.isArray(parsed)) existing = parsed
        } catch {
          existing = []
        }
      }

      const filtered = existing.filter((p) => p.id !== minimal.id)
      const updated = [minimal, ...filtered].slice(0, 12)
      localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(updated))
      setRecentlyViewedProducts(updated)
      recordProductView({
        product_id: product.id,
        category_id: product.category_id ?? product.category?.id,
        category_slug: typeof product.category === 'object' ? product.category?.slug : undefined,
        category_name: typeof product.category === 'object' ? product.category?.name : typeof product.category === 'string' ? product.category : undefined,
        store_id: product.store_id ?? product.store?.id ?? product.shop?.id,
      })
    } catch (error) {
      console.warn('Erreur enregistrement produit vu récemment', error)
    }
  }
  
  // Fonction de mélange aléatoire (Fisher-Yates shuffle)
  const shuffleArray = <T,>(array: T[]): T[] => {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  };

  // Mapping des catégories réelles par ID (basé sur Supabase)
  // Catégories principales avec leurs IDs réels
  const CATEGORY_IDS = {
    MODE_VETEMENTS: 2,
    MAISON_JARDIN: 3,
    BEAUTE_SANTE: 4,
    ALIMENTATION: 6,
    BEBE_ENFANT: 7,
    CHAUSSURES: 13,
    ENFANTS: 14,
    ACCESSOIRES: 16,
    SOINS_CORPS: 21,
    BOISSONS_SNACKING: 26,
    ELECTROMENAGER: 4705,
    PRODUITS_ENTRETIEN: 4707,
    SOINS_CHEVEUX: 4708,
    MAQUILLAGE: 4709,
    EPICERIE_SALEE: 4710,
    EPICERIE_SUCREE: 4711,
    FRAIS_SURGELES: 4712,
    USTENSILES_CUISINE: 4715,
    CADEAUX_FETES: 4716,
    BIJOUX_MONTRES: 4719,
    PRODUITS_LAITIERS: 4723,
    CAFE_THE: 4725,
    VIANDES_POISSONS: 4727,
    ALIMENTATION_BEBE: 4728,
    BIBERONS_ACCESSOIRES: 4729,
    COUCHES_CHANGE: 4730,
    PETIT_ELECTROMENAGER: 4732,
    APPAREILS_CUISSON: 4734,
    MUGS_TASSES: 4736,
    ASSIETTES: 4737,
    BOLS_SALADIERS: 4738,
    SERVICES_TABLE: 4739,
    ACCESSOIRES_CUISINE: 4740,
    FLEURS: 4742,
    PARFUM: 4743,
    GROS_ELECTROMENAGER: 2052,
  };

  // Groupes de catégories pour chaque section de la HomePage
  const SECTION_CATEGORIES = {
    mode: [CATEGORY_IDS.MODE_VETEMENTS, CATEGORY_IDS.CHAUSSURES, CATEGORY_IDS.ACCESSOIRES, CATEGORY_IDS.BIJOUX_MONTRES],
    alimentation: [CATEGORY_IDS.ALIMENTATION, CATEGORY_IDS.EPICERIE_SALEE, CATEGORY_IDS.EPICERIE_SUCREE, CATEGORY_IDS.FRAIS_SURGELES, CATEGORY_IDS.BOISSONS_SNACKING, CATEGORY_IDS.CAFE_THE, CATEGORY_IDS.PRODUITS_LAITIERS, CATEGORY_IDS.VIANDES_POISSONS],
    beaute: [CATEGORY_IDS.BEAUTE_SANTE, CATEGORY_IDS.SOINS_CORPS, CATEGORY_IDS.SOINS_CHEVEUX, CATEGORY_IDS.MAQUILLAGE, CATEGORY_IDS.PARFUM],
    // Groupe large "maison" (si besoin pour d'autres sections)
    maison: [CATEGORY_IDS.MAISON_JARDIN, CATEGORY_IDS.ELECTROMENAGER, CATEGORY_IDS.GROS_ELECTROMENAGER, CATEGORY_IDS.PRODUITS_ENTRETIEN, CATEGORY_IDS.FLEURS],
    // Groupe dédié cuisine / art culinaire
    cuisine: [
      CATEGORY_IDS.USTENSILES_CUISINE,
      CATEGORY_IDS.ACCESSOIRES_CUISINE,
      CATEGORY_IDS.MUGS_TASSES,
      CATEGORY_IDS.ASSIETTES,
      CATEGORY_IDS.BOLS_SALADIERS,
      CATEGORY_IDS.SERVICES_TABLE,
      CATEGORY_IDS.APPAREILS_CUISSON,
      CATEGORY_IDS.PETIT_ELECTROMENAGER,
      CATEGORY_IDS.ELECTROMENAGER,
      CATEGORY_IDS.GROS_ELECTROMENAGER,
    ],
    enfants: [CATEGORY_IDS.BEBE_ENFANT, CATEGORY_IDS.ENFANTS, CATEGORY_IDS.ALIMENTATION_BEBE, CATEGORY_IDS.BIBERONS_ACCESSOIRES, CATEGORY_IDS.COUCHES_CHANGE],
  };

  // Filtrer les produits par IDs de catégorie et mélanger aléatoirement
  const getProductsByCategoryIds = (categoryIds: number[]): any[] => {
    const filtered = allProducts.filter((p: any) => 
      p.category_id && categoryIds.includes(p.category_id)
    );
    return shuffleArray(filtered);
  };

  // Cache/mémoisation des listes de produits par grande section
  const modeBaseProducts = useMemo(
    () => {
      const products = getProductsByCategoryIds(SECTION_CATEGORIES.mode);
      
      // Ajout de filtres par mots-clés de catégorie (slug / nom) pour plus de robustesse si les IDs ont changé
      const modeKeywords = ['mode', 'vetement', 'vêtement', 'clothing', 'chaussure', 'shoe', 'accessoire', 'accessory', 'bijoux', 'montre', 'sacs', 'homme', 'femme'];
      const extraProducts = allProducts.filter((p: any) => {
        if (!p.category_id) return false;
        const catName = (p.category?.name || '').toLowerCase();
        const catSlug = (p.category?.slug || '').toLowerCase();
        return modeKeywords.some(k => catName.includes(k) || catSlug.includes(k));
      });

      const combined = [...products, ...extraProducts].filter(
        (p, index, self) => self.findIndex(t => t.id === p.id) === index
      );

      if (import.meta.env.DEV) {
        console.log('🎨 Mode base products computed:', combined.length, 'from', allProducts.length, 'total products');
        console.log('🎯 Looking for category IDs:', SECTION_CATEGORIES.mode);
      }
      return combined;
    },
    [allProducts]
  );

  const kidsBaseProducts = useMemo(
    () => getProductsByCategoryIds(SECTION_CATEGORIES.enfants),
    [allProducts]
  );

  const foodProducts = useMemo(
    () => {
      const foodKeywords = [
        'alimentaire', 'nourriture', 'épicerie', 'epicerie', 'riz', 'pâte', 'pates', 'huile',
        'sucre', 'sel', 'farine', 'lait', 'beurre', 'fromage', 'yaourt', 'yogourt',
        'viande', 'poulet', 'boeuf', 'poisson', 'crevette', 'thon', 'sardine',
        'tomate', 'oignon', 'légume', 'legume', 'fruit', 'banane', 'mangue', 'orange', 'pomme', 'ananas',
        'jus', 'boisson', 'eau', 'soda', 'coca', 'bière', 'biere', 'vin', 'café', 'cafe', 'thé', 'the',
        'chocolat', 'biscuit', 'gâteau', 'gateau', 'bonbon', 'confiserie', 'snack',
        'conserve', 'sauce', 'mayonnaise', 'ketchup', 'moutarde', 'vinaigre',
        'céréale', 'cereale', 'miel', 'confiture', 'nutella', 'nescafé', 'nescafe',
        'surgelé', 'surgele', 'frais', 'glace', 'crème', 'creme',
        'pain', 'spaghetti', 'macaroni', 'couscous', 'semoule', 'attiéké', 'attieke',
        'cube', 'maggi', 'bouillon', 'épice', 'epice', 'piment', 'poivre', 'curry',
        'laitier', 'alimentaire', 'comestible', 'food', 'drink',
      ];
      const nonFoodKeywords = [
        // Électronique
        'téléphone', 'telephone', 'phone', 'smartphone', 'iphone', 'samsung galaxy',
        'ordinateur', 'laptop', 'tablette', 'tablet', 'écouteur', 'ecouteur', 'casque audio',
        'rasoir électrique', 'rasoir electrique', 'tondeuse', 'epilateur', 'épilateur',
        'veet', 'beauty styler', 'trimmer', 'shaver', 'electric',
        // Mode et accessoires
        'chaussure', 'robe', 'pantalon', 'chemise', 'jupe', 'sac', 'montre', 'bijou',
        'bracelet', 'collier', 'bague', 'swarovski', 'luxe', 'mademoiselle',
        // Cosmétiques et soins
        'parfum', 'maquillage', 'crème visage', 'shampooing', 'shampoing',
        'lait corps', 'lait corporel', 'body lotion', 'lotion', 'soin corps', 'soin peau',
        'crème corps', 'creme corps', 'hydratant', 'moisturizer', 'dove', 'nivea', 'vaseline',
        'déodorant', 'deodorant', 'gel douche', 'savon', 'dentifrice', 'brosse à dent',
        'nourishing', 'nourishment', 'skincare', 'bodycare', 'sensitive', 'precision',
        // Maison et meubles
        'meuble', 'canapé', 'canape', 'lit', 'matelas', 'rideau', 'tapis',
        'jouet', 'peluche', 'poupée', 'poupee',
      ];
      // Les sous-catégories spécifiques sont fiables
      const specificFoodCatIds = [
        CATEGORY_IDS.EPICERIE_SALEE, CATEGORY_IDS.EPICERIE_SUCREE,
        CATEGORY_IDS.FRAIS_SURGELES, CATEGORY_IDS.BOISSONS_SNACKING,
        CATEGORY_IDS.CAFE_THE, CATEGORY_IDS.PRODUITS_LAITIERS, CATEGORY_IDS.VIANDES_POISSONS,
      ];
      const fromSpecific = allProducts.filter((p: any) => {
        if (!p.category_id || !specificFoodCatIds.includes(p.category_id)) return false;
        // Exclure les produits cosmétiques même dans les sous-catégories alimentaires
        const text = `${p.name || ''} ${p.meta_title || ''} ${p.meta_description || ''}`.toLowerCase();
        return !nonFoodKeywords.some(k => text.includes(k));
      });
      // La catégorie parente large nécessite un filtrage par mots-clés
      const fromParent = allProducts.filter((p: any) => {
        if (p.category_id !== CATEGORY_IDS.ALIMENTATION) return false;
        const text = `${p.name || ''} ${p.meta_title || ''} ${p.meta_description || ''} ${p.category?.name || ''}`.toLowerCase();
        if (nonFoodKeywords.some(k => text.includes(k))) return false;
        return foodKeywords.some(k => text.includes(k));
      });
      const all = [...fromSpecific, ...fromParent].filter((p, i, arr) => arr.findIndex(x => x.id === p.id) === i);
      return shuffleArray(all);
    },
    [allProducts]
  );

  const beautyProducts = useMemo(
    () => getProductsByCategoryIds(SECTION_CATEGORIES.beaute),
    [allProducts]
  );

  const electronicsProducts = useMemo(
    () => {
      const electronicsKeywords = [
        'électron', 'electron', 'smartphone', 'telephone', 'téléphone',
        'iphone', 'samsung', 'android', 'infinix', 'tecno', 'xiaomi',
        'ordinateur', 'computer', 'pc', 'laptop', 'macbook',
        'tablette', 'tablet', 'ipad',
        'tv', 'télévision', 'television', 'écran', 'ecran', 'monitor', 'moniteur',
        'audio', 'casque', 'écouteur', 'ecouteur', 'speaker', 'haut-parleur', 'haut parleur',
        'bluetooth', 'chargeur', 'charger', 'power bank', 'batterie externe',
        'camera', 'caméra', 'appareil photo',
        'console', 'playstation', 'xbox', 'nintendo', 'manette', 'gamepad',
        'imprimante', 'printer', 'wifi', 'routeur', 'router',
        'drone', 'smartwatch', 'montre connectée', 'montre connectee',
      ];

      const excludedKeywords = [
        'casserole', 'poêle', 'poele', 'marmite', 'cocotte', 'ustensile', 'spatule', 'fouet', 'couteau',
        'assiette', 'bol', 'saladier', 'service de table', 'tasse', 'mug', 'verre',
        'cafetière', 'cafetiere', 'bouilloire', 'friteuse', 'mixeur', 'blender', 'four', 'plaque de cuisson',
        'cuisine', 'alimentaire', 'épicerie', 'epicerie', 'lait', 'yaourt', 'fromage', 'biscuit', 'boisson',
        'robe', 'jupe', 'pantalon', 'chemise', 'chaussure', 'parfum', 'maquillage', 'savon', 'lotion',
        'bébé', 'bebe', 'couche', 'biberon', 'jouet', 'peluche',
      ];

      const isElectronicMatch = (product: any) => {
        const text = `${product.name || ''} ${product.meta_title || ''} ${product.meta_description || ''} ${product.category?.name || ''} ${product.shop?.name || ''}`.toLowerCase();
        if (excludedKeywords.some((keyword) => text.includes(keyword))) return false;
        return electronicsKeywords.some((keyword) => text.includes(keyword));
      };

      const specificElectronicsCategoryIds = [
        CATEGORY_IDS.ELECTROMENAGER,
        CATEGORY_IDS.PETIT_ELECTROMENAGER,
        CATEGORY_IDS.GROS_ELECTROMENAGER,
      ];

      const fromCategories = allProducts.filter((product: any) =>
        product.category_id &&
        specificElectronicsCategoryIds.includes(product.category_id) &&
        isElectronicMatch(product)
      );

      const fromKeywords = allProducts.filter(isElectronicMatch);

      const combined = [...fromCategories, ...fromKeywords].filter(
        (product, index, array) => array.findIndex((candidate) => candidate.id === product.id) === index
      );

      return shuffleArray(combined);
    },
    [allProducts]
  );

  // Section Ramadan - Produits alimentaires aléatoires
  const ramadanProducts = useMemo(
    () => {
      // Catégories alimentaires
      const foodCategoryIds = [
        CATEGORY_IDS.ALIMENTATION,
        CATEGORY_IDS.EPICERIE_SALEE, 
        CATEGORY_IDS.EPICERIE_SUCREE,
        CATEGORY_IDS.FRAIS_SURGELES, 
        CATEGORY_IDS.BOISSONS_SNACKING,
        CATEGORY_IDS.PRODUITS_LAITIERS, 
        CATEGORY_IDS.VIANDES_POISSONS,
      ];
      
      // Exclusions strictes - produits NON alimentaires
      const excludeKeywords = [
        'gel douche', 'shampooing', 'shampoing', 'savon', 'crème', 'lotion',
        'hydratant', 'moisturizer', 'body', 'lait corps', 'lait corporel',
        'soin', 'beauté', 'beauty', 'skincare', 'vaseline', 'dove', 'nivea',
        'déodorant', 'deodorant', 'parfum', 'maquillage', 'cosmétique',
        'téléphone', 'phone', 'ordinateur', 'rasoir', 'tondeuse', 'veet',
        'chaussure', 'robe', 'bijou', 'bracelet', 'montre', 'sac à main',
        'biberon', 'couche', 'bébé', 'jouet', 'peluche',
        'fleur', 'bouquet', 'rose', 'malifleurs',
        'tasse', 'mug', 'faïence', 'théière', 'cafetière', 'ustensile',
      ];
      
      // Filtrer uniquement les produits alimentaires
      const foodProducts = allProducts.filter((p: any) => {
        // Doit être dans une catégorie alimentaire
        if (!p.category_id || !foodCategoryIds.includes(p.category_id)) return false;
        
        const text = `${p.name || ''} ${p.meta_title || ''} ${p.meta_description || ''}`.toLowerCase();
        
        // Exclure les produits non-alimentaires
        return !excludeKeywords.some(k => text.includes(k));
      });
      
      // Mélange aléatoire stable (Fisher-Yates shuffle)
      const shuffled = [...foodProducts];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      
      return shuffled.slice(0, 20);
    },
    [allProducts]
  );

  const kitchenProducts = useMemo(
    () => {
      const kitchenKeywords = ['ustensile', 'casserole', 'poêle', 'couteau', 'spatule', 'fouet', 'passoire', 'planche', 'mixeur', 'blender', 'robot', 'micro-onde', 'four', 'friteuse', 'bouilloire', 'cafetière', 'grille-pain', 'batteur', 'hachoir', 'cocotte', 'marmite', 'wok', 'cuiseur', 'réfrigérateur', 'lave-vaisselle', 'congélateur', 'cuisinière', 'plaque', 'hotte', 'électroménager', 'tasse', 'mug', 'assiette', 'bol', 'saladier', 'verre', 'couverts', 'service'];
      const fromCategories = getProductsByCategoryIds(SECTION_CATEGORIES.cuisine);
      // Ajouter aussi les produits maison qui matchent des mots-clés cuisine
      const maisonProducts = getProductsByCategoryIds([CATEGORY_IDS.MAISON_JARDIN]);
      const maisonKitchen = maisonProducts.filter((p: any) => {
        const text = `${p.name || ''} ${p.meta_title || ''} ${p.meta_description || ''}`.toLowerCase();
        return kitchenKeywords.some(k => text.includes(k));
      });
      const all = [...fromCategories, ...maisonKitchen].filter((p, i, arr) => arr.findIndex(x => x.id === p.id) === i);
      // Trier : ustensiles et électroménager en premier
      return all.sort((a: any, b: any) => {
        const textA = `${a.name || ''}`.toLowerCase();
        const textB = `${b.name || ''}`.toLowerCase();
        const scoreA = kitchenKeywords.some(k => textA.includes(k)) ? 1 : 0;
        const scoreB = kitchenKeywords.some(k => textB.includes(k)) ? 1 : 0;
        return scoreB - scoreA;
      });
    },
    [allProducts]
  );

  // Heuristiques pour distinguer produits Homme / Femme
  // Mots-clés typiquement féminins (chaussures, accessoires, etc.)
  const WOMEN_ONLY_KEYWORDS = [
    'mule', 'mules', 'escarpin', 'escarpins', 'talon', 'talons',
    'slingback', 'ballerine', 'ballerines', 'sandale femme', 'sandales femme',
    'robe', 'jupe', 'blouse', 'corsage', 'bustier',
    'mademoiselle', 'sac à main', 'pochette femme',
    'vernis', 'rouge à lèvres', 'mascara',
    'lingerie', 'soutien-gorge', 'culotte', 'nuisette', 'body femme',
    'collant', 'legging femme', 'tunique', 'débardeur femme',
  ];

  const WOMEN_STORE_KEYWORDS = ['mademoiselle', 'de luxe', 'feminine', 'féminin'];

  // Mots-clés typiquement masculins
  const MEN_ONLY_KEYWORDS = [
    'cravate', 'noeud papillon', 'costume homme', 'blazer homme',
    'chemise homme', 'polo homme', 'bermuda homme', 'short homme',
    'boxer homme', 'caleçon', 'slip homme', 'chaussure homme',
    'basket homme', 'mocassin homme', 'derby homme', 'richelieu',
    'rasoir', 'tondeuse barbe', 'after-shave', 'aftershave',
    'barbier', 'barbe',
  ];

  const MEN_STORE_KEYWORDS = ['au masculin', 'homme', 'barbier', 'gentlemen'];

  const normalizeGenderText = (value: string): string =>
    (value || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

  const hasAnyGenderKeyword = (text: string, keywords: string[]): boolean => {
    const normalizedText = ` ${normalizeGenderText(text)} `;
    return keywords.some((keyword) => {
      const normalizedKeyword = normalizeGenderText(keyword);
      if (!normalizedKeyword) return false;
      return normalizedText.includes(` ${normalizedKeyword} `);
    });
  };

  const isMenProduct = (product: any): boolean => {
    const name = (product.name || '').toLowerCase();
    const storeName = (product.store?.name || product.shop?.name || '').toLowerCase();
    const meta = ((product.meta_title || '') + ' ' + (product.meta_description || '')).toLowerCase();
    const catName = (product.category?.name || '').toLowerCase();

    const text = `${name} ${storeName} ${meta} ${catName}`;

    // Exclure les produits clairement féminins
    if (hasAnyGenderKeyword(name, WOMEN_ONLY_KEYWORDS)) return false;
    if (hasAnyGenderKeyword(storeName, WOMEN_STORE_KEYWORDS)) return false;

    // Produits clairement masculins par leur nom
    if (hasAnyGenderKeyword(text, MEN_ONLY_KEYWORDS)) return true;
    // Boutique clairement masculine
    if (hasAnyGenderKeyword(storeName, MEN_STORE_KEYWORDS)) return true;

    const menKeywords = ['homme', 'masculin', 'men', 'garçon', 'monsieur', 'male', 'for men', 'mens'];
    return hasAnyGenderKeyword(text, menKeywords);
  };

  const isWomenProduct = (product: any): boolean => {
    const name = (product.name || '').toLowerCase();
    const storeName = (product.store?.name || product.shop?.name || '').toLowerCase();
    const meta = ((product.meta_title || '') + ' ' + (product.meta_description || '')).toLowerCase();
    const catName = (product.category?.name || '').toLowerCase();

    const text = `${name} ${storeName} ${meta} ${catName}`;

    // Exclure d'abord les produits clairement masculins
    if (hasAnyGenderKeyword(text, MEN_ONLY_KEYWORDS)) return false;
    if (hasAnyGenderKeyword(storeName, MEN_STORE_KEYWORDS)) return false;

    // Produits clairement féminins par leur nom
    if (hasAnyGenderKeyword(text, WOMEN_ONLY_KEYWORDS)) return true;
    // Boutique clairement féminine
    if (hasAnyGenderKeyword(storeName, WOMEN_STORE_KEYWORDS)) return true;

    const womenKeywords = ['femme', 'féminin', 'feminine', 'women', 'dame', 'fille', 'woman', 'female', 'lady'];
    return hasAnyGenderKeyword(text, womenKeywords);
  };

  // Produits de mode Homme / Femme basés sur catégorie + heuristiques
  const getModeMenProducts = (): any[] => {
    if (import.meta.env.DEV) {
      console.log('🔍 Mode base products count:', modeBaseProducts.length);
    }
    // 1) Produits explicitement masculins
    const men = modeBaseProducts.filter((p) => isMenProduct(p));
    if (import.meta.env.DEV) {
      console.log('👔 Men products found:', men.length);
    }
    if (men.length >= 4) return men;

    // 2) Fallback : produits non explicitement féminins
    const notWomen = modeBaseProducts.filter((p) => !isWomenProduct(p));
    if (import.meta.env.DEV) {
      console.log('🚹 Not-women products found:', notWomen.length);
    }
    if (notWomen.length >= 4) return shuffleArray(notWomen);

    // 3) Dernier recours : tous les produits mode (ne jamais laisser la section vide)
    if (import.meta.env.DEV) {
      console.log('⚠️ Using all mode products as fallback');
    }
    return shuffleArray([...modeBaseProducts]);
  };

  const getModeWomenProducts = (): any[] => {
    if (import.meta.env.DEV) {
      console.log('Mode base products count (women):', modeBaseProducts.length);
    }
    const women = modeBaseProducts.filter((p) => isWomenProduct(p));
    if (import.meta.env.DEV) {
      console.log('Women products found:', women.length);
    }
    if (women.length > 0) return shuffleArray([...women]);

    const notMen = modeBaseProducts.filter((p) => !isMenProduct(p));
    if (import.meta.env.DEV) {
      console.log('Women fallback not-men products found:', notMen.length);
    }
    if (notMen.length > 0) return shuffleArray([...notMen]);

    // 3) Dernier recours : tous les produits mode (ne jamais laisser la section vide)
    return shuffleArray([...modeBaseProducts]);
  };

  const modeWomenProducts = useMemo(
    () => getModeWomenProducts().slice(0, MAX_PRODUCTS_PER_SECTION),
    [modeBaseProducts]
  )

  // Heuristique pour identifier les produits Enfants/Bébé
  const isKidsProduct = (product: any): boolean => {
    const name = (product.name || '').toLowerCase();
    const storeName = (product.store?.name || product.shop?.name || '').toLowerCase();
    const meta = ((product.meta_title || '') + ' ' + (product.meta_description || '')).toLowerCase();

    const text = `${name} ${storeName} ${meta}`;

    const kidsKeywords = [
      'enfant', 'enfants', 'bébé', 'bebe', 'baby', 'kid', 'kids',
      'jouet', 'jouets', 'puericulture', 'puericulture'
    ];

    return kidsKeywords.some((k) => text.includes(k));
  };

  // Produits pour l'univers Enfants (catégories dédiées + fallback par mots-clés)
  const getKidsProducts = (): any[] => {
    const kidsFromBase = kidsBaseProducts.filter(isKidsProduct);

    if (kidsFromBase.length > 0) {
      return kidsFromBase;
    }

    // Fallback : chercher dans tous les produits ceux qui semblent être pour enfants
    const fallback = allProducts.filter(isKidsProduct);
    return shuffleArray(fallback);
  };

  // Flash Deals: utiliser les produits de la première Flash Sale active si disponible, sinon les produits en promo
  const flashSaleProducts = firstFlashSale?.products?.map(fp => fp.product).filter(Boolean) || []
  // Utiliser apiPromoProducts (chargés via is_on_promo) en priorité, sinon fallback sur allProducts
  const promoProducts = apiPromoProducts.length > 0 
    ? apiPromoProducts 
    : allProducts.filter((p: any) => 
        p.promo_price && Number(p.promo_price) > 0 && Number(p.promo_price) < Number(p.base_price)
      )
  const dealProducts = flashSaleProducts.length > 0 ? flashSaleProducts : promoProducts
  
  // Produits populaires: basés sur les ventes (order_count) ou vues (view_count) si disponibles
  const trendingProducts = useMemo(() => {
    return [...allProducts]
      .sort((a: any, b: any) => {
        const aScore = (a.order_count || 0) * 2 + (a.view_count || 0)
        const bScore = (b.order_count || 0) * 2 + (b.view_count || 0)
        return bScore - aScore
      })
      .slice(0, MAX_PRODUCTS_PER_SECTION)
  }, [allProducts])
  
  const newArrivals = useMemo(() => {
    return [...allProducts]
      .sort((a: any, b: any) => {
        const dateA = new Date(a.created_at || 0).getTime()
        const dateB = new Date(b.created_at || 0).getTime()
        return dateB - dateA
      })
      .slice(0, MAX_PRODUCTS_PER_SECTION)
  }, [allProducts])

  const bestSellers = useMemo(() => {
    return [...allProducts]
      .sort((a: any, b: any) => (b.order_count || 0) - (a.order_count || 0))
      .slice(0, MAX_PRODUCTS_PER_SECTION)
  }, [allProducts])

  // Produits actifs de la section dédiée Spécial Noël (fallback rétrocompatible)
  const christmasProducts = useMemo(
    () => getActiveFeaturedProducts(featuredNoel).slice(0, MAX_PRODUCTS_PER_SECTION),
    [featuredNoel]
  )

  // Sections dynamiques actives (non système, avec au moins 1 produit disponible), triées par position
  const activeDynamicSections = useMemo(() => {
    if (Array.isArray(dynamicSections)) {
      const now = new Date()
      return [...dynamicSections]
        .filter((sec) => {
          if (!sec || sec.is_system || sec.is_active === false || sec.show_on_web === false) {
            return false
          }
          if (sec.starts_at && now < new Date(sec.starts_at)) return false
          if (sec.ends_at && now > new Date(sec.ends_at)) return false
          return true
        })
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
        .map((sec) => ({
          section: sec,
          products: getActiveFeaturedProducts(sec.products).slice(0, MAX_PRODUCTS_PER_SECTION),
        }))
        .filter((entry) => entry.products.length > 0)
    }

    // Rétrocompatibilité si l'API ne renvoie pas encore `sections`
    if (IS_CHRISTMAS_THEME && christmasProducts.length > 0) {
      const fallbackNoel =
        DEFAULT_HOMEPAGE_SECTIONS.find((s) => s.slug === 'noel') || {
          slug: 'noel',
          title: 'Spécial Noël & Idées Cadeaux',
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
        }
      return [{ section: fallbackNoel, products: christmasProducts }]
    }

    return []
  }, [dynamicSections, christmasProducts])

  // Rail personnalisé "Sélectionné pour vous" / "Tendances BuyMore" (jamais vide)
  const displayedPersonalizedItems = useMemo<PersonalizedFeedItem[]>(() => {
    if (personalizedFeed.items.length > 0) {
      return personalizedFeed.items.slice(0, 12)
    }
    const pool = [...apiPromoProducts, ...bestSellers, ...allProducts]
    const seen = new Set<number>()
    const fallbackItems: PersonalizedFeedItem[] = []
    for (const product of pool) {
      if (!product || seen.has(product.id) || !isProductAvailableForClient(product)) continue
      seen.add(product.id)
      fallbackItems.push({
        product,
        badge: resolveFeedBadge({ product }),
      })
      if (fallbackItems.length >= 12) break
    }
    return fallbackItems
  }, [personalizedFeed.items, apiPromoProducts, bestSellers, allProducts])

  const personalizedSectionTitle =
    personalizedFeed.mode === 'personalized'
      ? personalizedFeed.title || 'Sélectionné pour vous'
      : personalizedFeed.title || 'Tendances BuyMore'
  
  // Calculer le pourcentage de réduction réel
  const getDiscountPercent = (product: any) => {
    if (!product.promo_price || Number(product.promo_price) >= Number(product.base_price)) return 0
    return Math.round((1 - Number(product.promo_price) / Number(product.base_price)) * 100)
  }

  const formatPrice = (price: string | number) => formatAmount(price)

  const nextBanner = () => setCurrentBanner((prev) => (prev + 1) % heroSliders.length)
  const prevBanner = () => setCurrentBanner((prev) => (prev - 1 + heroSliders.length) % heroSliders.length)

  const handleAddToCart = (e: React.MouseEvent, product: any) => {
    e.preventDefault()
    e.stopPropagation()
    if (!isProductAvailableForClient(product)) {
      showToast('Ce produit est actuellement indisponible.', 'error')
      return
    }
    if (isProductOutOfStock(product)) {
      showToast('Ce produit est en rupture de stock.', 'error')
      return
    }
    if (Array.isArray(product?.variants) && product.variants.length > 0) {
      showToast('Veuillez choisir une variante sur la fiche produit.', 'info')
      navigate(`/products/${product.slug || product.id}`)
      return
    }
    addItem(product, 1)
    showToast(`${product.name} ajouté au panier !`, 'success')
  }

  const handleToggleFavorite = (e: React.MouseEvent, product: any) => {
    e.preventDefault()
    e.stopPropagation()
    const added = toggleFavorite(product)
    showToast(added ? 'Ajouté aux favoris !' : 'Retiré des favoris', 'success')
  }

  const handleQuickView = (e: React.MouseEvent, product: any) => {
    e.preventDefault()
    e.stopPropagation()
    navigate(`/products/${product.slug || product.id}`)
  }

  const ProductCard = ({
    product,
    index,
    showDiscount = false,
    dark = false,
    personalizationBadge,
  }: {
    product: any
    index: number
    showDiscount?: boolean
    dark?: boolean
    personalizationBadge?: string
  }) => {
    if (!isProductAvailableForClient(product)) return null
    const outOfStock = isProductOutOfStock(product)
    const discountPercent = getDiscountPercent(product)
    // Vérifier si la promo est active (prix valide + dans la période de validité)
    const bp = Number(product.base_price) || 0
    const pp = Number(product.promo_price) || 0
    const pStart = product.promo_start_date
    const pEnd = product.promo_end_date
    const now = new Date()
    const startOk = !pStart || now >= new Date(pStart)
    const endOk = !pEnd || now <= new Date(pEnd)
    const isPromoActive = pp > 0 && pp < bp && startOk && endOk
    const hasDiscount = isPromoActive
    const finalPrice = hasDiscount ? product.promo_price : product.base_price

    return (
      <Link
        to={`/products/${product.slug || product.id}`}
        className={`group rounded-xl overflow-hidden hover:shadow-xl transition-all duration-300 ${dark ? 'bg-white/10 backdrop-blur-sm border border-white/20' : 'bg-white border border-gray-100'}`}
        onMouseEnter={() => {
          setHoveredProduct(product.id)
          setIsAutoScrollPaused(true)
        }}
        onMouseLeave={() => {
          setHoveredProduct(null)
          setIsAutoScrollPaused(false)
        }}
        onClick={() => handleProductClick(product)}
      >
        <div className="relative aspect-square bg-gray-50 overflow-hidden">
          {/* Product Banner - Enhanced */}
          {outOfStock && (
            <div className="absolute top-2 left-2 z-10 bg-red-600 text-white text-xs font-bold px-2.5 py-1 rounded-lg shadow-lg">
              Rupture de stock
            </div>
          )}
          {!outOfStock && hasDiscount && (
            <div className="absolute top-2 left-2 z-10 bg-gradient-to-r from-red-500 to-pink-600 text-white text-xs font-bold px-3 py-1.5 rounded-lg shadow-lg">
              -{discountPercent}% OFF
            </div>
          )}
          {!outOfStock && index < 3 && !hasDiscount && (
            <div className="absolute top-2 left-2 z-10 bg-gradient-to-r from-orange-500 to-red-600 text-white text-xs font-bold px-3 py-1.5 rounded-lg shadow-lg flex items-center gap-1">
              🔥 HOT
            </div>
          )}
          {index === 0 && (
            <div className="absolute top-2 right-2 z-10 bg-gradient-to-r from-yellow-400 to-orange-400 text-gray-900 text-xs font-bold px-2 py-1 rounded-full shadow-lg">
              ⭐ TOP
            </div>
          )}
          {(getImageUrl(product) || product.media?.[0]?.image_url || (product as any).images?.[0]?.image_url) ? (
            <img
              src={getImageUrl(product) || product.media?.[0]?.image_url || (product as any).images?.[0]?.image_url}
              alt={product.name}
              loading="lazy"
              className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-300"><Package className="h-12 w-12" /></div>
          )}
          <div className={`absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-2 transition-all duration-300 ${hoveredProduct === product.id ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
            <button
              onClick={(e) => handleToggleFavorite(e, product)}
              className={`w-8 h-8 rounded-full shadow flex items-center justify-center transition-colors ${isFavorite(product.id) ? 'bg-red-500 text-white' : 'bg-white hover:bg-red-500 hover:text-white'}`}
            >
              <Heart className={`w-4 h-4 ${isFavorite(product.id) ? 'fill-current' : ''}`} />
            </button>
            {!outOfStock && (
              <button
                onClick={(e) => handleAddToCart(e, product)}
                className="w-8 h-8 rounded-full bg-white shadow flex items-center justify-center hover:bg-green-500 hover:text-white transition-colors"
              >
                <ShoppingCart className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={(e) => handleQuickView(e, product)}
              className="w-8 h-8 rounded-full bg-white shadow flex items-center justify-center hover:bg-blue-500 hover:text-white transition-colors"
            >
              <Eye className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="p-3">
          {personalizationBadge && (
            <span className="inline-block mb-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#0f4c2b]/10 text-[#0f4c2b] border border-[#0f4c2b]/15">
              {personalizationBadge}
            </span>
          )}
          <p className={`text-xs mb-0.5 ${dark ? 'text-white/70' : 'text-gray-400'}`}>{product.store?.name || product.shop?.name || (typeof product.category === 'string' ? product.category : product.category?.name) || 'BuyMore'}</p>
          <h3 className={`font-medium text-sm line-clamp-2 mb-1 transition-colors ${dark ? 'text-white group-hover:text-white/80' : 'text-gray-900 group-hover:text-green-600'}`}>{product.name}</h3>
          <div className="flex items-center gap-1 mb-1">
            {[...Array(5)].map((_, i) => (<Star key={i} className={`w-3 h-3 ${i < 4 ? 'text-yellow-400 fill-yellow-400' : dark ? 'text-white/30' : 'text-gray-300'}`} />))}
            <span className={`text-xs ml-1 ${dark ? 'text-white/60' : 'text-gray-400'}`}>(24)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className={`font-bold text-sm ${dark ? 'text-white' : 'text-green-600'}`}>{formatPrice(finalPrice)} <span className="text-xs font-normal">FCFA</span></span>
            {hasDiscount && (
              <span className={`text-xs line-through ${dark ? 'text-white/50' : 'text-gray-400'}`}>{formatPrice(product.base_price)}</span>
            )}
          </div>
        </div>
      </Link>
    )
  }

  return (
    <div className="bg-gray-50 min-h-screen">
      {/* Hero Section avec Sidebar Catégories */}
      <section className="bg-white">
        <div className="container mx-auto px-4 py-4">
          <div className="flex gap-4">
            {/* Sidebar Catégories - Design BuyMore Moderne */}
            <div className="hidden lg:block w-60 flex-shrink-0 relative" onMouseLeave={() => setHoveredCategory(null)}>
              {/* Header avec couleurs BuyMore */}
              <div className="bg-gradient-to-r from-green-600 to-green-700 text-white rounded-t-xl px-4 py-3 flex items-center gap-2 shadow-lg">
                <div className="grid grid-cols-3 gap-0.5">
                  {[...Array(9)].map((_, i) => <div key={i} className="w-1.5 h-1.5 bg-white/60 rounded-full" />)}
                </div>
                <span className="font-bold text-sm">Nos Catégories</span>
              </div>
              
              {/* Liste des grandes catégories */}
              <div className="bg-white border-x border-b border-gray-200 rounded-b-xl shadow-lg">
                {megaMenuCategories.map((cat) => {
                  const isHovered = (hoveredCategory as any)?.id === cat.id
                  
                  return (
                    <div 
                      key={cat.id}
                      className="relative"
                      onMouseEnter={() => setHoveredCategory(cat as any)}
                    >
                      <Link 
                        to={`/products?category=${cat.slug}`}
                        className={`flex items-center gap-3 px-4 py-3 border-b border-gray-100 last:border-b-0 transition-all duration-200 ${
                          isHovered 
                            ? 'bg-gradient-to-r from-green-50 to-emerald-50 border-l-4 border-l-green-500' 
                            : 'hover:bg-gray-50 border-l-4 border-l-transparent'
                        }`}
                      >
                        <span className={`text-xl flex-shrink-0 transition-transform duration-200 ${isHovered ? 'scale-125' : ''}`}>
                          {cat.icon}
                        </span>
                        <span className={`text-sm flex-1 font-medium transition-colors ${
                          isHovered ? 'text-green-700' : 'text-gray-700'
                        }`}>
                          {cat.name}
                        </span>
                        <ChevronRight className={`w-4 h-4 transition-all duration-200 ${
                          isHovered ? 'text-green-600 translate-x-1' : 'text-gray-400'
                        }`} />
                      </Link>
                    </div>
                  )
                })}
                
                {/* Voir toutes les catégories */}
                <Link 
                  to="/categories" 
                  className="flex items-center justify-center gap-2 px-4 py-3 bg-gray-50 text-green-600 font-semibold text-sm hover:bg-green-50 transition-colors rounded-b-xl"
                >
                  <FolderTree className="w-4 h-4" />
                  Toutes les catégories
                </Link>
              </div>
              
              {/* Mega Menu Moderne - Couleurs BuyMore */}
              {hoveredCategory && (
                <div 
                  className="absolute left-full top-0 ml-1 bg-white rounded-xl shadow-2xl border border-gray-100 z-50 overflow-hidden"
                  style={{ width: '580px' }}
                  onMouseEnter={() => setHoveredCategory(hoveredCategory)}
                  onMouseLeave={() => setHoveredCategory(null)}
                >
                  {/* Header du Mega Menu */}
                  <div className="bg-gradient-to-r from-green-600 to-emerald-600 px-5 py-4">
                    <div className="flex items-center gap-3">
                      <span className="text-3xl">{(hoveredCategory as any).icon}</span>
                      <div>
                        <h3 className="text-white font-bold text-lg">{(hoveredCategory as any).name}</h3>
                        <p className="text-white/80 text-sm">Découvrez notre sélection</p>
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex">
                    {/* Sous-catégories */}
                    <div className="flex-1 p-5">
                      {/* Liens rapides */}
                      <div className="flex gap-4 mb-4 pb-3 border-b border-gray-100">
                        <Link 
                          to={`/products?category=${(hoveredCategory as any).slug}&sort=newest`} 
                          className="inline-flex items-center gap-1 text-sm font-medium text-green-600 hover:text-green-700 hover:underline"
                        >
                          <Sparkles className="w-3 h-3" /> Nouveautés
                        </Link>
                        <Link 
                          to={`/products?category=${(hoveredCategory as any).slug}&promo=true`} 
                          className="inline-flex items-center gap-1 text-sm font-medium text-orange-500 hover:text-orange-600 hover:underline"
                        >
                          <Zap className="w-3 h-3" /> Promotions
                        </Link>
                      </div>
                      
                      {/* Sous-catégories en 2 colonnes */}
                      <div className="grid grid-cols-2 gap-x-6 gap-y-1">
                        {((hoveredCategory as any).subcategories || []).map((sub: any, idx: number) => (
                          <Link 
                            key={idx}
                            to={`/products?category=${sub.slug}`}
                            className="flex items-center gap-2 py-2 text-sm text-gray-600 hover:text-green-600 transition-colors group"
                          >
                            <ChevronRight className="w-3 h-3 text-gray-300 group-hover:text-green-500 group-hover:translate-x-0.5 transition-all" />
                            {sub.name}
                          </Link>
                        ))}
                      </div>
                      
                      {/* Bouton voir tout */}
                      <Link 
                        to={`/products?category=${(hoveredCategory as any).slug}`}
                        className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-green-600 hover:text-green-700 hover:underline"
                      >
                        Voir tous les produits
                        <ArrowRight className="w-4 h-4" />
                      </Link>
                    </div>
                    
                    {/* Image grande à droite */}
                    <div className="w-52 flex-shrink-0 bg-gradient-to-br from-gray-50 to-gray-100 flex items-center justify-center p-4">
                      <img 
                        src={(hoveredCategory as any).image} 
                        alt={(hoveredCategory as any).name}
                        loading="lazy"
                        className="w-full h-auto object-cover rounded-xl shadow-lg max-h-[260px]"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Hero Carousel */}
            <div className="flex-1">
              <div className="relative h-[300px] md:h-[400px] rounded-xl overflow-hidden bg-gray-900">
                {heroSliders.map((banner, index) => {
                  const hasImage = Boolean(banner.image_url && banner.image_url.trim())
                  const hasSubtitle = Boolean(banner.subtitle && banner.subtitle.trim())
                  const hasTitle = Boolean(banner.title && banner.title.trim())
                  const hasDescription = Boolean(banner.description && banner.description.trim())
                  const hasCta = Boolean(banner.cta_text && banner.cta_text.trim())
                  const hasAnyText = hasSubtitle || hasTitle || hasDescription || hasCta

                  return (
                    <div
                      key={index}
                      className={`absolute inset-0 transition-all duration-700 ${currentBanner === index ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
                    >
                      <div className={`h-full flex items-center relative ${hasImage ? '' : `bg-gradient-to-r ${banner.bg_color || 'from-[#0f4c2b] to-[#1a5f3a]'}`}`}>
                        {hasImage && (
                          <img
                            src={banner.image_url}
                            alt={banner.title || ''}
                            className="absolute inset-0 w-full h-full object-cover"
                            style={{ objectPosition: banner.image_position || 'center center' }}
                          />
                        )}
                        {hasAnyText && (
                          <>
                            {hasImage && (
                              <div className="pointer-events-none absolute inset-y-0 left-0 w-3/4 md:w-2/3 bg-gradient-to-r from-black/45 via-black/20 to-transparent" />
                            )}
                            <div className="container mx-auto px-6 md:px-12 relative z-10">
                              <div className="max-w-xl">
                                {hasSubtitle && (
                                  <span className="inline-block px-3 py-1 bg-black/35 backdrop-blur-sm rounded-full text-white text-sm mb-3 drop-shadow">
                                    {banner.subtitle}
                                  </span>
                                )}
                                {hasTitle && (
                                  <h1 className="text-3xl md:text-5xl font-black text-white mb-3 drop-shadow-[0_2px_6px_rgba(0,0,0,0.55)]">
                                    {banner.title}
                                  </h1>
                                )}
                                {hasDescription && (
                                  <p className="text-white/95 mb-6 text-lg drop-shadow-[0_1px_4px_rgba(0,0,0,0.55)]">
                                    {banner.description}
                                  </p>
                                )}
                                {hasCta && (
                                  <Link
                                    to={banner.cta_link || '/deals'}
                                    className="inline-flex items-center gap-2 bg-white text-gray-900 px-6 py-3 rounded-full font-bold hover:bg-yellow-400 transition-colors shadow-lg"
                                  >
                                    {banner.cta_text} <ArrowRight className="w-5 h-5" />
                                  </Link>
                                )}
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  )
                })}
                <button onClick={prevBanner} className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-12 h-12 rounded-full bg-white/40 backdrop-blur-sm flex items-center justify-center text-white hover:bg-white/60 transition-all shadow-lg cursor-pointer"><ChevronLeft className="w-7 h-7" /></button>
                <button onClick={nextBanner} className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-12 h-12 rounded-full bg-white/40 backdrop-blur-sm flex items-center justify-center text-white hover:bg-white/60 transition-all shadow-lg cursor-pointer"><ChevronRight className="w-7 h-7" /></button>
                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex gap-2">
                  {heroSliders.map((_, index) => (<button key={index} onClick={() => setCurrentBanner(index)} className={`h-2 rounded-full transition-all ${currentBanner === index ? 'bg-white w-8' : 'bg-white/50 w-2'}`} />))}
                </div>
              </div>

              {/* Mini Banners - Toujours afficher 3 à la fois avec slider si > 3 */}
              <div className="relative mt-4">
                <div className="grid grid-cols-3 gap-3 overflow-hidden">
                  {/* Afficher 3 bannières à la fois */}
                  {[0, 1, 2].map((offset) => {
                    const index = (currentPromoBanner + offset) % promoBannersData.length
                    const banner = promoBannersData[index]
                    if (!banner) return null
                    const hasImage = Boolean(banner.image_url && banner.image_url.trim())
                    const hasText = Boolean(
                      (banner.subtitle && banner.subtitle.trim()) ||
                      (banner.title && banner.title.trim()) ||
                      (banner.discount && banner.discount.trim())
                    )
                    
                    return (
                      <Link 
                        key={index} 
                        to={banner.link || '/deals'} 
                        className={`relative h-24 md:h-28 rounded-xl overflow-hidden group transition-all duration-700 ${hasImage ? 'bg-gray-900' : `bg-gradient-to-r ${banner.bg_color || 'from-[#0f4c2b] to-[#1a5f3a]'}`}`}
                      >
                        {hasImage && (
                          <img
                            src={banner.image_url}
                            alt={banner.title || ''}
                            loading="lazy"
                            className="absolute inset-0 w-full h-full object-cover opacity-95 group-hover:scale-105 transition-transform duration-500"
                            style={{ objectPosition: banner.image_position || 'center center' }}
                          />
                        )}
                        {hasText && (
                          <>
                            {hasImage && (
                              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t from-black/70 via-black/30 to-transparent" />
                            )}
                            <div className="relative z-10 p-3 h-full flex flex-col justify-between">
                              <div>
                                {banner.subtitle && (
                                  <p className="text-white/90 text-xs drop-shadow">{banner.subtitle}</p>
                                )}
                                {banner.title && (
                                  <h4 className="text-white font-bold text-sm md:text-base drop-shadow">{banner.title}</h4>
                                )}
                              </div>
                              {banner.discount && (
                                <span className="text-yellow-300 font-black text-lg drop-shadow">{banner.discount}</span>
                              )}
                            </div>
                          </>
                        )}
                      </Link>
                    )
                  })}
                </div>
                
              </div>
            </div>

            {/* Sidebar Produits - Desktop */}
            <div className="hidden xl:block w-56 flex-shrink-0">
              <div className="bg-orange-500 text-white rounded-t-xl px-4 py-3">
                <h3 className="font-bold flex items-center gap-2"><Zap className="w-5 h-5" /> Top Ventes</h3>
              </div>
              <div className="bg-white border border-gray-200 rounded-b-xl shadow-sm divide-y divide-gray-100">
                {featuredTopVentes.length > 0 ? (
                  featuredTopVentes.slice(0, 6).map((featured) => {
                    const product = featured.product
                    if (!product) return null
                    
                    return (
                      <Link key={product.id} to={`/products/${product.slug || product.id}`} className="flex gap-3 p-3 hover:bg-gray-50 transition-colors">
                        {(product.images?.[0]?.image_url || product.media?.[0]?.image_url) ? (
                          <img src={product.images?.[0]?.image_url || product.media?.[0]?.image_url} alt="" loading="lazy" className="w-14 h-14 rounded-lg object-cover" />
                        ) : (
                          <div className="w-14 h-14 rounded-lg bg-gray-100 flex items-center justify-center"><Package className="w-7 h-7 text-gray-400" /></div>
                        )}
                        <div className="flex-1 min-w-0">
                          <h4 className="text-xs font-medium text-gray-900 line-clamp-2">{product.name}</h4>
                          {(() => {
                            const b = Number(product.base_price) || 0
                            const p = Number(product.promo_price) || 0
                            const ps = product.promo_start_date
                            const pe = product.promo_end_date
                            const n = new Date()
                            const active = p > 0 && p < b && (!ps || n >= new Date(ps)) && (!pe || n <= new Date(pe))
                            return active ? (
                              <div className="mt-1 flex items-center gap-1.5">
                                <span className="text-red-600 font-bold text-sm">{formatPrice(p)} FCFA</span>
                                <span className="text-gray-400 text-xs line-through">{formatPrice(b)}</span>
                              </div>
                            ) : (
                              <p className="text-green-600 font-bold text-sm mt-1">{formatPrice(b)} FCFA</p>
                            )
                          })()}
                        </div>
                      </Link>
                    )
                  })
                ) : (
                  <div className="p-4 text-center text-gray-500 text-sm">
                    Aucun produit vedette
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Bar */}
      <section className="bg-white border-y border-gray-200 py-4">
        <div className="container mx-auto px-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { icon: Truck, title: 'Livraison Rapide', desc: 'Partout à Bamako', color: 'text-green-600' },
              { icon: Shield, title: 'Paiement Sécurisé', desc: '100% protégé', color: 'text-blue-600' },
              { icon: RefreshCw, title: 'Retour Facile', desc: 'Sous 7 jours', color: 'text-orange-600' },
              { icon: Clock, title: 'Support 24/7', desc: 'Assistance rapide', color: 'text-purple-600' },
            ].map((feature, index) => (
              <div key={index} className="flex items-center gap-3">
                <div className={`w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center ${feature.color}`}><feature.icon className="w-6 h-6" /></div>
                <div><h4 className="font-semibold text-gray-900 text-sm">{feature.title}</h4><p className="text-xs text-gray-500">{feature.desc}</p></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Sections dynamiques actives (Spécial Noël, Ramadan, Tabaski, Soldes, etc.) */}
      {activeDynamicSections.map(({ section: dynSection, products: sectionProducts }) => {
        const bgHex = normalizeHexColor(dynSection.bg_color, '#0f4c2b')
        const accentHex = normalizeHexColor(dynSection.accent_color, '#e8d20c')
        const bgTextColor = getReadableTextColor(bgHex)
        const accentTextColor = getReadableTextColor(accentHex)
        const isNoelSection = dynSection.slug === 'noel'
        const displayTitle =
          dynSection.emoji && !dynSection.title.startsWith(dynSection.emoji)
            ? `${dynSection.emoji} ${dynSection.title}`
            : dynSection.title
        const shortChipLabel = dynSection.badge_text || dynSection.title

        return (
          <section
            key={dynSection.slug}
            aria-label={dynSection.title}
            data-dynamic-section={dynSection.slug}
            className="relative overflow-hidden py-8 md:py-10 border-y-2"
            style={{
              background: `linear-gradient(120deg, ${bgHex} 0%, ${shiftHexColor(bgHex, 24)} 55%, ${shiftHexColor(bgHex, -18)} 100%)`,
              borderColor: `${accentHex}b3`,
              color: bgTextColor,
            }}
          >
            {isNoelSection && <ChristmasSnow variant="subtle" />}
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-1 opacity-80"
              style={{ background: `linear-gradient(to right, transparent, ${accentHex}, transparent)` }}
            />
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 h-1 opacity-80"
              style={{ background: `linear-gradient(to right, transparent, ${accentHex}, transparent)` }}
            />

            <div className="container mx-auto px-4 relative z-10">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                <div className="flex items-center gap-3.5">
                  <div
                    className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-lg text-2xl border shrink-0"
                    style={{
                      backgroundColor: 'rgba(255,255,255,0.14)',
                      borderColor: `${accentHex}99`,
                    }}
                  >
                    {dynSection.emoji || '✨'}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl md:text-2xl font-extrabold tracking-tight" style={{ color: bgTextColor }}>
                        {displayTitle}
                      </h2>
                      {dynSection.badge_text && (
                        <span
                          className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold shadow-sm"
                          style={{ backgroundColor: accentHex, color: accentTextColor }}
                        >
                          {dynSection.badge_text}
                        </span>
                      )}
                    </div>
                    {dynSection.subtitle && (
                      <p className="text-sm mt-0.5 opacity-90" style={{ color: bgTextColor }}>
                        {dynSection.subtitle}
                      </p>
                    )}
                  </div>
                </div>

                <Link
                  to={`/deals?section=${encodeURIComponent(dynSection.slug)}`}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full text-sm font-bold hover:opacity-90 transition-opacity shadow-md self-start sm:self-auto whitespace-nowrap"
                  style={{ backgroundColor: accentHex, color: accentTextColor }}
                >
                  Voir tout <ArrowRight className="w-4 h-4" />
                </Link>
              </div>

              <div className="relative group">
                {sectionProducts.length > 4 && (
                  <>
                    <button
                      type="button"
                      aria-label={`Produits ${dynSection.title} précédents`}
                      onClick={() => dynamicSectionScrollRefs.current[dynSection.slug]?.scrollBy({ left: -320, behavior: 'smooth' })}
                      className="hidden md:flex absolute left-0 top-1/2 z-20 h-10 w-10 -translate-x-3 -translate-y-1/2 items-center justify-center rounded-full bg-white text-gray-900 shadow-lg transition-all group-hover:translate-x-0 group-hover:opacity-100 opacity-0"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Produits ${dynSection.title} suivants`}
                      onClick={() => dynamicSectionScrollRefs.current[dynSection.slug]?.scrollBy({ left: 320, behavior: 'smooth' })}
                      className="hidden md:flex absolute right-0 top-1/2 z-20 h-10 w-10 translate-x-3 -translate-y-1/2 items-center justify-center rounded-full bg-white text-gray-900 shadow-lg transition-all group-hover:translate-x-0 group-hover:opacity-100 opacity-0"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </>
                )}

                <div
                  ref={(el) => {
                    dynamicSectionScrollRefs.current[dynSection.slug] = el
                  }}
                  className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-2 scrollbar-hide snap-x snap-mandatory scroll-smooth"
                >
                  {sectionProducts.map((product: any) => {
                    const outOfStock = isProductOutOfStock(product)
                    const bp = Number(product.base_price) || 0
                    const pp = Number(product.promo_price) || 0
                    const now = new Date()
                    const startOk = !product.promo_start_date || now >= new Date(product.promo_start_date)
                    const endOk = !product.promo_end_date || now <= new Date(product.promo_end_date)
                    const hasDiscount = pp > 0 && pp < bp && startOk && endOk
                    const discountPercent = hasDiscount ? Math.round((1 - pp / bp) * 100) : 0
                    const finalPrice = hasDiscount ? product.promo_price : product.base_price
                    const imageUrl = getImageUrl(product) || product.media?.[0]?.image_url || product.images?.[0]?.image_url

                    return (
                      <Link
                        key={product.id}
                        to={`/products/${product.slug || product.id}`}
                        onClick={() => handleProductClick(product)}
                        className="group/card w-[165px] sm:w-[195px] md:w-[215px] flex-shrink-0 snap-start bg-white rounded-xl overflow-hidden border shadow-md hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300"
                        style={{ borderColor: `${accentHex}66` }}
                      >
                        <div className="relative aspect-square bg-gray-50 overflow-hidden">
                          {outOfStock ? (
                            <div className="absolute top-2 left-2 z-10 bg-red-600 text-white text-[11px] font-bold px-2 py-0.5 rounded-md shadow">
                              Rupture
                            </div>
                          ) : hasDiscount ? (
                            <div className="absolute top-2 left-2 z-10 bg-red-600 text-white text-[11px] font-bold px-2 py-0.5 rounded-md shadow">
                              -{discountPercent}%
                            </div>
                          ) : null}

                          <div
                            className="absolute top-2 right-2 z-10 border text-[11px] font-bold px-2 py-0.5 rounded-full shadow max-w-[125px] truncate"
                            style={{
                              backgroundColor: bgHex,
                              color: accentHex,
                              borderColor: `${accentHex}99`,
                            }}
                          >
                            {dynSection.emoji ? `${dynSection.emoji} ` : ''}
                            {shortChipLabel}
                          </div>

                          {imageUrl ? (
                            <img
                              src={imageUrl}
                              alt={product.name}
                              loading="lazy"
                              className="w-full h-full object-cover group-hover/card:scale-105 transition-transform duration-500"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-gray-300">
                              <Package className="h-12 w-12" />
                            </div>
                          )}

                          <div className="absolute bottom-2 right-2 flex gap-1.5 opacity-0 group-hover/card:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={(e) => handleToggleFavorite(e, product)}
                              aria-label="Ajouter aux favoris"
                              className={`w-8 h-8 rounded-full shadow flex items-center justify-center transition-colors ${isFavorite(product.id) ? 'bg-red-500 text-white' : 'bg-white text-gray-700 hover:bg-red-500 hover:text-white'}`}
                            >
                              <Heart className={`w-4 h-4 ${isFavorite(product.id) ? 'fill-current' : ''}`} />
                            </button>
                            {!outOfStock && (
                              <button
                                type="button"
                                onClick={(e) => handleAddToCart(e, product)}
                                aria-label="Ajouter au panier"
                                className="w-8 h-8 rounded-full bg-white text-gray-700 shadow flex items-center justify-center hover:bg-[#0f4c2b] hover:text-white transition-colors"
                              >
                                <ShoppingCart className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="p-3">
                          <p className="text-[11px] text-gray-400 truncate mb-0.5">
                            {product.store?.name || product.shop?.name || product.category?.name || 'BuyMore'}
                          </p>
                          <h3 className="font-semibold text-gray-900 text-sm line-clamp-2 min-h-[2.5rem] transition-colors">
                            {product.name}
                          </h3>
                          <div className="mt-2 flex items-baseline gap-2 flex-wrap">
                            <span className="font-bold text-sm text-[#0f4c2b]">
                              {formatPrice(finalPrice)} <span className="text-xs font-normal">FCFA</span>
                            </span>
                            {hasDiscount && (
                              <span className="text-xs text-gray-400 line-through">
                                {formatPrice(product.base_price)}
                              </span>
                            )}
                          </div>
                        </div>
                      </Link>
                    )
                  })}
                </div>
              </div>
            </div>
          </section>
        )
      })}

      {/* Catégories Mobile - Utilise les vraies catégories parentes */}
      <section className="lg:hidden py-4 bg-white">
        <div className="container mx-auto px-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-bold text-gray-900">Catégories</h2>
            <Link to="/categories" className="text-green-600 text-sm font-medium flex items-center gap-1">
              Voir tout <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide">
            {(parentCategories.length > 0 ? parentCategories : mainCategories).slice(0, 12).map((cat: any, index: number) => {
              const catImage = parentCategories.length > 0 ? getCategoryImage(cat) : cat.image
              const colors = ['bg-pink-500', 'bg-green-500', 'bg-purple-500', 'bg-orange-500', 'bg-blue-500', 'bg-cyan-500', 'bg-red-500', 'bg-teal-500', 'bg-indigo-500', 'bg-amber-500', 'bg-rose-500', 'bg-emerald-500']
              const bgColor = cat.color || colors[index % colors.length]
              
              return (
                <Link 
                  key={cat.slug || cat.id} 
                  to={`/products?category=${cat.slug}`} 
                  className="flex flex-col items-center gap-2 min-w-[70px]"
                >
                  <div className={`w-14 h-14 rounded-full ${bgColor} flex items-center justify-center shadow-lg overflow-hidden ring-2 ring-white`}>
                    {catImage ? (
                      <img src={catImage} alt={cat.name} loading="lazy" className="w-full h-full object-cover" />
                    ) : (
                      <Package className="w-6 h-6 text-white" />
                    )}
                  </div>
                  <span className="text-xs text-gray-700 font-medium text-center line-clamp-1 w-16">{cat.name}</span>
                </Link>
              )
            })}
          </div>
        </div>
      </section>

      {/* Reprenez votre visite - remonté après les catégories si >= 2 produits consultés */}
      {recentlyViewedProducts.length >= 2 && (
        <section className="py-6 bg-white border-t border-gray-100" data-testid="home-resume-visit">
          <div className="container mx-auto px-4">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[#0f4c2b]/10 flex items-center justify-center">
                  <Clock className="w-5 h-5 text-[#0f4c2b]" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-gray-900">Reprenez votre visite</h2>
                  <p className="text-gray-500 text-sm">Vos articles consultés récemment</p>
                </div>
              </div>
              <Link to="/products" className="text-[#0f4c2b] text-sm font-medium flex items-center gap-1 hover:gap-2 transition-all">
                Continuer <ChevronRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="relative group">
              <button
                type="button"
                aria-label="Défiler vers la gauche"
                onClick={() => recentScrollRef?.scrollBy({ left: -300, behavior: 'smooth' })}
                className="hidden md:flex absolute left-0 top-1/2 -translate-y-1/2 z-20 w-10 h-10 bg-white rounded-full items-center justify-center shadow-lg hover:bg-[#0f4c2b] hover:text-white transition-all opacity-0 group-hover:opacity-100 -translate-x-4 group-hover:translate-x-0"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                type="button"
                aria-label="Défiler vers la droite"
                onClick={() => recentScrollRef?.scrollBy({ left: 300, behavior: 'smooth' })}
                className="hidden md:flex absolute right-0 top-1/2 -translate-y-1/2 z-20 w-10 h-10 bg-white rounded-full items-center justify-center shadow-lg hover:bg-[#0f4c2b] hover:text-white transition-all opacity-0 group-hover:opacity-100 translate-x-4 group-hover:translate-x-0"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
              <div ref={setRecentScrollRef} className="flex gap-4 overflow-x-auto pb-2 scrollbar-hide snap-x snap-mandatory">
                {recentlyViewedProducts.slice(0, 12).map((product: any, index: number) => (
                  <div key={product.id} className="w-[165px] sm:w-[195px] md:w-[215px] flex-shrink-0 snap-start">
                    <ProductCard product={product} index={index} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Sélectionné pour vous / Tendances BuyMore - avant Boutiques / Flash Deals */}
      {(productsLoading || displayedPersonalizedItems.length > 0) && (
        <section className="py-7 bg-gradient-to-r from-[#0f4c2b]/[0.04] via-white to-[#e8d20c]/[0.08] border-y border-gray-100" data-testid="home-personalized-rail">
          <div className="container mx-auto px-4">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[#0f4c2b] flex items-center justify-center shadow-sm">
                  <Sparkles className="w-5 h-5 text-[#e8d20c]" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-gray-900">{personalizedSectionTitle}</h2>
                  <p className="text-gray-500 text-sm">
                    {personalizedFeed.mode === 'personalized'
                      ? 'Une sélection adaptée à vos centres d’intérêt'
                      : 'Les produits les plus appréciés sur BuyMore'}
                  </p>
                </div>
              </div>
              <Link to="/products" className="text-[#0f4c2b] text-sm font-semibold flex items-center gap-1 hover:gap-2 transition-all">
                Voir tout <ChevronRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="relative group">
              <button
                type="button"
                aria-label="Défiler les recommandations vers la gauche"
                onClick={() => personalizedScrollRef?.scrollBy({ left: -320, behavior: 'smooth' })}
                className="hidden md:flex absolute left-0 top-1/2 -translate-y-1/2 z-20 w-10 h-10 bg-white rounded-full items-center justify-center shadow-lg hover:bg-[#0f4c2b] hover:text-white transition-all opacity-0 group-hover:opacity-100 -translate-x-4 group-hover:translate-x-0"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                type="button"
                aria-label="Défiler les recommandations vers la droite"
                onClick={() => personalizedScrollRef?.scrollBy({ left: 320, behavior: 'smooth' })}
                className="hidden md:flex absolute right-0 top-1/2 -translate-y-1/2 z-20 w-10 h-10 bg-white rounded-full items-center justify-center shadow-lg hover:bg-[#0f4c2b] hover:text-white transition-all opacity-0 group-hover:opacity-100 translate-x-4 group-hover:translate-x-0"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
              <div ref={setPersonalizedScrollRef} className="flex gap-4 overflow-x-auto pb-3 scrollbar-hide snap-x snap-mandatory">
                {productsLoading && displayedPersonalizedItems.length === 0 ? (
                  <SectionSkeleton count={6} />
                ) : (
                  displayedPersonalizedItems.map((entry, index) => (
                    <div key={entry.product.id} className="w-[165px] sm:w-[195px] md:w-[215px] flex-shrink-0 snap-start">
                      <ProductCard
                        product={entry.product}
                        index={index}
                        personalizationBadge={entry.badge || resolveFeedBadge(entry)}
                      />
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Boutiques en vedette */}
      {/* Boutiques en vedette - Afficher seulement si des boutiques existent */}
      {featuredShops.length > 0 && (
        <section className="py-6 bg-gray-50">
          <div className="container mx-auto px-4">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-900">Boutiques en vedette</h2>
              <Link to="/shops" className="text-green-600 text-sm font-medium flex items-center gap-1">Voir tout <ChevronRight className="w-4 h-4" /></Link>
            </div>
            <div className="relative group">
              <button
                onClick={() => featuredShopsScrollRef?.scrollBy({ left: -320, behavior: 'smooth' })}
                className="hidden md:flex absolute left-0 top-1/2 z-20 h-11 w-11 -translate-x-4 -translate-y-1/2 items-center justify-center rounded-full bg-white shadow-lg transition-all hover:bg-green-500 hover:text-white group-hover:translate-x-0 group-hover:opacity-100 opacity-0"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                onClick={() => featuredShopsScrollRef?.scrollBy({ left: 320, behavior: 'smooth' })}
                className="hidden md:flex absolute right-0 top-1/2 z-20 h-11 w-11 translate-x-4 -translate-y-1/2 items-center justify-center rounded-full bg-white shadow-lg transition-all hover:bg-green-500 hover:text-white group-hover:translate-x-0 group-hover:opacity-100 opacity-0"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
              <div ref={setFeaturedShopsScrollRef} className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-3 scrollbar-hide snap-x snap-mandatory scroll-smooth">
                {featuredShops.map((shop, index) => (
                  <Link
                    key={shop.id}
                    to={`/shops/${shop.id}`}
                    className="group relative h-[230px] w-[280px] flex-shrink-0 snap-start overflow-hidden rounded-xl shadow-lg transition-transform hover:scale-[1.02] md:w-[320px]"
                  >
                    {/* Shop Banner Image as Background */}
                    {shop.banner_url ? (
                      <div className="absolute inset-0">
                        <img src={shop.banner_url} alt={shop.name} loading="lazy" className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent"></div>
                      </div>
                    ) : (
                      <div className={`absolute inset-0 bg-gradient-to-br ${shopColors[index % shopColors.length]}`}>
                        <div className="absolute top-0 right-0 w-20 h-20 bg-white/10 rounded-full -translate-y-8 translate-x-8"></div>
                      </div>
                    )}

                    {/* Content */}
                    <div className="relative z-10 p-6 text-white">
                      {/* Shop Logo - Larger and more prominent */}
                      <div className="w-16 h-16 rounded-full bg-white flex items-center justify-center mb-3 overflow-hidden shadow-md">
                        {shop.logo_url ? (
                          <img src={shop.logo_url} alt={shop.name} loading="lazy" className="w-full h-full object-cover" />
                        ) : (
                          <Store className="w-8 h-8 text-gray-600" />
                        )}
                      </div>

                      <h3 className="font-bold text-lg">{shop.name}</h3>
                      <p className="text-white/90 text-sm mb-2">{shop.category || shop.city || 'Boutique'}</p>
                      <div className="flex items-center gap-1 mt-2">
                        <Star className="w-4 h-4 fill-yellow-300 text-yellow-300" />
                        <span className="text-sm font-semibold">{(shop.rating !== undefined && shop.rating !== null) ? Number(shop.rating).toFixed(1) : '0.0'}</span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Toutes les boutiques - Afficher seulement si des boutiques existent */}
      {allShopsData.length > 0 && (
        <section className="py-4 bg-white">
          <div className="container mx-auto px-4">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-900">Toutes les boutiques</h2>
              <Link to="/shops" className="text-green-600 text-sm font-medium flex items-center gap-1">Voir tout <ChevronRight className="w-4 h-4" /></Link>
            </div>
            <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-hide">
              {allShopsData.map((shop) => (
                <Link key={shop.id} to={`/shops/${shop.id}`} className="flex flex-col items-center gap-2 min-w-[80px] group">
                  <div className="w-16 h-16 rounded-full bg-green-100 border-2 border-green-200 flex items-center justify-center overflow-hidden group-hover:border-green-400 transition-colors">
                    {shop.logo_url ? (
                      <img src={shop.logo_url} alt={shop.name} loading="lazy" className="w-full h-full object-cover" />
                    ) : (
                      <Store className="w-6 h-6 text-green-600" />
                    )}
                  </div>
                  <span className="text-xs text-gray-700 font-medium text-center line-clamp-2 max-w-[80px] group-hover:text-green-600">{shop.name}</span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Flash Deals - Multiple sections */}
      {activeFlashSales.length > 0 && activeFlashSales.map((flashSaleData, sectionIndex) => {
        const saleProducts = flashSaleData.products?.map(fp => fp.product).filter(Boolean) || []
        if (saleProducts.length === 0) return null

        // Calculer le countdown pour cette flash sale
        const endDate = new Date(flashSaleData.flashSale.end_date).getTime()
        const now = new Date().getTime()
        const diff = endDate - now
        const saleCountdown = diff > 0 ? {
          days: Math.floor(diff / (1000 * 60 * 60 * 24)),
          hours: Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)),
          minutes: Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60)),
          seconds: Math.floor((diff % (1000 * 60)) / 1000)
        } : { days: 0, hours: 0, minutes: 0, seconds: 0 }

        // Déterminer le style de fond
        const bgColor = flashSaleData.flashSale.bg_color || 'from-red-500 to-orange-500'
        const isCustomColor = bgColor.startsWith('custom:')
        const isSolidColor = bgColor.startsWith('bg-')
        const isGradient = !isCustomColor && !isSolidColor
        
        // Styles inline pour padding/margin personnalisés (priorité sur Tailwind)
        const hasCustomPadding = flashSaleData.flashSale.custom_padding && flashSaleData.flashSale.custom_padding.trim() !== ''
        const hasCustomMargin = flashSaleData.flashSale.custom_margin && flashSaleData.flashSale.custom_margin.trim() !== ''
        
        const sectionStyle: React.CSSProperties = {
          ...(isCustomColor ? { backgroundColor: bgColor.replace('custom:', '') } : {}),
          ...(hasCustomPadding ? { padding: flashSaleData.flashSale.custom_padding! } : {}),
          ...(hasCustomMargin ? { margin: flashSaleData.flashSale.custom_margin! } : {})
        }
        
        // N'appliquer les classes Tailwind de padding que si pas de padding personnalisé
        const paddingClass = hasCustomPadding ? '' : 'py-8 md:py-10'
        const bgClass = isGradient ? `bg-gradient-to-r ${bgColor}` : (isSolidColor ? bgColor : '')
        const sectionClassName = `${paddingClass} ${bgClass}`.trim()

        return (
          <section key={flashSaleData.flashSale.id} className={sectionClassName} style={sectionStyle}>
            <div className="container mx-auto px-4">
              {/* Header: titre + countdown */}
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-6">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-white/20 flex items-center justify-center"><Zap className="w-6 h-6 text-yellow-300" /></div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl md:text-2xl font-bold text-white">
                        {IS_CHRISTMAS_THEME ? `🎄 ${flashSaleData.flashSale.title}` : flashSaleData.flashSale.title}
                      </h2>
                      {IS_CHRISTMAS_THEME && (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#f4d35e]/20 text-[#f4d35e] border border-[#f4d35e]/40">
                          Édition Fêtes
                        </span>
                      )}
                    </div>
                    <p className="text-white/80 text-sm">{flashSaleData.flashSale.description || `${saleProducts.length} produits en réduction`}</p>
                  </div>
                </div>
                {flashSaleData.flashSale.show_countdown !== false && (
                  <div className="flex items-center gap-3">
                    <span className="text-white/80 text-sm">Se termine dans:</span>
                    <div className="flex gap-1.5">
                      {saleCountdown.days > 0 && (
                        <div className="bg-white rounded-lg px-3 py-2 text-center min-w-[48px]">
                          <div className="text-lg font-black text-red-500">{String(saleCountdown.days).padStart(2, '0')}</div>
                          <div className="text-[10px] text-gray-500 font-medium">J</div>
                        </div>
                      )}
                      {[
                        { value: saleCountdown.hours, label: 'H' }, 
                        { value: saleCountdown.minutes, label: 'M' }, 
                        { value: saleCountdown.seconds, label: 'S' }
                      ].map((item, i) => (
                        <div key={i} className="bg-white rounded-lg px-3 py-2 text-center min-w-[48px]">
                          <div className="text-lg font-black text-red-500">{String(item.value).padStart(2, '0')}</div>
                          <div className="text-[10px] text-gray-500 font-medium">{item.label}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Slider avec navigation */}
              <div className="relative group">
                {/* Flèches de navigation */}
                {saleProducts.length > 6 && (
                  <>
                    <button
                      onClick={(e) => {
                        const container = (e.currentTarget.parentElement?.querySelector('.flash-slider') as HTMLElement)
                        if (container) container.scrollBy({ left: -300, behavior: 'smooth' })
                      }}
                      className="hidden md:flex absolute -left-2 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white shadow-lg items-center justify-center text-gray-700 hover:bg-gray-100 opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      onClick={(e) => {
                        const container = (e.currentTarget.parentElement?.querySelector('.flash-slider') as HTMLElement)
                        if (container) container.scrollBy({ left: 300, behavior: 'smooth' })
                      }}
                      className="hidden md:flex absolute -right-2 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white shadow-lg items-center justify-center text-gray-700 hover:bg-gray-100 opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </>
                )}

                <div className="flash-slider flex gap-4 overflow-x-auto pb-3 scrollbar-hide scroll-smooth">
                  {saleProducts.map((product: any) => {
                    const bpd = Number(product.base_price) || 0
                    const ppd = Number(product.promo_price) || 0
                    const psd = product.promo_start_date
                    const ped = product.promo_end_date
                    const nd = new Date()
                    const hasDiscount = ppd > 0 && ppd < bpd && (!psd || nd >= new Date(psd)) && (!ped || nd <= new Date(ped))
                    const discountPercent = hasDiscount ? Math.round(((bpd - ppd) / bpd) * 100) : 0
                    const finalPrice = hasDiscount ? ppd : bpd

                    return (
                      <Link 
                        key={product.id} 
                        to={`/products/${product.slug || product.id}`} 
                        className="flex-shrink-0 w-[160px] md:w-[180px] bg-white rounded-xl overflow-hidden shadow-lg hover:shadow-xl transition-shadow group/card"
                      >
                        <div className="relative aspect-square bg-gray-100 overflow-hidden">
                          {hasDiscount && discountPercent > 0 && (
                            <div className="absolute top-2 left-2 z-10 bg-red-500 text-white text-xs font-bold px-2 py-0.5 rounded">-{discountPercent}%</div>
                          )}
                          {(getImageUrl(product) || product.media?.[0]?.image_url) ? (
                            <img src={getImageUrl(product) || product.media?.[0]?.image_url} alt={product.name} loading="lazy" className="w-full h-full object-cover group-hover/card:scale-110 transition-transform duration-500" />
                          ) : (<div className="w-full h-full flex items-center justify-center text-gray-300"><Package className="h-10 w-10" /></div>)}
                        </div>
                        <div className="p-3">
                          <h3 className="font-medium text-gray-900 text-sm line-clamp-2 mb-1.5 leading-tight">{product.name}</h3>
                          <div className="flex flex-col">
                            <span className="text-red-600 font-bold text-sm">{formatPrice(finalPrice)} FCFA</span>
                            {hasDiscount && (
                              <span className="text-gray-400 text-xs line-through">{formatPrice(bpd)} FCFA</span>
                            )}
                          </div>
                        </div>
                      </Link>
                    )
                  })}
                </div>
              </div>
            </div>
          </section>
        )
      })}

      {/* Section Promotions - 2 lignes : promos + produits aléatoires (seulement si pas de flash sale active) */}
      {activeFlashSales.length === 0 && promoProducts.length > 0 && (() => {
        // Mélanger les promos et compléter avec des produits aléatoires pour remplir 2 lignes (12 items desktop)
        const GRID_SIZE = 12
        const promoIds = new Set(promoProducts.map((p: any) => p.id))
        const otherProducts = shuffleArray(allProducts.filter((p: any) => !promoIds.has(p.id))).slice(0, GRID_SIZE)
        const promoSlice = promoProducts.slice(0, GRID_SIZE)
        // Combiner : d'abord les promos, compléter avec des produits random
        const combined = [...promoSlice]
        if (combined.length < GRID_SIZE) {
          const needed = GRID_SIZE - combined.length
          const usedIds = new Set(combined.map((p: any) => p.id))
          const fillers = otherProducts.filter((p: any) => !usedIds.has(p.id)).slice(0, needed)
          combined.push(...fillers)
        }

        return (
          <section className="py-8 bg-gradient-to-b from-orange-50 to-white">
            <div className="container mx-auto px-4">
              <div className="flex items-center justify-between mb-5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-red-500 flex items-center justify-center">
                    <Percent className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-bold text-gray-900">
                        {IS_CHRISTMAS_THEME ? '🎄 Promotions en cours' : 'Promotions en cours'}
                      </h2>
                      {IS_CHRISTMAS_THEME && (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#c81e2b]/10 text-[#9e1620] border border-[#f4d35e]">
                          Spécial Noël
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-gray-500">{promoProducts.length} produit{promoProducts.length > 1 ? 's' : ''} en réduction</p>
                  </div>
                </div>
                <Link to="/deals" className="text-orange-600 font-medium flex items-center gap-1 hover:gap-2 transition-all text-sm">
                  Voir tout <ArrowRight size={16} />
                </Link>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                {combined.map((product: any) => {
                  const bp = Number(product.base_price) || 0
                  const pp = Number(product.promo_price) || 0
                  const isPromo = pp > 0 && pp < bp
                  const discPct = isPromo ? Math.round(((bp - pp) / bp) * 100) : 0
                  const finalPrice = isPromo ? pp : bp

                  return (
                    <Link key={product.id} to={`/products/${product.slug || product.id}`} className="group bg-white rounded-xl overflow-hidden shadow-sm hover:shadow-lg transition-all border border-gray-100">
                      <div className="relative aspect-square bg-gray-100 overflow-hidden">
                        {isPromo && discPct > 0 && (
                          <div className="absolute top-2 left-2 z-10 bg-red-500 text-white text-xs font-bold px-2 py-0.5 rounded-full">-{discPct}%</div>
                        )}
                        {(getImageUrl(product) || product.media?.[0]?.image_url) ? (
                          <img src={getImageUrl(product) || product.media?.[0]?.image_url} alt={product.name} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                        ) : (<div className="w-full h-full flex items-center justify-center text-gray-300"><Package className="h-10 w-10" /></div>)}
                      </div>
                      <div className="p-3">
                        <h3 className="font-medium text-gray-900 text-xs line-clamp-2 mb-1.5">{product.name}</h3>
                        {isPromo ? (
                          <>
                            <div className="flex flex-col">
                              <span className="text-red-600 font-bold text-sm">{formatPrice(pp)} FCFA</span>
                              <span className="text-gray-400 text-xs line-through">{formatPrice(bp)} FCFA</span>
                            </div>
                            <div className="mt-1">
                              <span className="text-xs text-green-600 font-medium">Économisez {formatPrice(bp - pp)} FCFA</span>
                            </div>
                          </>
                        ) : (
                          <span className="text-gray-900 font-bold text-sm">{formatPrice(finalPrice)} FCFA</span>
                        )}
                      </div>
                    </Link>
                  )
                })}
              </div>
            </div>
          </section>
        )
      })()}

      {/* Produits Populaires - Horizontal Slider with Auto-scroll */}
      <section className="py-8 bg-white">
        <div className="container mx-auto px-4">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold text-gray-900">Produits Populaires</h2>
            <Link to="/products" className="text-green-600 font-medium flex items-center gap-1 hover:gap-2 transition-all">
              Voir tout <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="relative group">
            {/* Left Arrow */}
            <button
              onClick={() => popularScrollRef?.scrollBy({ left: -300, behavior: 'smooth' })}
              className="hidden md:flex absolute left-0 top-1/2 -translate-y-1/2 z-20 w-12 h-12 bg-white rounded-full items-center justify-center shadow-lg hover:bg-green-500 hover:text-white transition-all opacity-0 group-hover:opacity-100 -translate-x-4 group-hover:translate-x-0"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>

            {/* Right Arrow */}
            <button
              onClick={() => popularScrollRef?.scrollBy({ left: 300, behavior: 'smooth' })}
              className="hidden md:flex absolute right-0 top-1/2 -translate-y-1/2 z-20 w-12 h-12 bg-white rounded-full items-center justify-center shadow-lg hover:bg-green-500 hover:text-white transition-all opacity-0 group-hover:opacity-100 translate-x-4 group-hover:translate-x-0"
            >
              <ChevronRight className="w-6 h-6" />
            </button>

            <div ref={setPopularScrollRef} className="flex gap-4 overflow-x-scroll pb-4 snap-x snap-mandatory scrollbar-hide">
              {productsLoading ? (
                <SectionSkeleton count={6} />
              ) : (
                trendingProducts.map((product: any, index: number) => (
                  <div key={product.id} className="w-[165px] sm:w-[195px] md:w-[215px] flex-shrink-0 snap-start">
                    <ProductCard product={product} index={index} />
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Rayons dynamiques réordonnés selon les centres d'intérêt du visiteur */}
      {sectionOrder.map((sectionKey) => {
        if (sectionKey === 'hommes') {
          return (
            <div key="hommes" data-home-section="hommes">
              {/* Section Hommes - Creative Design with Slider */}
              <LazySection>
              <section className="py-8 bg-gradient-to-br from-slate-50 to-gray-100">
                <div className="container mx-auto px-4">
                  <div className="flex items-center justify-between mb-6">
                    <div>
                      <h2 className="text-2xl font-bold text-gray-900">
                        Mode Homme
                      </h2>
                      <p className="text-gray-600 text-sm mt-1">Style et élégance masculine</p>
                    </div>
                    <Link to="/products?category=mode-homme" className="text-slate-700 font-medium flex items-center gap-1 hover:gap-2 transition-all">
                      Voir tout <ChevronRight className="w-4 h-4" />
                    </Link>
                  </div>
                  <div className="relative group">
                    <button
                      onClick={() => menScrollRef?.scrollBy({ left: -300, behavior: 'smooth' })}
                      className="hidden md:flex absolute left-0 top-1/2 -translate-y-1/2 z-20 w-10 h-10 bg-white rounded-full items-center justify-center shadow-lg hover:bg-slate-700 hover:text-white transition-all opacity-0 group-hover:opacity-100 -translate-x-4 group-hover:translate-x-0"
                    >
                      <ChevronLeft className="w-6 h-6" />
                    </button>

                    <button
                      onClick={() => menScrollRef?.scrollBy({ left: 300, behavior: 'smooth' })}
                      className="hidden md:flex absolute right-0 top-1/2 -translate-y-1/2 z-20 w-10 h-10 bg-white rounded-full items-center justify-center shadow-lg hover:bg-slate-700 hover:text-white transition-all opacity-0 group-hover:opacity-100 translate-x-4 group-hover:translate-x-0"
                    >
                      <ChevronRight className="w-6 h-6" />
                    </button>

                    <div ref={setMenScrollRef} className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide snap-x snap-mandatory">
                      {productsLoading ? (
                        <SectionSkeleton count={6} />
                      ) : getModeMenProducts().length > 0 ? (
                        getModeMenProducts().map((product: any, index: number) => (
                          <div key={product.id} className="w-[165px] sm:w-[195px] md:w-[215px] flex-shrink-0 snap-start">
                            <ProductCard product={product} index={index} />
                          </div>
                        ))
                      ) : (
                        <div className="w-full text-center py-8 text-gray-500">
                          <Package className="w-12 h-12 mx-auto mb-2 opacity-50" />
                          <p>Aucun produit disponible pour le moment</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </section>
              </LazySection>
            </div>
          )
        }

        if (sectionKey === 'femmes') {
          return (
            <div key="femmes" data-home-section="femmes">
              {/* Section Femmes - New Creative Design */}
              <LazySection>
              <section className="py-12 bg-gradient-to-br from-pink-50 via-purple-50 to-pink-100 relative overflow-hidden">
                {/* Decorative Elements */}
                <div className="absolute top-0 right-0 w-64 h-64 bg-pink-200 rounded-full blur-3xl opacity-30"></div>
                <div className="absolute bottom-0 left-0 w-96 h-96 bg-purple-200 rounded-full blur-3xl opacity-20"></div>

                <div className="container mx-auto px-4 relative z-10">
                  {/* Banner Image */}
                  <div className="relative h-64 md:h-80 rounded-2xl overflow-hidden mb-8 shadow-2xl">
                    <img
                      src="https://images.unsplash.com/photo-1531123897727-8f129e1688ce?w=1200&h=400&fit=crop"
                      alt="Mode Femme"
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-pink-900/70 to-purple-900/50 flex items-center justify-center">
                      <div className="text-center text-white">
                        <h2 className="text-4xl md:text-5xl font-bold mb-3">Mode Femme</h2>
                        <p className="text-xl md:text-2xl font-light">Élégance & Raffinement</p>
                      </div>
                    </div>
                  </div>

                  <div className="text-center mb-8">
                    <p className="text-gray-700 text-lg">Découvrez notre collection exclusive pour femmes</p>
                  </div>

                  <div className="relative group">
                    {/* Left Arrow */}
                    <button
                      onClick={() => womenScrollRef?.scrollBy({ left: -300, behavior: 'smooth' })}
                      className="hidden md:flex absolute left-0 top-1/2 -translate-y-1/2 z-20 w-12 h-12 bg-white/90 backdrop-blur-sm rounded-full items-center justify-center shadow-lg hover:bg-pink-500 hover:text-white transition-all opacity-0 group-hover:opacity-100 -translate-x-4 group-hover:translate-x-0"
                    >
                      <ChevronLeft className="w-6 h-6" />
                    </button>

                    {/* Right Arrow */}
                    <button
                      onClick={() => womenScrollRef?.scrollBy({ left: 300, behavior: 'smooth' })}
                      className="hidden md:flex absolute right-0 top-1/2 -translate-y-1/2 z-20 w-12 h-12 bg-white/90 backdrop-blur-sm rounded-full items-center justify-center shadow-lg hover:bg-pink-500 hover:text-white transition-all opacity-0 group-hover:opacity-100 translate-x-4 group-hover:translate-x-0"
                    >
                      <ChevronRight className="w-6 h-6" />
                    </button>

                    <div ref={setWomenScrollRef} className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide snap-x snap-mandatory px-2">
                      {productsLoading ? (
                        <SectionSkeleton count={6} />
                      ) : modeWomenProducts.length > 0 ? (
                        modeWomenProducts.map((product: any, index: number) => (
                          <div key={product.id} className="w-[155px] sm:w-[185px] md:w-[205px] flex-shrink-0 snap-start">
                            <ProductCard product={product} index={index} />
                          </div>
                        ))
                      ) : (
                        <div className="w-full text-center py-8 text-gray-500">
                          <Package className="w-12 h-12 mx-auto mb-2 opacity-50" />
                          <p>Aucun produit disponible pour le moment</p>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="text-center mt-8">
                    <Link to="/products?category=mode-femme" className="inline-flex items-center gap-2 px-8 py-3 bg-gradient-to-r from-pink-500 to-purple-500 text-white rounded-full font-semibold hover:shadow-lg hover:scale-105 transition-all">
                      Découvrir la collection <ChevronRight className="w-5 h-5" />
                    </Link>
                  </div>
                </div>
              </section>
              </LazySection>
            </div>
          )
        }

        if (sectionKey === 'electronique') {
          return (
            <div key="electronique" data-home-section="electronique">
              {/* Section Électronique */}
              <LazySection>
              {(() => {
                if (!productsLoading && electronicsProducts.length === 0) return null;

                return (
                  <section className="py-10 bg-gradient-to-br from-blue-50 via-sky-50 to-slate-100 relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-72 h-72 bg-blue-200 rounded-full blur-3xl opacity-30"></div>
                    <div className="absolute bottom-0 left-0 w-80 h-80 bg-cyan-200 rounded-full blur-3xl opacity-25"></div>

                    <div className="container mx-auto px-4 relative z-10">
                      <div className="relative h-56 md:h-72 rounded-2xl overflow-hidden mb-8 shadow-xl">
                        <img
                          src="https://images.unsplash.com/photo-1518770660439-4636190af475?w=1200&h=400&fit=crop"
                          alt="Électronique"
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-r from-blue-900/80 to-slate-900/60 flex items-center justify-center">
                          <div className="text-center text-white">
                            <h2 className="text-4xl md:text-5xl font-bold mb-3">Électronique</h2>
                            <p className="text-xl md:text-2xl font-light">Smartphones, audio, TV et accessoires</p>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between mb-6">
                        <div>
                          <h2 className="text-2xl font-bold text-gray-900">Univers Tech</h2>
                          <p className="text-gray-600 text-sm mt-1">Les essentiels high-tech à découvrir maintenant</p>
                        </div>
                        <Link to="/products?category=electronique" className="text-blue-600 font-medium flex items-center gap-1 hover:gap-2 transition-all">
                          Voir tout <ChevronRight className="w-4 h-4" />
                        </Link>
                      </div>

                      <div className="relative group">
                        <button
                          onClick={() => electronicsScrollRef?.scrollBy({ left: -300, behavior: 'smooth' })}
                          className="hidden md:flex absolute left-0 top-1/2 -translate-y-1/2 z-20 w-10 h-10 bg-white rounded-full items-center justify-center shadow-lg hover:bg-blue-600 hover:text-white transition-all opacity-0 group-hover:opacity-100 -translate-x-4 group-hover:translate-x-0"
                        >
                          <ChevronLeft className="w-6 h-6" />
                        </button>

                        <button
                          onClick={() => electronicsScrollRef?.scrollBy({ left: 300, behavior: 'smooth' })}
                          className="hidden md:flex absolute right-0 top-1/2 -translate-y-1/2 z-20 w-10 h-10 bg-white rounded-full items-center justify-center shadow-lg hover:bg-blue-600 hover:text-white transition-all opacity-0 group-hover:opacity-100 translate-x-4 group-hover:translate-x-0"
                        >
                          <ChevronRight className="w-6 h-6" />
                        </button>

                        <div ref={setElectronicsScrollRef} className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide snap-x snap-mandatory">
                          {productsLoading ? (
                            <SectionSkeleton count={6} />
                          ) : (
                            electronicsProducts.map((product: any, index: number) => (
                              <div key={product.id} className="w-[165px] sm:w-[195px] md:w-[215px] flex-shrink-0 snap-start">
                                <ProductCard product={product} index={index} />
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                  </section>
                );
              })()}
              </LazySection>
            </div>
          )
        }

        if (sectionKey === 'alimentation') {
          return (
            <div key="alimentation" data-home-section="alimentation">
              {/* Section Produits Alimentaires - Affichée seulement si des produits existent */}
              <LazySection>
              {(() => {
                if (!productsLoading && foodProducts.length === 0) return null;

                return (
                  <section className="py-8 bg-gradient-to-br from-green-50 to-emerald-50">
                    <div className="container mx-auto px-4">
                      <div className="flex items-center justify-between mb-6">
                        <div>
                          <h2 className="text-2xl font-bold text-gray-900">
                            Produits Alimentaires
                          </h2>
                          <p className="text-gray-600 text-sm mt-1">Frais, savoureux et de qualité</p>
                        </div>
                        <Link to="/products?category=alimentation" className="text-green-600 font-medium flex items-center gap-1 hover:gap-2 transition-all">
                          Voir tout <ChevronRight className="w-4 h-4" />
                        </Link>
                      </div>
                      <div className="relative group">
                        <button
                          onClick={() => foodScrollRef?.scrollBy({ left: -300, behavior: 'smooth' })}
                          className="hidden md:flex absolute left-0 top-1/2 -translate-y-1/2 z-20 w-10 h-10 bg-white rounded-full items-center justify-center shadow-lg hover:bg-green-600 hover:text-white transition-all opacity-0 group-hover:opacity-100 -translate-x-4 group-hover:translate-x-0"
                        >
                          <ChevronLeft className="w-6 h-6" />
                        </button>

                        <button
                          onClick={() => foodScrollRef?.scrollBy({ left: 300, behavior: 'smooth' })}
                          className="hidden md:flex absolute right-0 top-1/2 -translate-y-1/2 z-20 w-10 h-10 bg-white rounded-full items-center justify-center shadow-lg hover:bg-green-600 hover:text-white transition-all opacity-0 group-hover:opacity-100 translate-x-4 group-hover:translate-x-0"
                        >
                          <ChevronRight className="w-6 h-6" />
                        </button>

                        <div ref={setFoodScrollRef} className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide snap-x snap-mandatory">
                          {productsLoading ? (
                            <SectionSkeleton count={6} />
                          ) : (
                            foodProducts.map((product: any, index: number) => (
                              <div key={product.id} className="w-[165px] sm:w-[195px] md:w-[215px] flex-shrink-0 snap-start">
                                <ProductCard product={product} index={index} />
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                  </section>
                );
              })()}
              </LazySection>
            </div>
          )
        }

        if (sectionKey === 'beaute') {
          return (
            <div key="beaute" data-home-section="beaute">
              {/* Section Beauté - Affichée seulement si des produits existent */}
              <LazySection>
              {(() => {
                if (!productsLoading && beautyProducts.length === 0) return null;

                return (
                  <section className="py-8 bg-gradient-to-br from-purple-50 to-pink-50">
                    <div className="container mx-auto px-4">
                      <div className="flex items-center justify-between mb-6">
                        <div>
                          <h2 className="text-2xl font-bold text-gray-900">
                            Beauté & Parfumerie
                          </h2>
                          <p className="text-gray-600 text-sm mt-1">Sublimez votre beauté naturelle</p>
                        </div>
                        <Link to="/products?category=beaute" className="text-purple-600 font-medium flex items-center gap-1 hover:gap-2 transition-all">
                          Voir tout <ChevronRight className="w-4 h-4" />
                        </Link>
                      </div>
                      <div className="relative group">
                        <button
                          onClick={() => beautyScrollRef?.scrollBy({ left: -300, behavior: 'smooth' })}
                          className="hidden md:flex absolute left-0 top-1/2 -translate-y-1/2 z-20 w-10 h-10 bg-white rounded-full items-center justify-center shadow-lg hover:bg-purple-600 hover:text-white transition-all opacity-0 group-hover:opacity-100 -translate-x-4 group-hover:translate-x-0"
                        >
                          <ChevronLeft className="w-6 h-6" />
                        </button>

                        <button
                          onClick={() => beautyScrollRef?.scrollBy({ left: 300, behavior: 'smooth' })}
                          className="hidden md:flex absolute right-0 top-1/2 -translate-y-1/2 z-20 w-10 h-10 bg-white rounded-full items-center justify-center shadow-lg hover:bg-purple-600 hover:text-white transition-all opacity-0 group-hover:opacity-100 translate-x-4 group-hover:translate-x-0"
                        >
                          <ChevronRight className="w-6 h-6" />
                        </button>

                        <div ref={setBeautyScrollRef} className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide snap-x snap-mandatory">
                          {productsLoading ? (
                            <SectionSkeleton count={6} />
                          ) : (
                            beautyProducts.map((product: any, index: number) => (
                              <div key={product.id} className="w-[165px] sm:w-[195px] md:w-[215px] flex-shrink-0 snap-start">
                                <ProductCard product={product} index={index} />
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                  </section>
                );
              })()}
              </LazySection>
            </div>
          )
        }

        return (
          <div key="cuisine" data-home-section="cuisine">
            {/* Section Cuisine - Affichée seulement si des produits existent */}
            <LazySection>
            {(() => {
              if (!productsLoading && kitchenProducts.length === 0) return null;

              return (
                <section className="py-8 bg-gradient-to-br from-orange-50 to-yellow-50">
                  <div className="container mx-auto px-4">
                    <div className="flex items-center justify-between mb-6">
                      <div>
                        <h2 className="text-2xl font-bold text-gray-900">
                          Art Culinaire
                        </h2>
                        <p className="text-gray-600 text-sm mt-1">Équipez votre cuisine comme un chef</p>
                      </div>
                      <Link to="/products?category=cuisine" className="text-orange-600 font-medium flex items-center gap-1 hover:gap-2 transition-all">
                        Voir tout <ChevronRight className="w-4 h-4" />
                      </Link>
                    </div>
                    <div className="relative group">
                      <button
                        onClick={() => kitchenScrollRef?.scrollBy({ left: -300, behavior: 'smooth' })}
                        className="hidden md:flex absolute left-0 top-1/2 -translate-y-1/2 z-20 w-10 h-10 bg-white rounded-full items-center justify-center shadow-lg hover:bg-orange-500 hover:text-white transition-all opacity-0 group-hover:opacity-100 -translate-x-4 group-hover:translate-x-0"
                      >
                        <ChevronLeft className="w-6 h-6" />
                      </button>

                      <button
                        onClick={() => kitchenScrollRef?.scrollBy({ left: 300, behavior: 'smooth' })}
                        className="hidden md:flex absolute right-0 top-1/2 -translate-y-1/2 z-20 w-10 h-10 bg-white rounded-full items-center justify-center shadow-lg hover:bg-orange-500 hover:text-white transition-all opacity-0 group-hover:opacity-100 translate-x-4 group-hover:translate-x-0"
                      >
                        <ChevronRight className="w-6 h-6" />
                      </button>

                      <div ref={setKitchenScrollRef} className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide snap-x snap-mandatory">
                        {productsLoading ? (
                          <SectionSkeleton count={6} />
                        ) : (
                          kitchenProducts.map((product: any, index: number) => (
                            <div key={product.id} className="w-[165px] sm:w-[195px] md:w-[215px] flex-shrink-0 snap-start">
                              <ProductCard product={product} index={index} />
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </section>
              );
            })()}
            </LazySection>
          </div>
        )
      })}

      {/* Nouveautés */}
      <LazySection>
      <section className="py-8 bg-gray-50">
        <div className="container mx-auto px-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center"><Gift className="w-5 h-5 text-purple-600" /></div>
              <div><h2 className="text-xl font-bold text-gray-900">Nouveautés</h2><p className="text-gray-500 text-sm">Derniers produits ajoutés</p></div>
            </div>
            <Link to="/products?sort=newest" className="text-green-600 text-sm font-medium flex items-center gap-1">Voir tout <ChevronRight className="w-4 h-4" /></Link>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {newArrivals.map((product: any, index: number) => (<ProductCard key={product.id} product={product} index={index} />))}
          </div>
        </div>
      </section>
      </LazySection>

      {/* Meilleures ventes */}
      <LazySection>
      <section className="py-8 bg-white">
        <div className="container mx-auto px-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center"><Tag className="w-5 h-5 text-orange-600" /></div>
              <div><h2 className="text-xl font-bold text-gray-900">Meilleures Ventes</h2><p className="text-gray-500 text-sm">Les plus populaires</p></div>
            </div>
            <Link to="/products?sort=bestsellers" className="text-green-600 text-sm font-medium flex items-center gap-1">Voir tout <ChevronRight className="w-4 h-4" /></Link>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {bestSellers.map((product: any, index: number) => (<ProductCard key={product.id} product={product} index={index} showDiscount />))}
          </div>
        </div>
      </section>
      </LazySection>

      {/* Newsletter */}
      <section
        className={`relative overflow-hidden ${
          IS_CHRISTMAS_THEME
            ? 'bg-gradient-to-r from-[#7f1119] via-[#9e1620] to-[#0f4c2b]'
            : 'bg-gradient-to-r from-green-600 to-emerald-600'
        }`}
      >
        {IS_CHRISTMAS_THEME && <div className="christmas-accent-bar w-full relative z-10" />}
        <ChristmasSnow variant="subtle" />
        <div className="container mx-auto px-4 py-10 relative z-10">
          <div className="max-w-2xl mx-auto text-center">
            {IS_CHRISTMAS_THEME && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 mb-3 rounded-full text-xs font-bold bg-[#f4d35e]/20 text-[#f4d35e] border border-[#f4d35e]/50">
                🎄 Spécial Fêtes
              </span>
            )}
            <h2 className="text-2xl md:text-3xl font-bold text-white mb-3">Inscrivez-vous à notre Newsletter</h2>
            <p className={`${IS_CHRISTMAS_THEME ? 'text-white/90' : 'text-green-100'} mb-6`}>
              Recevez nos offres exclusives et nouveautés en avant-première
            </p>
            <form onSubmit={handleNewsletterSubmit} noValidate className="flex flex-col sm:flex-row gap-3 max-w-lg mx-auto">
              <input
                type="email"
                value={newsletterEmail}
                onChange={(e) => {
                  setNewsletterEmail(e.target.value)
                  if (newsletterFeedback) setNewsletterFeedback(null)
                }}
                disabled={newsletterLoading}
                placeholder="Votre adresse email"
                aria-label="Adresse email pour la newsletter"
                className="flex-1 px-5 py-3 rounded-full bg-white text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-yellow-400 disabled:opacity-70"
              />
              <button
                type="submit"
                disabled={newsletterLoading}
                className="px-8 py-3 bg-yellow-400 text-green-900 rounded-full font-bold hover:bg-yellow-300 transition-colors disabled:opacity-70"
              >
                {newsletterLoading ? 'Inscription...' : "S'inscrire"}
              </button>
            </form>
            {newsletterFeedback && (
              <p
                role="status"
                className={`mt-3 text-sm font-medium ${
                  newsletterFeedback.type === 'error'
                    ? 'text-red-100 bg-red-900/40 inline-block px-4 py-1.5 rounded-full'
                    : newsletterFeedback.type === 'info'
                      ? 'text-yellow-100 bg-black/20 inline-block px-4 py-1.5 rounded-full'
                      : 'text-white bg-black/20 inline-block px-4 py-1.5 rounded-full'
                }`}
              >
                {newsletterFeedback.text}
              </p>
            )}
            <p className="text-green-200 text-sm mt-4">🎁 -10% sur votre première commande</p>
          </div>
        </div>
      </section>
    </div>
  )
}
