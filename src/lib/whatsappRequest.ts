import { useRef, useState } from 'react'
import { ordersService } from '@/lib/api/ordersService'
import { generateIdempotencyKey } from '@/lib/idempotency'
import { formatPrice } from '@/lib/utils'
import analytics from '@/lib/analytics/tracker'

export interface RequestItem {
  product_id: number
  quantity: number
  variant_id?: number
}

export interface GuestWhatsAppInput {
  customerName: string
  customerPhone: string
}

export interface WhatsAppRequestReceipt {
  reference: string
  subtotal: number
  delivery: number
  total: number
  url: string
  checkoutKind: string
  requestOnly: boolean
  stockReserved: boolean
  whatsappSent: boolean
}

const MAX_INT32 = 2147483647
const MAX_CART_LINES = 100
const MAX_LINE_QUANTITY = 100
const MAX_CUSTOMER_NAME_LENGTH = 200

const amount = (value: unknown) => {
  if ((typeof value !== 'string' && typeof value !== 'number') || value === '') {
    throw new Error('Montants serveur manquants. Ne renvoyez pas la demande ; contactez BuyMore.')
  }
  const number = Number(value)
  if (!Number.isFinite(number) || number < 0) {
    throw new Error('Montants serveur invalides. Ne renvoyez pas la demande ; contactez BuyMore.')
  }
  return number
}

export function normalizeGuestPhone(phone: string): string {
  const cleaned = phone.trim().replace(/[\s()-]/g, '')
  if (/^[679]\d{7}$/.test(cleaned)) {
    return `+223${cleaned}`
  }
  if (/^223[679]\d{7}$/.test(cleaned)) {
    return `+${cleaned}`
  }
  return cleaned
}

export function validateGuestPhone(phone: string): boolean {
  const normalized = normalizeGuestPhone(phone)
  return /^\+223[679]\d{7}$/.test(normalized)
}

