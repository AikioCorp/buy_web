import { AdminPermissionOutlet } from './components/AdminPermissionOutlet'
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom'
import { Suspense, lazy, useEffect } from 'react'
import { ScrollToTop } from './components/ScrollToTop'
import { BackToTop } from './components/BackToTop'
import { ToastProvider } from './components/Toast'
import { ConfirmProvider } from './components/ConfirmModal'
import { Layout } from './components/Layout'
import { AuthLayout } from './components/AuthLayout'
import { ProtectedRoute } from './components/ProtectedRoute'
import { ProtectedRouteByRole } from './components/ProtectedRouteByRole'
import { DashboardWelcomePopup } from './components/DashboardWelcomePopup'
import { useAuthTracking, usePageTracking } from './hooks/useAnalytics'
import { HomePage } from './pages/HomePage'

function AnalyticsTracker() {
  usePageTracking()
  useAuthTracking()
  return null
}
import { ShopsPage } from './pages/ShopsPage'
import { ShopDetailPage } from './pages/ShopDetailPage'
import { ProductDetailPage } from './pages/ProductDetailPage'
import { CartPage } from './pages/CartPage'
import { LoginPage } from './pages/LoginPage'
import { RegisterPage } from './pages/RegisterPage'
import { CategoriesPage } from './pages/CategoriesPage'
import { ProductsPage as PublicProductsPage } from './pages/ProductsPage'
import { DealsPage } from './pages/DealsPage'
import { CheckoutPage } from './pages/CheckoutPage'
import { FavoritesPage as PublicFavoritesPage } from './pages/FavoritesPage'
import { AboutPage } from './pages/AboutPage'
import { ContactPage } from './pages/ContactPage'
import { FAQPage } from './pages/FAQPage'
import { TermsPage } from './pages/TermsPage'
import { PrivacyPolicyPage } from './pages/PrivacyPolicyPage'
import { DeleteAccountPage } from './pages/DeleteAccountPage'
import { AuthCallback } from './pages/AuthCallback'
import { AuthSuccess } from './pages/AuthSuccess'
import { ResetPasswordPage } from './pages/ResetPasswordPage'
import { ForgotPasswordPage } from './pages/ForgotPasswordPage'
import { PaymentStatusPage } from './pages/PaymentStatusPage'
import { PaymentSuccessPage } from './pages/PaymentSuccessPage'
import { PaymentCancelPage } from './pages/PaymentCancelPage'
import { PaymentIntouchPage } from './pages/PaymentIntouchPage'

// Lazy-loading des layouts & pages dashboard (réduit fortement le bundle JS initial sur mobile)
const DashboardLayout = lazy(() => import('./components/dashboard/DashboardLayout'))
const VendorDashboardPage = lazy(() => import('./pages/dashboard/VendorDashboardPage'))
const ProductsPage = lazy(() => import('./pages/dashboard/ProductsPage'))
const SettingsPage = lazy(() => import('./pages/dashboard/SettingsPage'))
const StorePage = lazy(() => import('./pages/dashboard/StorePage'))
const AnalyticsPage = lazy(() => import('./pages/dashboard/AnalyticsPage'))
const EarningsPage = lazy(() => import('./pages/dashboard/EarningsPage'))
const ShippingPage = lazy(() => import('./pages/dashboard/ShippingPage'))
const HelpPage = lazy(() => import('./pages/dashboard/HelpPage'))
const VendorOrdersPage = lazy(() => import('./pages/dashboard/VendorOrdersPage'))
const VendorCouponsPage = lazy(() => import('./pages/dashboard/VendorCouponsPage'))

