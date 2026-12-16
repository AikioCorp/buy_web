/**
 * Lightweight optional PostHog integration (US Cloud + /ingest relay in production).
 * Activates only when VITE_POSTHOG_KEY is configured.
 * Never throws or blocks rendering when unconfigured.
 */

function getPostHogKey(): string {
  return (import.meta.env.VITE_POSTHOG_KEY || '').trim()
}

function getPostHogHost(): string {
  const defaultHost = import.meta.env.PROD ? '/ingest' : 'https://us.i.posthog.com'
  return (import.meta.env.VITE_POSTHOG_HOST || defaultHost)
    .trim()
    .replace(/\/+$/, '')
}

function getPostHogUiHost(): string {
  return (import.meta.env.VITE_POSTHOG_UI_HOST || 'https://us.posthog.com')
    .trim()
    .replace(/\/+$/, '')
}

export function resolvePostHogScriptSrc(host: string): string {
  const normalized = host.trim().replace(/\/+$/, '')
  if (normalized.includes('.i.posthog.com')) {
    return `${normalized.replace('.i.posthog.com', '-assets.i.posthog.com')}/static/array.js`
  }
  return `${normalized}/static/array.js`
}

export function buildPostHogPersonProperties(
  user: {
    id?: string | number
    email?: string | null
    username?: string | null
    first_name?: string | null
    last_name?: string | null
    role?: string | null
    is_seller?: boolean
    is_staff?: boolean
    is_superuser?: boolean
  } | null | undefined,
  roleOverride?: string | null,
): Record<string, unknown> {
  if (!user) return {}
  const email = typeof user.email === 'string' && user.email && !user.email.includes('@phone.buymore.ml')
    ? user.email
    : undefined
  const name = [user.first_name, user.last_name].filter(Boolean).join(' ').trim() || undefined
  const props: Record<string, unknown> = {
    role: roleOverride || user.role || 'client',
    is_seller: Boolean(user.is_seller),
    is_staff: Boolean(user.is_staff),
    is_superuser: Boolean(user.is_superuser),
  }
  if (email) props.email = email
  if (user.username) props.username = user.username
  if (name) props.name = name
  return props
}

interface PostHogLike {
  init?: (key: string, config?: Record<string, unknown>) => void
  capture?: (event: string, properties?: Record<string, unknown>) => void
  identify?: (distinctId: string, properties?: Record<string, unknown>) => void
  reset?: () => void
  __SV?: number
  _i?: unknown[]
  people?: Record<string, unknown>
}

declare global {
  interface Window {
    posthog?: PostHogLike
  }
}

let initialized = false

export function isPostHogEnabled(): boolean {
  return getPostHogKey().length > 0
}

export function initPostHog(): boolean {
  const key = getPostHogKey()
  if (initialized || !key || typeof window === 'undefined' || typeof document === 'undefined') {
    return initialized
  }

  try {
    const host = getPostHogHost()
    const uiHost = getPostHogUiHost()
    const w = window as unknown as Record<string, any>
    const d = document

    if (!w.posthog || !w.posthog.__SV) {
      const ph: any = (w.posthog = w.posthog || [])
      if (!ph.__SV) {
        ph._i = ph._i || []
        ph.init = function (token: string, config?: Record<string, unknown>, name?: string) {
          const target = name && name !== 'posthog' ? (ph[name] = []) : ph
          target.people = target.people || []
          const methods = [
            'capture',
            'identify',
            'alias',
            'people.set',
            'people.set_once',
            'reset',
            'register',
            'unregister',
            'opt_in_capturing',
            'opt_out_capturing',
          ]
          for (const method of methods) {
            const parts = method.split('.')
            if (parts.length === 2) {
              target[parts[0]] = target[parts[0]] || []
              target[parts[0]][parts[1]] = function (...args: unknown[]) {
                target.push([method, ...args])
              }
            } else {
              target[method] = function (...args: unknown[]) {
                target.push([method, ...args])
              }
            }
          }
          ph._i.push([token, config, name])
        }
        ph.__SV = 1

        const script = d.createElement('script')
        script.type = 'text/javascript'
        script.async = true
        script.crossOrigin = 'anonymous'
        script.src = resolvePostHogScriptSrc(host)
        const firstScript = d.getElementsByTagName('script')[0]
        if (firstScript?.parentNode) {
          firstScript.parentNode.insertBefore(script, firstScript)
        } else {
          d.head.appendChild(script)
        }
      }
    }

    window.posthog?.init?.(key, {
      api_host: host,
      ui_host: uiHost,
      capture_pageview: false,
      capture_pageleave: true,
      person_profiles: 'identified_only',
    })

    initialized = true
    return true
  } catch {
    return false
  }
}

export function capturePostHogPageView(path?: string): void {
  if (!isPostHogEnabled() || typeof window === 'undefined') return
  if (!initialized) initPostHog()
  try {
    window.posthog?.capture?.('$pageview', {
      $current_url: window.location.href,
      path: path || window.location.pathname + window.location.search,
    })
  } catch {
    // Non-blocking
  }
}

export function capturePostHogEvent(
  eventName: string,
  properties?: Record<string, unknown>
): void {
  if (!isPostHogEnabled() || typeof window === 'undefined') return
  if (!initialized) initPostHog()
  try {
    window.posthog?.capture?.(eventName, properties)
  } catch {
    // Non-blocking
  }
}

export function identifyPostHogUser(
  distinctId: string,
  properties?: Record<string, unknown>
): void {
  if (!isPostHogEnabled() || !distinctId || typeof window === 'undefined') return
  if (!initialized) initPostHog()
  try {
    window.posthog?.identify?.(distinctId, properties)
  } catch {
    // Non-blocking
  }
}

export function resetPostHog(): void {
  if (!isPostHogEnabled() || typeof window === 'undefined') return
  try {
    window.posthog?.reset?.()
  } catch {
    // Non-blocking
  }
}

/** @internal Used by tests to reset initialization flag between cases */
export function __resetPostHogInitForTests(): void {
  initialized = false
}
