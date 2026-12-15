import { afterEach, beforeEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'

beforeEach(() => {
  // Fail closed: no real network, including the default remote API.
  vi.stubGlobal('fetch', vi.fn(() => { throw new Error('Réseau interdit dans les tests') }))
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })
