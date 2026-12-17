import React, { useState, useEffect } from 'react'
import { FolderTree, Edit2, Trash2, X, Save, Plus, Star, ChevronRight, Upload, Loader2, Layers, GitBranch, Package, MoreVertical } from 'lucide-react'
import { categoriesService, Category, CreateCategoryData } from '../../../lib/api/categoriesService'
import { useToast } from '../../../components/Toast'
import { usePermissions } from '../../../hooks/usePermissions'
import { AdminPageHeader } from '../../../components/admin/AdminPageHeader'
import { AdminKpiCard } from '../../../components/admin/AdminKpiCard'
import { AdminFilterBar, AdminActiveFilterChip } from '../../../components/admin/AdminFilterBar'
import { AdminSkeleton, AdminEmptyState } from '../../../components/admin/AdminSkeleton'

type CategoryFilter = 'all' | 'featured' | 'main' | 'sub'

const SuperAdminCategoriesPage: React.FC = () => {
  const { showToast } = useToast()
  const {
    canViewCategories,
    canEditCategories,
    canDeleteCategories,
    canCreateCategories,
    isSuperAdmin
  } = usePermissions()
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all')
  const [editingCategory, setEditingCategory] = useState<Category | null>(null)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(null)
  const [formData, setFormData] = useState<Partial<CreateCategoryData>>({})
  const [createFormData, setCreateFormData] = useState<CreateCategoryData>({
    name: '',
    slug: '',
    parent: null,
    en_vedette: false
  })
  const [iconFile, setIconFile] = useState<File | null>(null)
  const [iconPreview, setIconPreview] = useState<string | null>(null)
  const [removeExistingIcon, setRemoveExistingIcon] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)

  useEffect(() => {
    loadCategories()
  }, [])

  const loadCategories = async () => {
    try {
      setLoading(true)
      setError(null)
      
      const response = await categoriesService.getAllCategoriesAdmin()
      
      if (response.data) {
        if (Array.isArray(response.data)) {
          setCategories(response.data)
        } else {
          setCategories([])
        }
      }
    } catch (err: any) {
      console.error('Erreur API:', err)
      // Fallback to public endpoint
      try {
        const publicResponse = await categoriesService.getCategories()
        if (publicResponse.data) {
          setCategories(Array.isArray(publicResponse.data) ? publicResponse.data : [])
        }
      } catch {
        setError(err.message || 'Erreur lors du chargement des catégories')
      }
    } finally {
      setLoading(false)
    }
  }

  const handleEditCategory = (category: Category) => {
    if (!canEditCategories()) return
    setEditingCategory(category)
    setFormData({
      name: category.name,
      slug: category.slug,
      parent: category.parent,
      en_vedette: category.en_vedette
    })
    setIconFile(null)
    setIconPreview(category.icon || null)
    setRemoveExistingIcon(false)
    setIsEditModalOpen(true)
  }

  const handleSaveCategory = async () => {
    if (!canEditCategories()) return
    if (!editingCategory) return
    
    try {
      setActionLoading(true)
      console.log('Saving category with removeExistingIcon:', removeExistingIcon)
      await categoriesService.updateCategory(editingCategory.slug, {
        ...formData,
        icon: iconFile || undefined,
        remove_image: removeExistingIcon
      })
      setIsEditModalOpen(false)
      setEditingCategory(null)
      setIconFile(null)
      setIconPreview(null)
      setRemoveExistingIcon(false)
      loadCategories()
      showToast('Catégorie mise à jour avec succès', 'success')
    } catch (err: any) {
      showToast(err.message || 'Erreur lors de la mise à jour de la catégorie', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  const handleDeleteClick = (category: Category) => {
    if (!canDeleteCategories()) return
    setCategoryToDelete(category)
    setIsDeleteModalOpen(true)
  }

  const handleConfirmDelete = async () => {
    if (!canDeleteCategories() || !categoryToDelete) return
    
    try {
      setActionLoading(true)
      await categoriesService.deleteCategory(categoryToDelete.slug)
      setIsDeleteModalOpen(false)
      setCategoryToDelete(null)
      loadCategories()
      showToast('Catégorie supprimée avec succès', 'success')
    } catch (err: any) {
      showToast(err.message || 'Erreur lors de la suppression de la catégorie', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  const handleCreateCategory = () => {
    if (!canCreateCategories()) return
    setCreateFormData({
      name: '',
      slug: '',
      parent: null,
      en_vedette: false
    })
    setIconFile(null)
    setIconPreview(null)
    setIsCreateModalOpen(true)
  }

  const handleSaveNewCategory = async () => {
    if (!canCreateCategories()) return
    if (!createFormData.name || !createFormData.slug) {
      showToast('Veuillez remplir tous les champs obligatoires (nom, slug)', 'error')
      return
    }
    
    try {
      setActionLoading(true)
      await categoriesService.createCategory({
        ...createFormData,
        icon: iconFile || undefined
      })
      setIsCreateModalOpen(false)
      setIconFile(null)
      setIconPreview(null)
      loadCategories()
      showToast('Catégorie créée avec succès', 'success')
    } catch (err: any) {
      showToast(err.message || 'Erreur lors de la création de la catégorie', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  const generateSlug = (name: string) => {
    return name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
  }

  const handleNameChange = (name: string, isCreate: boolean = false) => {
    const slug = generateSlug(name)
    if (isCreate) {
      setCreateFormData({ ...createFormData, name, slug })
    } else {
      setFormData({ ...formData, name, slug })
    }
  }

  const handleIconChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setIconFile(file)
      const reader = new FileReader()
      reader.onloadend = () => {
        setIconPreview(reader.result as string)
      }
      reader.readAsDataURL(file)
    }
  }

  const removeIcon = () => {
    setIconFile(null)
    setIconPreview(null)
    setRemoveExistingIcon(true)
    console.log('Icon marked for removal')
  }

  // Flatten categories for display with hierarchy
  const flattenCategories = (cats: Category[], level: number = 0): Array<Category & { level: number }> => {
    let result: Array<Category & { level: number }> = []
    for (const cat of cats) {
      result.push({ ...cat, level })
      if (cat.children && cat.children.length > 0) {
        result = result.concat(flattenCategories(cat.children, level + 1))
      }
    }
    return result
  }

  const flatCategories = flattenCategories(categories || [])
  const featuredCount = flatCategories.filter(c => c.en_vedette).length
  const mainCount = flatCategories.filter(c => c.level === 0 && !c.parent).length
  const subCount = flatCategories.length - mainCount
  const pct = (part: number) => (flatCategories.length > 0 ? Math.round((part / flatCategories.length) * 100) : 0)

  const filteredCategories = flatCategories.filter((cat) => {
    if (categoryFilter === 'featured' && !cat.en_vedette) return false
    if (categoryFilter === 'main' && (cat.level > 0 || Boolean(cat.parent))) return false
    if (categoryFilter === 'sub' && cat.level === 0 && !cat.parent) return false
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      if (!cat.name.toLowerCase().includes(q) && !cat.slug.toLowerCase().includes(q)) return false
    }
    return true
  })

  const activeChips: AdminActiveFilterChip[] = []
  if (categoryFilter !== 'all') {
    const labels: Record<CategoryFilter, string> = {
      all: 'Toutes',
      featured: 'En vedette',
      main: 'Principales',
      sub: 'Sous-catégories',
    }
    activeChips.push({
      id: 'filter',
      label: `Filtre : ${labels[categoryFilter]}`,
      onRemove: () => setCategoryFilter('all'),
    })
  }
  if (searchQuery.trim()) {
    activeChips.push({
      id: 'search',
      label: `Recherche : "${searchQuery.trim()}"`,
      onRemove: () => setSearchQuery(''),
    })
  }

  // Get parent categories for select
  const parentCategories = (categories || []).filter(cat => !cat.parent)

  return (
    <div className="space-y-6 p-4 md:p-6">
      <AdminPageHeader
        icon={<FolderTree className="w-5 h-5" />}
        title="Gestion des Catégories"
        subtitle="Organisez vos produits par catégories principales et sous-catégories."
        count={flatCategories.length}
        countLabel="catégories"
        onRefresh={async () => {
          setRefreshing(true)
          await loadCategories()
          setRefreshing(false)
        }}
        refreshing={refreshing}
        actions={
          canCreateCategories() && (
            <button
              type="button"
              onClick={handleCreateCategory}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-gradient-to-r from-indigo-600 to-violet-600 text-white rounded-xl hover:from-indigo-700 hover:to-violet-700 shadow-sm transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>Nouvelle catégorie</span>
            </button>
          )
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <AdminKpiCard
          label="Total"
          value={flatCategories.length}
          icon={<FolderTree className="w-5 h-5" />}
          tone="indigo"
          active={categoryFilter === 'all'}
          proportion={100}
          onClick={() => setCategoryFilter('all')}
        />
        <AdminKpiCard
          label="En vedette"
          value={featuredCount}
          icon={<Star className="w-5 h-5" />}
          tone="amber"
          active={categoryFilter === 'featured'}
          proportion={pct(featuredCount)}
          onClick={() => setCategoryFilter((prev) => (prev === 'featured' ? 'all' : 'featured'))}
        />
        <AdminKpiCard
          label="Principales"
          value={mainCount}
          icon={<Layers className="w-5 h-5" />}
          tone="emerald"
          active={categoryFilter === 'main'}
          proportion={pct(mainCount)}
          onClick={() => setCategoryFilter((prev) => (prev === 'main' ? 'all' : 'main'))}
        />
        <AdminKpiCard
          label="Sous-catégories"
          value={subCount}
          icon={<GitBranch className="w-5 h-5" />}
          tone="violet"
          active={categoryFilter === 'sub'}
          proportion={pct(subCount)}
          onClick={() => setCategoryFilter((prev) => (prev === 'sub' ? 'all' : 'sub'))}
        />
      </div>

      {/* Filter Bar */}
      <AdminFilterBar
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Rechercher une catégorie par nom ou slug..."
        pills={[
          { id: 'all', label: 'Toutes', count: flatCategories.length },
          { id: 'featured', label: 'En vedette', count: featuredCount },
          { id: 'main', label: 'Principales', count: mainCount },
          { id: 'sub', label: 'Sous-catégories', count: subCount },
        ]}
        activePillId={categoryFilter}
        onPillChange={(id) => setCategoryFilter(id as CategoryFilter)}
        chips={activeChips}
        onResetAll={() => {
          setCategoryFilter('all')
          setSearchQuery('')
        }}
      />

      {/* Categories Grid */}
      {loading ? (
        <AdminSkeleton variant="cards" count={6} />
      ) : error ? (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-12 text-center">
          <p className="text-red-600 mb-4 text-sm">{error}</p>
          <button
            type="button"
            onClick={loadCategories}
            className="px-5 py-2.5 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors text-sm font-medium"
          >
            Réessayer
          </button>
        </div>
      ) : filteredCategories.length === 0 ? (
        <AdminEmptyState
          icon={<FolderTree className="w-6 h-6" />}
          title="Aucune catégorie trouvée"
          description={
            activeChips.length > 0
              ? 'Aucune catégorie ne correspond à vos filtres.'
              : 'Commencez par créer votre première catégorie.'
          }
          action={
            activeChips.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('all')
                  setSearchQuery('')
                }}
                className="px-4 py-2 text-sm font-medium bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors"
              >
                Réinitialiser les filtres
              </button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCategories.map((category) => (
            <div 
              key={category.id} 
              className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-lg transition-all group"
              style={{ marginLeft: `${category.level * 16}px` }}
            >
              {/* Image */}
              <div className="h-32 bg-gradient-to-br from-indigo-100 to-purple-100 flex items-center justify-center relative">
                {category.icon ? (
                  <img src={category.icon} alt={category.name} className="w-full h-full object-cover" />
                ) : (
                  <FolderTree className="w-12 h-12 text-indigo-400" />
                )}
                {category.en_vedette && (
                  <div className="absolute top-3 left-3">
                    <span className="px-2 py-1 rounded-lg text-xs font-medium bg-yellow-100 text-yellow-700 flex items-center gap-1">
                      <Star size={12} fill="currentColor" />
                      Vedette
                    </span>
                  </div>
                )}
              </div>
              
              {/* Content */}
              <div className="p-5">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1">
                    {category.level > 0 && (
                      <div className="flex items-center gap-1 text-xs text-gray-500 mb-1">
                        <ChevronRight size={12} />
                        <span>Sous-catégorie</span>
                      </div>
                    )}
                    <h3 className="font-bold text-gray-900 text-lg">{category.name}</h3>
                    <p className="text-sm text-gray-500 mt-1">{category.slug}</p>
                  </div>
                  <div className="relative">
                    <button className="p-2 hover:bg-gray-100 rounded-lg transition-colors opacity-0 group-hover:opacity-100">
                      <MoreVertical size={18} className="text-gray-500" />
                    </button>
                  </div>
                </div>
                
                <div className="flex items-center justify-between mt-4">
                  <div className="flex items-center gap-2 text-sm text-gray-500">
                    <Package size={16} />
                    <span>{category.children?.length || 0} sous-catégories</span>
                  </div>
                  
                  <div className="flex items-center gap-1">
                    {canEditCategories() && (
                      <button
                        onClick={() => handleEditCategory(category)}
                        className="p-2 hover:bg-blue-50 text-gray-500 hover:text-blue-600 rounded-lg transition-colors"
                        title="Modifier"
                      >
                        <Edit2 size={16} />
                      </button>
                    )}
                    {canDeleteCategories() && (
                      <button
                        onClick={() => handleDeleteClick(category)}
                        className="p-2 hover:bg-red-50 text-gray-500 hover:text-red-600 rounded-lg transition-colors"
                        title="Supprimer"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Edit Category Modal */}
      {isEditModalOpen && editingCategory && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg">
            <div className="p-6 border-b border-gray-100">
              <h2 className="text-xl font-bold text-gray-900">Modifier la catégorie</h2>
              <button
                onClick={() => setIsEditModalOpen(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X size={24} />
              </button>
            </div>
            
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nom</label>
                <input
                  type="text"
                  value={formData.name || ''}
                  onChange={(e) => handleNameChange(e.target.value, false)}
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-100 focus:border-indigo-300 transition-all"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Icône / Image</label>
                <div className="flex items-center gap-4">
                  {iconPreview ? (
                    <div className="relative">
                      <img src={iconPreview} alt="Preview" className="w-20 h-20 object-cover rounded-lg border-2 border-gray-200" />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          removeIcon()
                        }}
                        className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1.5 hover:bg-red-600 shadow-lg z-10"
                        title="Supprimer l'image"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  ) : (
                    <div className="w-20 h-20 bg-gray-100 rounded-lg flex items-center justify-center">
                      <FolderTree className="w-8 h-8 text-gray-400" />
                    </div>
                  )}
                  <label className="flex-1 cursor-pointer">
                    <div className="flex items-center gap-2 px-4 py-3 border-2 border-dashed border-gray-300 rounded-lg hover:border-indigo-400 transition-colors">
                      <Upload size={18} className="text-gray-500" />
                      <span className="text-sm text-gray-600">Choisir une image</span>
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleIconChange}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Slug</label>
                <input
                  type="text"
                  value={formData.slug || ''}
                  onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Catégorie parente</label>
                <select
                  value={formData.parent || ''}
                  onChange={(e) => setFormData({ ...formData, parent: e.target.value ? Number(e.target.value) : null })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500"
                >
                  <option value="">Aucune (catégorie principale)</option>
                  {parentCategories.filter(c => c.id !== editingCategory.id).map(cat => (
                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center">
                <input
                  type="checkbox"
                  id="en_vedette"
                  checked={formData.en_vedette || false}
                  onChange={(e) => setFormData({ ...formData, en_vedette: e.target.checked })}
                  className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                />
                <label htmlFor="en_vedette" className="ml-2 text-sm text-gray-700">
                  Mettre en vedette
                </label>
              </div>
            </div>

            <div className="p-6 border-t border-gray-100 flex items-center justify-end gap-3">
              <button
                onClick={() => setIsEditModalOpen(false)}
                className="px-6 py-2.5 bg-gray-100 text-gray-700 rounded-xl hover:bg-gray-200 transition-colors font-medium"
                disabled={actionLoading}
              >
                Annuler
              </button>
              <button
                onClick={handleSaveCategory}
                disabled={actionLoading}
                className="flex items-center gap-2 px-6 py-2.5 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors font-medium disabled:opacity-50"
              >
                {actionLoading && <Loader2 size={16} className="animate-spin" />}
                Enregistrer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Category Modal */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg">
            <div className="p-6 border-b border-gray-100">
              <h2 className="text-xl font-bold text-gray-900">Nouvelle catégorie</h2>
              <button
                onClick={() => setIsCreateModalOpen(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X size={24} />
              </button>
            </div>
            
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Nom <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={createFormData.name}
                  onChange={(e) => handleNameChange(e.target.value, true)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Icône / Image</label>
                <div className="flex items-center gap-4">
                  {iconPreview ? (
                    <div className="relative">
                      <img src={iconPreview} alt="Preview" className="w-20 h-20 object-cover rounded-lg border-2 border-gray-200" />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          removeIcon()
                        }}
                        className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1.5 hover:bg-red-600 shadow-lg z-10"
                        title="Supprimer l'image"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  ) : (
                    <div className="w-20 h-20 bg-gray-100 rounded-lg flex items-center justify-center">
                      <FolderTree className="w-8 h-8 text-gray-400" />
                    </div>
                  )}
                  <label className="flex-1 cursor-pointer">
                    <div className="flex items-center gap-2 px-4 py-3 border-2 border-dashed border-gray-300 rounded-lg hover:border-indigo-400 transition-colors">
                      <Upload size={18} className="text-gray-500" />
                      <span className="text-sm text-gray-600">Choisir une image</span>
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleIconChange}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Slug <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={createFormData.slug}
                  onChange={(e) => setCreateFormData({ ...createFormData, slug: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Catégorie parente</label>
                <select
                  value={createFormData.parent || ''}
                  onChange={(e) => setCreateFormData({ ...createFormData, parent: e.target.value ? Number(e.target.value) : null })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500"
                >
                  <option value="">Aucune (catégorie principale)</option>
                  {parentCategories.map(cat => (
                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center">
                <input
                  type="checkbox"
                  id="create_en_vedette"
                  checked={createFormData.en_vedette || false}
                  onChange={(e) => setCreateFormData({ ...createFormData, en_vedette: e.target.checked })}
                  className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                />
                <label htmlFor="create_en_vedette" className="ml-2 text-sm text-gray-700">
                  Mettre en vedette
                </label>
              </div>
            </div>

            <div className="p-6 border-t border-gray-100 flex items-center justify-end gap-3">
              <button
                onClick={() => setIsCreateModalOpen(false)}
                className="px-6 py-2.5 bg-gray-100 text-gray-700 rounded-xl hover:bg-gray-200 transition-colors font-medium"
                disabled={actionLoading}
              >
                Annuler
              </button>
              <button
                onClick={handleSaveNewCategory}
                disabled={actionLoading}
                className="flex items-center gap-2 px-6 py-2.5 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors font-medium disabled:opacity-50"
              >
                {actionLoading && <Loader2 size={16} className="animate-spin" />}
                Créer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {isDeleteModalOpen && categoryToDelete && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
            <div className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center">
                  <Trash2 size={24} className="text-red-600" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-gray-900">Supprimer la catégorie</h2>
                  <p className="text-sm text-gray-600">Cette action est irréversible</p>
                </div>
              </div>
              
              <p className="text-gray-700 mb-6">
                Êtes-vous sûr de vouloir supprimer la catégorie <strong>{categoryToDelete.name}</strong> ?
                {categoryToDelete.children && categoryToDelete.children.length > 0 && (
                  <span className="block mt-2 text-red-600 text-sm">
                    ⚠️ Cette catégorie contient {categoryToDelete.children.length} sous-catégorie(s) qui seront également supprimées.
                  </span>
                )}
              </p>

              <div className="flex items-center justify-end gap-3">
                <button
                  onClick={() => setIsDeleteModalOpen(false)}
                  className="px-6 py-2.5 bg-gray-100 text-gray-700 rounded-xl hover:bg-gray-200 transition-colors font-medium"
                  disabled={actionLoading}
                >
                  Annuler
                </button>
                <button
                  onClick={handleConfirmDelete}
                  disabled={actionLoading}
                  className="px-6 py-2.5 bg-red-600 text-white rounded-xl hover:bg-red-700 transition-colors font-medium disabled:opacity-50"
                >
                  <div className="flex items-center gap-2">
                    {actionLoading && <Loader2 size={16} className="animate-spin" />}
                    Supprimer
                  </div>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default SuperAdminCategoriesPage
