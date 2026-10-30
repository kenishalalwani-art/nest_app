import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { actorName } from '../lib/commands'
import type { Ctx } from '../lib/commands'
import { STORAGE_KEY } from '../lib/config'
import { seedState } from '../lib/seed'
import { sweepExpired } from '../lib/status'
import type { AppState, Result, Role } from '../lib/types'

interface Store {
  state: AppState
  /** Current time, refreshed every 30 s so alerts and expiry stay live. */
  now: number
  /**
   * Run a pure command against the current state. Returns an error message or null.
   * Nothing is reported as successful unless the command accepted it.
   */
  run: (cmd: (s: AppState, ctx: Ctx) => Result) => string | null
  setRole: (r: Role) => void
  patch: (p: Partial<AppState>) => void
  select: (donationId: string | null) => void
  reset: () => void
}

const Ctx_ = createContext<Store | null>(null)

function load(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as AppState
      if (parsed && Array.isArray(parsed.orgs) && Array.isArray(parsed.allocs)) return parsed
    }
  } catch {
    /* corrupt or unavailable storage: fall back to seed data */
  }
  return seedState()
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(() => sweepExpired(load(), Date.now()))
  const [now, setNow] = useState(() => Date.now())
  const ref = useRef(state)
  useEffect(() => {
    ref.current = state
  }, [state])

  // Persist (demo only: localStorage is replaced by Supabase in Phase 2).
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      /* ignore */
    }
  }, [state])

  // 30 s tick: refresh the clock and auto-expire missed collection windows.
  useEffect(() => {
    const id = setInterval(() => {
      const t = Date.now()
      setNow(t)
      setState((s) => sweepExpired(s, t))
    }, 30_000)
    return () => clearInterval(id)
  }, [])

  const run = useCallback((cmd: (s: AppState, ctx: Ctx) => Result): string | null => {
    const t = Date.now()
    const swept = sweepExpired(ref.current, t)
    const r = cmd(swept, { now: t, actor: actorName(swept) })
    setNow(t)
    if (r.ok === false) {
      if (swept !== ref.current) setState(swept)
      return r.error
    }
    ref.current = r.state
    setState(r.state)
    return null
  }, [])

  const value = useMemo<Store>(
    () => ({
      state,
      now,
      run,
      setRole: (role) => setState((s) => ({ ...s, role, selectedDonationId: null })),
      patch: (p) => setState((s) => ({ ...s, ...p })),
      select: (id) => setState((s) => ({ ...s, selectedDonationId: id })),
      reset: () => setState(seedState()),
    }),
    [state, now, run],
  )
  return <Ctx_.Provider value={value}>{children}</Ctx_.Provider>
}

export function useStore(): Store {
  const v = useContext(Ctx_)
  if (!v) throw new Error('useStore must be used inside <StoreProvider>')
  return v
}
