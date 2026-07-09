import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { Trash2, Mail, ShieldAlert, ArrowLeft, CheckCircle } from 'lucide-react'

export const DeleteAccountPage: React.FC = () => {
  const [email, setEmail] = useState('')
  const [reason, setReason] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [loading, setLoading] = useState(false)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!email || !confirm) return

    setLoading(true)
    // Simulate API request to register account deletion request
    setTimeout(() => {
      setLoading(false)
      setSubmitted(true)
    }, 1200)
  }

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8 flex flex-col justify-center">
      <div className="max-w-md w-full mx-auto bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden">
        {/* Header decoration */}
        <div className="bg-gradient-to-r from-red-600 to-rose-600 h-2" />

        <div className="p-8">
          <div className="mb-6">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-gray-900 transition-colors"
            >
              <ArrowLeft size={16} />
              Retour à l'accueil
            </Link>
          </div>

          <div className="text-center mb-8">
            <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-4 border border-red-100">
              <Trash2 className="w-8 h-8 text-red-600" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900">Suppression de compte</h1>
            <p className="text-gray-500 text-sm mt-2">
              Demandez la suppression définitive de votre compte BuyMore et de toutes vos données personnelles.
            </p>
          </div>

          {submitted ? (
            <div className="text-center py-6 space-y-4">
              <div className="w-12 h-12 bg-green-50 rounded-full flex items-center justify-center mx-auto border border-green-100">
                <CheckCircle className="w-6 h-6 text-green-600" />
              </div>
              <h3 className="text-lg font-semibold text-gray-950">Demande enregistrée</h3>
              <p className="text-sm text-gray-600 leading-relaxed">
                Votre demande de suppression de compte pour <strong>{email}</strong> a bien été prise en compte. 
                Toutes vos données associées seront définitivement effacées sous 48 heures conformément à notre charte de confidentialité.
              </p>
              <div className="pt-4">
                <Link
                  to="/"
                  className="inline-block px-6 py-2.5 bg-gray-900 hover:bg-gray-800 text-white font-medium rounded-xl transition-all shadow-sm text-sm"
                >
                  Fermer
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="bg-amber-50 border border-amber-100 rounded-xl p-4 flex gap-3 text-amber-800">
                <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="text-xs space-y-1">
                  <p className="font-semibold">Action irréversible :</p>
                  <p>La suppression du compte entraînera la perte définitive de votre historique de commandes, de vos coupons actifs, ainsi que de vos boutiques/produits si vous êtes vendeur.</p>
                </div>
              </div>

              <div>
                <label htmlFor="email" className="block text-sm font-semibold text-gray-700 mb-1.5">
                  Adresse e-mail associée à votre compte :
                </label>
                <div className="relative">
                  <input
                    type="email"
                    id="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="exemple@email.com"
                    className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all text-sm"
                  />
                  <Mail className="absolute left-3.5 top-3 w-4 h-4 text-gray-400" />
                </div>
              </div>

              <div>
                <label htmlFor="reason" className="block text-sm font-semibold text-gray-700 mb-1.5">
                  Pourquoi souhaitez-vous nous quitter ? (Facultatif) :
                </label>
                <textarea
                  id="reason"
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Dites-nous comment nous améliorer..."
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all text-sm resize-none"
                />
              </div>

              <div className="relative flex items-start">
                <div className="flex items-center h-5">
                  <input
                    id="confirm"
                    type="checkbox"
                    required
                    checked={confirm}
                    onChange={(e) => setConfirm(e.target.checked)}
                    className="h-4 w-4 text-red-600 border-gray-300 rounded focus:ring-red-500"
                  />
                </div>
                <div className="ml-3 text-xs">
                  <label htmlFor="confirm" className="font-medium text-gray-700">
                    Je confirme vouloir supprimer mon compte et toutes mes données personnelles associées.
                  </label>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || !confirm}
                className="w-full py-3 bg-red-600 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-xl transition-all shadow-md hover:shadow-lg shadow-red-500/10 flex justify-center items-center gap-2 text-sm"
              >
                {loading ? 'Traitement en cours...' : 'Demander la suppression de mes données'}
              </button>

              <div className="text-center text-xs text-gray-400">
                Vous pouvez également nous contacter directement via{' '}
                <a href="mailto:vente@buymore.ml" className="underline hover:text-gray-600">
                  vente@buymore.ml
                </a>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
export default DeleteAccountPage;