const ClientDashboardLayout = lazy(() => import('./components/dashboard/client/ClientDashboardLayout'))
const ClientDashboardPage = lazy(() => import('./pages/dashboard/client/ClientDashboardPage'))
const ClientOrdersPage = lazy(() => import('./pages/dashboard/client/OrdersPage'))
const ClientProfilePage = lazy(() => import('./pages/dashboard/client/ProfilePage'))
const FavoritesPage = lazy(() => import('./pages/dashboard/client/FavoritesPage'))
const AddressesPage = lazy(() => import('./pages/dashboard/client/AddressesPage'))
const PaymentsPage = lazy(() => import('./pages/dashboard/client/PaymentsPage'))
const MessagesPage = lazy(() => import('./pages/dashboard/client/MessagesPage'))
const NotificationsPage = lazy(() => import('./pages/dashboard/client/NotificationsPage'))
const ClientSettingsPage = lazy(() => import('./pages/dashboard/client/SettingsPage'))
const ClientCouponsPage = lazy(() => import('./pages/dashboard/client/CouponsPage'))

const AdminDashboardLayout = lazy(() => import('./components/dashboard/admin/AdminDashboardLayout'))
const SuperAdminDashboardLayout = lazy(() => import('./components/dashboard/superadmin/SuperAdminDashboardLayout'))

const AdminDashboardPage = lazy(() => import('./pages/dashboard/admin/AdminDashboardPage'))
const SuperAdminDashboardPage = lazy(() => import('./pages/dashboard/admin/SuperAdminDashboardPage'))
const SuperAdminReportsPage = lazy(() => import('./pages/dashboard/admin/SuperAdminReportsPage'))
const AdminModerationPage = lazy(() => import('./pages/dashboard/admin/AdminModerationPage'))
const HomepageManagementPage = lazy(() => import('./pages/dashboard/admin/HomepageManagementPage'))
const FlashSalesManagementPage = lazy(() => import('./pages/dashboard/admin/FlashSalesManagementPage'))
const SuperAdminUsersPage = lazy(() => import('./pages/dashboard/admin/SuperAdminUsersPage'))
const SuperAdminShopsPage = lazy(() => import('./pages/dashboard/admin/SuperAdminShopsPage'))
const SuperAdminCategoriesPage = lazy(() => import('./pages/dashboard/admin/SuperAdminCategoriesPage'))
const SuperAdminProductsPage = lazy(() => import('./pages/dashboard/admin/SuperAdminProductsPage'))
const SuperAdminOrdersPage = lazy(() => import('./pages/dashboard/admin/SuperAdminOrdersPage'))
const SuperAdminRestaurantsPage = lazy(() => import('./pages/dashboard/admin/SuperAdminRestaurantsPage'))
const PermissionsManagementPage = lazy(() => import('./pages/dashboard/admin/PermissionsManagementPage'))
const SuperAdminAnalyticsPage = lazy(() => import('./pages/dashboard/admin/SuperAdminAnalyticsPage'))
const AdminProfilePage = lazy(() => import('./pages/dashboard/admin/AdminProfilePage'))
const AdminSmsPage = lazy(() => import('./pages/dashboard/admin/AdminSmsPage'))
const AdminReviewsPage = lazy(() => import('./pages/dashboard/admin/AdminReviewsPage'))
const AdminMessagesPage = lazy(() => import('./pages/dashboard/admin/AdminMessagesPage'))
const AdminNotificationsPage = lazy(() => import('./pages/dashboard/admin/AdminNotificationsPage'))
const SuperAdminShopRequestsPage = lazy(() => import('./pages/dashboard/admin/SuperAdminShopRequestsPage'))
const AdminRevenuePage = lazy(() => import('./pages/dashboard/admin/AdminRevenuePage'))
const SuperAdminCouponsPage = lazy(() => import('./pages/dashboard/admin/SuperAdminCouponsPage'))
const SuperAdminNewsletterPage = lazy(() => import('./pages/dashboard/admin/SuperAdminNewsletterPage'))
const AdminAuditLogPage = lazy(() => import('./pages/dashboard/admin/AdminAuditLogPage'))
import NotFoundPage from './pages/NotFoundPage'
import { useAuthStore } from './stores/authStore'

const RouteLoadingFallback = () => (
  <div className="flex items-center justify-center min-h-[50vh]">
    <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" aria-label="Chargement" />
  </div>
)

