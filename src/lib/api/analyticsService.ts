import { apiClient } from './apiClient'

export type AnalyticsPeriod = 'week' | 'month' | 'year'

export interface PostHogAdminReport {
  configured: boolean
  period: AnalyticsPeriod
  rangeDays: number
  updatedAt?: string
  missing?: string[]
  dashboardUrl?: string
  kpis?: { uniqueVisitors: number; pageViews: number; productViews: number; addToCart: number; checkoutStarted: number; orders: number; whatsappOrders: number; searches: number }
  funnel?: Array<{ step: string; count: number; rate: number }>
  daily?: Array<{ date: string; visitors: number; pageViews: number; productViews: number }>
  topProducts?: Array<{ productId: string; name: string; views: number; uniqueViewers: number }>
  topSearches?: Array<{ query: string; count: number }>
}

export interface AnalyticsTotals {
  totalUsers: number
  totalOrders: number
  totalShops: number
  totalProducts: number
  totalRevenue: number
  newsletterSubscribers: number
  pendingOrders: number
  confirmedOrders: number
  processingOrders: number
  shippedOrders: number
  deliveredOrders: number
  cancelledOrders: number
}

export interface AnalyticsGrowth {
  revenueChange: number | null
  ordersChange: number | null
  usersChange: number | null
  shopsChange: number | null
  productsChange: number | null
}

export interface AnalyticsSeriesPoint {
  label: string
  revenue: number
  orders: number
  users: number
}

export interface AnalyticsTopShop {
  id: number | string
  name: string
  revenue: number
  orders: number
}

export interface AnalyticsTopProduct {
  id: number | string
  name: string
  quantitySold: number
  revenue: number
}

export interface AnalyticsRecentOrder {
  id: number | string
  order_number?: string
  total_amount: number
  status: string
  created_at: string
  customer_name?: string
}

export interface AdminAnalyticsSummary {
  period: AnalyticsPeriod
  totals: AnalyticsTotals
  growth: AnalyticsGrowth
  series: AnalyticsSeriesPoint[]
  topShops: AnalyticsTopShop[]
  topProducts: AnalyticsTopProduct[]
  recentOrders: AnalyticsRecentOrder[]
}

const DEFAULT_TOTALS: AnalyticsTotals = {
  totalUsers: 0,
  totalOrders: 0,
  totalShops: 0,
  totalProducts: 0,
  totalRevenue: 0,
  newsletterSubscribers: 0,
  pendingOrders: 0,
  confirmedOrders: 0,
  processingOrders: 0,
  shippedOrders: 0,
  deliveredOrders: 0,
  cancelledOrders: 0,
}

const DEFAULT_GROWTH: AnalyticsGrowth = {
  revenueChange: null,
  ordersChange: null,
  usersChange: null,
  shopsChange: null,
  productsChange: null,
}

class AnalyticsService {
  async getPostHogReport(period: AnalyticsPeriod, refresh = false): Promise<PostHogAdminReport> {
    const response = await apiClient.get<any>(`/api/admin/analytics/posthog?period=${encodeURIComponent(period)}${refresh ? '&refresh=true' : ''}`)
    if (response.error) throw new Error(response.error)
    const data = response.data?.data ?? response.data
    if (!data || typeof data.configured !== 'boolean') throw new Error('Réponse PostHog invalide')
    return data
  }
  async getAdminSummary(period: AnalyticsPeriod = 'month'): Promise<AdminAnalyticsSummary> {
    const response = await apiClient.get<any>(
      `/api/admin/analytics/summary?period=${encodeURIComponent(period)}`
    )

    if (response.error) {
      throw new Error(response.error)
    }

    const raw = response.data?.data ?? response.data
    if (!raw || typeof raw !== 'object') {
      throw new Error('Réponse analytique invalide du serveur')
    }

    return {
      period: raw.period || period,
      totals: {
        ...DEFAULT_TOTALS,
        ...(raw.totals || {}),
      },
      growth: {
        ...DEFAULT_GROWTH,
        ...(raw.growth || {}),
      },
      series: Array.isArray(raw.series) ? raw.series : [],
      topShops: Array.isArray(raw.topShops) ? raw.topShops : [],
      topProducts: Array.isArray(raw.topProducts) ? raw.topProducts : [],
      recentOrders: Array.isArray(raw.recentOrders) ? raw.recentOrders : [],
    }
  }
}

export const analyticsService = new AnalyticsService()
