import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { PasswordField } from '../components/forms'
import { AuthLayout } from '../components/PublicChrome'
import { ErrorText, Spinner } from '../components/ui'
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
    const m = await updatePassword(pw)
    if (m) setErr(m)
    else setDone(true)
  }

  if (!ready) return <Spinner />
  return (
    <AuthLayout title={done ? 'Password updated' : 'Choose a new password'} sub={done ? 'You are signed in with your new password.' : 'Use at least 8 characters.'}>
      {done ? (
        <Link to="/app" className="btn">Continue to my dashboard</Link>
      ) : !session ? (
        <div className="card text-sm">This reset link is invalid or has expired. <Link className="text-sage underline" to="/login">Request a new one from the sign-in page.</Link></div>
      ) : (
        <form onSubmit={submit} noValidate>
          <PasswordField id="pw" label="New password" value={pw} onChange={setPw} autoComplete="new-password" />
          <PasswordField id="pw2" label="Confirm new password" value={pw2} onChange={setPw2} autoComplete="new-password" />
          <ErrorText>{err}</ErrorText>
          <button type="submit" className="btn mt-6 w-full">Update password</button>
        </form>
      )}
    </AuthLayout>
  )
}
