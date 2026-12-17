import { Link } from 'react-router-dom'
import { ArrowUpRight, ShieldCheck } from 'lucide-react'
import { usePermissions } from '../../../hooks/usePermissions'
import { useAuthStore } from '../../../stores/authStore'
import { ADMIN_PAGE_PERMISSIONS } from '../../../config/adminPagePermissions'

const labels: Record<string,string> = { users: 'Utilisateurs', shops: 'Boutiques', products: 'Produits', orders: 'Commandes', categories: 'Catégories', 'shop-requests': 'Demandes boutiques', homepage: 'Page d’accueil', 'flash-sales': 'Ventes flash', coupons: 'Coupons', moderation: 'Modération', reviews: 'Avis', messages: 'Messages', notifications: 'Notifications', sms: 'SMS et campagnes', newsletter: 'Newsletter', revenue: 'Revenus et retraits', analytics: 'Statistiques', reports: 'Rapports', audit: 'Journal d’activité' }
export default function AdminDashboardPage() {
  const { hasPermission, isSuperAdmin } = usePermissions()
  const { user } = useAuthStore()
  const base = isSuperAdmin ? '/superadmin' : '/admin'
  const pages = Object.entries(labels).filter(([key]) => isSuperAdmin || ADMIN_PAGE_PERMISSIONS[key]?.some(hasPermission))
  return <div className="space-y-6">
    <header><h1 className="text-2xl font-bold text-gray-900">Bonjour, {user?.first_name || 'Admin'}</h1><p className="mt-2 text-sm text-gray-500">Retrouvez les espaces auxquels le Super Admin vous a donné accès.</p></header>
    <div className="flex items-center gap-2 text-sm text-indigo-700"><ShieldCheck size={18} />Vos accès</div>
    {pages.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{pages.map(([key, label]) => <Link key={key} to={`${base}/${key}`} className="flex min-h-20 items-center justify-between rounded-xl border border-gray-200 bg-white p-5 font-medium text-gray-800 transition-colors hover:border-indigo-300 hover:text-indigo-700">{label}<ArrowUpRight size={18} /></Link>)}</div> : <p className="rounded-xl bg-gray-50 p-6 text-sm text-gray-500">Aucune fonction n’a encore été attribuée. Demandez au Super Admin de définir vos permissions.</p>}
  </div>
}
