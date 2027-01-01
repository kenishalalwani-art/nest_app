import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { POLL_MS } from '../lib/config'
import { api, errorMessage } from '../lib/api'
import type { Workspace } from '../lib/types'
import { useAuth } from './auth-context'
import { WorkspaceContext } from './workspace-context'
import type { WorkspaceState } from './workspace-context'

export default function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const userId = session?.user.id ?? null
  const [ws, setWs] = useState<Workspace | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [tick, setTick] = useState(0)

  // Load on sign-in, then poll; also reload when the tab becomes visible again or an action asks for it (tick).
  useEffect(() => {
    if (!userId) return
    let cancelled = false
    const load = async () => {
      try {
        const data = await api.workspace()
        if (!cancelled) {
          setWs(data)
          setError(null)
          setNow(Date.now())
        }
      } catch (e) {
        if (!cancelled) setError(errorMessage(e))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    const id = setInterval(() => void load(), POLL_MS)
    const onVis = () => document.visibilityState === 'visible' && void load()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      cancelled = true
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [userId, tick])

  const refresh = useCallback(async () => setTick((t) => t + 1), [])
  const act = useCallback(async (fn: () => Promise<unknown>): Promise<string | null> => {
    try {
      await fn()
      setTick((t) => t + 1)
      return null
    } catch (e) {
      setTick((t) => t + 1)
      return errorMessage(e)
    }
  }, [])

  const value = useMemo<WorkspaceState>(
    () => ({ ws: userId && ws && ws.profile.id === userId ? ws : null, loading: userId ? loading : false, error, now, refresh, act }),
    [ws, loading, error, now, refresh, act, userId],
  )
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
}
