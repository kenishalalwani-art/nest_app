import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import RoleRoute from './components/RoleRoute'
import AdminPage from './pages/AdminPage'
import DonorPage from './pages/DonorPage'
import LandingPage from './pages/LandingPage'
import NgoPage from './pages/NgoPage'
import VolunteerPage from './pages/VolunteerPage'
import { StoreProvider } from './state/StoreProvider'

export default function App() {
  return (
    <StoreProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<LandingPage />} />
            <Route path="donor" element={<RoleRoute role="donor"><DonorPage /></RoleRoute>} />
            <Route path="ngo" element={<RoleRoute role="ngo"><NgoPage /></RoleRoute>} />
            <Route path="volunteer" element={<RoleRoute role="volunteer"><VolunteerPage /></RoleRoute>} />
            <Route path="admin" element={<RoleRoute role="admin"><AdminPage /></RoleRoute>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </StoreProvider>
  )
}
