import { createContext, useContext } from 'react'
import type { Workspace } from '../lib/types'

export interface WorkspaceState {
  ws: Workspace | null
  loading: boolean
  error: string | null
  /** Current time, refreshed with every poll so deadlines and alerts stay live. */
  now: number
  refresh: () => Promise<void>
  /** Runs a database action, then reloads. Returns an error message, or null on success. */
  act: (fn: () => Promise<unknown>) => Promise<string | null>
}

export const WorkspaceContext = createContext<WorkspaceState | null>(null)

export function useWorkspace(): WorkspaceState {
  const v = useContext(WorkspaceContext)
  if (!v) throw new Error('useWorkspace must be used inside <WorkspaceProvider>')
  return v
}
