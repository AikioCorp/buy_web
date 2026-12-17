import React, { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  Loader2,
  Package,
  RotateCcw,
  Search,
  ShoppingBag,
  Store,
  Users,
  X,
} from 'lucide-react'
import { ordersService, type Order } from '../../lib/api/ordersService'
import { usersService, type UserData } from '../../lib/api/usersService'
import { shopsService, type Shop } from '../../lib/api/shopsService'
import { productsService, type Product } from '../../lib/api/productsService'
import { usePermissions } from '../../hooks/usePermissions'
import { useAuthStore } from '../../stores/authStore'
import { getDisplayEmail, getDisplayPhone } from '../../lib/userContact'

export interface AdminGlobalSearchProps {
  basePath: '/admin' | '/superadmin'
  accent?: 'indigo' | 'red'
}

type SearchResultKind = 'order' | 'user' | 'shop' | 'product'

interface SearchResultItem {
  key: string
  kind: SearchResultKind
  title: string
  subtitle: string
  meta?: string
  badge?: string
  badgeTone?: 'amber' | 'blue' | 'emerald' | 'red' | 'gray'
  to: string
  orderNumber?: string
  orderId?: number
}

const ORDER_PREFIX_REGEX = /^#?(?:ord|cmd|bm)[-_a-z0-9]*$/i
const NUMERIC_ID_REGEX = /^#?\d{3,}$/

const isOrderReferenceQuery = (query: string): boolean => {
  const cleaned = query.trim()
  if (!cleaned) return false
  return ORDER_PREFIX_REGEX.test(cleaned) || NUMERIC_ID_REGEX.test(cleaned)
}

const ORDER_STATUS_META: Record<
  string,
  { label: string; tone: NonNullable<SearchResultItem['badgeTone']> }
> = {
  pending: { label: 'En attente', tone: 'amber' },
  confirmed: { label: 'Confirmée', tone: 'blue' },
  processing: { label: 'En cours', tone: 'blue' },
  shipped: { label: 'Expédiée', tone: 'blue' },
  delivered: { label: 'Livrée', tone: 'emerald' },
  cancelled: { label: 'Annulée', tone: 'red' },
}

const BADGE_CLASSES: Record<NonNullable<SearchResultItem['badgeTone']>, string> = {
  amber: 'bg-amber-100 text-amber-800',
  blue: 'bg-blue-100 text-blue-800',
  emerald: 'bg-emerald-100 text-emerald-800',
  red: 'bg-red-100 text-red-800',
  gray: 'bg-gray-100 text-gray-700',
}

const formatFcfa = (value: string | number | undefined): string => {
  const amount = Number(value)
  if (!Number.isFinite(amount)) return ''
  return `${new Intl.NumberFormat('fr-FR').format(amount)} FCFA`
}

const extractOrdersList = (raw: any): Order[] => {
  if (!raw) return []
  const data = raw.success && raw.data ? raw.data : raw
  if (Array.isArray(data)) return data
  if (Array.isArray(data.results)) return data.results
  if (Array.isArray(data.orders)) return data.orders
  return []
}

const extractUsersList = (raw: any): UserData[] => {
  if (!raw) return []
  const data = raw.success && raw.data ? raw.data : raw
  if (Array.isArray(data)) return data
  if (Array.isArray(data.results)) return data.results
  if (Array.isArray(data.users)) return data.users
  return []
}

const extractShopsList = (raw: any): Shop[] => {
  if (!raw) return []
  const data = raw.success && raw.data ? raw.data : raw
  if (Array.isArray(data)) return data
  if (Array.isArray(data.results)) return data.results
  if (Array.isArray(data.shops)) return data.shops
  return []
}

const extractProductsList = (raw: any): Product[] => {
  if (!raw) return []
  const data = raw.success && raw.data ? raw.data : raw
  if (Array.isArray(data)) return data
  if (Array.isArray(data.results)) return data.results
  if (Array.isArray(data.products)) return data.products
  return []
}

