import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { NewsletterSubscribeForm } from '@/components/NewsletterSubscribeForm'
import DealsPage from '@/pages/DealsPage'
import { useAuthStore } from '@/stores/authStore'
import { newsletterService, NewsletterRequestError } from '@/lib/api/newsletterService'
import { productsService } from '@/lib/api/productsService'
import { homepageService, DEFAULT_HOMEPAGE_SECTIONS } from '@/lib/api/homepageService'

const resetAuth = () => {
  useAuthStore.setState({
    user: null,
    isAuthenticated: false,
    isLoading: false,
    error: null,
    role: null,
  })
}

describe('NewsletterSubscribeForm — comportement public & compte connecté', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    resetAuth()
  })

  afterEach(() => {
    resetAuth()
  })

  test('invité : saisie manuelle, validation email, soumission au clavier (Entrée) et succès confirmé uniquement après réponse API', async () => {
    let resolveApi!: (value: { message: string; alreadySubscribed: boolean }) => void
    const subscribeSpy = vi.spyOn(newsletterService, 'subscribe').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveApi = resolve
        })
    )

    render(<NewsletterSubscribeForm source="deals" variant="deals" />)

    const input = screen.getByLabelText(/adresse email pour la newsletter/i) as HTMLInputElement
    expect(input.value).toBe('')

    // Validation email invalide -> aucun appel API
    fireEvent.change(input, { target: { value: 'pas-un-email' } })
    fireEvent.submit(input.closest('form')!)
    expect((await screen.findByRole('alert')).textContent).toContain('Veuillez saisir une adresse email valide.')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(subscribeSpy).not.toHaveBeenCalled()

    // Saisie valide et soumission clavier / form
    fireEvent.change(input, { target: { value: '  Invite@BuyMore.ML  ' } })
    fireEvent.submit(input.closest('form')!)

    // État de chargement + protection double appui
    const loadingBtn = (await screen.findByRole('button', { name: /inscription/i })) as HTMLButtonElement
    expect(loadingBtn.disabled).toBe(true)
    fireEvent.submit(input.closest('form')!)
    expect(subscribeSpy).toHaveBeenCalledTimes(1)
    expect(subscribeSpy).toHaveBeenCalledWith('invite@buymore.ml', 'deals')
    expect(screen.queryByText(/inscription confirmée/i)).toBeNull()

    // Réponse serveur confirmée
    await act(async () => {
      resolveApi({
        alreadySubscribed: false,
        message: 'Inscription à la newsletter confirmée !',
      })
    })

    expect((await screen.findByRole('status')).textContent).toContain(
      'Inscription confirmée pour invite@buymore.ml'
    )
    expect((screen.getByRole('button', { name: /inscrit/i }) as HTMLButtonElement).disabled).toBe(true)
  })

  test('connecté avec vrai email : prérempli automatiquement sans inscription automatique, soumis uniquement sur clic explicite', async () => {
    const subscribeSpy = vi.spyOn(newsletterService, 'subscribe').mockResolvedValue({
      alreadySubscribed: false,
      message: 'Inscription à la newsletter confirmée !',
    })

    useAuthStore.setState({
      isAuthenticated: true,
      role: 'client',
      user: {
        id: 'user-1',
        email: 'salikafamanta@gmail.com',
        username: 'salika',
      } as any,
    })

    render(<NewsletterSubscribeForm source="deals_noel" variant="deals" />)

    const input = screen.getByLabelText(/adresse email pour la newsletter/i) as HTMLInputElement
    expect(input.value).toBe('salikafamanta@gmail.com')
    expect(screen.getByText(/email de votre compte prérempli/i)).toBeTruthy()

    // Jamais d'inscription automatique à la connexion
    expect(subscribeSpy).not.toHaveBeenCalled()

    // Clic explicite sur S'inscrire
    fireEvent.click(screen.getByRole('button', { name: /s'inscrire/i }))

    await waitFor(() => {
      expect(subscribeSpy).toHaveBeenCalledTimes(1)
      expect(subscribeSpy).toHaveBeenCalledWith('salikafamanta@gmail.com', 'deals_noel')
    })
    expect((await screen.findByRole('status')).textContent).toContain(
      'Inscription confirmée pour salikafamanta@gmail.com'
    )
  })

  test('email connecté chargé tardivement : préremplit sans auto-inscription et préserve une saisie manuelle déjà entamée', async () => {
    const subscribeSpy = vi.spyOn(newsletterService, 'subscribe')

    // Cas 1 : profil initialement sans email, puis email hydraté
    useAuthStore.setState({
      isAuthenticated: true,
      role: 'client',
      user: { id: 'user-late', email: '', username: 'late' } as any,
    })

    const { unmount } = render(<NewsletterSubscribeForm source="homepage" variant="homepage" />)
    const input1 = screen.getByLabelText(/adresse email pour la newsletter/i) as HTMLInputElement
    expect(input1.value).toBe('')

    act(() => {
      useAuthStore.setState({
        user: { id: 'user-late', email: 'tardif@buymore.ml', username: 'late' } as any,
      })
    })

    await waitFor(() => expect(input1.value).toBe('tardif@buymore.ml'))
    expect(subscribeSpy).not.toHaveBeenCalled()
    unmount()

    // Cas 2 : utilisateur saisit un email avant la fin du chargement du profil
    useAuthStore.setState({
      isAuthenticated: true,
      role: 'client',
      user: { id: 'user-manual', email: '', username: 'manual' } as any,
    })

    render(<NewsletterSubscribeForm source="deals" variant="deals" />)
    const input2 = screen.getByLabelText(/adresse email pour la newsletter/i) as HTMLInputElement
    fireEvent.change(input2, { target: { value: 'manuel@exemple.ml' } })

    act(() => {
      useAuthStore.setState({
        user: { id: 'user-manual', email: 'compte@buymore.ml', username: 'manual' } as any,
      })
    })

    expect(input2.value).toBe('manuel@exemple.ml')
    // Option disponible pour revenir à l'email du compte si souhaité
    fireEvent.click(screen.getByRole('button', { name: /utiliser mon email de compte/i }))
    expect(input2.value).toBe('compte@buymore.ml')
    expect(subscribeSpy).not.toHaveBeenCalled()
  })

  test('compte téléphone synthétique (@phone.buymore.ml / @buymore-user.local) : jamais prérempli, saisie manuelle autorisée, soumission synthétique bloquée', async () => {
    const subscribeSpy = vi.spyOn(newsletterService, 'subscribe').mockResolvedValue({
      alreadySubscribed: false,
      message: 'Inscription à la newsletter confirmée !',
    })

    useAuthStore.setState({
      isAuthenticated: true,
      role: 'client',
      user: {
        id: 'phone-1',
        email: '22370796969@phone.buymore.ml',
        phone: '+22370796969',
      } as any,
    })

    render(<NewsletterSubscribeForm source="deals" variant="deals" />)
    const input = screen.getByLabelText(/adresse email pour la newsletter/i) as HTMLInputElement
    expect(input.value).toBe('')
    expect(screen.getByText(/compte connecté par téléphone/i)).toBeTruthy()

    // Refuse si un email synthétique est saisi manuellement
    fireEvent.change(input, { target: { value: '22370796969@buymore-user.local' } })
    fireEvent.click(screen.getByRole('button', { name: /s'inscrire/i }))
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Veuillez saisir une adresse email personnelle valide.'
    )
    expect(subscribeSpy).not.toHaveBeenCalled()

    // Accepte un vrai email saisi manuellement
    fireEvent.change(input, { target: { value: 'vrai.client@gmail.com' } })
    fireEvent.click(screen.getByRole('button', { name: /s'inscrire/i }))

    await waitFor(() => {
      expect(subscribeSpy).toHaveBeenCalledWith('vrai.client@gmail.com', 'deals')
    })
    expect((await screen.findByRole('status')).textContent).toContain(
      'Inscription confirmée pour vrai.client@gmail.com'
    )
  })

  test('changement de compte et déconnexion : aucun transfert d’email ni de statut entre sessions', async () => {
    vi.spyOn(newsletterService, 'subscribe').mockResolvedValue({
      alreadySubscribed: false,
      message: 'Inscription à la newsletter confirmée !',
    })

    useAuthStore.setState({
      isAuthenticated: true,
      role: 'client',
      user: { id: 'acc-a', email: 'compte.a@gmail.com' } as any,
    })

    render(<NewsletterSubscribeForm source="deals" variant="deals" />)
    const input = screen.getByLabelText(/adresse email pour la newsletter/i) as HTMLInputElement
    expect(input.value).toBe('compte.a@gmail.com')

    fireEvent.click(screen.getByRole('button', { name: /s'inscrire/i }))
    expect((await screen.findByRole('status')).textContent).toContain('compte.a@gmail.com')

    // Déconnexion -> champ et statut vidés
    act(() => {
      resetAuth()
    })
    await waitFor(() => expect(input.value).toBe(''))
    expect(screen.queryByRole('status')).toBeNull()

    // Connexion sur un compte B différent
    act(() => {
      useAuthStore.setState({
        isAuthenticated: true,
        role: 'client',
        user: { id: 'acc-b', email: 'compte.b@gmail.com' } as any,
      })
    })
    await waitFor(() => expect(input.value).toBe('compte.b@gmail.com'))

    // Bascule sur un compte C téléphone uniquement -> champ vidé (pas compte.b)
    act(() => {
      useAuthStore.setState({
        isAuthenticated: true,
        role: 'client',
        user: { id: 'acc-c', email: '22370000001@phone.buymore.ml' } as any,
      })
    })
    await waitFor(() => expect(input.value).toBe(''))
  })

  test('doublon (alreadySubscribed: true) : affiche un état déjà inscrit distinct même si message serveur est générique', async () => {
    vi.spyOn(newsletterService, 'subscribe').mockResolvedValue({
      alreadySubscribed: true,
      already_subscribed: true,
      message: 'Inscription à la newsletter confirmée !',
    })

    useAuthStore.setState({
      isAuthenticated: true,
      role: 'client',
      user: { id: 'u-dup', email: 'deja@buymore.ml' } as any,
    })

    render(<NewsletterSubscribeForm source="deals" variant="deals" />)
    fireEvent.click(screen.getByRole('button', { name: /s'inscrire/i }))

    const status = await screen.findByRole('status')
    expect(status.textContent).toContain("L'adresse deja@buymore.ml est déjà inscrite à notre newsletter.")
  })

  test('erreur serveur 503 / réseau : affiche une erreur claire sans faux succès et permet de réessayer jusqu’au succès', async () => {
    const subscribeSpy = vi
      .spyOn(newsletterService, 'subscribe')
      .mockRejectedValueOnce(new NewsletterRequestError('Newsletter temporairement indisponible', 503))
      .mockResolvedValueOnce({
        alreadySubscribed: false,
        message: 'Inscription à la newsletter confirmée !',
      })

    render(<NewsletterSubscribeForm source="deals" variant="deals" />)
    const input = screen.getByLabelText(/adresse email pour la newsletter/i)
    fireEvent.change(input, { target: { value: 'retry@buymore.ml' } })
    fireEvent.click(screen.getByRole('button', { name: /s'inscrire/i }))

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Le service newsletter est temporairement indisponible')
    expect(screen.queryByRole('status')).toBeNull()

    // Clic sur Réessayer -> relance et confirme le succès
    fireEvent.click(screen.getByRole('button', { name: /réessayer/i }))

    expect((await screen.findByRole('status')).textContent).toContain(
      'Inscription confirmée pour retry@buymore.ml'
    )
    expect(subscribeSpy).toHaveBeenCalledTimes(2)
  })

  test('DealsPage (?section=noel) : le bloc offres exclusives utilise le formulaire fonctionnel avec préremplissage connecté', async () => {
    const noelSection = DEFAULT_HOMEPAGE_SECTIONS.find((s) => s.slug === 'noel')!
    const sampleProduct = {
      id: 101,
      name: 'Biscuit Noël',
      slug: 'biscuit-noel',
      base_price: '2000',
      promo_price: '1250',
      is_active: true,
      stock: 10,
      media: [],
    }

    vi.spyOn(productsService, 'getProducts').mockResolvedValue({
      data: { results: [sampleProduct as any] },
      status: 200,
    } as any)
    vi.spyOn(homepageService, 'getHomepageContent').mockResolvedValue({
      data: {
        sections: [{ ...noelSection, products: [{ id: 1, product_id: 101, position: 0, is_active: true, product: sampleProduct }] }],
      },
      status: 200,
    } as any)
    vi.spyOn(homepageService, 'getPublicSectionBySlug').mockResolvedValue({
      data: {
        section: noelSection,
        products: [{ id: 1, product_id: 101, position: 0, is_active: true, product: sampleProduct }],
      },
      status: 200,
    } as any)

    const subscribeSpy = vi.spyOn(newsletterService, 'subscribe').mockResolvedValue({
      alreadySubscribed: false,
      message: 'Inscription à la newsletter confirmée !',
    })

    useAuthStore.setState({
      isAuthenticated: true,
      role: 'super_admin',
      user: { id: 'salika-1', email: 'salikafamanta@gmail.com' } as any,
    })

    render(
      <MemoryRouter initialEntries={['/deals?section=noel']}>
        <DealsPage />
      </MemoryRouter>
    )

    expect(await screen.findByText('Inscrivez-vous pour des offres exclusives')).toBeTruthy()
    const input = screen.getByLabelText(/adresse email pour la newsletter/i) as HTMLInputElement
    expect(input.value).toBe('salikafamanta@gmail.com')
    expect(subscribeSpy).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: /s'inscrire/i }))
    await waitFor(() => {
      expect(subscribeSpy).toHaveBeenCalledWith('salikafamanta@gmail.com', 'deals_noel')
    })
    expect((await screen.findByRole('status')).textContent).toContain(
      'Inscription confirmée pour salikafamanta@gmail.com'
    )
  })
})
