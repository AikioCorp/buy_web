import { beforeEach, expect, test, vi } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { CartPage } from '@/pages/CartPage'
import { useCartStore } from '@/stores/cartStore'

const authState: { user: any; isAuthenticated: boolean } = { user: null, isAuthenticated: false }

vi.mock('@/store/authStore', () => ({
  useAuthStore: Object.assign(
    (selector?: (s: typeof authState) => unknown) => (selector ? selector(authState) : authState),
    { getState: () => authState },
  ),
}))
vi.mock('@/lib/analytics/tracker', () => ({ default: { whatsAppOrder: vi.fn() } }))
vi.mock('@/lib/api/personalizationService', () => ({
  personalizationService: {
    getFeed: vi.fn().mockResolvedValue({
      mode: 'cold_start',
      title: 'Complétez votre commande',
      section_order: [],
      items: [],
      fromFallback: false,
    }),
  },
}))
vi.mock('@/components/auth/PhoneLoginForm', () => ({ PhoneLoginForm: () => <div>Connexion téléphone</div> }))
vi.mock('@/components/auth/PhoneRegisterForm', () => ({ PhoneRegisterForm: () => <div>Inscription téléphone</div> }))
vi.mock('@/components/auth/SocialAuthButtons', () => ({ SocialAuthButtons: () => null }))
vi.mock('@/components/Toast', () => ({ useToast: () => ({ showToast: vi.fn() }) }))

const sampleProductWithVariants = {
  id: 1,
  name: 'Produit test',
  slug: 'produit-test',
  base_price: '2000',
  store: { id: 1, name: 'Boutique Test', slug: 'boutique-test' },
  variants: [
    { id: 8, product_id: 1, option_values: { Taille: 'M' }, price_modifier: 500, stock: 5, is_active: true },
    { id: 9, product_id: 1, option_values: { Taille: 'L' }, price_modifier: 300, stock: 5, is_active: true },
  ],
} as any

beforeEach(() => {
  authState.user = null
  authState.isAuthenticated = false
  useCartStore.setState({ items: [{ product: sampleProductWithVariants, quantity: 2 }] })
})

test('le panier ouvre une demande invitée avec nom complet et téléphone sans revenir à la connexion', () => {
  render(<MemoryRouter><CartPage /></MemoryRouter>)
  fireEvent.click(screen.getByRole('button', { name: 'Passer la commande' }))
  fireEvent.click(screen.getByRole('button', { name: /Continuer sans compte/ }))
  expect(screen.getByRole('textbox', { name: /Nom complet/ })).toBeTruthy()
  expect(screen.getByRole('textbox', { name: /Numéro de téléphone/ })).toBeTruthy()
  expect(screen.getAllByText(/stock non réservé/i).length).toBeGreaterThan(0)
})

const order = {
  id: 27,
  order_number: 'TEST-27',
  subtotal: '4600',
  delivery_fee: '0',
  total_amount: '4600',
  checkout_kind: 'whatsapp_request',
  request_only: true,
  stock_reserved: false,
  whatsapp_sent: false,
  items: [{ product_id: 1, product_name: 'Produit test', quantity: 2, variant_id: 9 }],
}

function openGuest(name = 'Amadou Traoré', phone = '70 12 34 56') {
  render(<MemoryRouter><CartPage /></MemoryRouter>)
  fireEvent.click(screen.getByRole('button', { name: 'Passer la commande' }))
  fireEvent.click(screen.getByRole('button', { name: /Continuer sans compte/ }))
  fireEvent.change(screen.getByRole('textbox', { name: /Nom complet/ }), { target: { value: name } })
  fireEvent.change(screen.getByRole('textbox', { name: /Numéro de téléphone/ }), { target: { value: phone } })
  return screen.getByRole('button', { name: 'Continuer' }).closest('form')!
}

