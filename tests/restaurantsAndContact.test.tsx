import { beforeEach, describe, expect, test, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import SuperAdminRestaurantsPage from '@/pages/dashboard/admin/SuperAdminRestaurantsPage'
import { UserInfoModal } from '@/pages/dashboard/admin/SuperAdminUsersPage_InfoModal'
import {
  extractPhoneFromSyntheticEmail,
  getDisplayEmail,
  getDisplayPhone,
  isSyntheticPhoneEmail,
} from '@/lib/userContact'
import { shopsService } from '@/lib/api/shopsService'
import { apiClient } from '@/lib/api/apiClient'
import { useAuthStore } from '@/stores/authStore'

const showToastMock = vi.fn()
const getAllShopsAdminMock = vi.fn()
const createShopMock = vi.fn()
const updateShopMock = vi.fn()
const deleteShopAdminMock = vi.fn()
const validateShopMock = vi.fn()
const deactivateShopMock = vi.fn()

vi.mock('@/components/Toast', () => ({
  useToast: () => ({ showToast: showToastMock }),
}))

describe('userContact helper', () => {
  test('détecte les emails synthétiques @phone.buymore.ml et @buymore-user.local', () => {
    expect(isSyntheticPhoneEmail('92590362@phone.buymore.ml')).toBe(true)
    expect(isSyntheticPhoneEmail('USER@BUYMORE-USER.LOCAL')).toBe(true)
    expect(isSyntheticPhoneEmail('client@example.com')).toBe(false)
    expect(isSyntheticPhoneEmail('')).toBe(false)
    expect(isSyntheticPhoneEmail(null)).toBe(false)
  })

  test('masque 92590362@phone.buymore.ml et récupère +223 92 59 03 62 quand phone est vide', () => {
    expect(getDisplayEmail('92590362@phone.buymore.ml')).toBeNull()
    expect(getDisplayEmail('real@buymore.ml')).toBe('real@buymore.ml')
    expect(extractPhoneFromSyntheticEmail('92590362@phone.buymore.ml')).toBe('+223 92 59 03 62')
    expect(extractPhoneFromSyntheticEmail('22392590362@phone.buymore.ml')).toBe('+223 92 59 03 62')
    expect(getDisplayPhone('', '92590362@phone.buymore.ml')).toBe('+223 92 59 03 62')
    expect(getDisplayPhone(null, '92590362@phone.buymore.ml')).toBe('+223 92 59 03 62')
    expect(getDisplayPhone('+223 70 11 22 33', '92590362@phone.buymore.ml')).toBe('+223 70 11 22 33')
  })
})

describe('UserInfoModal contact display & edit', () => {
  test('masque le faux email et affiche le téléphone récupéré, sans pré-remplir le faux email en édition', () => {
    const mockUser = {
      id: 'user-12345678',
      username: 'amadou_92',
      email: '92590362@phone.buymore.ml',
      first_name: 'Amadou',
      last_name: 'Traore',
      phone: '',
      is_active: true,
      is_staff: false,
      is_superuser: false,
      is_seller: false,
      date_joined: '2026-01-15T10:00:00Z',
    }

    render(
      <UserInfoModal
        isOpen
        onClose={vi.fn()}
        user={mockUser}
        userShop={null}
        loadingShop={false}
        canEdit
        onSave={vi.fn().mockResolvedValue(undefined)}
        onToggleActive={vi.fn()}
        onToggleSeller={vi.fn()}
        onToggleStaff={vi.fn()}
        onResetPassword={vi.fn()}
        onSendNotification={vi.fn()}
        onSendMessage={vi.fn()}
        onDelete={vi.fn()}
      />
    )

    expect(screen.queryByText('92590362@phone.buymore.ml')).toBeNull()
    expect(screen.getByText('Non défini')).toBeTruthy()
    expect(screen.getByText('+223 92 59 03 62')).toBeTruthy()

    // Passer en mode édition : le champ email doit être vide, le téléphone pré-rempli
    fireEvent.click(screen.getByRole('button', { name: /Modifier/i }))
    const emailInput = document.querySelector('input[type="email"]') as HTMLInputElement
    const phoneInput = document.querySelector('input[type="tel"]') as HTMLInputElement
    expect(emailInput.value).toBe('')
    expect(phoneInput.value).toBe('+223 92 59 03 62')
  })
})

describe('shopsService.getAllShopsAdmin', () => {
  test('envoie business_type, search, is_active et page en query params et conserve counts', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      status: 200,
      data: {
        count: 1,
        next: null,
        previous: null,
        results: [
          {
            id: 10,
            name: 'Chez Maman',
            slug: 'chez-maman',
            is_active: true,
            business_type: 'restaurant',
          },
        ],
        counts: { total: 12, active: 9, pending: 3 },
      },
    })

    const res = await shopsService.getAllShopsAdmin({
      page: 2,
      search: 'Maman',
      is_active: true,
      business_type: 'restaurant',
    })

    expect(getSpy).toHaveBeenCalledWith(
      '/api/shops?include_inactive=true&page=2&search=Maman&is_active=true&business_type=restaurant'
    )
    expect(res.data?.counts).toEqual({ total: 12, active: 9, pending: 3 })
    getSpy.mockRestore()
  })
})

