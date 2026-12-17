import { useEffect, useRef } from 'react'
import { ordersService } from '../lib/api/ordersService'
import { useAuthStore } from '../stores/authStore'
import { usePermissions } from './usePermissions'

/**
 * Hook to poll pending orders and trigger a browser Web Notification
 * when a new order arrives.
 * Optimisé mobile : respecte les permissions (évite 403 en boucle),
 * requête page_size=1, diffère le premier appel et met en pause si l'onglet est caché.
 */
export const useOrderNotificationAlert = () => {
    const { user, role } = useAuthStore()
    const { isSuperAdmin, hasPermission } = usePermissions()
    const canPollOrders = Boolean(user) && (isSuperAdmin || role === 'vendor' || hasPermission('orders_view'))
    const lastPendingCountRef = useRef<number | null>(null)

    useEffect(() => {
        if (!canPollOrders) return
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
            try {
                Notification.requestPermission().catch(() => {})
            } catch {
                // Certains navigateurs mobiles exigent un geste utilisateur
            }
        }
    }, [canPollOrders])

    useEffect(() => {
        lastPendingCountRef.current = null
        if (!canPollOrders) return

        const pollOrders = async () => {
            if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
                return
            }
            try {
                const response = await ordersService.getAllOrdersAdmin({
                    page: 1,
                    page_size: 1,
                    status: 'pending' as any,
                })
                const data = response.data
                const currentCount = Array.isArray(data)
                    ? data.length
                    : (data?.count ?? data?.results?.length ?? 0)

                if (lastPendingCountRef.current === null) {
                    lastPendingCountRef.current = currentCount
                    return
                }

                if (currentCount > lastPendingCountRef.current) {
                    const diff = currentCount - lastPendingCountRef.current
                    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
                        new Notification('BuyMore - Nouvelles Commandes !', {
                            body: `Vous avez ${diff} nouvelle(s) commande(s) en attente. (${currentCount} au total)`,
                            icon: '/vite.svg',
                            badge: '/vite.svg'
                        })
                        try {
                            const audio = new Audio('/notification.mp3')
                            audio.play().catch(() => {})
                        } catch {
                            // Ignore audio autoplay restrictions
                        }
                    }
                }

                lastPendingCountRef.current = currentCount
            } catch {
                // Silencieux en cas d'erreur réseau
            }
        }

        // Différer le 1er poll pour ne pas ralentir l'affichage initial sur mobile
        const initialTimer = setTimeout(pollOrders, 5_000)
        const interval = setInterval(pollOrders, 60_000)

        return () => {
            clearTimeout(initialTimer)
            clearInterval(interval)
        }
    }, [canPollOrders, user?.id])
}
