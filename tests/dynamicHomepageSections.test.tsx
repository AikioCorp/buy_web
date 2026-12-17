import { beforeEach, describe, expect, test, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import HomepageManagementPage from '@/pages/dashboard/admin/HomepageManagementPage'
import DealsPage from '@/pages/DealsPage'
import { useAuthStore } from '@/stores/authStore'
import {
  type DynamicHomepageSection,
  type FeaturedProduct,
  type HeroSlider,
  type PromoBanner,
} from '@/lib/api/homepageService'
import { apiClient } from '@/lib/api/apiClient'

const showToastMock = vi.fn()
const getSlidersMock = vi.fn()
const getBannersMock = vi.fn()
const getFeaturedProductsMock = vi.fn()
const getSectionsMock = vi.fn()
const createSectionMock = vi.fn()
const updateSectionMock = vi.fn()
const deleteSectionMock = vi.fn()
const reorderSectionsMock = vi.fn()
const getHomepageContentMock = vi.fn()
const getPublicSectionBySlugMock = vi.fn()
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
      getSections: (...args: unknown[]) => getSectionsMock(...args),
      createSection: (...args: unknown[]) => createSectionMock(...args),
      updateSection: (...args: unknown[]) => updateSectionMock(...args),
      deleteSection: (...args: unknown[]) => deleteSectionMock(...args),
      reorderSections: (...args: unknown[]) => reorderSectionsMock(...args),
      getHomepageContent: (...args: unknown[]) => getHomepageContentMock(...args),
      getPublicSectionBySlug: (...args: unknown[]) => getPublicSectionBySlugMock(...args),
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

const initialSections: DynamicHomepageSection[] = [
  {
    id: 1,
    slug: 'top_ventes',
    title: 'Top Ventes',
    subtitle: 'Les meilleures ventes',
    emoji: '🔥',
    badge_text: 'Top',
    bg_color: '#0f4c2b',
    accent_color: '#e8d20c',
    position: 1,
    is_active: true,
    is_system: true,
    show_on_web: true,
    show_on_mobile: true,
  },
  {
    id: 2,
    slug: 'noel',
    title: 'Spécial Noël',
    subtitle: 'Idées cadeaux de fin d’année',
    emoji: '🎄',
    badge_text: 'Sélection Fêtes',
    bg_color: '#7f1119',
    accent_color: '#f4d35e',
    position: 2,
    is_active: true,
    is_system: false,
    show_on_web: true,
    show_on_mobile: true,
  },
]

const mockSliders: HeroSlider[] = [
  {
    id: 1,
    title: 'Slider Test',
    subtitle: 'Sous-titre',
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
    id: 1,
    title: 'Banner Test',
    subtitle: 'Promo',
    bg_color: 'from-blue-600 to-indigo-700',
    image_url: 'https://example.com/banner.jpg',
    link: '/',
    position: 1,
    is_active: true,
  },
]

describe('Sections dynamiques de la page d’accueil', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    useAuthStore.setState({ role: 'super_admin', user: { id: 'admin-1', permissions: [] } as any, isAuthenticated: true })
    showToastMock.mockReset()
    getSlidersMock.mockReset().mockResolvedValue({ data: mockSliders })
    getBannersMock.mockReset().mockResolvedValue({ data: mockBanners })
    getFeaturedProductsMock.mockReset().mockResolvedValue({ data: [] as FeaturedProduct[] })
    getSectionsMock.mockReset().mockResolvedValue({ data: initialSections })
    createSectionMock.mockReset()
    updateSectionMock.mockReset()
    deleteSectionMock.mockReset().mockResolvedValue({})
    reorderSectionsMock.mockReset().mockResolvedValue({})
    getHomepageContentMock.mockReset().mockResolvedValue({
      data: { sliders: [], banners: [], featuredProducts: {}, sections: [] },
    })
    getPublicSectionBySlugMock.mockReset()
    getProductsMock.mockReset().mockResolvedValue({ data: { results: [] } })
  })

  test('HomepageManagementPage charge les sections dynamiques et crée "Spécial Ramadan" sans rechargement global', async () => {
    const createdRamadan: DynamicHomepageSection = {
      id: 3,
      slug: 'special-ramadan',
      title: 'Spécial Ramadan',
      subtitle: 'Coffrets et essentiels du mois béni',
      emoji: '🌙',
      badge_text: 'Ramadan 2026',
      bg_color: '#1e3a5f',
      accent_color: '#fbbf24',
      position: 3,
      is_active: true,
      is_system: false,
      show_on_web: true,
      show_on_mobile: true,
    }
    createSectionMock.mockResolvedValue({ data: createdRamadan })

    render(<HomepageManagementPage />)
    await screen.findByText("Gestion Page d'Accueil")

    // Aller sur Produits Vedettes
    fireEvent.click(screen.getByRole('button', { name: /Produits Vedettes/i }))

    // Vérifier que les sections chargées s'affichent et que la suppression est masquée sur une section système
    expect(screen.getByRole('button', { name: /Top Ventes/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Spécial Noël/i })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Supprimer$/i })).toBeNull()

    // Ouvrir le modal Nouvelle section
    fireEvent.click(screen.getByRole('button', { name: /Nouvelle section/i }))
    expect(screen.getByText('Nouvelle section dynamique')).toBeTruthy()

    // Remplir le formulaire pour Spécial Ramadan
    fireEvent.change(screen.getByLabelText(/Titre \*/i), { target: { value: 'Spécial Ramadan' } })
    fireEvent.change(screen.getByLabelText(/Sous-titre/i), {
      target: { value: 'Coffrets et essentiels du mois béni' },
    })
    fireEvent.change(screen.getByLabelText(/Badge/i), { target: { value: 'Ramadan 2026' } })
    fireEvent.click(screen.getByRole('button', { name: '🌙' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ramadan' }))

    // Enregistrer la nouvelle section
    fireEvent.click(screen.getByRole('button', { name: /Créer la section/i }))

    await waitFor(() => {
      expect(screen.getByText(/Sélection Spécial Ramadan \(0\)/)).toBeTruthy()
    })

    // Vérifier l'appel API avec les bonnes valeurs
    expect(createSectionMock).toHaveBeenCalledTimes(1)
    expect(createSectionMock).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Spécial Ramadan',
        subtitle: 'Coffrets et essentiels du mois béni',
        badge_text: 'Ramadan 2026',
        emoji: '🌙',
        bg_color: '#1e3a5f',
        accent_color: '#fbbf24',
        is_active: true,
        show_on_web: true,
        show_on_mobile: true,
      })
    )

    // Le bouton Supprimer est bien visible sur une section non système
    expect(screen.getByRole('button', { name: /^Supprimer$/i })).toBeTruthy()

    // Aucun rechargement global après création
    expect(getSlidersMock).toHaveBeenCalledTimes(1)
    expect(getBannersMock).toHaveBeenCalledTimes(1)
    expect(getFeaturedProductsMock).toHaveBeenCalledTimes(1)
    expect(getProductsMock).toHaveBeenCalledTimes(1)
    expect(getSectionsMock).toHaveBeenCalledTimes(1)
  })

  test('DealsPage rend dynamiquement n’importe quelle section via ?section=<slug>', async () => {
    const ramadanSection: DynamicHomepageSection = {
      id: 3,
      slug: 'ramadan',
      title: 'Spécial Ramadan',
      subtitle: 'Dattes, théières et coffrets cadeaux',
      emoji: '🌙',
      badge_text: 'Offre Ramadan',
      bg_color: '#1e3a5f',
      accent_color: '#fbbf24',
      position: 3,
      is_active: true,
      is_system: false,
      show_on_web: true,
      show_on_mobile: true,
    }

    const ramadanProducts: FeaturedProduct[] = [
      {
        id: 88,
        product_id: 301,
        section: 'ramadan',
        position: 1,
        is_active: true,
        product: {
          id: 301,
          name: 'Coffret Dattes Medjool Premium',
          slug: 'coffret-dattes-medjool',
          base_price: '12000',
          promo_price: '9500',
          stock: 20,
          is_active: true,
        },
      },
    ]

    getPublicSectionBySlugMock.mockResolvedValue({
      data: {
        section: ramadanSection,
        products: ramadanProducts,
      },
    })

    render(
      <MemoryRouter initialEntries={['/deals?section=ramadan']}>
        <DealsPage />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByText('Coffret Dattes Medjool Premium')).toBeTruthy()
    })

    expect(getPublicSectionBySlugMock).toHaveBeenCalledWith('ramadan', 'web')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('SPÉCIAL RAMADAN')
    expect(screen.getByText('Dattes, théières et coffrets cadeaux')).toBeTruthy()
  })

  test('homepageService appelle les bons endpoints réels pour les sections dynamiques', async () => {
    const actualModule = await vi.importActual<typeof import('@/lib/api/homepageService')>(
      '@/lib/api/homepageService'
    )
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({ status: 200, data: [] })
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({ status: 200, data: {} })
    const putSpy = vi.spyOn(apiClient, 'put').mockResolvedValue({ status: 200, data: {} })
    const deleteSpy = vi.spyOn(apiClient, 'delete').mockResolvedValue({ status: 200 })

    await actualModule.homepageService.getHomepageContent()
    expect(getSpy).toHaveBeenCalledWith('/api/homepage/content?platform=web')

    await actualModule.homepageService.getPublicSectionBySlug('ramadan')
    expect(getSpy).toHaveBeenCalledWith('/api/homepage/sections/ramadan?platform=web')

    await actualModule.homepageService.getSections()
    expect(getSpy).toHaveBeenCalledWith('/api/homepage/admin/sections')

    await actualModule.homepageService.createSection({
      title: 'Tabaski',
      bg_color: '#0f4c2b',
      accent_color: '#e8d20c',
      is_active: true,
      show_on_web: true,
      show_on_mobile: true,
    })
    expect(postSpy).toHaveBeenCalledWith('/api/homepage/admin/sections', expect.objectContaining({ title: 'Tabaski' }))

    await actualModule.homepageService.updateSection(5, { is_active: false })
    expect(putSpy).toHaveBeenCalledWith('/api/homepage/admin/sections/5', { is_active: false })

    await actualModule.homepageService.reorderSections([2, 1, 3])
    expect(postSpy).toHaveBeenCalledWith('/api/homepage/admin/sections/reorder', { orderedIds: [2, 1, 3] })

    await actualModule.homepageService.deleteSection(5)
    expect(deleteSpy).toHaveBeenCalledWith('/api/homepage/admin/sections/5')
  })
})
