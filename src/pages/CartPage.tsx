import { useState, useMemo, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useCartStore, getEffectivePrice, getRegularPrice, getCartItemKey, getVariantLabel, normalizeCartItems } from '@/store/cartStore'
import { isProductAvailableForClient, isProductOutOfStock, productsService, type Product } from '@/lib/api/productsService'
import { personalizationService } from '@/lib/api/personalizationService'
import { useAuthStore } from '@/store/authStore'
import { formatPrice } from '@/lib/utils'
import { Button } from '@/components/Button'
import { Card, CardContent } from '@/components/Card'
import { Trash2, ShoppingBag, MessageCircle, Loader2, Plus, Sparkles } from 'lucide-react'
import { LoginPopup } from '@/components/LoginPopup'
import { useWhatsAppRequest, type GuestWhatsAppInput } from '@/lib/whatsappRequest'
import { WhatsAppRequestResult } from '@/components/WhatsAppRequestResult'
import { WhatsAppPhonePopup } from '@/components/WhatsAppPhonePopup'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'https://buymore-api-production.up.railway.app'

// Fonction pour obtenir l'URL de l'image du produit
const getProductImageUrl = (product: any): string | null => {
  if (!product) return null

  let url: string | null = null

  // Check different image sources
  // 1. media array (new format)
  if (product.media && product.media.length > 0) {
    const primaryImage = product.media.find((m: any) => m.is_primary) || product.media[0]
    url = primaryImage?.image_url || primaryImage?.file || primaryImage?.image
  }
  // 2. images array (common format)
  else if (product.images && product.images.length > 0) {
    const primaryImage = product.images.find((img: any) => img.is_primary) || product.images[0]
    url = primaryImage?.image || primaryImage?.url || primaryImage?.image_url
  }
  // 3. Direct image property
  else if (product.image) {
    url = product.image
  }
  // 4. Direct image_url property  
  else if (product.image_url) {
    url = product.image_url
  }
  // 5. thumbnail property
  else if (product.thumbnail) {
    url = product.thumbnail
  }

  if (!url) return null

  // Fix protocol
  if (url.startsWith('http://')) {
    url = url.replace('http://', 'https://')
  }

  // Return full URL
  if (url.startsWith('https://') || url.startsWith('data:')) return url
  return `${API_BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`
}

