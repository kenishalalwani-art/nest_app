import { useEffect } from 'react'
import type { ReactNode } from 'react'
import type { Role } from '../lib/types'
import { useStore } from '../state/StoreProvider'

/**
 * DEMO ONLY: the URL selects the active role. In Phase 2 this is replaced by Supabase Auth
 * plus a role read from `profiles`, and permissions are enforced by RLS, not by the client.
 */
export default function RoleRoute({ role, children }: { role: Role; children: ReactNode }) {
  const { state, setRole } = useStore()
  useEffect(() => {
    if (state.role !== role) setRole(role)
  }, [role, state.role, setRole])
  if (state.role !== role) return null
  return <>{children}</>
}
