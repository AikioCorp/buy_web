import React, { useState, useEffect } from 'react'
import { Search, UserPlus, Edit2, Trash2, Shield, ShieldCheck, Store, User as UserIcon, X, Save, Key, LayoutGrid, List, Filter, Bell, Send, Eye, EyeOff, Copy, RefreshCcw, Mail, Info } from 'lucide-react'
import { usersService, UserData, CreateUserData } from '../../../lib/api/usersService'
import { notificationsService } from '../../../lib/api/notificationsService'
import { messagesService } from '../../../lib/api/messagesService'
import { shopsService } from '../../../lib/api/shopsService'
import { MessageSquare } from 'lucide-react'
import { useToast } from '../../../components/Toast'
import { useConfirm } from '../../../components/ConfirmModal'
import { usePermissions } from '../../../hooks/usePermissions'
import { UserInfoModal } from './SuperAdminUsersPage_InfoModal'
import { useAdminCacheStore } from '../../../stores/adminCacheStore'

const SuperAdminUsersPage: React.FC = () => {
  const { showToast } = useToast()
  const { confirm, alert: showAlert } = useConfirm()
  const {
    canViewUsers,
    canEditUsers,
    canDeleteUsers,
    canCreateUsers,
    canResetPassword,
    canChangeUserStatus,
    canSendNotifications,
    isSuperAdmin
  } = usePermissions()
  const { setCache, getCache, clearCache, isFresh } = useAdminCacheStore()
  const [users, setUsers] = useState<UserData[]>([])
  const [allUsers, setAllUsers] = useState<UserData[]>([]) // Cache de tous les utilisateurs
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMoreUsers, setHasMoreUsers] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'client' | 'vendor' | 'admin' | 'super_admin'>('all')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid') // Nouveau mode de vue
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

  const isGeneratedEmail = (email?: string | null) =>
    !!email && (email.endsWith('@phone.buymore.ml') || email.endsWith('@buymore-user.local'))

  const displayEmail = (user?: Partial<UserData> | null) => {
    if (!user) return ''
    if (!user.email || isGeneratedEmail(user.email)) return user.phone || 'Aucun email'
    return user.email
  }

  // User info modal state
  const [isInfoModalOpen, setIsInfoModalOpen] = useState(false)
  const [userToView, setUserToView] = useState<UserData | null>(null)
  const [userShop, setUserShop] = useState<any>(null)
  const [loadingShop, setLoadingShop] = useState(false)

  const pageSize = 100

  // Handle Search Debounce
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery)
      if (searchQuery.trim() !== debouncedSearchQuery.trim()) {
        setCurrentPage(1)
      }
    }, 400) // 400ms delay for performance
    return () => clearTimeout(timer)
  }, [searchQuery])

  useEffect(() => {
    // Si pas de recherche -> cache par défaut immédiat, puis refresh en arrière-plan
    if (!debouncedSearchQuery.trim() && currentPage === 1) {
      const cached = getCache('users')
      if (cached) {
        setAllUsers(cached.data)
        setUsers(cached.data)
        setTotalCount(cached.totalCount)
        setHasMoreUsers(cached.data.length >= pageSize)
        setLoading(false)
        if (!isFresh('users')) {
          setRefreshing(true)
          loadUsers(true)
        }
      } else {
        loadUsers()
      }
    } else {
      // S'il y a une recherche, on charge via l'API (le filtrage client-side est déjà en cours instantanément)
      loadUsers()
    }
  }, [debouncedSearchQuery])

  const loadUsers = async (silent = false, append = false, pageOverride?: number) => {
    try {
      if (append) {
        setLoadingMore(true)
      } else if (!silent) {
        setLoading(true)
      }
      setError(null)

      const page = pageOverride || currentPage
      let response
      if (debouncedSearchQuery.trim()) {
        response = await usersService.searchUsers(debouncedSearchQuery.trim(), page, pageSize)
      } else {
        response = await usersService.getAllUsers(page, pageSize)
      }

      if (response.data) {
        let loadedUsers: UserData[] = []
        let count = 0
        if (Array.isArray(response.data)) {
          loadedUsers = response.data
          count = response.data.length
        } else if (response.data.results) {
          loadedUsers = response.data.results
          count = response.data.count || response.data.results.length
        }

        setTotalCount(count)
        setHasMoreUsers(loadedUsers.length >= pageSize)

        if (append && loadedUsers.length > 0) {
          // Compute merged list without nested setState
          const prevUsers = allUsers
          const existingIds = new Set(prevUsers.map(u => u.id))
          const uniqueNew = loadedUsers.filter(u => !existingIds.has(u.id))
          const merged = [...prevUsers, ...uniqueNew]
          setAllUsers(merged)
          setUsers(merged)
          if (!debouncedSearchQuery.trim()) setCache('users', merged, count)
        } else if (append && loadedUsers.length === 0) {
          // No more users, rewind page
          setHasMoreUsers(false)
          setCurrentPage(p => Math.max(1, p - 1))
        } else {
          setAllUsers(loadedUsers)
          setUsers(loadedUsers)
          if (!debouncedSearchQuery.trim()) setCache('users', loadedUsers, count)
        }
      }
    } catch (err: any) {
      console.error('Erreur chargement utilisateurs:', err)
      if (append) {
        // API returned error (e.g. 400 for invalid page) — stop loading more
        setHasMoreUsers(false)
        setCurrentPage(p => Math.max(1, p - 1))
      } else if (!silent) {
        setError(err.message || 'Erreur lors du chargement des utilisateurs')
      }
    } finally {
      setLoading(false)
      setRefreshing(false)
      setLoadingMore(false)
    }
  }

  const handleLoadMoreUsers = () => {
    const nextPage = currentPage + 1
    setCurrentPage(nextPage)
    loadUsers(false, true, nextPage)
  }

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    setCurrentPage(1)
    loadUsers()
  }

  const handleEditUser = (user: UserData) => {
    setEditingUser(user)
    setFormData({
      username: user.username,
      email: user.email,
      first_name: user.first_name,
      last_name: user.last_name,
      phone: user.phone,
      is_seller: user.is_seller,
      is_staff: user.is_staff,
      is_superuser: user.is_superuser,
      is_active: user.is_active
    })
    setIsEditModalOpen(true)
  }

  const applyUpdatedUser = (updatedUser: UserData) => {
    setAllUsers(prev => prev.map(u => (u.id === updatedUser.id ? { ...u, ...updatedUser } : u)))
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
    if (!editingUser) return

    try {
      setActionLoading(true)
      const response = await usersService.updateUser(editingUser.id, formData)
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
    setUserToDelete(user)
    setIsDeleteModalOpen(true)
  }

  const handleConfirmDelete = async () => {
    if (!userToDelete) return

    try {
      setActionLoading(true)
      await usersService.deleteUser(userToDelete.id)
      clearCache('users')
      setAllUsers(prev => prev.filter(u => u.id !== userToDelete.id))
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
    if (!userToResetPassword) return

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

  // Instant Zero-Latency Client-Side Filtering
  const filteredUsers = (allUsers || []).filter(user => {
    // 1. Role Filter
    if (selectedFilter === 'super_admin' && !user.is_superuser) return false
    if (selectedFilter === 'admin' && !(user.is_staff && !user.is_superuser)) return false
    if (selectedFilter === 'vendor' && !user.is_seller) return false
    if (selectedFilter === 'client' && (user.is_seller || user.is_staff || user.is_superuser)) return false

    // 2. Real-time Search Match (before API resolves new matches)
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      const searchMatch =
        user.username?.toLowerCase().includes(q) ||
        user.email?.toLowerCase().includes(q) ||
        (user.first_name && user.first_name.toLowerCase().includes(q)) ||
        (user.last_name && user.last_name.toLowerCase().includes(q)) ||
        (user.phone && user.phone.includes(q))

      if (!searchMatch) return false
    }

    return true
  })

  const totalPages = Math.ceil(totalCount / pageSize)

  // Calculs pour les stats rapides basées sur tous les utilisateurs chargés
  const activeUsersCount = allUsers.filter(u => u.is_active).length
  const vendorsCount = allUsers.filter(u => u.is_seller).length
  const adminsCount = allUsers.filter(u => u.is_staff || u.is_superuser).length

  // Helper pour les couleurs de rôle
  const getRoleColor = (user: UserData) => {
    if (user.is_superuser) return 'from-purple-500 to-indigo-600'
    if (user.is_staff) return 'from-red-500 to-orange-500'
    if (user.is_seller) return 'from-blue-500 to-cyan-500'
    return 'from-gray-500 to-gray-600'
  }

  const getRoleLabel = (user: UserData) => {
    if (user.is_superuser) return { icon: ShieldCheck, label: 'Super Admin', bg: 'bg-purple-50 text-purple-700' }
    if (user.is_staff) return { icon: Shield, label: 'Admin', bg: 'bg-red-50 text-red-700' }
    if (user.is_seller) return { icon: Store, label: 'Vendeur', bg: 'bg-blue-50 text-blue-700' }
    return { icon: UserIcon, label: 'Client', bg: 'bg-gray-50 text-gray-700' }
  }

  return (
    <div className="space-y-8 min-h-screen bg-gray-50/30 p-4 sm:p-6 lg:p-8 font-sans">

      {/* --- HEADER SECTION --- */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6">
        <div>
          <h1 className="text-4xl font-extrabold tracking-tight text-gray-900 mb-2">
            Utilisateurs
            {refreshing && <span className="ml-2 inline-block w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin align-middle" />}
          </h1>
          <p className="text-lg text-gray-500 font-medium">
            Gérez l'accès et les permissions de votre écosystème.
          </p>
        </div>
        <button
          onClick={handleCreateUser}
          className="group flex items-center gap-3 px-6 py-3 bg-gray-900 hover:bg-black text-white rounded-2xl transition-all shadow-xl shadow-gray-200 hover:shadow-2xl hover:-translate-y-1"
        >
          <div className="bg-white/20 p-1.5 rounded-lg group-hover:bg-white/30 transition-colors">
            <UserPlus size={20} />
          </div>
          <span className="font-bold tracking-wide">Créer un utilisateur</span>
        </button>
      </div>

      {/* --- PREMIUM STATS CARDS --- */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {[
          { icon: UserIcon, label: "Total Utilisateurs", value: totalCount, color: "text-indigo-600", bg: "bg-indigo-50", ring: "ring-indigo-100", glow: "from-indigo-500/10 to-purple-500/10" },
          { icon: ShieldCheck, label: "Comptes Actifs", value: activeUsersCount, color: "text-emerald-600", bg: "bg-emerald-50", ring: "ring-emerald-100", glow: "from-emerald-500/10 to-teal-500/10" },
          { icon: Store, label: "Vendeurs", value: vendorsCount, color: "text-blue-600", bg: "bg-blue-50", ring: "ring-blue-100", glow: "from-blue-500/10 to-cyan-500/10" },
          { icon: Shield, label: "Administrateurs", value: adminsCount, color: "text-purple-600", bg: "bg-purple-50", ring: "ring-purple-100", glow: "from-purple-500/10 to-pink-500/10" }
        ].map((stat, idx) => (
          <div key={idx} className="relative group bg-white/70 backdrop-blur-2xl p-6 rounded-[2rem] shadow-sm hover:shadow-xl transition-all duration-500 overflow-hidden ring-1 ring-black/5 hover:-translate-y-1">
            <div className={`absolute inset-0 bg-gradient-to-br ${stat.glow} opacity-0 group-hover:opacity-100 transition-opacity duration-500`}></div>
            <div className="relative flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-1">{stat.label}</p>
                <h3 className="text-4xl font-black text-gray-900 tracking-tight">{stat.value}</h3>
              </div>
              <div className={`p-4 rounded-2xl ${stat.bg} ${stat.color} ring-4 ${stat.ring} shadow-lg shadow-${stat.color.split('-')[1]}-200/50 transform group-hover:scale-110 group-hover:rotate-3 transition-transform duration-500`}>
                <stat.icon size={28} strokeWidth={2.5} />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* --- TOOLBAR SECTION --- */}
      <div className="bg-white/60 backdrop-blur-xl rounded-[2rem] shadow-sm ring-1 ring-black/5 p-3 sm:p-4 transition-all hover:bg-white/80">
        <div className="flex flex-col xl:flex-row gap-4 justify-between items-center">

          {/* Search Bar */}
          <div className="w-full xl:max-w-md relative group">
            <div className="absolute inset-y-0 left-5 flex items-center pointer-events-none text-gray-400 group-focus-within:text-indigo-600 transition-colors">
              <Search size={20} strokeWidth={2.5} />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher par nom, email..."
              className="pl-14 pr-6 py-4 w-full bg-gray-100/50 hover:bg-gray-100 focus:bg-white border-transparent focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 rounded-2xl transition-all font-semibold text-gray-700 placeholder-gray-400 shadow-inner"
            />
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-4 w-full xl:w-auto">
            {/* Filter Segmented Control */}
            <div className="flex p-1.5 bg-gray-100/80 rounded-2xl w-full sm:w-auto overflow-x-auto shadow-inner">
              {(['all', 'client', 'vendor', 'admin'] as const).map((filter) => (
                <button
                  key={filter}
                  onClick={() => {
                    setSelectedFilter(filter as any)
                    setCurrentPage(1)
                  }}
                  className={`flex-1 px-5 py-2.5 rounded-xl text-sm font-bold transition-all duration-300 whitespace-nowrap ${selectedFilter === filter
                    ? 'bg-white text-indigo-900 shadow-md ring-1 ring-black/5 transform scale-100'
                    : 'text-gray-500 hover:text-gray-800 hover:bg-gray-200/50 scale-95 hover:scale-100'
                    }`}
                >
                  {filter === 'all' && 'Tous'}
                  {filter === 'client' && 'Clients'}
                  {filter === 'vendor' && 'Vendeurs'}
                  {filter === 'admin' && 'Admins'}
                </button>
              ))}
            </div>

            <div className="w-px h-8 bg-gray-200 hidden sm:block"></div>

            {/* View Toggle */}
            <div className="flex p-1.5 bg-gray-100/80 rounded-2xl shadow-inner">
              <button
                onClick={() => setViewMode('grid')}
                className={`p-2.5 rounded-xl transition-all duration-300 ${viewMode === 'grid' ? 'bg-white shadow-md text-indigo-600 ring-1 ring-black/5' : 'text-gray-400 hover:text-gray-700 hover:bg-gray-200/50'}`}
              >
                <LayoutGrid size={20} strokeWidth={2.5} />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={`p-2.5 rounded-xl transition-all duration-300 ${viewMode === 'list' ? 'bg-white shadow-md text-indigo-600 ring-1 ring-black/5' : 'text-gray-400 hover:text-gray-700 hover:bg-gray-200/50'}`}
              >
                <List size={20} strokeWidth={2.5} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* --- CONTENT SECTION --- */}
      {loading && allUsers.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-32">
          <div className="relative w-20 h-20">
            <div className="absolute inset-0 border-4 border-indigo-100 rounded-full"></div>
            <div className="absolute inset-0 border-4 border-indigo-600 rounded-full border-t-transparent animate-spin"></div>
          </div>
          <p className="mt-8 text-gray-400 font-medium tracking-wide">Chargement de l'espace...</p>
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 bg-white rounded-3xl border border-dashed border-gray-200">
          <div className="p-6 bg-gray-50 rounded-full text-gray-300 mb-4">
            <UserIcon size={48} />
          </div>
          <h3 className="text-xl font-bold text-gray-900">Aucun résultat</h3>
          <p className="text-gray-400 mt-2">Essayez de modifier vos filtres</p>
        </div>
      ) : viewMode === 'grid' ? (
        /* --- GRID VIEW (Modern) --- */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-6">
          {filteredUsers.map((user) => {
            const roleInfo = getRoleLabel(user)
            const gradient = getRoleColor(user)

            return (
              <div key={user.id} className="group relative bg-white/70 backdrop-blur-3xl rounded-[2.5rem] shadow-[0_8px_30px_rgb(0,0,0,0.04)] hover:shadow-[0_20px_40px_rgb(0,0,0,0.1)] hover:-translate-y-2 transition-all duration-500 border border-white/80 overflow-hidden">
                {/* Dynamic Header Glow */}
                <div className={`absolute top-0 inset-x-0 h-32 bg-gradient-to-br ${gradient} opacity-20 group-hover:opacity-40 transition-opacity duration-700 blur-2xl`}></div>

                {/* Header Gradient Arc */}
                <div className={`h-32 bg-gradient-to-br ${gradient} relative`}>
                  {/* Decorative Elements inside header */}
                  <div className="absolute top-4 right-4 bg-white/20 backdrop-blur-md rounded-full px-3 py-1 text-white text-[10px] font-black tracking-widest uppercase border border-white/20">
                    <span className="flex items-center gap-1"><roleInfo.icon size={12} /> {roleInfo.label}</span>
                  </div>
                </div>

                {/* Main Content */}
                <div className="px-6 pb-6 -mt-16 relative flex flex-col items-center">
                  <div className="relative group-hover:scale-110 group-hover:-translate-y-2 transition-transform duration-500">
                    <div className="absolute inset-0 bg-white rounded-full blur-md opacity-50"></div>
                    <div className="w-28 h-28 rounded-[2rem] bg-white p-2 shadow-xl mb-4 relative z-10 rotate-3 group-hover:rotate-0 transition-transform duration-500">
                      <div className={`w-full h-full rounded-[1.5rem] bg-gradient-to-br ${gradient} flex items-center justify-center text-4xl font-black text-white uppercase tracking-tighter shadow-inner`}>
                        {user.username?.substring(0, 2) || 'UK'}
                      </div>
                    </div>
                  </div>

                  <h3 className="text-2xl font-black text-gray-900 text-center tracking-tight truncate w-full">{user.username}</h3>
                  <p className="text-sm font-bold text-gray-400 text-center mb-6 truncate w-full">{displayEmail(user)}</p>

                  <div className="w-full grid grid-cols-2 gap-3 text-center text-xs font-semibold py-4 bg-gray-50/50 rounded-2xl border border-gray-100/50 mb-2">
                    <div className="flex flex-col items-center justify-center border-r border-gray-200/50">
                      <p className="text-gray-400 mb-1 tracking-widest uppercase text-[10px]">Statut</p>
                      <span className={`px-2 py-0.5 rounded-md ${user.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'} font-bold flex items-center gap-1`}>
                        <div className={`w-1.5 h-1.5 rounded-full ${user.is_active ? 'bg-green-500' : 'bg-red-500'}`}></div>
                        {user.is_active ? 'Actif' : 'Suspendu'}
                      </span>
                    </div>
                    <div className="flex flex-col items-center justify-center">
                      <p className="text-gray-400 mb-1 tracking-widest uppercase text-[10px]">Inscrit le</p>
                      <span className="text-gray-700 font-bold">{new Date(user.date_joined).toLocaleDateString()}</span>
                    </div>
                  </div>

                  {/* Actions Overlay */}
                  <div className="absolute inset-x-0 bottom-0 p-4 translate-y-full opacity-0 group-hover:translate-y-0 group-hover:opacity-100 transition-all duration-300 z-10 bg-gradient-to-t from-white via-white to-transparent pt-12">
                    <button
                      onClick={() => handleOpenInfoModal(user)}
                      className="w-full bg-gray-900 hover:bg-black text-white rounded-2xl shadow-xl p-4 flex items-center justify-center gap-3 transition-all transform hover:scale-[1.02] active:scale-95 group/btn"
                    >
                      <div className="bg-white/20 p-1.5 rounded-lg group-hover/btn:rotate-12 transition-transform">
                        <Eye size={20} />
                      </div>
                      <span className="font-bold tracking-wide">Ouvrir le dossier</span>
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        /* --- LIST VIEW (Premium Separated Rows) --- */
        <div className="w-full overflow-x-auto pb-4">
          <table className="w-full border-separate border-spacing-y-4">
            <thead>
              <tr>
                <th className="px-6 py-3 text-left text-[10px] font-black text-gray-400 uppercase tracking-widest">Profil</th>
                <th className="px-6 py-3 text-left text-[10px] font-black text-gray-400 uppercase tracking-widest">Identité</th>
                <th className="px-6 py-3 text-left text-[10px] font-black text-gray-400 uppercase tracking-widest">Rôle</th>
                <th className="px-6 py-3 text-left text-[10px] font-black text-gray-400 uppercase tracking-widest">Statut</th>
                <th className="px-6 py-3 text-left text-[10px] font-black text-gray-400 uppercase tracking-widest">Connexion</th>
                <th className="px-6 py-3 text-right text-[10px] font-black text-gray-400 uppercase tracking-widest">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map((user) => {
                const roleInfo = getRoleLabel(user)
                const gradient = getRoleColor(user)
                return (
                  <tr key={user.id} className="group bg-white/70 backdrop-blur-lg hover:bg-white shadow-[0_4px_20px_rgb(0,0,0,0.02)] hover:shadow-[0_8px_30px_rgb(0,0,0,0.06)] hover:-translate-y-0.5 transition-all duration-300 relative">
                    {/* Left Border Accent */}
                    <td className="w-0 p-0 relative rounded-l-3xl">
                      <div className={`absolute top-2 bottom-2 left-0 w-1 rounded-r-full bg-gradient-to-b ${gradient} opacity-0 group-hover:opacity-100 transition-opacity`}></div>
                    </td>

                    <td className="pl-6 pr-4 py-4 whitespace-nowrap rounded-l-3xl">
                      <div className={`h-12 w-12 rounded-2xl bg-gradient-to-br ${gradient} flex items-center justify-center text-lg font-black text-white shadow-inner group-hover:rotate-6 transition-transform duration-300`}>
                        {user.username?.substring(0, 1)}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="font-black text-gray-900 group-hover:text-indigo-600 transition-colors text-base">{user.username}</div>
                      <div className="text-xs font-bold text-gray-400">{displayEmail(user)}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold ${roleInfo.bg} ring-1 ring-black/5`}>
                        <roleInfo.icon size={14} />
                        {roleInfo.label}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold ${user.is_active ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'} ring-1 ring-black/5`}>
                        <div className={`w-2 h-2 rounded-full ${user.is_active ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`}></div>
                        {user.is_active ? 'Compte Actif' : 'Suspendu'}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-xs font-bold text-gray-500">
                      {user.last_login ? new Date(user.last_login).toLocaleDateString() : 'Jamais'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right rounded-r-3xl">
                      <button
                        onClick={() => handleOpenInfoModal(user)}
                        className="inline-flex items-center justify-center w-10 h-10 bg-gray-50 hover:bg-indigo-50 text-gray-400 hover:text-indigo-600 rounded-xl transition-all group-hover:ring-1 ring-indigo-100"
                        title="Détails du compte"
                      >
                        <Eye size={20} strokeWidth={2.5} />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* --- PAGINATION / LOAD MORE --- */}
      <div className="flex flex-col items-center gap-4 pt-8">
        <div className="text-sm text-gray-500">
          {filteredUsers.length} utilisateur{filteredUsers.length > 1 ? 's' : ''} affiché{filteredUsers.length > 1 ? 's' : ''}
          {totalCount > allUsers.length && ` sur ${totalCount} au total`}
        </div>
        <div className="flex items-center gap-3">
          {totalPages > 1 && (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-2 flex items-center gap-2">
              <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="px-4 py-2 hover:bg-gray-50 rounded-xl text-sm font-medium disabled:opacity-50">Précédent</button>
              <span className="px-4 text-sm font-bold text-gray-900">Page {currentPage} / {totalPages}</span>
              <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="px-4 py-2 hover:bg-gray-50 rounded-xl text-sm font-medium disabled:opacity-50">Suivant</button>
            </div>
          )}
          {hasMoreUsers && (
            <button
              onClick={handleLoadMoreUsers}
              disabled={loadingMore}
              className="px-6 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-2xl text-sm font-bold hover:from-indigo-700 hover:to-purple-700 transition-all shadow-lg shadow-indigo-200 flex items-center gap-2 disabled:opacity-60"
            >
              {loadingMore ? (
                <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <UserIcon size={16} />
              )}
              {loadingMore ? 'Chargement...' : 'Charger plus d\'utilisateurs'}
            </button>
          )}
        </div>
      </div>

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
        onSave={async (userId, data) => {
          await usersService.updateUser(userId, data)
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
