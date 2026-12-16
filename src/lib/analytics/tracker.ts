/**
 * BuyMore Analytics Tracker
 * Unified tracking for BuyMore internal analytics and PostHog e-commerce funnel events.
 * Uses session-based tracking with batched event sending for minimal performance impact.
 */

import { capturePostHogEvent } from './posthog'
import {
    recordCategoryView,
    recordProductView,
    recordSearch,
} from './visitorSignals'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL && import.meta.env.VITE_API_BASE_URL.length > 0)
    ? import.meta.env.VITE_API_BASE_URL
    : ''

// === Session Management ===
const SESSION_KEY = 'bm_session_id'
const VISITOR_KEY = 'bm_visitor_id'
const SESSION_EXPIRY_KEY = 'bm_session_expiry'
const SESSION_DURATION = 30 * 60 * 1000 // 30 minutes

function generateId(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
    })
}

function safeGetStorage(key: string): string | null {
    try {
        return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null
    } catch {
        return null
    }
}

function safeSetStorage(key: string, value: string): void {
    try {
        if (typeof localStorage !== 'undefined') {
            localStorage.setItem(key, value)
        }
    } catch {
        // Ignore storage errors (private browsing, SSR)
    }
}

function getAuthenticatedUserId(): string | null {
    try {
        const authStorage = safeGetStorage('auth-storage')
        if (!authStorage) return null
        const parsed = JSON.parse(authStorage)
        const user = parsed?.state?.user
        const isAuthenticated = parsed?.state?.isAuthenticated
        if (!isAuthenticated || !user) return null
        return user.id?.toString() || null
    } catch {
        return null
    }
}

function getVisitorId(): string {
    const userId = getAuthenticatedUserId()
    if (userId) {
        return userId
    }

    let visitorId = safeGetStorage(VISITOR_KEY)
    if (!visitorId) {
        visitorId = generateId()
        safeSetStorage(VISITOR_KEY, visitorId)
    }
    return visitorId
}

function getSessionId(): string {
    const now = Date.now()
    const expiry = safeGetStorage(SESSION_EXPIRY_KEY)
    let sessionId = safeGetStorage(SESSION_KEY)

    if (!sessionId || !expiry || now > parseInt(expiry, 10)) {
        sessionId = generateId()
        safeSetStorage(SESSION_KEY, sessionId)
    }

    // Extend session on activity
    safeSetStorage(SESSION_EXPIRY_KEY, String(now + SESSION_DURATION))
    return sessionId
}

// === Event Types ===
export type AnalyticsEventType =
    | 'page_view'
    | 'product_view'
    | 'category_view'
    | 'product_add_to_cart'
    | 'product_remove_from_cart'
    | 'search'
    | 'order_created'
    | 'checkout_started'
    | 'whatsapp_order'

export interface AnalyticsEvent {
    event_type: AnalyticsEventType
    event_data: Record<string, any>
    visitor_id: string
    session_id: string
    page_url: string
    referrer: string
    user_agent: string
    screen_resolution: string
    timestamp: string
}

// === Event Queue & Batching ===
let eventQueue: AnalyticsEvent[] = []
let flushTimer: ReturnType<typeof setTimeout> | null = null
const BATCH_INTERVAL = 5000 // 5 seconds
const MAX_BATCH_SIZE = 20

function createEvent(type: AnalyticsEventType, data: Record<string, any> = {}): AnalyticsEvent {
    const userId = getAuthenticatedUserId()
    const hasWindow = typeof window !== 'undefined'
    const hasDocument = typeof document !== 'undefined'
    const hasNavigator = typeof navigator !== 'undefined'
    return {
        event_type: type,
        event_data: {
            ...data,
            ...(userId ? { user_id: userId } : {}),
        },
        visitor_id: getVisitorId(),
        session_id: getSessionId(),
        page_url: hasWindow ? window.location.pathname + window.location.search : '',
        referrer: hasDocument ? document.referrer : '',
        user_agent: hasNavigator ? navigator.userAgent : '',
        screen_resolution: hasWindow && window.screen ? `${window.screen.width}x${window.screen.height}` : '',
        timestamp: new Date().toISOString(),
    }
}

