import { Navigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import type { Role } from '../lib/types'
import { useWorkspace } from '../state/workspace-context'
import { PageSkeleton } from './ui'

/** One URL, a different page per role. A role with no view is sent to its own dashboard. */
export default function ByRole({ views }: { views: Partial<Record<Role, ReactNode>> }) {
  const { ws } = useWorkspace()
  if (!ws) return <PageSkeleton />
  const v = views[ws.profile.role]
  return v ? <>{v}</> : <Navigate to="/app" replace />
}
