import React, { useState, useRef, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { PanelLeftClose, PanelLeftOpen, ChevronDown, LogOut, AlertCircle, Home, Grid, Store as StoreIcon, Heart } from 'lucide-react'
import { useAuthStore } from '../../../stores/authStore'
import NotificationBell from '../../NotificationBell'
import { AdminGlobalSearch } from '../../admin/AdminGlobalSearch'
import { shopsService } from '../../../lib/api/shopsService'

interface SuperAdminDashboardHeaderProps {
  toggleSidebar: () => void
  isSidebarOpen: boolean
}

const SuperAdminDashboardHeader: React.FC<SuperAdminDashboardHeaderProps> = ({ toggleSidebar, isSidebarOpen }) => {
  const navigate = useNavigate()
  const { logout, user } = useAuthStore()
  const [isDropdownOpen, setIsDropdownOpen] = useState(false)
  const [pendingShopsCount, setPendingShopsCount] = useState(0)
  const timeoutRef = useRef<number | null>(null)

  useEffect(() => {
    const initialTimer = setTimeout(loadPendingShopsCount, 1500)
    const interval = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
        loadPendingShopsCount()
      }
    }, 60000)
    return () => {
      clearTimeout(initialTimer)
      clearInterval(interval)
    }
  }, [user?.id])

  const loadPendingShopsCount = async () => {
    try {
      const response = await shopsService.getAllShopsAdmin({ page: 1, page_size: 1 })
      if (response.data) {
        if (typeof response.data.counts?.pending === 'number') {
          setPendingShopsCount(response.data.counts.pending)
          return
        }
        const shops = 'results' in response.data ? response.data.results : response.data as any[]
        const pending = shops.filter(s => !s.is_active || s.status === 'pending').length
        setPendingShopsCount(pending)
      }
    } catch (error) {
      console.error('Error loading pending shops count:', error)
    }
  }
  
  const handleSignOut = async () => {
    await logout()
    navigate('/login')
  }

  const handleMouseEnter = () => {
    if (timeoutRef.current) {
      window.clearTimeout(timeoutRef.current)
    }
    setIsDropdownOpen(true)
  }

  const handleMouseLeave = () => {
    timeoutRef.current = window.setTimeout(() => {
      setIsDropdownOpen(false)
    }, 200)
  }

  return (
    <header className="bg-white border-b border-gray-200 h-16 flex items-center px-4 sticky top-0 z-10">
      <button
        onClick={toggleSidebar}
        className="p-2 rounded-md text-gray-600 hover:bg-gray-100 focus:outline-none"
        title={isSidebarOpen ? 'Réduire le menu' : 'Ouvrir le menu'}
      >
        {isSidebarOpen ? <PanelLeftClose size={20} /> : <PanelLeftOpen size={20} />}
      </button>

      {/* Navigation Menu */}
      <nav className="hidden xl:flex items-center gap-1 ml-6">
        <Link to="/" className="flex items-center gap-2 px-3 py-2 text-sm text-gray-600 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors">
          <Home size={16} />
          <span>Accueil</span>
        </Link>
        <Link to="/categories" className="flex items-center gap-2 px-3 py-2 text-sm text-gray-600 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors">
          <Grid size={16} />
          <span>Catégories</span>
        </Link>
        <Link to="/shops" className="flex items-center gap-2 px-3 py-2 text-sm text-gray-600 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors">
          <StoreIcon size={16} />
          <span>Boutiques</span>
        </Link>
        <Link to="/favorites" className="flex items-center gap-2 px-3 py-2 text-sm text-gray-600 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors">
          <Heart size={16} />
          <span>Favoris</span>
        </Link>
      </nav>

      <AdminGlobalSearch basePath="/superadmin" accent="indigo" />

      <div className="flex items-center ml-auto gap-3">
        <button 
          onClick={() => navigate('/superadmin/shop-requests')}
          className="p-2 rounded-full text-gray-600 hover:bg-gray-100 relative"
          title="Boutiques en attente d'approbation"
        >
          <AlertCircle size={20} />
          {pendingShopsCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] flex items-center justify-center bg-yellow-500 text-white text-[10px] font-bold rounded-full px-1">
              {pendingShopsCount > 99 ? '99+' : pendingShopsCount}
            </span>
          )}
        </button>

        <NotificationBell variant="light" />

        <div 
          className="relative ml-2"
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
        >
          <button className="flex items-center gap-2 text-sm font-medium text-gray-700 hover:text-gray-900">
            <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-800 font-bold">
              {user?.email?.charAt(0).toUpperCase() || 'S'}
            </div>
            <span className="hidden md:block">Super Admin</span>
            <ChevronDown size={16} />
          </button>

          {isDropdownOpen && (
            <div className="absolute right-0 mt-2 w-48 bg-white border border-gray-200 rounded-md shadow-lg py-1 z-20">
              <Link
                to="/superadmin/profile"
                onClick={() => setIsDropdownOpen(false)}
                className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
              >
                Votre profil
              </Link>
              <Link
                to="/superadmin/audit"
                onClick={() => setIsDropdownOpen(false)}
                className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
              >
                Journal d'activité
              </Link>
              <Link
                to="/superadmin/permissions"
                onClick={() => setIsDropdownOpen(false)}
                className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
              >
                Permissions
              </Link>
              <button
                onClick={handleSignOut}
                className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-2"
              >
                <LogOut size={16} />
                Se déconnecter
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}

export default SuperAdminDashboardHeader