function App() {
  const { loadUser } = useAuthStore()
  useEffect(() => {
    loadUser()
  }, [loadUser])

  return (
    <ToastProvider>
      <ConfirmProvider>
        <div className="pb-20 md:pb-0"> {/* Padding-bottom pour la navbar mobile */}
          <Router>
            <AnalyticsTracker />
            <ScrollToTop />
            <BackToTop />
            <DashboardWelcomePopup />
            <Suspense fallback={<RouteLoadingFallback />}>
            <Routes>
              {/* Routes d'authentification sans navbar */}
              <Route element={<AuthLayout />}>
                <Route path="login" element={<LoginPage />} />
                <Route path="register" element={<RegisterPage />} />
                <Route path="forgot-password" element={<ForgotPasswordPage />} />
              </Route>

              {/* OAuth Callback Routes */}
              <Route path="/auth/callback" element={<AuthCallback />} />
              <Route path="/auth/success" element={<AuthSuccess />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />

              {/* Payment Routes */}
              <Route path="/payment/status" element={<PaymentStatusPage />} />
              <Route path="/payment/success" element={<PaymentSuccessPage />} />
              <Route path="/payment/cancel" element={<PaymentCancelPage />} />
              <Route path="/payment/intouch" element={<PaymentIntouchPage />} />

              {/* Routes principales avec navbar */}
              <Route path="/" element={<Layout />}>
                <Route index element={<HomePage />} />
                <Route path="shops" element={<ShopsPage />} />
                <Route path="shops/:id" element={<ShopDetailPage />} />
                <Route path="categories" element={<CategoriesPage />} />
                <Route path="products" element={<PublicProductsPage />} />
                <Route path="products/:id" element={<ProductDetailPage />} />
                <Route path="deals" element={<DealsPage />} />
                <Route path="cart" element={<CartPage />} />
                <Route path="checkout" element={<CheckoutPage />} />
                <Route path="favorites" element={<PublicFavoritesPage />} />
                <Route path="about" element={<AboutPage />} />
                <Route path="contact" element={<ContactPage />} />
                <Route path="faq" element={<FAQPage />} />
                <Route path="terms" element={<TermsPage />} />
                <Route path="privacy" element={<PrivacyPolicyPage />} />
                <Route path="delete-account" element={<DeleteAccountPage />} />
              </Route>

              {/* Routes du dashboard vendeur */}
              <Route path="/dashboard" element={
                <ProtectedRouteByRole allowedRoles={['vendor']}>
                  <DashboardLayout />
                </ProtectedRouteByRole>
              }>
                <Route index element={<VendorDashboardPage />} />
                <Route path="store" element={<StorePage />} />
                <Route path="products" element={<ProductsPage />} />
                <Route path="orders" element={<VendorOrdersPage />} />
                <Route path="analytics" element={<AnalyticsPage />} />
                <Route path="earnings" element={<EarningsPage />} />
                <Route path="shipping" element={<ShippingPage />} />
                <Route path="profile" element={<SettingsPage />} />
                <Route path="coupons" element={<VendorCouponsPage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="help" element={<HelpPage />} />
              </Route>

              {/* Routes du dashboard client */}
              <Route path="/client" element={
                <ProtectedRouteByRole allowedRoles={['client']}>
                  <ClientDashboardLayout />
                </ProtectedRouteByRole>
              }>
                <Route index element={<ClientDashboardPage />} />
                <Route path="orders" element={<ClientOrdersPage />} />
                <Route path="favorites" element={<FavoritesPage />} />
                <Route path="profile" element={<ClientProfilePage />} />
                <Route path="addresses" element={<AddressesPage />} />
                <Route path="payments" element={<PaymentsPage />} />
                <Route path="messages" element={<MessagesPage />} />
                <Route path="notifications" element={<NotificationsPage />} />
                <Route path="settings" element={<ClientSettingsPage />} />
                <Route path="coupons" element={<ClientCouponsPage />} />
              </Route>

              {/* Routes du dashboard admin - Utilise les pages SuperAdmin avec permissions */}
              <Route path="/admin" element={
                <ProtectedRouteByRole allowedRoles={['admin', 'super_admin']}>
                  <AdminDashboardLayout />
                </ProtectedRouteByRole>
              }>
                <Route element={<AdminPermissionOutlet />}>
                <Route index element={<AdminDashboardPage />} />
                <Route path="users" element={<SuperAdminUsersPage />} />
                <Route path="shops" element={<SuperAdminShopsPage />} />
                <Route path="businesses" element={<SuperAdminShopsPage />} />
                <Route path="products" element={<SuperAdminProductsPage />} />
                <Route path="orders" element={<SuperAdminOrdersPage />} />
                <Route path="categories" element={<SuperAdminCategoriesPage />} />
                <Route path="shop-requests" element={<SuperAdminShopRequestsPage />} />
                <Route path="reports" element={<SuperAdminReportsPage />} />
                <Route path="moderation" element={<AdminModerationPage />} />
                <Route path="reviews" element={<AdminReviewsPage />} />
                <Route path="messages" element={<AdminMessagesPage />} />
                <Route path="notifications" element={<AdminNotificationsPage />} />
                <Route path="analytics" element={<SuperAdminAnalyticsPage />} />
                <Route path="permissions" element={<PermissionsManagementPage />} />
                <Route path="profile" element={<AdminProfilePage />} />
                <Route path="sms" element={<AdminSmsPage />} />
                <Route path="homepage" element={<HomepageManagementPage />} />
                <Route path="flash-sales" element={<FlashSalesManagementPage />} />
                <Route path="revenue" element={<AdminRevenuePage />} />
                <Route path="coupons" element={<SuperAdminCouponsPage />} />
                <Route path="newsletter" element={<SuperAdminNewsletterPage />} />
                <Route path="audit" element={<AdminAuditLogPage />} />
                </Route>
              </Route>

              {/* Routes du dashboard super admin */}
              <Route path="/superadmin" element={
                <ProtectedRouteByRole allowedRoles={['super_admin']}>
                  <SuperAdminDashboardLayout />
                </ProtectedRouteByRole>
              }>
                <Route index element={<SuperAdminDashboardPage />} />
                <Route path="users" element={<SuperAdminUsersPage />} />
                <Route path="businesses" element={<SuperAdminShopsPage />} />
                <Route path="restaurants" element={<SuperAdminRestaurantsPage />} />
                <Route path="categories" element={<SuperAdminCategoriesPage />} />
                <Route path="products" element={<SuperAdminProductsPage />} />
                <Route path="orders" element={<SuperAdminOrdersPage />} />
                <Route path="shop-requests" element={<SuperAdminShopRequestsPage />} />
                <Route path="moderation" element={<AdminModerationPage />} />
                <Route path="reviews" element={<AdminReviewsPage />} />
                <Route path="messages" element={<AdminMessagesPage />} />
                <Route path="notifications" element={<AdminNotificationsPage />} />
                <Route path="analytics" element={<SuperAdminAnalyticsPage />} />
                <Route path="reports" element={<SuperAdminReportsPage />} />
                <Route path="permissions" element={<PermissionsManagementPage />} />
                <Route path="profile" element={<AdminProfilePage />} />
                <Route path="sms" element={<AdminSmsPage />} />
                <Route path="homepage" element={<HomepageManagementPage />} />
                <Route path="flash-sales" element={<FlashSalesManagementPage />} />
                <Route path="revenue" element={<AdminRevenuePage />} />
                <Route path="coupons" element={<SuperAdminCouponsPage />} />
                <Route path="newsletter" element={<SuperAdminNewsletterPage />} />
                <Route path="audit" element={<AdminAuditLogPage />} />
              </Route>

              {/* 404 - Catch all unmatched routes */}
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
            </Suspense>
          </Router>
        </div>
      </ConfirmProvider>
    </ToastProvider>
  )
}

export default App
