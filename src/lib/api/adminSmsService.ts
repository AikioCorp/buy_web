import { apiClient } from './apiClient'
export type SmsAudience = 'all_clients' | 'all_vendors' | 'all_users' | 'custom'
export interface SmsCampaign { message: string; recipients: SmsAudience; custom_phones?: string[] }
export interface SmsPreview { recipientsCount: number; segments: number; totalSegments: number; encoding: string; previewHash: string; simulated: boolean }
export interface SmsLog { id: string; phone: string; message: string; status: 'success' | 'failed'; simulated: boolean; created_at: string }
export interface SmsHistory { results: SmsLog[]; count: number; page: number; page_size: number }
export interface SmsSendResult { sentCount: number; failedCount: number; totalTargeted: number; simulated: boolean; message: string }
async function unwrap<T>(response: { data?: T; error?: string }): Promise<T> {
  if (response.error) throw new Error(response.error)
  if (!response.data) throw new Error('Réponse SMS indisponible')
  return response.data
}
export const adminSmsService = {
  async history(page: number, status: string, phone: string) {
    const query = new URLSearchParams({ page: String(page), page_size: '25' })
    if (status) query.set('status', status)
    if (phone) query.set('phone', phone)
    return unwrap(await apiClient.get<SmsHistory>(`/api/admin/sms/history?${query}`))
  },
  async preview(campaign: SmsCampaign) { return unwrap(await apiClient.post<SmsPreview>('/api/admin/sms/preview', campaign)) },
  async send(campaign: SmsCampaign, previewHash: string, key: string) {
    return unwrap(await apiClient.post<SmsSendResult>('/api/admin/sms/send-bulk', { ...campaign, previewHash }, { headers: { 'Idempotency-Key': key } }))
  },
  async settings() { return unwrap(await apiClient.get<{ phones: string[] }>('/api/admin/sms/settings')) },
  async saveSettings(phones: string[]) { return unwrap(await apiClient.post<{ phones: string[] }>('/api/admin/sms/settings', { phones })) },
}
