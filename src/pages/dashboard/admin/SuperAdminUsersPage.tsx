import React, { useState, useEffect, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Users, UserPlus, Edit2, Trash2, Shield, ShieldCheck, Store, User as UserIcon, X, Save, Key, LayoutGrid, List, Bell, Send, Eye, EyeOff, Copy, RefreshCcw, Mail } from 'lucide-react'
import { usersService, UserData, CreateUserData, UserCounts, UserRoleFilter } from '../../../lib/api/usersService'
import { notificationsService } from '../../../lib/api/notificationsService'
import { messagesService } from '../../../lib/api/messagesService'
import { shopsService } from '../../../lib/api/shopsService'
import { MessageSquare } from 'lucide-react'
import { useToast } from '../../../components/Toast'
import { useConfirm } from '../../../components/ConfirmModal'
import { usePermissions } from '../../../hooks/usePermissions'
import { UserInfoModal } from './SuperAdminUsersPage_InfoModal'
import { useAdminCacheStore } from '../../../stores/adminCacheStore'
import { AdminPageHeader } from '../../../components/admin/AdminPageHeader'
import { AdminKpiCard } from '../../../components/admin/AdminKpiCard'
import { AdminFilterBar, AdminActiveFilterChip, AdminFilterPill } from '../../../components/admin/AdminFilterBar'
import { AdminSkeleton, AdminEmptyState } from '../../../components/admin/AdminSkeleton'
import { getDisplayEmail, getDisplayPhone, isSyntheticPhoneEmail } from '../../../lib/userContact'

