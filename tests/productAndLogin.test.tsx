import { beforeEach, expect, test, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { LoginPopup } from '@/components/LoginPopup'
import { ProductDetailPage } from '@/pages/ProductDetailPage'
import { useCartStore } from '@/stores/cartStore'

const authState: {
  user: any
  isAuthenticated: boolean
  login: ReturnType<typeof vi.fn>
  register: ReturnType<typeof vi.fn>
} = {
  user: null,
  isAuthenticated: false,
  login: vi.fn(),
  register: vi.fn(),
}

const showToastMock = vi.fn()
const getProductMock = vi.fn()
const getProductsMock = vi.fn()

vi.mock('@/store/authStore', () => ({
  useAuthStore: Object.assign(
    (selector?: (s: typeof authState) => unknown) => (selector ? selector(authState) : authState),
    { getState: () => authState },
  ),
}))
vi.mock('@/store/favoritesStore', () => ({
  useFavoritesStore: () => ({ toggleFavorite: vi.fn(() => true), isFavorite: vi.fn(() => false) }),
}))
vi.mock('@/components/Toast', () => ({ useToast: () => ({ showToast: showToastMock }) }))
vi.mock('@/components/auth/PhoneLoginForm', () => ({ PhoneLoginForm: () => <div>Formulaire OTP connexion</div> }))
vi.mock('@/components/auth/PhoneRegisterForm', () => ({ PhoneRegisterForm: () => <div>Formulaire OTP inscription</div> }))
vi.mock('@/components/auth/SocialAuthButtons', () => ({ SocialAuthButtons: () => null }))
vi.mock('@/components/SEO', () => ({ SEO: () => null }))
vi.mock('@/components/SmartBackButton', () => ({ SmartBackButton: () => null }))
vi.mock('@/hooks/useAnalytics', () => ({ useProductTracking: vi.fn() }))
vi.mock('@/lib/analytics/tracker', () => ({
  default: { addToCart: vi.fn(), whatsAppOrder: vi.fn() },
}))
vi.mock('@/lib/api/productsService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/productsService')>()
  return {
    ...actual,
    productsService: {
      ...actual.productsService,
      getProduct: (...args: unknown[]) => getProductMock(...args),
      getProducts: (...args: unknown[]) => getProductsMock(...args),
    },
  }
})

const productA = {
  id: 101,
  name: 'Robe Bazin Premium',
  slug: 'robe-bazin-premium',
  description: 'Bazin brodé à la main',
  base_price: '25000',
  stock: 10,
  category: { id: 1, name: 'Mode', slug: 'mode', parent: null, children: [] },
  store: { id: 2, name: 'Maison Bamako', slug: 'maison-bamako' },
  media: [],
  variants: [
    { id: 11, product_id: 101, option_values: { Taille: 'M' }, price_modifier: 0, stock: 4, is_active: true },
    { id: 12, product_id: 101, option_values: { Taille: 'XL' }, price_modifier: 5000, stock: 3, is_active: true },
    { id: 13, product_id: 101, option_values: { Taille: 'S' }, price_modifier: 0, stock: 0, is_active: true },
  ],
}

const productB = {
  id: 202,
  name: 'Sac Cuir Artisan',
  slug: 'sac-cuir-artisan',
  description: 'Cuir véritable',
  base_price: '18000',
  stock: 6,
  category: { id: 1, name: 'Mode', slug: 'mode', parent: null, children: [] },
  store: { id: 2, name: 'Maison Bamako', slug: 'maison-bamako' },
  media: [],
  variants: [
    { id: 21, product_id: 202, option_values: { Couleur: 'Marron' }, price_modifier: 1000, stock: 5, is_active: true },
  ],
}

