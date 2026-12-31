import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ErrorText, Muted, PageTitle } from '../components/ui'
import { useAuth } from '../state/auth-context'

/** Reached from the password-reset email. Supabase signs the user in from the link, then they choose a new password. */
export default function ResetPasswordPage() {
  const { session, ready, updatePassword } = useAuth()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setErr(null)
    if (pw.length < 8) return setErr('Password must be at least 8 characters.')
    if (pw !== pw2) return setErr('The two passwords do not match.')
    const e1 = await updatePassword(pw)
    if (e1) setErr(e1)
    else setDone(true)
  }

  if (done) {
    return (
      <div className="mx-auto max-w-md">
        <PageTitle title="Password updated" />
        <Link to="/app" className="btn">Continue to my dashboard</Link>
      </div>
    )
  }
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Choose a new password" />
      {ready && !session ? (
        <div className="card text-sm">This reset link is invalid or has expired. <Link className="text-forest underline" to="/login">Request a new one from the sign-in page.</Link></div>
      ) : (
        <form onSubmit={submit} className="card" noValidate>
          <label className="label !mt-0" htmlFor="pw">New password</label>
          <input id="pw" type="password" className="field" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
          <label className="label" htmlFor="pw2">Confirm new password</label>
          <input id="pw2" type="password" className="field" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
          <ErrorText>{err}</ErrorText>
          <button type="submit" className="btn mt-4 w-full">Update password</button>
          <Muted className="mt-2">You will stay signed in.</Muted>
        </form>
      )}
    </div>
  )
}
