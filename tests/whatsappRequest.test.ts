import { expect, test, vi } from 'vitest'
import { createWhatsAppRequest } from '@/lib/whatsappRequest'
import { ordersService } from '@/lib/api/ordersService'
import {
  useCartStore,
  getEffectivePrice,
  getRegularPrice,
  getVariantLabel,
  normalizeCartItems,
} from '@/stores/cartStore'

const validGuest = { customerName: 'Amadou Traoré', customerPhone: '+22370123456' }

test.each([0, -1, 1.5, 101, NaN, Infinity])('quantité %s refusée avant le réseau', async (quantity) => {
  await expect(createWhatsAppRequest([{ product_id: 1, quantity }], false, validGuest)).rejects.toThrow(/Panier invalide/)
  expect(fetch).not.toHaveBeenCalled()
})

test('panier vide ou dépassant 100 lignes refusé avant le réseau', async () => {
  await expect(createWhatsAppRequest([], true)).rejects.toThrow(/Panier invalide/)
  const tooMany = Array.from({ length: 101 }, (_, idx) => ({ product_id: idx + 1, quantity: 1 }))
  await expect(createWhatsAppRequest(tooMany, true)).rejects.toThrow(/Panier invalide/)
  expect(fetch).not.toHaveBeenCalled()
})

test('doublons produit/variante refusés avant le réseau', async () => {
  await expect(
    createWhatsAppRequest(
      [
        { product_id: 1, quantity: 1 },
        { product_id: 1, quantity: 2 },
      ],
      false,
      validGuest,
    ),
  ).rejects.toThrow(/en double/)

  await expect(
    createWhatsAppRequest(
      [
        { product_id: 1, variant_id: 9, quantity: 1 },
        { product_id: 1, variant_id: 9, quantity: 2 },
      ],
      true,
    ),
  ).rejects.toThrow(/en double/)

  expect(fetch).not.toHaveBeenCalled()
})

test('nom complet invité requis (1..200 caractères) et téléphone malien exigé avant réseau', async () => {
  await expect(
    createWhatsAppRequest([{ product_id: 1, quantity: 1 }], false, { customerName: '   ', customerPhone: '+22370123456' }),
  ).rejects.toThrow(/Nom complet requis/)

  await expect(
    createWhatsAppRequest([{ product_id: 1, quantity: 1 }], false, { customerName: 'A'.repeat(201), customerPhone: '+22370123456' }),
  ).rejects.toThrow(/Nom complet requis/)

  await expect(
    createWhatsAppRequest([{ product_id: 1, quantity: 1 }], false, { customerName: 'Amadou', customerPhone: '1234' }),
  ).rejects.toThrow(/Numéro de téléphone malien invalide/)

  expect(fetch).not.toHaveBeenCalled()
})

test('endpoint connecté conservé, order_source website envoyé et métadonnées serveur exploitées', async () => {
  const post = vi.mocked(fetch).mockResolvedValue(
    new Response(
      JSON.stringify({
        success: true,
        data: {
          id: 1,
          order_number: 'BM-101',
          subtotal: 50000,
          delivery_fee: 0,
          total_amount: 50000,
          checkout_kind: 'whatsapp_request',
          request_only: true,
          stock_reserved: false,
          whatsapp_sent: false,
          items: [{ product_id: 1, quantity: 1 }],
        },
      }),
      { status: 201 },
    ),
  )
  const receipt = await createWhatsAppRequest([{ product_id: 1, quantity: 1 }], true)
  expect(post.mock.calls[0][0]).toBe('http://127.0.0.1:3999/api/orders/whatsapp')
  expect(JSON.parse(String(post.mock.calls[0][1]?.body))).toMatchObject({
    order_source: 'website',
    items: [{ product_id: 1, quantity: 1 }],
  })
  expect(receipt.delivery).toBe(0)
  expect(receipt.checkoutKind).toBe('whatsapp_request')
  expect(receipt.requestOnly).toBe(true)
  expect(receipt.stockReserved).toBe(false)
  expect(receipt.whatsappSent).toBe(false)
})

