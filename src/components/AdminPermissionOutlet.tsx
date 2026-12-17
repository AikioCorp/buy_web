import { useEffect, useRef } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { Shield } from 'lucide-react'
import { usePermissions } from '../hooks/usePermissions'
import { adminPagePermissions } from '../config/adminPagePermissions'
import { useAuthStore } from '../stores/authStore'

const FOCUS_REFRESH_THROTTLE_MS = 30_000
const FORBIDDEN_REFRESH_THROTTLE_MS = 3_000

export function AdminPermissionOutlet() {
  const { pathname } = useLocation()
  const { hasPermission, isSuperAdmin } = usePermissions()
  const lastSyncRef = useRef(0)

  useEffect(() => {
    if (typeof window === 'undefined') return

    const refreshSessionPermissions = (minIntervalMs: number) => {
      const now = Date.now()
      if (now - lastSyncRef.current < minIntervalMs) return
      lastSyncRef.current = now
      void useAuthStore.getState().loadUser()
    }

    const handleForbidden = () => refreshSessionPermissions(FORBIDDEN_REFRESH_THROTTLE_MS)
    const handleFocus = () => refreshSessionPermissions(FOCUS_REFRESH_THROTTLE_MS)
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshSessionPermissions(FOCUS_REFRESH_THROTTLE_MS)
      }
    }

    window.addEventListener('buymore:forbidden', handleForbidden)
    window.addEventListener('focus', handleFocus)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      window.removeEventListener('buymore:forbidden', handleForbidden)
      window.removeEventListener('focus', handleFocus)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [])

  const required = adminPagePermissions(pathname)
  if (!isSuperAdmin && required.length && !required.some(hasPermission)) {
    return (
      <div role="alert" className="mx-auto max-w-lg py-16 text-center">
        <Shield className="mx-auto mb-4 text-gray-400" size={32} />
        <h1 className="text-xl font-semibold text-gray-900">Accès non autorisé</h1>
        <p className="mt-2 text-sm text-gray-500">
          Le Super Admin doit vous donner accès à cette fonction.
        </p>
      </div>
    )
  }
  return <Outlet />
}
