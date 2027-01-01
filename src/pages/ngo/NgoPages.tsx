import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Boxes, Inbox, PackageCheck, Truck } from 'lucide-react'
import DataTable from '../../components/DataTable'
import OrgForm from '../../components/OrgForm'
import TaskActions from '../../components/TaskActions'
import { Empty, ErrorText, Muted, Notice, PageSkeleton, PageTitle, Section, Stat, StatusChip } from '../../components/ui'
import { api } from '../../lib/api'
import { fmtTime } from '../../lib/format'
import { ACTIVE_MATCH, LIVE_DELIVERY } from '../../lib/status'
import { FOOD_CATEGORIES } from '../../lib/types'
import type { Offer, Urgency } from '../../lib/types'
import { useRemote } from '../../state/useRemote'
import { useToast } from '../../state/toast-context'
import { useWorkspace } from '../../state/workspace-context'

function useNgo() {
  const { ws, act } = useWorkspace()
  const toast = useToast()
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    const m = await act(fn)
    toast.push(m ?? ok, m ? 'error' : 'ok')
  }
  return { ws, org: ws?.organisation ?? null, offers: ws?.offers ?? [], reqs: ws?.requirements ?? [], run, act }
}

function Setup() {
  return (
    <>
      <PageTitle eyebrow="Welcome" title="Set up your organisation" sub="After you save, an administrator verifies your organisation before you can receive food." />
      <OrgForm kind="ngo" />
    </>
  )
}

function OfferMeta({ o }: { o: Offer }) {
  return (
    <>
      <b className="font-serif text-lg text-ivory">{o.quantity} {o.unit} · {o.food}</b>
      <Muted>{o.category} · {o.diet} · from {o.donor_name ?? 'a donor'}</Muted>
      <Muted>Collect before {fmtTime(o.collection_deadline)}{o.score != null ? ` · match score ${Math.round(o.score)}` : ''}</Muted>
    </>
  )
}

export function NgoOverview() {
  const { ws, org, offers, reqs } = useNgo()
  if (!ws) return <PageSkeleton />
  if (!org) return <Setup />
  const pending = offers.filter((o) => o.status === 'MATCHED')
  const live = offers.filter((o) => LIVE_DELIVERY.includes(o.status))
  return (
    <>
      <PageTitle eyebrow={org.name} title={`Hello, ${ws.profile.full_name.split(' ')[0]}`} sub="What you need, what is on offer, and what is on its way." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat value={reqs.reduce((a, r) => a + r.quantity, 0)} label="Portions needed" icon={<Boxes size={16} />} />
        <Stat value={pending.length} label="Offers awaiting you" icon={<Inbox size={16} />} />
        <Stat value={live.length} label="On the way" icon={<Truck size={16} />} />
        <Stat value={ws.free_capacity ?? 0} label="Free capacity" hint={`of ${org.capacity}`} icon={<PackageCheck size={16} />} />
      </div>
      <div className="card mt-6 grid gap-4 text-sm md:grid-cols-3">
        <div><b className="text-ivory">Requirement</b><Muted>What you tell NEST you need, and how urgently. It shapes your match score.</Muted></div>
        <div><b className="text-ivory">Offer</b><Muted>A donor’s proposed share of a donation. Nothing is final until you accept.</Muted></div>
        <div><b className="text-ivory">Allocation</b><Muted>An accepted offer. It reserves your capacity and gets a courier and a handover code.</Muted></div>
      </div>
      <Section title="Offers awaiting your reply" action={<Link to="/app/offers" className="text-sm text-sage hover:underline">Open</Link>}>
        {pending.length === 0 ? <Empty title="No offers right now" hint={org.verification === 'verified' ? 'Post what you need so donors can find you.' : 'Offers start once your organisation is verified.'} /> : (
          <div className="grid gap-3 md:grid-cols-2">{pending.slice(0, 4).map((o) => <Link to="/app/offers" key={o.id} className="card card-hover"><OfferMeta o={o} /></Link>)}</div>
        )}
      </Section>
    </>
  )
}

