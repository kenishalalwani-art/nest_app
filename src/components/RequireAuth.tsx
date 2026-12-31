import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../state/auth-context'
import { Spinner } from './ui'

export default function RequireAuth() {
  const { session, ready } = useAuth()
  const loc = useLocation()
  if (!ready) return <Spinner />
  if (!session) return <Navigate to="/login" replace state={{ from: loc.pathname }} />
  return <Outlet />
}