const normalizeRef = (value: string) => value.trim().replace(/^#+/, '').toLowerCase()

export const AdminGlobalSearch: React.FC<AdminGlobalSearchProps> = ({
  basePath,
  accent = 'indigo',
}) => {
  const navigate = useNavigate()
  const { user, isAuthenticated, role } = useAuthStore()
  const isAdmin = role === 'admin' || role === 'super_admin'
  const {
    canViewOrders,
    canViewUsers,
    canViewShops,
    canViewProducts,
  } = usePermissions()

  const allowOrders = isAdmin && canViewOrders()
  const allowUsers = isAdmin && canViewUsers()
  const allowShops = isAdmin && canViewShops()
  const allowProducts = isAdmin && canViewProducts()
  const hasAnySearchPermission = allowOrders || allowUsers || allowShops || allowProducts

  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResultItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isOpen, setIsOpen] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)

  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const reqSeqRef = useRef(0)
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastCompletedQueryRef = useRef<string>('')
  const listboxId = useId()

  // Isolement strict entre comptes / déconnexion
  const userSessionKey = isAuthenticated && user ? String((user as any).id ?? '') : ''
  useEffect(() => {
    reqSeqRef.current += 1
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current)
      debounceTimerRef.current = null
    }
    setQuery('')
    setResults([])
    setError(null)
    setLoading(false)
    setIsOpen(false)
    setHasSearched(false)
    setActiveIndex(-1)
    lastCompletedQueryRef.current = ''
  }, [userSessionKey])

  // Fermer sur clic extérieur
  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
        setActiveIndex(-1)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [])

  const runSearch = useCallback(
    async (rawQuery: string): Promise<SearchResultItem[]> => {
      const trimmed = rawQuery.trim()
      if (trimmed.length < 2) {
        reqSeqRef.current += 1
        setResults([])
        setError(null)
        setLoading(false)
        setHasSearched(false)
        setActiveIndex(-1)
        lastCompletedQueryRef.current = ''
        return []
      }

      if (!isAdmin || !hasAnySearchPermission) {
        setResults([])
        setHasSearched(true)
        setLoading(false)
        setError("Vous n'avez pas la permission d'effectuer cette recherche.")
        setIsOpen(true)
        return []
      }

      const orderOnly = isOrderReferenceQuery(trimmed)
      if (orderOnly && !allowOrders) {
        setResults([])
        setHasSearched(true)
        setLoading(false)
        setError("Vous n'avez pas la permission de consulter les commandes.")
        setIsOpen(true)
        return []
      }

      const reqId = ++reqSeqRef.current
      setLoading(true)
      setError(null)
      setIsOpen(true)

      const tasks: Array<{
        kind: SearchResultKind
        promise: Promise<{ items: SearchResultItem[]; error?: string }>
      }> = []

      if (allowOrders) {
        tasks.push({
          kind: 'order',
          promise: ordersService
            .getAllOrdersAdmin({ page: 1, page_size: 5, search: trimmed })
            .then((res) => {
              if (res.error) {
                return { items: [], error: res.error }
              }
              const list = extractOrdersList(res.data)
              const items: SearchResultItem[] = list.map((order) => {
                const rawOrder = order as any
                const ref = (rawOrder.order_number || `#${order.id}`).trim()
                const customer =
                  rawOrder.shipping_full_name ||
                  rawOrder.customer_name ||
                  rawOrder.shipping_phone ||
                  'Client'
                const statusInfo = ORDER_STATUS_META[order.status] || {
                  label: order.status,
                  tone: 'gray' as const,
                }
                return {
                  key: `order-${order.id}`,
                  kind: 'order',
                  title: ref,
                  subtitle: `${customer}${rawOrder.shipping_phone && rawOrder.shipping_full_name ? ` · ${rawOrder.shipping_phone}` : ''}`,
                  meta: formatFcfa(order.total_amount),
                  badge: statusInfo.label,
                  badgeTone: statusInfo.tone,
                  to: `${basePath}/orders?search=${encodeURIComponent(ref)}&orderId=${order.id}`,
                  orderNumber: rawOrder.order_number,
                  orderId: order.id,
                }
              })
              return { items }
            })
            .catch((err: any) => ({
              items: [],
              error: err?.message || 'Erreur lors de la recherche des commandes.',
            })),
        })
      }

      // Pour une référence commande (ORD-..., #00572...), rester strictement sur les commandes
      if (!orderOnly) {
        if (allowUsers) {
          tasks.push({
            kind: 'user',
            promise: usersService
              .getAllUsers({ page: 1, pageSize: 4, search: trimmed })
              .then((res) => {
                const list = extractUsersList(res.data)
                const items: SearchResultItem[] = list.map((u) => {
                  const fullName =
                    [u.first_name, u.last_name].filter(Boolean).join(' ').trim() ||
                    u.username ||
                    'Utilisateur'
                  const contact =
                    getDisplayEmail(u.email) || getDisplayPhone(u.phone, u.email) || ''
                  return {
                    key: `user-${u.id}`,
                    kind: 'user',
                    title: fullName,
                    subtitle: contact || 'Compte BuyMore',
                    badge: 'Utilisateur',
                    badgeTone: 'gray',
                    to: `${basePath}/users?search=${encodeURIComponent(contact || fullName)}`,
                  }
                })
                return { items }
              })
              .catch((err: any) => ({
                items: [],
                error: err?.message || 'Erreur lors de la recherche des utilisateurs.',
              })),
          })
        }

        if (allowShops) {
          tasks.push({
            kind: 'shop',
            promise: shopsService
              .getAllShopsAdmin({ page: 1, page_size: 4, search: trimmed })
              .then((res) => {
                if (res.error) {
                  return { items: [], error: res.error }
                }
                const list = extractShopsList(res.data)
                const items: SearchResultItem[] = list.map((shop) => ({
                  key: `shop-${shop.id}`,
                  kind: 'shop',
                  title: shop.name,
                  subtitle: shop.city || 'Boutique',
                  badge: shop.is_active ? 'Active' : 'En attente',
                  badgeTone: shop.is_active ? 'emerald' : 'amber',
                  to: `${basePath}/businesses?search=${encodeURIComponent(shop.name)}`,
                }))
                return { items }
              })
              .catch((err: any) => ({
                items: [],
                error: err?.message || 'Erreur lors de la recherche des boutiques.',
              })),
          })
        }

        if (allowProducts) {
          tasks.push({
            kind: 'product',
            promise: productsService
              .getAllProductsAdmin({ page: 1, page_size: 4, search: trimmed, light: true })
              .then((res) => {
                if (res.error) {
                  return { items: [], error: res.error }
                }
                const list = extractProductsList(res.data)
                const items: SearchResultItem[] = list.map((product) => ({
                  key: `product-${product.id}`,
                  kind: 'product',
                  title: product.name,
                  subtitle: product.store?.name || product.category?.name || 'Produit',
                  meta: formatFcfa(product.base_price),
                  badge: 'Produit',
                  badgeTone: 'gray',
                  to: `${basePath}/products?search=${encodeURIComponent(product.name)}`,
                }))
                return { items }
              })
              .catch((err: any) => ({
                items: [],
                error: err?.message || 'Erreur lors de la recherche des produits.',
              })),
          })
        }
      }

      const settled = await Promise.all(tasks.map((t) => t.promise))
      if (reqId !== reqSeqRef.current) return []

      const combined: SearchResultItem[] = []
      const errors: string[] = []
      settled.forEach((outcome) => {
        if (outcome.error) {
          errors.push(outcome.error)
        } else {
          combined.push(...outcome.items)
        }
      })

      setLoading(false)
      setHasSearched(true)
      lastCompletedQueryRef.current = trimmed
      setActiveIndex(-1)

      if (combined.length === 0 && errors.length === tasks.length && errors.length > 0) {
        setResults([])
        setError(errors[0])
        return []
      }

      setError(null)
      setResults(combined)
      return combined
    },
    [allowOrders, allowProducts, allowShops, allowUsers, basePath, hasAnySearchPermission, isAdmin]
  )

  useEffect(() => {
    const trimmed = query.trim()
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current)
      debounceTimerRef.current = null
    }
    if (trimmed.length < 2) {
      reqSeqRef.current += 1
      setResults([])
      setError(null)
      setLoading(false)
      setHasSearched(false)
      setActiveIndex(-1)
      lastCompletedQueryRef.current = ''
      return
    }

    debounceTimerRef.current = setTimeout(() => {
      void runSearch(trimmed)
    }, 280)

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current)
        debounceTimerRef.current = null
      }
    }
  }, [query, runSearch])

  const selectItem = (item: SearchResultItem) => {
    setIsOpen(false)
    setActiveIndex(-1)
    navigate(item.to)
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current)
      debounceTimerRef.current = null
    }

    const trimmed = query.trim()
    if (!trimmed) return

    if (trimmed.length < 2) {
      setIsOpen(true)
      setHasSearched(false)
      setError('Saisissez au moins 2 caractères pour lancer la recherche.')
      return
    }

    if (activeIndex >= 0 && results[activeIndex]) {
      selectItem(results[activeIndex])
      return
    }

    const items =
      lastCompletedQueryRef.current === trimmed && hasSearched && !loading
        ? results
        : await runSearch(trimmed)

    if (items.length === 0) {
      return
    }

    const normQuery = normalizeRef(trimmed)
    const exactOrderMatch = items.find(
      (item) =>
        item.kind === 'order' &&
        ((item.orderNumber && normalizeRef(item.orderNumber) === normQuery) ||
          (item.orderId != null && String(item.orderId) === normQuery))
    )

    if (exactOrderMatch) {
      selectItem(exactOrderMatch)
      return
    }

    const orderItems = items.filter((item) => item.kind === 'order')
    if (isOrderReferenceQuery(trimmed)) {
      if (orderItems.length === 1) {
        selectItem(orderItems[0])
      } else if (orderItems.length > 1) {
        setIsOpen(false)
        navigate(`${basePath}/orders?search=${encodeURIComponent(trimmed)}`)
      }
      return
    }

    if (items.length === 1) {
      selectItem(items[0])
      return
    }

    setIsOpen(true)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setIsOpen(false)
      setActiveIndex(-1)
      return
    }
    if (e.key === 'ArrowDown') {
      if (!isOpen && (results.length > 0 || error || hasSearched)) {
        setIsOpen(true)
      }
      if (results.length > 0) {
        e.preventDefault()
        setActiveIndex((prev) => (prev + 1) % results.length)
      }
      return
    }
    if (e.key === 'ArrowUp') {
      if (results.length > 0) {
        e.preventDefault()
        setActiveIndex((prev) => (prev <= 0 ? results.length - 1 : prev - 1))
      }
      return
    }
    if (e.key === 'Enter' && activeIndex >= 0 && results[activeIndex]) {
      e.preventDefault()
      selectItem(results[activeIndex])
    }
  }

  const handleClear = () => {
    reqSeqRef.current += 1
    setQuery('')
    setResults([])
    setError(null)
    setLoading(false)
    setHasSearched(false)
    setIsOpen(false)
    setActiveIndex(-1)
    lastCompletedQueryRef.current = ''
    inputRef.current?.focus()
  }

  const ringClass =
    accent === 'red'
      ? 'focus:ring-red-500 focus:border-red-500'
      : 'focus:ring-indigo-500 focus:border-indigo-500'

  const activeHighlightClass =
    accent === 'red' ? 'bg-red-50 text-red-950' : 'bg-indigo-50 text-indigo-950'

  const placeholderText = allowOrders
    ? 'Rechercher une commande (ex: ORD-2026-00572), un client, une boutique...'
    : 'Rechercher...'

  const renderIcon = (kind: SearchResultKind) => {
    switch (kind) {
      case 'order':
        return <ShoppingBag className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
      case 'user':
        return <Users className="w-4 h-4 text-indigo-600 shrink-0" aria-hidden="true" />
      case 'shop':
        return <Store className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
      case 'product':
        return <Package className="w-4 h-4 text-sky-600 shrink-0" aria-hidden="true" />
    }
  }

  const groupedKinds: Array<{ kind: SearchResultKind; label: string }> = [
    { kind: 'order', label: 'Commandes' },
    { kind: 'user', label: 'Utilisateurs' },
    { kind: 'shop', label: 'Boutiques' },
    { kind: 'product', label: 'Produits' },
  ]

  return (
    <div ref={containerRef} className="hidden md:flex ml-4 flex-1 min-w-[220px] relative max-w-xl">
      <form
        onSubmit={handleSubmit}
        role="search"
        aria-label="Recherche globale administration"
        className="w-full relative flex items-center"
      >
        <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
          {loading ? (
            <Loader2 size={17} className="text-gray-400 animate-spin" aria-hidden="true" />
          ) : (
            <Search size={17} className="text-gray-400" aria-hidden="true" />
          )}
        </div>
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            if (!isOpen && e.target.value.trim().length >= 2) {
              setIsOpen(true)
            }
          }}
          onFocus={() => {
            if (query.trim().length >= 2 && (results.length > 0 || error || hasSearched || loading)) {
              setIsOpen(true)
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholderText}
          aria-label="Rechercher dans l'espace d'administration"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-activedescendant={
            activeIndex >= 0 && results[activeIndex] ? `${listboxId}-${results[activeIndex].key}` : undefined
          }
          className={`pl-9 pr-24 py-2 w-full border border-gray-300 rounded-lg bg-gray-50 focus:bg-white text-sm text-gray-900 placeholder:text-gray-400 transition-colors focus:outline-none focus:ring-2 ${ringClass}`}
        />

        <div className="absolute inset-y-0 right-1.5 flex items-center gap-1">
          {query && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Effacer la recherche"
              className="p-1 text-gray-400 hover:text-gray-600 rounded-md hover:bg-gray-100"
            >
              <X size={15} />
            </button>
          )}
          <button
            type="submit"
            disabled={loading}
            aria-label="Lancer la recherche"
            className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors disabled:opacity-50 ${
              accent === 'red'
                ? 'bg-red-50 text-red-700 hover:bg-red-100'
                : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
            }`}
          >
            Chercher
          </button>
        </div>
      </form>

      {isOpen && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Résultats de recherche"
          className="absolute left-0 top-full mt-2 w-full min-w-[360px] max-w-[min(92vw,36rem)] bg-white border border-gray-200 rounded-xl shadow-xl overflow-hidden z-30 max-h-[70vh] overflow-y-auto"
        >
          {loading ? (
            <div role="status" className="px-4 py-6 flex items-center justify-center gap-2.5 text-sm text-gray-500">
              <Loader2 className="w-4 h-4 animate-spin text-gray-400" aria-hidden="true" />
              <span>Recherche en cours...</span>
            </div>
          ) : error ? (
            <div role="alert" className="p-4 bg-red-50 flex items-center justify-between gap-3 text-sm text-red-700">
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="break-words">{error}</span>
              </div>
              {query.trim().length >= 2 && hasAnySearchPermission && (!isOrderReferenceQuery(query) || allowOrders) && (
                <button
                  type="button"
                  onClick={() => void runSearch(query)}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-red-600 text-white rounded-md hover:bg-red-700"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Réessayer
                </button>
              )}
            </div>
          ) : hasSearched && results.length === 0 ? (
            <div role="status" className="px-4 py-6 text-center text-sm text-gray-500">
              <p className="font-medium text-gray-700">
                Aucun résultat pour « {query.trim()} »
              </p>
              <p className="text-xs text-gray-400 mt-1">
                Vérifiez la référence exacte (ex. ORD-2026-00572) ou essayez un extrait du numéro.
              </p>
            </div>
          ) : (
            <div className="py-1.5 divide-y divide-gray-100">
              {groupedKinds.map(({ kind, label }) => {
                const groupItems = results.filter((r) => r.kind === kind)
                if (groupItems.length === 0) return null

                return (
                  <div key={kind} className="py-1">
                    <div className="px-3.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                      {label}
                    </div>
                    {groupItems.map((item) => {
                      const flatIndex = results.findIndex((r) => r.key === item.key)
                      const isActive = flatIndex === activeIndex
                      return (
                        <button
                          key={item.key}
                          id={`${listboxId}-${item.key}`}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          onMouseEnter={() => setActiveIndex(flatIndex)}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => selectItem(item)}
                          className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 transition-colors ${
                            isActive ? activeHighlightClass : 'hover:bg-gray-50 text-gray-900'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {renderIcon(item.kind)}
                            <div className="min-w-0">
                              <p className="text-sm font-semibold truncate">{item.title}</p>
                              <p className="text-xs text-gray-500 truncate">{item.subtitle}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {item.meta && (
                              <span className="text-xs font-semibold text-gray-700">{item.meta}</span>
                            )}
                            {item.badge && (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                                  BADGE_CLASSES[item.badgeTone || 'gray']
                                }`}
                              >
                                {item.badge}
                              </span>
                            )}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default AdminGlobalSearch
