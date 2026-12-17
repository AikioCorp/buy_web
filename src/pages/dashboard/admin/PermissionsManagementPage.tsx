import { ADMIN_PERMISSION_GROUPS } from '../../../config/adminPermissionCatalog'
import React, { useState, useEffect, useCallback, useRef } from 'react'
import { Link, useInRouterContext } from 'react-router-dom'
import {
  Shield,
  Save,
  X,
  Search,
  User,
  CheckCircle,
  XCircle,
  AlertCircle,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Info,
  History,
} from 'lucide-react'
import { usersService, UserData } from '../../../lib/api/usersService'
import { usePermissions } from '../../../hooks/usePermissions'
import { useToast } from '../../../components/Toast'
import { getDisplayEmail, getDisplayPhone } from '../../../lib/userContact'

// Groupes de permissions pour une meilleure organisation
const PERMISSION_GROUPS = ADMIN_PERMISSION_GROUPS
const PAGE_SIZE = 100

const getAdminDisplayName = (user: UserData): string => {
  const fullName = [user.first_name, user.last_name].filter(Boolean).join(' ').trim()
  return fullName || user.username || 'Administrateur'
}

const getAdminContactLine = (user: UserData): string => {
  const email = getDisplayEmail(user.email)
  if (email) return email
  const phone = getDisplayPhone(user.phone, user.email)
  if (phone) return phone
  return user.username ? `@${user.username}` : ''
}

