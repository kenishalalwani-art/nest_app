import { useState } from 'react'
import OrgForm from '../components/OrgForm'
import TaskActions from '../components/TaskActions'
import { Empty, ErrorText, Muted, Notice, PageTitle, Spinner, Stat, StatusChip } from '../components/ui'
import { api } from '../lib/api'
import { fmtTime } from '../lib/format'
import { FOOD_CATEGORIES } from '../lib/types'
import type { Urgency } from '../lib/types'
import { useWorkspace } from '../state/workspace-context'

export default function NgoPage() {
  const { ws, act } = useWorkspace()
  const [editing, setEditing] = useState(false)
  const [cat, setCat] = useState<string>(FOOD_CATEGORIES[0])
  const [qty, setQty] = useState('')
  const [urg, setUrg] = useState<Urgency>('medium')
  const [err, setErr] = useState<string | null>(null)
  if (!ws) return <Spinner />
  const org = ws.organisation
  if (!org) {
    return (
      <>
        <PageTitle title="Set up your organisation" sub="After you save, an administrator verifies your organisation before you can receive food." />
        <OrgForm kind="ngo" />
      </>
    )
  }
  const verified = org.verification === 'verified'
  const offers = ws.offers ?? []
  const reqs = ws.requirements ?? []

  async function addReq() {
    setErr(null)
    if (!(Number(qty) >= 1)) return setErr('Enter a quantity of at least 1.')
    const m = await act(() => api.postRequirement(cat, Number(qty), urg))
    if (m) setErr(m)
    else setQty('')
  }
  async function run(fn: () => Promise<unknown>) {
    const m = await act(fn)
    if (m) setErr(m)
  }

  return (
    <>
      <PageTitle title={org.name} sub={`${org.subtype ?? 'NGO'} · ${org.address}`} />
      {org.verification === 'pending' && <Notice tone="warn">Verification pending. An administrator will review your organisation. You can post requirements and receive offers once verified.</Notice>}
      {org.verification === 'rejected' && <Notice tone="warn">Your organisation was not verified. Edit your details and contact the administrator.</Notice>}
      <div className="grid grid-cols-3 gap-3">
        <Stat value={org.capacity} label="Capacity (portions)" />
        <Stat value={ws.free_capacity ?? 0} label="Free capacity now" />
        <Stat value={reqs.reduce((a, r) => a + r.quantity, 0)} label="Portions needed" />
      </div>
      <button type="button" className="btn-outline mt-3" onClick={() => setEditing(!editing)}>{editing ? 'Close' : 'Edit organisation'}</button>
      {editing && <div className="mt-3"><OrgForm kind="ngo" org={org} onDone={() => setEditing(false)} /></div>}
      <ErrorText>{err}</ErrorText>

      <h2 className="mb-2 mt-6 font-serif text-lg font-bold text-forest">Incoming offers</h2>
      {offers.length === 0 ? <Empty title="No offers yet" hint="Offers appear here when a donor’s food matches your needs." /> : (
        <div className="space-y-2">
          {offers.map((o) => (
            <div key={o.id} className="card">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <b>{o.quantity} {o.unit} · {o.food}</b>
                  <Muted>{o.category} · {o.diet} · from {o.donor_name ?? 'a donor'}</Muted>
                  <Muted>Pickup: {o.pickup_address} · collect before {fmtTime(o.collection_deadline)}</Muted>
                  {o.score != null && <Muted>Match score {Math.round(o.score)}{o.explanation ? ` · ${o.explanation}` : ''}</Muted>}
                </div>
                <StatusChip status={o.status} />
              </div>
              {o.status === 'MATCHED' && (
                <div className="mt-2 flex gap-2">
                  <button type="button" className="btn" onClick={() => void run(() => api.respondOffer(o.id, true))}>Accept</button>
                  <button type="button" className="btn-outline" onClick={() => void run(() => api.respondOffer(o.id, false))}>Decline</button>
                </div>
              )}
              {o.status === 'ACCEPTED' && (
                <div className="mt-2">
                  <Muted>Waiting for a volunteer. You can also collect it yourselves.</Muted>
                  <button type="button" className="btn-outline mt-1" onClick={() => void run(() => api.ownTransport(o.id))}>We will collect it</button>
                </div>
              )}
              {['PICKUP ASSIGNED', 'COLLECTED'].includes(o.status) && o.handover_code && (
                <div className="mt-3 rounded-lg border border-teal p-3">
                  <div className="text-xs text-mute">Handover code. Give it only to the person delivering the food, once it has arrived.</div>
                  <div className="font-serif text-3xl font-bold tracking-[0.3em] text-forest">{o.handover_code}</div>
                  {o.volunteer_name && <Muted>Courier: {o.volunteer_name}</Muted>}
                </div>
              )}
              {o.own_transport && <TaskActions matchId={o.id} status={o.status} ownTransport />}
            </div>
          ))}
        </div>
      )}

      <h2 className="mb-2 mt-6 font-serif text-lg font-bold text-forest">What you need</h2>
      {!verified ? <Muted>Available after verification.</Muted> : (
        <>
          <div className="card flex flex-wrap items-end gap-3">
            <div>
              <label className="label !mt-0" htmlFor="rcat">Category</label>
              <select id="rcat" className="field" value={cat} onChange={(e) => setCat(e.target.value)}>{FOOD_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
            </div>
            <div>
              <label className="label !mt-0" htmlFor="rqty">Portions needed</label>
              <input id="rqty" className="field !w-28" type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} />
            </div>
            <div>
              <label className="label !mt-0" htmlFor="rurg">Urgency</label>
              <select id="rurg" className="field" value={urg} onChange={(e) => setUrg(e.target.value as Urgency)}>
                <option value="critical">Critical</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
              </select>
            </div>
            <button type="button" className="btn" onClick={() => void addReq()}>Post need</button>
          </div>
          <div className="mt-2 space-y-1">
            {reqs.length === 0 && <Muted>No open needs. Without a requirement you still match, but with low urgency.</Muted>}
            {reqs.map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded-lg border border-line px-3 py-2 text-sm">
                <span>{r.quantity} portions of {r.category} · <b>{r.urgency}</b></span>
                <button type="button" className="text-bad underline" onClick={() => void run(() => api.deleteRequirement(r.id))}>Remove</button>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  )
}
