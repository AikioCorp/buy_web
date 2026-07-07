import React, { useState, useEffect } from 'react';
import { useToast } from '../../../components/Toast';
import { apiClient } from '../../../lib/api/apiClient';
import { 
  Settings, Send, Smartphone, Users, CheckCircle, 
  AlertCircle, Trash2, Plus, Loader2, MessageSquare
} from 'lucide-react';

const AdminSmsPage: React.FC = () => {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<'settings' | 'campaign'>('settings');

  // État pour les paramètres SMS
  const [adminPhones, setAdminPhones] = useState<string[]>([]);
  const [newPhone, setNewPhone] = useState('');
  const [loadingSettings, setLoadingSettings] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  // État pour l'envoi en masse
  const [message, setMessage] = useState('');
  const [recipients, setRecipients] = useState<'all_clients' | 'all_vendors' | 'all_users' | 'custom'>('all_clients');
  const [customPhones, setCustomPhones] = useState('');
  const [sendingSms, setSendingSms] = useState(false);
  const [sendResult, setSendResult] = useState<{
    success: boolean;
    sentCount: number;
    failedCount: number;
    totalTargeted: number;
    message: string;
  } | null>(null);

  // Récupérer les paramètres au chargement
  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    setLoadingSettings(true);
    try {
      const response = await apiClient.get<{ success: boolean; phones: string[] }>('/api/admin/sms/settings');
      if (response.data && response.data.success) {
        setAdminPhones(response.data.phones);
      } else {
        showToast(response.error || 'Erreur lors du chargement des paramètres', 'error');
      }
    } catch (err: any) {
      showToast('Erreur de connexion lors du chargement des paramètres', 'error');
    } finally {
      setLoadingSettings(false);
    }
  };

  const handleAddPhone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPhone.trim()) return;

    // Simple validation de format international standard
    const phoneRegex = /^\+?[1-9]\d{1,14}$/;
    const cleanPhone = newPhone.trim().replace(/\s+/g, '');
    if (!phoneRegex.test(cleanPhone)) {
      showToast('Format de numéro de téléphone invalide (ex: +22370796969 ou 22370796969)', 'error');
      return;
    }

    if (adminPhones.includes(cleanPhone)) {
      showToast('Ce numéro est déjà configuré', 'warning');
      return;
    }

    setAdminPhones([...adminPhones, cleanPhone]);
    setNewPhone('');
  };

  const handleRemovePhone = (phoneToRemove: string) => {
    setAdminPhones(adminPhones.filter(p => p !== phoneToRemove));
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    try {
      const response = await apiClient.post<{ success: boolean; message: string; phones: string[] }>(
        '/api/admin/sms/settings',
        { phones: adminPhones }
      );
      if (response.data && response.data.success) {
        showToast('Paramètres SMS mis à jour avec succès !', 'success');
        setAdminPhones(response.data.phones);
      } else {
        showToast(response.error || 'Erreur lors de l\'enregistrement', 'error');
      }
    } catch (err) {
      showToast('Erreur de connexion lors de l\'enregistrement', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSendCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) {
      showToast('Le message du SMS ne peut pas être vide', 'error');
      return;
    }

    let payload: any = {
      message: message.trim(),
      recipients
    };

    if (recipients === 'custom') {
      if (!customPhones.trim()) {
        showToast('Veuillez entrer au moins un numéro de téléphone', 'error');
        return;
      }
      // Séparer les numéros par virgule ou retour à la ligne
      const phonesArray = customPhones
        .split(/[\n,]+/)
        .map(p => p.trim().replace(/\s+/g, ''))
        .filter(Boolean);
      
      payload.custom_phones = phonesArray;
    }

    setSendingSms(true);
    setSendResult(null);
    try {
      const response = await apiClient.post<{
        success: boolean;
        sentCount: number;
        failedCount: number;
        totalTargeted: number;
        message: string;
      }>('/api/admin/sms/send-bulk', payload);

      if (response.data && response.data.success) {
        showToast('Campagne SMS traitée avec succès !', 'success');
        setSendResult({
          success: true,
          sentCount: response.data.sentCount,
          failedCount: response.data.failedCount,
          totalTargeted: response.data.totalTargeted,
          message: response.data.message
        });
        // Réinitialiser le formulaire
        setMessage('');
        setCustomPhones('');
      } else {
        showToast(response.error || 'Erreur lors de l\'envoi de la campagne', 'error');
      }
    } catch (err) {
      showToast('Erreur de connexion lors de l\'envoi des SMS', 'error');
    } finally {
      setSendingSms(false);
    }
  };

  const smsCharCount = message.length;
  const smsSegments = Math.ceil(smsCharCount / 160) || 1;

  return (
    <div className="space-y-6 max-w-5xl mx-auto px-4 py-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-gray-200 pb-5">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-gray-900 flex items-center gap-2">
            <MessageSquare className="text-red-500 h-8 w-8" />
            Portail SMS & Marketing
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Configurez les alertes d'administration et envoyez des SMS personnalisés ou promotionnels à vos clients et vendeurs.
          </p>
        </div>
      </div>

      {/* Navigation Onglets */}
      <div className="flex border-b border-gray-200">
        <button
          onClick={() => setActiveTab('settings')}
          className={`flex items-center gap-2 px-6 py-3 border-b-2 font-medium text-sm transition-all ${
            activeTab === 'settings'
              ? 'border-red-600 text-red-600 bg-red-50/50 rounded-t-lg'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
          }`}
        >
          <Settings size={18} />
          Configuration Notifications
        </button>
        <button
          onClick={() => setActiveTab('campaign')}
          className={`flex items-center gap-2 px-6 py-3 border-b-2 font-medium text-sm transition-all ${
            activeTab === 'campaign'
              ? 'border-red-600 text-red-600 bg-red-50/50 rounded-t-lg'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
          }`}
        >
          <Send size={18} />
          Campagne SMS / Envoi en masse
        </button>
      </div>

      {/* Contenu Onglets */}
      <div className="grid grid-cols-1 gap-6">
        {activeTab === 'settings' && (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-xl shadow-gray-100/50 p-6 md:p-8 space-y-6">
            <div>
              <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                <Smartphone className="text-red-500" />
                Numéros Recevant les Alertes Administrateur
              </h2>
              <p className="text-sm text-gray-500 mt-1">
                Ces numéros recevront des SMS automatiques lors de la création d'une nouvelle commande sur la plateforme.
              </p>
            </div>

            {loadingSettings ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="animate-spin text-red-500 h-8 w-8" />
                <span className="ml-2 text-gray-500">Chargement de la configuration...</span>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Formulaire d'ajout */}
                <form onSubmit={handleAddPhone} className="flex flex-col sm:flex-row gap-3">
                  <div className="flex-1 relative">
                    <input
                      type="text"
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                      placeholder="Ex: +22370796969"
                      className="w-full pl-4 pr-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-red-500/20 focus:border-red-500 outline-none transition-all placeholder:text-gray-400"
                    />
                  </div>
                  <button
                    type="submit"
                    className="flex items-center justify-center gap-2 px-6 py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl font-medium transition-colors shadow-md shadow-red-500/10"
                  >
                    <Plus size={18} />
                    Ajouter
                  </button>
                </form>

                {/* Liste des numéros */}
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-gray-700">Numéros Actuellement Configurés ({adminPhones.length})</h3>
                  {adminPhones.length === 0 ? (
                    <div className="flex items-center gap-2 p-4 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl">
                      <AlertCircle size={20} />
                      <p className="text-sm">Aucun numéro configuré. Les alertes utiliseront les numéros par défaut du système.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      {adminPhones.map((phone) => (
                        <div
                          key={phone}
                          className="flex items-center justify-between p-3 bg-gray-50 border border-gray-100 rounded-xl hover:border-gray-200 transition-all group"
                        >
                          <div className="flex items-center gap-2">
                            <Smartphone size={16} className="text-gray-400" />
                            <span className="font-mono text-gray-800 font-medium">{phone}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemovePhone(phone)}
                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all opacity-0 group-hover:opacity-100 focus:opacity-100"
                            title="Supprimer"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Enregistrer */}
                <div className="border-t border-gray-100 pt-6 flex justify-end">
                  <button
                    type="button"
                    onClick={handleSaveSettings}
                    disabled={savingSettings}
                    className="flex items-center justify-center gap-2 px-8 py-3 bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700 text-white rounded-xl font-bold transition-all shadow-lg shadow-red-500/25 disabled:opacity-50"
                  >
                    {savingSettings ? (
                      <>
                        <Loader2 className="animate-spin" size={18} />
                        Enregistrement...
                      </>
                    ) : (
                      <>
                        <CheckCircle size={18} />
                        Enregistrer la Configuration
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'campaign' && (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-xl shadow-gray-100/50 p-6 md:p-8 space-y-6">
            <div>
              <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                <Send className="text-red-500" />
                Envoyer une Campagne SMS en Masse
              </h2>
              <p className="text-sm text-gray-500 mt-1">
                Rédigez un SMS personnalisé et sélectionnez l'audience cible pour l'envoi immédiat.
              </p>
            </div>

            <form onSubmit={handleSendCampaign} className="space-y-6">
              {/* Audience cible */}
              <div className="space-y-2">
                <label className="block text-sm font-semibold text-gray-700 flex items-center gap-1.5">
                  <Users size={16} className="text-gray-400" />
                  Destinataires
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                  {[
                    { id: 'all_clients', label: 'Tous les Clients', desc: 'Abonnés/Acheteurs' },
                    { id: 'all_vendors', label: 'Tous les Vendeurs', desc: 'Boutiques actives' },
                    { id: 'all_users', label: 'Tous les Comptes', desc: 'Clients + Vendeurs' },
                    { id: 'custom', label: 'Liste Personnalisée', desc: 'Numéros manuels' }
                  ].map((target) => (
                    <label
                      key={target.id}
                      className={`flex flex-col p-4 border rounded-xl cursor-pointer transition-all ${
                        recipients === target.id
                          ? 'border-red-500 bg-red-50/20 ring-1 ring-red-500'
                          : 'border-gray-200 hover:border-gray-300 bg-white'
                      }`}
                    >
                      <input
                        type="radio"
                        name="recipients"
                        value={target.id}
                        checked={recipients === target.id}
                        onChange={() => setRecipients(target.id as any)}
                        className="sr-only"
                      />
                      <span className={`font-semibold text-sm ${recipients === target.id ? 'text-red-700' : 'text-gray-800'}`}>
                        {target.label}
                      </span>
                      <span className="text-xs text-gray-400 mt-1">{target.desc}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Numéros personnalisés si applicable */}
              {recipients === 'custom' && (
                <div className="space-y-2 animate-fadeIn">
                  <label className="block text-sm font-semibold text-gray-700">
                    Saisir les Numéros de Téléphone (séparés par virgules ou retours à la ligne)
                  </label>
                  <textarea
                    value={customPhones}
                    onChange={(e) => setCustomPhones(e.target.value)}
                    rows={3}
                    placeholder="Ex: +22370796969, +22377004568"
                    className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-red-500/20 focus:border-red-500 outline-none transition-all placeholder:text-gray-400 font-mono text-sm"
                  />
                  <p className="text-xs text-gray-400">Le préfixe pays est recommandé (ex: +223 pour le Mali).</p>
                </div>
              )}

              {/* Message SMS */}
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <label className="block text-sm font-semibold text-gray-700">
                    Contenu du Message SMS
                  </label>
                  <span className={`text-xs font-medium ${smsCharCount > 160 ? 'text-amber-600' : 'text-gray-400'}`}>
                    {smsCharCount} caractères | {smsSegments} segment(s) ({160 - (smsCharCount % 160)} restants dans ce segment)
                  </span>
                </div>
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  rows={5}
                  placeholder="Rédigez votre message promotionnel ou informationnel ici..."
                  className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-red-500/20 focus:border-red-500 outline-none transition-all placeholder:text-gray-400 text-gray-800"
                />
                <p className="text-xs text-gray-400 leading-relaxed">
                  ⚠️ 1 segment standard = 160 caractères. L'utilisation de caractères spéciaux ou d'emojis peut réduire la taille à 70 caractères par segment (Unicode).
                </p>
              </div>

              {/* Résultats d'envoi de campagne */}
              {sendResult && (
                <div className={`p-4 rounded-xl border flex gap-3 ${
                  sendResult.failedCount === 0 ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-amber-50 border-amber-200 text-amber-800'
                }`}>
                  {sendResult.failedCount === 0 ? <CheckCircle className="text-emerald-600 flex-shrink-0" size={24} /> : <AlertCircle className="text-amber-600 flex-shrink-0" size={24} />}
                  <div>
                    <h4 className="font-bold text-sm">Rapport de diffusion</h4>
                    <p className="text-xs mt-0.5">{sendResult.message}</p>
                    <div className="flex gap-4 mt-2 text-xs font-semibold">
                      <span className="text-emerald-700">✓ Envois réussis : {sendResult.sentCount}</span>
                      {sendResult.failedCount > 0 && <span className="text-red-700">✗ Échecs : {sendResult.failedCount}</span>}
                    </div>
                  </div>
                </div>
              )}

              {/* Envoyer */}
              <div className="flex justify-end pt-4 border-t border-gray-100">
                <button
                  type="submit"
                  disabled={sendingSms}
                  className="flex items-center justify-center gap-2 px-10 py-4 bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700 text-white rounded-xl font-bold transition-all shadow-lg shadow-red-500/25 disabled:opacity-50 w-full sm:w-auto"
                >
                  {sendingSms ? (
                    <>
                      <Loader2 className="animate-spin" size={20} />
                      Envoi en cours...
                    </>
                  ) : (
                    <>
                      <Send size={20} />
                      Diffuser la Campagne SMS
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminSmsPage;
