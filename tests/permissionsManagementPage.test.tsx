import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import PermissionsManagementPage from '@/pages/dashboard/admin/PermissionsManagementPage'
import { useAuthStore } from '@/stores/authStore'
import { usersService, type UserData, type UsersListParams } from '@/lib/api/usersService'

const showToastMock = vi.fn()
vi.mock('@/components/Toast', () => ({
  useToast: () => ({ showToast: showToastMock }),
}))

const resetAuth = () => {
  useAuthStore.setState({
    user: null,
    isAuthenticated: false,
    isLoading: false,
    error: null,
    role: null,
  })
}

const loginSuperAdmin = () => {
  useAuthStore.setState({
    isAuthenticated: true,
    role: 'super_admin',
    user: {
      id: 'sa-1',
      email: 'salikafamanta@gmail.com',
      is_superuser: true,
      is_staff: true,
      permissions: [],
    } as any,
  })
}

const SIX_OLDER_ADMINS: UserData[] = [
  {
    id: 'adm-1',
    username: 'binatou_coulibaly_mux2',
    email: '',
    first_name: 'Binatou',
    last_name: 'Coulibaly',
    phone: '+22376276868',
    is_seller: false,
    is_staff: true,
    is_superuser: false,
    is_active: true,
    date_joined: '2026-10-06T10:00:00Z',
    role: 'admin',
    permissions: ['orders_view'],
  },
  {
    id: 'adm-2',
    username: 'abdourahamanetoure20211',
    email: 'abdourahamanetoure20211@gmail.com',
    first_name: 'Abdourahamane',
    last_name: 'Touré',
    phone: '92674845',
    is_seller: false,
    is_staff: true,
    is_superuser: false,
    is_active: true,
    date_joined: '2026-04-07T10:00:00Z',
    role: 'admin',
    permissions: ['users_view', 'shops_view'],
  },
  {
    id: 'adm-3',
    username: 'diaby_fzr30c',
    email: 'diaby@businessmoresarl.com',
    first_name: 'Diaby',
    last_name: 'Dramane',
    phone: '77004568',
    is_seller: false,
    is_staff: true,
    is_superuser: false,
    is_active: true,
    date_joined: '2026-02-20T10:00:00Z',
    role: 'admin',
    permissions: [],
  },
  {
    id: 'adm-4',
    username: 'konegaoussou034',
    email: 'konegaoussou034@gmail.com',
    first_name: 'Kone',
    last_name: 'Gaoussou',
    phone: '79945451',
    is_seller: false,
    is_staff: true,
    is_superuser: false,
    is_active: true,
    date_joined: '2026-02-09T10:00:00Z',
    role: 'admin',
    permissions: ['products_view'],
  },
  {
    id: 'adm-5',
    username: 'mariam_keita_bgpth9',
    email: 'mariamkeit01@gmail.com',
    first_name: 'Mariam',
    last_name: 'Keita',
    phone: '68433109',
    is_seller: false,
    is_staff: true,
    is_superuser: false,
    is_active: true,
    date_joined: '2026-02-06T10:00:00Z',
    role: 'admin',
    permissions: [],
  },
  {
    id: 'adm-6',
    username: 'roukymaiga21',
    email: 'roukymaiga21@gmail.com',
    first_name: 'maiga',
    last_name: 'rouky',
    phone: '+22372266117',
    is_seller: false,
    is_staff: true,
    is_superuser: false,
    is_active: true,
    date_joined: '2026-02-03T10:00:00Z',
    role: 'admin',
    permissions: ['newsletter_view'],
  },
]

const LATEST_100_NON_ADMINS: UserData[] = Array.from({ length: 100 }, (_, i) => ({
  id: `client-${i + 1}`,
  username: `client_${i + 1}`,
  email: `client${i + 1}@example.test`,
  first_name: 'Client',
  last_name: `#${i + 1}`,
  is_seller: false,
  is_staff: false,
  is_superuser: false,
  is_active: true,
  date_joined: '2026-12-16T10:00:00Z',
  role: 'client',
  permissions: [],
}))

