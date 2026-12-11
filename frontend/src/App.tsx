import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { LanguageProvider } from './contexts/LanguageContext'
import { ThemeProvider } from './contexts/ThemeContext'
import { ToastProvider } from './contexts/ToastContext'
import { ProtectedRoute } from './components/ProtectedRoute'
import {
  AccessDenied,
  AppShell,
  AuthLayout,
  PublicLayout,
  ScrollToTop,
} from './components/Layouts'
import { PublicHome } from './pages/PublicHome'
import { LoginPage, RegisterPage } from './pages/AuthPages'
import { MemberDashboard } from './pages/MemberDashboard'
import { NotificationsPage } from './pages/NotificationsPage'
import { ProfilePage } from './pages/ProfilePage'
import { AdminOverview } from './pages/admin/AdminOverview'
import { AdminMembers } from './pages/admin/AdminMembers'
import { AdminPayments } from './pages/admin/AdminPayments'
import { AdminExpenses } from './pages/admin/AdminExpenses'
import { AdminFunds } from './pages/admin/AdminFunds'
import { AdminEvents } from './pages/admin/AdminEvents'
import { AdminReports } from './pages/admin/AdminReports'
import { AdminAudit } from './pages/admin/AdminAudit'

function DashboardRedirect() {
  const { user } = useAuth()
  return <Navigate to={user?.role === 'member' ? '/member' : '/admin'} replace />
}

function NotFound() {
  return (
    <div className="flex min-h-[55vh] flex-col items-center justify-center px-4 text-center">
      <p className="font-display text-7xl font-semibold text-maroon-200">404</p>
      <h1 className="mt-3 font-display text-2xl font-semibold text-maroon-900">
        Page not found
      </h1>
      <p className="mt-2 text-sm text-stone-500">
        The page you are looking for does not exist.
      </p>
      <a
        href="/"
        className="mt-6 rounded-xl bg-maroon-700 px-5 py-2.5 text-sm font-bold text-white"
      >
        Go home
      </a>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <LanguageProvider>
          <AuthProvider>
            <ToastProvider>
              <ScrollToTop />
              <Routes>
                <Route element={<PublicLayout />}>
                  <Route path="/" element={<PublicHome />} />
                  <Route path="*" element={<NotFound />} />
                </Route>

                <Route element={<AuthLayout />}>
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />
                </Route>

                <Route element={<ProtectedRoute />}>
                  <Route element={<AppShell />}>
                    <Route path="/dashboard" element={<DashboardRedirect />} />
                    <Route path="/notifications" element={<NotificationsPage />} />
                    <Route path="/profile" element={<ProfilePage />} />

                    <Route
                      element={<ProtectedRoute roles={['member', 'admin', 'treasurer']} />}
                    >
                      <Route path="/member" element={<MemberDashboard />} />
                    </Route>

                    <Route
                      element={<ProtectedRoute roles={['admin', 'treasurer']} />}
                    >
                      <Route path="/admin" element={<AdminOverview />} />
                      <Route path="/admin/payments" element={<AdminPayments />} />
                      <Route path="/admin/funds" element={<AdminFunds />} />
                      <Route path="/admin/members" element={<AdminMembers />} />
                      <Route path="/admin/expenses" element={<AdminExpenses />} />
                      <Route path="/admin/events" element={<AdminEvents />} />
                      <Route path="/admin/reports" element={<AdminReports />} />
                      <Route path="/access-denied" element={<AccessDenied />} />
                    </Route>

                    <Route element={<ProtectedRoute roles={['admin']} />}>
                      <Route path="/admin/audit" element={<AdminAudit />} />
                    </Route>
                  </Route>
                </Route>
              </Routes>
            </ToastProvider>
          </AuthProvider>
        </LanguageProvider>
      </ThemeProvider>
    </BrowserRouter>
  )
}