function scheduleFlush() {
    if (flushTimer) return
    flushTimer = setTimeout(() => {
        flushEvents()
        flushTimer = null
    }, BATCH_INTERVAL)
}

async function flushEvents() {
    if (eventQueue.length === 0) return

    const batch = eventQueue.splice(0, MAX_BATCH_SIZE)

    try {
        // Use sendBeacon for non-blocking sends (works even on page unload)
        const payload = JSON.stringify({ events: batch })
        const sent = typeof navigator !== 'undefined' && navigator.sendBeacon?.(
            `${API_BASE_URL}/api/analytics/track`,
            new Blob([payload], { type: 'application/json' })
        )

        // Fallback to fetch if sendBeacon fails or is unavailable
        if (!sent && typeof fetch !== 'undefined') {
            await fetch(`${API_BASE_URL}/api/analytics/track`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: payload,
                keepalive: true,
            })
        }
    } catch (error) {
        // Re-queue failed events (max 100 in queue to prevent memory issues)
        if (eventQueue.length < 100) {
            eventQueue.unshift(...batch)
        }
        console.debug('[Analytics] Flush failed, events re-queued:', error)
    }
}

// Flush on page unload
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    window.addEventListener('beforeunload', () => {
        flushEvents()
    })

    // Also flush on visibility change (tab switch)
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
            flushEvents()
        }
    })
}

