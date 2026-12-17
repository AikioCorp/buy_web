import { beforeEach, describe, expect, test, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import HomepageManagementPage from '@/pages/dashboard/admin/HomepageManagementPage'
import { useAuthStore } from '@/stores/authStore'
import type { FeaturedProduct, HeroSlider, PromoBanner } from '@/lib/api/homepageService'

const showToastMock = vi.fn()
const getSlidersMock = vi.fn()
const getBannersMock = vi.fn()
const getFeaturedProductsMock = vi.fn()
const addFeaturedProductMock = vi.fn()
const removeFeaturedProductMock = vi.fn()
const reorderFeaturedProductsMock = vi.fn()
const createSliderMock = vi.fn()
const updateSliderMock = vi.fn()
const createBannerMock = vi.fn()
const updateBannerMock = vi.fn()
const getProductsMock = vi.fn()

vi.mock('@/components/Toast', () => ({
  useToast: () => ({ showToast: showToastMock }),
}))

vi.mock('@/lib/api/homepageService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/homepageService')>()
  return {
    ...actual,
    homepageService: {
      ...actual.homepageService,
      getSliders: (...args: unknown[]) => getSlidersMock(...args),
      getBanners: (...args: unknown[]) => getBannersMock(...args),
      getFeaturedProducts: (...args: unknown[]) => getFeaturedProductsMock(...args),
      addFeaturedProduct: (...args: unknown[]) => addFeaturedProductMock(...args),
      removeFeaturedProduct: (...args: unknown[]) => removeFeaturedProductMock(...args),
      reorderFeaturedProducts: (...args: unknown[]) => reorderFeaturedProductsMock(...args),
      createSlider: (...args: unknown[]) => createSliderMock(...args),
      updateSlider: (...args: unknown[]) => updateSliderMock(...args),
      createBanner: (...args: unknown[]) => createBannerMock(...args),
      updateBanner: (...args: unknown[]) => updateBannerMock(...args),
    },
  }
})

vi.mock('@/lib/api/productsService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/productsService')>()
  return {
    ...actual,
    productsService: {
      ...actual.productsService,
      getProducts: (...args: unknown[]) => getProductsMock(...args),
    },
  }
})

const mockSliders: HeroSlider[] = [
  {
    id: 1,
    title: 'Promo Hiver',
    subtitle: 'Offres spéciales',
    bg_color: 'from-purple-600 to-pink-600',
    image_url: 'https://example.com/slider.jpg',
    cta_text: 'Découvrir',
    cta_link: '/shops',
    position: 1,
    is_active: true,
  },
]

const mockBanners: PromoBanner[] = [
  {
    id: 10,
    title: 'Bannière Flash',
    subtitle: 'Jusqu\'à -30%',
    discount: '-30%',
    bg_color: 'from-blue-600 to-indigo-700',
    image_url: 'https://example.com/banner.jpg',
    link: '/',
    position: 1,
    is_active: true,
  },
]

const mockProducts = [
  {
    id: 101,
    name: 'Coffret Cadeau Noël',
    slug: 'coffret-cadeau-noel',
    base_price: '15000',
    stock: 12,
    media: [{ id: 1, image_url: 'https://example.com/coffret.jpg' }],
  },
  {
    id: 102,
    name: 'Montre Dorée Prestige',
    slug: 'montre-doree-prestige',
    base_price: '28000',
    stock: 5,
    media: [{ id: 2, image_url: 'https://example.com/montre.jpg' }],
  },
]

