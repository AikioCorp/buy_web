import { apiClient } from './apiClient'

export interface UserData {
  id: string  // UUID from Supabase
  username: string
  email: string
  first_name?: string
  last_name?: string
  phone?: string
  is_seller: boolean
  is_superuser: boolean
  is_staff: boolean
  is_active: boolean
  date_joined: string
  last_login?: string
  role?: 'client' | 'vendor' | 'admin' | 'super_admin'
  permissions?: string[]
}

export type UserRoleFilter = 'client' | 'vendor' | 'admin' | 'super_admin'

export interface UserCounts {
  total: number
  active: number
  suspended: number
  clients: number
  vendors: number
  admins: number
  super_admins: number
}

export interface UsersListParams {
  page?: number
  pageSize?: number
  search?: string
  role?: UserRoleFilter
  isActive?: boolean
}

export interface UsersListResponse {
  count: number
  next: string | null
  previous: string | null
  results: UserData[]
  counts?: UserCounts
}

export interface CreateUserData {
  username: string
  email: string
  password: string
  first_name?: string
  last_name?: string
  phone?: string
  is_seller?: boolean
  is_staff?: boolean
  is_superuser?: boolean
  is_active?: boolean
}

class UsersService {
  async createUser(data: CreateUserData) {
    const response = await apiClient.post<UserData>('/api/admin/users/', data)
    if (response.error) {
      throw new Error(response.error)
    }
    return {
      data: response.data,
      status: response.status,
    }
  }

  async getAllUsers(
    pageOrParams: number | UsersListParams = 1,
    pageSize: number = 20
  ) {
    const params: UsersListParams = typeof pageOrParams === 'number'
      ? { page: pageOrParams, pageSize }
      : pageOrParams

    const query = new URLSearchParams()
    query.set('page', String(params.page ?? 1))
    query.set('page_size', String(params.pageSize ?? 20))
    if (params.search && params.search.trim()) {
      query.set('search', params.search.trim())
    }
    if (params.role) {
      query.set('role', params.role)
    }
    if (typeof params.isActive === 'boolean') {
      query.set('is_active', String(params.isActive))
    }

    const response = await apiClient.get<UsersListResponse>(
      `/api/admin/users/?${query.toString()}`
    )
    if (response.error) {
      throw new Error(response.error)
    }
    return {
      data: response.data,
      status: response.status,
    }
  }

  async getUserById(userId: string) {
    const response = await apiClient.get<UserData>(`/api/admin/users/${userId}/`)
    if (response.error) {
      throw new Error(response.error)
    }
    return {
      data: response.data,
      status: response.status,
    }
  }

  async updateUser(userId: string, data: Partial<UserData>) {
    const response = await apiClient.patch<UserData>(`/api/admin/users/${userId}/`, data)
    if (response.error) {
      throw new Error(response.error)
    }
    return {
      data: response.data,
      status: response.status,
    }
  }

  async deleteUser(userId: string) {
    const response = await apiClient.delete(`/api/admin/users/${userId}/`)
    if (response.error) {
      throw new Error(response.error)
    }
    return {
      status: response.status,
    }
  }

  async searchUsers(query: string, page: number = 1, _pageSize: number = 20) {
    const response = await apiClient.get<UsersListResponse>(
      `/api/admin/users/?search=${encodeURIComponent(query)}&page=${page}`
    )
    if (response.error) {
      throw new Error(response.error)
    }
    return {
      data: response.data,
      status: response.status,
    }
  }

  /**
   * Activer/Désactiver un utilisateur (toggle)
   */
  async toggleActive(userId: string) {
    const response = await apiClient.post<{ is_active: boolean }>(`/api/admin/users/${userId}/toggle_active/`)
    if (response.error) {
      throw new Error(response.error)
    }
    return {
      data: response.data,
      status: response.status,
    }
  }

  /**
   * Réinitialiser le mot de passe d'un utilisateur
   */
  async resetPassword(userId: string, newPassword: string) {
    const response = await apiClient.post<{ detail: string }>(`/api/admin/users/${userId}/reset_password/`, {
      new_password: newPassword
    })
    if (response.error) {
      throw new Error(response.error)
    }
    return {
      data: response.data,
      status: response.status,
    }
  }

  /**
   * Envoyer un lien de réinitialisation de mot de passe par email
   */
  async sendPasswordResetLink(userId: string) {
    const response = await apiClient.post<{ detail: string }>(`/api/admin/users/${userId}/send_reset_link/`, {})
    if (response.error) {
      throw new Error(response.error)
    }
    return {
      data: response.data,
      status: response.status,
    }
  }
}

export const usersService = new UsersService()
