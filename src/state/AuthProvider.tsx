import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { AuthContext } from './auth-context'
import type { AuthState } from './auth-context'

function readable(msg: string): string {
  if (/invalid login credentials/i.test(msg)) return 'Incorrect email or password.'
  if (/email not confirmed/i.test(msg)) return 'Please confirm your email first. Check your inbox for the confirmation link.'
  if (/already registered|already been registered/i.test(msg)) return 'An account with this email already exists. Try signing in.'
  if (/rate limit/i.test(msg)) return 'Too many attempts. Please wait a minute and try again.'
  if (/password/i.test(msg) && /(short|least|weak)/i.test(msg)) return 'Password is too weak. Use at least 8 characters.'
  return msg
}

export default function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let active = true
    supabase.auth.getSession().then(({ data }) => {
      if (active) {
        setSession(data.session)
        setReady(true)
      }
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [])

  const value = useMemo<AuthState>(
    () => ({
      session,
      ready,
      signIn: async (email, password) => {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        return error ? readable(error.message) : null
      },
      signUp: async ({ email, password, fullName, role, profile }) => {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { ...profile, full_name: fullName.trim(), role }, emailRedirectTo: `${window.location.origin}/login` },
        })
        if (error) return { error: readable(error.message) }
        // Supabase returns an obfuscated user with no identities when the email is already registered.
        if (data.user && data.user.identities && data.user.identities.length === 0) {
          return { error: 'An account with this email already exists. Try signing in.' }
        }
        return { needsConfirmation: !data.session }
      },
      signOut: async () => {
        await supabase.auth.signOut()
      },
      resetPassword: async (email) => {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` })
        return error ? readable(error.message) : null
      },
      updatePassword: async (password) => {
        const { error } = await supabase.auth.updateUser({ password })
        return error ? readable(error.message) : null
      },
    }),
    [session, ready],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
