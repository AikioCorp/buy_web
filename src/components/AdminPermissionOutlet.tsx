import { Outlet, useLocation } from 'react-router-dom'
import { Shield } from 'lucide-react'
import { usePermissions } from '../hooks/usePermissions'
import { adminPagePermissions } from '../config/adminPagePermissions'

export function AdminPermissionOutlet() {
  const { pathname } = useLocation()
  const { hasPermission, isSuperAdmin } = usePermissions()
  const required = adminPagePermissions(pathname)
  if (!isSuperAdmin && required.length && !required.some(hasPermission)) {
    return <div role="alert" className="mx-auto max-w-lg py-16 text-center">
      <Shield className="mx-auto mb-4 text-gray-400" size={32} />
      <h1 className="text-xl font-semibold text-gray-900">Accès non autorisé</h1>
      <p className="mt-2 text-sm text-gray-500">Le Super Admin doit vous donner accès à cette fonction.</p>
    </div>
  }
  return <Outlet />
}
