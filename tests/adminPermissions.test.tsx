import { beforeEach, expect, test, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AdminPermissionOutlet } from '../src/components/AdminPermissionOutlet'
import { ADMIN_PAGE_PERMISSIONS } from '../src/config/adminPagePermissions'
import { ADMIN_PERMISSION_GROUPS } from '../src/config/adminPermissionCatalog'
import { useAuthStore } from '../src/stores/authStore'
import AdminSidebar from '../src/components/dashboard/admin/AdminDashboardSidebar'

const pageLoaded = vi.fn()
function Child() { pageLoaded(); return <p>Page protégée chargée</p> }
function login(permissions: string[], role: 'admin' | 'super_admin' = 'admin') { useAuthStore.setState({ role, user: { id: 1, permissions } as any, isLoading: false }) }
function show(section: string) { return render(<MemoryRouter initialEntries={[`/admin/${section}`]}><Routes><Route element={<AdminPermissionOutlet />}><Route path="/admin/:section" element={<Child />} /></Route></Routes></MemoryRouter>) }
beforeEach(() => { pageLoaded.mockClear(); login([]) })

test.each(Object.entries(ADMIN_PAGE_PERMISSIONS))('URL directe /admin/%s refusée sans droit', section => {
  show(section)
  expect(screen.getByRole('alert')).toBeTruthy()
  expect(pageLoaded).not.toHaveBeenCalled()
})
test.each(Object.entries(ADMIN_PAGE_PERMISSIONS).filter(([key]) => key !== 'permissions'))('URL directe /admin/%s autorisée avec un droit attribué', (section, permissions) => {
  login([permissions[0]])
  show(section)
  expect(screen.getByText('Page protégée chargée')).toBeTruthy()
})
test('le Super Admin conserve tous les accès sans attribution explicite', () => {
  login([], 'super_admin'); show('permissions')
  expect(screen.getByText('Page protégée chargée')).toBeTruthy()
})
test('le menu admin masque les pages non attribuées, dont SMS et Newsletter', () => {
  const { container } = render(<MemoryRouter><AdminSidebar isOpen /></MemoryRouter>)
  expect(container.querySelector('a[href="/admin/sms"]')).toBeNull()
  expect(container.querySelector('a[href="/admin/newsletter"]')).toBeNull()
  expect(container.querySelector('a[href="/admin/homepage"]')).toBeNull()
  expect(container.querySelector('a[href="/admin/profile"]')).toBeTruthy()
})
test('sms_view rend le menu SMS visible sans dévoiler les autres fonctions', () => {
  login(['sms_view'])
  const { container } = render(<MemoryRouter><AdminSidebar isOpen /></MemoryRouter>)
  expect(container.querySelector('a[href="/admin/sms"]')).toBeTruthy()
  expect(container.querySelector('a[href="/admin/users"]')).toBeNull()
})
test('chaque droit de page est présent dans le catalogue attribuable', () => {
  const ids = new Set(Object.values(ADMIN_PERMISSION_GROUPS).flat().map(item => item.id))
  for (const permissions of Object.values(ADMIN_PAGE_PERMISSIONS)) for (const permission of permissions) if (permission !== 'super_admin_only') expect(ids.has(permission as any)).toBe(true)
})
