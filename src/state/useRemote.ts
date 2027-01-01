import { useEffect, useState } from 'react'
import { errorMessage } from '../lib/api'
import { useWorkspace } from './workspace-context'

/** Fetches data for the current key and re-fetches whenever the workspace reloads (after any action or poll). */
export function useRemote<T>(key: string, fn: () => Promise<T>): { data: T | null; loading: boolean; error: string | null } {
  const { now } = useWorkspace()
  const [state, setState] = useState<{ key: string; data: T | null; error: string | null }>({ key: '', data: null, error: null })
  useEffect(() => {
    let live = true
    fn().then(
      (data) => live && setState({ key, data, error: null }),
      (e: unknown) => live && setState({ key, data: null, error: errorMessage(e) }),
    )
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, now])
  const fresh = state.key === key
  return { data: fresh ? state.data : null, loading: !fresh, error: fresh ? state.error : null }
}
