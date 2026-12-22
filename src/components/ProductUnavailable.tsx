import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Package, Sparkles } from 'lucide-react'
import { productsService, Product, isProductAvailableForClient } from '@/lib/api/productsService'
import { ProductCard } from '@/components/ProductCard'

/**
 * Page affichée quand un produit n'existe plus.
 * Une icône qui flotte, un texte qui apparaît en douceur,
 * puis d'autres produits qui arrivent l'un après l'autre.
 */
export function ProductUnavailable() {
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const res = await productsService.getHomepageProducts()
        let list: Product[] = (res.data as any)?.results || []
        if (list.length === 0) {
          const fallback = await productsService.getProducts({ page_size: 12, light: true })
          list = (fallback.data as any)?.results || []
        }
        const available = list.filter((p) => isProductAvailableForClient(p)).slice(0, 8)
        if (!cancelled) setProducts(available)
      } catch (error) {
        console.error('Error loading suggested products:', error)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="min-h-screen bg-gray-50 overflow-hidden">
      <style>{`
        @keyframes bm-float { 0%,100% { transform: translateY(0) rotate(-3deg); } 50% { transform: translateY(-14px) rotate(3deg); } }
        @keyframes bm-pulse-ring { 0% { transform: scale(0.8); opacity: .5; } 100% { transform: scale(1.8); opacity: 0; } }
        @keyframes bm-fade-up { from { opacity: 0; transform: translateY(24px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes bm-shimmer { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }
        .bm-float { animation: bm-float 4s ease-in-out infinite; }
        .bm-ring { animation: bm-pulse-ring 2.4s ease-out infinite; }
        .bm-fade-up { opacity: 0; animation: bm-fade-up .6s cubic-bezier(.2,.8,.2,1) forwards; }
        .bm-skeleton { background: linear-gradient(90deg,#e5e7eb 25%,#f3f4f6 50%,#e5e7eb 75%); background-size: 200% 100%; animation: bm-shimmer 1.4s linear infinite; }
        @media (prefers-reduced-motion: reduce) {
          .bm-float, .bm-ring, .bm-skeleton { animation: none; }
          .bm-fade-up { animation: none; opacity: 1; }
        }
      `}</style>

      <div className="max-w-6xl mx-auto px-4 pt-16 pb-20">
        <div className="text-center">
          <div className="relative mx-auto mb-6 h-28 w-28 flex items-center justify-center">
            <span className="bm-ring absolute inset-0 rounded-full bg-[#0f4c2b]/20" />
            <span className="bm-ring absolute inset-0 rounded-full bg-[#0f4c2b]/20" style={{ animationDelay: '1.2s' }} />
            <div className="bm-float relative">
              <Package className="h-20 w-20 text-[#0f4c2b]" strokeWidth={1.5} />
            </div>
          </div>

          <h2 className="bm-fade-up text-2xl md:text-3xl font-bold text-gray-800 mb-2" style={{ animationDelay: '0.1s' }}>
            Oups, ce produit n'est plus en vente
          </h2>
          <p className="bm-fade-up text-gray-500 mb-6 max-w-md mx-auto" style={{ animationDelay: '0.25s' }}>
            Le vendeur l'a retiré de la boutique. Voici d'autres produits qui pourraient vous plaire.
          </p>
          <Link
            to="/products"
            className="bm-fade-up inline-block text-[#0f4c2b] hover:underline font-medium"
            style={{ animationDelay: '0.4s' }}
          >
            ← Voir tous les produits
          </Link>
        </div>

        <div className="mt-14">
          {(loading || products.length > 0) && (
            <div className="bm-fade-up flex items-center gap-2 mb-6" style={{ animationDelay: '0.5s' }}>
              <Sparkles className="h-5 w-5 text-yellow-500" />
              <h3 className="text-xl font-bold text-gray-900">À découvrir</h3>
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="bm-skeleton aspect-[3/4] rounded-xl" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {products.map((p, i) => (
                <div
                  key={p.id}
                  className="bm-fade-up transition-transform duration-300 hover:-translate-y-1"
                  style={{ animationDelay: `${0.55 + i * 0.08}s` }}
                >
                  <ProductCard product={p} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