test('parcours réel panier → nom + téléphone → service HTTP simulé → lien et montants serveur', async () => {
  useCartStore.setState({ items: [{ product: sampleProductWithVariants, quantity: 2, variant_id: 9 }] })
  const fetchMock = vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ success: true, data: order }), { status: 201 }))
  const open = vi.spyOn(window, 'open')
  fireEvent.submit(openGuest())
  const link = await screen.findByRole('link', { name: 'Ouvrir WhatsApp pour confirmer' })
  expect(fetchMock).toHaveBeenCalledTimes(1)
  const [url, options] = fetchMock.mock.calls[0]
  expect(url).toBe('http://127.0.0.1:3999/api/orders/whatsapp-guest')
  expect(JSON.parse(String(options?.body))).toMatchObject({
    customer_name: 'Amadou Traoré',
    customer_phone: '+22370123456',
    order_source: 'website',
    items: [{ product_id: 1, quantity: 2, variant_id: 9 }],
  })
  const decodedHref = decodeURIComponent(link.getAttribute('href')!)
  expect(decodedHref.replace(/\s/g, '')).toContain('4600')
  expect(decodedHref).toContain('variante 9')
  expect(decodedHref).toContain('Amadou Traoré')
  expect(screen.getByRole('status').textContent).toContain('Stock non réservé')
  expect(screen.getByRole('status').textContent).toContain('Aucun message WhatsApp envoyé')
  expect(useCartStore.getState().items).toHaveLength(1)
  expect(open).not.toHaveBeenCalled()
  expect((screen.getByRole('button', { name: 'Demander via WhatsApp' }) as HTMLButtonElement).disabled).toBe(true)
})

test('parcours WhatsApp authentifié depuis le panier envoie order_source website sans popup invité', async () => {
  authState.user = { id: 'user-1', email: 'client@buymore.ml', first_name: 'Fatoumata' }
  authState.isAuthenticated = true
  useCartStore.setState({ items: [{ product: sampleProductWithVariants, quantity: 2, variant_id: 9 }] })
  const fetchMock = vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ success: true, data: order }), { status: 201 }))
  const open = vi.spyOn(window, 'open')

  render(<MemoryRouter><CartPage /></MemoryRouter>)
  fireEvent.click(screen.getByRole('button', { name: 'Demander via WhatsApp' }))

  const link = await screen.findByRole('link', { name: 'Ouvrir WhatsApp pour confirmer' })
  expect(fetchMock).toHaveBeenCalledTimes(1)
  const [url, options] = fetchMock.mock.calls[0]
  expect(url).toBe('http://127.0.0.1:3999/api/orders/whatsapp')
  expect(JSON.parse(String(options?.body))).toMatchObject({
    order_source: 'website',
    items: [{ product_id: 1, quantity: 2, variant_id: 9 }],
  })
  expect(screen.queryByRole('textbox', { name: /Numéro de téléphone/ })).toBeNull()
  expect(screen.getByRole('status').textContent).toContain('Demande #TEST-27 enregistrée, à confirmer.')
  expect(screen.getByRole('status').textContent).toContain('Stock non réservé')
  expect(link.getAttribute('href')).toContain('https://wa.me/')
  expect(useCartStore.getState().items).toHaveLength(1)
  expect(open).not.toHaveBeenCalled()
})

test.each([400, 409, 500])('erreur HTTP %i visible, panier conservé, aucun lien WhatsApp', async (status) => {
  vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ message: 'Stock indisponible' }), { status }))
  const open = vi.spyOn(window, 'open')
  fireEvent.submit(openGuest())
  expect((await screen.findByRole('alert')).textContent).toContain('Stock indisponible')
  expect(useCartStore.getState().items).toHaveLength(1)
  expect(screen.queryByRole('link', { name: /Ouvrir WhatsApp/ })).toBeNull()
  expect(open).not.toHaveBeenCalled()
})

