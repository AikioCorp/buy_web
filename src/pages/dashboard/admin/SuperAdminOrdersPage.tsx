import React, { useState, useEffect, useRef } from 'react'
import {
  Search, ShoppingBag, Eye, X, Truck, CheckCircle, XCircle, Clock, Package,
  ArrowRightLeft, Store, AlertTriangle, Loader2, RefreshCw, Phone, MapPin,
  CreditCard, Edit, Plus, Minus, Trash2, Save, EyeOff
} from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ordersService, Order, OrderStatus, OrderStatusCounts } from '../../../lib/api/ordersService'
import { shopsService } from '../../../lib/api/shopsService'
import { useToast } from '../../../components/Toast'
import { usePermissions } from '../../../hooks/usePermissions'
import { useAdminCacheStore } from '../../../stores/adminCacheStore'
import { apiClient } from '../../../lib/api'
import { AdminPageHeader } from '../../../components/admin/AdminPageHeader'
import { AdminKpiCard } from '../../../components/admin/AdminKpiCard'
import { AdminFilterBar, AdminActiveFilterChip } from '../../../components/admin/AdminFilterBar'
import { AdminSkeleton, AdminEmptyState } from '../../../components/admin/AdminSkeleton'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? ''

// Données des communes et quartiers de Bamako
const BAMAKO_ZONES: Record<string, { quartiers: string[], frais_livraison: number }> = {
  'Commune I': {
    quartiers: ['Korofina Nord', 'Korofina Sud', 'Banconi', 'Boulkassoumbougou', 'Djelibougou', 'Sotuba', 'Fadjiguila', 'Sikoroni', 'Doumanzana'],
    frais_livraison: 1000
  },
  'Commune II': {
    quartiers: ['Hippodrome', 'Médina Coura', 'Bozola', 'Niarela', 'Quinzambougou', 'Bagadadji', 'TSF', 'Missira', 'Zone Industrielle', 'Bougouba'],
    frais_livraison: 1000
  },
  'Commune III': {
    quartiers: ['Bamako Coura', 'Darsalam', 'Ouolofobougou', 'ACI 2000', 'Point G', 'Koulouba', "N'Tomikorobougou", 'Samé', 'Badialan I', 'Badialan II', 'Badialan III'],
    frais_livraison: 1000
  },
  'Commune IV': {
    quartiers: ['Lafiabougou', 'Hamdallaye', 'Djicoroni Para', 'Sébénikoro', 'Taliko', 'Lassa', 'Sébénikoro', 'Djélibougou'],
    frais_livraison: 1000
  },
  'Commune V': {
    quartiers: ['Badalabougou', 'Quartier du Fleuve', 'Torokorobougou', 'Daoudabougou', 'Sabalibougou', 'Kalaban Coura', 'Baco Djicoroni ACI', 'Baco Djicoroni Golf', 'Garantiguibougou'],
    frais_livraison: 1000
  },
  'Commune VI': {
    quartiers: ['Sogoniko', 'Faladié', 'Magnambougou', 'Niamakoro', 'Banankabougou', 'Missabougou', 'Sokorodji', 'Yirimadio', 'Dianéguéla', 'Senou'],
    frais_livraison: 1000
  }
}

interface Shop {
  id: number
  name: string
  is_active: boolean
}

// Cache pour les slugs des produits
const productSlugCache = new Map<number, string | null>()

const fetchProductSlug = async (productId: number): Promise<string | null> => {
  if (productSlugCache.has(productId)) return productSlugCache.get(productId)!
  try {
    const result = await apiClient.get<any>(`/api/products/${productId}`)
    const slug = result.data?.data?.slug || result.data?.slug || null
    productSlugCache.set(productId, slug)
    return slug
  } catch {
    return null
  }
}

const getImageUrl = (item: any): string | null => {
  if (!item) return null;

  // 1. Try direct product_image field (often used in OrderItem responses)
  if (item.product_image) {
    const url = item.product_image;
    if (url.startsWith('http://')) return url.replace('http://', 'https://');
    if (url.startsWith('https://')) return url;
    return `${API_BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`;
  }

  // 2. Try nested product.media or product.images
  const product = item.product || item;
  const mediaArray = product?.media || product?.images || [];

  if (Array.isArray(mediaArray) && mediaArray.length > 0) {
    const primaryImage = mediaArray.find((m: any) => m.is_primary) || mediaArray[0];
    let url = primaryImage?.image_url || primaryImage?.file || primaryImage?.image;

    if (url) {
      if (typeof url === 'string') {
        if (url.startsWith('http://')) return url.replace('http://', 'https://');
        if (url.startsWith('https://')) return url;
        return `${API_BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`;
      }
    }
  }

  return null;
}