export function NgoRequirements() {
  const { ws, org, reqs, run } = useNgo()
  const [cat, setCat] = useState<string>(FOOD_CATEGORIES[0])
  const [qty, setQty] = useState('')
  const [urg, setUrg] = useState<Urgency>('medium')
  const [err, setErr] = useState<string | null>(null)
  if (!ws) return <PageSkeleton />
  if (!org) return <Setup />
  const verified = org.verification === 'verified'
  async function add() {
    setErr(null)
    if (!(Number(qty) >= 1)) return setErr('Enter a quantity of at least 1.')
    await run(() => api.postRequirement(cat, Number(qty), urg), 'Requirement posted.')
    setQty('')
  }
  return (
    <>
      <PageTitle title="Food requirements" sub="Tell donors what you need. Each requirement is one category, a quantity and an urgency." />
      {!verified ? <Notice tone="warn">You can post requirements once an administrator verifies your organisation.</Notice> : (
        <div className="card flex flex-wrap items-end gap-3">
          <div><label className="label !mt-0" htmlFor="rcat">Category</label><select id="rcat" className="field" value={cat} onChange={(e) => setCat(e.target.value)}>{FOOD_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></div>
          <div><label className="label !mt-0" htmlFor="rqty">Portions needed</label><input id="rqty" className="field !w-32" type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} /></div>
          <div><label className="label !mt-0" htmlFor="rurg">Urgency</label><select id="rurg" className="field" value={urg} onChange={(e) => setUrg(e.target.value as Urgency)}><option value="critical">Critical</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></div>
          <button type="button" className="btn" onClick={() => void add()}>Post requirement</button>
        </div>
      )}
      <ErrorText>{err}</ErrorText>
      <Section title="Open requirements">
        {reqs.length === 0 ? <Empty title="No open requirements" hint="Without one you can still receive offers, but with low urgency weighting." /> : (
          <div className="grid gap-3 md:grid-cols-2">{reqs.map((r) => (
            <div key={r.id} className="card flex items-center justify-between gap-3">
              <div><b className="font-serif text-lg text-ivory">{r.category}</b><Muted>{r.quantity} portions still needed</Muted></div>
              <div className="flex items-center gap-3"><StatusChip status={r.urgency} /><button type="button" className="text-xs text-bad hover:underline" onClick={() => void run(() => api.deleteRequirement(r.id), 'Requirement removed.')}>Remove</button></div>
            </div>))}</div>
        )}
      </Section>
    </>
  )
}

export function NgoAvailable() {
  const { ws, org } = useNgo()
  const { data, loading } = useRemote('ngo-available', () => api.ngoAvailable())
  if (!ws) return <PageSkeleton />
  if (!org) return <Setup />
  return (
    <>
      <PageTitle title="Available donations" sub="Listed food that fits your categories, diet, storage, capacity and travel time. The donor decides the split and sends offers; you then accept or decline." />
      {org.verification !== 'verified' ? <Notice tone="warn">Available donations are shown once your organisation is verified.</Notice> : loading ? <PageSkeleton /> : !data || data.length === 0 ? (
        <Empty title="Nothing available right now" hint="New matching donations appear here automatically." />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">{data.map((d) => (
          <div key={d.id} className="card card-hover">
            <div className="flex items-start justify-between gap-2"><b className="font-serif text-xl text-ivory">{d.food}</b><span className="text-xs text-mute">{d.km} km · ~{d.mins} min</span></div>
            <Muted>{d.quantity} {d.unit} · {d.category} · {d.diet}</Muted>
            <Muted>From {d.donor_name} · collect before {fmtTime(d.collection_deadline)}</Muted>
            <div className="mt-3 flex items-center justify-between text-xs text-mute"><span>Match score {Math.round(d.score)}</span><span>You could take up to {d.max_alloc}</span></div>
          </div>))}</div>
      )}
    </>
  )
}

export function NgoOffers() {
  const { ws, org, offers, run } = useNgo()
  if (!ws) return <PageSkeleton />
  if (!org) return <Setup />
  const rows = offers.filter((o) => o.status === 'MATCHED')
  return (
    <>
      <PageTitle title="Incoming offers" sub="A donor has proposed this share for you. Accepting reserves your capacity." />
      {rows.length === 0 ? <Empty title="No offers awaiting a reply" /> : (
        <div className="space-y-3">{rows.map((o) => (
          <div key={o.id} className="card">
            <OfferMeta o={o} />
            <Muted>Pickup: {o.pickup_address}</Muted>
            {o.explanation && <Muted className="mt-1">{o.explanation}</Muted>}
            <div className="mt-4 flex gap-2">
              <button type="button" className="btn" onClick={() => void run(() => api.respondOffer(o.id, true), 'Offer accepted.')}>Accept</button>
              <button type="button" className="btn-outline" onClick={() => { if (window.confirm('Decline this offer?')) void run(() => api.respondOffer(o.id, false), 'Offer declined.') }}>Decline</button>
            </div>
          </div>))}</div>
      )}
    </>
  )
}

