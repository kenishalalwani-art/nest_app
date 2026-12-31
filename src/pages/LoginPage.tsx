import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { ErrorText, Muted, PageTitle } from '../components/ui'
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
    setErr(null)
    setInfo(null)
    if (!email || !pw) return setErr('Enter your email and password.')
    setBusy(true)
    const e1 = await signIn(email, pw)
    setBusy(false)
    if (e1) setErr(e1)
  }
  async function forgot() {
    setErr(null)
    setInfo(null)
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErr('Enter your email above first, then click "Forgot password".')
    const e1 = await resetPassword(email)
    if (e1) setErr(e1)
    else setInfo('If that email has an account, a reset link is on its way.')
  }

  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Sign in" />
      <form onSubmit={submit} className="card" noValidate>
        <label className="label !mt-0" htmlFor="email">Email</label>
        <input id="email" type="email" className="field" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <label className="label" htmlFor="pw">Password</label>
        <input id="pw" type="password" className="field" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        <ErrorText>{err}</ErrorText>
        {info && <div role="status" className="mt-2 rounded-md border border-ok px-3 py-2 text-sm text-ok">{info}</div>}
        <button type="submit" className="btn mt-4 w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <div className="mt-3 flex justify-between text-sm">
          <button type="button" className="text-forest underline" onClick={() => void forgot()}>Forgot password?</button>
          <Link to="/register" className="text-forest underline">Create an account</Link>
        </div>
      </form>
      <Muted className="mt-3">Signing in from a confirmation email? Just enter your details above.</Muted>
    </div>
  )
}