const SuperAdminOrdersPage: React.FC = () => {
  const { showToast } = useToast()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const urlSearchParam = (searchParams.get('search') || '').trim()
  const urlOrderIdParam = searchParams.get('orderId')
  const {
    canViewOrders,
    canManageOrders,
    canCancelOrders,
    isSuperAdmin
  } = usePermissions()
  const { setCache, getCache, clearCache, isFresh } = useAdminCacheStore()
  const [orders, setOrders] = useState<Order[]>([])
  const [shops, setShops] = useState<Shop[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState(() => urlSearchParam)
  const [debouncedSearch, setDebouncedSearch] = useState(() => urlSearchParam)
  const [currentPage, setCurrentPage] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [selectedStatus, setSelectedStatus] = useState<OrderStatus | ''>('')
  const [hideCancelled, setHideCancelled] = useState(false)
  const [statusCounts, setStatusCounts] = useState<OrderStatusCounts>({
    all: 0,
    pending: 0,
    processing: 0,
    shipped: 0,
    delivered: 0,
    cancelled: 0,
  })
  const requestSeqRef = useRef(0)

  // Modals
  const [isViewModalOpen, setIsViewModalOpen] = useState(false)
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false)
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [viewingOrder, setViewingOrder] = useState<Order | null>(null)
  const [orderToUpdate, setOrderToUpdate] = useState<Order | null>(null)
  const [orderToTransfer, setOrderToTransfer] = useState<Order | null>(null)
  const [newStatus, setNewStatus] = useState<OrderStatus>('pending')
  const [statusNote, setStatusNote] = useState('')
  const [transferShopId, setTransferShopId] = useState<number | null>(null)
  const [transferReason, setTransferReason] = useState('')
  const [actionLoading, setActionLoading] = useState(false)

  // Edit order state
  const [editingOrder, setEditingOrder] = useState<Order | null>(null)
  const [editItems, setEditItems] = useState<Array<{ product_id: number; product_name: string; quantity: number; unit_price: number; product_image?: string | null }>>([])
  const [editDeliveryFee, setEditDeliveryFee] = useState(1000)
  const [editShippingName, setEditShippingName] = useState('')
  const [editShippingPhone, setEditShippingPhone] = useState('')
  const [editShippingCommune, setEditShippingCommune] = useState('')
  const [editShippingQuartier, setEditShippingQuartier] = useState('')
  const [editShippingDetails, setEditShippingDetails] = useState('')
  const [editNotes, setEditNotes] = useState('')
  const [editSaving, setEditSaving] = useState(false)
  const [addProductSearch, setAddProductSearch] = useState('')
  const [addProductResults, setAddProductResults] = useState<any[]>([])
  const [addProductLoading, setAddProductLoading] = useState(false)

  // Indisponibilités multiples et confirmation
  const [unavailableProductIds, setUnavailableProductIds] = useState<number[]>([])
  const [isConfirmUnavailableModalOpen, setIsConfirmUnavailableModalOpen] = useState(false)

  // Filtres avancés
  const [selectedShopId, setSelectedShopId] = useState<number | null>(null)

  const pageSize = 20

  const loadShops = async () => {
    try {
      const response = await shopsService.getAllShops()
      if (response.data) {
        const shopsList = Array.isArray(response.data) ? response.data : response.data.results || []
        setShops(shopsList)
      }
    } catch (err) {
      console.error('Erreur chargement boutiques:', err)
    }
  }

  useEffect(() => {
    loadShops()
  }, [])

  // Synchroniser ?search= provenant de la recherche globale admin
  useEffect(() => {
    if (urlSearchParam) {
      setSearchQuery(urlSearchParam)
      setDebouncedSearch(urlSearchParam)
      setCurrentPage(1)
    }
  }, [urlSearchParam])

  // Ouvrir automatiquement le détail d'une commande ciblée via ?orderId=
  useEffect(() => {
    if (!urlOrderIdParam) return
    const targetId = parseInt(urlOrderIdParam, 10)
    if (Number.isNaN(targetId) || targetId <= 0) return

    const existing = orders.find((o) => Number(o.id) === targetId)
    if (existing) {
      setUnavailableProductIds([])
      setViewingOrder(existing)
      setIsViewModalOpen(true)
      return
    }

    if (loading) return

    let cancelled = false
    ordersService
      .getOrderAdmin(targetId)
      .then((res) => {
        if (cancelled) return
        const payload = (res.data as any)?.data ?? res.data
        if (payload && payload.id) {
          setUnavailableProductIds([])
          setViewingOrder(payload as Order)
          setIsViewModalOpen(true)
        }
      })
      .catch(() => {
        // Silencieux : l'erreur reste gérée par l'état de liste si la commande n'existe pas
      })

    return () => {
      cancelled = true
    }
  }, [urlOrderIdParam, orders, loading])

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery)
      if (searchQuery.trim() !== debouncedSearch.trim()) {
        setCurrentPage(1)
      }
    }, 350)
    return () => clearTimeout(timer)
  }, [searchQuery])

  const isDefaultUnfilteredOrders =
    currentPage === 1 &&
    !debouncedSearch.trim() &&
    !selectedStatus &&
    !selectedShopId &&
    !hideCancelled

  useEffect(() => {
    if (isDefaultUnfilteredOrders) {
      const cached = getCache('orders')
      if (cached && Array.isArray(cached.data)) {
        setOrders(cached.data)
        setTotalCount(cached.totalCount)
        setLoading(false)
        if (!isFresh('orders')) {
          loadOrders(true)
        } else {
          loadOrders(true)
        }
        return
      }
    }
    loadOrders(false)
  }, [currentPage, debouncedSearch, selectedStatus, selectedShopId, hideCancelled])

  const loadOrders = async (silent = false) => {
    const reqId = ++requestSeqRef.current
    try {
      if (silent) {
        setRefreshing(true)
      } else {
        setLoading(true)
      }
      setError(null)

      const response = await ordersService.getAllOrdersAdmin({
        page: currentPage,
        page_size: pageSize,
        status: selectedStatus || undefined,
        search: debouncedSearch.trim() || undefined,
        store_id: selectedShopId || undefined,
        hide_cancelled: hideCancelled,
      })

      if (reqId !== requestSeqRef.current) return

      if ((response as any).error) {
        if (!silent) {
          setError((response as any).error || 'Erreur lors du chargement des commandes')
        }
        return
      }

      if (response.data) {
        const responseData = response.data as any
        let actualData = responseData
        if (responseData.success && responseData.data) {
          actualData = responseData.data
        }

        let nextOrders: Order[] = []
        let nextTotal = 0

        if (Array.isArray(actualData)) {
          nextOrders = actualData
          nextTotal = actualData.length
        } else if (actualData.results && Array.isArray(actualData.results)) {
          nextOrders = actualData.results
          nextTotal = actualData.count ?? actualData.results.length
        } else if (actualData.orders && Array.isArray(actualData.orders)) {
          nextOrders = actualData.orders
          nextTotal = actualData.total ?? actualData.orders.length
        }

        setOrders(nextOrders)
        setTotalCount(nextTotal)

        if (actualData?.status_counts) {
          setStatusCounts(actualData.status_counts)
        }

        // Only cache the freshly fetched default unfiltered page
        if (isDefaultUnfilteredOrders) {
          setCache('orders', nextOrders, nextTotal)
        }
      }
    } catch (err: any) {
      if (reqId !== requestSeqRef.current) return
      console.error('Erreur API:', err)
      if (!silent) setError(err.message || 'Erreur lors du chargement des commandes')
    } finally {
      if (reqId === requestSeqRef.current) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    setCurrentPage(1)
    loadOrders()
  }

  const handleCloseViewModal = () => {
    setIsViewModalOpen(false)
    if (searchParams.has('orderId')) {
      const nextParams = new URLSearchParams(searchParams)
      nextParams.delete('orderId')
      setSearchParams(nextParams, { replace: true })
    }
  }

  const handleViewOrder = (order: Order) => {
    setUnavailableProductIds([])
    setViewingOrder(order)
    setIsViewModalOpen(true)
  }

  const handleStatusClick = (order: Order) => {
    if (!canManageOrders() && !canCancelOrders()) return
    setOrderToUpdate(order)
    setNewStatus(order.status)
    setStatusNote('')
    setIsStatusModalOpen(true)
  }

  // Quick 1-click status change (no modal)
  const handleQuickStatus = async (order: Order, status: OrderStatus) => {
    if (status === 'cancelled' ? !canCancelOrders() : !canManageOrders()) return
    try {
      setActionLoading(true)
      await ordersService.updateOrderStatus(order.id, status)
      // Optimistic update
      setOrders(prev => prev.map(o => o.id === order.id ? { ...o, status } : o))
      if (viewingOrder?.id === order.id) {
        setViewingOrder({ ...viewingOrder, status })
      }
      showToast(`Commande #${order.id} → ${statusConfig[status]?.label || status}`, 'success')
    } catch (err: any) {
      showToast(err.message || 'Erreur', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  const handleUpdateStatus = async () => {
    if (!orderToUpdate) return
    if (newStatus === 'cancelled' ? !canCancelOrders() : !canManageOrders()) return

    try {
      setActionLoading(true)
      await ordersService.updateOrderStatus(orderToUpdate.id, newStatus)

      // Optimistic update
      setOrders(prev => prev.map(o => o.id === orderToUpdate.id ? { ...o, status: newStatus } : o))
      if (viewingOrder?.id === orderToUpdate.id) {
        setViewingOrder({ ...viewingOrder, status: newStatus })
      }

      showToast(`Statut mis à jour → ${statusConfig[newStatus]?.label || newStatus}`, 'success')
      // Auto-close modal
      setIsStatusModalOpen(false)
      setOrderToUpdate(null)
    } catch (err: any) {
      showToast(err.message || 'Erreur lors de la mise à jour du statut', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  // Status pipeline config
  const statusConfig: Record<string, { label: string; icon: any; color: string; bg: string; ring: string }> = {
    pending: { label: 'En attente', icon: Clock, color: 'text-yellow-700', bg: 'bg-yellow-50 border-yellow-200', ring: 'ring-yellow-400' },
    confirmed: { label: 'Confirmée', icon: CheckCircle, color: 'text-blue-700', bg: 'bg-blue-50 border-blue-200', ring: 'ring-blue-400' },
    processing: { label: 'En préparation', icon: Package, color: 'text-purple-700', bg: 'bg-purple-50 border-purple-200', ring: 'ring-purple-400' },
    shipped: { label: 'Expédiée', icon: Truck, color: 'text-indigo-700', bg: 'bg-indigo-50 border-indigo-200', ring: 'ring-indigo-400' },
    delivered: { label: 'Livrée', icon: CheckCircle, color: 'text-green-700', bg: 'bg-green-50 border-green-200', ring: 'ring-green-400' },
    cancelled: { label: 'Annulée', icon: XCircle, color: 'text-red-700', bg: 'bg-red-50 border-red-200', ring: 'ring-red-400' },
  }
  const statusOrder: OrderStatus[] = ['pending', 'confirmed', 'processing', 'shipped', 'delivered']

  const handleTransferClick = async (order: Order) => {
    if (!canManageOrders()) return
    setOrderToTransfer(order)
    setTransferShopId(null)
    setTransferReason('')

    // Charger les boutiques si pas encore fait
    if (shops.length === 0) {
      try {
        const response = await shopsService.getAllShops()
        if (response.data) {
          const shopsList = Array.isArray(response.data) ? response.data : response.data.results || []
          setShops(shopsList)
        }
      } catch (err) {
        console.error('Erreur chargement boutiques:', err)
      }
    }

    setIsTransferModalOpen(true)
  }

  const handleTransferOrder = async () => {
    if (!canManageOrders()) return
    if (!orderToTransfer || !transferShopId || !transferReason.trim()) return

    try {
      setActionLoading(true)
      await ordersService.transferOrder(orderToTransfer.id, transferShopId, transferReason)

      showToast('Commande transférée avec succès', 'success')

      // Keep modal open, just update state and sync
      // Note: The order will still exist in the current view unless filtered out
      loadOrders(true)
    } catch (error: any) {
      showToast(error.message || 'Erreur lors du transfert', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  const handleProductClick = async (e: React.MouseEvent, productId: number, productSlug?: string) => {
    e.stopPropagation()
    let slug = productSlug || productSlugCache.get(productId)
    if (!slug && productId) {
      slug = await fetchProductSlug(productId)
    }
    const url = `/products/${slug || productId}`
    window.open(url, '_blank')
  }

  const toggleProductUnavailable = (productId: number) => {
    setUnavailableProductIds(prev => {
      if (prev.includes(productId)) {
        return prev.filter(id => id !== productId)
      } else {
        return [...prev, productId]
      }
    })
  }

  const handleConfirmMarkUnavailable = async () => {
    if (!canManageOrders()) return
    if (!viewingOrder || unavailableProductIds.length === 0) return

    try {
      setIsConfirmUnavailableModalOpen(false)
      setLoading(true)
      const items = (viewingOrder as any).order_items || viewingOrder.items || []
      const updatedItems = items
        .filter((i: any) => !unavailableProductIds.includes(i.product_id || i.product?.id))
        .map((i: any) => ({
          product_id: i.product_id || i.product?.id,
          quantity: i.quantity,
          variant_id: i.variant_id || undefined,
        }))

      if (updatedItems.length === 0) {
        showToast("Vous ne pouvez pas retirer tous les produits de la commande. Veuillez plutôt annuler la commande.", 'error')
        setLoading(false)
        return
      }

      const res = await ordersService.updateOrderItems(viewingOrder.id, {
        items: updatedItems,
      })

      if (res.error) {
        showToast(res.error, 'error')
        setLoading(false)
        return
      }

      showToast("La commande a été mise à jour et le client a été notifié !", 'success')
      setUnavailableProductIds([])
      setIsViewModalOpen(false)
      loadOrders()
    } catch (err: any) {
      console.error(err)
      showToast("Erreur lors de la mise à jour de la commande.", 'error')
      setLoading(false)
    }
  }

  // === Edit Order Handlers ===
  const handleEditOrder = (order: Order) => {
    if (!canManageOrders()) return
    setEditingOrder(order)
    const items = (order as any).order_items || (order as any).items || []
    setEditItems(items.map((item: any) => ({
      product_id: item.product_id,
      product_name: item.product_name || item.product?.name || 'Produit',
      quantity: item.quantity,
      unit_price: parseFloat(item.unit_price || '0'),
      product_image: getImageUrl(item) || null,
    })))
    setEditDeliveryFee(parseFloat((order as any).delivery_fee || '1000'))
    setEditShippingName((order as any).shipping_full_name || '')
    setEditShippingPhone((order as any).shipping_phone || '')
    setEditShippingCommune((order as any).shipping_commune || '')
    setEditShippingQuartier((order as any).shipping_quartier || '')
    setEditShippingDetails((order as any).shipping_address_details || '')
    setEditNotes((order as any).customer_notes || '')
    setAddProductSearch('')
    setAddProductResults([])
    setIsEditModalOpen(true)
  }

  const handleEditQuantity = (index: number, delta: number) => {
    setEditItems(prev => {
      const updated = [...prev]
      updated[index] = { ...updated[index], quantity: Math.max(1, updated[index].quantity + delta) }
      return updated
    })
  }

  const handleEditRemoveItem = (index: number) => {
    setEditItems(prev => prev.filter((_, i) => i !== index))
  }

  const handleSearchProduct = async () => {
    if (!addProductSearch.trim()) return
    setAddProductLoading(true)
    try {
      const result = await apiClient.get<any>(`/api/products?search=${encodeURIComponent(addProductSearch)}&page_size=5`)
      const products = result.data?.data?.results || result.data?.results || result.data || []
      setAddProductResults(Array.isArray(products) ? products : [])
    } catch {
      setAddProductResults([])
    } finally {
      setAddProductLoading(false)
    }
  }

  const handleAddProduct = (product: any) => {
    const existingIndex = editItems.findIndex(item => item.product_id === product.id)
    if (existingIndex >= 0) {
      handleEditQuantity(existingIndex, 1)
    } else {
      const basePrice = parseFloat(product.base_price)
      const promoPrice = parseFloat(product.promo_price || '0')
      const hasPromo = product.is_on_sale && promoPrice > 0 && promoPrice < basePrice
      const price = (hasPromo ? promoPrice : basePrice).toString()
      const mediaArray = product.media || product.product_media || product.images || []
      const primaryMedia = mediaArray.find((m: any) => m.is_primary) || mediaArray[0]
      let imgUrl = primaryMedia?.image_url || primaryMedia?.file || primaryMedia?.image || product.image_url || product.thumbnail || null
      if (imgUrl && imgUrl.startsWith('http://')) imgUrl = imgUrl.replace('http://', 'https://')
      if (imgUrl && !imgUrl.startsWith('https://')) imgUrl = `${API_BASE_URL}${imgUrl.startsWith('/') ? '' : '/'}${imgUrl}`
      setEditItems(prev => [...prev, {
        product_id: product.id,
        product_name: product.name,
        quantity: 1,
        unit_price: parseFloat(price),
        product_image: imgUrl,
        base_price: basePrice,
        promo_price: hasPromo ? promoPrice : undefined,
        promo_start_date: product.promo_start_date,
        promo_end_date: product.promo_end_date,
      } as any])
    }
    setAddProductSearch('')
    setAddProductResults([])
  }

  const handleSaveEditOrder = async () => {
    if (!canManageOrders()) return
    if (!editingOrder || editItems.length === 0) {
      showToast('Ajoutez au moins un article', 'error')
      return
    }
    setEditSaving(true)
    try {
      const response = await ordersService.updateOrderItems(editingOrder.id, {
        items: editItems.map(item => ({ product_id: item.product_id, quantity: item.quantity })),
        delivery_fee: editDeliveryFee,
        customer_notes: editNotes,
        shipping_full_name: editShippingName,
        shipping_phone: editShippingPhone,
        shipping_commune: editShippingCommune,
        shipping_quartier: editShippingQuartier,
        shipping_address_details: editShippingDetails,
      })
      if (response.error) {
        showToast(response.error || 'Erreur lors de la modification', 'error')
      } else {
        showToast('Commande modifiée avec succès !', 'success')

        if (response.data) {
          // Sync local states correctly without closing the modal
          setOrders(prev => prev.map(o => o.id === editingOrder.id ? { ...o, ...(response.data as any) } : o))
          if (viewingOrder?.id === editingOrder.id) {
            setViewingOrder({ ...viewingOrder, ...(response.data as any) })
          }
        }

        // Background reload
        loadOrders(true)
      }
    } catch (error: any) {
      showToast(error.message || 'Erreur lors de la modification', 'error')
    } finally {
      setEditSaving(false)
    }
  }

  const editSubtotal = editItems.reduce((sum, item) => sum + (item.unit_price * item.quantity), 0)

  // Auto-update delivery fee when subtotal changes
  useEffect(() => {
    if (isEditModalOpen) {
      if (editSubtotal >= 50000) {
        setEditDeliveryFee(0)
      } else if (editDeliveryFee === 0 && editSubtotal < 50000) {
        setEditDeliveryFee(1000)
      }
    }
  }, [editSubtotal, isEditModalOpen])

  const editTotal = editSubtotal + editDeliveryFee

  const formatPrice = (price: string) => {
    return new Intl.NumberFormat('fr-FR').format(Number(price)) + ' FCFA'
  }

  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    return date.toLocaleDateString('fr-FR', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  const getStatusBadge = (status: OrderStatus) => {
    const statusConfig: Record<OrderStatus, { label: string; color: string; icon: React.ReactNode }> = {
      pending: { label: 'En attente', color: 'bg-yellow-100 text-yellow-800', icon: <Clock size={12} /> },
      confirmed: { label: 'Confirmée', color: 'bg-blue-100 text-blue-800', icon: <CheckCircle size={12} /> },
      processing: { label: 'En préparation', color: 'bg-purple-100 text-purple-800', icon: <Package size={12} /> },
      shipped: { label: 'Expédiée', color: 'bg-indigo-100 text-indigo-800', icon: <Truck size={12} /> },
      delivered: { label: 'Livrée', color: 'bg-green-100 text-green-800', icon: <CheckCircle size={12} /> },
      cancelled: { label: 'Annulée', color: 'bg-red-100 text-red-800', icon: <XCircle size={12} /> }
    }

    const config = statusConfig[status] || statusConfig.pending

    return (
      <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${config.color}`}>
        {config.icon}
        {config.label}
      </span>
    )
  }

  const totalPages = Math.ceil(totalCount / pageSize)

  const statusOptions: { value: OrderStatus | ''; label: string }[] = [
    { value: '', label: 'Tous les statuts' },
    { value: 'pending', label: 'En attente' },
    { value: 'confirmed', label: 'Confirmée' },
    { value: 'processing', label: 'En préparation' },
    { value: 'shipped', label: 'Expédiée' },
    { value: 'delivered', label: 'Livrée' },
    { value: 'cancelled', label: 'Annulée' }
  ]

  return (
    <div className="max-w-7xl mx-auto space-y-6">
        <AdminPageHeader
          icon={<ShoppingBag className="w-5 h-5" />}
          title="Gestion des Commandes"
          subtitle="Suivez, filtrez et gérez toutes les commandes de la plateforme."
          count={statusCounts.all || totalCount}
          countLabel="commandes"
          onRefresh={() => loadOrders(true)}
          refreshing={refreshing}
        />

        {/* White Clickable KPI Cards */}
        {(() => {
          const allTotal = statusCounts.all || totalCount
          const pct = (part: number) => (allTotal > 0 ? Math.round((part / allTotal) * 100) : 0)
          return (
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
              <AdminKpiCard
                label="Total"
                value={allTotal}
                subtitle={statusCounts.cancelled > 0 ? `${statusCounts.cancelled} annulée${statusCounts.cancelled > 1 ? 's' : ''}` : undefined}
                icon={<ShoppingBag className="w-5 h-5" />}
                tone="indigo"
                active={selectedStatus === ''}
                proportion={100}
                onClick={() => {
                  setSelectedStatus('')
                  setCurrentPage(1)
                }}
              />
              <AdminKpiCard
                label="En attente"
                value={statusCounts.pending}
                icon={<Clock className="w-5 h-5" />}
                tone="amber"
                pulse
                active={selectedStatus === 'pending'}
                proportion={pct(statusCounts.pending)}
                onClick={() => {
                  setSelectedStatus((prev) => (prev === 'pending' ? '' : 'pending'))
                  setCurrentPage(1)
                }}
              />
              <AdminKpiCard
                label="En préparation"
                value={statusCounts.processing}
                icon={<Package className="w-5 h-5" />}
                tone="violet"
                active={selectedStatus === 'processing'}
                proportion={pct(statusCounts.processing)}
                onClick={() => {
                  setSelectedStatus((prev) => (prev === 'processing' ? '' : 'processing'))
                  setCurrentPage(1)
                }}
              />
              <AdminKpiCard
                label="Expédiées"
                value={statusCounts.shipped}
                icon={<Truck className="w-5 h-5" />}
                tone="blue"
                active={selectedStatus === 'shipped'}
                proportion={pct(statusCounts.shipped)}
                onClick={() => {
                  setSelectedStatus((prev) => (prev === 'shipped' ? '' : 'shipped'))
                  setCurrentPage(1)
                }}
              />
              <AdminKpiCard
                label="Livrées"
                value={statusCounts.delivered}
                icon={<CheckCircle className="w-5 h-5" />}
                tone="emerald"
                active={selectedStatus === 'delivered'}
                proportion={pct(statusCounts.delivered)}
                onClick={() => {
                  setSelectedStatus((prev) => (prev === 'delivered' ? '' : 'delivered'))
                  setCurrentPage(1)
                }}
              />
            </div>
          )
        })()}

        {/* Filter Bar */}
        {(() => {
          const orderChips: AdminActiveFilterChip[] = []
          if (selectedStatus) {
            const label = statusOptions.find((o) => o.value === selectedStatus)?.label || selectedStatus
            orderChips.push({
              id: 'status',
              label: `Statut : ${label}`,
              onRemove: () => {
                setSelectedStatus('')
                setCurrentPage(1)
              },
            })
          }
          if (selectedShopId) {
            const shopName = shops.find((s) => s.id === selectedShopId)?.name || `#${selectedShopId}`
            orderChips.push({
              id: 'shop',
              label: `Boutique : ${shopName}`,
              onRemove: () => {
                setSelectedShopId(null)
                setCurrentPage(1)
              },
            })
          }
          if (hideCancelled) {
            orderChips.push({
              id: 'hide_cancelled',
              label: 'Annulées masquées',
              onRemove: () => {
                setHideCancelled(false)
                setCurrentPage(1)
              },
            })
          }
          if (searchQuery.trim()) {
            orderChips.push({
              id: 'search',
              label: `Recherche : "${searchQuery.trim()}"`,
              onRemove: () => {
                setSearchQuery('')
                setDebouncedSearch('')
                setCurrentPage(1)
              },
            })
          }

          return (
            <AdminFilterBar
              searchValue={searchQuery}
              onSearchChange={(val) => {
                setSearchQuery(val)
                setCurrentPage(1)
              }}
              searchPlaceholder="Rechercher par #572, n° commande, nom client ou téléphone..."
              pills={[
                { id: '', label: 'Toutes', count: statusCounts.all },
                { id: 'pending', label: 'En attente', count: statusCounts.pending },
                { id: 'processing', label: 'En préparation', count: statusCounts.processing },
                { id: 'shipped', label: 'Expédiées', count: statusCounts.shipped },
                { id: 'delivered', label: 'Livrées', count: statusCounts.delivered },
                { id: 'cancelled', label: 'Annulées', count: statusCounts.cancelled },
              ]}
              activePillId={selectedStatus}
              onPillChange={(id) => {
                setSelectedStatus(id as OrderStatus | '')
                setCurrentPage(1)
              }}
              chips={orderChips}
              onResetAll={() => {
                setSelectedStatus('')
                setSelectedShopId(null)
                setHideCancelled(false)
                setSearchQuery('')
                setDebouncedSearch('')
                setCurrentPage(1)
              }}
              rightSlot={
                <>
                  <select
                    value={selectedShopId || ''}
                    onChange={(e) => {
                      setSelectedShopId(e.target.value ? parseInt(e.target.value, 10) : null)
                      setCurrentPage(1)
                    }}
                    className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 text-xs sm:text-sm text-gray-700 min-w-[170px]"
                  >
                    <option value="">Toutes les boutiques</option>
                    {shops.map(shop => (
                      <option key={shop.id} value={shop.id}>{shop.name}</option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => {
                      setHideCancelled((prev) => !prev)
                      setCurrentPage(1)
                    }}
                    className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium border transition-colors ${
                      hideCancelled
                        ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                        : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                    }`}
                  >
                    <EyeOff className="w-4 h-4" />
                    <span>Masquer les annulées</span>
                  </button>
                </>
              }
            />
          )
        })()}

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 mb-6 overflow-hidden">
        {loading ? (
          <AdminSkeleton variant="list" count={8} />
        ) : error ? (
          <div className="p-12 text-center">
            <XCircle className="w-12 h-12 text-red-300 mx-auto mb-3" />
            <p className="text-red-600 font-medium text-sm">{error}</p>
            <button
              type="button"
              onClick={() => loadOrders(false)}
              className="mt-4 px-5 py-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors text-sm font-medium"
            >
              Réessayer
            </button>
          </div>
        ) : (orders || []).length === 0 ? (
          <AdminEmptyState
            icon={<ShoppingBag className="w-6 h-6" />}
            title="Aucune commande trouvée"
            description="Aucune commande ne correspond aux filtres sélectionnés."
            action={
              (selectedStatus || selectedShopId || hideCancelled || searchQuery.trim()) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedStatus('')
                    setSelectedShopId(null)
                    setHideCancelled(false)
                    setSearchQuery('')
                    setDebouncedSearch('')
                    setCurrentPage(1)
                  }}
                  className="px-4 py-2 text-sm font-medium bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors"
                >
                  Réinitialiser les filtres
                </button>
              )
            }
          />
        ) : (
          <>
            {/* Orders List */}
            <div className="divide-y divide-gray-100">
              {(orders || []).map((order) => {
                const orderItems = (order as any).order_items || order.items || []
                const itemsCount = orderItems.length
                return (
                  <div
                    key={order.id}
                    className="p-5 hover:bg-gray-50/50 transition-colors cursor-pointer"
                    onClick={() => handleViewOrder(order)}
                  >
                    <div className="flex items-center justify-between gap-4">
                      {/* Order Info */}
                      <div className="flex items-center gap-4 flex-1">
                        <div className="w-12 h-12 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl flex items-center justify-center text-white font-bold shadow-lg">
                          #{order.id}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-gray-900">
                              {(order as any).shipping_full_name || `Client #${order.customer}`}
                            </span>
                            {canManageOrders() || canCancelOrders() ? (
                              <button
                                onClick={(e) => { e.stopPropagation(); handleStatusClick(order); }}
                                className="hover:scale-105 transition-transform"
                              >
                                {getStatusBadge(order.status)}
                              </button>
                            ) : (
                              <span>{getStatusBadge(order.status)}</span>
                            )}
                            {(order as any).order_source === 'whatsapp' && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-green-100 text-green-700 rounded-full text-[10px] font-bold">📱 WhatsApp</span>
                            )}
                            {(order as any).order_source === 'mobile' && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full text-[10px] font-bold">📲 Application</span>
                            )}
                          </div>
                          <div className="flex items-center gap-3 mt-1 text-sm text-gray-500">
                            <span className="flex items-center gap-1">
                              <Package size={14} />
                              {itemsCount} article{itemsCount > 1 ? 's' : ''}
                            </span>
                            <span>•</span>
                            <span>{formatDate(order.created_at)}</span>
                            {(order as any).shipping_commune && (
                              <>
                                <span>•</span>
                                <span className="flex items-center gap-1">
                                  <MapPin size={14} />
                                  {(order as any).shipping_commune}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Price & Actions */}
                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <p className="text-lg font-bold text-green-600">{formatPrice(order.total_amount)}</p>
                          <p className="text-xs text-gray-400">
                            {(order as any).payment_method === 'cash_on_delivery' ? 'À la livraison' :
                              (order as any).payment_method === 'mobile_money' ? 'Mobile Money' : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => handleViewOrder(order)}
                            className="p-2.5 text-indigo-600 hover:bg-indigo-100 rounded-xl transition-colors"
                            title="Voir les détails"
                          >
                            <Eye size={18} />
                          </button>
                          {(canManageOrders() || canCancelOrders()) && (
                            <button
                              onClick={() => handleStatusClick(order)}
                              className="p-2.5 text-green-600 hover:bg-green-100 rounded-xl transition-colors"
                              title="Modifier le statut"
                            >
                              <Edit size={18} />
                            </button>
                          )}
                          {canManageOrders() && (order.status === 'pending' || order.status === 'confirmed') && (
                            <button
                              onClick={() => handleEditOrder(order)}
                              className="p-2.5 text-blue-600 hover:bg-blue-100 rounded-xl transition-colors"
                              title="Modifier les articles"
                            >
                              <Package size={18} />
                            </button>
                          )}
                          {canManageOrders() && (
                            <button
                              onClick={() => handleTransferClick(order)}
                              className="p-2.5 text-orange-600 hover:bg-orange-100 rounded-xl transition-colors"
                              title="Transférer"
                            >
                              <ArrowRightLeft size={18} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="px-5 py-4 border-t border-gray-100 flex items-center justify-between bg-gray-50/50">
                <p className="text-sm text-gray-600">
                  Page <span className="font-semibold">{currentPage}</span> sur <span className="font-semibold">{totalPages}</span>
                  <span className="text-gray-400 ml-2">({totalCount} commandes)</span>
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    ← Précédent
                  </button>
                  <button
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    Suivant →
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* View Order Modal */}
      {isViewModalOpen && viewingOrder && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-200 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-3 flex-wrap">
                  <h2 className="text-xl font-bold text-gray-900">
                    {(viewingOrder as any).order_number
                      ? `Commande ${(viewingOrder as any).order_number}`
                      : `Commande #${viewingOrder.id}`}
                  </h2>
                  {(viewingOrder as any).order_number && (
                    <span className="text-xs font-mono text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                      #{viewingOrder.id}
                    </span>
                  )}
                  {(viewingOrder as any).order_source === 'whatsapp' && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-green-500 text-white rounded-full text-sm font-bold shadow-sm">
                      📱 WhatsApp
                    </span>
                  )}
                  {(viewingOrder as any).order_source === 'mobile' && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-500 text-white rounded-full text-sm font-bold shadow-sm">
                      📲 Application
                    </span>
                  )}
                </div>
                <p className="text-sm text-gray-500 mt-1">{formatDate(viewingOrder.created_at)}</p>
              </div>
              <button
                onClick={handleCloseViewModal}
                aria-label="Fermer le détail de la commande"
                className="text-gray-400 hover:text-gray-600"
              >
                <X size={24} />
              </button>
            </div>

            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <span className="text-sm text-gray-500">Statut</span>
                  <div className="mt-1">{getStatusBadge(viewingOrder.status)}</div>
                </div>
                <div className="text-right">
                  <span className="text-sm text-gray-500">Total</span>
                  <div className="text-2xl font-bold text-indigo-600">
                    {formatPrice(viewingOrder.total_amount)}
                  </div>
                </div>
              </div>

              {/* Customer & Shipping Info */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                <div className="bg-blue-50 rounded-xl p-4">
                  <h4 className="font-medium text-blue-900 mb-3 flex items-center gap-2">
                    <MapPin size={16} />
                    Adresse de livraison
                  </h4>
                  <div className="text-sm space-y-1">
                    <p className="font-medium text-gray-900">{(viewingOrder as any).shipping_full_name || 'Non spécifié'}</p>
                    <p className="text-gray-600 flex items-center gap-1">
                      <Phone size={12} />
                      {(viewingOrder as any).shipping_phone || '-'}
                    </p>
                    <p className="text-gray-600">
                      {(viewingOrder as any).shipping_quartier}, {(viewingOrder as any).shipping_commune}
                    </p>
                    {(viewingOrder as any).shipping_address_details && (
                      <p className="text-gray-500">{(viewingOrder as any).shipping_address_details}</p>
                    )}
                  </div>
                </div>
                <div className="bg-green-50 rounded-xl p-4">
                  <h4 className="font-medium text-green-900 mb-3 flex items-center gap-2">
                    <CreditCard size={16} />
                    Paiement
                  </h4>
                  <div className="text-sm space-y-1">
                    <p className="font-medium text-gray-900">
                      {(viewingOrder as any).payment_method === 'cash_on_delivery' ? 'Paiement à la livraison' :
                        (viewingOrder as any).payment_method === 'mobile_money' ? 'Mobile Money' :
                          (viewingOrder as any).payment_method || 'Non spécifié'}
                    </p>
                    <p className="text-gray-600">Sous-total: {formatPrice((viewingOrder as any).subtotal || '0')}</p>
                    <p className="text-gray-600">Livraison: {formatPrice((viewingOrder as any).delivery_fee || '0')}</p>
                    <p className="font-bold text-green-700 text-lg">Total: {formatPrice(viewingOrder.total_amount)}</p>
                  </div>
                </div>
              </div>

              {/* Coupon Info */}
              {(viewingOrder as any).coupon_code && (
                <div className="mb-6 p-4 bg-yellow-50 rounded-xl border border-yellow-200">
                  <h4 className="font-medium text-yellow-900 mb-2 flex items-center gap-2">
                    <span className="text-lg">🎟️</span>
                    Coupon(s) appliqué(s)
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {(viewingOrder as any).coupon_code.split(',').map((code: string, idx: number) => (
                      <span key={idx} className="inline-flex items-center px-3 py-1 bg-yellow-100 text-yellow-800 rounded-full text-sm font-medium border border-yellow-300">
                        {code.trim()}
                      </span>
                    ))}
                  </div>
                  {(viewingOrder as any).discount_amount > 0 && (
                    <p className="text-sm text-green-700 font-medium mt-2">
                      Réduction totale : -{formatPrice((viewingOrder as any).discount_amount)}
                    </p>
                  )}
                </div>
              )}

              <div className="border-t border-gray-200 pt-6">
                {/* Show stores involved */}
                {(viewingOrder as any).stores && (viewingOrder as any).stores.length > 1 && (
                  <div className="mb-4 p-3 bg-indigo-50 rounded-xl border border-indigo-100">
                    <p className="text-sm font-medium text-indigo-800 flex items-center gap-2">
                      <Store size={16} />
                      Commande multi-boutiques: {(viewingOrder as any).stores.map((s: any) => s.name).join(', ')}
                    </p>
                  </div>
                )}
                <h3 className="font-medium text-gray-900 mb-4">Articles commandés ({((viewingOrder as any).order_items || viewingOrder.items || []).length})</h3>
                <div className="space-y-3">
                  {((viewingOrder as any).order_items || []).length > 0 ? (
                    (viewingOrder as any).order_items.map((item: any) => {
                      const storeName = (viewingOrder as any).stores?.find((s: any) => s.id === item.store_id)?.name;
                      return (
                        <div
                          key={item.id}
                          onClick={(e) => handleProductClick(e, item.product_id || item.product?.id, item.product_slug || item.product?.slug)}
                          className="flex items-center gap-4 p-4 bg-gray-50 rounded-xl border border-gray-100 cursor-pointer hover:bg-gray-100 transition-colors"
                          title="Ouvrir dans un nouvel onglet"
                        >
                          <div className="w-16 h-16 bg-gray-200 rounded-lg overflow-hidden flex-shrink-0">
                            {getImageUrl(item) ? (
                              <img
                                src={getImageUrl(item)!}
                                alt={item.product_name || 'Produit'}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="h-full w-full flex items-center justify-center bg-gradient-to-br from-gray-100 to-gray-200">
                                <Package className="text-gray-400" size={24} />
                              </div>
                            )}
                          </div>
                          <div className="flex-1">
                            <div className="font-semibold text-gray-900 hover:text-indigo-600 transition-colors">{item.product_name || 'Produit'}</div>
                            <div className="text-sm text-gray-500">
                              Quantité: {item.quantity}
                              {storeName && <span className="ml-2 px-2 py-0.5 bg-indigo-100 text-indigo-700 rounded-full text-xs font-medium">{storeName}</span>}
                            </div>
                          </div>
                          <div className="text-right flex flex-col items-end gap-2">
                            <div>
                              <div className="text-sm text-gray-500">{formatPrice(item.unit_price)} × {item.quantity}</div>
                              <div className="font-bold text-green-600">{formatPrice(item.total_price)}</div>
                            </div>
                            {['pending', 'confirmed'].includes(viewingOrder.status) && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleProductUnavailable(item.product_id || item.product?.id);
                                }}
                                className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all flex items-center gap-1 border ${
                                  unavailableProductIds.includes(item.product_id || item.product?.id)
                                    ? 'bg-red-600 border-red-600 text-white shadow-sm'
                                    : 'bg-red-50 hover:bg-red-100 text-red-600 border-red-200'
                                }`}
                                title="Signaler en rupture de stock"
                              >
                                <AlertTriangle size={12} className={unavailableProductIds.includes(item.product_id || item.product?.id) ? 'text-white' : 'text-red-500'} />
                                {unavailableProductIds.includes(item.product_id || item.product?.id) ? 'À retirer' : 'Indisponible'}
                              </button>
                            )}
                          </div>
                        </div>
                      )
                    })
                  ) : (viewingOrder.items || []).length > 0 ? (
                    viewingOrder.items.map((item) => (
                      <div
                        key={item.id}
                        onClick={(e) => handleProductClick(e, (item as any).product_id || item.product?.id, (item as any).product_slug || item.product?.slug)}
                        className="flex items-center gap-4 p-4 bg-gray-50 rounded-xl border border-gray-100 cursor-pointer hover:bg-gray-100 transition-colors"
                        title="Ouvrir dans un nouvel onglet"
                      >
                        <div className="w-16 h-16 bg-gray-200 rounded-lg overflow-hidden flex-shrink-0">
                          {getImageUrl(item) ? (
                            <img
                              src={getImageUrl(item)!}
                              alt={item.product?.name || 'Produit'}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="h-full w-full flex items-center justify-center">
                              <Package className="text-gray-400" size={24} />
                            </div>
                          )}
                        </div>
                        <div className="flex-1">
                          <div className="font-semibold text-gray-900 hover:text-indigo-600 transition-colors">{item.product?.name || 'Produit'}</div>
                          <div className="text-sm text-gray-500">
                            Boutique: {item.product?.store?.name || '-'}
                          </div>
                        </div>
                        <div className="text-right flex flex-col items-end gap-2">
                          <div>
                            <div className="text-sm text-gray-500">x{item.quantity}</div>
                            <div className="font-bold text-green-600">{formatPrice(item.unit_price)}</div>
                          </div>
                          {['pending', 'confirmed'].includes(viewingOrder.status) && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleProductUnavailable((item as any).product_id || item.product?.id);
                              }}
                              className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all flex items-center gap-1 border ${
                                unavailableProductIds.includes((item as any).product_id || item.product?.id)
                                  ? 'bg-red-600 border-red-600 text-white shadow-sm'
                                  : 'bg-red-50 hover:bg-red-100 text-red-600 border-red-200'
                              }`}
                              title="Signaler en rupture de stock"
                            >
                              <AlertTriangle size={12} className={unavailableProductIds.includes((item as any).product_id || item.product?.id) ? 'text-white' : 'text-red-500'} />
                              {unavailableProductIds.includes((item as any).product_id || item.product?.id) ? 'À retirer' : 'Indisponible'}
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-8 text-gray-500">
                      <Package size={40} className="mx-auto mb-2 text-gray-300" />
                      <p>Aucun article trouvé</p>
                    </div>
                  )}
                </div>
                {/* Banner pour indisponibilités multiples */}
                {unavailableProductIds.length > 0 && (
                  <div className="mt-6 p-4 bg-red-50 rounded-xl border border-red-200 flex items-center justify-between animate-fade-in flex-shrink-0">
                    <div className="flex items-center gap-2.5 text-red-800 text-sm font-semibold">
                      <AlertTriangle size={18} className="text-red-600 animate-pulse" />
                      <span>{unavailableProductIds.length} produit(s) marqué(s) indisponible(s)</span>
                    </div>
                    <button
                      onClick={() => setIsConfirmUnavailableModalOpen(true)}
                      className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-lg shadow-sm transition-all hover:scale-105 active:scale-95"
                    >
                      Retirer et Notifier ({unavailableProductIds.length})
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="p-6 border-t border-gray-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex gap-2 flex-wrap">
                {(canManageOrders() || canCancelOrders()) && (
                  <button
                    onClick={() => {
                      setIsViewModalOpen(false)
                      handleStatusClick(viewingOrder)
                    }}
                    className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 flex items-center gap-2 text-sm"
                  >
                    <Edit size={16} />
                    Modifier le statut
                  </button>
                )}
                {canManageOrders() && (viewingOrder.status === 'pending' || viewingOrder.status === 'confirmed') && (
                  <button
                    onClick={() => {
                      setIsViewModalOpen(false)
                      handleEditOrder(viewingOrder)
                    }}
                    className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 flex items-center gap-2 text-sm"
                  >
                    <Package size={16} />
                    Modifier les articles
                  </button>
                )}
                {canManageOrders() && (
                  <button
                    onClick={() => {
                      setIsViewModalOpen(false)
                      handleTransferClick(viewingOrder)
                    }}
                    className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 flex items-center gap-2 text-sm"
                  >
                    <ArrowRightLeft size={16} />
                    Transférer
                  </button>
                )}
              </div>
              <button
                onClick={() => setIsViewModalOpen(false)}
                className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Update Status Modal */}
      {/* ─── STATUS PIPELINE MODAL ─── */}
      {isStatusModalOpen && orderToUpdate && (() => {
        const currentIdx = statusOrder.indexOf(orderToUpdate.status)
        const selectedIdx = statusOrder.indexOf(newStatus)

        return (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={() => setIsStatusModalOpen(false)}>
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg animate-in fade-in zoom-in duration-200" onClick={e => e.stopPropagation()}>
              {/* Header */}
              <div className="p-5 border-b border-gray-100 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-gray-900">Changer le statut</h2>
                  <p className="text-xs text-gray-400 mt-0.5">Commande #{orderToUpdate.id}</p>
                </div>
                <button onClick={() => setIsStatusModalOpen(false)} className="p-2 hover:bg-gray-100 rounded-xl transition-colors">
                  <X size={18} className="text-gray-400" />
                </button>
              </div>

              {/* Pipeline visuel */}
              <div className="p-5 space-y-2">
                {statusOrder.map((status, idx) => {
                  const cfg = statusConfig[status]
                  if (!cfg) return null
                  const Icon = cfg.icon
                  const isCurrentStatus = status === orderToUpdate.status
                  const isSelected = status === newStatus
                  const isPast = idx < currentIdx
                  const isDisabled = !canManageOrders() || (isPast && !isCurrentStatus)

                  return (
                    <button
                      key={status}
                      onClick={() => !isDisabled && setNewStatus(status)}
                      disabled={isDisabled}
                      className={`w-full flex items-center gap-4 p-3.5 rounded-xl border-2 transition-all duration-200 text-left group
                        ${isDisabled
                          ? 'opacity-35 cursor-not-allowed border-gray-100 bg-gray-50'
                          : isSelected
                            ? `${cfg.bg} ${cfg.ring} ring-2 shadow-sm scale-[1.02]`
                            : 'border-gray-100 hover:border-gray-200 hover:bg-gray-50'
                        }
                      `}
                    >
                      {/* Step indicator */}
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors
                        ${isDisabled ? 'bg-gray-100 text-gray-300' : isSelected ? cfg.bg + ' ' + cfg.color : 'bg-gray-100 text-gray-400 group-hover:bg-gray-200'}
                      `}>
                        <Icon size={20} />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className={`font-semibold text-sm ${isDisabled ? 'text-gray-300 line-through' : isSelected ? cfg.color : 'text-gray-700'}`}>
                          {cfg.label}
                        </div>
                        {isCurrentStatus && (
                          <span className="text-[10px] font-medium text-gray-400 uppercase tracking-wider">Statut actuel</span>
                        )}
                        {isDisabled && !isCurrentStatus && (
                          <span className="text-[10px] font-medium text-gray-300 uppercase tracking-wider">Étape passée</span>
                        )}
                      </div>

                      {/* Selection indicator */}
                      <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all
                        ${isDisabled ? 'border-gray-200 bg-gray-100' : isSelected ? 'border-current ' + cfg.color + ' bg-current' : 'border-gray-300'}
                      `}>
                        {isSelected && !isDisabled && (
                          <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                          </svg>
                        )}
                        {isDisabled && (
                          <svg className="w-3 h-3 text-gray-300" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                          </svg>
                        )}
                      </div>
                    </button>
                  )
                })}

                {/* Cancelled - separate */}
                {canCancelOrders() && (() => {
                  const cfg = statusConfig.cancelled
                  const Icon = cfg.icon
                  const isSelected = newStatus === 'cancelled'
                  return (
                    <button
                      onClick={() => setNewStatus('cancelled')}
                      className={`w-full flex items-center gap-4 p-3.5 rounded-xl border-2 transition-all duration-200 text-left group mt-3
                        ${isSelected
                          ? `${cfg.bg} ${cfg.ring} ring-2 shadow-sm`
                          : 'border-red-100 hover:border-red-200 hover:bg-red-50/50'
                        }
                      `}
                    >
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${isSelected ? 'bg-red-100 text-red-600' : 'bg-red-50 text-red-300'}`}>
                        <Icon size={20} />
                      </div>
                      <div className="flex-1">
                        <div className={`font-semibold text-sm ${isSelected ? 'text-red-700' : 'text-red-400'}`}>Annuler la commande</div>
                      </div>
                      <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${isSelected ? 'border-red-500 bg-red-500' : 'border-red-200'}`}>
                        {isSelected && (
                          <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                          </svg>
                        )}
                      </div>
                    </button>
                  )
                })()}
              </div>

              {/* Footer */}
              <div className="p-5 border-t border-gray-100 flex items-center justify-between">
                <div className="text-xs text-gray-400">
                  {newStatus !== orderToUpdate.status
                    ? <span className="flex items-center gap-1"><ArrowRightLeft size={12} /> {statusConfig[orderToUpdate.status]?.label} → <strong className={statusConfig[newStatus]?.color}>{statusConfig[newStatus]?.label}</strong></span>
                    : 'Sélectionnez un nouveau statut'
                  }
                </div>
                <button
                  onClick={handleUpdateStatus}
                  disabled={actionLoading || newStatus === orderToUpdate.status}
                  className="px-5 py-2.5 bg-gray-900 text-white rounded-xl text-sm font-bold hover:bg-black disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center gap-2"
                >
                  {actionLoading ? (
                    <><Loader2 className="animate-spin" size={14} /> Mise à jour...</>
                  ) : (
                    <><CheckCircle size={14} /> Confirmer</>
                  )}
                </button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* Transfer Order Modal */}
      {
        isTransferModalOpen && orderToTransfer && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl shadow-xl w-full max-w-md">
              <div className="p-6 border-b border-gray-200">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-orange-100 rounded-full flex items-center justify-center">
                    <ArrowRightLeft className="text-orange-600" size={20} />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-gray-900">Transférer la commande</h2>
                    <p className="text-sm text-gray-500">Commande #{orderToTransfer.id}</p>
                  </div>
                </div>
              </div>

              <div className="p-6">
                <div className="mb-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="text-yellow-600 flex-shrink-0 mt-0.5" size={18} />
                    <p className="text-sm text-yellow-800">
                      Le transfert de commande notifiera le client et la nouvelle boutique.
                      Cette action est irréversible.
                    </p>
                  </div>
                </div>

                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Boutique actuelle
                  </label>
                  <div className="flex items-center gap-2 p-3 bg-gray-50 rounded-lg">
                    <Store className="text-gray-400" size={18} />
                    <span className="text-gray-900">
                      {(orderToTransfer.items?.[0]?.product as any)?.store?.name || 'Non définie'}
                    </span>
                  </div>
                </div>

                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Nouvelle boutique <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={transferShopId || ''}
                    onChange={(e) => setTransferShopId(e.target.value ? parseInt(e.target.value) : null)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500"
                  >
                    <option value="">Sélectionner une boutique</option>
                    {shops
                      .filter(s => s.is_active)
                      .filter(s => {
                        // Exclude the current store from the list
                        const currentStoreId = orderToTransfer.items?.[0]?.product?.store?.id
                        return s.id !== currentStoreId
                      })
                      .map(shop => (
                        <option key={shop.id} value={shop.id}>{shop.name}</option>
                      ))}
                  </select>
                </div>

                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Raison du transfert <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    value={transferReason}
                    onChange={(e) => setTransferReason(e.target.value)}
                    rows={3}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500"
                    placeholder="Expliquez la raison du transfert au client..."
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Cette raison sera communiquée au client par email et SMS.
                  </p>
                </div>
              </div>

              <div className="p-6 border-t border-gray-200 flex items-center justify-end gap-3">
                <button
                  onClick={() => {
                    setIsTransferModalOpen(false)
                    setOrderToTransfer(null)
                    setTransferShopId(null)
                    setTransferReason('')
                  }}
                  className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                  disabled={actionLoading}
                >
                  Annuler
                </button>
                <button
                  onClick={handleTransferOrder}
                  disabled={actionLoading || !transferShopId || !transferReason.trim()}
                  className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 disabled:opacity-50 flex items-center gap-2"
                >
                  {actionLoading ? (
                    <>
                      <Loader2 className="animate-spin" size={16} />
                      Transfert...
                    </>
                  ) : (
                    <>
                      <ArrowRightLeft size={16} />
                      Transférer
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )
      }
      {/* Edit Order Items Modal */}
      {
        isEditModalOpen && editingOrder && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4 overflow-y-auto">
            <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl my-auto flex flex-col max-h-[95vh]">
              <div className="p-6 border-b border-gray-200 flex items-center justify-between flex-shrink-0">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                      <Package size={20} className="text-green-600" />
                      Modifier la commande #{(editingOrder as any).order_number || editingOrder.id}
                    </h2>
                    {(editingOrder as any).order_source === 'whatsapp' && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-green-500 text-white rounded-full text-sm font-bold shadow-sm">
                        📱 WhatsApp
                      </span>
                    )}
                    {(editingOrder as any).order_source === 'mobile' && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-500 text-white rounded-full text-sm font-bold shadow-sm">
                        📲 Application
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-gray-500 mt-1">
                    Modifiez les articles, quantités et infos client
                  </p>
                </div>
                <button onClick={() => setIsEditModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                  <X size={24} />
                </button>
              </div>
              <div className="p-6 space-y-5 overflow-y-auto flex-1">
                {/* Items */}
                <div>
                  <h3 className="font-semibold text-gray-900 mb-3">Articles ({editItems.length})</h3>
                  <div className="space-y-2">
                    {editItems.map((item, index) => {
                      const itemAny = item as any
                      const hasPromo = itemAny.promo_price && itemAny.base_price && itemAny.promo_price < itemAny.base_price
                      return (
                      <div key={`${item.product_id}-${index}`} className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl border border-gray-100">
                        <div className="w-12 h-12 bg-gray-200 rounded-lg overflow-hidden flex-shrink-0">
                          {item.product_image ? <img src={item.product_image} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center"><Package className="text-gray-400" size={16} /></div>}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-900 truncate">{item.product_name}</p>
                          <div className="flex items-center gap-2">
                            <p className={`text-xs font-semibold ${hasPromo ? 'text-red-500' : 'text-gray-700'}`}>
                              {item.unit_price.toLocaleString()} FCFA / unité
                            </p>
                            {hasPromo && (
                              <>
                                <p className="text-xs text-gray-400 line-through">{itemAny.base_price.toLocaleString()} FCFA</p>
                                <span className="text-[10px] bg-red-100 text-red-600 px-1.5 py-0.5 rounded font-bold">PROMO</span>
                              </>
                            )}
                          </div>
                          {hasPromo && itemAny.promo_end_date && (
                            <p className="text-[10px] text-orange-600 mt-0.5">⏰ Expire: {new Date(itemAny.promo_end_date).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <button onClick={() => handleEditQuantity(index, -1)} className="p-1.5 bg-white border border-gray-200 rounded-lg hover:bg-gray-100"><Minus size={14} /></button>
                          <span className="w-10 text-center font-bold text-sm">{item.quantity}</span>
                          <button onClick={() => handleEditQuantity(index, 1)} className="p-1.5 bg-white border border-gray-200 rounded-lg hover:bg-gray-100"><Plus size={14} /></button>
                        </div>
                        <div className="text-right flex-shrink-0 w-24">
                          <p className="text-sm font-bold">{(item.unit_price * item.quantity).toLocaleString()} FCFA</p>
                        </div>
                        <button onClick={() => handleEditRemoveItem(index)} className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg"><Trash2 size={16} /></button>
                      </div>
                    )
                    })}
                    {editItems.length === 0 && (
                      <div className="text-center py-8 text-gray-400">
                        <Package size={32} className="mx-auto mb-2" />
                        <p>Aucun article. Ajoutez des produits ci-dessous.</p>
                      </div>
                    )}
                  </div>
                </div>
                {/* Add product search */}
                <div className="bg-blue-50 rounded-xl p-4 border border-blue-100">
                  <h4 className="font-medium text-blue-900 mb-3 flex items-center gap-2"><Plus size={16} /> Ajouter un produit</h4>
                  <div className="flex gap-2">
                    <input type="text" value={addProductSearch} onChange={(e) => setAddProductSearch(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleSearchProduct()} placeholder="Rechercher un produit..." className="flex-1 px-3 py-2 border border-blue-200 rounded-lg text-sm" />
                    <button onClick={handleSearchProduct} disabled={addProductLoading} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1">
                      {addProductLoading ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />} Chercher
                    </button>
                  </div>
                  {addProductResults.length > 0 && (
                    <div className="mt-3 space-y-1 max-h-40 overflow-y-auto">
                      {addProductResults.map((product: any) => {
                        const price = product.is_on_sale && product.promo_price ? product.promo_price : product.base_price
                        return (
                          <button key={product.id} onClick={() => handleAddProduct(product)} className="w-full flex items-center gap-3 p-2 hover:bg-blue-100 rounded-lg text-left">
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-gray-900 truncate">{product.name}</p>
                              <p className="text-xs text-blue-600 font-bold">{parseFloat(price).toLocaleString()} FCFA</p>
                            </div>
                            <Plus size={18} className="text-blue-600" />
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
                {/* Delivery fee & notes */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Frais de livraison (FCFA)</label>
                    <input type="number" value={editDeliveryFee} onChange={(e) => setEditDeliveryFee(parseInt(e.target.value) || 0)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                    {editSubtotal >= 50000 && editDeliveryFee > 0 && (
                      <p className="text-xs text-emerald-600 mt-1 cursor-pointer hover:underline" onClick={() => setEditDeliveryFee(0)}>
                        ✅ Commande ≥ 50 000 FCFA — Cliquez pour livraison gratuite
                      </p>
                    )}
                    {editSubtotal >= 50000 && editDeliveryFee === 0 && (
                      <p className="text-xs text-emerald-600 mt-1 font-medium">\u2728 Livraison gratuite appliquée !</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Note</label>
                    <input type="text" value={editNotes} onChange={(e) => setEditNotes(e.target.value)} placeholder="Note..." className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                  </div>
                </div>
                {/* Shipping */}
                <div className="bg-orange-50 rounded-xl p-4 border border-orange-100">
                  <h4 className="font-medium text-orange-900 mb-3 flex items-center gap-2"><MapPin size={16} /> Informations client & livraison</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Nom complet</label>
                      <input type="text" value={editShippingName} onChange={(e) => setEditShippingName(e.target.value)} placeholder="Nom du client" className="w-full px-3 py-2 border border-orange-200 rounded-lg text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Téléphone 🇲🇱</label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-gray-500 select-none">+223</span>
                        <input
                          type="tel"
                          value={editShippingPhone.replace(/^\+?223/, '').replace(/(\d{2})(?=\d)/g, '$1 ').trim()}
                          onChange={(e) => {
                            const digits = e.target.value.replace(/[^0-9]/g, '').slice(0, 8)
                            setEditShippingPhone(digits.length > 0 ? `+223${digits}` : '')
                          }}
                          placeholder="70 00 00 00"
                          maxLength={11}
                          className="w-full pl-14 pr-3 py-2 border border-orange-200 rounded-lg text-sm"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Commune *</label>
                      <select
                        value={editShippingCommune}
                        onChange={(e) => {
                          setEditShippingCommune(e.target.value)
                          setEditShippingQuartier('') // Reset quartier when commune changes
                        }}
                        className="w-full px-3 py-2 border border-orange-200 rounded-lg text-sm bg-white"
                      >
                        <option value="">Sélectionnez une commune</option>
                        {Object.keys(BAMAKO_ZONES).map((commune) => (
                          <option key={commune} value={commune}>{commune}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Quartier *</label>
                      <select
                        value={editShippingQuartier}
                        onChange={(e) => setEditShippingQuartier(e.target.value)}
                        className="w-full px-3 py-2 border border-orange-200 rounded-lg text-sm bg-white"
                        disabled={!editShippingCommune}
                      >
                        <option value="">Sélectionnez un quartier</option>
                        {editShippingCommune && BAMAKO_ZONES[editShippingCommune]?.quartiers.map((quartier) => (
                          <option key={quartier} value={quartier}>{quartier}</option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-gray-600 mb-1">Détails adresse</label>
                      <input type="text" value={editShippingDetails} onChange={(e) => setEditShippingDetails(e.target.value)} placeholder="Rue, repère, indications..." className="w-full px-3 py-2 border border-orange-200 rounded-lg text-sm" />
                    </div>
                  </div>
                </div>
                {/* Totals */}
                <div className={`rounded-xl p-4 border ${editSubtotal >= 50000 && editDeliveryFee === 0 ? 'bg-gradient-to-r from-emerald-50 to-green-50 border-emerald-200' : 'bg-gradient-to-r from-green-50 to-emerald-50 border-green-200'}`}>
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm"><span className="text-gray-600">Sous-total</span><span className="font-medium">{editSubtotal.toLocaleString()} FCFA</span></div>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Livraison</span>
                      <span className={`font-medium ${editDeliveryFee === 0 ? 'text-emerald-600' : ''}`}>
                        {editDeliveryFee === 0 ? 'GRATUIT' : `${editDeliveryFee.toLocaleString()} FCFA`}
                      </span>
                    </div>
                    <div className="border-t border-green-200 pt-2 flex justify-between"><span className="font-bold text-green-900 text-lg">Total</span><span className="font-bold text-green-700 text-lg">{editTotal.toLocaleString()} FCFA</span></div>
                  </div>
                </div>
              </div>
              <div className="p-4 border-t border-gray-200 flex items-center justify-between bg-gray-50 rounded-b-xl flex-shrink-0">
                <button onClick={() => setIsEditModalOpen(false)} className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-white text-sm" disabled={editSaving}>Annuler</button>
                <button onClick={handleSaveEditOrder} disabled={editSaving || editItems.length === 0} className="px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 flex items-center gap-2 text-sm font-medium">
                  {editSaving ? (<><Loader2 className="animate-spin" size={16} />Enregistrement...</>) : (<><Save size={16} />Enregistrer</>)}
                </button>
              </div>
            </div>
          </div>
        )
      }

      {/* Confirmation Modal pour indisponibilités multiples */}
      {isConfirmUnavailableModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[110] p-4 animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 border border-gray-100 transform transition-all duration-300 scale-100">
            <div className="w-12 h-12 bg-red-50 rounded-xl flex items-center justify-center mb-4 text-red-600">
              <AlertTriangle size={24} className="animate-pulse" />
            </div>
            
            <h3 className="text-lg font-bold text-gray-900 mb-2">
              Confirmer les indisponibilités
            </h3>
            
            <p className="text-sm text-gray-600 mb-6 leading-relaxed">
              Vous allez retirer définitivement <strong className="text-red-600">{unavailableProductIds.length} article(s)</strong> de cette commande. Le montant total sera recalculé et le client recevra immédiatement un SMS de modification de commande.
            </p>
            
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setIsConfirmUnavailableModalOpen(false)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-medium text-sm transition-colors"
              >
                Annuler
              </button>
              <button
                onClick={handleConfirmMarkUnavailable}
                className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold text-sm transition-all shadow-md shadow-red-100"
              >
                Retirer et Notifier par SMS
              </button>
            </div>
          </div>
        </div>
      )}
    </div >
  )
}

export default SuperAdminOrdersPage