// === Public API ===
export const analytics = {
    /**
     * Track a page view (PostHog $pageview is handled in usePageTracking)
     */
    pageView(pageName?: string) {
        const event = createEvent('page_view', {
            page_name: pageName || (typeof document !== 'undefined' ? document.title : ''),
            path: typeof window !== 'undefined' ? window.location.pathname : '',
        })
        eventQueue.push(event)
        scheduleFlush()
    },

    /**
     * Track a product view
     */
    productView(
        productId: number,
        productName: string,
        productSlug?: string,
        price?: number,
        categoryId?: number,
        extra?: { storeId?: number; categoryName?: string },
    ) {
        const payload = {
            product_id: productId,
            product_name: productName,
            product_slug: productSlug,
            price,
            category_id: categoryId,
            ...(extra?.storeId ? { store_id: extra.storeId } : {}),
            ...(extra?.categoryName ? { category_name: extra.categoryName } : {}),
        }
        eventQueue.push(createEvent('product_view', payload))
        scheduleFlush()
        recordProductView({
            product_id: productId,
            category_id: categoryId,
            category_name: extra?.categoryName,
            store_id: extra?.storeId,
        })
        capturePostHogEvent('product_viewed', {
            ...payload,
            currency: 'XOF',
        })
    },

    /**
     * Track a category browse view
     */
    categoryView(categorySlug: string, categoryName?: string, resultsCount?: number) {
        const slug = categorySlug.trim()
        if (!slug) return
        const payload = {
            category_slug: slug,
            ...(categoryName ? { category_name: categoryName } : {}),
            ...(typeof resultsCount === 'number' ? { results_count: resultsCount } : {}),
        }
        eventQueue.push(createEvent('category_view', payload))
        scheduleFlush()
        recordCategoryView(slug, categoryName)
        capturePostHogEvent('category_viewed', payload)
    },

    /**
     * Track adding a product to cart
     */
    addToCart(
        productId: number,
        productName: string,
        quantity: number,
        price: number,
        extra?: { categoryId?: number; storeId?: number; variantId?: number },
    ) {
        const payload = {
            product_id: productId,
            product_name: productName,
            quantity,
            price,
            ...(extra?.categoryId ? { category_id: extra.categoryId } : {}),
            ...(extra?.storeId ? { store_id: extra.storeId } : {}),
            ...(extra?.variantId ? { variant_id: extra.variantId } : {}),
        }
        eventQueue.push(createEvent('product_add_to_cart', payload))
        scheduleFlush()
        recordProductView({
            product_id: productId,
            category_id: extra?.categoryId,
            store_id: extra?.storeId,
        })
        capturePostHogEvent('added_to_cart', {
            ...payload,
            value: Math.round(price * quantity),
            currency: 'XOF',
        })
    },

    /**
     * Track removing a product from cart
     */
    removeFromCart(
        productId: number,
        productName: string,
        quantity: number,
        price: number,
        extra?: { categoryId?: number; storeId?: number; variantId?: number },
    ) {
        const payload = {
            product_id: productId,
            product_name: productName,
            quantity,
            price,
            ...(extra?.categoryId ? { category_id: extra.categoryId } : {}),
            ...(extra?.storeId ? { store_id: extra.storeId } : {}),
            ...(extra?.variantId ? { variant_id: extra.variantId } : {}),
        }
        eventQueue.push(createEvent('product_remove_from_cart', payload))
        scheduleFlush()
        capturePostHogEvent('removed_from_cart', {
            ...payload,
            value: Math.round(price * quantity),
            currency: 'XOF',
        })
    },

    /**
     * Track a search query
     */
    search(query: string, resultsCount?: number, categorySlug?: string) {
        const trimmed = query.trim()
        if (!trimmed) return
        const payload = {
            query: trimmed,
            ...(typeof resultsCount === 'number' ? { results_count: resultsCount } : {}),
            ...(categorySlug ? { category_slug: categorySlug } : {}),
        }
        eventQueue.push(createEvent('search', payload))
        scheduleFlush()
        recordSearch(trimmed, categorySlug)
        capturePostHogEvent('search_performed', payload)
    },

    /**
     * Track an order creation
     */
    orderCreated(
        orderId: number,
        total: number,
        itemsCount: number,
        source: string = 'website',
        extra?: { orderNumber?: string; paymentMethod?: string },
    ) {
        const payload = {
            order_id: orderId,
            total,
            items_count: itemsCount,
            source,
            ...(extra?.orderNumber ? { order_number: extra.orderNumber } : {}),
            ...(extra?.paymentMethod ? { payment_method: extra.paymentMethod } : {}),
        }
        eventQueue.push(createEvent('order_created', payload))
        scheduleFlush()
        capturePostHogEvent('order_created', {
            ...payload,
            value: total,
            currency: 'XOF',
        })
    },

    /**
     * Track a WhatsApp order request
     */
    whatsAppOrder(
        productIds: number[],
        total: number,
        extra?: { reference?: string; itemsCount?: number; authenticated?: boolean },
    ) {
        const payload = {
            product_ids: productIds,
            total,
            ...(extra?.reference ? { reference: extra.reference } : {}),
            ...(typeof extra?.itemsCount === 'number' ? { items_count: extra.itemsCount } : {}),
            ...(typeof extra?.authenticated === 'boolean' ? { authenticated: extra.authenticated } : {}),
        }
        eventQueue.push(createEvent('whatsapp_order', payload))
        scheduleFlush()
        capturePostHogEvent('whatsapp_order_submitted', {
            ...payload,
            value: total,
            currency: 'XOF',
        })
    },

    /**
     * Track checkout started
     */
    checkoutStarted(
        itemsCount: number,
        total: number,
        extra?: { productIds?: number[]; categoryIds?: number[] },
    ) {
        const payload = {
            items_count: itemsCount,
            total,
            ...(extra?.productIds?.length ? { product_ids: extra.productIds } : {}),
            ...(extra?.categoryIds?.length ? { category_ids: extra.categoryIds } : {}),
        }
        eventQueue.push(createEvent('checkout_started', payload))
        scheduleFlush()
        capturePostHogEvent('checkout_started', {
            ...payload,
            value: total,
            currency: 'XOF',
        })
    },

    /**
     * Track user login in PostHog
     */
    userLoggedIn(method: 'email' | 'phone' | 'oauth', role?: string | null) {
        capturePostHogEvent('user_logged_in', {
            method,
            role: role || 'client',
        })
    },

    /**
     * Track user registration in PostHog
     */
    userSignedUp(method: 'email' | 'phone' | 'oauth', role?: string | null, requiresOtp?: boolean) {
        capturePostHogEvent('user_signed_up', {
            method,
            role: role || 'client',
            ...(typeof requiresOtp === 'boolean' ? { requires_otp: requiresOtp } : {}),
        })
    },

    /**
     * Get visitor ID for reference
     */
    getVisitorId,

    /**
     * Get session ID for reference
     */
    getSessionId,

    /**
     * Force flush all pending events
     */
    flush: flushEvents,
}

export default analytics
