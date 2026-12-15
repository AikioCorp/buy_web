import React, { useState, useEffect } from 'react'
import { 
  X, Save, Plus, Trash2, Upload, Image as ImageIcon, 
  Package, Tag, DollarSign, Layers, Box, Info, Truck, Shield, RefreshCw, Check, Settings, AlertCircle, Search
} from 'lucide-react'
import { Category } from '../../lib/api/categoriesService'
import { Shop } from '../../lib/api/shopsService'
import { parseNonNegativeInt, sanitizePromoDate } from '../../lib/api/productsService'

export interface ProductVariant {
  id?: number
  name: string
  value: string
  price_modifier: number
  stock: number
}

export interface ProductFeatures {
  delivery_time: string
  warranty_duration: string
  return_policy: string
  is_authentic: boolean
}

export interface ProductFormData {
  name: string
  slug: string
  description: string
  base_price: string
  promo_price?: string
  promo_start_date?: string
  promo_end_date?: string
  category_id: number | null
  category_ids?: number[]
  store_id: number | null
  stock_quantity: number
  track_inventory: boolean
  sku: string
  is_active: boolean
  variants: ProductVariant[]
  images: File[]
  existing_images?: string[]
  features?: ProductFeatures
  // SEO fields
  meta_title?: string
  meta_description?: string
  tags?: string[]
}

interface ProductFormModalProps {
  isOpen: boolean
  onClose: () => void
  onSave: (data: ProductFormData) => Promise<void>
  initialData?: Partial<ProductFormData>
  categories: Category[]
  shops: Shop[]
  isLoading?: boolean
  title?: string
}

