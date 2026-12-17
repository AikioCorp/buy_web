import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import NewsletterPage from '../src/pages/dashboard/admin/SuperAdminNewsletterPage'
import { newsletterService } from '../src/lib/api/newsletterService'

vi.mock('../src/components/Toast', () => ({ useToast: () => ({ showToast: vi.fn() }) }))
vi.mock('../src/components/ConfirmModal', () => ({ useConfirm: () => ({ confirm: vi.fn() }) }))
beforeEach(() => { vi.spyOn(newsletterService, 'getSubscribers').mockRejectedValue(new Error('Newsletter temporairement indisponible')) })

test('un échec de chargement ne présente ni zéro inscrit ni une liste vide confirmée', async () => {
  render(<NewsletterPage />)
  await screen.findByText('Newsletter temporairement indisponible')
  expect(screen.queryByText('Aucun inscrit pour le moment.')).toBeNull()
  expect(screen.queryByText('0')).toBeNull()
  expect(screen.getByText('—')).toBeTruthy()
  expect((screen.getByRole('button', { name: 'Exporter CSV' }) as HTMLButtonElement).disabled).toBe(true)
})
test('une vraie réponse vide affiche zéro inscrit', async () => {
  vi.mocked(newsletterService.getSubscribers).mockResolvedValue({ count: 0, results: [], page: 1, pageSize: 50, hasMore: false })
  render(<NewsletterPage />)
  expect(await screen.findByText('Aucun inscrit pour le moment.')).toBeTruthy()
  expect(screen.getByText('0')).toBeTruthy()
})
test('un échec après actualisation retire le compte et la liste précédents', async () => {
  vi.mocked(newsletterService.getSubscribers).mockResolvedValueOnce({ count: 1, results: [{ id: '1', email: 'test@example.test' }], page: 1, pageSize: 50, hasMore: false })
  render(<NewsletterPage />)
  await screen.findByText('test@example.test')
  fireEvent.click(screen.getByRole('button', { name: 'Actualiser' }))
  await screen.findByText('Newsletter temporairement indisponible')
  expect(screen.queryByText('test@example.test')).toBeNull()
  expect(screen.queryByText('1')).toBeNull()
  expect((screen.getByRole('button', { name: 'Exporter CSV' }) as HTMLButtonElement).disabled).toBe(true)
})
test('Réessayer récupère la vraie liste après une erreur', async () => {
  render(<NewsletterPage />)
  await screen.findByText('Newsletter temporairement indisponible')
  vi.mocked(newsletterService.getSubscribers).mockResolvedValue({ count: 0, results: [], page: 1, pageSize: 50, hasMore: false })
  fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
  await screen.findByText('Aucun inscrit pour le moment.')
  await waitFor(() => expect(screen.queryByText('Newsletter temporairement indisponible')).toBeNull())
})
