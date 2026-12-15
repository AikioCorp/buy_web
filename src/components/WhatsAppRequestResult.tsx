import type { WhatsAppRequestReceipt } from '@/lib/whatsappRequest'
import { formatPrice } from '@/lib/utils'

export function WhatsAppRequestResult({ receipt }: { receipt: WhatsAppRequestReceipt }) {
  return (
    <div role="status" className="mt-3 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-900">
      <p className="font-semibold">
        Demande #{receipt.reference} enregistrée{receipt.requestOnly ? ', à confirmer.' : '.'}
      </p>
      <p>
        {receipt.stockReserved ? 'Stock réservé.' : 'Stock non réservé.'}{' '}
        {receipt.whatsappSent ? 'Message WhatsApp envoyé.' : 'Aucun message WhatsApp envoyé.'}
      </p>
      <p>Sous-total : {formatPrice(receipt.subtotal, 'XOF')} · Livraison : {formatPrice(receipt.delivery, 'XOF')}</p>
      <p className="font-semibold">Total serveur : {formatPrice(receipt.total, 'XOF')}</p>
      <a href={receipt.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block underline font-semibold">
        Ouvrir WhatsApp pour confirmer
      </a>
    </div>
  )
}
