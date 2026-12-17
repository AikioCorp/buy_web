import { useCallback, useEffect } from 'react'
import { useDashboardStore } from '../stores/dashboardStore'
import { useAuthStore } from '../stores/authStore'
import { usersService } from '../lib/api/usersService'
import { ordersService } from '../lib/api/ordersService'
import { shopsService } from '../lib/api/shopsService'
import { productsService } from '../lib/api/productsService'

// Déduplication en vol par compte pour éviter les rafales d'appels en double sur mobile
let inFlightDashboardFetch: { ownerId: string | null; promise: Promise<void> } | null = null

/**
 * Extraire les données d'une réponse API normalisée
 */
const extractData = (res: any) => {
  if (!res?.data) return { list: [], count: 0, raw: null }
  const raw = res.data
  const inner = raw?.data || raw
  if (Array.isArray(inner)) {
    return { list: inner, count: inner.length, raw: inner }
  }
  const list = inner.results || []
  const count = typeof inner.count === 'number' ? inner.count : list.length
  return { list, count, raw: inner }
}

const fetchDashboardSnapshot = async () => {
  // Requêtes légères en parallèle : volumes réduits pour navigateur mobile
  // - users: pageSize=1 (utilise counts globaux renvoyés par /api/admin/users)
  // - orders: page_size=10 (seules les 10 dernières commandes sont affichées)
  // - pending orders: page_size=1 (seul le count est utile)
  // - shops: page_size=1 (seul le count / counts est utile)
  // - products: page_size=1 + light=true (évite de charger 20+ fiches complètes avec médias/variantes)
  const [usersRes, ordersRes, pendingRes, shopsRes, productsRes] = await Promise.allSettled([
    usersService.getAllUsers({ page: 1, pageSize: 1 }),
    ordersService.getAllOrdersAdmin({ page: 1, page_size: 10 }),
    ordersService.getAllOrdersAdmin({ page: 1, page_size: 1, status: 'pending' as any }),
    shopsService.getAllShopsAdmin({ page: 1, page_size: 1 }),
    productsService.getAllProductsAdmin({ page: 1, page_size: 1, light: true }),
  ])

  let totalUsers = 0, totalOrders = 0, totalShops = 0, totalProducts = 0
  let totalRevenue = 0, pendingOrders = 0, activeVendors = 0
  let recentOrders: any[] = []

  if (usersRes.status === 'fulfilled') {
    const { list, count, raw } = extractData(usersRes.value)
    totalUsers = raw?.counts?.total ?? count
    activeVendors = raw?.counts?.vendors ?? list.filter((u: any) => u.is_seller && u.is_active !== false).length
  }

  if (ordersRes.status === 'fulfilled') {
    const { list, count, raw } = extractData(ordersRes.value)
    totalOrders = count
    totalRevenue = list.reduce((sum: number, o: any) => {
      const amt = parseFloat(o.total_amount || '0')
      return sum + (isNaN(amt) ? 0 : amt)
    }, 0)
    recentOrders = list.slice(0, 10)
    if (typeof raw?.status_counts?.pending === 'number') {
      pendingOrders = raw.status_counts.pending
    }
  }

  if (pendingRes.status === 'fulfilled') {
    const { list, count } = extractData(pendingRes.value)
    pendingOrders = count > 0 ? count : list.length
  }

  if (shopsRes.status === 'fulfilled') {
    const { count, raw } = extractData(shopsRes.value)
    totalShops = raw?.counts?.total ?? count
  }

  if (productsRes.status === 'fulfilled') {
    const { count } = extractData(productsRes.value)
    totalProducts = count
  }

  return {
    stats: { totalUsers, totalOrders, totalShops, totalProducts, totalRevenue, pendingOrders, activeVendors },
    recentOrders,
  }
}

/**
 * Hook optimisé pour charger et cacher les données du dashboard Admin & SuperAdmin.
 * Cache isolé par compte (ownerId), dédupliqué en vol et allégé pour navigateur mobile.
 */
export const useDashboardCache = () => {
  const { user } = useAuthStore()
  const accountId = user?.id == null ? null : String(user.id)
  const {
    data,
    loading,
    error,
    setData,
    setLoading,
    setError,
    clearCache,
    isDataStale,
  } = useDashboardStore()

  // Ne jamais exposer le cache d'un autre compte
  const scopedData = data && (!accountId || data.ownerId === accountId) ? data : null

  const loadDashboardData = useCallback(async (forceRefresh = false) => {
    if (!forceRefresh && scopedData && !isDataStale(accountId)) {
      return
    }

    if (!forceRefresh && inFlightDashboardFetch && inFlightDashboardFetch.ownerId === accountId) {
      return inFlightDashboardFetch.promise
    }

    const requestOwnerId = accountId
    let task!: Promise<void>
    task = (async () => {
      try {
        setLoading(true)
        setError(null)
        const snapshot = await fetchDashboardSnapshot()
        const currentUserId = useAuthStore.getState().user?.id
        const currentAccountId = currentUserId == null ? null : String(currentUserId)
        if (currentAccountId === requestOwnerId) {
          setData(snapshot, requestOwnerId)
        }
      } catch (err) {
        console.error('❌ Erreur chargement dashboard:', err)
        setError('Erreur lors du chargement des données')
      } finally {
        setLoading(false)
        if (inFlightDashboardFetch?.promise === task) {
          inFlightDashboardFetch = null
        }
      }
    })()

    inFlightDashboardFetch = { ownerId: requestOwnerId, promise: task }
    return task
  }, [accountId, scopedData, isDataStale, setData, setLoading, setError])

  // Rafraîchissement rapide (sans afficher le skeleton)
  const refreshStats = useCallback(async () => {
    const requestOwnerId = accountId
    try {
      const snapshot = await fetchDashboardSnapshot()
      const currentUserId = useAuthStore.getState().user?.id
      const currentAccountId = currentUserId == null ? null : String(currentUserId)
      if (currentAccountId === requestOwnerId) {
        setData(snapshot, requestOwnerId)
      }
    } catch (err) {
      console.error('❌ Erreur refresh stats:', err)
    }
  }, [accountId, setData])

  // Chargement auto au montage ou au changement de compte
  useEffect(() => {
    if (!scopedData || isDataStale(accountId)) {
      loadDashboardData()
    }
  }, [accountId])

  return {
    data: scopedData,
    loading,
    error,
    loadDashboardData,
    refreshStats,
    clearCache,
    isDataStale: isDataStale(accountId),
  }
}