export function NgoAllocations() {
  const { ws, org, offers, run } = useNgo()
  if (!ws) return <PageSkeleton />
  if (!org) return <Setup />
  const rows = offers.filter((o) => o.status === 'ACCEPTED')
  return (
    <>
      <PageTitle title="My allocations" sub="Accepted offers waiting for a courier. A volunteer can take them, or you can collect them yourselves." />
      {rows.length === 0 ? <Empty title="No accepted offers waiting" /> : (
        <div className="space-y-3">{rows.map((o) => (
          <div key={o.id} className="card flex flex-wrap items-end justify-between gap-3">
            <div><OfferMeta o={o} /><Muted>Pickup: {o.pickup_address}</Muted><Muted>Waiting for a volunteer.</Muted></div>
            <button type="button" className="btn-outline" onClick={() => void run(() => api.ownTransport(o.id), 'You will collect this donation.')}>We will collect it</button>
          </div>))}</div>
      )}
    </>
  )
}

export function NgoDeliveries() {
  const { ws, org, offers } = useNgo()
  if (!ws) return <PageSkeleton />
  if (!org) return <Setup />
  const rows = offers.filter((o) => LIVE_DELIVERY.includes(o.status))
  return (
    <>
      <PageTitle title="Deliveries" sub="Donations on their way to you. Give the handover code only to the person delivering, once the food has arrived." />
      {rows.length === 0 ? <Empty title="Nothing on the way" /> : (
        <div className="space-y-3">{rows.map((o) => (
          <div key={o.id} className="card">
            <div className="flex flex-wrap items-start justify-between gap-2"><div><OfferMeta o={o} /><Muted>{o.own_transport ? 'You are collecting this yourselves.' : `Courier: ${o.volunteer_name ?? 'assigned volunteer'}`}</Muted></div><StatusChip status={o.status} /></div>
            {o.handover_code && (
              <div className="mt-4 rounded-2xl border border-sage/40 bg-sage/10 p-4">
                <div className="text-xs uppercase tracking-wider text-mute">Handover code</div>
                <div className="font-serif text-4xl tracking-[0.35em] text-ivory" aria-label={`Handover code ${o.handover_code.split('').join(' ')}`}>{o.handover_code}</div>
              </div>
            )}
            {o.own_transport && <TaskActions matchId={o.id} status={o.status} ownTransport />}
          </div>))}</div>
      )}
    </>
  )
}

export function NgoHistory() {
  const { ws, org, offers } = useNgo()
  if (!ws) return <PageSkeleton />
  if (!org) return <Setup />
  const rows = offers.filter((o) => !ACTIVE_MATCH.includes(o.status))
  return (
    <>
      <PageTitle title="History" sub="Delivered, declined, failed and expired allocations." />
      <DataTable
        rowKey={(o) => o.id} rows={rows} searchLabel="Search history" emptyTitle="No history yet"
        filters={[{ label: 'Outcome', get: (o) => o.status }]}
        columns={[
          { key: 'f', header: 'Donation', render: (o) => <b className="font-medium text-ivory">{o.food}</b>, text: (o) => o.food },
          { key: 'd', header: 'Donor', render: (o) => o.donor_name ?? '—', text: (o) => o.donor_name ?? '' },
          { key: 'q', header: 'Quantity', render: (o) => `${o.quantity} ${o.unit}` },
          { key: 'c', header: 'Offered', render: (o) => fmtTime(o.created_at) },
          { key: 'v', header: 'Courier', render: (o) => (o.own_transport ? 'Your team' : o.volunteer_name ?? '—') },
          { key: 's', header: 'Outcome', render: (o) => <StatusChip status={o.status} /> },
        ]}
      />
    </>
  )
}

export function NgoProfile() {
  const { ws, org } = useNgo()
  if (!ws) return <PageSkeleton />
  return (
    <>
      <PageTitle title="Organisation profile" sub="Categories, capacity and storage decide which donations you are eligible for." />
      <OrgForm kind="ngo" org={org} />
    </>
  )
}