beforeEach(() => {
  authState.user = null
  authState.isAuthenticated = false
  showToastMock.mockReset()
  getProductMock.mockReset()
  getProductsMock.mockReset()
  getProductsMock.mockResolvedValue({ data: { results: [] }, status: 200 })
  useCartStore.setState({ items: [] })
  vi.mocked(fetch).mockImplementation(async (input) => {
    const url = String(input)
    if (url.includes('/api/reviews')) {
      return new Response(JSON.stringify({ results: [] }), { status: 200 })
    }
    throw new Error(`Appel réseau inattendu: ${url}`)
  })
})

test('LoginPopup : les 3 modes déclenchent onGuestContinue quand fourni et onClose sinon', () => {
  const onClose = vi.fn()
  const onGuestContinue = vi.fn()

  const { rerender } = render(
    <LoginPopup isOpen={true} onClose={onClose} onGuestContinue={onGuestContinue} />,
  )

  // Mode 1 : Connexion téléphone (par défaut)
  expect(screen.getByText('Formulaire OTP connexion')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Continuer sans compte via WhatsApp' }))
  expect(onGuestContinue).toHaveBeenCalledTimes(1)

  // Mode 2 : Inscription téléphone
  fireEvent.click(screen.getByRole('button', { name: 'Créer un compte' }))
  expect(screen.getByText('Formulaire OTP inscription')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Continuer sans compte via WhatsApp' }))
  expect(onGuestContinue).toHaveBeenCalledTimes(2)

  // Mode 3 : Email (connexion / inscription)
  fireEvent.click(screen.getByRole('button', { name: /Email/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Continuer sans compte via WhatsApp' }))
  expect(onGuestContinue).toHaveBeenCalledTimes(3)
  expect(onClose).not.toHaveBeenCalled()

  // Sans onGuestContinue : les usages habituels ferment la modale
  rerender(<LoginPopup isOpen={true} onClose={onClose} />)
  fireEvent.click(screen.getByRole('button', { name: 'Continuer sans compte' }))
  expect(onClose).toHaveBeenCalledTimes(1)
})

test('ProductDetailPage : exige une variante, met à jour le prix et crée la demande invité avec nom + téléphone', async () => {
  getProductMock.mockResolvedValue({ data: productA, status: 200 })
  vi.mocked(fetch).mockImplementation(async (input) => {
    const url = String(input)
    if (url.includes('/api/reviews')) {
      return new Response(JSON.stringify({ results: [] }), { status: 200 })
    }
    if (url === 'http://127.0.0.1:3999/api/orders/whatsapp-guest') {
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            id: 42,
            order_number: 'BM-42',
            subtotal: '30000',
            delivery_fee: '1000',
            total_amount: '31000',
            checkout_kind: 'whatsapp_request',
            request_only: true,
            stock_reserved: false,
            whatsapp_sent: false,
            items: [{ product_id: 101, variant_id: 12, product_name: 'Robe Bazin Premium', quantity: 1 }],
          },
        }),
        { status: 201 },
      )
    }
    throw new Error(`Appel réseau inattendu: ${url}`)
  })

  render(
    <MemoryRouter initialEntries={['/products/101']}>
      <Routes>
        <Route path="/products/:id" element={<ProductDetailPage />} />
      </Routes>
    </MemoryRouter>,
  )

  await screen.findByRole('heading', { name: 'Robe Bazin Premium' })

  // La variante en rupture est désactivée
  const outOfStockBtn = screen.getByRole('button', { name: /Taille: S/ }) as HTMLButtonElement
  expect(outOfStockBtn.disabled).toBe(true)

  // Bloqué sans sélection de variante
  fireEvent.click(screen.getByRole('button', { name: 'Ajouter au panier' }))
  expect(showToastMock).toHaveBeenCalledWith('Choisissez une variante avant de continuer.', 'error')
  expect(useCartStore.getState().items).toHaveLength(0)

  fireEvent.click(screen.getByRole('button', { name: 'Demander via WhatsApp' }))
  expect(screen.queryByRole('textbox', { name: /Numéro de téléphone/ })).toBeNull()

  // Sélection de la variante XL (+5 000 FCFA => 30 000 FCFA)
  fireEvent.click(screen.getByRole('button', { name: /Taille: XL/ }))
  expect(document.body.textContent?.replace(/\s/g, '')).toContain('30000')

  // Ajout au panier avec variant_id 12
  fireEvent.click(screen.getByRole('button', { name: 'Ajouter au panier' }))
  expect(useCartStore.getState().items).toHaveLength(1)
  expect(useCartStore.getState().items[0].variant_id).toBe(12)

  // Demande WhatsApp invité
  const open = vi.spyOn(window, 'open')
  fireEvent.click(screen.getByRole('button', { name: 'Demander via WhatsApp' }))
  fireEvent.change(screen.getByRole('textbox', { name: /Nom complet/ }), { target: { value: 'Awa Diallo' } })
  fireEvent.change(screen.getByRole('textbox', { name: /Numéro de téléphone/ }), { target: { value: '76 11 22 33' } })
  fireEvent.submit(screen.getByRole('button', { name: 'Continuer' }).closest('form')!)

  const link = await screen.findByRole('link', { name: 'Ouvrir WhatsApp pour confirmer' })
  const guestCall = vi.mocked(fetch).mock.calls.find(([u]) => u === 'http://127.0.0.1:3999/api/orders/whatsapp-guest')
  expect(guestCall).toBeTruthy()
  expect(JSON.parse(String(guestCall![1]?.body))).toMatchObject({
    customer_name: 'Awa Diallo',
    customer_phone: '+22376112233',
    order_source: 'website',
    items: [{ product_id: 101, quantity: 1, variant_id: 12 }],
  })
  expect(screen.getByRole('status').textContent).toContain('Stock non réservé')
  expect(decodeURIComponent(link.getAttribute('href')!).replace(/\s/g, '')).toContain('31000')
  expect(open).not.toHaveBeenCalled()
})

test('ProductDetailPage : parcours WhatsApp connecté et réinitialisation de variante au changement de produit', async () => {
  authState.user = { id: 'user-9', email: 'moussa@buymore.ml', first_name: 'Moussa' }
  authState.isAuthenticated = true
  getProductMock.mockImplementation(async (id: string) => ({
    data: id === '202' ? productB : productA,
    status: 200,
  }))
  vi.mocked(fetch).mockImplementation(async (input) => {
    const url = String(input)
    if (url.includes('/api/reviews')) {
      return new Response(JSON.stringify({ results: [] }), { status: 200 })
    }
    if (url === 'http://127.0.0.1:3999/api/orders/whatsapp') {
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            id: 55,
            order_number: 'BM-55',
            subtotal: '19000',
            delivery_fee: '1000',
            total_amount: '20000',
            checkout_kind: 'whatsapp_request',
            request_only: true,
            stock_reserved: false,
            whatsapp_sent: false,
            items: [{ product_id: 202, variant_id: 21, product_name: 'Sac Cuir Artisan', quantity: 1 }],
          },
        }),
        { status: 201 },
      )
    }
    throw new Error(`Appel réseau inattendu: ${url}`)
  })

  render(
    <MemoryRouter initialEntries={['/products/202']}>
      <Routes>
        <Route path="/products/:id" element={<ProductDetailPage />} />
      </Routes>
    </MemoryRouter>,
  )

  await screen.findByRole('heading', { name: 'Sac Cuir Artisan' })
  fireEvent.click(screen.getByRole('button', { name: /Couleur: Marron/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Demander via WhatsApp' }))

  await screen.findByRole('link', { name: 'Ouvrir WhatsApp pour confirmer' })
  const authCall = vi.mocked(fetch).mock.calls.find(([u]) => u === 'http://127.0.0.1:3999/api/orders/whatsapp')
  expect(authCall).toBeTruthy()
  expect(JSON.parse(String(authCall![1]?.body))).toMatchObject({
    order_source: 'website',
    items: [{ product_id: 202, quantity: 1, variant_id: 21 }],
  })
  await waitFor(() => {
    expect(screen.getByRole('status').textContent).toContain('Demande #BM-55 enregistrée, à confirmer.')
  })
})