export async function createWhatsAppRequest(
  items: RequestItem[],
  authenticated: boolean,
  guest?: GuestWhatsAppInput,
  idempotencyKey?: string,
): Promise<WhatsAppRequestReceipt> {
  if (
    !items.length ||
    items.length > MAX_CART_LINES ||
    items.some(
      (i) =>
        !Number.isSafeInteger(i.product_id) ||
        i.product_id <= 0 ||
        i.product_id > MAX_INT32 ||
        !Number.isSafeInteger(i.quantity) ||
        i.quantity <= 0 ||
        i.quantity > MAX_LINE_QUANTITY ||
        (i.variant_id !== undefined &&
          (!Number.isSafeInteger(i.variant_id) || i.variant_id <= 0 || i.variant_id > MAX_INT32)),
    )
  ) {
    throw new Error('Panier invalide : vérifiez les articles et les quantités entières (1 à 100).')
  }

  const seenKeys = new Set<string>()
  const normalizedItems: RequestItem[] = items.map((item) => {
    const key = `${item.product_id}:${item.variant_id ?? 0}`
    if (seenKeys.has(key)) {
      throw new Error('Panier invalide : ligne produit/variante en double.')
    }
    seenKeys.add(key)
    return item.variant_id ? { product_id: item.product_id, quantity: item.quantity, variant_id: item.variant_id } : { product_id: item.product_id, quantity: item.quantity }
  })

  let customerName = ''
  let normalizedPhone = ''

  if (!authenticated) {
    customerName = (guest?.customerName || '').trim()
    if (!customerName || customerName.length > MAX_CUSTOMER_NAME_LENGTH) {
      throw new Error('Nom complet requis (1 à 200 caractères).')
    }
    normalizedPhone = normalizeGuestPhone(guest?.customerPhone || '')
    if (!/^\+223[679]\d{7}$/.test(normalizedPhone)) {
      throw new Error('Numéro de téléphone malien invalide.')
    }
  }

  const requestOptions = idempotencyKey ? { idempotencyKey } : undefined
  const response = authenticated
    ? await ordersService.createWhatsAppOrder({ items: normalizedItems, order_source: 'website' }, requestOptions)
    : await ordersService.createGuestWhatsAppOrder(
        {
          items: normalizedItems,
          customer_name: customerName,
          customer_phone: normalizedPhone,
          order_source: 'website',
        },
        requestOptions,
      )

  if (response.error || response.status < 200 || response.status >= 300) {
    throw new Error(response.error || 'Impossible de créer la demande. Veuillez réessayer.')
  }

  const envelope = response.data as any
  const order = envelope?.data !== undefined ? envelope.data : envelope
  if (envelope?.success === false || !order?.id || !Array.isArray(order.items) || !order.items.length) {
    throw new Error('Confirmation serveur incomplète. Ne renvoyez pas la demande ; contactez BuyMore.')
  }

  const reference = String(order.order_number || order.id)
  const subtotal = amount(order.subtotal)
  const delivery = amount(order.delivery_fee)
  const total = amount(order.total_amount)
  const checkoutKind = typeof order.checkout_kind === 'string' && order.checkout_kind ? order.checkout_kind : 'whatsapp_request'
  const requestOnly = order.request_only !== undefined ? Boolean(order.request_only) : true
  const stockReserved = order.stock_reserved !== undefined ? Boolean(order.stock_reserved) : false
  const whatsappSent = order.whatsapp_sent !== undefined ? Boolean(order.whatsapp_sent) : false

  const lines = order.items
    .map(
      (item: any) =>
        `• ${item.product_name || item.product?.name || `Produit ${item.product_id}`} — quantité : ${item.quantity}${item.variant_id ? ` (variante ${item.variant_id})` : ''}`,
    )
    .join('\n')

  const stockNote = stockReserved ? 'Stock réservé.' : 'Demande à confirmer, stock non réservé.'
  const contactLines = `${customerName ? `\nNom : ${customerName}` : ''}${normalizedPhone ? `\nMon numéro : ${normalizedPhone}` : ''}`
  const message = `Bonjour BuyMore, je souhaite confirmer ma demande #${reference}.\n${stockNote}\n\n${lines}\n\nSous-total : ${formatPrice(subtotal, 'XOF')}\nLivraison : ${formatPrice(delivery, 'XOF')}\nTotal : ${formatPrice(total, 'XOF')}${contactLines}\nLieu de livraison : [à préciser]`

  analytics.whatsAppOrder?.(
    normalizedItems.map((i) => i.product_id),
    total,
    {
      reference,
      itemsCount: normalizedItems.reduce((sum, item) => sum + item.quantity, 0),
      authenticated,
    },
  )

  return {
    reference,
    subtotal,
    delivery,
    total,
    url: `https://wa.me/22370796969?text=${encodeURIComponent(message)}`,
    checkoutKind,
    requestOnly,
    stockReserved,
    whatsappSent,
  }
}

export function useWhatsAppRequest(items: RequestItem[], authenticated: boolean) {
  const lock = useRef(false)
  const completed = useRef('')
  const attemptRef = useRef<{ signature: string; key: string } | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [receipt, setReceipt] = useState<WhatsAppRequestReceipt | null>(null)
  const signature = JSON.stringify(items)
  const submitted = completed.current === signature

  const submit = async (guest?: GuestWhatsAppInput) => {
    if (lock.current || completed.current === signature) return false
    lock.current = true
    setLoading(true)
    setError('')
    try {
      const attemptSignature = JSON.stringify({
        items,
        authenticated,
        customerName: authenticated ? '' : (guest?.customerName || '').trim(),
        customerPhone: authenticated ? '' : normalizeGuestPhone(guest?.customerPhone || ''),
      })
      if (!attemptRef.current || attemptRef.current.signature !== attemptSignature) {
        attemptRef.current = { signature: attemptSignature, key: generateIdempotencyKey() }
      }
      const result = await createWhatsAppRequest(items, authenticated, guest, attemptRef.current.key)
      completed.current = signature
      setReceipt(result)
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur réseau. La demande n’a pas pu être confirmée.')
      return false
    } finally {
      lock.current = false
      setLoading(false)
    }
  }

  return { loading, error, receipt, submitted, submit }
}
