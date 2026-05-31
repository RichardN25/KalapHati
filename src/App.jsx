import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { GroupsProvider } from './context/GroupsContext'
import { BillsProvider } from './context/BillsContext'
import ProtectedRoute from './components/ProtectedRoute'
import AppLayout from './components/layout/AppLayout'
import ScrollToTop from './components/layout/ScrollToTop'
import LoginPage from './pages/auth/LoginPage'
import DashboardPage from './pages/dashboard/DashboardPage'
import GroupsPage from './pages/groups/GroupsPage'
import GroupDetailPage from './pages/groups/GroupDetailPage'
import BillsPage from './pages/bills/BillsPage'
import JoinPage from './pages/groups/JoinPage'

/**
 * Route structure:
 *  /login                → LoginPage (public)
 *  /dashboard            → DashboardPage  (protected)
 *  /groups               → GroupsPage     (protected)
 *  /groups/:groupId      → GroupDetailPage (protected)
 *  /bills                → BillsPage      (protected, Phase 3)
 *  /join/:code           → auto-join route (Phase 5)
 *  *                     → redirect to /dashboard
 */
export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <AuthProvider>
        <GroupsProvider>
          <BillsProvider>
            <Routes>
              {/* Public */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/join/:code" element={<JoinPage />} />

              {/* Protected — wrapped in AppLayout */}
              <Route
                element={
                  <ProtectedRoute>
                    <AppLayout />
                  </ProtectedRoute>
                }
              >
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/groups" element={<GroupsPage />} />
                <Route path="/groups/:groupId" element={<GroupDetailPage />} />
                <Route path="/bills" element={<BillsPage />} />
              </Route>

              {/* Catch-all */}
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </BillsProvider>
        </GroupsProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
