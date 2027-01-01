import { Navigate, Outlet } from 'react-router-dom'
import { useWorkspace } from '../state/workspace-context'
import { PageSkeleton } from './ui'
import type { Role } from '../lib/types'

/** Renders child routes only for the given role; anyone else is sent to their own dashboard. */
export default function RoleGate({ role }: { role: Role }) {
  const { ws } = useWorkspace()
  if (!ws) return <PageSkeleton />
  if (ws.profile.role !== role) return <Navigate to="/app" replace />
  return <Outlet />
}
