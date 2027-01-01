import { useState } from 'react'
import { api } from '../../lib/api'
import { useToast } from '../../state/toast-context'
import { useWorkspace } from '../../state/workspace-context'
import type { DirectoryUser } from '../../lib/types'

/** Verify / reject / revoke buttons for an organisation or volunteer. */
export function VerifyActions({ user, size = 'sm' }: { user: Pick<DirectoryUser, 'role' | 'org_id' | 'vol_id' | 'verification' | 'name'>; size?: 'sm' | 'md' }) {
  const { act } = useWorkspace()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  if (user.role !== 'donor' && user.role !== 'ngo' && user.role !== 'volunteer') return null
  const id = user.role === 'volunteer' ? user.vol_id : user.org_id
  if (!id || !user.verification) return <span className="text-xs text-mute">Profile not completed</span>
  const set = async (status: 'verified' | 'rejected' | 'pending') => {
    if (status !== 'verified' && !window.confirm(`${status === 'rejected' ? 'Reject' : 'Revoke approval for'} ${user.name}?`)) return
    setBusy(true)
    const m = await act(() => (user.role === 'volunteer' ? api.setVolunteerVerification(id, status) : api.setOrgVerification(id, status)))
    setBusy(false)
    toast.push(m ?? `${user.name}: ${status}`, m ? 'error' : 'ok')
  }
  const cls = size === 'sm' ? 'btn-sm' : ''
  return (
    <div className="flex flex-wrap gap-1.5">
      {user.verification !== 'verified' && <button type="button" disabled={busy} className={`btn ${cls}`} onClick={() => void set('verified')}>Approve</button>}
      {user.verification === 'pending' && <button type="button" disabled={busy} className={`btn-outline ${cls}`} onClick={() => void set('rejected')}>Reject</button>}
      {user.verification === 'verified' && <button type="button" disabled={busy} className={`btn-outline ${cls}`} onClick={() => void set('pending')}>Revoke</button>}
    </div>
  )
}
