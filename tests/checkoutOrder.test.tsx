import { beforeEach, expect, test, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { CheckoutPage } from '@/pages/CheckoutPage'
import { useCartStore } from '@/stores/cartStore'

const orderCreatedMock = vi.fn()
const checkoutStartedMock = vi.fn()

const authState = {
  user: {
    id: 'user-42',
    username: 'amadou',
    email: 'amadou@buymore.ml',
    first_name: 'Amadou',
    last_name: 'Traoré',
    phone: '+22370123456',
  },
  isAuthenticated: true,
}

vi.mock('@/store/authStore', () => ({
  useAuthStore: Object.assign(
    (selector?: (s: typeof authState) => unknown) => (selector ? selector(authState) : authState),
    { getState: () => authState },
  ),
}))

vi.mock('@/store/shippingStore', () => ({
  useShippingStore: () => ({
    savedAddress: {
      full_name: 'Amadou Traoré',
      phone: '+22370123456',
      email: 'amadou@buymore.ml',
      commune: 'Commune V',
      quartier: 'Badalabougou',
      address_details: 'Près de la pharmacie',
      country: 'Mali',
    },
    saveAddress: vi.fn(),
  }),
}))

vi.mock('@/lib/analytics/tracker', () => ({
  default: {
    checkoutStarted: (...args: unknown[]) => checkoutStartedMock(...args),
    orderCreated: (...args: unknown[]) => orderCreatedMock(...args),
  },
}))

const productWithVariant = {
  id: 10,
  name: 'Boubou Brodé',
  slug: 'boubou-brode',
  base_price: '10000',
  store: { id: 1, name: 'Atelier Mali', slug: 'atelier-mali' },
  variants: [
    { id: 15, product_id: 10, option_values: { Taille: 'L' }, price_modifier: 2000, stock: 5, is_active: true },
  ],
} as any

beforeEach(() => {
  window.scrollTo = vi.fn()
  orderCreatedMock.mockReset()
  checkoutStartedMock.mockReset()
  useCartStore.setState({
    items: [{ product: productWithVariant, quantity: 1, variant_id: 15 }],
  })
})

async function advanceToConfirmationStep() {
  render(
    <MemoryRouter initialEntries={['/checkout']}>
      <CheckoutPage />
    </MemoryRouter>,
  )

  await waitFor(() => {
    expect(screen.queryByText(/Chargement de vos adresses/)).toBeNull()
  })

  // Décocher la sauvegarde adresse pour isoler POST /api/orders
  const saveCheckbox = screen.getByRole('checkbox')
  if ((saveCheckbox as HTMLInputElement).checked) {
    fireEvent.click(saveCheckbox)
  }

  fireEvent.click(screen.getByRole('button', { name: 'Continuer vers le paiement' }))
  fireEvent.click(screen.getByRole('button', { name: 'Vérifier la commande' }))
  await screen.findByRole('button', { name: 'Confirmer la commande' })
}

test('CheckoutPage n’envoie pas delivery_fee, ne journalise aucune PII, utilise total_amount serveur et garde une Idempotency-Key stable sur retry', async () => {
  let orderAttempts = 0
  const orderCalls: Array<{ url: string; body: any; headers: Record<string, string> }> = []

  vi.mocked(fetch).mockImplementation(async (input, init) => {
    const url = String(input)
    if (url.endsWith('/api/customers/profile')) {
      return new Response(
        JSON.stringify({ first_name: 'Amadou', last_name: 'Traoré', phone: '+22370123456', email: 'amadou@buymore.ml' }),
        { status: 200 },
      )
    }
    if (url.endsWith('/api/customers/addresses')) {
      return new Response(JSON.stringify([]), { status: 200 })
    }
    if (url.endsWith('/api/coupons/suggest')) {
      return new Response(JSON.stringify({ data: [] }), { status: 200 })
    }
    if (url.endsWith('/api/orders')) {
      orderAttempts += 1
      orderCalls.push({
        url,
        body: JSON.parse(String(init?.body || '{}')),
        headers: (init?.headers as Record<string, string>) || {},
      })
      if (orderAttempts === 1) {
        throw new Error('Panne réseau temporaire')
      }
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            id: 88,
            order_number: 'BM-88',
            subtotal: '12000',
            delivery_fee: '3500',
            total_amount: '15500',
          },
        }),
        { status: 201 },
      )
    }
    throw new Error(`URL inattendue: ${url}`)
  })

  const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
  const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

  await advanceToConfirmationStep()

  // Tentative 1 : erreur réseau
  fireEvent.click(screen.getByRole('button', { name: 'Confirmer la commande' }))
  await screen.findByText('Panne réseau temporaire')
  expect(orderCalls).toHaveLength(1)
  const firstKey = orderCalls[0].headers['Idempotency-Key']
  expect(firstKey).toBeTruthy()

  // Tentative 2 : retry sur même panier / formulaire => même Idempotency-Key
  fireEvent.click(screen.getByRole('button', { name: 'Confirmer la commande' }))
  await screen.findByText('Commande confirmée !')

  expect(orderCalls).toHaveLength(2)
  expect(orderCalls[1].headers['Idempotency-Key']).toBe(firstKey)

  // Payload sans delivery_fee client et avec order_source: 'website'
  expect('delivery_fee' in orderCalls[1].body).toBe(false)
  expect(orderCalls[1].body.order_source).toBe('website')
  expect(orderCalls[1].body.items).toEqual([{ product_id: 10, variant_id: 15, quantity: 1 }])

  // Aucune PII journalisée en console
  expect(consoleLogSpy).not.toHaveBeenCalled()
  const loggedText = [...consoleLogSpy.mock.calls, ...consoleErrorSpy.mock.calls].flat().map(String).join(' ')
  expect(loggedText).not.toContain('Amadou Traoré')
  expect(loggedText).not.toContain('+22370123456')
  expect(loggedText).not.toContain('amadou@buymore.ml')

  // Suivi analytique et écran de confirmation utilisent le total serveur (15 500) et non le total client (13 000)
  expect(orderCreatedMock).toHaveBeenCalledWith(88, 15500, 1, 'website')
  expect(screen.getByText('#BM-88')).toBeTruthy()
  expect(document.body.textContent?.replace(/\s/g, '')).toContain('15500')
})

