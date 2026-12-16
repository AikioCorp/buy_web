import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { analytics } from '../lib/analytics/tracker'
import {
    buildPostHogPersonProperties,
    capturePostHogPageView,
    identifyPostHogUser,
    resetPostHog,
} from '../lib/analytics/posthog'
import { useAuthStore } from '../stores/authStore'

/**
 * Hook that automatically tracks page views on navigation changes.
 * Place this once in your App component.
 */
export function usePageTracking() {
    const location = useLocation()

    useEffect(() => {
        analytics.pageView()
        capturePostHogPageView(location.pathname + location.search)
    }, [location.pathname, location.search])
}

/**
 * Hook that syncs authenticated user identity with PostHog.
 * Identifies once per user ID and resets when signing out.
 */
export function useAuthTracking() {
    const user = useAuthStore((state) => state.user)
    const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
    const role = useAuthStore((state) => state.role)
    const lastIdentifiedRef = useRef<string | null>(null)

    useEffect(() => {
        if (isAuthenticated && user?.id) {
            const distinctId = String(user.id)
            if (lastIdentifiedRef.current !== distinctId) {
                identifyPostHogUser(distinctId, buildPostHogPersonProperties(user, role))
                lastIdentifiedRef.current = distinctId
            }
        } else if (!isAuthenticated && lastIdentifiedRef.current !== null) {
            resetPostHog()
            lastIdentifiedRef.current = null
        }
    }, [isAuthenticated, user, role])
}

/**
 * Hook to track a specific product view.
 * Use in ProductDetailPage.
 */
export function useProductTracking(product: {
    id: number
    name: string
    slug?: string
    base_price?: string | number
    category_id?: number
    store_id?: number
    shop_id?: number
    shop?: { id?: number }
    category?: { id?: number; name?: string }
} | null) {
    useEffect(() => {
        if (product) {
            const categoryId = product.category_id ?? product.category?.id
            const storeId = product.store_id ?? product.shop_id ?? product.shop?.id
            analytics.productView(
                product.id,
                product.name,
                product.slug,
                typeof product.base_price === 'string' ? parseFloat(product.base_price) : product.base_price,
                categoryId,
                {
                    storeId,
                    categoryName: product.category?.name,
                },
            )
        }
    }, [product?.id])
}
