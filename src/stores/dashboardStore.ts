import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface DashboardStats {
  totalUsers: number
  totalOrders: number
  totalShops: number
  totalProducts: number
  totalRevenue: number
  pendingOrders: number
  activeVendors: number
}

interface DashboardData {
  ownerId?: string | null
  stats: DashboardStats
  recentOrders: any[]
  lastUpdated: number
  isStale: boolean
}

interface DashboardStore {
  data: DashboardData | null
  loading: boolean
  error: string | null
  
  // Actions
  setData: (data: Partial<DashboardData>, ownerId?: string | null) => void
  setLoading: (loading: boolean) => void
  setError: (error: string | null) => void
  clearCache: () => void
  isDataStale: (ownerId?: string | null) => boolean
  updateStats: (stats: Partial<DashboardStats>, ownerId?: string | null) => void
  updateRecentOrders: (orders: any[], ownerId?: string | null) => void
}

const CACHE_DURATION = 5 * 60 * 1000 // 5 minutes

export const useDashboardStore = create<DashboardStore>()(
  persist(
    (set, get) => ({
      data: null,
      loading: false,
      error: null,

      setData: (newData, ownerId = null) => set((state) => ({
        data: {
          ownerId: ownerId ?? newData.ownerId ?? state.data?.ownerId ?? null,
          stats: newData.stats || state.data?.stats || {
            totalUsers: 0,
            totalOrders: 0,
            totalShops: 0,
            totalProducts: 0,
            totalRevenue: 0,
            pendingOrders: 0,
            activeVendors: 0
          },
          recentOrders: newData.recentOrders || state.data?.recentOrders || [],
          lastUpdated: Date.now(),
          isStale: false
        }
      })),

      setLoading: (loading) => set({ loading }),

      setError: (error) => set({ error }),

      clearCache: () => {
        set({ data: null, error: null, loading: false })
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem('dashboard-cache')
        }
      },

      isDataStale: (ownerId) => {
        const { data } = get()
        if (!data) return true
        if (ownerId && data.ownerId !== ownerId) return true
        return Date.now() - data.lastUpdated > CACHE_DURATION
      },

      updateStats: (newStats, ownerId) => set((state) => {
        if (!state.data) {
          return {
            data: {
              ownerId: ownerId ?? null,
              stats: {
                totalUsers: 0,
                totalOrders: 0,
                totalShops: 0,
                totalProducts: 0,
                totalRevenue: 0,
                pendingOrders: 0,
                activeVendors: 0,
                ...newStats
              },
              recentOrders: [],
              lastUpdated: Date.now(),
              isStale: false
            }
          }
        }
        return {
          data: {
            ...state.data,
            ownerId: ownerId ?? state.data.ownerId ?? null,
            stats: { ...state.data.stats, ...newStats },
            lastUpdated: Date.now(),
            isStale: false
          }
        }
      }),

      updateRecentOrders: (orders, ownerId) => set((state) => {
        if (!state.data) return state
        return {
          data: {
            ...state.data,
            ownerId: ownerId ?? state.data.ownerId ?? null,
            recentOrders: orders,
            lastUpdated: Date.now(),
            isStale: false
          }
        }
      })
    }),
    {
      name: 'dashboard-cache',
      partialize: (state) => ({
        data: state.data
      })
    }
  )
)