test('CheckoutPage génère une nouvelle Idempotency-Key lorsque le panier change après une erreur', async () => {
  const keys: string[] = []

  vi.mocked(fetch).mockImplementation(async (input, init) => {
    const url = String(input)
    if (url.endsWith('/api/customers/profile')) {
      return new Response(
        JSON.stringify({ first_name: 'Amadou', last_name: 'Traoré', phone: '+22370123456', email: 'amadou@buymore.ml' }),
        { status: 200 },
      )
    }
    if (url.endsWith('/api/customers/addresses')) {
      return new Response(JSON.stringify([]), { status: 200 })
    }
    if (url.endsWith('/api/coupons/suggest')) {
      return new Response(JSON.stringify({ data: [] }), { status: 200 })
    }
    if (url.endsWith('/api/orders')) {
      keys.push(((init?.headers as Record<string, string>) || {})['Idempotency-Key'])
      if (keys.length === 1) {
        return new Response(JSON.stringify({ message: 'Erreur temporaire' }), { status: 503 })
      }
      return new Response(
        JSON.stringify({ success: true, data: { id: 99, order_number: 'BM-99', total_amount: '24000' } }),
        { status: 201 },
      )
    }
    throw new Error(`URL inattendue: ${url}`)
  })

  await advanceToConfirmationStep()

  // Tentative 1 (quantité 1) -> erreur 503
  fireEvent.click(screen.getByRole('button', { name: 'Confirmer la commande' }))
  await screen.findByText('Erreur temporaire')
  expect(keys).toHaveLength(1)

  // Modification du panier (quantité 2) -> nouvelle Idempotency-Key
  act(() => {
    useCartStore.getState().updateQuantity(10, 2, 15)
  })
  fireEvent.click(screen.getByRole('button', { name: 'Confirmer la commande' }))
  await screen.findByText('Commande confirmée !')

  expect(keys).toHaveLength(2)
  expect(keys[0]).toBeTruthy()
  expect(keys[1]).toBeTruthy()
  expect(keys[1]).not.toBe(keys[0])
})