test('deux soumissions synchrones ne créent qu’une demande, réutilisent la même Idempotency-Key après erreur et renouvellent la clé si le panier change', async () => {
  let resolve!: (response: Response) => void
  const fetchMock = vi.mocked(fetch).mockImplementation(() => new Promise((r) => { resolve = r }))
  const form = openGuest()
  act(() => {
    fireEvent.submit(form)
    fireEvent.submit(form)
  })
  expect(fetchMock).toHaveBeenCalledTimes(1)
  const firstHeaders = fetchMock.mock.calls[0][1]?.headers as Record<string, string>
  const firstKey = firstHeaders['Idempotency-Key']
  expect(typeof firstKey).toBe('string')
  expect(firstKey.length).toBeGreaterThanOrEqual(8)

  await act(async () => {
    resolve(new Response(JSON.stringify({ message: 'Indisponible' }), { status: 409 }))
  })
  await screen.findByRole('alert')

  // Retry sur le même panier et le même contact : même clé d'idempotence
  fetchMock.mockRejectedValueOnce(new Error('Coupure réseau'))
  fireEvent.submit(form)
  await screen.findByRole('alert')
  expect(fetchMock).toHaveBeenCalledTimes(2)
  const retryHeaders = fetchMock.mock.calls[1][1]?.headers as Record<string, string>
  expect(retryHeaders['Idempotency-Key']).toBe(firstKey)

  // Changement du panier : nouvelle clé d'idempotence
  act(() => {
    useCartStore.getState().updateQuantity(1, 3)
  })
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ success: true, data: order }), { status: 201 }))
  fireEvent.submit(form)
  await screen.findByRole('link', { name: /Ouvrir WhatsApp/ })
  expect(fetchMock).toHaveBeenCalledTimes(3)
  const changedCartHeaders = fetchMock.mock.calls[2][1]?.headers as Record<string, string>
  expect(changedCartHeaders['Idempotency-Key']).toBeTruthy()
  expect(changedCartHeaders['Idempotency-Key']).not.toBe(firstKey)
})

test('nom complet manquant ne déclenche aucune requête', () => {
  const form = openGuest('   ', '70 12 34 56')
  fireEvent.submit(form)
  expect(screen.getByText(/Veuillez entrer votre nom complet/)).toBeTruthy()
  expect(fetch).not.toHaveBeenCalled()
})

test('téléphone invalide ne déclenche aucune requête', () => {
  const form = openGuest('Amadou Traoré', '12')
  fireEvent.submit(form)
  expect(screen.getByText(/Numéro de téléphone invalide/)).toBeTruthy()
  expect(fetch).not.toHaveBeenCalled()
})

test.each([null, { id: 27 }, { ...order, total_amount: null }])('confirmation incomplète ne produit pas de faux succès : %j', async (data) => {
  vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ success: true, data }), { status: 201 }))
  fireEvent.submit(openGuest())
  await screen.findByRole('alert')
  expect(screen.queryByRole('link', { name: /Ouvrir WhatsApp/ })).toBeNull()
  expect(useCartStore.getState().items).toHaveLength(1)
})

test('une panne réseau reste visible sans supprimer le panier', async () => {
  vi.mocked(fetch).mockRejectedValue(new Error('Réseau indisponible'))
  fireEvent.submit(openGuest())
  expect((await screen.findByRole('alert')).textContent).toContain('Réseau indisponible')
  expect(useCartStore.getState().items).toHaveLength(1)
})

test('le panier affiche le prix et libellé par variante et cible chaque variante séparément', () => {
  useCartStore.setState({
    items: [
      { product: sampleProductWithVariants, quantity: 1, variant_id: 8 },
      { product: sampleProductWithVariants, quantity: 2, variant_id: 9 },
    ],
  })

  render(<MemoryRouter><CartPage /></MemoryRouter>)
  expect(screen.getByText(/Taille: M/)).toBeTruthy()
  expect(screen.getByText(/Taille: L/)).toBeTruthy()
  // 2500*1 + 2300*2 = 7100 FCFA
  expect(document.body.textContent?.replace(/\s/g, '')).toContain('7100')

  const qtyM = screen.getByLabelText('Quantité de Produit test (Taille: M)')
  fireEvent.change(qtyM, { target: { value: '3' } })
  expect(useCartStore.getState().getItem(1, 8)?.quantity).toBe(3)
  expect(useCartStore.getState().getItem(1, 9)?.quantity).toBe(2)

  fireEvent.click(screen.getByLabelText('Retirer Produit test (Taille: M)'))
  expect(useCartStore.getState().items).toHaveLength(1)
  expect(useCartStore.getState().items[0].variant_id).toBe(9)
})
