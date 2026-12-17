/** Shared by navigation and the direct URL guard. Entries are alternatives. */
export const ADMIN_PAGE_PERMISSIONS: Record<string, string[]> = {
  users: ['users_view'], shops: ['shops_view'], businesses: ['shops_view'], restaurants: ['shops_view'],
  products: ['products_view'], orders: ['orders_view'], categories: ['categories_view'], 'shop-requests': ['shops_view'],
  homepage: ['homepage_view'], 'flash-sales': ['flashsales_view'], coupons: ['coupons_view'],
  moderation: ['moderation_view'], reviews: ['reviews_view'], messages: ['messages_view'], notifications: ['notifications_view'],
  sms: ['sms_view', 'sms_send', 'sms_settings'], newsletter: ['newsletter_view'], revenue: ['revenue_view'],
  analytics: ['analytics_view', 'statistics_view', 'analytics_posthog_view'], reports: ['reports_view'],
  audit: ['audit_view'],
  permissions: ['super_admin_only'], settings: ['super_admin_only'], performance: ['super_admin_only'],
}
export function adminPagePermissions(path: string): string[] {
  const section = path.replace(/^\/(?:superadmin|admin)\/?/, '').split('/')[0]
  if (!section || section === 'profile') return []
  return ADMIN_PAGE_PERMISSIONS[section] || ['super_admin_only']
}
