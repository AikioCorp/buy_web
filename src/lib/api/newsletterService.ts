import { apiClient } from './apiClient'

export interface NewsletterSubscriber {
  id: string | number
  email: string
  source?: string | null
  is_active?: boolean
  created_at?: string
  subscribed_at?: string
}

export interface NewsletterSubscribeResponse {
  message?: string
  already_subscribed?: boolean
  alreadySubscribed?: boolean
  subscriber?: NewsletterSubscriber
}

export class NewsletterRequestError extends Error {
  status: number

  constructor(message: string, status: number = 0) {
    super(message)
    this.name = 'NewsletterRequestError'
    this.status = status
  }
}

export interface NewsletterListParams {
  export?: boolean
  search?: string
  page?: number
  pageSize?: number
}

export interface NewsletterListResponse {
  count: number
  page: number
  pageSize: number
  hasMore: boolean
  results: NewsletterSubscriber[]
}

const DEFAULT_PAGE_SIZE = 50
const MAX_EXPORT_PAGES = 200

class NewsletterService {
  async subscribe(email: string, source: string = 'homepage'): Promise<NewsletterSubscribeResponse> {
    const cleanSource = (source || 'homepage').trim().slice(0, 100) || 'homepage'
    const response = await apiClient.post<any>('/api/newsletter/subscribe', {
      email: email.trim().toLowerCase(),
      source: cleanSource,
    })

    if (response.error) {
      throw new NewsletterRequestError(response.error, response.status)
    }

    const payload = response.data?.data ?? response.data ?? {}
    return {
      message: payload.message,
      already_subscribed: Boolean(payload.already_subscribed ?? payload.alreadySubscribed),
      alreadySubscribed: Boolean(payload.alreadySubscribed ?? payload.already_subscribed),
      subscriber: payload.subscriber,
    }
  }

  async getSubscribers(params: NewsletterListParams | string = {}): Promise<NewsletterListResponse> {
    const normalized: NewsletterListParams =
      typeof params === 'string' ? { search: params } : params

    const page = Math.max(1, normalized.page ?? 1)
    const pageSize = Math.max(1, normalized.pageSize ?? DEFAULT_PAGE_SIZE)
    const searchParams = new URLSearchParams()
    searchParams.set('page', String(page))
    searchParams.set('page_size', String(pageSize))
    if (normalized.export) searchParams.set('export', 'true')
    if (normalized.search && normalized.search.trim()) {
      searchParams.set('search', normalized.search.trim())
    }

    const response = await apiClient.get<any>(`/api/admin/newsletter?${searchParams.toString()}`)

    if (response.error) {
      throw new Error(response.error)
    }

    const raw = response.data?.data ?? response.data
    if (Array.isArray(raw)) {
      return {
        count: raw.length,
        page,
        pageSize,
        hasMore: false,
        results: raw,
      }
    }

    const results: NewsletterSubscriber[] = Array.isArray(raw?.results)
      ? raw.results
      : Array.isArray(raw?.subscribers)
        ? raw.subscribers
        : []

    const count = typeof raw?.count === 'number' ? raw.count : results.length
    const hasMore =
      typeof raw?.next === 'string'
        ? raw.next.length > 0
        : page * pageSize < count && results.length > 0

    return {
      count,
      page,
      pageSize,
      hasMore,
      results,
    }
  }

  async getAllSubscribers(search?: string, pageSize: number = 100): Promise<NewsletterSubscriber[]> {
    const all: NewsletterSubscriber[] = []
    const seenIds = new Set<string>()
    let page = 1

    while (page <= MAX_EXPORT_PAGES) {
      const res = await this.getSubscribers({ search, page, pageSize, export: true })
      if (res.results.length === 0) break

      let addedThisPage = 0
      for (const item of res.results) {
        const key = String(item.id ?? item.email)
        if (!seenIds.has(key)) {
          seenIds.add(key)
          all.push(item)
          addedThisPage += 1
        }
      }

      if (all.length >= res.count || !res.hasMore || addedThisPage === 0) {
        break
      }
      page += 1
    }

    return all
  }

  async deleteSubscriber(id: string | number): Promise<void> {
    const response = await apiClient.delete(`/api/admin/newsletter/${id}`)
    if (response.error) {
      throw new Error(response.error)
    }
  }
}

export const newsletterService = new NewsletterService()
