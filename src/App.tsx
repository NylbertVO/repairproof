import { MotionConfig } from 'framer-motion';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { AppProvider } from './context/AppContext';
import { AuthProvider } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import { BillingPage } from './pages/BillingPage';
import { BookDropOffPage } from './pages/BookDropOffPage';
import { BookingsPage } from './pages/BookingsPage';
import { CustomerDashboardPage } from './pages/CustomerDashboardPage';
import { CustomerLoginPage } from './pages/CustomerLoginPage';
import { CustomerProfilePage } from './pages/CustomerProfilePage';
import { CustomersPage } from './pages/CustomersPage';
import { DashboardPage } from './pages/DashboardPage';
import { DayBookPage } from './pages/DayBookPage';
import { InventoryPage } from './pages/InventoryPage';
import { JobDetailPage } from './pages/JobDetailPage';
import { JobsListPage } from './pages/JobsListPage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { NewJobPage } from './pages/NewJobPage';
import { RemindersPage } from './pages/RemindersPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { ShopsFinderPage } from './pages/ShopsFinderPage';
import { SignupPage } from './pages/SignupPage';
import { SuperAdminPage } from './pages/SuperAdminPage';
import { SuppliersPage } from './pages/SuppliersPage';
import { SupportPage } from './pages/SupportPage';
import { TechniciansPage } from './pages/TechniciansPage';
import { TrackingPortalPage } from './pages/TrackingPortalPage';

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <div className="overflow-x-clip min-h-screen">
        <ToastProvider>
          <AuthProvider>
            <AppProvider>
              <BrowserRouter>
                <Routes>
                  <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/signup" element={<SignupPage />} />

              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <DashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/jobs"
                element={
                  <ProtectedRoute>
                    <JobsListPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/inventory"
                element={
                  <ProtectedRoute>
                    <InventoryPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/daybook"
                element={
                  <ProtectedRoute allowedRoles={['owner']}>
                    <DayBookPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/suppliers"
                element={
                  <ProtectedRoute allowedRoles={['owner']}>
                    <SuppliersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/reminders"
                element={
                  <ProtectedRoute allowedRoles={['owner']}>
                    <RemindersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/bookings"
                element={
                  <ProtectedRoute allowedRoles={['owner']}>
                    <BookingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/jobs/new"
                element={
                  <ProtectedRoute>
                    <NewJobPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/jobs/:id"
                element={
                  <ProtectedRoute>
                    <JobDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/customers"
                element={
                  <ProtectedRoute>
                    <CustomersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/customers/:id"
                element={
                  <ProtectedRoute>
                    <CustomerProfilePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/technicians"
                element={
                  <ProtectedRoute allowedRoles={['owner']}>
                    <TechniciansPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/reports"
                element={
                  <ProtectedRoute allowedRoles={['owner']}>
                    <ReportsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/settings"
                element={
                  <ProtectedRoute allowedRoles={['owner']}>
                    <SettingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/billing"
                element={
                  <ProtectedRoute allowedRoles={['owner']}>
                    <BillingPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/support"
                element={
                  <ProtectedRoute>
                    <SupportPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/super-admin"
                element={
                  <ProtectedRoute requirePlatformAdmin>
                    <SuperAdminPage />
                  </ProtectedRoute>
                }
              />

              <Route path="/shops" element={<ShopsFinderPage />} />
              <Route path="/shops/:shopId/book" element={<BookDropOffPage />} />
              <Route path="/customer/login" element={<CustomerLoginPage />} />
              <Route path="/customer/dashboard" element={<CustomerDashboardPage />} />
              <Route path="/track/:token" element={<TrackingPortalPage />} />

              <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </BrowserRouter>
            </AppProvider>
          </AuthProvider>
        </ToastProvider>
      </div>
    </MotionConfig>
  );
}
