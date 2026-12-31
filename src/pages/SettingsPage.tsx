import { useState } from 'react'
import type { FormEvent } from 'react'
import { ErrorText, Muted, PageTitle } from '../components/ui'
import { api, errorMessage } from '../lib/api'
import { useAuth } from '../state/auth-context'
import { useWorkspace } from '../state/workspace-context'

export default function SettingsPage() {
  const { session, updatePassword } = useAuth()
  const { ws, act } = useWorkspace()
  const [name, setName] = useState(ws?.profile.full_name ?? '')
  const [pw, setPw] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  async function saveName(e: FormEvent) {
    e.preventDefault()
    setErr(null); setMsg(null)
    if (name.trim().length < 2) return setErr('Enter your name.')
    const m = await act(() => api.updateName(name.trim()).catch((x: unknown) => { throw new Error(errorMessage(x)) }))
    if (m) setErr(m); else setMsg('Name saved.')
  }
  async function savePw(e: FormEvent) {
    e.preventDefault()
    setErr(null); setMsg(null)
    if (pw.length < 8) return setErr('Password must be at least 8 characters.')
    const m = await updatePassword(pw)
    if (m) setErr(m); else { setMsg('Password updated.'); setPw('') }
  }
  return (
    <div className="max-w-lg">
      <PageTitle title="Settings" sub={session?.user.email ?? ''} />
      <form onSubmit={saveName} className="card" noValidate>
        <label className="label !mt-0" htmlFor="sname">Full name</label>
        <input id="sname" className="field" value={name} onChange={(e) => setName(e.target.value)} />
        <button type="submit" className="btn mt-3">Save name</button>
      </form>
      <form onSubmit={savePw} className="card mt-4" noValidate>
        <label className="label !mt-0" htmlFor="spw">New password</label>
        <input id="spw" type="password" className="field" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        <button type="submit" className="btn mt-3">Change password</button>
      </form>
      <ErrorText>{err}</ErrorText>
      {msg && <div role="status" className="mt-2 text-sm text-ok">{msg}</div>}
      <Muted className="mt-3">Your role is {ws?.profile.role}. Roles are fixed at registration; administrators are appointed separately.</Muted>
    </div>
  )
}