const SuperAdminUsersPage: React.FC = () => {
  const { showToast } = useToast()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const urlSearchParam = (searchParams.get('search') || '').trim()
  const { confirm, alert: showAlert } = useConfirm()
  const {
    canViewUsers,
    canEditUsers,
    canDeleteUsers,
    canCreateUsers,
    canResetPassword,
    canChangeUserStatus,
    canSendNotifications,
    canManageMessages,
    canViewAudit,
    isSuperAdmin
  } = usePermissions()
  const { setCache, getCache, clearCache, isFresh } = useAdminCacheStore()
  const [users, setUsers] = useState<UserData[]>([])
  const [counts, setCounts] = useState<UserCounts>({
    total: 0,
    active: 0,
    suspended: 0,
    clients: 0,
    vendors: 0,
    admins: 0,
    super_admins: 0,
  })
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState(() => urlSearchParam)
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState(() => urlSearchParam)
  const [currentPage, setCurrentPage] = useState(1)

  useEffect(() => {
    if (urlSearchParam) {
      setSearchQuery(urlSearchParam)
      setDebouncedSearchQuery(urlSearchParam)
      setCurrentPage(1)
    }
  }, [urlSearchParam])
  const [totalCount, setTotalCount] = useState(0)
  const [selectedFilter, setSelectedFilter] = useState<'all' | UserRoleFilter>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const requestSeqRef = useRef(0)
  const [editingUser, setEditingUser] = useState<UserData | null>(null)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
  const [isResetPasswordModalOpen, setIsResetPasswordModalOpen] = useState(false)
  const [userToResetPassword, setUserToResetPassword] = useState<UserData | null>(null)
  const [newPassword, setNewPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [sendByEmail, setSendByEmail] = useState(false)
  const [userToDelete, setUserToDelete] = useState<UserData | null>(null)
  const [formData, setFormData] = useState<Partial<UserData>>({})
  const [createFormData, setCreateFormData] = useState<CreateUserData>({
    username: '',
    email: '',
    password: '',
    first_name: '',
    last_name: '',
    phone: '',
    is_seller: false,
    is_staff: false,
    is_superuser: false,
    is_active: true
  })
  const [actionLoading, setActionLoading] = useState(false)

  // Notification state
  const [isNotifModalOpen, setIsNotifModalOpen] = useState(false)
  const [userToNotify, setUserToNotify] = useState<UserData | null>(null)
  const [notifData, setNotifData] = useState({ title: '', content: '', type: 'info' as 'info' | 'promotion' | 'system' })
  const [notifSending, setNotifSending] = useState(false)

  // Message state
  const [isMsgModalOpen, setIsMsgModalOpen] = useState(false)
  const [userToMessage, setUserToMessage] = useState<UserData | null>(null)
  const [msgContent, setMsgContent] = useState('')
  const [msgSending, setMsgSending] = useState(false)

  const displayEmail = (user?: Partial<UserData> | null) => {
    if (!user) return ''
    return getDisplayEmail(user.email) || getDisplayPhone(user.phone, user.email) || 'Aucun email'
  }

  const displayPhoneForUser = (user?: Partial<UserData> | null) => {
    if (!user) return null
    return getDisplayPhone(user.phone, user.email)
  }

  // User info modal state
  const [isInfoModalOpen, setIsInfoModalOpen] = useState(false)
  const [userToView, setUserToView] = useState<UserData | null>(null)
  const [userShop, setUserShop] = useState<any>(null)
  const [loadingShop, setLoadingShop] = useState(false)

  const pageSize = 24

  // Handle Search Debounce
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery)
      if (searchQuery.trim() !== debouncedSearchQuery.trim()) {
        setCurrentPage(1)
      }
    }, 350)
    return () => clearTimeout(timer)
  }, [searchQuery])

  const isDefaultUnfiltered =
    !debouncedSearchQuery.trim() &&
    selectedFilter === 'all' &&
    statusFilter === 'all' &&
    currentPage === 1

  useEffect(() => {
    if (isDefaultUnfiltered) {
      const cached = getCache('users')
      if (cached && Array.isArray(cached.data)) {
        setUsers(cached.data)
        setTotalCount(cached.totalCount)
        setLoading(false)
        if (!isFresh('users')) {
          setRefreshing(true)
          loadUsers(true)
        } else {
          // Always ensure global counts are loaded from API
          loadUsers(true)
        }
        return
      }
    }
    loadUsers(false)
  }, [debouncedSearchQuery, selectedFilter, statusFilter, currentPage])

  const loadUsers = async (silent = false) => {
    const reqId = ++requestSeqRef.current
    try {
      if (silent) {
        setRefreshing(true)
      } else {
        setLoading(true)
      }
      setError(null)

      const response = await usersService.getAllUsers({
        page: currentPage,
        pageSize,
        search: debouncedSearchQuery.trim() || undefined,
        role: selectedFilter !== 'all' ? selectedFilter : undefined,
        isActive:
          statusFilter === 'active'
            ? true
            : statusFilter === 'suspended'
              ? false
              : undefined,
      })

      if (reqId !== requestSeqRef.current) return

      if (response.data) {
        let loadedUsers: UserData[] = []
        let count = 0
        if (Array.isArray(response.data)) {
          loadedUsers = response.data
          count = response.data.length
        } else if (response.data.results) {
          loadedUsers = response.data.results
          count = response.data.count ?? response.data.results.length
          if (response.data.counts) {
            setCounts(response.data.counts)
          }
        }

        setUsers(loadedUsers)
        setTotalCount(count)
        if (isDefaultUnfiltered) {
          setCache('users', loadedUsers, count)
        }
      }
    } catch (err: any) {
      if (reqId !== requestSeqRef.current) return
      console.error('Erreur chargement utilisateurs:', err)
      if (!silent) {
        setError(err.message || 'Erreur lors du chargement des utilisateurs')
      }
    } finally {
      if (reqId === requestSeqRef.current) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }

  const handleEditUser = (user: UserData) => {
    setEditingUser(user)
    setFormData({
      username: user.username,
      email: getDisplayEmail(user.email) || '',
      first_name: user.first_name,
      last_name: user.last_name,
      phone: getDisplayPhone(user.phone, user.email) || '',
      is_seller: user.is_seller,
      is_staff: user.is_staff,
      is_superuser: user.is_superuser,
      is_active: user.is_active
    })
    setIsEditModalOpen(true)
  }

  const applyUpdatedUser = (updatedUser: UserData) => {
    setUsers(prev => prev.map(u => (u.id === updatedUser.id ? { ...u, ...updatedUser } : u)))
  }

  const validateUpdatedUser = (
    updatedUser: UserData | undefined,
    expected: Partial<Pick<UserData, 'is_staff' | 'is_seller' | 'is_superuser' | 'is_active'>>
  ): UserData => {
    if (!updatedUser || !updatedUser.id) {
      throw new Error('Réponse invalide du serveur : aucune donnée utilisateur retournée')
    }
    if (expected.is_staff !== undefined && updatedUser.is_staff !== expected.is_staff) {
      throw new Error("La modification du statut administrateur n'a pas été enregistrée par le serveur")
    }
    if (expected.is_seller !== undefined && updatedUser.is_seller !== expected.is_seller) {
      throw new Error("La modification du rôle vendeur n'a pas été enregistrée par le serveur")
    }
    if (expected.is_superuser !== undefined && updatedUser.is_superuser !== expected.is_superuser) {
      throw new Error("La modification du rôle super admin n'a pas été enregistrée par le serveur")
    }
    if (expected.is_active !== undefined && updatedUser.is_active !== expected.is_active) {
      throw new Error("La modification du statut actif n'a pas été enregistrée par le serveur")
    }
    return updatedUser
  }

  const handleSaveUser = async () => {
    if (!editingUser || !canEditUsers()) return

    try {
      setActionLoading(true)
      const payload: Partial<UserData> = { ...formData }
      if (!canChangeUserStatus()) delete payload.is_active
      if (!isSuperAdmin) {
        delete payload.is_staff
        delete payload.is_superuser
      }
      if (!payload.email?.trim() && isSyntheticPhoneEmail(editingUser.email)) {
        delete payload.email
      }
      const response = await usersService.updateUser(editingUser.id, payload)
      const updatedUser = validateUpdatedUser(response.data, {
        is_staff: formData.is_staff,
        is_seller: formData.is_seller,
        is_superuser: formData.is_superuser,
        is_active: formData.is_active,
      })
      clearCache('users')
      applyUpdatedUser(updatedUser)
      setIsEditModalOpen(false)
      setEditingUser(null)
      await loadUsers(false)
      showToast('Utilisateur mis à jour avec succès!', 'success')
    } catch (err: any) {
      console.error('Update error:', err)
      showToast(err.message || "Erreur lors de la mise à jour de l'utilisateur", 'error')
    } finally {
      setActionLoading(false)
    }
  }

  const handleDeleteClick = (user: UserData) => {
    if (!canDeleteUsers()) return
    setUserToDelete(user)
    setIsDeleteModalOpen(true)
  }

  const handleConfirmDelete = async () => {
    if (!userToDelete || !canDeleteUsers()) return

    try {
      setActionLoading(true)
      await usersService.deleteUser(userToDelete.id)
      clearCache('users')
      setUsers(prev => prev.filter(u => u.id !== userToDelete.id))
      setIsDeleteModalOpen(false)
      setUserToDelete(null)
      await loadUsers(false)
      showToast('Utilisateur supprimé avec succès', 'success')
    } catch (err: any) {
      showToast(err.message || "Erreur lors de la suppression de l'utilisateur", 'error')
    } finally {
      setActionLoading(false)
    }
  }

  const handleToggleActive = async (user: UserData) => {
    if (!canChangeUserStatus()) return
    try {
      const nextActive = !user.is_active
      const response = await usersService.updateUser(user.id, { is_active: nextActive })
      const updatedUser = validateUpdatedUser(response.data, { is_active: nextActive })
      clearCache('users')
      applyUpdatedUser(updatedUser)
      await loadUsers(false)
      showToast('Statut modifié avec succès', 'success')
    } catch (err: any) {
      showToast(err.message || 'Erreur lors de la modification du statut', 'error')
    }
  }

  const handleToggleSeller = async (user: UserData) => {
    if (!canEditUsers()) return
    try {
      const nextSeller = !user.is_seller
      const response = await usersService.updateUser(user.id, { is_seller: nextSeller })
      const updatedUser = validateUpdatedUser(response.data, { is_seller: nextSeller })
      clearCache('users')
      applyUpdatedUser(updatedUser)
      await loadUsers(false)
      showToast('Rôle modifié avec succès', 'success')
    } catch (err: any) {
      showToast(err.message || 'Erreur lors de la modification du rôle', 'error')
    }
  }

  const handleToggleStaff = async (user: UserData) => {
    if (!isSuperAdmin) return
    try {
      const nextStaff = !user.is_staff
      const response = await usersService.updateUser(user.id, { is_staff: nextStaff })
      const updatedUser = validateUpdatedUser(response.data, { is_staff: nextStaff })
      clearCache('users')
      applyUpdatedUser(updatedUser)
      await loadUsers(false)
      showToast('Statut admin modifié avec succès', 'success')
    } catch (err: any) {
      showToast(err.message || 'Erreur lors de la modification du statut admin', 'error')
    }
  }

  const handleOpenResetPassword = (user: UserData) => {
    if (!canResetPassword()) return
    setUserToResetPassword(user)
    setNewPassword('')
    setShowPassword(false)
    setIsResetPasswordModalOpen(true)
  }

  const generatePassword = (length: number = 12): string => {
    const charset = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*'
    let password = ''
    for (let i = 0; i < length; i++) {
      password += charset.charAt(Math.floor(Math.random() * charset.length))
    }
    return password
  }

  const handleGeneratePassword = () => {
    const generated = generatePassword(12)
    setNewPassword(generated)
    setShowPassword(true)
  }

  const handleCopyPassword = () => {
    navigator.clipboard.writeText(newPassword)
    showToast('Mot de passe copié!', 'success')
  }

  const handleResetPassword = async () => {
    if (!userToResetPassword || !canResetPassword()) return

    // Validation différente selon le mode
    if (sendByEmail) {
      // Mode email : pas besoin de mot de passe
      try {
        setActionLoading(true)
        await usersService.sendPasswordResetLink(userToResetPassword.id)
        showToast('Lien de réinitialisation envoyé par email!', 'success')
        setIsResetPasswordModalOpen(false)
        setUserToResetPassword(null)
        setNewPassword('')
        setSendByEmail(false)
      } catch (err: any) {
        showToast(err.message || 'Erreur lors de l\'envoi du lien', 'error')
      } finally {
        setActionLoading(false)
      }
    } else {
      // Mode manuel : validation du mot de passe requise
      if (!newPassword) {
        showToast('Veuillez entrer un mot de passe', 'error')
        return
      }

      if (newPassword.length < 8) {
        showToast('Le mot de passe doit contenir au moins 8 caractères', 'error')
        return
      }

      try {
        setActionLoading(true)
        await usersService.resetPassword(userToResetPassword.id, newPassword)
        showToast('Mot de passe réinitialisé avec succès!', 'success')
        setIsResetPasswordModalOpen(false)
        setUserToResetPassword(null)
        setNewPassword('')
      } catch (err: any) {
        showToast(err.message || 'Erreur lors de la réinitialisation du mot de passe', 'error')
      } finally {
        setActionLoading(false)
      }
    }
  }

  const handleCreateUser = () => {
    setCreateFormData({
      username: '',
      email: '',
      password: '',
      first_name: '',
      last_name: '',
      phone: '',
      is_seller: false,
      is_staff: false,
      is_superuser: false,
      is_active: true
    })
    setIsCreateModalOpen(true)
  }

  const handleSaveNewUser = async () => {
    if (!createFormData.username || !createFormData.email || !createFormData.password) {
      showToast('Veuillez remplir tous les champs obligatoires (username, email, password)', 'error')
      return
    }

    try {
      setActionLoading(true)
      const response = await usersService.createUser(createFormData)
      if (!response.data || !response.data.id) {
        throw new Error("Réponse invalide du serveur lors de la création de l'utilisateur")
      }
      clearCache('users')
      setIsCreateModalOpen(false)
      await loadUsers(false)
      showToast('Utilisateur créé avec succès', 'success')
    } catch (err: any) {
      showToast(err.message || 'Erreur lors de la création de l\'utilisateur', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  const handleOpenNotifModal = (user: UserData) => {
    setUserToNotify(user)
    setNotifData({ title: '', content: '', type: 'info' })
    setIsNotifModalOpen(true)
  }

  const handleSendNotification = async () => {
    if (!userToNotify || !notifData.title.trim() || !notifData.content.trim()) {
      showToast('Veuillez remplir le titre et le contenu', 'error')
      return
    }

    try {
      setNotifSending(true)
      await notificationsService.sendToUser(userToNotify.id, {
        title: notifData.title,
        content: notifData.content,
        type: notifData.type
      })
      showToast('Notification envoyée avec succès !', 'success')
      setIsNotifModalOpen(false)
      setUserToNotify(null)
    } catch (err: any) {
      showToast(err.message || 'Erreur lors de l\'envoi', 'error')
    } finally {
      setNotifSending(false)
    }
  }

  const handleOpenMsgModal = (user: UserData) => {
    setUserToMessage(user)
    setMsgContent('')
    setIsMsgModalOpen(true)
  }

  const handleOpenInfoModal = async (user: UserData) => {
    setUserToView(user)
    setUserShop(null)
    setIsInfoModalOpen(true)

    // Load shop if user is a vendor
    if (user.is_seller) {
      try {
        setLoadingShop(true)
        // Use admin endpoint which includes inactive shops and more fields
        const response = await shopsService.getAllShopsAdmin({ page: 1 })
        if (response.data) {
          const shopsList = Array.isArray(response.data) ? response.data : response.data.results || []

          if (import.meta.env.DEV) {
            console.log('🔍 Looking for shop for user:', user.id, user.username, user.email)
            console.log('📦 Total shops loaded:', shopsList.length)
            if (shopsList[0]) {
              console.log('🏪 Shop fields available:', Object.keys(shopsList[0]))
              console.log('🏪 First shop owner fields:', {
                owner_id: shopsList[0].owner_id,
                owner_name: shopsList[0].owner_name,
                owner_email: shopsList[0].owner_email,
                owner: (shopsList[0] as any).owner,
                user_id: (shopsList[0] as any).user_id,
                user: (shopsList[0] as any).user,
              })
            }
          }

          const userId = String(user.id)

          // Try multiple matching strategies with String() conversion
          let vendorShop = shopsList.find((shop: any) => String(shop.owner_id) === userId)
          if (!vendorShop) {
            vendorShop = shopsList.find((shop: any) => String(shop.user_id) === userId)
          }
          if (!vendorShop) {
            vendorShop = shopsList.find((shop: any) => String(shop.owner) === userId)
          }
          if (!vendorShop) {
            // Try nested owner object
            vendorShop = shopsList.find((shop: any) =>
              shop.owner && typeof shop.owner === 'object' && String(shop.owner.id) === userId
            )
          }
          if (!vendorShop) {
            // Try nested user object
            vendorShop = shopsList.find((shop: any) =>
              shop.user && typeof shop.user === 'object' && String(shop.user.id) === userId
            )
          }
          if (!vendorShop && user.email) {
            // Fallback: match by email
            vendorShop = shopsList.find((shop: any) =>
              shop.owner_email === user.email || shop.email === user.email
            )
          }
          if (!vendorShop && user.username) {
            // Fallback: match by owner_name containing username
            vendorShop = shopsList.find((shop: any) =>
              shop.owner_name && shop.owner_name.toLowerCase().includes(user.username.toLowerCase())
            )
          }

          if (import.meta.env.DEV) {
            console.log('✅ Shop found:', vendorShop ? vendorShop.name : 'None')
          }
          setUserShop(vendorShop || null)
        }
      } catch (err) {
        console.error('Error loading shop:', err)
      } finally {
        setLoadingShop(false)
      }
    }
  }

  const handleSendMessage = async () => {
    if (!userToMessage || !msgContent.trim()) {
      showToast('Veuillez écrire un message', 'error')
      return
    }

    try {
      setMsgSending(true)
      // Optimized: single API call to create conversation and send message
      await messagesService.sendDirectToUser(userToMessage.id, msgContent)
      showToast('Message envoyé avec succès !', 'success')
      setIsMsgModalOpen(false)
      setUserToMessage(null)
      setMsgContent('')
    } catch (err: any) {
      showToast(err.message || 'Erreur lors de l\'envoi', 'error')
    } finally {
      setMsgSending(false)
    }
  }

  const getRoleBadge = (user: UserData) => {
    if (user.is_superuser) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-purple-100 text-purple-800">
          <ShieldCheck size={12} />
          Super Admin
        </span>
      )
    }
    if (user.is_staff) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-red-100 text-red-800">
          <Shield size={12} />
          Admin
        </span>
      )
    }
    if (user.is_seller) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
          <Store size={12} />
          Vendeur
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
        <UserIcon size={12} />
        Client
      </span>
    )
  }

  const getStatusBadge = (isActive: boolean) => {
    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${isActive
        ? 'bg-green-100 text-green-800'
        : 'bg-gray-100 text-gray-800'
        }`}>
        {isActive ? 'Actif' : 'Inactif'}
      </span>
    )
  }

  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    return date.toLocaleDateString('fr-FR', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    })
  }

  const displayedUsers = users
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))

  const globalTotal = counts.total || totalCount
  const globalAdminsTotal = counts.admins + counts.super_admins
  const pct = (part: number) => (globalTotal > 0 ? Math.round((part / globalTotal) * 100) : 0)

  const handleResetFilters = () => {
    setSearchQuery('')
    setDebouncedSearchQuery('')
    setSelectedFilter('all')
    setStatusFilter('all')
    setCurrentPage(1)
  }

  const rolePills: AdminFilterPill[] = [
    { id: 'all', label: 'Tous', count: globalTotal },
    { id: 'client', label: 'Clients', count: counts.clients },
    { id: 'vendor', label: 'Vendeurs', count: counts.vendors },
    { id: 'admin', label: 'Admins', count: counts.admins },
    ...(isSuperAdmin
      ? [{ id: 'super_admin', label: 'Super Admins', count: counts.super_admins }]
      : []),
  ]

  const activeChips: AdminActiveFilterChip[] = []
  if (selectedFilter !== 'all') {
    const labelMap: Record<string, string> = {
      client: 'Clients',
      vendor: 'Vendeurs',
      admin: 'Admins',
      super_admin: 'Super Admins',
    }
    activeChips.push({
      id: 'role',
      label: `Rôle : ${labelMap[selectedFilter] || selectedFilter}`,
      onRemove: () => {
        setSelectedFilter('all')
        setCurrentPage(1)
      },
    })
  }
  if (statusFilter !== 'all') {
    activeChips.push({
      id: 'status',
      label: `Statut : ${statusFilter === 'active' ? 'Actifs' : 'Suspendus'}`,
      onRemove: () => {
        setStatusFilter('all')
        setCurrentPage(1)
      },
    })
  }
  if (searchQuery.trim()) {
    activeChips.push({
      id: 'search',
      label: `Recherche : "${searchQuery.trim()}"`,
      onRemove: () => {
        setSearchQuery('')
        setDebouncedSearchQuery('')
        setCurrentPage(1)
      },
    })
  }

  // Helper pour les couleurs de rôle
  const getRoleColor = (user: UserData) => {
    if (user.is_superuser) return 'from-violet-600 to-indigo-600'
    if (user.is_staff) return 'from-indigo-500 to-violet-500'
    if (user.is_seller) return 'from-emerald-500 to-teal-500'
    return 'from-slate-500 to-slate-600'
  }

  const getRoleLabel = (user: UserData) => {
    if (user.is_superuser) return { icon: ShieldCheck, label: 'Super Admin', bg: 'bg-violet-50 text-violet-700' }
    if (user.is_staff) return { icon: Shield, label: 'Admin', bg: 'bg-indigo-50 text-indigo-700' }
    if (user.is_seller) return { icon: Store, label: 'Vendeur', bg: 'bg-emerald-50 text-emerald-700' }
    return { icon: UserIcon, label: 'Client', bg: 'bg-slate-100 text-slate-700' }
  }

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <AdminPageHeader
        icon={<Users className="w-5 h-5" />}
        title="Utilisateurs"
        subtitle="Gérez les comptes, rôles et statuts de toute la plateforme."
        count={globalTotal}
        countLabel="comptes"
        onRefresh={() => loadUsers(true)}
        refreshing={refreshing}
        actions={
          canCreateUsers() && (
            <button
              type="button"
              onClick={handleCreateUser}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white rounded-xl shadow-sm transition-all"
            >
              <UserPlus className="w-4 h-4" />
              <span>Créer un utilisateur</span>
            </button>
          )
        }
      />

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm flex items-center justify-between">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => loadUsers(false)}
            className="text-xs font-semibold underline hover:no-underline"
          >
            Réessayer
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <AdminKpiCard
          label="Total"
          value={globalTotal}
          subtitle={`${counts.suspended} suspendu${counts.suspended > 1 ? 's' : ''}`}
          icon={<Users className="w-5 h-5" />}
          tone="indigo"
          active={selectedFilter === 'all' && statusFilter === 'all'}
          proportion={100}
          onClick={() => {
            setSelectedFilter('all')
            setStatusFilter('all')
            setCurrentPage(1)
          }}
        />
        <AdminKpiCard
          label="Actifs"
          value={counts.active}
          subtitle={`${pct(counts.active)}% de la base`}
          icon={<ShieldCheck className="w-5 h-5" />}
          tone="emerald"
          active={statusFilter === 'active'}
          proportion={pct(counts.active)}
          onClick={() => {
            setStatusFilter((prev) => (prev === 'active' ? 'all' : 'active'))
            setCurrentPage(1)
          }}
        />
        <AdminKpiCard
          label="Vendeurs"
          value={counts.vendors}
          subtitle={`${pct(counts.vendors)}% de la base`}
          icon={<Store className="w-5 h-5" />}
          tone="blue"
          active={selectedFilter === 'vendor'}
          proportion={pct(counts.vendors)}
          onClick={() => {
            setSelectedFilter((prev) => (prev === 'vendor' ? 'all' : 'vendor'))
            setCurrentPage(1)
          }}
        />
        <AdminKpiCard
          label="Admins"
          value={globalAdminsTotal}
          subtitle={
            isSuperAdmin
              ? `${counts.admins} admin · ${counts.super_admins} super`
              : `${counts.admins} administrateur${counts.admins > 1 ? 's' : ''}`
          }
          icon={<Shield className="w-5 h-5" />}
          tone="violet"
          active={selectedFilter === 'admin' || selectedFilter === 'super_admin'}
          proportion={pct(globalAdminsTotal)}
          onClick={() => {
            setSelectedFilter((prev) => (prev === 'admin' ? 'all' : 'admin'))
            setCurrentPage(1)
          }}
        />
      </div>

      {/* Filter Bar */}
      <AdminFilterBar
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Rechercher par nom, email, pseudo ou téléphone..."
        pills={rolePills}
        activePillId={selectedFilter}
        onPillChange={(id) => {
          setSelectedFilter(id as 'all' | UserRoleFilter)
          setCurrentPage(1)
        }}
        chips={activeChips}
        onResetAll={handleResetFilters}
        rightSlot={
          <>
            <div className="inline-flex p-1 bg-gray-100 rounded-xl border border-gray-200/70">
              {(
                [
                  { id: 'all', label: 'Tous' },
                  { id: 'active', label: `Actifs (${counts.active})` },
                  { id: 'suspended', label: `Suspendus (${counts.suspended})` },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(opt.id)
                    setCurrentPage(1)
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    statusFilter === opt.id
                      ? 'bg-white text-indigo-700 shadow-sm'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="inline-flex p-1 bg-gray-100 rounded-xl border border-gray-200/70">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-lg transition-all ${
                  viewMode === 'grid' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-500 hover:text-gray-800'
                }`}
                title="Vue grille"
                aria-label="Vue grille"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded-lg transition-all ${
                  viewMode === 'list' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-500 hover:text-gray-800'
                }`}
                title="Vue liste"
                aria-label="Vue liste"
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </>
        }
      />

      {/* Content */}
      {loading ? (
        <AdminSkeleton variant={viewMode === 'grid' ? 'cards' : 'table'} count={6} />
      ) : displayedUsers.length === 0 ? (
        <AdminEmptyState
          icon={<UserIcon className="w-6 h-6" />}
          title="Aucun utilisateur trouvé"
          description="Aucun compte ne correspond aux filtres sélectionnés."
          action={
            activeChips.length > 0 && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-4 py-2 text-sm font-medium bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors"
              >
                Réinitialiser les filtres
              </button>
            )
          }
        />
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
          {displayedUsers.map((user) => {
            const roleInfo = getRoleLabel(user)
            const gradient = getRoleColor(user)

            return (
              <div
                key={user.id}
                className="group bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-md hover:border-indigo-200/70 transition-all duration-150 overflow-hidden flex flex-col"
              >
                <div className="p-4 flex items-start gap-3.5">
                  <div
                    className={`w-12 h-12 rounded-xl bg-gradient-to-br ${gradient} flex items-center justify-center text-base font-bold text-white uppercase shrink-0`}
                  >
                    {(user.first_name?.[0] || user.username?.[0] || 'U').toUpperCase()}
                    {(user.last_name?.[0] || user.username?.[1] || '').toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-gray-900 truncate">
                        {user.first_name || user.last_name
                          ? `${user.first_name || ''} ${user.last_name || ''}`.trim()
                          : user.username}
                      </h3>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                          user.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${user.is_active ? 'bg-emerald-500' : 'bg-red-500'}`} />
                        {user.is_active ? 'Actif' : 'Suspendu'}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 truncate mt-0.5">@{user.username}</p>
                    <p className="text-xs text-gray-600 truncate mt-1">{displayEmail(user)}</p>
                    {getDisplayEmail(user.email) && displayPhoneForUser(user) && (
                      <p className="text-xs text-gray-400 truncate">{displayPhoneForUser(user)}</p>
                    )}
                  </div>
                </div>

                <div className="px-4 py-3 bg-gray-50/60 border-t border-gray-100 mt-auto flex items-center justify-between gap-2">
                  <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold ${roleInfo.bg}`}>
                    <roleInfo.icon className="w-3.5 h-3.5" />
                    {roleInfo.label}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-gray-400 hidden sm:inline">
                      {formatDate(user.date_joined)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleOpenInfoModal(user)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-gray-200 text-gray-700 hover:border-indigo-300 hover:text-indigo-700 hover:bg-indigo-50/50 transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Dossier
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50/80 border-b border-gray-100">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Utilisateur</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Contact</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Rôle</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Statut</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Inscrit le</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {displayedUsers.map((user) => {
                  const roleInfo = getRoleLabel(user)
                  const gradient = getRoleColor(user)
                  return (
                    <tr key={user.id} className="hover:bg-indigo-50/20 transition-colors">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div
                            className={`h-9 w-9 rounded-xl bg-gradient-to-br ${gradient} flex items-center justify-center text-xs font-bold text-white uppercase shrink-0`}
                          >
                            {user.username?.substring(0, 2) || 'U'}
                          </div>
                          <div>
                            <div className="text-sm font-semibold text-gray-900">
                              {user.first_name || user.last_name
                                ? `${user.first_name || ''} ${user.last_name || ''}`.trim()
                                : user.username}
                            </div>
                            <div className="text-xs text-gray-400">@{user.username}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="text-sm text-gray-700">{displayEmail(user)}</div>
                        {getDisplayEmail(user.email) && displayPhoneForUser(user) && (
                          <div className="text-xs text-gray-400">{displayPhoneForUser(user)}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold ${roleInfo.bg}`}>
                          <roleInfo.icon className="w-3.5 h-3.5" />
                          {roleInfo.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                            user.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${user.is_active ? 'bg-emerald-500' : 'bg-red-500'}`} />
                          {user.is_active ? 'Actif' : 'Suspendu'}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-gray-500">
                        {formatDate(user.date_joined)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-right">
                        <button
                          type="button"
                          onClick={() => handleOpenInfoModal(user)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-gray-50 hover:bg-indigo-50 text-gray-700 hover:text-indigo-700 border border-gray-200/80 transition-colors"
                          title="Détails du compte"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Dossier
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Pagination */}
      {!loading && totalCount > 0 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white rounded-2xl border border-gray-100 px-4 py-3 shadow-sm">
          <p className="text-xs sm:text-sm text-gray-500">
            Affichage de{' '}
            <span className="font-semibold text-gray-900">
              {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, totalCount)}
            </span>{' '}
            sur <span className="font-semibold text-gray-900">{totalCount.toLocaleString('fr-FR')}</span> utilisateur{totalCount > 1 ? 's' : ''}
          </p>
          {totalPages > 1 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1}
                className="px-3.5 py-1.5 rounded-xl border border-gray-200 text-xs sm:text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                Précédent
              </button>
              <span className="px-3 text-xs sm:text-sm font-semibold text-gray-900 tabular-nums">
                Page {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
                className="px-3.5 py-1.5 rounded-xl border border-gray-200 text-xs sm:text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                Suivant
              </button>
            </div>
          )}
        </div>
      )}

      {/* Edit User Modal */}
      {isEditModalOpen && editingUser && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto transform scale-100 transition-all">
            <div className="p-6 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-gray-900">Modifier l'utilisateur</h2>
                <p className="text-sm text-gray-500 mt-1">Mise à jour des informations et permissions</p>
              </div>
              <button
                onClick={() => setIsEditModalOpen(false)}
                className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
              >
                <X size={24} />
              </button>
            </div>

            <div className="p-6 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Username</label>
                  <input
                    type="text"
                    value={formData.username || ''}
                    onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-100 focus:border-indigo-400 transition-all outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Email</label>
                  <input
                    type="email"
                    value={formData.email || ''}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-100 focus:border-indigo-400 transition-all outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-5">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Prénom</label>
                  <input
                    type="text"
                    value={formData.first_name || ''}
                    onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-100 focus:border-indigo-400 transition-all outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Nom</label>
                  <input
                    type="text"
                    value={formData.last_name || ''}
                    onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-100 focus:border-indigo-400 transition-all outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Téléphone</label>
                <input
                  type="text"
                  value={formData.phone || ''}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-100 focus:border-indigo-400 transition-all outline-none"
                />
              </div>

              <div className="bg-gray-50 p-5 rounded-xl border border-gray-100">
                <h4 className="text-sm font-bold text-gray-900 mb-4 uppercase tracking-wider">Rôles et Permissions</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="flex items-center p-3 bg-white rounded-lg border border-gray-200 cursor-pointer hover:border-indigo-300 transition-colors">
                    <input
                      type="checkbox"
                      disabled={!canChangeUserStatus()}
                      checked={formData.is_active || false}
                      onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                      className="w-5 h-5 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <div className="ml-3">
                      <span className="block text-sm font-medium text-gray-900">Compte actif</span>
                      <span className="block text-xs text-gray-500">L'utilisateur peut se connecter</span>
                    </div>
                  </label>
                  <label className="flex items-center p-3 bg-white rounded-lg border border-gray-200 cursor-pointer hover:border-indigo-300 transition-colors">
                    <input
                      type="checkbox"
                      checked={formData.is_seller || false}
                      onChange={(e) => setFormData({ ...formData, is_seller: e.target.checked })}
                      className="w-5 h-5 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <div className="ml-3">
                      <span className="block text-sm font-medium text-gray-900">Vendeur</span>
                      <span className="block text-xs text-gray-500">Accès au dashboard vendeur</span>
                    </div>
                  </label>
                  <label className="flex items-center p-3 bg-white rounded-lg border border-gray-200 cursor-pointer hover:border-indigo-300 transition-colors">
                    <input
                      type="checkbox"
                      disabled={!isSuperAdmin}
                      checked={formData.is_staff || false}
                      onChange={(e) => setFormData({ ...formData, is_staff: e.target.checked })}
                      className="w-5 h-5 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <div className="ml-3">
                      <span className="block text-sm font-medium text-gray-900">Staff / Admin</span>
                      <span className="block text-xs text-gray-500">Accès au back-office</span>
                    </div>
                  </label>
                  <label className="flex items-center p-3 bg-white rounded-lg border border-gray-200 cursor-pointer hover:border-indigo-300 transition-colors">
                    <input
                      type="checkbox"
                      disabled={!isSuperAdmin}
                      checked={formData.is_superuser || false}
                      onChange={(e) => setFormData({ ...formData, is_superuser: e.target.checked })}
                      className="w-5 h-5 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <div className="ml-3">
                      <span className="block text-sm font-medium text-gray-900">Super Admin</span>
                      <span className="block text-xs text-gray-500">Accès complet au système</span>
                    </div>
                  </label>
                </div>
              </div>
            </div>

            <div className="p-6 border-t border-gray-100 flex items-center justify-end gap-3 bg-gray-50/50 rounded-b-2xl">
              <button
                onClick={() => setIsEditModalOpen(false)}
                className="px-5 py-2.5 rounded-xl text-gray-700 font-medium hover:bg-gray-100 transition-colors"
                disabled={actionLoading}
              >
                Annuler
              </button>
              <button
                onClick={handleSaveUser}
                disabled={actionLoading}
                className="flex items-center justify-center gap-2 px-6 py-2.5 bg-indigo-600 text-white rounded-xl font-medium hover:bg-indigo-700 disabled:opacity-50 shadow-lg shadow-indigo-200 transition-colors"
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
          </div >
        </div >
      )
      }

      {/* Create User Modal */}
      {
        isCreateModalOpen && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
              <div className="p-4 sm:p-6 border-b border-gray-200 flex items-center justify-between">
                <h2 className="text-lg sm:text-xl font-bold text-gray-900">Créer un nouvel utilisateur</h2>
                <button
                  onClick={() => setIsCreateModalOpen(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X size={24} />
                </button>
              </div>

              <div className="p-4 sm:p-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Username <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={createFormData.username}
                      onChange={(e) => setCreateFormData({ ...createFormData, username: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Email <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="email"
                      value={createFormData.email}
                      onChange={(e) => setCreateFormData({ ...createFormData, email: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Mot de passe <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="password"
                    value={createFormData.password}
                    onChange={(e) => setCreateFormData({ ...createFormData, password: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Prénom</label>
                    <input
                      type="text"
                      value={createFormData.first_name}
                      onChange={(e) => setCreateFormData({ ...createFormData, first_name: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Nom</label>
                    <input
                      type="text"
                      value={createFormData.last_name}
                      onChange={(e) => setCreateFormData({ ...createFormData, last_name: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Téléphone</label>
                  <input
                    type="text"
                    value={createFormData.phone}
                    onChange={(e) => setCreateFormData({ ...createFormData, phone: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500"
                    placeholder="+223 XX XX XX XX"
                  />
                </div>

                <div className="border-t border-gray-200 pt-4">
                  <label className="block text-sm font-medium text-gray-700 mb-3">Rôles et Permissions</label>
                  <div className="space-y-2">
                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={createFormData.is_active}
                        onChange={(e) => setCreateFormData({ ...createFormData, is_active: e.target.checked })}
                        className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="ml-2 text-sm text-gray-700">Compte actif</span>
                    </label>
                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={createFormData.is_seller}
                        onChange={(e) => setCreateFormData({ ...createFormData, is_seller: e.target.checked })}
                        className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="ml-2 text-sm text-gray-700">Vendeur</span>
                    </label>
                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={createFormData.is_staff}
                        onChange={(e) => setCreateFormData({ ...createFormData, is_staff: e.target.checked })}
                        className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="ml-2 text-sm text-gray-700">Staff / Admin</span>
                    </label>
                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={createFormData.is_superuser}
                        onChange={(e) => setCreateFormData({ ...createFormData, is_superuser: e.target.checked })}
                        className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="ml-2 text-sm text-gray-700">Super Admin</span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="p-4 sm:p-6 border-t border-gray-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3">
                <button
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 order-2 sm:order-1"
                  disabled={actionLoading}
                >
                  Annuler
                </button>
                <button
                  onClick={handleSaveNewUser}
                  disabled={actionLoading}
                  className="flex items-center justify-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 order-1 sm:order-2"
                >
                  {actionLoading ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                      Création...
                    </>
                  ) : (
                    <>
                      <Save size={16} />
                      Créer l'utilisateur
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )
      }

      {/* Delete Confirmation Modal */}
      {
        isDeleteModalOpen && userToDelete && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg shadow-xl w-full max-w-md">
              <div className="p-6">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center">
                    <Trash2 size={24} className="text-red-600" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-gray-900">Supprimer l'utilisateur</h2>
                    <p className="text-sm text-gray-600">Cette action est irréversible</p>
                  </div>
                </div>

                <p className="text-gray-700 mb-6">
                  Êtes-vous sûr de vouloir supprimer l'utilisateur <strong>{userToDelete.username}</strong> ({displayEmail(userToDelete)}) ?
                </p>

                <div className="flex items-center justify-end gap-3">
                  <button
                    onClick={() => setIsDeleteModalOpen(false)}
                    className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                    disabled={actionLoading}
                  >
                    Annuler
                  </button>
                  <button
                    onClick={handleConfirmDelete}
                    disabled={actionLoading}
                    className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
                  >
                    {actionLoading ? (
                      <div className="flex items-center gap-2">
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                        Suppression...
                      </div>
                    ) : (
                      'Supprimer'
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )
      }

      {/* Reset Password Modal */}
      {
        isResetPasswordModalOpen && userToResetPassword && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg shadow-xl w-full max-w-md">
              <div className="p-6">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-12 h-12 rounded-full bg-orange-100 flex items-center justify-center">
                    <Key size={24} className="text-orange-600" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-gray-900">Réinitialiser le mot de passe</h2>
                    <p className="text-sm text-gray-600">{userToResetPassword.username} ({displayEmail(userToResetPassword)})</p>
                  </div>
                </div>

                <div className="mb-6 space-y-3">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Nouveau mot de passe
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimum 8 caractères"
                      className="w-full px-4 py-2 pr-24 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                    />
                    <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="p-1.5 text-gray-400 hover:text-gray-600 rounded"
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                      {newPassword && (
                        <button
                          type="button"
                          onClick={handleCopyPassword}
                          className="p-1.5 text-gray-400 hover:text-blue-600 rounded"
                          title="Copier"
                        >
                          <Copy size={18} />
                        </button>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleGeneratePassword}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
                  >
                    <RefreshCcw size={16} />
                    Générer un mot de passe
                  </button>
                  <p className="text-xs text-gray-500">
                    Le mot de passe doit contenir au moins 8 caractères
                  </p>

                  {/* Option envoi lien par email */}
                  <label className="flex items-center gap-3 p-3 bg-blue-50 rounded-lg cursor-pointer hover:bg-blue-100 transition-colors">
                    <input
                      type="checkbox"
                      checked={sendByEmail}
                      onChange={(e) => setSendByEmail(e.target.checked)}
                      className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                    />
                    <div className="flex flex-col">
                      <div className="flex items-center gap-2">
                        <Mail size={18} className="text-blue-600" />
                        <span className="text-sm font-medium text-gray-700">Envoyer un lien de réinitialisation par email</span>
                      </div>
                      <span className="text-xs text-gray-500 ml-6">L'utilisateur pourra définir son propre mot de passe</span>
                    </div>
                  </label>
                </div>

                <div className="flex items-center justify-end gap-3">
                  <button
                    onClick={() => {
                      setIsResetPasswordModalOpen(false)
                      setUserToResetPassword(null)
                      setNewPassword('')
                    }}
                    className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                    disabled={actionLoading}
                  >
                    Annuler
                  </button>
                  <button
                    onClick={handleResetPassword}
                    disabled={actionLoading || (!sendByEmail && newPassword.length < 8)}
                    className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 disabled:opacity-50"
                  >
                    {actionLoading ? (
                      <div className="flex items-center gap-2">
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                        Réinitialisation...
                      </div>
                    ) : (
                      'Réinitialiser'
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )
      }

      {/* Notification Modal */}
      {isNotifModalOpen && userToNotify && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="p-6 border-b border-gray-100 bg-gradient-to-r from-purple-500 to-indigo-500 text-white">
              <div className="flex items-center gap-3">
                <Bell size={24} />
                <div>
                  <h2 className="text-xl font-bold">Envoyer une notification</h2>
                  <p className="text-white/80 text-sm">À {userToNotify.username || displayEmail(userToNotify)}</p>
                </div>
              </div>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Type
                </label>
                <div className="flex gap-2">
                  {[/* eslint-disable @typescript-eslint/no-explicit-any */
                    { value: 'info', label: 'Info', color: 'bg-blue-100 text-blue-700' },
                    { value: 'promotion', label: 'Promo', color: 'bg-orange-100 text-orange-700' },
                    { value: 'system', label: 'Système', color: 'bg-gray-100 text-gray-700' }
                  ].map((t) => (
                    <button
                      key={t.value}
                      onClick={() => setNotifData({ ...notifData, type: t.value as any })}
                      className={`px-4 py-2 rounded-lg font-medium transition-all ${notifData.type === t.value
                        ? t.color + ' ring-2 ring-offset-2 ring-purple-300'
                        : 'bg-gray-50 text-gray-600 hover:bg-gray-100'
                        }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Titre
                </label>
                <input
                  type="text"
                  value={notifData.title}
                  onChange={(e) => setNotifData({ ...notifData, title: e.target.value })}
                  placeholder="Ex: Information importante"
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-purple-100 focus:border-purple-300"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Message
                </label>
                <textarea
                  value={notifData.content}
                  onChange={(e) => setNotifData({ ...notifData, content: e.target.value })}
                  placeholder="Votre message..."
                  rows={4}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-purple-100 focus:border-purple-300 resize-none"
                />
              </div>
            </div>

            <div className="p-6 border-t border-gray-100 flex justify-end gap-3 bg-gray-50">
              <button
                onClick={() => { setIsNotifModalOpen(false); setUserToNotify(null) }}
                className="px-5 py-2.5 text-gray-700 font-medium hover:bg-gray-100 rounded-xl"
                disabled={notifSending}
              >
                Annuler
              </button>
              <button
                onClick={handleSendNotification}
                disabled={notifSending || !notifData.title.trim() || !notifData.content.trim()}
                className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-purple-500 to-indigo-500 text-white font-semibold rounded-xl hover:opacity-90 disabled:opacity-50"
              >
                {notifSending ? (
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                ) : (
                  <Send size={18} />
                )}
                {notifSending ? 'Envoi...' : 'Envoyer'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Message Modal */}
      {isMsgModalOpen && userToMessage && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="p-6 border-b border-gray-100 bg-gradient-to-r from-cyan-500 to-blue-500 text-white">
              <div className="flex items-center gap-3">
                <MessageSquare size={24} />
                <div>
                  <h2 className="text-xl font-bold">Envoyer un message</h2>
                  <p className="text-white/80 text-sm">À {userToMessage.username || displayEmail(userToMessage)}</p>
                </div>
              </div>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Message
                </label>
                <textarea
                  value={msgContent}
                  onChange={(e) => setMsgContent(e.target.value)}
                  placeholder="Votre message..."
                  rows={5}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-cyan-100 focus:border-cyan-300 resize-none"
                />
              </div>
            </div>

            <div className="p-6 border-t border-gray-100 flex justify-end gap-3 bg-gray-50">
              <button
                onClick={() => { setIsMsgModalOpen(false); setUserToMessage(null) }}
                className="px-5 py-2.5 text-gray-700 font-medium hover:bg-gray-100 rounded-xl"
                disabled={msgSending}
              >
                Annuler
              </button>
              <button
                onClick={handleSendMessage}
                disabled={msgSending || !msgContent.trim()}
                className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-500 text-white font-semibold rounded-xl hover:opacity-90 disabled:opacity-50"
              >
                {msgSending ? (
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                ) : (
                  <Send size={18} />
                )}
                {msgSending ? 'Envoi...' : 'Envoyer'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* User Info Modal */}
      <UserInfoModal
        isOpen={isInfoModalOpen}
        onClose={() => setIsInfoModalOpen(false)}
        user={userToView}
        userShop={userShop}
        loadingShop={loadingShop}
        canEdit={canEditUsers()}
        canDelete={canDeleteUsers()}
        canResetPassword={canResetPassword()}
        canChangeStatus={canChangeUserStatus()}
        canSendNotifications={canSendNotifications()}
        canSendMessages={canManageMessages()}
        canToggleStaff={isSuperAdmin}
        canViewAudit={canViewAudit()}
        onViewAudit={(targetUser) => {
          const auditBase = isSuperAdmin ? '/superadmin' : '/admin'
          const label =
            [targetUser.first_name, targetUser.last_name].filter(Boolean).join(' ').trim() ||
            targetUser.username ||
            getDisplayEmail(targetUser.email) ||
            targetUser.id
          navigate(
            `${auditBase}/audit?actor_id=${encodeURIComponent(targetUser.id)}&actor_label=${encodeURIComponent(label)}`
          )
        }}
        onSave={async (userId, data) => {
          if (!canEditUsers()) return
          const payload: Partial<UserData> = { ...data }
          if (!isSuperAdmin) {
            delete payload.is_staff
            delete payload.is_superuser
          }
          if (!payload.email?.trim() && isSyntheticPhoneEmail(userToView?.email)) {
            delete payload.email
          }
          await usersService.updateUser(userId, payload)
          await loadUsers()
          showToast('Utilisateur mis à jour avec succès!', 'success')
        }}
        onToggleActive={handleToggleActive}
        onToggleSeller={handleToggleSeller}
        onToggleStaff={handleToggleStaff}
        onResetPassword={handleOpenResetPassword}
        onSendNotification={handleOpenNotifModal}
        onSendMessage={handleOpenMsgModal}
        onDelete={handleDeleteClick}
      />
    </div >
  )
}
export default SuperAdminUsersPage