describe('PermissionsManagementPage — chargement serveur des admins, pagination, recherche, erreurs et sauvegarde', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    showToastMock.mockReset()
    resetAuth()
    loginSuperAdmin()
  })

  afterEach(() => {
    resetAuth()
  })

  test('1140 utilisateurs dont 6 admins anciens hors des 100 derniers : utilise role="admin" côté serveur et affiche les 6 admins (Super Admin exclu)', async () => {
    const getAllUsersSpy = vi.spyOn(usersService, 'getAllUsers').mockImplementation(
      async (pageOrParams: number | UsersListParams = 1) => {
        const params = typeof pageOrParams === 'number' ? { page: pageOrParams } : pageOrParams
        // Simule la prod : sans role='admin', les 100 plus récents ne contiennent aucun des 6 admins anciens
        if (params.role !== 'admin') {
          return {
            data: {
              count: 1140,
              next: 'page=2',
              previous: null,
              results: LATEST_100_NON_ADMINS,
            },
            status: 200,
          }
        }
        return {
          data: {
            count: 6,
            next: null,
            previous: null,
            results: [
              ...SIX_OLDER_ADMINS,
              // Super admin injecté défensivement pour vérifier son exclusion côté UI
              {
                id: 'sa-1',
                username: 'salika',
                email: 'salikafamanta@gmail.com',
                first_name: 'Salika',
                last_name: 'Famanta',
                is_seller: false,
                is_staff: true,
                is_superuser: true,
                is_active: true,
                date_joined: '2025-12-01T10:00:00Z',
                role: 'super_admin',
                permissions: [],
              },
            ],
            counts: {
              total: 1140,
              active: 1139,
              suspended: 1,
              clients: 1034,
              vendors: 99,
              admins: 6,
              super_admins: 1,
            },
          },
          status: 200,
        }
      }
    )

    render(<PermissionsManagementPage />)

    expect(await screen.findByText('Binatou Coulibaly')).toBeTruthy()
    expect(screen.getByText('Abdourahamane Touré')).toBeTruthy()
    expect(screen.getByText('Diaby Dramane')).toBeTruthy()
    expect(screen.getByText('Kone Gaoussou')).toBeTruthy()
    expect(screen.getByText('Mariam Keita')).toBeTruthy()
    expect(screen.getByText('maiga rouky')).toBeTruthy()

    // Le Super Admin n'apparaît pas dans la liste éditable et une note claire l'indique
    expect(screen.queryByText('Salika Famanta')).toBeNull()
    expect(screen.getByText(/super administrateurs/i)).toBeTruthy()

    // Vérifie le contrat serveur exact avec role='admin'
    expect(getAllUsersSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        page: 1,
        pageSize: 100,
        role: 'admin',
      })
    )
  })

  test('recherche serveur et pagination (>100 admins) : passe search et page au serveur', async () => {
    const getAllUsersSpy = vi.spyOn(usersService, 'getAllUsers').mockImplementation(
      async (pageOrParams: number | UsersListParams = 1) => {
        const params = typeof pageOrParams === 'number' ? { page: pageOrParams } : pageOrParams
        if (params.search === 'Diaby') {
          return {
            data: {
              count: 1,
              next: null,
              previous: null,
              results: [SIX_OLDER_ADMINS[2]],
            },
            status: 200,
          }
        }
        if (params.page === 2) {
          return {
            data: {
              count: 105,
              next: null,
              previous: 'page=1',
              results: [SIX_OLDER_ADMINS[5]],
            },
            status: 200,
          }
        }
        return {
          data: {
            count: 105,
            next: 'page=2',
            previous: null,
            results: SIX_OLDER_ADMINS.slice(0, 2),
          },
          status: 200,
        }
      }
    )

    render(<PermissionsManagementPage />)

    expect(await screen.findByText('Binatou Coulibaly')).toBeTruthy()
    expect(screen.getByText(/page 1 sur 2/i)).toBeTruthy()

    // Pagination page 2
    fireEvent.click(screen.getByRole('button', { name: /suivant/i }))
    expect(await screen.findByText('maiga rouky')).toBeTruthy()
    expect(getAllUsersSpy).toHaveBeenCalledWith(
      expect.objectContaining({ page: 2, pageSize: 100, role: 'admin' })
    )

    // Recherche serveur (doit réinitialiser sur page 1 et transmettre search)
    const searchInput = screen.getByPlaceholderText(/rechercher un admin/i)
    fireEvent.change(searchInput, { target: { value: 'Diaby' } })

    expect(await screen.findByText('Diaby Dramane')).toBeTruthy()
    await waitFor(() => {
      expect(getAllUsersSpy).toHaveBeenCalledWith(
        expect.objectContaining({ page: 1, pageSize: 100, role: 'admin', search: 'Diaby' })
      )
    })
  })

  test('erreur serveur (403/500) vs liste réellement vide : affiche un état d’erreur persistant avec Réessayer sans confondre avec 0 admin', async () => {
    const getAllUsersSpy = vi
      .spyOn(usersService, 'getAllUsers')
      .mockRejectedValueOnce(new Error('Accès refusé (403)'))
      .mockResolvedValueOnce({
        data: { count: 0, next: null, previous: null, results: [] },
        status: 200,
      })

    render(<PermissionsManagementPage />)

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Accès refusé (403)')
    // Ne doit PAS afficher "Aucun administrateur trouvé" quand il s'agit d'une erreur
    expect(screen.queryByText(/aucun administrateur trouvé/i)).toBeNull()

    // Clic sur Réessayer -> retourne une vraie liste vide
    fireEvent.click(screen.getByRole('button', { name: /réessayer/i }))
    expect(await screen.findByText(/aucun administrateur trouvé/i)).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(getAllUsersSpy).toHaveBeenCalledTimes(2)
  })

  test('sélection, attribution et retrait de permissions : appelle updateUser avec la liste exacte en mock', async () => {
    vi.spyOn(usersService, 'getAllUsers').mockResolvedValue({
      data: {
        count: 2,
        next: null,
        previous: null,
        results: [SIX_OLDER_ADMINS[0], SIX_OLDER_ADMINS[1]],
      },
      status: 200,
    })

    const updateSpy = vi.spyOn(usersService, 'updateUser').mockResolvedValue({
      status: 200,
    } as any)

    render(<PermissionsManagementPage />)

    const binatouBtn = await screen.findByRole('button', { name: /binatou coulibaly/i })
    fireEvent.click(binatouBtn)

    // Binatou a initialement ['orders_view']
    const ordersViewCheckbox = screen.getByLabelText('Voir les commandes') as HTMLInputElement
    const newsletterViewCheckbox = screen.getByLabelText('Voir les abonnés Newsletter') as HTMLInputElement
    expect(ordersViewCheckbox.checked).toBe(true)
    expect(newsletterViewCheckbox.checked).toBe(false)

    // Attribution de newsletter_view + retrait de orders_view
    fireEvent.click(newsletterViewCheckbox)
    fireEvent.click(ordersViewCheckbox)
    expect(newsletterViewCheckbox.checked).toBe(true)
    expect(ordersViewCheckbox.checked).toBe(false)

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /enregistrer/i }))
    })

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith('adm-1', {
        permissions: ['newsletter_view'],
      })
    })
    expect(showToastMock).toHaveBeenCalledWith('Permissions mises à jour avec succès', 'success')
  })
})