export function CartPage() {
  const { items, addItem, removeItem, updateQuantity, getTotal, clearCart } = useCartStore()
  const user = useAuthStore((state) => state.user)
  const navigate = useNavigate()
  const [showLoginPopup, setShowLoginPopup] = useState(false)
  const [recommendedProducts, setRecommendedProducts] = useState<Product[]>([])

  const handleCheckout = () => {
    if (!user) {
      setShowLoginPopup(true)
      return
    }
    navigate('/checkout')
  }

  const handleLoginSuccess = () => {
    setShowLoginPopup(false)
    navigate('/checkout')
  }

  const [showPhonePopup, setShowPhonePopup] = useState(false)
  const normalizedItems = useMemo(() => normalizeCartItems(items), [items])
  const cartProductIds = useMemo(
    () => Array.from(new Set(normalizedItems.map((item) => item.product.id))),
    [normalizedItems],
  )
  const cartProductIdsKey = cartProductIds.join(',')

  useEffect(() => {
    if (cartProductIds.length === 0) {
      setRecommendedProducts([])
      return
    }
    let cancelled = false
    const loadCartRecommendations = async () => {
      try {
        const feed = await personalizationService.getFeed({
          context: 'cart',
          cart_product_ids: cartProductIds,
          limit: 6,
        })
        const fromFeed = feed.items
          .map((entry) => entry.product)
          .filter(
            (p) =>
              p &&
              !cartProductIds.includes(p.id) &&
              isProductAvailableForClient(p) &&
              !isProductOutOfStock(p),
          )
          .slice(0, 6)

        if (!cancelled && fromFeed.length > 0) {
          setRecommendedProducts(fromFeed)
          return
        }

        if (!feed.fromFallback) {
          if (!cancelled) setRecommendedProducts([])
          return
        }

        const fallbackRes = await productsService.getProducts({ page_size: 10, light: true })
        const rawFallback = fallbackRes.data?.results || []
        const filteredFallback = rawFallback
          .filter(
            (p) =>
              p &&
              !cartProductIds.includes(p.id) &&
              isProductAvailableForClient(p) &&
              !isProductOutOfStock(p),
          )
          .slice(0, 6)
        if (!cancelled) {
          setRecommendedProducts(filteredFallback)
        }
      } catch {
        if (!cancelled) {
          setRecommendedProducts([])
        }
      }
    }
    loadCartRecommendations()
    return () => {
      cancelled = true
    }
  }, [cartProductIdsKey])

  const handleQuickAddRecommended = (product: Product) => {
    if (Array.isArray((product as any).variants) && (product as any).variants.length > 0) {
      navigate(`/products/${product.slug || product.id}`)
      return
    }
    addItem(product, 1)
  }
  const hasUnavailableItems = useMemo(
    () =>
      normalizedItems.some(
        (item) => !isProductAvailableForClient(item.product) || isProductOutOfStock(item.product)
      ),
    [normalizedItems],
  )
  const requestItems = useMemo(
    () =>
      normalizedItems.map((item) => ({
        product_id: item.product.id,
        quantity: item.quantity,
        ...(item.variant_id ? { variant_id: item.variant_id } : {}),
      })),
    [normalizedItems],
  )
  const request = useWhatsAppRequest(requestItems, !!user)
  const whatsappLoading = request.loading
  const handleWhatsAppOrder = async () => {
    if (request.loading || request.submitted) return
    if (!user) { setShowPhonePopup(true); return }
    await request.submit()
  }
  const handlePhoneSubmit = async (contact: GuestWhatsAppInput) => {
    if (await request.submit(contact)) setShowPhonePopup(false)
  }

  if (items.length === 0) {
    return (
      <div className="container mx-auto px-4 py-16 text-center">
        <ShoppingBag className="h-24 w-24 mx-auto text-gray-300 mb-4" />
        <h2 className="text-2xl font-bold mb-4">Votre panier est vide</h2>
        <p className="text-gray-600 mb-8">Découvrez nos produits et commencez vos achats !</p>
        <Link to="/shops">
          <Button>Explorer les boutiques</Button>
        </Link>
      </div>
    )
  }

  return (
    <>
      <div className="container mx-auto px-4 py-8">
        <h1 className="text-3xl font-bold mb-8">Mon panier</h1>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-4">
            {normalizedItems.map((item) => {
              const unitPrice = getEffectivePrice(item.product, item.variant_id)
              const regularPrice = getRegularPrice(item.product, item.variant_id)
              const variantLabel = getVariantLabel(item.product, item.variant_id)
              const itemUnavailable = !isProductAvailableForClient(item.product)
              const itemOutOfStock = isProductOutOfStock(item.product)
              return (
              <Card key={getCartItemKey(item.product.id, item.variant_id)}>
                <CardContent className="p-4">
                  <div className="flex items-center space-x-4">
                    <div className="w-24 h-24 bg-gray-200 rounded overflow-hidden flex-shrink-0">
                      {getProductImageUrl(item.product) ? (
                        <img src={getProductImageUrl(item.product)!} alt={item.product.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-gray-400">
                          <ShoppingBag className="h-8 w-8" />
                        </div>
                      )}
                    </div>

                    <div className="flex-1">
                      <h3 className="font-semibold">{item.product.name}</h3>
                      <p className="text-sm text-gray-600">{variantLabel ? `${variantLabel} · ` : ''}{item.product.store?.name || 'Boutique'}</p>
                      {(itemUnavailable || itemOutOfStock) && (
                        <span className="inline-block mt-1 px-2 py-0.5 rounded bg-red-100 text-red-700 text-xs font-semibold">
                          {itemUnavailable ? 'Produit indisponible — veuillez le retirer' : 'Rupture de stock — veuillez le retirer'}
                        </span>
                      )}
                      <p className="text-lg font-bold text-primary mt-1">
                        {formatPrice(unitPrice, 'XOF')}
                        {unitPrice < regularPrice && (
                          <span className="text-sm text-gray-400 line-through ml-2">{formatPrice(regularPrice, 'XOF')}</span>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center space-x-2">
                      <input
                        disabled={whatsappLoading}
                        aria-label={`Quantité de ${item.product.name}${variantLabel ? ` (${variantLabel})` : ''}`}
                        type="number"
                        min="1"
                        max="100"
                        value={item.quantity}
                        onChange={(e) => updateQuantity(item.product.id, Number(e.target.value), item.variant_id)}
                        className="w-16 px-2 py-1 border rounded text-center"
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Retirer ${item.product.name}${variantLabel ? ` (${variantLabel})` : ''}`}
                        disabled={whatsappLoading}
                        onClick={() => removeItem(item.product.id, item.variant_id)}
                      >
                        <Trash2 className="h-4 w-4 text-red-500" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
              )
            })}

            {/* Rail compact : Complétez votre commande (connecté & invité) */}
            {recommendedProducts.length > 0 && (
              <section className="pt-4" data-testid="cart-complete-order">
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-8 h-8 rounded-full bg-[#0f4c2b] flex items-center justify-center">
                    <Sparkles className="w-4 h-4 text-[#e8d20c]" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-gray-900">Complétez votre commande</h2>
                    <p className="text-xs text-gray-500">Ajoutez un article complémentaire en 1 clic</p>
                  </div>
                </div>
                <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide snap-x snap-mandatory">
                  {recommendedProducts.map((recProduct) => {
                    const recImg = getProductImageUrl(recProduct)
                    const recPrice = getEffectivePrice(recProduct)
                    return (
                      <div
                        key={recProduct.id}
                        className="min-w-[165px] max-w-[180px] flex-shrink-0 snap-start bg-white border border-gray-200 rounded-xl overflow-hidden flex flex-col justify-between hover:border-[#0f4c2b]/40 transition-colors"
                      >
                        <Link to={`/products/${recProduct.slug || recProduct.id}`} className="block">
                          <div className="h-28 bg-gray-100 overflow-hidden">
                            {recImg ? (
                              <img
                                src={recImg}
                                alt={recProduct.name}
                                loading="lazy"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-gray-300">
                                <ShoppingBag className="h-6 w-6" />
                              </div>
                            )}
                          </div>
                          <div className="p-2.5 pb-1">
                            <p className="text-xs font-medium text-gray-900 line-clamp-2 min-h-[2rem]">
                              {recProduct.name}
                            </p>
                            <p className="text-sm font-bold text-[#0f4c2b] mt-1">
                              {formatPrice(recPrice, 'XOF')}
                            </p>
                          </div>
                        </Link>
                        <div className="p-2.5 pt-1">
                          <button
                            type="button"
                            disabled={whatsappLoading}
                            onClick={() => handleQuickAddRecommended(recProduct)}
                            className="w-full inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#0f4c2b] text-[#e8d20c] hover:bg-[#0c3d22] transition-colors disabled:opacity-50"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Ajouter
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
            )}
          </div>

          <div>
            <Card>
              <CardContent className="p-6">
                <h2 className="text-xl font-bold mb-4">Résumé de la commande</h2>

                <div className="space-y-2 mb-4">
                  <div className="flex justify-between">
                    <span>Sous-total</span>
                    <span className="font-semibold">{formatPrice(getTotal(), 'XOF')}</span>
                  </div>
                  <div className="flex justify-between text-sm text-gray-600">
                    <span>Livraison</span>
                    <span>À calculer</span>
                  </div>
                </div>

                <div className="border-t pt-4 mb-6">
                  <div className="flex justify-between text-lg font-bold">
                    <span>Total</span>
                    <span className="text-primary">{formatPrice(getTotal(), 'XOF')}</span>
                  </div>
                </div>

                {hasUnavailableItems && (
                  <p role="alert" className="mb-3 text-sm text-red-600 font-medium">
                    Retirez les articles indisponibles ou en rupture de stock avant de commander.
                  </p>
                )}
                <p className="mb-3 text-sm text-gray-600">Demande WhatsApp à confirmer, stock non réservé. Montants définitifs après vérification du serveur.</p>
                {request.error && !showPhonePopup && <p role="alert" className="mb-3 text-red-600">{request.error}</p>}
                {request.receipt && <WhatsAppRequestResult receipt={request.receipt} />}
                <Button disabled={whatsappLoading || hasUnavailableItems} onClick={handleCheckout} className="w-full" size="lg">
                  Passer la commande
                </Button>

                <button
                  onClick={handleWhatsAppOrder}
                  disabled={whatsappLoading || request.submitted || hasUnavailableItems}
                  className="w-full flex items-center justify-center gap-2 bg-green-500 hover:bg-green-600 text-white py-3 rounded-lg font-semibold transition-all mt-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {whatsappLoading ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" />
                      Création en cours...
                    </>
                  ) : (
                    <>
                      <MessageCircle className="h-5 w-5" />
                      Demander via WhatsApp
                    </>
                  )}
                </button>

                <Button
                  variant="outline"
                  disabled={whatsappLoading}
                  onClick={clearCart}
                  className="w-full mt-2"
                >
                  Vider le panier
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      {/* Login Popup */}
      <LoginPopup
        isOpen={showLoginPopup}
        onClose={() => setShowLoginPopup(false)}
        onSuccess={handleLoginSuccess}
        onGuestContinue={() => { setShowLoginPopup(false); setShowPhonePopup(true) }}
      />

      {/* WhatsApp Phone Popup for guests */}
      <WhatsAppPhonePopup
        isOpen={showPhonePopup}
        onClose={() => { if (!whatsappLoading) setShowPhonePopup(false) }}
        onSubmit={handlePhoneSubmit}
        isLoading={whatsappLoading}
        requestError={request.error}
      />
    </>
  )
}
