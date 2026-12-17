import { useEffect, useMemo, useRef, useState } from 'react'
import { Clock3, Send, Settings2, RefreshCw, MessageSquare, CheckCircle2, ArrowRight, ChevronLeft, ChevronRight, Loader2, Smartphone, Plus, Trash2, ShieldCheck, X } from 'lucide-react'
import { usePermissions } from '../../hooks/usePermissions'
import { useAuthStore } from '../../stores/authStore'
import { adminSmsService, SmsAudience, SmsCampaign, SmsHistory, SmsPreview, SmsSendResult } from '../../lib/api/adminSmsService'
import { normalizeSmsPhone, smsLength } from '../../utils/smsFormat'

const audiences: { value: SmsAudience; label: string; description: string }[] = [
  { value: 'all_clients', label: 'Clients', description: 'Comptes clients actifs' },
  { value: 'all_vendors', label: 'Vendeurs', description: 'Comptes vendeurs actifs' },
  { value: 'all_users', label: 'Tous les comptes', description: 'Tous les comptes actifs' },
  { value: 'custom', label: 'Liste personnalisée', description: 'Vos numéros de téléphone' },
]
type Tab = 'campaign' | 'history' | 'settings'
const inputClass = 'w-full rounded-xl border border-gray-200 bg-white px-3 py-3 text-sm text-gray-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100'
const buttonClass = 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50'
const formatDate = (date: string) => new Date(date).toLocaleString('fr-FR', { timeZone: 'Africa/Bamako', dateStyle: 'medium', timeStyle: 'short' })