const PermissionsManagementPage: React.FC = () => {
  const { showToast } = useToast()
  const { isSuperAdmin, canViewAudit } = usePermissions()
  const inRouter = useInRouterContext()
  const [users, setUsers] = useState<UserData[]>([])
  const [totalCount, setTotalCount] = useState<number | null>(null)
  const [superAdminCount, setSuperAdminCount] = useState<number | null>(null)
  const [currentPage, setCurrentPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [selectedUser, setSelectedUser] = useState<UserData | null>(null)
  const [userPermissions, setUserPermissions] = useState<string[]>([])
  const [actionLoading, setActionLoading] = useState(false)
  const requestSeqRef = useRef(0)

  useEffect(() => {
    const trimmed = searchQuery.trim()
    if (trimmed === debouncedSearch) return
    const timer = setTimeout(() => {
      setDebouncedSearch(trimmed)
      setCurrentPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [searchQuery, debouncedSearch])

  const loadUsers = useCallback(
    async (page: number, search: string) => {
      const reqId = ++requestSeqRef.current
      try {
        setLoading(true)
        setError(null)
        const response = await usersService.getAllUsers({
          page,
          pageSize: PAGE_SIZE,
          role: 'admin',
          search: search || undefined,
        })
        if (reqId !== requestSeqRef.current) return

        const payload = response.data
        const rawResults = Array.isArray(payload?.results) ? payload.results : []
        // Filtrage défensif : exclure tout Super Admin de la liste éditable
        const adminUsers = rawResults.filter(
          (u: UserData) => u.is_staff && !u.is_superuser
        )
        const resolvedCount =
          typeof payload?.count === 'number' ? payload.count : adminUsers.length

        setUsers(adminUsers)
        setTotalCount(resolvedCount)
        if (typeof payload?.counts?.super_admins === 'number') {
          setSuperAdminCount(payload.counts.super_admins)
        }
      } catch (err: any) {
        if (reqId !== requestSeqRef.current) return
        const message = err?.message || 'Erreur lors du chargement des administrateurs'
        setError(message)
        setUsers([])
        setTotalCount(null)
        showToast(message, 'error')
      } finally {
        if (reqId === requestSeqRef.current) {
          setLoading(false)
        }
      }
    },
    [showToast]
  )

  useEffect(() => {
    if (isSuperAdmin) {
      void loadUsers(currentPage, debouncedSearch)
    }
  }, [isSuperAdmin, currentPage, debouncedSearch, loadUsers])

  const totalPages = Math.max(1, Math.ceil((totalCount || 0) / PAGE_SIZE))

  const handleSelectUser = (user: UserData) => {
    setSelectedUser(user)
    setUserPermissions(Array.isArray(user.permissions) ? user.permissions : [])
  }

  const togglePermission = (permissionId: string) => {
    setUserPermissions(prev => {
      if (prev.includes(permissionId)) {
        return prev.filter(p => p !== permissionId)
      } else {
        return [...prev, permissionId]
      }
    })
  }

  const toggleGroupPermissions = (groupPermissions: { id: string; label: string }[]) => {
    const groupIds = groupPermissions.map(p => p.id)
    const allSelected = groupIds.every(id => userPermissions.includes(id))

    if (allSelected) {
      // Désélectionner tout le groupe
      setUserPermissions(prev => prev.filter(p => !groupIds.includes(p)))
    } else {
      // Sélectionner tout le groupe
      setUserPermissions(prev => {
        const newPerms = [...prev]
        groupIds.forEach(id => {
          if (!newPerms.includes(id)) {
            newPerms.push(id)
          }
        })
        return newPerms
      })
    }
  }

  const handleSavePermissions = async () => {
    if (!selectedUser) return

    try {
      setActionLoading(true)
      await usersService.updateUser(selectedUser.id, {
        permissions: userPermissions,
      })
      showToast('Permissions mises à jour avec succès', 'success')
      setSelectedUser(null)
      await loadUsers(currentPage, debouncedSearch)
    } catch (err: any) {
      showToast(err?.message || 'Erreur lors de la mise à jour des permissions', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  if (!isSuperAdmin) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <Shield className="mx-auto h-12 w-12 text-gray-400" />
          <h3 className="mt-2 text-sm font-medium text-gray-900">Accès refusé</h3>
          <p className="mt-1 text-sm text-gray-500">
            Seuls les super administrateurs peuvent gérer les permissions.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
            <Shield className="text-indigo-600" />
            Gestion des Permissions
          </h1>
          <p className="text-gray-600 mt-2">
            Contrôlez précisément les accès de chaque administrateur
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadUsers(currentPage, debouncedSearch)}
          disabled={loading}
          className="inline-flex items-center gap-2 self-start sm:self-auto px-4 py-2 bg-white border border-gray-200 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50 text-sm font-medium"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          Actualiser
        </button>
      </div>

      {/* Note Super Admin */}
      <div className="bg-indigo-50/70 border border-indigo-100 rounded-xl px-4 py-3 flex items-start gap-3 text-sm text-indigo-900">
        <Info className="w-4 h-4 text-indigo-600 flex-shrink-0 mt-0.5" aria-hidden="true" />
        <p>
          Les super administrateurs
          {superAdminCount !== null ? ` (${superAdminCount})` : ''} disposent automatiquement de
          toutes les permissions et sont exclus de cette liste.
          {totalCount !== null && !error && (
            <span className="ml-1 font-medium text-indigo-700">
              {totalCount} administrateur{totalCount > 1 ? 's' : ''} gérable{totalCount > 1 ? 's' : ''}.
            </span>
          )}
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 text-red-700">
            <AlertCircle className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
            <span className="text-sm font-medium">{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadUsers(currentPage, debouncedSearch)}
            disabled={loading}
            className="self-start sm:self-auto px-3.5 py-1.5 text-sm font-medium bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
          >
            Réessayer
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Liste des utilisateurs */}
        <div className="lg:col-span-1 bg-white rounded-xl shadow-sm border border-gray-200 flex flex-col">
          <div className="p-4 border-b border-gray-200">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
              <input
                type="text"
                placeholder="Rechercher un admin..."
                aria-label="Rechercher un administrateur"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              />
            </div>
          </div>

          <div className="divide-y divide-gray-200 max-h-[600px] overflow-y-auto flex-1">
            {loading ? (
              <div className="p-8 text-center" role="status" aria-label="Chargement des administrateurs">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600 mx-auto"></div>
              </div>
            ) : error ? (
              <div className="p-8 text-center text-gray-500">
                <AlertCircle className="mx-auto h-10 w-10 text-red-300 mb-2" aria-hidden="true" />
                <p className="font-medium text-gray-700">Liste des administrateurs indisponible</p>
                <p className="text-xs text-gray-500 mt-1">
                  Impossible de récupérer les comptes administrateurs pour le moment.
                </p>
              </div>
            ) : users.length === 0 ? (
              <div className="p-8 text-center text-gray-500">
                <User className="mx-auto h-12 w-12 text-gray-400 mb-2" aria-hidden="true" />
                <p>
                  {debouncedSearch
                    ? 'Aucun administrateur ne correspond à votre recherche'
                    : 'Aucun administrateur trouvé'}
                </p>
              </div>
            ) : (
              users.map(user => {
                const displayName = getAdminDisplayName(user)
                const contactLine = getAdminContactLine(user)
                return (
                  <button
                    key={user.id}
                    type="button"
                    onClick={() => handleSelectUser(user)}
                    className={`w-full p-4 text-left hover:bg-gray-50 transition-colors ${
                      selectedUser?.id === user.id ? 'bg-indigo-50 border-l-4 border-indigo-600' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-gray-900 truncate">{displayName}</p>
                        {contactLine && (
                          <p className="text-sm text-gray-500 truncate">{contactLine}</p>
                        )}
                        <p className="text-xs text-gray-400 mt-1">
                          {user.permissions?.length || 0} permission(s)
                        </p>
                      </div>
                      {user.is_active ? (
                        <CheckCircle className="text-green-500 flex-shrink-0 ml-2" size={20} />
                      ) : (
                        <XCircle className="text-red-500 flex-shrink-0 ml-2" size={20} />
                      )}
                    </div>
                  </button>
                )
              })
            )}
          </div>

          {!error && totalPages > 1 && (
            <div className="px-4 py-3 border-t border-gray-200 flex items-center justify-between text-xs text-gray-600">
              <span>
                Page {currentPage} sur {totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={loading || currentPage <= 1}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-gray-200 hover:bg-gray-50 disabled:opacity-50"
                >
                  <ChevronLeft size={14} />
                  Précédent
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={loading || currentPage >= totalPages}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-gray-200 hover:bg-gray-50 disabled:opacity-50"
                >
                  Suivant
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Panneau de permissions */}
        <div className="lg:col-span-2 bg-white rounded-xl shadow-sm border border-gray-200">
          {selectedUser ? (
            <div>
              <div className="p-6 border-b border-gray-200">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-xl font-bold text-gray-900 truncate">
                      {getAdminDisplayName(selectedUser)}
                    </h2>
                    <p className="text-sm text-gray-500 mt-1 truncate">
                      {getAdminContactLine(selectedUser)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {canViewAudit() && (() => {
                      const auditHref = `/superadmin/audit?actor_id=${encodeURIComponent(selectedUser.id)}&actor_label=${encodeURIComponent(getAdminDisplayName(selectedUser))}`
                      const cls = 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors'
                      return inRouter ? (
                        <Link to={auditHref} className={cls}>
                          <History size={15} aria-hidden="true" />
                          <span>Voir son activité</span>
                        </Link>
                      ) : (
                        <a href={auditHref} className={cls}>
                          <History size={15} aria-hidden="true" />
                          <span>Voir son activité</span>
                        </a>
                      )
                    })()}
                    <button
                      type="button"
                      onClick={() => setSelectedUser(null)}
                      aria-label="Fermer le panneau de permissions"
                      className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                    >
                      <X size={20} />
                    </button>
                  </div>
                </div>
              </div>

              <div className="p-6 max-h-[600px] overflow-y-auto">
                <div className="space-y-6">
                  {Object.entries(PERMISSION_GROUPS).map(([groupName, permissions]) => {
                    const allSelected = permissions.every(p => userPermissions.includes(p.id))
                    const someSelected = permissions.some(p => userPermissions.includes(p.id))

                    return (
                      <div key={groupName} className="border border-gray-200 rounded-lg p-4">
                        <div className="flex items-center justify-between mb-3">
                          <h3 className="font-semibold text-gray-900">{groupName}</h3>
                          <button
                            type="button"
                            onClick={() => toggleGroupPermissions(permissions)}
                            className={`text-xs px-3 py-1 rounded-full font-medium transition-colors ${
                              allSelected
                                ? 'bg-indigo-100 text-indigo-700 hover:bg-indigo-200'
                                : someSelected
                                ? 'bg-yellow-100 text-yellow-700 hover:bg-yellow-200'
                                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                            }`}
                          >
                            {allSelected ? 'Tout désélectionner' : 'Tout sélectionner'}
                          </button>
                        </div>
                        <div className="space-y-2">
                          {permissions.map(permission => (
                            <label
                              key={permission.id}
                              className="flex items-center p-2 hover:bg-gray-50 rounded-lg cursor-pointer transition-colors"
                            >
                              <input
                                type="checkbox"
                                checked={userPermissions.includes(permission.id)}
                                onChange={() => togglePermission(permission.id)}
                                className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500"
                              />
                              <span className="ml-3 text-sm text-gray-700">{permission.label}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              <div className="p-6 border-t border-gray-200 bg-gray-50 flex items-center justify-between">
                <p className="text-sm text-gray-600">
                  <strong>{userPermissions.length}</strong> permission(s) sélectionnée(s)
                </p>
                <button
                  type="button"
                  onClick={handleSavePermissions}
                  disabled={actionLoading}
                  className="flex items-center gap-2 px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors"
                >
                  {actionLoading ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                      Enregistrement...
                    </>
                  ) : (
                    <>
                      <Save size={18} />
                      Enregistrer
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center h-full min-h-[400px]">
              <div className="text-center">
                <Shield className="mx-auto h-16 w-16 text-gray-300" />
                <h3 className="mt-4 text-lg font-medium text-gray-900">
                  Sélectionnez un administrateur
                </h3>
                <p className="mt-2 text-sm text-gray-500">
                  Choisissez un utilisateur dans la liste pour gérer ses permissions
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default PermissionsManagementPage