const ProductFormModal: React.FC<ProductFormModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialData,
  categories,
  shops,
  isLoading = false,
  title = 'Nouveau Produit'
}) => {
  const [formData, setFormData] = useState<ProductFormData>({
    name: '',
    slug: '',
    description: '',
    base_price: '',
    promo_price: '',
    promo_start_date: '',
    promo_end_date: '',
    category_id: null,
    category_ids: [],
    store_id: null,
    stock_quantity: 0,
    track_inventory: false,
    sku: '',
    is_active: true,
    variants: [],
    images: [],
    existing_images: [],
    meta_title: '',
    meta_description: '',
    tags: []
  })

  const [activeTab, setActiveTab] = useState<'general' | 'features' | 'variants' | 'images' | 'seo'>('general')
  const [features, setFeatures] = useState<ProductFeatures>({
    delivery_time: '24-48h',
    warranty_duration: '12 mois',
    return_policy: '7 jours',
    is_authentic: true,
  })
  const [imagePreview, setImagePreview] = useState<string[]>([])
  const [imagesToDelete, setImagesToDelete] = useState<string[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [isInStock, setIsInStock] = useState(true)
  const [showStockInput, setShowStockInput] = useState(false)
  const [mainImageIndex, setMainImageIndex] = useState<number>(0)
  const [categorySearch, setCategorySearch] = useState('')

  // Helper: Convert ISO 8601 to datetime-local format (yyyy-MM-ddThh:mm)
  const toDatetimeLocal = (isoString: string | null | undefined): string => {
    if (!isoString) return ''
    try {
      const date = new Date(isoString)
      // Format: yyyy-MM-ddThh:mm (no timezone)
      const year = date.getFullYear()
      const month = String(date.getMonth() + 1).padStart(2, '0')
      const day = String(date.getDate()).padStart(2, '0')
      const hours = String(date.getHours()).padStart(2, '0')
      const minutes = String(date.getMinutes()).padStart(2, '0')
      return `${year}-${month}-${day}T${hours}:${minutes}`
    } catch {
      return ''
    }
  }

  useEffect(() => {
    if (!isOpen) return
    setActiveTab('general')
    setErrors({})
    setImagesToDelete([])
    setCategorySearch('')
    setMainImageIndex(0)

    if (initialData) {
      const trackInventory = initialData.track_inventory ?? (initialData as any).track_inventory ?? false
      const safeStock = parseNonNegativeInt(initialData.stock_quantity, 0)
      const rawPromo = initialData.promo_price
      const promoStr = rawPromo !== null && rawPromo !== undefined && String(rawPromo).trim() !== '' && Number(rawPromo) > 0
        ? String(rawPromo)
        : ''
      setFormData({
        name: initialData.name || '',
        slug: initialData.slug || '',
        description: initialData.description || '',
        base_price: initialData.base_price !== undefined && initialData.base_price !== null ? String(initialData.base_price) : '',
        promo_price: promoStr,
        promo_start_date: toDatetimeLocal((initialData as any).promo_start_date),
        promo_end_date: toDatetimeLocal((initialData as any).promo_end_date),
        category_id: initialData.category_id || null,
        category_ids: initialData.category_ids || [],
        store_id: initialData.store_id || null,
        stock_quantity: safeStock,
        track_inventory: trackInventory || safeStock === 0,
        sku: initialData.sku || '',
        is_active: initialData.is_active ?? true,
        variants: initialData.variants || [],
        images: [],
        existing_images: initialData.existing_images || [],
        meta_title: initialData.meta_title || (initialData as any).meta_title || '',
        meta_description: initialData.meta_description || (initialData as any).meta_description || '',
        tags: initialData.tags || (initialData as any).tags || []
      })
      setImagePreview(initialData.existing_images || [])
      // En stock uniquement si stock > 0 ; si stock === 0, afficher clairement en rupture
      setIsInStock(safeStock > 0)
      setShowStockInput(trackInventory || safeStock === 0)
      // Load features from initialData
      if (initialData.features || (initialData as any).delivery_time) {
        setFeatures({
          delivery_time: (initialData as any).delivery_time || initialData.features?.delivery_time || '24-48h',
          warranty_duration: (initialData as any).warranty_duration || initialData.features?.warranty_duration || '12 mois',
          return_policy: (initialData as any).return_policy || initialData.features?.return_policy || '7 jours',
          is_authentic: (initialData as any).is_authentic ?? initialData.features?.is_authentic ?? true
        })
      }
    } else {
      setFormData({
        name: '',
        slug: '',
        description: '',
        base_price: '',
        promo_price: '',
        promo_start_date: '',
        promo_end_date: '',
        category_id: null,
        category_ids: [],
        store_id: null,
        stock_quantity: 0,
        track_inventory: false,
        sku: '',
        is_active: true,
        variants: [],
        images: [],
        existing_images: [],
        meta_title: '',
        meta_description: '',
        tags: []
      })
      setImagePreview([])
      setIsInStock(true)
      setShowStockInput(false)
      setFeatures({
        delivery_time: '24-48h',
        warranty_duration: '12 mois',
        return_policy: '7 jours',
        is_authentic: true,
      })
    }
  }, [isOpen, initialData])

  const generateSlug = (name: string) => {
    return name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
  }

  const handleNameChange = (name: string) => {
    setFormData(prev => ({
      ...prev,
      name,
      slug: initialData ? prev.slug : generateSlug(name)
    }))
  }

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    if (files.length > 0) {
      setFormData({ ...formData, images: [...formData.images, ...files] })
      
      files.forEach(file => {
        const reader = new FileReader()
        reader.onloadend = () => {
          setImagePreview(prev => [...prev, reader.result as string])
        }
        reader.readAsDataURL(file)
      })
    }
  }

  const removeImage = (index: number) => {
    console.log('removeImage called:', { index, existingCount: formData.existing_images?.length, imagePreviewLength: imagePreview.length })
    
    const existingCount = formData.existing_images?.length || 0
    
    // Update formData
    if (index < existingCount) {
      // This is an existing image from the server - track it for deletion
      const imageUrl = formData.existing_images?.[index]
      if (imageUrl) {
        setImagesToDelete(prev => [...prev, imageUrl])
        console.log('Image marked for deletion:', imageUrl)
      }
      const newExisting = [...(formData.existing_images || [])]
      newExisting.splice(index, 1)
      setFormData(prev => ({ ...prev, existing_images: newExisting }))
    } else {
      // This is a new image not yet uploaded
      const newImages = [...formData.images]
      newImages.splice(index - existingCount, 1)
      setFormData(prev => ({ ...prev, images: newImages }))
    }
    
    // Update preview
    setImagePreview(prev => {
      const newPreviews = [...prev]
      newPreviews.splice(index, 1)
      return newPreviews
    })
    
    // Réinitialiser l'index de l'image principale si nécessaire
    if (index === mainImageIndex) {
      setMainImageIndex(0)
    } else if (index < mainImageIndex) {
      setMainImageIndex(prev => prev - 1)
    }
  }

  const setAsMainImage = (index: number) => {
    const existingCount = formData.existing_images?.length || 0
    if (index < existingCount) {
      const newExisting = [...(formData.existing_images || [])]
      const [selectedExisting] = newExisting.splice(index, 1)
      if (selectedExisting) {
        newExisting.unshift(selectedExisting)
        setFormData(prev => ({ ...prev, existing_images: newExisting }))
      }
    } else {
      const newIdx = index - existingCount
      const newImages = [...formData.images]
      const [selectedImage] = newImages.splice(newIdx, 1)
      if (selectedImage) {
        newImages.unshift(selectedImage)
        setFormData(prev => ({ ...prev, images: newImages }))
      }
    }
    const newPreviews = [...imagePreview]
    const [selectedPreview] = newPreviews.splice(index, 1)
    if (selectedPreview) {
      newPreviews.unshift(selectedPreview)
      setImagePreview(newPreviews)
    }
    setMainImageIndex(0)
  }

  const addVariant = () => {
    setFormData({
      ...formData,
      variants: [
        ...formData.variants,
        { name: '', value: '', price_modifier: 0, stock: 0 }
      ]
    })
  }

  const updateVariant = (index: number, field: keyof ProductVariant, value: string | number) => {
    const newVariants = [...formData.variants]
    newVariants[index] = { ...newVariants[index], [field]: value }
    setFormData({ ...formData, variants: newVariants })
  }

  const removeVariant = (index: number) => {
    const newVariants = formData.variants.filter((_, i) => i !== index)
    setFormData({ ...formData, variants: newVariants })
  }

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {}

    if (!formData.name.trim()) {
      newErrors.name = 'Le nom est requis'
    }
    const basePriceNum = Number(formData.base_price)
    if (!formData.base_price || !Number.isFinite(basePriceNum) || basePriceNum <= 0) {
      newErrors.base_price = 'Le prix doit être supérieur à 0'
    }
    if (formData.promo_price && String(formData.promo_price).trim() !== '') {
      const promoNum = Number(formData.promo_price)
      if (!Number.isFinite(promoNum) || promoNum <= 0) {
        newErrors.promo_price = 'Le prix promo doit être supérieur à 0 (ou laissez vide)'
      } else if (Number.isFinite(basePriceNum) && promoNum >= basePriceNum) {
        newErrors.promo_price = `Le prix promo doit être inférieur au prix normal (${basePriceNum} FCFA)`
      }
      if (formData.promo_start_date && formData.promo_end_date) {
        const start = new Date(formData.promo_start_date).getTime()
        const end = new Date(formData.promo_end_date).getTime()
        if (Number.isFinite(start) && Number.isFinite(end) && end <= start) {
          newErrors.promo_price = 'La date de fin de promo doit être postérieure à la date de début'
        }
      }
    }
    if (!formData.category_ids || formData.category_ids.length === 0) {
      newErrors.category_ids = 'Au moins une catégorie est requise'
    }
    if (!formData.store_id) {
      newErrors.store_id = 'La boutique est requise'
    }

    setErrors(newErrors)
    if (Object.keys(newErrors).length > 0) {
      setActiveTab('general')
      return false
    }
    return true
  }

  const handleSubmit = async () => {
    if (!validateForm()) return

    try {
      const resolvedStock = showStockInput
        ? parseNonNegativeInt(formData.stock_quantity, 0)
        : (isInStock ? 999999 : 0)
      const resolvedTrackInventory = showStockInput || resolvedStock === 0
      const hasPromo = Boolean(formData.promo_price && String(formData.promo_price).trim() !== '' && Number(formData.promo_price) > 0)

      const dataToSave = {
        ...formData,
        name: formData.name.trim(),
        slug: (formData.slug || generateSlug(formData.name)).trim(),
        base_price: String(Number(formData.base_price)),
        promo_price: hasPromo ? String(Number(formData.promo_price)) : '',
        promo_start_date: hasPromo ? (sanitizePromoDate(formData.promo_start_date) || '') : '',
        promo_end_date: hasPromo ? (sanitizePromoDate(formData.promo_end_date) || '') : '',
        track_inventory: resolvedTrackInventory,
        stock_quantity: resolvedStock,
        features,
        delivery_time: features.delivery_time,
        warranty_duration: features.warranty_duration,
        return_policy: features.return_policy,
        is_authentic: features.is_authentic,
        images_to_delete: imagesToDelete
      }
      await onSave(dataToSave)
      setImagesToDelete([])
    } catch (error) {
      console.error('Erreur lors de la sauvegarde:', error)
    }
  }

  const flattenCategories = (cats: Category[], prefix: string = ''): Array<{ id: number; name: string }> => {
    let result: Array<{ id: number; name: string }> = []
    for (const cat of cats) {
      result.push({ id: cat.id, name: prefix + cat.name })
      if (cat.children && cat.children.length > 0) {
        result = result.concat(flattenCategories(cat.children, prefix + '— '))
      }
    }
    return result
  }

  const flatCategories = flattenCategories(categories || [])

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between bg-gradient-to-r from-green-600 to-emerald-600">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center">
              <Package className="w-5 h-5 text-white" />
            </div>
            <h2 className="text-xl font-bold text-white">{title}</h2>
          </div>
          <button
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center text-white hover:bg-white/30 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 py-3 border-b border-gray-200 bg-gray-50">
          <div className="flex gap-1">
            <button
              onClick={() => setActiveTab('general')}
              className={`px-4 py-2 rounded-lg font-medium text-sm transition-colors ${
                activeTab === 'general'
                  ? 'bg-white text-green-600 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <span className="flex items-center gap-2">
                <Info size={16} />
                Informations
              </span>
            </button>
            <button
              onClick={() => setActiveTab('features')}
              className={`px-4 py-2 rounded-lg font-medium text-sm transition-colors ${
                activeTab === 'features'
                  ? 'bg-white text-green-600 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <span className="flex items-center gap-2">
                <Settings size={16} />
                Caractéristiques
              </span>
            </button>
            <button
              onClick={() => setActiveTab('variants')}
              className={`px-4 py-2 rounded-lg font-medium text-sm transition-colors ${
                activeTab === 'variants'
                  ? 'bg-white text-green-600 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <span className="flex items-center gap-2">
                <Layers size={16} />
                Variantes
              </span>
            </button>
            <button
              onClick={() => setActiveTab('images')}
              className={`px-4 py-2 rounded-lg font-medium text-sm transition-colors ${
                activeTab === 'images'
                  ? 'bg-white text-green-600 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <span className="flex items-center gap-2">
                <ImageIcon size={16} />
                Images
              </span>
            </button>
            <button
              onClick={() => setActiveTab('seo')}
              className={`px-4 py-2 rounded-lg font-medium text-sm transition-colors ${
                activeTab === 'seo'
                  ? 'bg-white text-green-600 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <span className="flex items-center gap-2">
                <Search size={16} />
                SEO
              </span>
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* Validation Errors Alert */}
          {Object.keys(errors).length > 0 && (
            <div className="mb-6 bg-red-50 border border-red-200 rounded-xl p-4">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <h4 className="font-semibold text-red-900 mb-2">Erreurs de validation</h4>
                  <ul className="space-y-1 text-sm text-red-700">
                    {Object.entries(errors).map(([field, message]) => (
                      <li key={field} className="flex items-start gap-2">
                        <span className="text-red-500">•</span>
                        <span><strong>{field === 'name' ? 'Nom' : field === 'base_price' ? 'Prix' : field === 'category_ids' ? 'Catégories' : field === 'store_id' ? 'Boutique' : field}:</strong> {message}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* General Tab */}
          {activeTab === 'general' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Nom */}
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Nom du produit <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => handleNameChange(e.target.value)}
                    className={`w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent transition-all ${
                      errors.name ? 'border-red-500' : 'border-gray-300'
                    }`}
                    placeholder="Ex: T-shirt Premium Coton"
                  />
                  {errors.name && <p className="text-red-500 text-sm mt-1">{errors.name}</p>}
                </div>

                {/* Slug */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Slug (URL)
                  </label>
                  <input
                    type="text"
                    value={formData.slug}
                    onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
                    className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    placeholder="t-shirt-premium-coton"
                  />
                </div>

                {/* SKU */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    SKU (Référence)
                  </label>
                  <input
                    type="text"
                    value={formData.sku}
                    onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
                    className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    placeholder="PROD-001"
                  />
                </div>

                {/* Prix */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Prix de base (FCFA) <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <DollarSign className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                    <input
                      type="number"
                      value={formData.base_price}
                      onChange={(e) => setFormData({ ...formData, base_price: e.target.value })}
                      className={`w-full pl-12 pr-4 py-3 border rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent ${
                        errors.base_price ? 'border-red-500' : 'border-gray-300'
                      }`}
                      placeholder="15000"
                    />
                  </div>
                  {errors.base_price && <p className="text-red-500 text-sm mt-1">{errors.base_price}</p>}
                </div>

                {/* Prix Promo */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Prix promo (FCFA)
                  </label>
                  <div className="relative">
                    <DollarSign className="absolute left-4 top-1/2 -translate-y-1/2 text-orange-400" size={18} />
                    <input
                      type="number"
                      value={formData.promo_price || ''}
                      onChange={(e) => setFormData({ ...formData, promo_price: e.target.value })}
                      className={`w-full pl-12 pr-4 py-3 border rounded-xl focus:ring-2 focus:border-transparent ${
                        formData.promo_price && formData.base_price && Number(formData.promo_price) >= Number(formData.base_price)
                          ? 'border-red-500 focus:ring-red-500 bg-red-50'
                          : 'border-gray-300 focus:ring-orange-500'
                      }`}
                      placeholder="12000"
                    />
                  </div>
                  {formData.promo_price && formData.base_price && Number(formData.promo_price) >= Number(formData.base_price) ? (
                    <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                      <span>⚠️</span> Le prix promo doit être inférieur au prix normal ({formData.base_price} FCFA)
                    </p>
                  ) : (
                    <p className="text-xs text-gray-500 mt-1">Laissez vide si pas de promotion</p>
                  )}
                </div>

                {/* Dates de promotion (optionnel) */}
                {formData.promo_price && Number(formData.promo_price) > 0 && (
                  <div className="col-span-2 grid grid-cols-2 gap-4 p-4 bg-orange-50 rounded-xl border border-orange-200">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Début de la promo (optionnel)
                      </label>
                      <input
                        type="datetime-local"
                        value={formData.promo_start_date || ''}
                        onChange={(e) => setFormData({ ...formData, promo_start_date: e.target.value })}
                        className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                      />
                      <p className="text-xs text-gray-500 mt-1">Laissez vide pour commencer immédiatement</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Fin de la promo (optionnel)
                      </label>
                      <input
                        type="datetime-local"
                        value={formData.promo_end_date || ''}
                        onChange={(e) => setFormData({ ...formData, promo_end_date: e.target.value })}
                        className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                      />
                      <p className="text-xs text-gray-500 mt-1">Laissez vide pour une promo sans limite</p>
                    </div>
                  </div>
                )}

                {/* Stock */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Gestion du stock
                  </label>
                  <div className="space-y-3">
                    {/* Checkbox En stock (illimité) */}
                    <label className="flex items-center gap-3 cursor-pointer p-3 border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors">
                      <input
                        type="checkbox"
                        checked={isInStock}
                        onChange={(e) => {
                          const checked = e.target.checked
                          setIsInStock(checked)
                          if (checked) {
                            setShowStockInput(false)
                          } else {
                            setFormData(prev => ({ ...prev, stock_quantity: 0 }))
                          }
                        }}
                        className="w-5 h-5 rounded border-gray-300 text-green-600 focus:ring-green-500"
                      />
                      <div className="flex-1">
                        <span className={`font-medium ${isInStock ? 'text-green-600' : 'text-red-600'}`}>
                          {isInStock ? '✓ En stock' : '✗ Rupture de stock'}
                        </span>
                        {isInStock && !showStockInput && (
                          <span className="text-sm text-gray-500 ml-2">(illimité)</span>
                        )}
                        {showStockInput && formData.stock_quantity > 0 && (
                          <span className="text-sm text-gray-500 ml-2">({formData.stock_quantity} unités)</span>
                        )}
                      </div>
                    </label>

                    {/* Bouton Gérer le stock */}
                    <button
                      type="button"
                      onClick={() => {
                        setShowStockInput(!showStockInput)
                        if (!showStockInput && formData.stock_quantity === 0) {
                          setFormData({ ...formData, stock_quantity: 100 })
                        }
                      }}
                      className={`w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl transition-colors text-sm font-medium ${
                        showStockInput 
                          ? 'bg-green-100 text-green-700 hover:bg-green-200' 
                          : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                      }`}
                    >
                      <Box size={16} />
                      {showStockInput ? 'Désactiver la gestion de stock' : 'Gérer le stock (quantité limitée)'}
                    </button>

                    {/* Champ de quantité (affiché si showStockInput) */}
                    {showStockInput && (
                      <div className="relative animate-in slide-in-from-top-2 p-3 bg-blue-50 rounded-xl">
                        <p className="text-xs text-blue-600 mb-2">Stock géré avec quantité limitée</p>
                        <div className="relative">
                          <Box className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                          <input
                            type="number"
                            value={formData.stock_quantity}
                            onChange={(e) => {
                              const qty = parseInt(e.target.value) || 0
                              setFormData({ ...formData, stock_quantity: qty })
                              setIsInStock(qty > 0)
                            }}
                            className="w-full pl-12 pr-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent bg-white"
                            placeholder="Quantité en stock"
                            min="0"
                          />
                        </div>
                        <div className="flex gap-2 mt-2">
                          <button
                            type="button"
                            onClick={() => { setFormData({ ...formData, stock_quantity: 0 }); setIsInStock(false) }}
                            className="flex-1 px-3 py-1.5 bg-red-100 text-red-700 rounded-lg text-xs font-medium hover:bg-red-200"
                          >
                            Rupture (0)
                          </button>
                          <button
                            type="button"
                            onClick={() => { setFormData({ ...formData, stock_quantity: 10 }); setIsInStock(true) }}
                            className="flex-1 px-3 py-1.5 bg-yellow-100 text-yellow-700 rounded-lg text-xs font-medium hover:bg-yellow-200"
                          >
                            Faible (10)
                          </button>
                          <button
                            type="button"
                            onClick={() => { setFormData({ ...formData, stock_quantity: 100 }); setIsInStock(true) }}
                            className="flex-1 px-3 py-1.5 bg-green-100 text-green-700 rounded-lg text-xs font-medium hover:bg-green-200"
                          >
                            Normal (100)
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Catégories (Multiple) avec recherche */}
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Catégories <span className="text-red-500">*</span>
                    {formData.category_ids && formData.category_ids.length > 0 && (
                      <span className="ml-2 text-green-600 font-normal">({formData.category_ids.length} sélectionnée{formData.category_ids.length > 1 ? 's' : ''})</span>
                    )}
                  </label>
                  
                  {/* Catégories sélectionnées en haut */}
                  {formData.category_ids && formData.category_ids.length > 0 && (
                    <div className="mb-3 flex flex-wrap gap-2 p-3 bg-green-50 rounded-xl border border-green-200">
                      {formData.category_ids.map(catId => {
                        const cat = flatCategories.find(c => Number(c.id) === Number(catId))
                        return cat ? (
                          <span key={catId} className="inline-flex items-center gap-1 px-3 py-1.5 bg-green-600 text-white rounded-lg text-sm font-medium shadow-sm">
                            <Tag size={12} />
                            {cat.name.replace(/^—\s*/, '').replace(/^—\s*/, '')}
                            <button
                              type="button"
                              onClick={() => setFormData({ ...formData, category_ids: formData.category_ids?.filter(id => Number(id) !== Number(catId)) })}
                              className="ml-1 hover:bg-green-700 rounded p-0.5 transition-colors"
                            >
                              <X size={14} />
                            </button>
                          </span>
                        ) : null
                      })}
                    </div>
                  )}

                  {/* Barre de recherche */}
                  <div className="relative mb-3">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                    <input
                      type="text"
                      value={categorySearch}
                      onChange={(e) => setCategorySearch(e.target.value)}
                      placeholder="Rechercher une catégorie..."
                      className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    />
                    {categorySearch && (
                      <button
                        type="button"
                        onClick={() => setCategorySearch('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                      >
                        <X size={16} />
                      </button>
                    )}
                  </div>

                  {/* Liste des catégories filtrées */}
                  <div className="border rounded-xl bg-white max-h-48 overflow-y-auto">
                    {flatCategories
                      .filter(cat => 
                        categorySearch === '' || 
                        cat.name.toLowerCase().includes(categorySearch.toLowerCase())
                      )
                      .map(cat => {
                        const isSelected = formData.category_ids?.some(id => Number(id) === Number(cat.id)) || false
                        const isSubCategory = cat.name.startsWith('—')
                        return (
                          <label 
                            key={cat.id} 
                            className={`flex items-center gap-3 cursor-pointer px-4 py-2.5 border-b border-gray-100 last:border-b-0 transition-colors ${
                              isSelected ? 'bg-green-50' : 'hover:bg-gray-50'
                            } ${isSubCategory ? 'pl-8' : ''}`}
                          >
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={(e) => {
                                const currentIds = formData.category_ids || []
                                if (e.target.checked) {
                                  setFormData({ ...formData, category_ids: [...currentIds.map(Number), Number(cat.id)] })
                                } else {
                                  setFormData({ ...formData, category_ids: currentIds.filter(id => Number(id) !== Number(cat.id)) })
                                }
                              }}
                              className="w-4 h-4 rounded border-gray-300 text-green-600 focus:ring-green-500"
                            />
                            <span className={`text-sm ${isSelected ? 'text-green-700 font-medium' : 'text-gray-700'}`}>
                              {cat.name}
                            </span>
                            {isSelected && <Check size={16} className="ml-auto text-green-600" />}
                          </label>
                        )
                      })}
                    {flatCategories.filter(cat => 
                      categorySearch === '' || 
                      cat.name.toLowerCase().includes(categorySearch.toLowerCase())
                    ).length === 0 && (
                      <div className="px-4 py-6 text-center text-gray-500">
                        <Search size={24} className="mx-auto mb-2 text-gray-300" />
                        <p className="text-sm">Aucune catégorie trouvée pour "{categorySearch}"</p>
                      </div>
                    )}
                  </div>
                  {errors.category_ids && <p className="text-red-500 text-sm mt-1">{errors.category_ids}</p>}
                </div>

                {/* Boutique */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Boutique <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formData.store_id || ''}
                    onChange={(e) => setFormData({ ...formData, store_id: e.target.value ? parseInt(e.target.value) : null })}
                    className={`w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent appearance-none bg-white ${errors.store_id ? 'border-red-500' : 'border-gray-300'}`}
                  >
                    <option value="">Sélectionner une boutique</option>
                    {(shops || []).map(shop => (
                      <option key={shop.id} value={shop.id}>{shop.name}</option>
                    ))}
                  </select>
                  {errors.store_id && <p className="text-red-500 text-sm mt-1">{errors.store_id}</p>}
                  {(!shops || shops.length === 0) && (
                    <p className="text-yellow-600 text-sm mt-1">Aucune boutique disponible. Créez d'abord une boutique.</p>
                  )}
                </div>

                {/* Description */}
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Description
                  </label>
                  <textarea
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    rows={4}
                    className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent resize-none"
                    placeholder="Décrivez votre produit en détail..."
                  />
                </div>

                {/* Disponibilité client */}
                <div className="md:col-span-2">
                  <label className="flex items-start gap-3 cursor-pointer p-3 border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors">
                    <input
                      type="checkbox"
                      checked={formData.is_active}
                      onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                      className="w-5 h-5 mt-0.5 rounded border-gray-300 text-green-600 focus:ring-green-500"
                    />
                    <div>
                      <span className="text-sm font-medium text-gray-800 block">
                        {formData.is_active ? 'Disponible pour les clients (visible en boutique)' : 'Indisponible pour les clients (masqué en boutique)'}
                      </span>
                      <span className="text-xs text-gray-500">
                        Décochez pour masquer temporairement ce produit aux clients sans le supprimer.
                      </span>
                    </div>
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* Features Tab */}
          {activeTab === 'features' && (
            <div className="space-y-6">
              <div className="bg-green-50 border border-green-200 rounded-xl p-4">
                <p className="text-sm text-green-800">
                  <strong>Caractéristiques :</strong> Ces informations seront affichées sur la page du produit pour rassurer les acheteurs sur la livraison, la garantie et l'authenticité.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Délai de livraison */}
                <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 rounded-full bg-green-100 flex items-center justify-center">
                      <Truck className="w-5 h-5 text-green-600" />
                    </div>
                    <div>
                      <h4 className="font-medium text-gray-900">Livraison rapide</h4>
                      <p className="text-xs text-gray-500">Délai de livraison estimé</p>
                    </div>
                  </div>
                  <select
                    value={features.delivery_time}
                    onChange={(e) => setFeatures({ ...features, delivery_time: e.target.value })}
                    className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent bg-white"
                  >
                    <option value="24h">Sous 24h</option>
                    <option value="24-48h">Sous 24-48h</option>
                    <option value="48-72h">Sous 48-72h</option>
                    <option value="3-5 jours">3-5 jours</option>
                    <option value="5-7 jours">5-7 jours</option>
                    <option value="1-2 semaines">1-2 semaines</option>
                  </select>
                </div>

                {/* Garantie */}
                <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center">
                      <Shield className="w-5 h-5 text-blue-600" />
                    </div>
                    <div>
                      <h4 className="font-medium text-gray-900">Garantie</h4>
                      <p className="text-xs text-gray-500">Durée de la garantie</p>
                    </div>
                  </div>
                  <select
                    value={features.warranty_duration}
                    onChange={(e) => setFeatures({ ...features, warranty_duration: e.target.value })}
                    className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent bg-white"
                  >
                    <option value="Sans garantie">Sans garantie</option>
                    <option value="7 jours">7 jours</option>
                    <option value="15 jours">15 jours</option>
                    <option value="1 mois">1 mois</option>
                    <option value="3 mois">3 mois</option>
                    <option value="6 mois">6 mois</option>
                    <option value="12 mois">12 mois</option>
                    <option value="24 mois">24 mois</option>
                  </select>
                </div>

                {/* Politique de retour */}
                <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center">
                      <RefreshCw className="w-5 h-5 text-orange-600" />
                    </div>
                    <div>
                      <h4 className="font-medium text-gray-900">Retour facile</h4>
                      <p className="text-xs text-gray-500">Délai pour retourner le produit</p>
                    </div>
                  </div>
                  <select
                    value={features.return_policy}
                    onChange={(e) => setFeatures({ ...features, return_policy: e.target.value })}
                    className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent bg-white"
                  >
                    <option value="Non retournable">Non retournable</option>
                    <option value="3 jours">Sous 3 jours</option>
                    <option value="7 jours">Sous 7 jours</option>
                    <option value="14 jours">Sous 14 jours</option>
                    <option value="30 jours">Sous 30 jours</option>
                  </select>
                </div>

                {/* Authenticité */}
                <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center">
                      <Check className="w-5 h-5 text-emerald-600" />
                    </div>
                    <div>
                      <h4 className="font-medium text-gray-900">Authentique</h4>
                      <p className="text-xs text-gray-500">Produit 100% original</p>
                    </div>
                  </div>
                  <label className="flex items-center gap-3 cursor-pointer p-3 bg-white rounded-lg border border-gray-200">
                    <input
                      type="checkbox"
                      checked={features.is_authentic}
                      onChange={(e) => setFeatures({ ...features, is_authentic: e.target.checked })}
                      className="w-5 h-5 rounded border-gray-300 text-green-600 focus:ring-green-500"
                    />
                    <span className="text-sm font-medium text-gray-700">Ce produit est 100% authentique et original</span>
                  </label>
                </div>
              </div>

              {/* Aperçu */}
              <div className="bg-white rounded-xl p-4 border border-gray-200">
                <h4 className="font-medium text-gray-900 mb-4">Aperçu sur la page produit</h4>
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex items-center gap-2 p-2 bg-gray-50 rounded-lg">
                    <Truck className="w-5 h-5 text-green-600" />
                    <div>
                      <p className="text-xs font-medium text-gray-900">Livraison rapide</p>
                      <p className="text-xs text-gray-500">Sous {features.delivery_time}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 p-2 bg-gray-50 rounded-lg">
                    <Shield className="w-5 h-5 text-green-600" />
                    <div>
                      <p className="text-xs font-medium text-gray-900">Garantie</p>
                      <p className="text-xs text-gray-500">{features.warranty_duration}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 p-2 bg-gray-50 rounded-lg">
                    <RefreshCw className="w-5 h-5 text-green-600" />
                    <div>
                      <p className="text-xs font-medium text-gray-900">Retour facile</p>
                      <p className="text-xs text-gray-500">{features.return_policy}</p>
                    </div>
                  </div>
                  {features.is_authentic && (
                    <div className="flex items-center gap-2 p-2 bg-gray-50 rounded-lg">
                      <Check className="w-5 h-5 text-green-600" />
                      <div>
                        <p className="text-xs font-medium text-gray-900">Authentique</p>
                        <p className="text-xs text-gray-500">100% original</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SEO Tab */}
          {activeTab === 'seo' && (
            <div className="space-y-6">
              <div className="bg-purple-50 border border-purple-200 rounded-xl p-4 flex items-start justify-between gap-4">
                <p className="text-sm text-purple-800">
                  <strong>Référencement (SEO) :</strong> Optimisez votre produit pour les moteurs de recherche comme Google. 
                  Ces informations aident votre produit à apparaître dans les résultats de recherche.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    // Générer le titre SEO à partir du nom du produit
                    const generatedTitle = formData.name ? `${formData.name} - Achat en ligne au Mali` : ''
                    
                    // Générer la description à partir de la description du produit ou du nom
                    let generatedDesc = ''
                    if (formData.description) {
                      generatedDesc = formData.description.slice(0, 140) + (formData.description.length > 140 ? '...' : '')
                    } else if (formData.name) {
                      generatedDesc = `Achetez ${formData.name} au meilleur prix sur BuyMore Mali. Livraison rapide et paiement sécurisé.`
                    }
                    
                    // Générer les tags à partir du nom et de la catégorie
                    const generatedTags: string[] = []
                    if (formData.name) {
                      const words = formData.name.toLowerCase().split(/\s+/).filter(w => w.length > 3)
                      generatedTags.push(...words.slice(0, 5))
                    }
                    generatedTags.push('achat', 'mali', 'buymore')
                    
                    setFormData({
                      ...formData,
                      meta_title: generatedTitle.slice(0, 60),
                      meta_description: generatedDesc.slice(0, 160),
                      tags: [...new Set(generatedTags)]
                    })
                  }}
                  className="flex-shrink-0 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 text-sm font-medium flex items-center gap-2"
                >
                  <RefreshCw size={16} />
                  Générer auto
                </button>
              </div>

              {/* Meta Title */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Titre SEO (Meta Title)
                </label>
                <input
                  type="text"
                  value={formData.meta_title || ''}
                  onChange={(e) => setFormData({ ...formData, meta_title: e.target.value })}
                  placeholder={formData.name || 'Titre optimisé pour Google'}
                  className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent"
                  maxLength={60}
                />
                <div className="flex justify-between mt-1">
                  <p className="text-xs text-gray-500">Laissez vide pour utiliser le nom du produit</p>
                  <p className={`text-xs ${(formData.meta_title?.length || 0) > 60 ? 'text-red-500' : 'text-gray-400'}`}>
                    {formData.meta_title?.length || 0}/60
                  </p>
                </div>
              </div>

              {/* Meta Description */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Description SEO (Meta Description)
                </label>
                <textarea
                  value={formData.meta_description || ''}
                  onChange={(e) => setFormData({ ...formData, meta_description: e.target.value })}
                  placeholder="Description courte et attrayante pour les résultats Google (160 caractères max)"
                  className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent resize-none"
                  rows={3}
                  maxLength={160}
                />
                <div className="flex justify-between mt-1">
                  <p className="text-xs text-gray-500">Apparaît sous le titre dans les résultats Google</p>
                  <p className={`text-xs ${(formData.meta_description?.length || 0) > 160 ? 'text-red-500' : 'text-gray-400'}`}>
                    {formData.meta_description?.length || 0}/160
                  </p>
                </div>
              </div>

              {/* Tags */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Tags / Mots-clés
                </label>
                <input
                  type="text"
                  value={(formData.tags || []).join(', ')}
                  onChange={(e) => {
                    const tagsArray = e.target.value.split(',').map(t => t.trim()).filter(Boolean)
                    setFormData({ ...formData, tags: tagsArray })
                  }}
                  placeholder="smartphone, téléphone, mobile, samsung (séparés par des virgules)"
                  className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent"
                />
                <p className="text-xs text-gray-500 mt-1">Séparez les mots-clés par des virgules</p>
                {formData.tags && formData.tags.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    {formData.tags.map((tag, idx) => (
                      <span key={idx} className="inline-flex items-center gap-1 px-2 py-1 bg-purple-100 text-purple-700 rounded-lg text-xs">
                        #{tag}
                        <button
                          type="button"
                          onClick={() => setFormData({ ...formData, tags: formData.tags?.filter((_, i) => i !== idx) })}
                          className="hover:text-purple-900"
                        >
                          <X size={12} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* SEO Preview */}
              <div className="bg-white border border-gray-200 rounded-xl p-4">
                <p className="text-xs text-gray-500 mb-3 font-medium">Aperçu Google</p>
                <div className="space-y-1">
                  <p className="text-blue-700 text-lg hover:underline cursor-pointer truncate">
                    {formData.meta_title || formData.name || 'Titre du produit'} | BuyMore
                  </p>
                  <p className="text-green-700 text-sm">
                    buymore.ml › produits › {formData.slug || 'nom-du-produit'}
                  </p>
                  <p className="text-gray-600 text-sm line-clamp-2">
                    {formData.meta_description || formData.description?.slice(0, 160) || 'Description du produit qui apparaîtra dans les résultats de recherche Google...'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Variants Tab */}
          {activeTab === 'variants' && (
            <div className="space-y-6">
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
                <p className="text-sm text-blue-800">
                  <strong>Variantes :</strong> Ajoutez des options comme les tailles (XS, S, M, L, XL), 
                  les quantités (100g, 500g, 1kg), ou les dimensions. Chaque variante peut avoir son propre stock et modificateur de prix.
                </p>
              </div>

              <div className="space-y-4">
                {formData.variants.map((variant, index) => (
                  <div key={index} className="bg-gray-50 rounded-xl p-4 border border-gray-200">
                    <div className="flex items-center justify-between mb-4">
                      <span className="font-medium text-gray-700">Variante {index + 1}</span>
                      <button
                        onClick={() => removeVariant(index)}
                        className="text-red-500 hover:text-red-700 p-1"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-gray-600 mb-1">Type</label>
                        <select
                          value={variant.name}
                          onChange={(e) => updateVariant(index, 'name', e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-green-500"
                        >
                          <option value="">Sélectionner</option>
                          <option value="Taille">Taille</option>
                          <option value="Quantité">Quantité</option>
                          <option value="Couleur">Couleur</option>
                          <option value="Dimension">Dimension</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-600 mb-1">Valeur</label>
                        <input
                          type="text"
                          value={variant.value}
                          onChange={(e) => updateVariant(index, 'value', e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-green-500"
                          placeholder="Ex: XL, 500g"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-600 mb-1">Modif. Prix (FCFA)</label>
                        <input
                          type="number"
                          value={variant.price_modifier}
                          onChange={(e) => updateVariant(index, 'price_modifier', parseFloat(e.target.value) || 0)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-green-500"
                          placeholder="+500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-600 mb-1">Stock</label>
                        <input
                          type="number"
                          value={variant.stock}
                          onChange={(e) => updateVariant(index, 'stock', parseInt(e.target.value) || 0)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-green-500"
                          placeholder="50"
                          min="0"
                        />
                      </div>
                    </div>
                  </div>
                ))}

                <button
                  onClick={addVariant}
                  className="w-full py-3 border-2 border-dashed border-gray-300 rounded-xl text-gray-600 hover:border-green-500 hover:text-green-600 transition-colors flex items-center justify-center gap-2"
                >
                  <Plus size={20} />
                  Ajouter une variante
                </button>
              </div>

              {/* Exemples de variantes */}
              <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
                <h4 className="font-medium text-gray-700 mb-3">Exemples de variantes :</h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                  <div className="bg-white p-3 rounded-lg border">
                    <p className="font-medium text-gray-800">Vêtements</p>
                    <p className="text-gray-500">Taille: XS, S, M, L, XL</p>
                  </div>
                  <div className="bg-white p-3 rounded-lg border">
                    <p className="font-medium text-gray-800">Alimentaire</p>
                    <p className="text-gray-500">Quantité: 100g, 500g, 1kg</p>
                  </div>
                  <div className="bg-white p-3 rounded-lg border">
                    <p className="font-medium text-gray-800">Meubles</p>
                    <p className="text-gray-500">Dimension: Petit, Moyen, Grand</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Images Tab */}
          {activeTab === 'images' && (
            <div className="space-y-6">
              <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4">
                <p className="text-sm text-yellow-800">
                  <strong>Conseil :</strong> Ajoutez au minimum 5 images de qualité pour valoriser votre produit. 
                  Les images doivent être claires et montrer le produit sous différents angles.
                </p>
              </div>

              {/* Upload Zone */}
              <div className="border-2 border-dashed border-gray-300 rounded-xl p-8 text-center hover:border-green-500 transition-colors">
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleImageUpload}
                  className="hidden"
                  id="image-upload"
                />
                <label htmlFor="image-upload" className="cursor-pointer">
                  <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-4">
                    <Upload className="w-8 h-8 text-gray-400" />
                  </div>
                  <p className="text-gray-700 font-medium">Cliquez pour ajouter des images</p>
                  <p className="text-gray-500 text-sm mt-1">ou glissez-déposez vos fichiers ici</p>
                  <p className="text-gray-400 text-xs mt-2">PNG, JPG, GIF jusqu'à 10MB</p>
                </label>
              </div>

              {/* Image Previews */}
              {imagePreview.length > 0 && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {imagePreview.map((src, index) => (
                    <div key={`img-${index}-${src.slice(-20)}`} className="relative group aspect-square rounded-xl overflow-hidden bg-gray-100">
                      <img
                        src={src}
                        alt={`Preview ${index + 1}`}
                        className="w-full h-full object-cover"
                        onError={(e) => { (e.target as HTMLImageElement).src = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect fill="%23f3f4f6" width="100" height="100"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="%239ca3af" font-size="12">Image</text></svg>' }}
                      />
                      {/* Overlay avec boutons au hover */}
                      <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2">
                        {index !== 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault()
                              e.stopPropagation()
                              setAsMainImage(index)
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-500 text-white text-xs font-medium flex items-center gap-1 hover:bg-emerald-600 transition-colors"
                            title="Définir comme image principale"
                          >
                            <Check size={14} />
                            Principale
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault()
                            e.stopPropagation()
                            removeImage(index)
                          }}
                          className="w-10 h-10 rounded-full bg-red-500 text-white flex items-center justify-center hover:bg-red-600 transition-colors"
                          title="Supprimer cette image"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                      {index === 0 && (
                        <div className="absolute top-2 left-2 bg-emerald-500 text-white text-xs px-2 py-1 rounded-full font-medium shadow-lg">
                          ⭐ Principale
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-200 bg-gray-50 flex items-center justify-between">
          <div className="text-sm text-gray-500">
            {activeTab === 'general' && 'Étape 1/5 - Informations générales'}
            {activeTab === 'features' && 'Étape 2/5 - Caractéristiques'}
            {activeTab === 'variants' && 'Étape 3/5 - Variantes et stock'}
            {activeTab === 'images' && 'Étape 4/5 - Images du produit'}
            {activeTab === 'seo' && 'Étape 5/5 - Référencement SEO'}
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-6 py-2.5 border border-gray-300 rounded-xl text-gray-700 hover:bg-gray-100 transition-colors font-medium"
              disabled={isLoading}
            >
              Annuler
            </button>
            <button
              onClick={handleSubmit}
              disabled={isLoading}
              className="flex items-center gap-2 px-6 py-2.5 bg-green-600 text-white rounded-xl hover:bg-green-700 transition-colors font-medium disabled:opacity-50"
            >
              {isLoading ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent"></div>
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
      </div>
    </div>
  )
}

export default ProductFormModal
