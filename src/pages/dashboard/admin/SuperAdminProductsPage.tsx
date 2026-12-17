import React, { useState, useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Search, Package, Edit2, Trash2, X, Eye, EyeOff, Store, Tag, Plus, Save, TrendingUp, AlertTriangle, CheckCircle, PackageCheck, PackageMinus } from 'lucide-react'
import { productsService, Product, ProductMedia, isProductOutOfStock, parseNonNegativeInt } from '../../../lib/api/productsService'
import { categoriesService, Category } from '../../../lib/api/categoriesService'
import { shopsService, Shop } from '../../../lib/api/shopsService'
import { homepageService } from '../../../lib/api/homepageService'
import ProductFormModal, { ProductFormData } from '../../../components/admin/ProductFormModal'
import { useToast } from '../../../components/Toast'
import { usePermissions } from '../../../hooks/usePermissions'
import { useAdminCacheStore } from '../../../stores/adminCacheStore'
import { AdminPageHeader } from '../../../components/admin/AdminPageHeader'
import { AdminKpiCard } from '../../../components/admin/AdminKpiCard'
import { AdminFilterBar, AdminActiveFilterChip } from '../../../components/admin/AdminFilterBar'
import { AdminSkeleton, AdminEmptyState } from '../../../components/admin/AdminSkeleton'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'https://buymore-api-production.up.railway.app'

// Fonction utilitaire pour construire l'URL de l'image
const getProductImageUrl = (media?: ProductMedia[], images?: ProductMedia[]): string | null => {
  // Try media first, then images (backend returns images:product_media)
  const mediaList = media && media.length > 0 ? media : images
  if (!mediaList || mediaList.length === 0) return null
  const primaryImage = mediaList.find(m => m.is_primary) || mediaList[0]
  let url = primaryImage?.image_url || primaryImage?.file
  if (!url) return null
  // Convertir http:// en https:// pour éviter le blocage mixed content
  if (url.startsWith('http://')) {
    url = url.replace('http://', 'https://')
  }
  if (url.startsWith('https://')) return url
  return `${API_BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`
}