test('les deux services transmettent explicitement zéro frais, order_source website et Idempotency-Key', async () => {
  const post = vi.mocked(fetch).mockImplementation(async () => new Response('{}', { status: 201 }))
  await ordersService.createWhatsAppOrder(
    { items: [{ product_id: 1, quantity: 1 }], delivery_fee: 0 },
    { idempotencyKey: 'idem-auth-1' },
  )
  await ordersService.createGuestWhatsAppOrder(
    {
      items: [{ product_id: 1, quantity: 1 }],
      customer_name: '  Amadou Traoré  ',
      customer_phone: '+22370123456',
      delivery_fee: 0,
    },
    { idempotencyKey: 'idem-guest-1' },
  )
  await ordersService.createOrder(
    {
      items: [{ product_id: 1, quantity: 1 }],
      shipping_address: {
        full_name: 'Amadou Traoré',
        phone: '+22370123456',
        commune: 'Commune III',
        quartier: 'Badalabougou',
        country: 'Mali',
      },
      payment_method: 'cash_on_delivery',
    },
    { idempotencyKey: 'idem-order-1' },
  )
  const bodies = post.mock.calls.map(([, options]) => JSON.parse(String(options?.body)))
  const headers = post.mock.calls.map(([, options]) => (options?.headers as Record<string, string>)['Idempotency-Key'])
  expect(bodies[0].delivery_fee).toBe(0)
  expect(bodies[1].delivery_fee).toBe(0)
  expect('delivery_fee' in bodies[2]).toBe(false)
  expect(bodies.map((b) => b.order_source)).toEqual(['website', 'website', 'website'])
  expect(bodies[1].customer_name).toBe('Amadou Traoré')
  expect(headers).toEqual(['idem-auth-1', 'idem-guest-1', 'idem-order-1'])
})

test('deux variantes restent distinctes dans le panier, le prix estimé et les actions', () => {
  useCartStore.setState({ items: [] })
  const product = {
    id: 1,
    base_price: '1000',
    promo_price: '800',
    variants: [
      { id: 8, product_id: 1, option_values: { Couleur: 'Noir' }, price_modifier: 500, stock: 4, is_active: true },
      { id: 9, product_id: 1, option_values: { Couleur: 'Or' }, price_modifier: 0, price: 2500, stock: 3, is_active: true },
    ],
  } as any

  expect(getEffectivePrice(product)).toBe(800)
  expect(getEffectivePrice(product, 8)).toBe(1300)
  expect(getRegularPrice(product, 8)).toBe(1500)
  expect(getEffectivePrice(product, 9)).toBe(2500)
  expect(getVariantLabel(product, 8)).toBe('Couleur: Noir')
  expect(getVariantLabel(product, 99)).toBe('Variante #99')

  useCartStore.getState().addItem(product, 1, 8)
  useCartStore.getState().addItem(product, 2, 9)
  // 1*1300 + 2*2500 = 6300
  expect(useCartStore.getState().getTotal()).toBe(6300)
  expect(useCartStore.getState().getItem(1, 8)?.quantity).toBe(1)
  expect(useCartStore.getState().getItem(1, 9)?.quantity).toBe(2)

  useCartStore.getState().updateQuantity(1, 3, 8)
  expect(useCartStore.getState().items.map((i) => i.quantity)).toEqual([3, 2])
  // 3*1300 + 2*2500 = 8900
  expect(useCartStore.getState().getTotal()).toBe(8900)

  useCartStore.getState().removeItem(1, 8)
  expect(useCartStore.getState().items.map((i) => i.variant_id)).toEqual([9])
})

test('compatibilité avec anciennes lignes localStorage sans variant_id et déduplication', () => {
  const product = { id: 5, name: 'Ancien produit', base_price: '1500' } as any
  const normalized = normalizeCartItems([
    { product, quantity: 1 },
    { product, quantity: 2, variant_id: null },
    { product, quantity: 1, variant_id: 0 },
    { product, quantity: 2, variant_id: 12 },
    { product, quantity: 3, variant_id: 12 },
    { product: null, quantity: 1 },
  ])
  expect(normalized).toHaveLength(2)
  expect(normalized[0]).toMatchObject({ product, quantity: 4 })
  expect('variant_id' in normalized[0]).toBe(false)
  expect(normalized[1]).toMatchObject({ product, quantity: 5, variant_id: 12 })

  useCartStore.setState({ items: normalized })
  useCartStore.getState().updateQuantity(5, 6)
  expect(useCartStore.getState().getItem(5)?.quantity).toBe(6)
  expect(useCartStore.getState().getItem(5, 12)?.quantity).toBe(5)
  useCartStore.getState().removeItem(5)
  expect(useCartStore.getState().items).toHaveLength(1)
  expect(useCartStore.getState().items[0].variant_id).toBe(12)
})
