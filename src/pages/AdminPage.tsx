import { useState } from 'react'
import { Bar, Empty, ErrorText, Muted, PageTitle, Spinner, Stat, StatusChip, Timeline } from '../components/ui'
import { api } from '../lib/api'
import { fmtTime } from '../lib/format'
import { useWorkspace } from '../state/workspace-context'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export default function AdminPage() {
  const { ws, act } = useWorkspace()
  const [err, setErr] = useState<string | null>(null)
  if (!ws || !ws.stats) return <Spinner />
  const s = ws.stats
  async function run(fn: () => Promise<unknown>) {
    setErr(null)
    const m = await act(fn)
    if (m) setErr(m)
  }
  const orgs = ws.organisations ?? []
  const vols = ws.volunteers ?? []
  const byStatus = Object.entries(ws.by_status ?? {})
  const demand = Object.entries(ws.demand_by_category ?? {})
  const week = ws.weekday_counts ?? []
  const maxWeek = Math.max(1, ...week)

  return (
    <>
      <PageTitle title="Admin overview" sub="Live figures from the database." />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat value={s.portions_delivered} label="Portions delivered" />
        <Stat value={s.total_donations} label="Donations" />
        <Stat value={s.active_donations} label="Active donations" />
        <Stat value={s.unmet_requirement} label="Unmet requirement" />
        <Stat value={`${s.verified_orgs}/${s.organisations}`} label="Organisations verified" />
        <Stat value={s.active_volunteers} label="Available volunteers" />
        <Stat value={s.successful_deliveries} label="Deliveries completed" />
        <Stat value={s.failed_or_missed} label="Failed or missed" />
      </div>
      <ErrorText>{err}</ErrorText>

      <h2 className="mb-2 mt-6 font-serif text-lg font-bold text-forest">Needs attention</h2>
      {(ws.attention ?? []).length === 0 ? <Empty title="Nothing needs attention" /> : (
        <div className="space-y-2">
          {(ws.attention ?? []).map((a) => (
            <div key={a.id} className="card flex flex-wrap items-center justify-between gap-2">
              <div>
                <b>{a.quantity} · {a.food}</b> → {a.org_name}
                <Muted>{fmtTime(a.created_at)}{a.wrong_code_attempts ? ` · ${a.wrong_code_attempts} wrong code attempts` : ''}</Muted>
              </div>
              <div className="flex items-center gap-2">
                <StatusChip status={a.status} />
                {!/FAIL|EXPIRED|CANCEL|REJECT|DELIVERED/.test(a.status) && (
                  <button type="button" className="btn-outline" onClick={() => { if (window.confirm('Mark this delivery as failed?')) void run(() => api.adminFailMatch(a.id)) }}>Mark failed</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <h2 className="mb-2 mt-6 font-serif text-lg font-bold text-forest">Organisations</h2>
      {orgs.length === 0 ? <Empty title="No organisations yet" /> : (
        <div className="space-y-2">
          {orgs.map((o) => (
            <div key={o.id} className="card flex flex-wrap items-center justify-between gap-2">
              <div>
                <b>{o.name}</b> <span className="text-sm text-mute">({o.type}{o.subtype ? ` · ${o.subtype}` : ''})</span>
                <Muted>{o.address} · {o.owner_name}{o.owner_email ? ` · ${o.owner_email}` : ''}</Muted>
                {o.type === 'ngo' && <Muted>Capacity {o.capacity} · {o.categories.join(', ')}</Muted>}
              </div>
              <div className="flex items-center gap-2">
                <StatusChip status={o.verification} />
                {o.verification !== 'verified' && <button type="button" className="btn" onClick={() => void run(() => api.setOrgVerification(o.id, 'verified'))}>Verify</button>}
                {o.verification === 'pending' && <button type="button" className="btn-outline" onClick={() => void run(() => api.setOrgVerification(o.id, 'rejected'))}>Reject</button>}
                {o.verification === 'verified' && <button type="button" className="btn-outline" onClick={() => void run(() => api.setOrgVerification(o.id, 'pending'))}>Revoke</button>}
              </div>
            </div>
          ))}
        </div>
      )}

      <h2 className="mb-2 mt-6 font-serif text-lg font-bold text-forest">Volunteers</h2>
      {vols.length === 0 ? <Empty title="No volunteer profiles yet" /> : (
        <div className="space-y-2">
          {vols.map((v) => (
            <div key={v.id} className="card flex flex-wrap items-center justify-between gap-2">
              <div><b>{v.name}</b><Muted>{v.email}{v.phone ? ` · ${v.phone}` : ''}</Muted></div>
              <div className="flex items-center gap-2">
                <StatusChip status={v.verification} />
                {v.verification !== 'verified' && <button type="button" className="btn" onClick={() => void run(() => api.setVolunteerVerification(v.id, 'verified'))}>Verify</button>}
                {v.verification === 'pending' && <button type="button" className="btn-outline" onClick={() => void run(() => api.setVolunteerVerification(v.id, 'rejected'))}>Reject</button>}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="card">
          <h2 className="mb-2 font-serif text-lg font-bold text-forest">Donations by status</h2>
          {byStatus.length === 0 ? <Muted>No donations yet.</Muted> : byStatus.map(([k, n]) => <Bar key={k} label={k} value={n} max={Math.max(...byStatus.map(([, x]) => x))} />)}
        </div>
        <div className="card">
          <h2 className="mb-2 font-serif text-lg font-bold text-forest">Open demand by category</h2>
          {demand.length === 0 ? <Muted>No open requirements.</Muted> : demand.map(([k, n]) => <Bar key={k} label={k} value={n} max={Math.max(...demand.map(([, x]) => x))} />)}
        </div>
      </div>
      <div className="card mt-4">
        <h2 className="mb-2 font-serif text-lg font-bold text-forest">Donations listed by weekday</h2>
        {week.map((n, i) => <Bar key={DAYS[i]} label={DAYS[i]} value={n} max={maxWeek} />)}
        <Muted>All-time counts. This is a small sample, not a trend.</Muted>
      </div>
      <div className="card mt-4">
        <h2 className="mb-2 font-serif text-lg font-bold text-forest">Recent activity</h2>
        <Timeline entries={ws.events ?? []} />
      </div>
    </>
  )
}
