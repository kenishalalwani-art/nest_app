import { createContext, useContext } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { Role } from '../lib/types'

export interface AuthState {
  session: Session | null
  ready: boolean
  signIn: (email: string, password: string) => Promise<string | null>
  /** Returns { error } or { needsConfirmation } when the project requires email confirmation. */
  signUp: (a: { email: string; password: string; fullName: string; role: Exclude<Role, 'admin'>; profile?: Record<string, string> }) => Promise<{ error?: string; needsConfirmation?: boolean }>
  signOut: () => Promise<void>
  resetPassword: (email: string) => Promise<string | null>
  updatePassword: (password: string) => Promise<string | null>
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const v = useContext(AuthContext)
  if (!v) throw new Error('useAuth must be used inside <AuthProvider>')
  return v
}