const SuperAdminProductsPage: React.FC = () => {
  const { showToast } = useToast()
  const [searchParams] = useSearchParams()
  const urlSearchParam = (searchParams.get('search') || '').trim()
  const {
    canViewProducts,
    canEditProducts,
    canDeleteProducts,
    canCreateProducts,
    canModerateProducts,
    hasPermission,
    isSuperAdmin
  } = usePermissions()
  const canEditHomepage = hasPermission('homepage_edit')
  // Cache store
  const { setCache, getCache, clearCache, isFresh } = useAdminCacheStore()

  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [shops, setShops] = useState<Shop[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false) // silent refresh indicator
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState(() => urlSearchParam)
  const [debouncedSearch, setDebouncedSearch] = useState(() => urlSearchParam)
  const [currentPage, setCurrentPage] = useState(1)

  useEffect(() => {
    if (urlSearchParam) {
      setSearchQuery(urlSearchParam)
      setDebouncedSearch(urlSearchParam)
      setCurrentPage(1)
    }
  }, [urlSearchParam])
  const [totalCount, setTotalCount] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [selectedCategory, setSelectedCategory] = useState<number | null>(null)
  const [selectedShop, setSelectedShop] = useState<number | null>(null)
  const [showPromoOnly, setShowPromoOnly] = useState(false)
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive' | 'low_stock' | 'out_of_stock' | 'noel'>('all')
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
  const [isViewModalOpen, setIsViewModalOpen] = useState(false)
  const [productToDelete, setProductToDelete] = useState<Product | null>(null)
  const [viewingProduct, setViewingProduct] = useState<Product | null>(null)
  const [actionLoading, setActionLoading] = useState(false)
  const [updatingProductId, setUpdatingProductId] = useState<number | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [isStockModalOpen, setIsStockModalOpen] = useState(false)
  const [stockProduct, setStockProduct] = useState<Product | null>(null)
  const [stockValue, setStockValue] = useState<number>(0)
  const [noelFeaturedMap, setNoelFeaturedMap] = useState<Record<number, number>>({})
  const [togglingNoelProductId, setTogglingNoelProductId] = useState<number | null>(null)

  const pageSize = 200  // Charger plus pour éviter le problème count=results.length
  const isDev = import.meta.env.DEV

  const isInitialMount = React.useRef(true)

  useEffect(() => {
    // Essayer d'utiliser le cache d'abord (use empty string for initial mount)
    const filtersKey = JSON.stringify({ search: '', cat: selectedCategory, shop: selectedShop, promo: showPromoOnly })
    const cached = getCache('products', filtersKey)
    if (cached) {
      setProducts(cached.data)
      setTotalCount(cached.totalCount)
      setHasMore(cached.data.length >= pageSize)
      setLoading(false)
      // Refresh silencieux en arrière-plan
      if (!isFresh('products')) {
        setRefreshing(true)
        loadProducts(true)
      }
    } else {
      loadProducts()
    }
    loadInitialData()
  }, [])

  // Debounce search query to avoid too many API calls
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery)
    }, 300)
    return () => clearTimeout(timer)
  }, [searchQuery])

  // Quand les filtres changent → reset page 1 et recharger (skip initial mount)
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false
      return
    }
    setCurrentPage(1)
    setProducts([])
    loadProducts()
  }, [debouncedSearch, selectedCategory, selectedShop, showPromoOnly])

  const loadInitialData = async () => {
    try {
      // Load categories
      const catResponse = await categoriesService.getCategories()
      if (catResponse.data) {
        setCategories(Array.isArray(catResponse.data) ? catResponse.data : [])
      }

      // Load shops
      const shopResponse = await shopsService.getAllShops()
      if (shopResponse.data) {
        if (Array.isArray(shopResponse.data)) {
          setShops(shopResponse.data)
        } else if (shopResponse.data.results) {
          setShops(shopResponse.data.results)
        }
      }

      // Charger la sélection Spécial Noël actuelle
      await loadNoelFeatured()
    } catch (err) {
      console.error('Erreur chargement données initiales:', err)
    }
  }

  const loadNoelFeatured = async () => {
    try {
      const noelResponse = await homepageService.getFeaturedProducts('noel', true)
      if (noelResponse.data && Array.isArray(noelResponse.data)) {
        const nextMap: Record<number, number> = {}
        for (const item of noelResponse.data) {
          if (item.section === 'noel' && item.product_id && item.id) {
            nextMap[item.product_id] = item.id
          }
        }
        setNoelFeaturedMap(nextMap)
      }
    } catch (err) {
      console.error('Erreur chargement sélection Spécial Noël:', err)
    }
  }

  const loadProducts = async (silent = false, append = false, pageOverride?: number) => {
    try {
      if (append) {
        setLoadingMore(true)
      } else if (!silent) {
        setLoading(true)
      }
      setError(null)

      const page = pageOverride || (append ? currentPage : 1)
      const response = await productsService.getAllProductsAdmin({
        page,
        page_size: pageSize,
        search: debouncedSearch || undefined,
        category_id: selectedCategory || undefined,
        store_id: selectedShop || undefined,
        is_on_promo: showPromoOnly || undefined,
        include_inactive: true,
      })

      if ((response as any).error) {
        if (!silent) setError((response as any).error)
        return
      }

      let newProducts: Product[] = []
      let newCount = 0

      if (response.data) {
        if (Array.isArray(response.data)) {
          newProducts = response.data
          newCount = response.data.length
        } else if (response.data.results) {
          newProducts = response.data.results
          newCount = response.data.count || response.data.results.length
        }
      }

      if (append) {
        // Append mode : ajouter les nouveaux produits aux existants
        setProducts(prev => {
          const existingIds = new Set(prev.map(p => p.id))
          const uniqueNew = newProducts.filter(p => !existingIds.has(p.id))
          return [...prev, ...uniqueNew]
        })
      } else {
        setProducts(newProducts)
      }
      setTotalCount(newCount)
      setHasMore(newProducts.length >= pageSize)

      // Mettre en cache (seulement page 1)
      if (!append) {
        const filtersKey = JSON.stringify({ search: debouncedSearch, cat: selectedCategory, shop: selectedShop, promo: showPromoOnly })
        setCache('products', newProducts, newCount, filtersKey)
      }

      if (isDev) console.log(`📦 Products page ${page}: ${newProducts.length} chargés (append=${append}), hasMore=${newProducts.length >= pageSize}`)
    } catch (err: any) {
      console.error('Erreur API:', err)
      if (!silent) setError(err.message || 'Erreur lors du chargement des produits')
    } finally {
      setLoading(false)
      setRefreshing(false)
      setLoadingMore(false)
    }
  }

  const handleLoadMore = () => {
    const nextPage = currentPage + 1
    setCurrentPage(nextPage)
    loadProducts(false, true, nextPage)
  }

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    setCurrentPage(1)
    loadProducts()
  }

  const handleViewProduct = (product: Product) => {
    console.log('📦 Viewing product:', {
      id: product.id,
      name: product.name,
      base_price: product.base_price,
      promo_price: (product as any).promo_price,
      promo_start_date: (product as any).promo_start_date,
      promo_end_date: (product as any).promo_end_date,
      full_product: product
    })
    setViewingProduct(product)
    setIsViewModalOpen(true)
  }

  const handleEditProduct = (product: Product) => {
    if (!canEditProducts()) return
    setEditingProduct(product)
    setIsEditModalOpen(true)
  }

  const handleDeleteClick = (product: Product) => {
    if (!canDeleteProducts()) return
    setProductToDelete(product)
    setIsDeleteModalOpen(true)
  }

  const handleConfirmDelete = async () => {
    if (!canDeleteProducts()) return
    if (!productToDelete) return

    try {
      setActionLoading(true)
      const result = await productsService.deleteProductAdmin(productToDelete.id)
      const wasArchived = Boolean(result.data?.archived)

      if (wasArchived) {
        setProducts(prev => prev.map(p => (p.id === productToDelete.id ? { ...p, is_active: false } : p)))
        showToast(
          result.data?.message || 'Produit archivé (désactivé pour les clients car lié à des commandes existantes).',
          'info'
        )
      } else {
        setProducts(prev => prev.filter(p => p.id !== productToDelete.id))
        setTotalCount(prev => Math.max(0, prev - 1))
        showToast(result.data?.message || 'Produit supprimé avec succès', 'success')
      }

      setIsDeleteModalOpen(false)
      setProductToDelete(null)
      clearCache('products')
      loadProducts(true)
    } catch (err: any) {
      showToast(err.message || 'Erreur lors de la suppression du produit', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  const formatPrice = (price: string | number) => {
    return new Intl.NumberFormat('fr-FR').format(Number(price)) + ' FCFA'
  }

  // Disponibilité client (Disponible / Indisponible)
  const handleToggleActive = async (product: Product) => {
    if (!canEditProducts() && !canModerateProducts()) return
    const nextActive = product.is_active === false
    try {
      setUpdatingProductId(product.id)
      await productsService.updateProductAdmin(product.id, { is_active: nextActive })
      setProducts(prev => prev.map(p => (p.id === product.id ? { ...p, is_active: nextActive } : p)))
      clearCache('products')
      showToast(
        nextActive
          ? `"${product.name}" est maintenant disponible pour les clients`
          : `"${product.name}" est maintenant indisponible pour les clients`,
        'success'
      )
    } catch (err: any) {
      showToast(err.message || 'Erreur lors du changement de disponibilité', 'error')
    } finally {
      setUpdatingProductId(null)
    }
  }

  // Gestion rapide du stock - Toggle "En stock" / "Rupture (0)"
  const handleToggleInStock = async (product: Product) => {
    if (!canEditProducts()) return
    try {
      setUpdatingProductId(product.id)
      const currentlyOut = isProductOutOfStock(product)
      const newStock = currentlyOut ? 100 : 0
      await productsService.updateProductAdmin(product.id, {
        stock: newStock,
        track_inventory: true,
      })
      setProducts(prev =>
        prev.map(p =>
          p.id === product.id
            ? { ...p, stock: newStock, track_inventory: true, is_in_stock: newStock > 0 }
            : p
        )
      )
      clearCache('products')
      showToast(
        newStock > 0 ? 'Produit remis en stock (100)' : 'Produit mis en rupture de stock (0)',
        'success'
      )
    } catch (err: any) {
      showToast(err.message || 'Erreur lors de la mise à jour du stock', 'error')
    } finally {
      setUpdatingProductId(null)
    }
  }

  // Ajouter ou retirer un produit de la sélection Spécial Noël en 1 clic
  const handleToggleNoel = async (product: Product) => {
    if (!canEditHomepage) return
    const existingFeaturedId = noelFeaturedMap[product.id]
    try {
      setTogglingNoelProductId(product.id)
      if (existingFeaturedId) {
        const res = await homepageService.removeFeaturedProduct(existingFeaturedId)
        if (res.error) {
          showToast(res.error, 'error')
          return
        }
        setNoelFeaturedMap(prev => {
          const next = { ...prev }
          delete next[product.id]
          return next
        })
        showToast(`« ${product.name} » retiré de Spécial Noël`, 'success')
      } else {
        const res = await homepageService.addFeaturedProduct(product.id, 'noel')
        if (res.error) {
          showToast(res.error, 'error')
          return
        }
        if (res.data?.id) {
          setNoelFeaturedMap(prev => ({ ...prev, [product.id]: res.data!.id! }))
        } else {
          await loadNoelFeatured()
        }
        showToast(`🎄 « ${product.name} » ajouté à Spécial Noël`, 'success')
      }
    } catch (err: any) {
      showToast(err?.message || 'Erreur lors de la mise à jour Spécial Noël', 'error')
    } finally {
      setTogglingNoelProductId(null)
    }
  }

  // Ouvrir le modal de gestion de stock
  const handleOpenStockModal = (product: Product) => {
    if (!canEditProducts()) return
    setStockProduct(product)
    setStockValue(parseNonNegativeInt(product.stock, 0))
    setIsStockModalOpen(true)
  }

  // Sauvegarder le stock
  const handleSaveStock = async () => {
    if (!canEditProducts()) return
    if (!stockProduct) return
    try {
      setActionLoading(true)
      const safeStock = parseNonNegativeInt(stockValue, 0)
      await productsService.updateProductAdmin(stockProduct.id, {
        stock: safeStock,
        track_inventory: true,
      })
      setProducts(prev =>
        prev.map(p =>
          p.id === stockProduct.id
            ? { ...p, stock: safeStock, track_inventory: true, is_in_stock: safeStock > 0 }
            : p
        )
      )
      setIsStockModalOpen(false)
      setStockProduct(null)
      clearCache('products')
      showToast(
        safeStock === 0 ? 'Produit mis en rupture de stock (0)' : `Stock mis à jour (${safeStock})`,
        'success'
      )
    } catch (err: any) {
      showToast(err.message || 'Erreur lors de la mise à jour du stock', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))

  // Flatten categories for select
  const flattenCategoriesForSelect = (cats: Category[], prefix: string = ''): Array<{ id: number; name: string }> => {
    let result: Array<{ id: number; name: string }> = []
    for (const cat of cats) {
      result.push({ id: cat.id, name: prefix + cat.name })
      if (cat.children && cat.children.length > 0) {
        result = result.concat(flattenCategoriesForSelect(cat.children, prefix + '— '))
      }
    }
    return result
  }

  const flatCategories = flattenCategoriesForSelect(categories || [])

  const handleCreateProduct = () => {
    setIsCreateModalOpen(true)
  }

  const handleSaveNewProduct = async (data: ProductFormData) => {
    if (!canCreateProducts()) return
    try {
      setActionLoading(true)

      console.log('Creating product with data:', {
        name: data.name,
        slug: data.slug,
        category_ids: data.category_ids,
        store_id: data.store_id,
        stock: data.stock_quantity
      })

      const safeStock = parseNonNegativeInt(data.stock_quantity, 0)
      // 1. Créer le produit
      const result = await productsService.createProductAdmin({
        name: data.name,
        slug: data.slug,
        sku: data.sku || null,
        description: data.description,
        base_price: data.base_price,
        promo_price: data.promo_price || null,
        promo_start_date: data.promo_start_date || null,
        promo_end_date: data.promo_end_date || null,
        category_id: data.category_ids && data.category_ids.length > 0 ? data.category_ids[0] : undefined,
        category_ids: data.category_ids || [],
        store_id: data.store_id || undefined,
        stock: safeStock,
        track_inventory: data.track_inventory || safeStock === 0,
        is_active: data.is_active,
        delivery_time: (data as any).delivery_time,
        warranty_duration: (data as any).warranty_duration,
        return_policy: (data as any).return_policy,
        is_authentic: (data as any).is_authentic,
        meta_title: data.meta_title,
        meta_description: data.meta_description,
        tags: data.tags
      })

      // 2. Uploader les images si présentes
      let imageUploadError: string | null = null
      if (result.data?.id && data.images && data.images.length > 0) {
        try {
          await productsService.uploadProductImagesAdmin(result.data.id, data.images)
        } catch (imgErr: any) {
          console.error('Erreur upload images:', imgErr)
          imageUploadError = imgErr?.message || "Échec de l'upload des images"
        }
      }

      setIsCreateModalOpen(false)
      clearCache('products')
      loadProducts()
      if (imageUploadError) {
        showToast(`Produit créé, mais ${imageUploadError}`, 'error')
      } else {
        showToast('Produit créé avec succès', 'success')
      }
    } catch (err: any) {
      showToast(err.message || 'Erreur lors de la création du produit', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  const handleSaveEditProduct = async (data: ProductFormData) => {
    if (!canEditProducts()) return
    if (!editingProduct) return

    try {
      setActionLoading(true)
      const safeStock = parseNonNegativeInt(data.stock_quantity, 0)

      // 1. Update product data
      await productsService.updateProductAdmin(editingProduct.id, {
        name: data.name,
        slug: data.slug,
        sku: data.sku || null,
        description: data.description,
        base_price: data.base_price,
        promo_price: data.promo_price || null,
        promo_start_date: data.promo_start_date || null,
        promo_end_date: data.promo_end_date || null,
        category_id: data.category_ids && data.category_ids.length > 0 ? data.category_ids[0] : undefined,
        category_ids: data.category_ids || [],
        store_id: data.store_id || undefined,
        stock: safeStock,
        track_inventory: data.track_inventory || safeStock === 0,
        is_active: data.is_active,
        delivery_time: (data as any).delivery_time,
        warranty_duration: (data as any).warranty_duration,
        return_policy: (data as any).return_policy,
        is_authentic: (data as any).is_authentic,
        meta_title: data.meta_title,
        meta_description: data.meta_description,
        tags: data.tags,
        images_to_delete: (data as any).images_to_delete || []
      })

      // 2. Upload new images if any
      let imageUploadError: string | null = null
      if (data.images && data.images.length > 0) {
        try {
          await productsService.uploadProductImagesAdmin(editingProduct.id, data.images)
        } catch (imgErr: any) {
          console.error('Erreur upload images:', imgErr)
          imageUploadError = imgErr?.message || "Échec de l'upload des images"
        }
      }

      setIsEditModalOpen(false)
      setEditingProduct(null)
      clearCache('products')
      loadProducts()
      if (imageUploadError) {
        showToast(`Produit mis à jour, mais ${imageUploadError}`, 'error')
      } else {
        showToast('Produit mis à jour avec succès', 'success')
      }
    } catch (err: any) {
      showToast(err.message || 'Erreur lors de la mise à jour du produit', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  // Filtered products by availability / stock status / Noël
  const displayedProducts = useMemo(() => {
    return (products || []).filter((p) => {
      if (statusFilter === 'active') return p.is_active !== false
      if (statusFilter === 'inactive') return p.is_active === false
      if (statusFilter === 'low_stock') return (p.stock ?? 0) > 0 && (p.stock ?? 0) <= 5
      if (statusFilter === 'out_of_stock') return isProductOutOfStock(p)
      if (statusFilter === 'noel') return Boolean(noelFeaturedMap[p.id])
      return true
    })
  }, [products, statusFilter, noelFeaturedMap])

  // Stats calculations
  const activeProducts = useMemo(() => products.filter(p => p.is_active !== false).length, [products])
  const inactiveProducts = useMemo(() => products.filter(p => p.is_active === false).length, [products])
  const lowStockProducts = useMemo(() => products.filter(p => (p.stock ?? 0) > 0 && (p.stock ?? 0) <= 5).length, [products])
  const outOfStockProducts = useMemo(() => products.filter(p => isProductOutOfStock(p)).length, [products])
  const noelProductsCount = useMemo(() => products.filter(p => Boolean(noelFeaturedMap[p.id])).length, [products, noelFeaturedMap])
  const pct = (part: number) => (products.length > 0 ? Math.round((part / products.length) * 100) : 0)

  const activePillId = showPromoOnly ? 'promo' : statusFilter

  const handleProductPillChange = (id: string) => {
    if (id === 'promo') {
      setShowPromoOnly(true)
      setStatusFilter('all')
      setCurrentPage(1)
      return
    }
    if (showPromoOnly) {
      setShowPromoOnly(false)
      setCurrentPage(1)
    }
    setStatusFilter(id as typeof statusFilter)
  }

  const productActiveChips: AdminActiveFilterChip[] = []
  if (showPromoOnly) {
    productActiveChips.push({
      id: 'promo',
      label: 'En promo',
      onRemove: () => {
        setShowPromoOnly(false)
        setCurrentPage(1)
      },
    })
  }
  if (statusFilter !== 'all') {
    const statusLabels: Record<string, string> = {
      active: 'Disponibles',
      inactive: 'Indisponibles',
      low_stock: 'Stock faible',
      out_of_stock: 'Rupture',
      noel: 'Spécial Noël',
    }
    productActiveChips.push({
      id: 'status',
      label: `Statut : ${statusLabels[statusFilter] || statusFilter}`,
      onRemove: () => setStatusFilter('all'),
    })
  }
  if (selectedCategory) {
    const catName = flatCategories.find((c) => c.id === selectedCategory)?.name || `#${selectedCategory}`
    productActiveChips.push({
      id: 'category',
      label: `Catégorie : ${catName}`,
      onRemove: () => {
        setSelectedCategory(null)
        setCurrentPage(1)
      },
    })
  }
  if (selectedShop) {
    const shopName = shops.find((s) => s.id === selectedShop)?.name || `#${selectedShop}`
    productActiveChips.push({
      id: 'shop',
      label: `Boutique : ${shopName}`,
      onRemove: () => {
        setSelectedShop(null)
        setCurrentPage(1)
      },
    })
  }
  if (searchQuery.trim()) {
    productActiveChips.push({
      id: 'search',
      label: `Recherche : "${searchQuery.trim()}"`,
      onRemove: () => {
        setSearchQuery('')
        setCurrentPage(1)
      },
    })
  }

  const handleResetProductFilters = () => {
    setSearchQuery('')
    setSelectedCategory(null)
    setSelectedShop(null)
    setShowPromoOnly(false)
    setStatusFilter('all')
    setCurrentPage(1)
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        icon={<Package className="w-5 h-5" />}
        title="Gestion des Produits"
        subtitle="Gérez votre catalogue, les stocks rapides et le rayon Spécial Noël."
        count={totalCount}
        countLabel="produits"
        onRefresh={() => {
          setRefreshing(true)
          loadProducts(true)
        }}
        refreshing={refreshing}
        actions={
          canCreateProducts() && (
            <button
              type="button"
              onClick={handleCreateProduct}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-gradient-to-r from-indigo-600 to-violet-600 text-white rounded-xl hover:from-indigo-700 hover:to-violet-700 shadow-sm transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>Nouveau Produit</span>
            </button>
          )
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <AdminKpiCard
          label="Total"
          value={totalCount}
          icon={<Package className="w-5 h-5" />}
          tone="indigo"
          active={statusFilter === 'all' && !showPromoOnly}
          proportion={100}
          onClick={() => {
            setShowPromoOnly(false)
            setStatusFilter('all')
          }}
        />
        <AdminKpiCard
          label="Disponibles"
          value={activeProducts}
          icon={<CheckCircle className="w-5 h-5" />}
          tone="emerald"
          active={statusFilter === 'active' && !showPromoOnly}
          proportion={pct(activeProducts)}
          onClick={() => {
            setShowPromoOnly(false)
            setStatusFilter((prev) => (prev === 'active' ? 'all' : 'active'))
          }}
        />
        <AdminKpiCard
          label="Stock faible"
          value={lowStockProducts}
          icon={<AlertTriangle className="w-5 h-5" />}
          tone="amber"
          pulse
          active={statusFilter === 'low_stock' && !showPromoOnly}
          proportion={pct(lowStockProducts)}
          onClick={() => {
            setShowPromoOnly(false)
            setStatusFilter((prev) => (prev === 'low_stock' ? 'all' : 'low_stock'))
          }}
        />
        <AdminKpiCard
          label="Rupture"
          value={outOfStockProducts}
          icon={<PackageMinus className="w-5 h-5" />}
          tone="red"
          pulse
          active={statusFilter === 'out_of_stock' && !showPromoOnly}
          proportion={pct(outOfStockProducts)}
          onClick={() => {
            setShowPromoOnly(false)
            setStatusFilter((prev) => (prev === 'out_of_stock' ? 'all' : 'out_of_stock'))
          }}
        />
      </div>

      {/* Filter Bar */}
      <AdminFilterBar
        searchValue={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val)
          setCurrentPage(1)
        }}
        searchPlaceholder="Rechercher un produit par nom, SKU..."
        pills={[
          { id: 'all', label: 'Tous', count: products.length },
          { id: 'active', label: 'Disponibles', count: activeProducts },
          { id: 'inactive', label: 'Indisponibles', count: inactiveProducts },
          { id: 'out_of_stock', label: 'Rupture', count: outOfStockProducts },
          { id: 'promo', label: 'Promo', icon: <TrendingUp className="w-3.5 h-3.5" /> },
          { id: 'noel', label: 'Noël', count: noelProductsCount },
        ]}
        activePillId={activePillId}
        onPillChange={handleProductPillChange}
        chips={productActiveChips}
        onResetAll={handleResetProductFilters}
        rightSlot={
          <>
            <select
              value={selectedCategory || ''}
              onChange={(e) => {
                setSelectedCategory(e.target.value ? Number(e.target.value) : null)
                setCurrentPage(1)
              }}
              className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 text-xs sm:text-sm text-gray-700"
            >
              <option value="">Toutes catégories</option>
              {flatCategories.map(cat => (
                <option key={cat.id} value={cat.id}>{cat.name}</option>
              ))}
            </select>

            <select
              value={selectedShop || ''}
              onChange={(e) => {
                setSelectedShop(e.target.value ? Number(e.target.value) : null)
                setCurrentPage(1)
              }}
              className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 text-xs sm:text-sm text-gray-700"
            >
              <option value="">Toutes boutiques</option>
              {(shops || []).map(shop => (
                <option key={shop.id} value={shop.id}>{shop.name}</option>
              ))}
            </select>
          </>
        }
      />

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {loading && products.length === 0 ? (
          <div className="p-4">
            <AdminSkeleton variant="cards" count={8} />
          </div>
        ) : error ? (
          <div className="p-8 text-center">
            <p className="text-red-600 text-sm">{error}</p>
            <button
              type="button"
              onClick={() => loadProducts()}
              className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 text-sm font-medium"
            >
              Réessayer
            </button>
          </div>
        ) : displayedProducts.length === 0 ? (
          <AdminEmptyState
            icon={<Package className="w-6 h-6" />}
            title="Aucun produit trouvé"
            description={
              productActiveChips.length > 0
                ? 'Aucun produit ne correspond aux filtres sélectionnés.'
                : 'Commencez par ajouter votre premier produit.'
            }
            action={
              productActiveChips.length > 0 ? (
                <button
                  type="button"
                  onClick={handleResetProductFilters}
                  className="px-4 py-2 text-sm font-medium bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors"
                >
                  Réinitialiser les filtres
                </button>
              ) : canCreateProducts() ? (
                <button
                  type="button"
                  onClick={handleCreateProduct}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors text-sm font-medium"
                >
                  <Plus className="w-4 h-4" />
                  Ajouter un produit
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="p-4">
            {/* Products Grid - Modern Card Layout */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {displayedProducts.map((product) => {
                const imageUrl = getProductImageUrl(product.media, product.images)
                const isActive = product.is_active !== false
                const isOut = isProductOutOfStock(product)
                const stockLevel = Number(product.stock ?? 0)
                const stockStatus = isOut ? 'out' : stockLevel <= 5 ? 'low' : 'ok'
                const isBusy = updatingProductId === product.id
                const isNoelFeatured = Boolean(noelFeaturedMap[product.id])
                const isNoelBusy = togglingNoelProductId === product.id

                return (
                  <div
                    key={product.id}
                    className="group bg-white rounded-xl border border-gray-100 overflow-hidden hover:shadow-lg hover:border-green-200 transition-all duration-300"
                  >
                    {/* Image */}
                    <div className="relative aspect-[4/3] bg-gradient-to-br from-gray-50 to-gray-100 overflow-hidden">
                      {imageUrl ? (
                        <img
                          src={imageUrl}
                          alt={product.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Package size={40} className="text-gray-300" />
                        </div>
                      )}

                      {/* Status badges */}
                      <div className="absolute top-2 left-2 flex flex-col gap-1">
                        {isNoelFeatured && (
                          <span className="px-2 py-0.5 bg-gradient-to-r from-[#7f1119] to-[#b91c28] text-[#f4d35e] border border-[#f4d35e]/60 text-[10px] font-bold rounded-full shadow-sm">
                            🎄 Noël
                          </span>
                        )}
                        {!isActive && (
                          <span className="px-2 py-0.5 bg-gray-800/80 text-white text-[10px] font-medium rounded-full">
                            Inactif
                          </span>
                        )}
                        {stockStatus === 'out' && (
                          <span className="px-2 py-0.5 bg-red-500 text-white text-[10px] font-medium rounded-full">
                            Rupture
                          </span>
                        )}
                        {stockStatus === 'low' && (
                          <span className="px-2 py-0.5 bg-yellow-500 text-white text-[10px] font-medium rounded-full">
                            Stock faible
                          </span>
                        )}
                      </div>

                      {/* Quick actions overlay */}
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                        <button
                          onClick={() => handleViewProduct(product)}
                          className="p-2 bg-white rounded-full hover:bg-gray-100 transition-colors"
                          title="Voir"
                        >
                          <Eye size={18} className="text-gray-700" />
                        </button>
                        {canEditProducts() && (
                          <button
                            onClick={() => handleEditProduct(product)}
                            className="p-2 bg-white rounded-full hover:bg-green-50 transition-colors"
                            title="Modifier"
                          >
                            <Edit2 size={18} className="text-green-600" />
                          </button>
                        )}
                        {canDeleteProducts() && (
                          <button
                            onClick={() => handleDeleteClick(product)}
                            className="p-2 bg-white rounded-full hover:bg-red-50 transition-colors"
                            title="Supprimer"
                          >
                            <Trash2 size={18} className="text-red-600" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Content */}
                    <div className="p-3">
                      {/* Shop & Category */}
                      <div className="flex items-center gap-2 mb-1">
                        {product.store && (
                          <span className="inline-flex items-center gap-1 text-[10px] text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded">
                            <Store size={10} />
                            {product.store.name}
                          </span>
                        )}
                        {product.category && (
                          <span className="inline-flex items-center gap-1 text-[10px] text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">
                            <Tag size={10} />
                            {product.category.name}
                          </span>
                        )}
                      </div>

                      {/* Name */}
                      <h3 className="font-semibold text-gray-900 text-sm line-clamp-2 mb-2 group-hover:text-green-600 transition-colors">
                        {product.name}
                      </h3>

                      {/* Price & Stock */}
                      {(() => {
                        const bp = Number(product.base_price) || 0
                        const pp = Number((product as any).promo_price) || 0
                        const pStart = (product as any).promo_start_date
                        const pEnd = (product as any).promo_end_date
                        const now = new Date()
                        const sOk = !pStart || now >= new Date(pStart)
                        const eOk = !pEnd || now <= new Date(pEnd)
                        const promo = pp > 0 && pp < bp && sOk && eOk
                        return (
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {promo ? (
                                <>
                                  <span className="font-bold text-red-600 text-sm">{formatPrice(pp)}</span>
                                  <span className="text-xs text-gray-400 line-through">{formatPrice(bp)}</span>
                                  <span className="text-[10px] bg-red-500 text-white px-1.5 py-0.5 rounded-full font-bold">PROMO</span>
                                </>
                              ) : (
                                <span className="font-bold text-green-600">{formatPrice(bp)}</span>
                              )}
                            </div>
                            <span className={`text-xs ${stockStatus === 'out' ? 'text-red-500' : stockStatus === 'low' ? 'text-yellow-600' : 'text-gray-500'}`}>
                              {stockLevel} en stock
                            </span>
                          </div>
                        )
                      })()}

                      {/* Availability & Stock Management Buttons */}
                      {(canEditProducts() || canModerateProducts() || canEditHomepage) && (
                      <div className="space-y-1.5 pt-2 border-t border-gray-100">
                        <div className="flex gap-1.5">
                          {(canEditProducts() || canModerateProducts()) && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleToggleActive(product)}
                              className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium transition-colors disabled:opacity-50 ${isActive
                                ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                                }`}
                              title={isActive ? 'Rendre indisponible pour les clients' : 'Rendre disponible pour les clients'}
                            >
                              {isActive ? <Eye size={14} /> : <EyeOff size={14} />}
                              {isActive ? 'Disponible client' : 'Indisponible client'}
                            </button>
                          )}
                          {canEditHomepage && (
                            <button
                              type="button"
                              disabled={isNoelBusy}
                              onClick={() => handleToggleNoel(product)}
                              className={`flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all disabled:opacity-50 ${
                                isNoelFeatured
                                  ? 'bg-gradient-to-r from-[#7f1119] to-[#b91c28] text-[#f4d35e] border border-[#f4d35e]/70 shadow-sm hover:opacity-95'
                                  : 'bg-red-50 text-[#7f1119] border border-red-200 hover:bg-red-100'
                              }`}
                              title={isNoelFeatured ? 'Retirer du rayon Spécial Noël' : 'Ajouter au rayon Spécial Noël'}
                            >
                              <span>🎄</span>
                              <span>{isNoelBusy ? '...' : 'Noël'}</span>
                            </button>
                          )}
                        </div>
                        {canEditProducts() && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleInStock(product)}
                            className={`flex-1 flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium transition-colors disabled:opacity-50 ${!isOut
                              ? 'bg-green-100 text-green-700 hover:bg-green-200'
                              : 'bg-red-100 text-red-700 hover:bg-red-200'
                              }`}
                            title={!isOut ? 'Mettre en rupture de stock (0)' : 'Remettre en stock (100)'}
                          >
                            {!isOut ? (
                              <>
                                <PackageMinus size={14} />
                                Rupture (0)
                              </>
                            ) : (
                              <>
                                <PackageCheck size={14} />
                                Remettre stock
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleOpenStockModal(product)}
                            className="flex-1 flex items-center justify-center gap-1 px-2 py-1.5 bg-blue-100 text-blue-700 rounded-lg text-xs font-medium hover:bg-blue-200 transition-colors disabled:opacity-50"
                            title="Définir une quantité précise"
                          >
                            <Package size={14} />
                            Stock ({stockLevel})
                          </button>
                        </div>
                        )}
                      </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Pagination + Load More */}
            <div className="px-4 py-4 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="text-sm text-gray-500">
                {products.length} produit{products.length > 1 ? 's' : ''} affiché{products.length > 1 ? 's' : ''}
                {totalCount > products.length && ` sur ${totalCount}`}
              </div>
              <div className="flex gap-2">
                {totalPages > 1 && (
                  <>
                    <button
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      className="px-4 py-2 bg-gray-100 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      Précédent
                    </button>
                    <button
                      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages}
                      className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      Suivant
                    </button>
                  </>
                )}
                {hasMore && (
                  <button
                    onClick={handleLoadMore}
                    disabled={loadingMore}
                    className="px-6 py-2 bg-gradient-to-r from-green-600 to-emerald-600 text-white rounded-lg text-sm font-medium hover:from-green-700 hover:to-emerald-700 transition-all shadow-sm flex items-center gap-2 disabled:opacity-60"
                  >
                    {loadingMore ? (
                      <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <Package size={16} />
                    )}
                    {loadingMore ? 'Chargement...' : 'Charger plus de produits'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* View Product Modal - Enhanced */}
      {isViewModalOpen && viewingProduct && (() => {
        const getFullImageUrl = (url: string | undefined): string | null => {
          if (!url) return null
          if (url.startsWith('http://')) url = url.replace('http://', 'https://')
          if (url.startsWith('https://')) return url
          return `${API_BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`
        }
        const allImages = (viewingProduct.media || viewingProduct.images || [])
          .map(img => getFullImageUrl(img.image_url || img.file)).filter(Boolean) as string[]
        const mainImage = getProductImageUrl(viewingProduct.media, viewingProduct.images)
        const isInStock = !isProductOutOfStock(viewingProduct)
        const stockStatus = isInStock
          ? ((viewingProduct as any).track_inventory === false && (viewingProduct.stock ?? 0) >= 999999 ? 'illimité' : `${viewingProduct.stock ?? 0} unités`)
          : '0 unité (Rupture)'

        return (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
              <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between bg-gradient-to-r from-indigo-600 to-purple-600">
                <div className="flex items-center gap-3">
                  <Eye className="text-white" size={24} />
                  <h2 className="text-xl font-bold text-white">Détails du produit</h2>
                </div>
                <button onClick={() => setIsViewModalOpen(false)} className="text-white/80 hover:text-white">
                  <X size={24} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Image Section */}
                  <div>
                    <div className="aspect-square bg-gray-100 rounded-xl overflow-hidden">
                      {mainImage ? (
                        <img src={mainImage} alt={viewingProduct.name} className="w-full h-full object-cover" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }} />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center"><Package className="text-gray-300" size={64} /></div>
                      )}
                    </div>
                    {allImages.length > 1 && (
                      <div className="grid grid-cols-4 gap-2 mt-3">
                        {allImages.slice(0, 4).map((imgUrl, idx) => (
                          <div key={idx} className="aspect-square bg-gray-100 rounded-lg overflow-hidden">
                            <img src={imgUrl} alt={`Image ${idx + 1}`} className="w-full h-full object-cover" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }} />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  {/* Info Section */}
                  <div className="space-y-4">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-xl font-bold text-gray-900">{viewingProduct.name}</h3>
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${viewingProduct.is_active !== false ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                          {viewingProduct.is_active !== false ? 'Actif' : 'Inactif'}
                        </span>
                      </div>
                      <p className="text-gray-500 text-sm font-mono">{viewingProduct.slug}</p>
                      <p className="text-gray-400 text-xs">ID: {viewingProduct.id}</p>
                    </div>
                    {(() => {
                      const bp = Number(viewingProduct.base_price) || 0
                      const pp = Number((viewingProduct as any).promo_price) || 0
                      const promoStart = (viewingProduct as any).promo_start_date
                      const promoEnd = (viewingProduct as any).promo_end_date
                      const now = new Date()
                      const startOk = !promoStart || now >= new Date(promoStart)
                      const endOk = !promoEnd || now <= new Date(promoEnd)
                      const hasPromo = pp > 0 && pp < bp && startOk && endOk
                      const disc = hasPromo ? Math.round(((bp - pp) / bp) * 100) : 0
                      return (
                        <div className={`rounded-xl p-4 ${hasPromo ? 'bg-red-50 border border-red-200' : 'bg-indigo-50'}`}>
                          <p className="text-xs text-gray-500 mb-1">{hasPromo ? 'Prix promo' : 'Prix'}</p>
                          <div className="flex items-center gap-3 flex-wrap">
                            <span className={`text-2xl font-bold ${hasPromo ? 'text-red-600' : 'text-indigo-600'}`}>
                              {formatPrice(hasPromo ? pp : bp)}
                            </span>
                            {hasPromo && (
                              <>
                                <span className="text-lg text-gray-400 line-through">{formatPrice(bp)}</span>
                                <span className="px-2 py-0.5 bg-red-500 text-white text-xs font-bold rounded-full">-{disc}%</span>
                              </>
                            )}
                          </div>
                          {hasPromo && promoEnd && (
                            <div className="mt-2 flex items-center gap-2 text-xs text-orange-600">
                              <span>⏰ Fin: {new Date(promoEnd).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                            </div>
                          )}
                          {hasPromo && promoStart && (
                            <p className="text-xs text-gray-500 mt-1">Début: {new Date(promoStart).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
                          )}
                        </div>
                      )
                    })()}
                    <div className={`rounded-xl p-4 ${isInStock ? 'bg-green-50' : 'bg-red-50'}`}>
                      <div className="flex items-center gap-2">
                        {isInStock ? <CheckCircle className="text-green-600" size={20} /> : <AlertTriangle className="text-red-600" size={20} />}
                        <div>
                          <p className={`font-medium ${isInStock ? 'text-green-700' : 'text-red-700'}`}>{isInStock ? 'En stock' : 'Rupture'}</p>
                          <p className="text-xs text-gray-600">Stock: {stockStatus}</p>
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="bg-gray-50 rounded-lg p-3">
                        <div className="flex items-center gap-1 mb-1"><Store size={14} className="text-gray-400" /><span className="text-xs text-gray-500">Boutique</span></div>
                        <p className="font-medium text-gray-900 text-sm truncate">{viewingProduct.shop?.name || viewingProduct.store?.name || '-'}</p>
                      </div>
                      <div className="bg-gray-50 rounded-lg p-3">
                        <div className="flex items-center gap-1 mb-1"><Tag size={14} className="text-gray-400" /><span className="text-xs text-gray-500">Catégorie</span></div>
                        <p className="font-medium text-gray-900 text-sm truncate">{viewingProduct.category?.name || '-'}</p>
                      </div>
                    </div>
                    {(viewingProduct as any).tags && (viewingProduct as any).tags.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {(viewingProduct as any).tags.map((tag: string, idx: number) => (
                          <span key={idx} className="px-2 py-0.5 bg-gray-100 text-gray-600 rounded text-xs">#{tag}</span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                {viewingProduct.description && (
                  <div className="mt-6 bg-gray-50 rounded-xl p-4">
                    <h4 className="font-medium text-gray-900 mb-2">Description</h4>
                    <p className="text-gray-600 text-sm whitespace-pre-wrap">{viewingProduct.description}</p>
                  </div>
                )}
                {((viewingProduct as any).meta_title || (viewingProduct as any).meta_description) && (
                  <div className="mt-4 bg-purple-50 rounded-xl p-4">
                    <p className="text-xs font-medium text-purple-600 mb-2">SEO</p>
                    {(viewingProduct as any).meta_title && <p className="text-sm text-gray-700"><strong>Titre:</strong> {(viewingProduct as any).meta_title}</p>}
                    {(viewingProduct as any).meta_description && <p className="text-sm text-gray-600 mt-1"><strong>Description:</strong> {(viewingProduct as any).meta_description}</p>}
                  </div>
                )}
              </div>
              <div className="px-6 py-4 border-t border-gray-200 bg-gray-50 flex items-center justify-between">
                {canEditProducts() ? (
                  <button onClick={() => { setIsViewModalOpen(false); handleEditProduct(viewingProduct) }} className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 flex items-center gap-2">
                    <Edit2 size={16} /> Modifier
                  </button>
                ) : <span />}
                <button onClick={() => setIsViewModalOpen(false)} className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300">
                  Fermer
                </button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* Delete Confirmation Modal */}
      {isDeleteModalOpen && productToDelete && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md">
            <div className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center">
                  <Trash2 size={24} className="text-red-600" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-gray-900">Supprimer le produit</h2>
                  <p className="text-sm text-gray-600">Cette action est irréversible</p>
                </div>
              </div>

              <p className="text-gray-700 mb-6">
                Êtes-vous sûr de vouloir supprimer le produit <strong>{productToDelete.name}</strong> ?
              </p>

              <div className="flex items-center justify-end gap-3">
                <button
                  onClick={() => setIsDeleteModalOpen(false)}
                  className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                  disabled={actionLoading}
                >
                  Annuler
                </button>
                <button
                  onClick={handleConfirmDelete}
                  disabled={actionLoading}
                  className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
                >
                  {actionLoading ? (
                    <div className="flex items-center gap-2">
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                      Suppression...
                    </div>
                  ) : (
                    'Supprimer'
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Product Modal */}
      <ProductFormModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSave={handleSaveNewProduct}
        categories={categories}
        shops={shops}
        isLoading={actionLoading}
        title="Nouveau Produit"
      />

      {/* Edit Product Modal */}
      {editingProduct && (
        <ProductFormModal
          isOpen={isEditModalOpen}
          onClose={() => {
            setIsEditModalOpen(false)
            setEditingProduct(null)
          }}
          onSave={handleSaveEditProduct}
          initialData={{
            name: editingProduct.name,
            slug: editingProduct.slug,
            sku: (editingProduct as any).sku || '',
            description: editingProduct.description || '',
            base_price: editingProduct.base_price,
            promo_price: (editingProduct as any).promo_price || '',
            promo_start_date: (editingProduct as any).promo_start_date || '',
            promo_end_date: (editingProduct as any).promo_end_date || '',
            category_id: editingProduct.category?.id || (editingProduct as any).category_id || null,
            category_ids: (() => {
              let ids: number[] = []

              // Strategy 0: extra_categories from product_categories junction table
              const extras = (editingProduct as any).extra_categories
              if (extras && Array.isArray(extras) && extras.length > 0) {
                ids = extras
                  .map((ec: any) => ec.category?.id || ec.category_id)
                  .filter((id: any) => id != null && !isNaN(id))
              }

              // Add primary category if not already in the list
              const primaryId = editingProduct.category?.id || (editingProduct as any).category_id
              if (primaryId && !ids.includes(primaryId)) {
                ids = [primaryId, ...ids]
              }

              // Fallback: legacy 'categories' array
              if (ids.length === 0 && (editingProduct as any).categories?.length > 0) {
                ids = (editingProduct as any).categories
                  .map((c: any) => c.category?.id || c.category_id || c.id)
                  .filter((id: any) => id != null)
              }

              return ids
            })(),
            store_id: editingProduct.store?.id || editingProduct.shop?.id || (editingProduct as any).store_id || null,
            stock_quantity: editingProduct.stock || 0,
            track_inventory: (editingProduct as any).track_inventory ?? false,
            is_active: editingProduct.is_active !== false,
            existing_images: (editingProduct.media || (editingProduct as any).images || [])
              .map((m: any) => {
                let url = m.image_url || m.file || ''
                if (!url) return ''
                if (url.startsWith('http://')) url = url.replace('http://', 'https://')
                if (url.startsWith('https://')) return url
                return `${API_BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`
              })
              .filter(Boolean),
            delivery_time: (editingProduct as any).delivery_time,
            warranty_duration: (editingProduct as any).warranty_duration,
            return_policy: (editingProduct as any).return_policy,
            is_authentic: (editingProduct as any).is_authentic,
            meta_title: (editingProduct as any).meta_title || '',
            meta_description: (editingProduct as any).meta_description || '',
            tags: (editingProduct as any).tags || []
          } as any}
          categories={categories}
          shops={shops}
          isLoading={actionLoading}
          title="Modifier le Produit"
        />
      )}

      {/* Stock Management Modal */}
      {isStockModalOpen && stockProduct && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md">
            <div className="p-6 border-b border-gray-200 flex items-center justify-between">
              <h2 className="text-xl font-bold text-gray-900">Gérer le stock</h2>
              <button
                onClick={() => {
                  setIsStockModalOpen(false)
                  setStockProduct(null)
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                <X size={24} />
              </button>
            </div>

            <div className="p-6">
              <div className="mb-4">
                <p className="text-sm text-gray-600 mb-2">Produit:</p>
                <p className="font-medium text-gray-900">{stockProduct.name}</p>
              </div>

              <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Quantité en stock
                </label>
                <input
                  type="number"
                  min="0"
                  value={stockValue}
                  onChange={(e) => setStockValue(Math.max(0, parseInt(e.target.value) || 0))}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 text-lg font-semibold text-center"
                />
              </div>

              {/* Quick stock buttons */}
              <div className="flex gap-2 mb-6">
                <button
                  onClick={() => setStockValue(0)}
                  className="flex-1 px-3 py-2 bg-red-100 text-red-700 rounded-lg text-sm font-medium hover:bg-red-200 transition-colors"
                >
                  Rupture (0)
                </button>
                <button
                  onClick={() => setStockValue(10)}
                  className="flex-1 px-3 py-2 bg-yellow-100 text-yellow-700 rounded-lg text-sm font-medium hover:bg-yellow-200 transition-colors"
                >
                  Faible (10)
                </button>
                <button
                  onClick={() => setStockValue(100)}
                  className="flex-1 px-3 py-2 bg-green-100 text-green-700 rounded-lg text-sm font-medium hover:bg-green-200 transition-colors"
                >
                  Normal (100)
                </button>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => {
                    setIsStockModalOpen(false)
                    setStockProduct(null)
                  }}
                  className="flex-1 px-4 py-2.5 bg-gray-100 text-gray-700 rounded-lg font-medium hover:bg-gray-200 transition-colors"
                >
                  Annuler
                </button>
                <button
                  onClick={handleSaveStock}
                  disabled={actionLoading}
                  className="flex-1 px-4 py-2.5 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
                >
                  {actionLoading ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                      Enregistrement...
                    </>
                  ) : (
                    <>
                      <Save size={16} />
                      Enregistrer
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default SuperAdminProductsPage
