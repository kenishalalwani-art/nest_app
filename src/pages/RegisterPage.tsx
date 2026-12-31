import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { ErrorText, Muted, PageTitle } from '../components/ui'
import type { Role } from '../lib/types'
import { useAuth } from '../state/auth-context'

type Choice = Exclude<Role, 'admin'>
const CHOICES: { role: Choice; title: string; text: string }[] = [
  { role: 'donor', title: 'Donor', text: 'I have surplus food: restaurant, hotel, canteen, hostel or event.' },
  { role: 'ngo', title: 'NGO / Recipient', text: 'We receive food: NGO, shelter, community kitchen.' },
  { role: 'volunteer', title: 'Volunteer', text: 'I can collect and deliver donations.' },
]

export default function RegisterPage() {
  const { session, signUp } = useAuth()
  const [params] = useSearchParams()
  const initial = CHOICES.find((c) => c.role === params.get('role'))?.role ?? 'donor'
  const [role, setRole] = useState<Choice>(initial)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)

  if (session) return <Navigate to="/app" replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    setErr(null)
    if (name.trim().length < 2) return setErr('Please enter your full name.')
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErr('Please enter a valid email address.')
    if (pw.length < 8) return setErr('Password must be at least 8 characters.')
    if (pw !== pw2) return setErr('The two passwords do not match.')
    setBusy(true)
    const r = await signUp({ email, password: pw, fullName: name, role })
    setBusy(false)
    if (r.error) return setErr(r.error)
    if (r.needsConfirmation) setSent(true)
    // Otherwise a session exists and this page redirects to /app.
  }

  if (sent) {
    return (
      <div className="mx-auto mt-10 max-w-md">
        <PageTitle title="Check your email" />
        <div className="card">
          <p className="text-sm text-ink">We sent a confirmation link to <b>{email}</b>. Open it, then sign in.</p>
          <Muted className="mt-2">Nothing in your inbox? Check spam, or wait a minute and try registering again.</Muted>
          <Link to="/login" className="btn mt-4">Go to sign in</Link>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-lg">
      <PageTitle title="Create your account" sub="Choose how you will use N.E.S.T. You can set up your organisation right after." />
      <form onSubmit={submit} className="card" noValidate>
        <fieldset>
          <legend className="label !mt-0">I am a</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {CHOICES.map((c) => (
              <label key={c.role} className={`cursor-pointer rounded-lg border p-3 text-sm ${role === c.role ? 'border-btn bg-line' : 'border-line'}`}>
                <input type="radio" name="role" className="sr-only" checked={role === c.role} onChange={() => setRole(c.role)} />
                <b className="block text-forest">{c.title}</b>
                <span className="text-mute">{c.text}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="label" htmlFor="name">Full name</label>
        <input id="name" className="field" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        <label className="label" htmlFor="email">Email</label>
        <input id="email" type="email" className="field" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <div className="grid gap-x-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="pw">Password (min 8 characters)</label>
            <input id="pw" type="password" className="field" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="pw2">Confirm password</label>
            <input id="pw2" type="password" className="field" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
          </div>
        </div>
        <ErrorText>{err}</ErrorText>
        <button type="submit" className="btn mt-4 w-full" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
        <Muted className="mt-3">Already registered? <Link to="/login" className="text-forest underline">Sign in</Link></Muted>
        <Muted className="mt-1">NGOs and volunteers are reviewed by an administrator before they can receive food or accept tasks.</Muted>
      </form>
    </div>
  )
}
