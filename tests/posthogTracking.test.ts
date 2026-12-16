import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  __resetPostHogInitForTests,
  buildPostHogPersonProperties,
  identifyPostHogUser,
  resetPostHog,
  resolvePostHogScriptSrc,
} from '@/lib/analytics/posthog'
import analytics from '@/lib/analytics/tracker'
import { useCartStore } from '@/stores/cartStore'
import { useAuthStore } from '@/stores/authStore'
import { authService } from '@/lib/api'

describe('PostHog US analytics & e-commerce funnel', () => {
  const captureMock = vi.fn()
  const identifyMock = vi.fn()
  const resetMock = vi.fn()
  const initMock = vi.fn()

  beforeEach(() => {
    vi.stubEnv('VITE_POSTHOG_KEY', 'phc_test_project_key')
    vi.stubEnv('VITE_POSTHOG_HOST', '/ingest')
    __resetPostHogInitForTests()
    captureMock.mockReset()
    identifyMock.mockReset()
    resetMock.mockReset()
    initMock.mockReset()
    window.posthog = {
      __SV: 1,
      init: initMock,
      capture: captureMock,
      identify: identifyMock,
      reset: resetMock,
    }
    useCartStore.setState({ items: [] })
    useAuthStore.setState({ user: null, isAuthenticated: false, role: null, isLoading: false, error: null })
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    delete window.posthog
  })

  it('résout correctement array.js pour le relais /ingest et le host US direct', () => {
    expect(resolvePostHogScriptSrc('/ingest')).toBe('/ingest/static/array.js')
    expect(resolvePostHogScriptSrc('/ingest/')).toBe('/ingest/static/array.js')
    expect(resolvePostHogScriptSrc('https://us.i.posthog.com')).toBe('https://us-assets.i.posthog.com/static/array.js')
  })

  it('filtre les faux emails @phone.buymore.ml dans les propriétés profil', () => {
    const props = buildPostHogPersonProperties(
      {
        id: 'u-1',
        email: '70123456@phone.buymore.ml',
        username: 'amadou',
        first_name: 'Amadou',
        last_name: 'Traoré',
        is_seller: false,
      },
      'client',
    )
    expect(props.email).toBeUndefined()
    expect(props.role).toBe('client')
    expect(props.name).toBe('Amadou Traoré')
    expect(props.username).toBe('amadou')
  })

  it('envoie les événements clés du tunnel (produit, catégorie, recherche, checkout, commande, WhatsApp)', () => {
    analytics.productView(42, 'iPhone 15', 'iphone-15', 450000, 3, { storeId: 7, categoryName: 'Smartphones' })
    analytics.categoryView('electronique', 'Électronique', 24)
    analytics.search('iphone', 5, 'electronique')
    analytics.checkoutStarted(2, 900000, { productIds: [42], categoryIds: [3] })
    analytics.orderCreated(572, 901000, 2, 'website', { orderNumber: 'BM-572', paymentMethod: 'mobile_money' })
    analytics.whatsAppOrder([42], 450000, { reference: 'BM-WA-1', itemsCount: 1, authenticated: false })

    const capturedEvents = captureMock.mock.calls.map(([name, props]) => ({ name, props }))
    expect(capturedEvents.map((e) => e.name)).toEqual([
      'product_viewed',
      'category_viewed',
      'search_performed',
      'checkout_started',
      'order_created',
      'whatsapp_order_submitted',
    ])
    expect(capturedEvents[0].props).toMatchObject({
      product_id: 42,
      category_id: 3,
      store_id: 7,
      currency: 'XOF',
    })
    expect(capturedEvents[4].props).toMatchObject({
      order_id: 572,
      order_number: 'BM-572',
      payment_method: 'mobile_money',
      value: 901000,
      currency: 'XOF',
    })
    expect(capturedEvents[5].props).toMatchObject({
      reference: 'BM-WA-1',
      authenticated: false,
      value: 450000,
    })
  })

  it('capture added_to_cart et removed_from_cart depuis cartStore', () => {
    const product: any = {
      id: 101,
      name: 'Casque Bluetooth',
      base_price: '25000',
      stock: 10,
      is_active: true,
      category_id: 4,
      store_id: 9,
    }

    useCartStore.getState().addItem(product, 2)
    expect(captureMock).toHaveBeenCalledWith(
      'added_to_cart',
      expect.objectContaining({
        product_id: 101,
        quantity: 2,
        price: 25000,
        value: 50000,
        category_id: 4,
        store_id: 9,
        currency: 'XOF',
      }),
    )

    useCartStore.getState().removeItem(101)
    expect(captureMock).toHaveBeenCalledWith(
      'removed_from_cart',
      expect.objectContaining({
        product_id: 101,
        quantity: 2,
        value: 50000,
        currency: 'XOF',
      }),
    )
  })

  it('identifie le compte à la connexion et réinitialise PostHog à la déconnexion', async () => {
    vi.spyOn(authService, 'login').mockResolvedValue({
      status: 200,
      data: {
        token: 'jwt-token',
        user: {
          id: 'user-99',
          email: 'client@buymore.ml',
          username: 'salika',
          first_name: 'Salika',
          is_seller: false,
        },
      },
    } as any)
    vi.spyOn(authService, 'logout').mockResolvedValue(undefined as any)

    const ok = await useAuthStore.getState().login('client@buymore.ml', 'secret', 'email')
    expect(ok).toBe(true)
    expect(identifyMock).toHaveBeenCalledWith(
      'user-99',
      expect.objectContaining({ email: 'client@buymore.ml', role: 'client' }),
    )
    expect(captureMock).toHaveBeenCalledWith('user_logged_in', { method: 'email', role: 'client' })

    await useAuthStore.getState().logout()
    expect(resetMock).toHaveBeenCalledTimes(1)

    // Sanity check direct helpers
    identifyPostHogUser('user-100', { role: 'vendor' })
    resetPostHog()
    expect(identifyMock).toHaveBeenCalledWith('user-100', { role: 'vendor' })
    expect(resetMock).toHaveBeenCalledTimes(2)
  })
})