export default function SmsWorkspace() {
  const { hasPermission } = usePermissions()
  const { user } = useAuthStore()
  const accountId = user?.id == null ? null : String(user.id)
  const canView = hasPermission('sms_view'), canSend = hasPermission('sms_send'), canSettings = hasPermission('sms_settings')
  const allowedTabs = ([canView && 'history', canSend && 'campaign', canSettings && 'settings'] as const).filter(Boolean) as Tab[]
  const [selectedTab, setSelectedTab] = useState<Tab>('history')
  const tab = allowedTabs.includes(selectedTab) ? selectedTab : allowedTabs[0]
  const [message, setMessage] = useState(''), [audience, setAudience] = useState<SmsAudience>('all_clients'), [customPhones, setCustomPhones] = useState('')
  const [previewState, setPreviewState] = useState<{ signature: string; data: SmsPreview } | null>(null)
  const [result, setResult] = useState<SmsSendResult | null>(null)
  const [campaignError, setCampaignError] = useState(''), [preparing, setPreparing] = useState(false), [sending, setSending] = useState(false)
  const busy = useRef(false), idempotency = useRef({ signature: '', key: '' }), accountRef = useRef(accountId)
  accountRef.current = accountId
  const canSendRef = useRef(canSend)
  canSendRef.current = canSend
  const [history, setHistory] = useState<SmsHistory | null>(null)
  const [historyError, setHistoryError] = useState(''), [historyLoading, setHistoryLoading] = useState(true)
  const [page, setPage] = useState(1), [status, setStatus] = useState(''), [phoneSearch, setPhoneSearch] = useState(''), [phoneFilter, setPhoneFilter] = useState(''), [revision, setRevision] = useState(0)
  const [phones, setPhones] = useState<string[]>([]), [newPhone, setNewPhone] = useState('')
  const [settingsLoading, setSettingsLoading] = useState(true), [settingsError, setSettingsError] = useState(''), [phoneInputError, setPhoneInputError] = useState(''), [settingsNotice, setSettingsNotice] = useState(''), [saving, setSaving] = useState(false)
  const [settingsLoaded, setSettingsLoaded] = useState(false)
  const length = smsLength(message)
  const parsedCustomPhones = useMemo(() => customPhones.split(/[\n,;]+/).map(p => p.trim()).filter(Boolean), [customPhones])
  const campaign: SmsCampaign = useMemo(() => ({ message: message.trim(), recipients: audience, ...(audience === 'custom' ? { custom_phones: parsedCustomPhones } : {}) }), [message, audience, parsedCustomPhones])
  const signature = JSON.stringify(campaign)
  const preview = previewState?.signature === signature ? previewState.data : null
  const canPreview = Boolean(message.trim()) && length.segments <= 10 && (audience !== 'custom' || parsedCustomPhones.length > 0) && !preparing && !sending
  const pageSize = history?.page_size || 25
  const totalPages = Math.max(1, Math.ceil((history?.count || 0) / pageSize))
  const hasActiveHistoryFilters = Boolean(status || phoneSearch.trim())

  // Isolation complète entre comptes
  useEffect(() => {
    setMessage(''); setAudience('all_clients'); setCustomPhones('')
    setPreviewState(null); setResult(null); setCampaignError('')
    setHistory(null); setHistoryError(''); setPage(1); setStatus(''); setPhoneSearch(''); setPhoneFilter('')
    setPhones([]); setNewPhone(''); setSettingsError(''); setPhoneInputError(''); setSettingsNotice(''); setSettingsLoaded(false)
    idempotency.current = { signature: '', key: '' }
  }, [accountId])

  useEffect(() => {
    if (!canSend) {
      setMessage(''); setCustomPhones(''); setPreviewState(null); setResult(null); setCampaignError('')
    }
  }, [canSend])

  useEffect(() => { const timer = setTimeout(() => { setPhoneFilter(phoneSearch.trim()); setPage(1) }, 350); return () => clearTimeout(timer) }, [phoneSearch])
  useEffect(() => {
    if (!canView || tab !== 'history') { setHistory(null); setHistoryError(''); return }
    let active = true
    setHistoryLoading(true); setHistoryError(''); setHistory(null)
    adminSmsService.history(page, status, phoneFilter).then(data => { if (active) setHistory(data) })
      .catch(error => { if (active) setHistoryError(error.message || 'Historique indisponible') })
      .finally(() => { if (active) setHistoryLoading(false) })
    return () => { active = false }
  }, [canView, tab, page, status, phoneFilter, revision, accountId])
  useEffect(() => {
    if (!canSettings || tab !== 'settings') { setPhones([]); setNewPhone(''); setSettingsLoaded(false); setSettingsError(''); setPhoneInputError(''); setSettingsNotice(''); return }
    let active = true
    setSettingsLoading(true); setSettingsLoaded(false); setSettingsError(''); setPhoneInputError(''); setSettingsNotice('')
    adminSmsService.settings().then(data => { if (active) { setPhones(data.phones); setSettingsLoaded(true) } })
      .catch(error => { if (active) setSettingsError(error.message) })
      .finally(() => { if (active) setSettingsLoading(false) })
    return () => { active = false }
  }, [canSettings, tab, accountId, revision])
  useEffect(() => { setPreviewState(null); setResult(null); setCampaignError('') }, [signature, canSend, accountId])

  async function prepareCampaign() {
    if (!canSend || !canPreview || busy.current) return
    const currentAccount = accountId
    busy.current = true; setPreparing(true); setCampaignError(''); setResult(null)
    try {
      const data = await adminSmsService.preview(campaign)
      if (accountRef.current === currentAccount && canSendRef.current) {
        setPreviewState({ signature, data })
      }
    }
    catch (error: any) {
      if (accountRef.current === currentAccount && canSendRef.current) setCampaignError(error.message)
    }
    finally { busy.current = false; setPreparing(false) }
  }
  async function sendCampaign() {
    if (!canSend || !preview || busy.current) return
    const currentAccount = accountId
    busy.current = true; setSending(true); setCampaignError('')
    if (idempotency.current.signature !== signature + preview.previewHash) idempotency.current = { signature: signature + preview.previewHash, key: crypto.randomUUID() }
    try {
      const sendResult = await adminSmsService.send(campaign, preview.previewHash, idempotency.current.key)
      if (accountRef.current === currentAccount && canSendRef.current) {
        setResult(sendResult); setPreviewState(null); setRevision(r => r + 1)
      }
    }
    catch (error: any) {
      if (accountRef.current === currentAccount && canSendRef.current) { setCampaignError(error.message); setPreviewState(null) }
    }
    finally { busy.current = false; setSending(false) }
  }
  async function saveSettings() {
    if (!canSettings || saving || !settingsLoaded) return
    setSaving(true); setSettingsError(''); setPhoneInputError(''); setSettingsNotice('')
    try { const data = await adminSmsService.saveSettings(phones); setPhones(data.phones); setSettingsNotice('Numéros d’alerte enregistrés.') }
    catch (error: any) { setSettingsError(error.message) }
    finally { setSaving(false) }
  }
  if (!allowedTabs.length) return <p role="alert" className="p-8 text-gray-500">Le Super Admin doit vous donner accès aux SMS.</p>
  return <div className="mx-auto max-w-7xl space-y-6 pb-10">
    <header className="flex flex-wrap items-start justify-between gap-4 border-b border-gray-200 pb-6">
      <div><div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-indigo-600"><MessageSquare size={15} /> Communication</div><h1 className="text-2xl font-bold tracking-tight text-gray-900">Vos SMS, au même endroit</h1><p className="mt-2 text-sm text-gray-500">Préparez vos campagnes et retrouvez les messages envoyés.</p></div>
      <div className="flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700"><ShieldCheck size={15} /> Accès selon vos permissions</div>
    </header>
    <nav aria-label="Espace SMS" className={`grid ${allowedTabs.length === 1 ? 'grid-cols-1' : allowedTabs.length === 2 ? 'grid-cols-2' : 'grid-cols-3'} gap-1 border-b border-gray-200 sm:flex`}>
      {allowedTabs.map(item => { const Icon = item === 'campaign' ? Send : item === 'history' ? Clock3 : Settings2; return <button key={item} type="button" aria-current={tab === item ? 'page' : undefined} onClick={() => setSelectedTab(item)} className={`inline-flex min-h-[44px] flex-col items-center justify-center gap-2 border-b-2 px-2 pb-3 pt-2 text-xs font-semibold transition-colors sm:flex-row sm:justify-start sm:px-4 sm:text-sm ${tab === item ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-gray-500 hover:text-gray-900'}`}><Icon size={16} />{item === 'campaign' ? 'Nouvelle campagne' : item === 'history' ? 'Historique des SMS' : 'Alertes de commande'}</button> })}
    </nav>
    {tab === 'campaign' && canSend && <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <form onSubmit={event => { event.preventDefault(); prepareCampaign() }} className="min-w-0 space-y-6 rounded-2xl bg-white p-5 ring-1 ring-gray-200 md:p-7">
        <fieldset disabled={sending || preparing} className="space-y-3"><legend className="mb-3 text-sm font-semibold text-gray-900">1. Choisir les destinataires</legend>
          <div className="grid gap-3 sm:grid-cols-2">{audiences.map(item => <label key={item.value} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${audience === item.value ? 'border-indigo-500 bg-indigo-50/60' : 'border-gray-200 hover:bg-gray-50'}`}><input type="radio" name="audience" value={item.value} checked={audience === item.value} onChange={() => setAudience(item.value)} className="mt-1 accent-indigo-600" /><span><span className="block text-sm font-semibold text-gray-900">{item.label}</span><span className="mt-1 block text-xs text-gray-500">{item.description}</span></span></label>)}</div>
          {audience === 'custom' && <div><label htmlFor="sms-phones" className="mb-2 block text-sm font-medium text-gray-700">Numéros de téléphone</label><textarea id="sms-phones" rows={4} className={inputClass + ' resize-y font-mono'} value={customPhones} onChange={event => setCustomPhones(event.target.value)} placeholder="Un numéro par ligne, par exemple +223XXXXXXXX" /><p className="mt-2 text-xs text-gray-500">Les doublons sont retirés. Les numéros maliens à 8 chiffres sont acceptés ({parsedCustomPhones.length} numéro{parsedCustomPhones.length > 1 ? 's' : ''} saisi{parsedCustomPhones.length > 1 ? 's' : ''}).</p></div>}
        </fieldset>
        <div><label htmlFor="sms-message" className="mb-3 block text-sm font-semibold text-gray-900">2. Rédiger le message</label><textarea id="sms-message" rows={6} maxLength={1600} disabled={sending || preparing} className={inputClass + ' resize-y leading-relaxed'} placeholder="Votre message à vos clients…" value={message} onChange={event => setMessage(event.target.value)} /><div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-gray-500"><span>{message.length} caractères · {length.encoding}</span><span>{length.segments} segment{length.segments > 1 ? 's' : ''} par destinataire</span></div></div>
        {campaignError && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{campaignError}</p>}
        {result && <div role="status" className={`rounded-xl p-4 text-sm ${result.failedCount ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800'}`}><p className="font-semibold">{result.message}</p><p className="mt-1">{result.totalTargeted} destinataires. Un SMS accepté par l’opérateur n’est pas une confirmation de livraison.</p>{canView && <button type="button" onClick={() => setSelectedTab('history')} className="mt-3 inline-flex items-center gap-2 font-semibold">Voir l’historique <ArrowRight size={15} /></button>}</div>}
        <div className="flex justify-end border-t border-gray-100 pt-5"><button type="submit" disabled={!canPreview} className={buttonClass + ' bg-indigo-600 text-white hover:bg-indigo-700'}>{preparing ? <Loader2 className="animate-spin" size={16} /> : <ArrowRight size={16} />}Prévisualiser l’envoi</button></div>
      </form>
      <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <div className="rounded-2xl bg-slate-900 p-5 text-white"><div className="mb-5 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-slate-400"><Smartphone size={15} /> Aperçu du message</div><div className="min-h-24 whitespace-pre-wrap break-words rounded-2xl rounded-tl-sm bg-white p-4 text-sm leading-relaxed text-gray-800">{message || 'Votre message apparaîtra ici.'}</div><p className="mt-4 text-xs text-slate-400">Aperçu indicatif du texte reçu.</p></div>
        <div className="rounded-2xl bg-white p-5 ring-1 ring-gray-200"><h2 className="text-sm font-semibold text-gray-900">Avant l’envoi</h2>{preview ? <><dl className="mt-4 space-y-3 text-sm"><div className="flex justify-between"><dt className="text-gray-500">Destinataires uniques</dt><dd className="font-semibold">{preview.recipientsCount}</dd></div><div className="flex justify-between"><dt className="text-gray-500">Segments au total</dt><dd className="font-semibold">{preview.totalSegments}</dd></div></dl><p className="mt-4 text-xs leading-relaxed text-gray-500">Le tarif dépend de votre contrat Orange. Vérifiez le tarif et le solde avant de confirmer.</p>{preview.simulated && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">Mode simulation : aucun SMS réel ne sera envoyé. En production, l’envoi exige une configuration active.</p>}<button type="button" onClick={sendCampaign} disabled={sending} className={buttonClass + ' mt-4 w-full bg-indigo-600 text-white hover:bg-indigo-700'}>{sending ? <Loader2 className="animate-spin" size={16} /> : <Send size={16} />}{sending ? 'Envoi en cours…' : preview.simulated ? 'Lancer la simulation' : `Confirmer l’envoi à ${preview.recipientsCount} numéros`}</button></> : <p className="mt-3 text-sm leading-relaxed text-gray-500">Prévisualisez pour connaître le nombre exact de destinataires et de segments. Aucune campagne ne part à cette étape.</p>}</div>
      </aside>
    </div>}
    {tab === 'history' && canView && <section className="overflow-hidden rounded-2xl bg-white ring-1 ring-gray-200">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-100 p-5"><div><h2 className="font-semibold text-gray-900">Historique des SMS</h2><p className="mt-1 text-xs text-gray-500">{history ? `${history.count} messages · heures de Bamako` : 'Campagnes et alertes automatiques'}</p></div><button type="button" disabled={historyLoading} onClick={() => setRevision(r => r + 1)} className={buttonClass + ' bg-gray-100 text-gray-700 hover:bg-gray-200'}><RefreshCw size={16} className={historyLoading ? 'animate-spin' : ''} />Actualiser l’historique</button></div>
      <div className="flex flex-wrap items-center gap-3 border-b border-gray-100 p-5"><input aria-label="Rechercher un numéro" placeholder="Rechercher un numéro…" value={phoneSearch} onChange={event => setPhoneSearch(event.target.value)} className={inputClass + ' sm:max-w-xs'} /><select aria-label="Statut des SMS" value={status} onChange={event => { setStatus(event.target.value); setPage(1) }} className={inputClass + ' sm:max-w-[200px]'}><option value="">Tous les statuts</option><option value="success">Acceptés opérateur</option><option value="failed">Échecs</option><option value="simulated">Simulations</option></select>{hasActiveHistoryFilters && <button type="button" onClick={() => { setPhoneSearch(''); setPhoneFilter(''); setStatus(''); setPage(1) }} className={buttonClass + ' border border-gray-200 bg-white text-gray-600 hover:bg-gray-50'}><X size={15} />Réinitialiser</button>}</div>
      {historyLoading ? <p role="status" className="flex items-center justify-center gap-2 p-12 text-sm text-gray-500"><Loader2 size={18} className="animate-spin" />Chargement de l’historique…</p> : historyError ? <p role="alert" className="m-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">{historyError}</p> : !history?.results.length ? <div className="p-12 text-center"><Clock3 size={28} className="mx-auto mb-3 text-gray-300" /><p className="text-sm text-gray-500">Aucun SMS pour ces filtres.</p></div> : <><div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm"><thead className="bg-gray-50 text-xs text-gray-500"><tr><th className="px-5 py-3 font-medium">Date et destinataire</th><th className="px-5 py-3 font-medium">Message</th><th className="px-5 py-3 font-medium">Statut</th></tr></thead><tbody className="divide-y divide-gray-100">{history.results.map(log => <tr key={log.id} className="align-top hover:bg-gray-50/60"><td className="whitespace-nowrap px-5 py-4"><p className="font-medium text-gray-900">{log.phone}</p><p className="mt-1 text-xs text-gray-500">{formatDate(log.created_at)}</p></td><td className="max-w-xl px-5 py-4"><details><summary title="Ouvrir le message complet" className="list-none cursor-pointer text-gray-700"><span className="line-clamp-2 break-words">{log.message}</span></summary><p className="mt-3 whitespace-pre-wrap break-words text-gray-600">{log.message}</p></details></td><td className="whitespace-nowrap px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${log.simulated ? 'bg-slate-100 text-slate-600' : log.status === 'success' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>{log.simulated ? 'Simulation' : log.status === 'success' ? 'Accepté opérateur' : 'Échec'}</span></td></tr>)}</tbody></table></div><div className="flex items-center justify-between gap-3 border-t border-gray-100 p-5 text-sm text-gray-500"><span>Page {page} sur {totalPages}</span><div className="flex gap-2"><button type="button" aria-label="Page précédente" disabled={page <= 1} onClick={() => setPage(p => p - 1)} className={buttonClass + ' bg-gray-100'}><ChevronLeft size={17} /></button><button type="button" aria-label="Page suivante" disabled={page * pageSize >= history.count} onClick={() => setPage(p => p + 1)} className={buttonClass + ' bg-gray-100'}><ChevronRight size={17} /></button></div></div></>}
    </section>}
    {tab === 'settings' && canSettings && <section className="max-w-3xl space-y-5 rounded-2xl bg-white p-5 ring-1 ring-gray-200 md:p-7"><div><h2 className="font-semibold text-gray-900">Qui reçoit les alertes de commande ?</h2><p className="mt-2 text-sm leading-relaxed text-gray-500">Ces numéros reçoivent les notifications automatiques. Ils ne définissent pas les destinataires de vos campagnes.</p></div>
      {settingsLoading ? <p role="status" className="text-sm text-gray-500">Chargement des numéros…</p> : <><form className="flex flex-wrap gap-3" onSubmit={event => { event.preventDefault(); const phone = normalizeSmsPhone(newPhone); if (!phone) { setPhoneInputError('Numéro invalide. Utilisez le format international ou 8 chiffres pour le Mali.'); return } setPhones(p => [...new Set([...p, phone])]); setNewPhone(''); setPhoneInputError(''); setSettingsNotice('') }}><input aria-label="Nouveau numéro d’alerte" value={newPhone} onChange={event => { setNewPhone(event.target.value); if (phoneInputError) setPhoneInputError('') }} placeholder="+223XXXXXXXX" className={inputClass + ' sm:max-w-xs'} /><button type="submit" className={buttonClass + ' bg-indigo-50 text-indigo-700'}><Plus size={16} />Ajouter</button></form>{phoneInputError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{phoneInputError}</p>}<ul className="divide-y divide-gray-100">{phones.map(phone => <li key={phone} className="flex items-center justify-between py-3"><span className="font-mono text-sm text-gray-700">{phone}</span><button type="button" aria-label={`Retirer ${phone}`} onClick={() => setPhones(p => p.filter(value => value !== phone))} className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg p-3 text-gray-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={17} /></button></li>)}</ul>{!phones.length && <p className="text-sm text-amber-700">Sans numéro enregistré, les numéros de secours du système seront utilisés.</p>}<button type="button" disabled={!settingsLoaded || saving} onClick={saveSettings} className={buttonClass + ' bg-indigo-600 text-white hover:bg-indigo-700'}>{saving ? <Loader2 className="animate-spin" size={16} /> : <CheckCircle2 size={16} />}Enregistrer les numéros</button></>}
      {settingsError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{settingsError}<button type="button" onClick={() => setRevision(r => r + 1)} className="ml-3 underline">Réessayer</button></p>}{settingsNotice && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{settingsNotice}</p>}
    </section>}
  </div>
}