describe('HomepageManagementPage - Produits Vedettes sans rechargement global', () => {
  beforeEach(() => {
    useAuthStore.setState({ role: 'super_admin', user: { id: 'admin-1', permissions: [] } as any, isAuthenticated: true })
    showToastMock.mockReset()
    getSlidersMock.mockReset().mockResolvedValue({ data: mockSliders })
    getBannersMock.mockReset().mockResolvedValue({ data: mockBanners })
    getFeaturedProductsMock.mockReset().mockResolvedValue({ data: [] as FeaturedProduct[] })
    addFeaturedProductMock.mockReset()
    removeFeaturedProductMock.mockReset().mockResolvedValue({})
    reorderFeaturedProductsMock.mockReset().mockResolvedValue({})
    createSliderMock.mockReset()
    updateSliderMock.mockReset()
    createBannerMock.mockReset()
    updateBannerMock.mockReset()
    getProductsMock.mockReset().mockResolvedValue({ data: { results: mockProducts } })
  })

  test('ajoute un produit dans Spécial Noël immédiatement sans masquer la page ni recharger les listes', async () => {
    addFeaturedProductMock.mockResolvedValue({
      data: {
        id: 501,
        product_id: 101,
        section: 'noel',
        position: 1,
        is_active: true,
      },
    })

    render(<HomepageManagementPage />)

    // Attendre le chargement initial
    await screen.findByText('Gestion Page d\'Accueil')
    expect(getSlidersMock).toHaveBeenCalledTimes(1)
    expect(getBannersMock).toHaveBeenCalledTimes(1)
    expect(getFeaturedProductsMock).toHaveBeenCalledTimes(1)
    expect(getProductsMock).toHaveBeenCalledTimes(1)

    // Aller sur Produits Vedettes -> Spécial Noël
    fireEvent.click(screen.getByRole('button', { name: /Produits Vedettes/i }))
    fireEvent.click(screen.getByRole('button', { name: /Spécial Noël/i }))

    // Saisir une recherche pour vérifier qu'elle reste intacte après l'ajout
    const searchInput = screen.getByPlaceholderText('Rechercher par nom...') as HTMLInputElement
    fireEvent.change(searchInput, { target: { value: 'Coffret' } })

    const productCard = await screen.findByText('Coffret Cadeau Noël')
    fireEvent.click(productCard)

    // La page ne doit jamais disparaître derrière le spinner global
    expect(screen.getByText('Gestion Page d\'Accueil')).toBeTruthy()

    // Le produit apparaît immédiatement dans la colonne Spécial Noël avec son nom et prix
    await waitFor(() => {
      expect(screen.getByText(/Sélection Spécial Noël \(1\)/)).toBeTruthy()
    })
    expect(screen.getByText('Coffret Cadeau Noël')).toBeTruthy()
    expect(screen.getByText('15000 FCFA')).toBeTruthy()

    // L'onglet, la section et la recherche sont conservés
    expect((screen.getByPlaceholderText('Rechercher par nom...') as HTMLInputElement).value).toBe('Coffret')

    // Aucun appel réseau global supplémentaire
    expect(addFeaturedProductMock).toHaveBeenCalledTimes(1)
    expect(addFeaturedProductMock).toHaveBeenCalledWith(101, 'noel')
    expect(getProductsMock).toHaveBeenCalledTimes(1)
    expect(getSlidersMock).toHaveBeenCalledTimes(1)
    expect(getBannersMock).toHaveBeenCalledTimes(1)
    expect(getFeaturedProductsMock).toHaveBeenCalledTimes(1)
  })

  test('empêche le double-clic rapide sur le même produit et n\'envoie qu\'une seule requête', async () => {
    let resolveAdd!: (value: { data: FeaturedProduct }) => void
    addFeaturedProductMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveAdd = resolve
        })
    )

    render(<HomepageManagementPage />)
    await screen.findByText('Gestion Page d\'Accueil')

    fireEvent.click(screen.getByRole('button', { name: /Produits Vedettes/i }))
    fireEvent.click(screen.getByRole('button', { name: /Spécial Noël/i }))

    const productTitle = await screen.findByText('Montre Dorée Prestige')

    // Deux clics rapides avant la résolution de la requête
    fireEvent.click(productTitle)
    fireEvent.click(productTitle)

    expect(addFeaturedProductMock).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Gestion Page d\'Accueil')).toBeTruthy()
    expect(screen.getByLabelText('Ajout en cours')).toBeTruthy()

    // Résolution de la promesse
    resolveAdd({
      data: {
        id: 502,
        product_id: 102,
        section: 'noel',
        position: 1,
        is_active: true,
      },
    })

    await waitFor(() => {
      expect(screen.getByText(/Sélection Spécial Noël \(1\)/)).toBeTruthy()
    })

    expect(addFeaturedProductMock).toHaveBeenCalledTimes(1)
    expect(getProductsMock).toHaveBeenCalledTimes(1)
    expect(getSlidersMock).toHaveBeenCalledTimes(1)
    expect(getBannersMock).toHaveBeenCalledTimes(1)
  })

  test('saveSlider met à jour localement sans rappeler getProducts/getBanners/getFeaturedProducts', async () => {
    createSliderMock.mockResolvedValue({
      data: {
        id: 2,
        title: 'Nouveau Slider Noël',
        subtitle: 'Fêtes de fin d\'année',
        bg_color: 'from-purple-600 to-pink-600',
        image_url: '',
        cta_text: 'Découvrir',
        cta_link: '/shops',
        position: 2,
        is_active: true,
      },
    })

    render(<HomepageManagementPage />)
    await screen.findByText('Gestion Page d\'Accueil')

    fireEvent.click(screen.getByRole('button', { name: /Ajouter/i }))
    fireEvent.click(screen.getByRole('button', { name: /^Sauvegarder$/i }))

    await waitFor(() => {
      expect(screen.getByText('Nouveau Slider Noël')).toBeTruthy()
    })

    expect(screen.getByText('Gestion Page d\'Accueil')).toBeTruthy()
    expect(getSlidersMock).toHaveBeenCalledTimes(1)
    expect(getBannersMock).toHaveBeenCalledTimes(1)
    expect(getFeaturedProductsMock).toHaveBeenCalledTimes(1)
    expect(getProductsMock).toHaveBeenCalledTimes(1)
  })
})
