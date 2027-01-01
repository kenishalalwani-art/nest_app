import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { PasswordField } from '../components/forms'
import { AuthLayout } from '../components/PublicChrome'
import { ErrorText } from '../components/ui'
import { useAuth } from '../state/auth-context'

export default function LoginPage() {
  const { session, signIn, resetPassword } = useAuth()
  const loc = useLocation()
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (session) return <Navigate to={(loc.state as { from?: string } | null)?.from ?? '/app'} replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    setErr(null); setInfo(null)
    if (!email || !pw) return setErr('Enter your email and password.')
    setBusy(true)
    const m = await signIn(email, pw)
    setBusy(false)
    if (m) setErr(m)
  }
  async function forgot() {
    setErr(null); setInfo(null)
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErr('Enter your email above first, then choose “Forgot password”.')
    const m = await resetPassword(email)
    if (m) setErr(m)
    else setInfo('If that email has an account, a reset link is on its way.')
  }

  return (
    <AuthLayout title="Welcome back" sub="Sign in to your NEST workspace.">
      <form onSubmit={submit} noValidate>
        <label className="label !mt-0" htmlFor="email">Email</label>
        <input id="email" type="email" className="field" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <PasswordField id="pw" label="Password" value={pw} onChange={setPw} autoComplete="current-password" />
        <ErrorText>{err}</ErrorText>
        {info && <div role="status" className="mt-3 rounded-xl border border-ok/40 bg-ok/10 px-3.5 py-2.5 text-sm text-ok">{info}</div>}
        <button type="submit" className="btn mt-6 w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <div className="mt-4 flex justify-between text-sm">
          <button type="button" className="text-mute underline-offset-4 hover:text-sage hover:underline" onClick={() => void forgot()}>Forgot password?</button>
          <Link to="/register" className="text-sage underline-offset-4 hover:underline">Create an account</Link>
        </div>
      </form>
    </AuthLayout>
  )
}