describe('SuperAdminRestaurantsPage', () => {
  beforeEach(() => {
    showToastMock.mockReset()
    getAllShopsAdminMock.mockReset()
    createShopMock.mockReset()
    updateShopMock.mockReset()
    deleteShopAdminMock.mockReset()
    validateShopMock.mockReset()
    deactivateShopMock.mockReset()

    vi.spyOn(shopsService, 'getAllShopsAdmin').mockImplementation((...args) => getAllShopsAdminMock(...args))
    vi.spyOn(shopsService, 'createShop').mockImplementation((...args) => createShopMock(...args))
    vi.spyOn(shopsService, 'updateShop').mockImplementation((...args) => updateShopMock(...args))
    vi.spyOn(shopsService, 'deleteShopAdmin').mockImplementation((...args) => deleteShopAdminMock(...args))
    vi.spyOn(shopsService, 'validateShop').mockImplementation((...args) => validateShopMock(...args))
    vi.spyOn(shopsService, 'deactivateShop').mockImplementation((...args) => deactivateShopMock(...args))

    getAllShopsAdminMock.mockResolvedValue({
      status: 200,
      data: {
        count: 2,
        next: null,
        previous: null,
        counts: { total: 14, active: 10, pending: 4 },
        results: [
          {
            id: 1,
            name: 'Le Djenné',
            slug: 'le-djenne',
            description: 'Cuisine malienne',
            is_active: true,
            business_type: 'restaurant',
          },
          {
            id: 2,
            name: 'Grillades Bamako',
            slug: 'grillades-bamako',
            description: 'Brochettes',
            is_active: false,
            business_type: 'restaurant',
          },
        ],
      },
    })
  })

  test('envoie business_type=restaurant, is_active et search à l API et affiche les compteurs serveur', async () => {
    render(<SuperAdminRestaurantsPage />)

    await waitFor(() => {
      expect(getAllShopsAdminMock).toHaveBeenCalledWith({
        page: 1,
        search: undefined,
        business_type: 'restaurant',
        is_active: undefined,
      })
    })

    // Compteurs serveur affichés (total=14, active=10, pending=4)
    expect(screen.getAllByText('14').length).toBeGreaterThan(0)
    expect(screen.getAllByText('10').length).toBeGreaterThan(0)
    expect(screen.getAllByText('4').length).toBeGreaterThan(0)

    // Filtre "Validés" -> is_active: true
    fireEvent.click(screen.getAllByRole('button', { name: /Validés/i })[0])
    await waitFor(() => {
      expect(getAllShopsAdminMock).toHaveBeenLastCalledWith({
        page: 1,
        search: undefined,
        business_type: 'restaurant',
        is_active: true,
      })
    })

    // Filtre "En attente" -> is_active: false
    fireEvent.click(screen.getAllByRole('button', { name: /En attente/i })[0])
    await waitFor(() => {
      expect(getAllShopsAdminMock).toHaveBeenLastCalledWith({
        page: 1,
        search: undefined,
        business_type: 'restaurant',
        is_active: false,
      })
    })

    // Recherche -> search: "Djenné"
    const searchInput = screen.getByPlaceholderText('Rechercher un restaurant...')
    fireEvent.change(searchInput, { target: { value: 'Djenné' } })
    await waitFor(() => {
      expect(getAllShopsAdminMock).toHaveBeenLastCalledWith({
        page: 1,
        search: 'Djenné',
        business_type: 'restaurant',
        is_active: false,
      })
    })
  })

  test('envoie business_type=restaurant lors de la création d un nouveau restaurant', async () => {
    useAuthStore.setState({ role: 'super_admin', user: { id: 'admin', permissions: [] } as any, isAuthenticated: true })
    createShopMock.mockResolvedValue({ status: 201, data: { id: 99, name: 'Saveurs du Fleuve', slug: 'saveurs-du-fleuve', is_active: false, business_type: 'restaurant' } })

    render(<SuperAdminRestaurantsPage />)
    await waitFor(() => expect(getAllShopsAdminMock).toHaveBeenCalled())

    fireEvent.click(screen.getByRole('button', { name: /Nouveau Restaurant/i }))
    const textInputs = document.querySelectorAll('input[type="text"]')
    // Le premier est la barre de recherche, le second le nom du restaurant dans le modal
    fireEvent.change(textInputs[1], { target: { value: 'Saveurs du Fleuve' } })
    fireEvent.click(screen.getByRole('button', { name: /Créer le restaurant/i }))

    await waitFor(() => {
      expect(createShopMock).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Saveurs du Fleuve',
          slug: 'saveurs-du-fleuve',
          business_type: 'restaurant',
        })
      )
    })
  })
})