test('CheckoutPage mobile_money ne recrée pas de 2e commande si l’initialisation du paiement échoue puis est relancée', async () => {
  const orderCalls: any[] = []
  const paymentCalls: any[] = []

  vi.mocked(fetch).mockImplementation(async (input, init) => {
    const url = String(input)
    if (url.endsWith('/api/customers/profile')) {
      return new Response(
        JSON.stringify({ first_name: 'Amadou', last_name: 'Traoré', phone: '+22370123456', email: 'amadou@buymore.ml' }),
        { status: 200 },
      )
    }
    if (url.endsWith('/api/customers/addresses')) {
      return new Response(JSON.stringify([]), { status: 200 })
    }
    if (url.endsWith('/api/coupons/suggest')) {
      return new Response(JSON.stringify({ data: [] }), { status: 200 })
    }
    if (url.endsWith('/api/orders')) {
      orderCalls.push({
        body: JSON.parse(String(init?.body || '{}')),
        headers: (init?.headers as Record<string, string>) || {},
      })
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            id: 777,
            order_number: 'BM-777',
            subtotal: '12000',
            delivery_fee: '3500',
            total_amount: '15500',
          },
        }),
        { status: 201 },
      )
    }
    if (url.endsWith('/api/payments/intouch/initiate')) {
      paymentCalls.push(JSON.parse(String(init?.body || '{}')))
      if (paymentCalls.length === 1) {
        return new Response(JSON.stringify({ message: 'Passerelle InTouch indisponible' }), { status: 503 })
      }
      return new Response(
        JSON.stringify({
          success: true,
          transaction_id: 5001,
          payment_url: '#intouch-redirect',
        }),
        { status: 200 },
      )
    }
    throw new Error(`URL inattendue: ${url}`)
  })

  render(
    <MemoryRouter initialEntries={['/checkout']}>
      <CheckoutPage />
    </MemoryRouter>,
  )

  await waitFor(() => {
    expect(screen.queryByText(/Chargement de vos adresses/)).toBeNull()
  })

  const saveCheckbox = screen.getByRole('checkbox')
  if ((saveCheckbox as HTMLInputElement).checked) {
    fireEvent.click(saveCheckbox)
  }

  fireEvent.click(screen.getByRole('button', { name: 'Continuer vers le paiement' }))
  fireEvent.click(screen.getByRole('radio', { name: /Mobile Money/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Vérifier la commande' }))
  await screen.findByRole('button', { name: 'Confirmer la commande' })

  // Tentative 1 : création commande OK (777), mais échec init paiement InTouch
  fireEvent.click(screen.getByRole('button', { name: 'Confirmer la commande' }))
  await screen.findByText('Passerelle InTouch indisponible')

  expect(orderCalls).toHaveLength(1)
  expect(paymentCalls).toHaveLength(1)
  expect(paymentCalls[0].order_id).toBe(777)

  // Le montant serveur (15 500) et le statut de commande déjà créée sont affichés
  expect(screen.getByText(/Commande #BM-777 déjà enregistrée/)).toBeTruthy()
  expect(document.body.textContent?.replace(/\s/g, '')).toContain('15500')

  // Tentative 2 sur le même panier/formulaire : relance du paiement SANS rappeler POST /api/orders
  fireEvent.click(screen.getByRole('button', { name: 'Relancer le paiement' }))
  await waitFor(() => {
    expect(paymentCalls).toHaveLength(2)
  })

  expect(orderCalls).toHaveLength(1)
  expect(paymentCalls[1].order_id).toBe(777)
  expect(orderCreatedMock).toHaveBeenCalledTimes(1)
  expect(orderCreatedMock).toHaveBeenCalledWith(777, 15500, 1, 'website')
  expect(sessionStorage.getItem('pending_payment_order')).toBe('777')
  expect(sessionStorage.getItem('pending_payment_tx')).toBe('5001')
})
