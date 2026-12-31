import { useState } from 'react'
import { api } from '../lib/api'
import { useWorkspace } from '../state/workspace-context'
import { ErrorText, Muted } from './ui'

/** Collect / deliver / failed-delivery controls for a courier (volunteer or own-transport NGO). */
export default function TaskActions({ matchId, status, ownTransport = false }: { matchId: string; status: string; ownTransport?: boolean }) {
  const { act } = useWorkspace()
  const [code, setCode] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function run(fn: () => Promise<unknown>) {
    setBusy(true)
    setMsg(null)
    const m = await act(fn)
    setBusy(false)
    if (m) setMsg(m)
  }
  async function deliver() {
    if (!/^\d{4}$/.test(code)) return setMsg('Enter the 4-digit handover code.')
    setBusy(true)
    setMsg(null)
    let result: string = 'ok'
    const m = await act(async () => {
      result = await api.confirmDelivery(matchId, code)
    })
    setBusy(false)
    if (m) return setMsg(m)
    if (result === 'wrong_code') setMsg('That code is not correct. Ask the receiving organisation to read it again.')
    if (result === 'locked') setMsg('Too many wrong attempts. This delivery is locked and an administrator has been alerted.')
    setCode('')
  }

  if (status === 'PICKUP ASSIGNED')
    return (
      <div className="mt-2">
        <button type="button" className="btn" disabled={busy} onClick={() => void run(() => api.confirmCollection(matchId))}>Confirm collected</button>
        <ErrorText>{msg}</ErrorText>
      </div>
    )
  if (status === 'COLLECTED')
    return (
      <div className="mt-2">
        <label className="label !mt-0" htmlFor={`code-${matchId}`}>Handover code from {ownTransport ? 'your records' : 'the receiving organisation'}</label>
        <div className="flex flex-wrap gap-2">
          <input id={`code-${matchId}`} className="field !w-32" inputMode="numeric" maxLength={4} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
          <button type="button" className="btn" disabled={busy} onClick={() => void deliver()}>Confirm delivery</button>
          <button type="button" className="btn-outline" disabled={busy} onClick={() => { if (window.confirm('Report that this delivery failed?')) void run(() => api.reportFailed(matchId)) }}>Report failed</button>
        </div>
        <Muted className="mt-1">The code is shown only to the receiving organisation.</Muted>
        <ErrorText>{msg}</ErrorText>
      </div>
    )
  return null
}
