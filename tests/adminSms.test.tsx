import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import AdminSmsPage from '../src/pages/dashboard/admin/AdminSmsPage'
import { adminSmsService } from '../src/lib/api/adminSmsService'
import { useAuthStore } from '../src/stores/authStore'

function login(permissions: string[]) { useAuthStore.setState({ role: 'admin', user: { id: 1, permissions } as any }) }
beforeEach(() => {
  login([])
  vi.spyOn(adminSmsService,'history').mockResolvedValue({ count: 216, page: 1, page_size: 25, results: [{ id:'1', phone:'+22370000001', message:'Message de test', status:'success', simulated:false, created_at:'2026-12-16T12:00:00Z' }] })
  vi.spyOn(adminSmsService,'preview').mockResolvedValue({ recipientsCount:2,segments:1,totalSegments:2,encoding:'GSM-7',previewHash:'preview',simulated:false })
  vi.spyOn(adminSmsService,'send').mockResolvedValue({sentCount:2,failedCount:0,totalTargeted:2,simulated:false,message:'2 SMS acceptés par l’opérateur'})
  vi.spyOn(adminSmsService,'settings').mockResolvedValue({ phones: ['+22370000001'] })
  vi.spyOn(adminSmsService,'saveSettings').mockResolvedValue({ phones: ['+22370000001'] })
})
test('aucun droit : aucun appel, aucune composition ni historique', () => {
  render(<AdminSmsPage />)
  expect(screen.getByRole('alert')).toBeTruthy()
  expect(adminSmsService.history).not.toHaveBeenCalled(); expect(adminSmsService.settings).not.toHaveBeenCalled()
})
test('consultation seule : historique persistant sans droit d’envoi ni de configuration', async () => {
  login(['sms_view']);render(<AdminSmsPage />)
  await screen.findAllByText('Message de test')
  expect(screen.getByText(/216 messages/)).toBeTruthy()
  expect(screen.getByText('Accepté opérateur')).toBeTruthy()
  expect(screen.queryByRole('button',{name:'Nouvelle campagne'})).toBeNull()
  expect(screen.queryByRole('button',{name:'Alertes de commande'})).toBeNull()
  fireEvent.change(screen.getByLabelText('Statut des SMS'),{target:{value:'failed'}})
  await waitFor(()=>expect(adminSmsService.history).toHaveBeenLastCalledWith(1,'failed',''))
  fireEvent.click(screen.getByRole('button',{name:'Page suivante'}))
  await waitFor(()=>expect(adminSmsService.history).toHaveBeenLastCalledWith(2,'failed',''))
})
test('envoi seul : prévisualisation sans envoi automatique, confirmation et double-clic protégé', async () => {
  login(['sms_send']);render(<AdminSmsPage />)
  fireEvent.change(screen.getByLabelText('2. Rédiger le message'),{target:{value:'Bonjour'}})
  fireEvent.click(screen.getByRole('button',{name:'Prévisualiser l’envoi'}))
  const confirm=await screen.findByRole('button',{name:'Confirmer l’envoi à 2 numéros'})
  expect(adminSmsService.send).not.toHaveBeenCalled()
  fireEvent.click(confirm);fireEvent.click(confirm)
  await waitFor(()=>expect(adminSmsService.send).toHaveBeenCalledTimes(1))
  expect(adminSmsService.send).toHaveBeenCalledWith({message:'Bonjour',recipients:'all_clients'},'preview',expect.any(String))
  await screen.findByText('2 SMS acceptés par l’opérateur')
  expect(adminSmsService.history).not.toHaveBeenCalled();expect(adminSmsService.settings).not.toHaveBeenCalled()
})
test('modifier le texte invalide la prévisualisation précédente', async () => {
  login(['sms_send']);render(<AdminSmsPage />)
  fireEvent.change(screen.getByLabelText('2. Rédiger le message'),{target:{value:'Bonjour'}})
  fireEvent.click(screen.getByRole('button',{name:'Prévisualiser l’envoi'}))
  await screen.findByRole('button',{name:'Confirmer l’envoi à 2 numéros'})
  fireEvent.change(screen.getByLabelText('2. Rédiger le message'),{target:{value:'Autre message'}})
  expect(screen.queryByRole('button',{name:/Confirmer l’envoi/})).toBeNull()
})
test('historique indisponible : pas de faux résultat vide', async () => {
  login(['sms_view']);vi.mocked(adminSmsService.history).mockRejectedValue(new Error('Historique indisponible'))
  render(<AdminSmsPage />);await screen.findByRole('alert')
  expect(screen.queryByText('Aucun SMS pour ces filtres.')).toBeNull()
})
test('configuration seule : aucun accès à l’historique ou à la campagne', async () => {
  login(['sms_settings']);render(<AdminSmsPage />)
  await screen.findByText('+22370000001')
  expect(screen.queryByRole('button',{name:'Nouvelle campagne'})).toBeNull()
  expect(screen.queryByRole('button',{name:'Historique des SMS'})).toBeNull()
  expect(adminSmsService.history).not.toHaveBeenCalled()
})
test('retrait d’un droit masque les résultats même si une lecture est en cours', async () => {
  login(['sms_view']);const {rerender}=render(<AdminSmsPage />)
  await screen.findAllByText('Message de test')
  await act(async()=>{login([])})
  rerender(<AdminSmsPage />)
  expect(screen.queryByText('Message de test')).toBeNull()
})
test('changement de compte réinitialise le brouillon de campagne et les filtres', async () => {
  login(['sms_send']);const {rerender}=render(<AdminSmsPage />)
  const textarea = screen.getByLabelText('2. Rédiger le message') as HTMLTextAreaElement
  fireEvent.change(textarea, { target: { value: 'Secret compte 1' } })
  expect(textarea.value).toBe('Secret compte 1')
  await act(async () => {
    useAuthStore.setState({ role: 'admin', user: { id: 2, permissions: ['sms_send'] } as any })
  })
  rerender(<AdminSmsPage />)
  expect((screen.getByLabelText('2. Rédiger le message') as HTMLTextAreaElement).value).toBe('')
})
test('liste personnalisée vide empêche la prévisualisation et numéro invalide dans alertes n’empêche pas l’enregistrement', async () => {
  login(['sms_send', 'sms_settings']);render(<AdminSmsPage />)
  fireEvent.click(screen.getByLabelText(/Liste personnalisée/))
  fireEvent.change(screen.getByLabelText('2. Rédiger le message'), { target: { value: 'Bonjour' } })
  expect((screen.getByRole('button', { name: 'Prévisualiser l’envoi' }) as HTMLButtonElement).disabled).toBe(true)
  fireEvent.change(screen.getByLabelText('Numéros de téléphone'), { target: { value: '70000001' } })
  expect((screen.getByRole('button', { name: 'Prévisualiser l’envoi' }) as HTMLButtonElement).disabled).toBe(false)
  fireEvent.click(screen.getByRole('button', { name: 'Alertes de commande' }))
  await screen.findByText('+22370000001')
  fireEvent.change(screen.getByLabelText('Nouveau numéro d’alerte'), { target: { value: 'abc' } })
  fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }))
  expect(screen.getByRole('alert').textContent).toContain('Numéro invalide')
  expect((screen.getByRole('button', { name: 'Enregistrer les numéros' }) as HTMLButtonElement).disabled).toBe(false)
})
