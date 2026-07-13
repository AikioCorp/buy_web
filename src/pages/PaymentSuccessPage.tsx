import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CheckCircle, Loader2, Smartphone } from 'lucide-react'

/**
 * Page de retour après paiement (succès).
 * InTouch/Wave redirige ici avec ?order=ORDER_NUMBER (&channel=app si le
 * paiement a été initié depuis l'application mobile).
 *
 * ⚠️ La redirection navigateur n'est PAS une preuve de paiement : la
 * confirmation définitive vient du webhook InTouch côté serveur. On affiche
 * donc "en cours de confirmation" et on route vers la page de statut (web)
 * ou vers l'application (mobile).
 */
export function PaymentSuccessPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  const orderNumber = searchParams.get('order')
  const provider    = searchParams.get('provider') || 'orange_money'  // opérateur réel, pas wave hardcodé
  const fromApp     = searchParams.get('channel') === 'app'
  const storedTxId    = sessionStorage.getItem('pending_payment_tx')
  const storedOrderId = sessionStorage.getItem('pending_payment_order')

  useEffect(() => {
    sessionStorage.removeItem('pending_payment_tx')
    sessionStorage.removeItem('pending_payment_order')

    // Paiement initié depuis l'app mobile : on reste sur cette page — la
    // confirmation se fait dans l'application (qui sonde le statut).
    if (fromApp) return

    const timer = setTimeout(() => {
      if (storedTxId && storedOrderId) {
        navigate(`/payment/status?transaction_id=${storedTxId}&order_id=${storedOrderId}&provider=${provider}`, { replace: true })
      } else {
        navigate('/client/orders', { replace: true })
      }
    }, 1500)

    return () => clearTimeout(timer)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-lg p-8 max-w-md w-full text-center">
        <CheckCircle className="h-14 w-14 text-green-500 mx-auto mb-4" />
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Paiement effectué</h1>
        <p className="text-gray-500 mb-4">
          {orderNumber ? `Commande ${orderNumber} — ` : ''}
          {fromApp
            ? 'Retournez sur l\'application BuyMore : la confirmation y est automatique.'
            : 'Vérification du statut en cours…'}
        </p>

        {fromApp ? (
          <a
            href={`com.buymore.app://payment/success?order=${encodeURIComponent(orderNumber || '')}`}
            className="inline-flex items-center justify-center gap-2 w-full py-3 bg-[#0f4c2b] text-white rounded-xl font-semibold hover:bg-[#0a3a20]"
          >
            <Smartphone className="h-5 w-5" />
            Retourner à l'application
          </a>
        ) : (
          <div className="flex justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
          </div>
        )}
      </div>
    </div>
  )
}
