import { lazy, Suspense } from 'react'
import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import ByRole from './components/ByRole'
import RequireAuth from './components/RequireAuth'
import RoleGate from './components/RoleGate'
import AppShell from './components/shell/AppShell'
import { PageSkeleton } from './components/ui'
import LandingPage from './pages/LandingPage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import SettingsPage from './pages/SettingsPage'
import { DonorDonations, DonorHistory, DonorOffers, DonorOverview, DonorProfile } from './pages/donor/DonorPages'
import { NgoAllocations, NgoAvailable, NgoDeliveries, NgoHistory, NgoOffers, NgoOverview, NgoProfile, NgoRequirements } from './pages/ngo/NgoPages'
import { VolunteerDeliveries, VolunteerHistory, VolunteerOverview, VolunteerProfile, VolunteerTasks } from './pages/volunteer/VolunteerPages'
import AuthProvider from './state/AuthProvider'
import ToastProvider from './state/ToastProvider'
import WorkspaceProvider from './state/WorkspaceProvider'

// Admin pages carry the charting library, so they load on demand.
const AdminOverview = lazy(() => import('./pages/admin/AdminOverview'))
const AdminUsersPage = lazy(() => import('./pages/admin/AdminUsersPage'))
const AdminUserProfile = lazy(() => import('./pages/admin/AdminUserProfile'))
const AdminAnalytics = lazy(() => import('./pages/admin/AdminAnalytics'))
const AdminDonations = lazy(() => import('./pages/admin/AdminTables').then((m) => ({ default: m.AdminDonationsPage })))
const AdminAllocations = lazy(() => import('./pages/admin/AdminTables').then((m) => ({ default: m.AdminAllocationsPage })))

const S = ({ children }: { children: ReactNode }) => <Suspense fallback={<PageSkeleton />}>{children}</Suspense>

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <WorkspaceProvider>
          <ToastProvider>
            <Routes>
              <Route index element={<LandingPage />} />
              <Route path="login" element={<LoginPage />} />
              <Route path="register" element={<RegisterPage />} />
              <Route path="reset-password" element={<ResetPasswordPage />} />
              <Route element={<RequireAuth />}>
                <Route path="app" element={<AppShell />}>
                  <Route index element={<ByRole views={{ admin: <S><AdminOverview /></S>, donor: <DonorOverview />, ngo: <NgoOverview />, volunteer: <VolunteerOverview /> }} />} />
                  <Route path="settings" element={<SettingsPage />} />

                  <Route element={<RoleGate role="admin" />}>
                    <Route path="users" element={<S><AdminUsersPage kind="all" /></S>} />
                    <Route path="users/:id" element={<S><AdminUserProfile /></S>} />
                    <Route path="restaurants" element={<S><AdminUsersPage kind="donor" /></S>} />
                    <Route path="ngos" element={<S><AdminUsersPage kind="ngo" /></S>} />
                    <Route path="volunteers" element={<S><AdminUsersPage kind="volunteer" /></S>} />
                    <Route path="analytics" element={<S><AdminAnalytics /></S>} />
                  </Route>
                  <Route element={<RoleGate role="ngo" />}>
                    <Route path="requirements" element={<NgoRequirements />} />
                    <Route path="available" element={<NgoAvailable />} />
                  </Route>
                  <Route element={<RoleGate role="volunteer" />}>
                    <Route path="tasks" element={<VolunteerTasks />} />
                  </Route>

                  {/* URLs shared by several roles */}
                  <Route path="donations" element={<ByRole views={{ admin: <S><AdminDonations /></S>, donor: <DonorDonations /> }} />} />
                  <Route path="offers" element={<ByRole views={{ donor: <DonorOffers />, ngo: <NgoOffers /> }} />} />
                  <Route path="allocations" element={<ByRole views={{ admin: <S><AdminAllocations /></S>, ngo: <NgoAllocations /> }} />} />
                  <Route path="deliveries" element={<ByRole views={{ admin: <S><AdminAllocations deliveriesOnly /></S>, ngo: <NgoDeliveries />, volunteer: <VolunteerDeliveries /> }} />} />
                  <Route path="history" element={<ByRole views={{ donor: <DonorHistory />, ngo: <NgoHistory />, volunteer: <VolunteerHistory /> }} />} />
                  <Route path="profile" element={<ByRole views={{ donor: <DonorProfile />, ngo: <NgoProfile />, volunteer: <VolunteerProfile /> }} />} />
                  <Route path="*" element={<Navigate to="/app" replace />} />
                </Route>
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </ToastProvider>
        </WorkspaceProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
