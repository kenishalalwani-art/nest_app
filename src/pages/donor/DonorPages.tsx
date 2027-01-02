import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { CheckCircle2, Package, Plus, Timer, Truck } from 'lucide-react'
import DataTable from '../../components/DataTable'
import DonationDetail from '../../components/DonationDetail'
import DonationForm from '../../components/DonationForm'
import OrgForm from '../../components/OrgForm'
import { Empty, Muted, Notice, PageSkeleton, PageTitle, Section, Stat, StatusChip } from '../../components/ui'
import { fmtTime } from '../../lib/format'
import { ACTIVE_DONATION, ACTIVE_MATCH } from '../../lib/status'
import type { DonorDonation } from '../../lib/types'
import { useWorkspace } from '../../state/workspace-context'

function useDonor() {
  const { ws, now } = useWorkspace()
  return { ws, now, org: ws?.organisation ?? null, donations: ws?.donations ?? [] }
}

function Setup() {
  return (
    <>
      <PageTitle eyebrow="Welcome" title="Set up your restaurant" sub="Tell us where food is collected from. You only do this once, and can edit it any time in Profile." />
      <OrgForm kind="donor" />
    </>
  )
}

export function DonorOverview() {
  const { ws, org, donations } = useDonor()
  const navigate = useNavigate()
  if (!ws) return <PageSkeleton />
  if (!org) return <Setup />
  const active = donations.filter((d) => ACTIVE_DONATION.includes(d.status))
  const delivered = donations.filter((d) => d.status === 'DELIVERED')
  const offers = donations.flatMap((d) => d.matches.map((m) => ({ ...m, food: d.food, unit: d.unit })))
  return (
    <>
      <PageTitle eyebrow={org.name} title={`Hello, ${ws.profile.full_name.split(' ')[0]}`} sub="Here is where your surplus food stands today."
        action={<button type="button" className="btn" onClick={() => navigate('/app/donations?new=1')}><Plus size={16} /> List surplus food</button>} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat value={donations.length} label="Donations listed" icon={<Package size={16} />} />
        <Stat value={active.length} label="In progress" icon={<Timer size={16} />} />
        <Stat value={delivered.length} label="Delivered" icon={<CheckCircle2 size={16} />} />
        <Stat value={offers.filter((o) => o.status === 'DELIVERED').reduce((a, o) => a + o.quantity, 0)} label="Portions delivered" icon={<Truck size={16} />} />
      </div>
      <Section title="Active donations" action={<Link to="/app/donations" className="text-sm text-sage hover:underline">Manage</Link>}>
        {active.length === 0 ? <Empty title="No active donations" hint="List surplus food and NEST will rank the best recipients." action={<Link to="/app/donations?new=1" className="btn btn-sm">List surplus food</Link>} /> : (
          <div className="grid gap-3 md:grid-cols-2">{active.slice(0, 4).map((d) => (
            <Link key={d.id} to="/app/donations" className="card card-hover">
              <div className="flex items-start justify-between gap-2"><b className="font-serif text-lg text-ivory">{d.food}</b><StatusChip status={d.status} /></div>
              <Muted>{d.quantity} {d.unit} · collect before {fmtTime(d.collection_deadline)}</Muted>
            </Link>))}</div>
        )}
      </Section>
      <Section title="Latest responses from NGOs">
        {offers.filter((o) => ACTIVE_MATCH.includes(o.status) || o.status === 'REJECTED').slice(0, 5).length === 0 ? <Muted>No offers yet.</Muted> : (
          <ul className="space-y-2">{offers.filter((o) => ACTIVE_MATCH.includes(o.status) || o.status === 'REJECTED').slice(0, 5).map((o) => (
            <li key={o.id} className="card flex flex-wrap items-center justify-between gap-2 !py-3 text-sm"><span><b className="text-ivory">{o.org_name}</b> · {o.quantity} {o.unit} of {o.food}</span><StatusChip status={o.status} /></li>))}</ul>
        )}
      </Section>
    </>
  )
}

export function DonorDonations() {
  const { ws, org, donations } = useDonor()
  const [params, setSearch] = useSearchParams()
  const setParams = (v: Record<string, string>) => setSearch(v)
  const [selected, setSelected] = useState<string | null>(null)
  const [editing, setEditing] = useState<DonorDonation | null>(null)
  if (!ws) return <PageSkeleton />
  if (!org) return <Setup />
  const approved = org.verification === 'verified'
  const adding = approved && params.get('new') === '1'
  const list = donations.filter((d) => ACTIVE_DONATION.includes(d.status))
  const sel = donations.find((d) => d.id === selected) ?? null
  const canEdit = (d: DonorDonation) => ['LISTED', 'EXPIRED / WINDOW MISSED'].includes(d.status) && !d.matches.some((m) => ACTIVE_MATCH.includes(m.status))
  return (
    <>
      <PageTitle title="My donations" sub="Active donations. Finished ones move to Donation History."
        action={<button type="button" className="btn" disabled={!approved} onClick={() => { setEditing(null); setParams(adding ? {} : { new: '1' }) }}><Plus size={16} /> {adding ? 'Close form' : 'List surplus food'}</button>} />
      {!approved && <div className="mb-6"><Notice tone="warn">{org.verification === 'rejected' ? 'Your organisation was not approved, so you cannot list donations. Contact an administrator.' : 'Your organisation is waiting for admin approval. You can list donations once it is approved.'}</Notice></div>}
      {adding && !editing && <div className="mb-6"><DonationForm org={org} onCreated={(id) => { setParams({}); setSelected(id) }} /></div>}
      {editing && <div className="mb-6"><h2 className="mb-3 text-xl text-ivory">Edit donation</h2><DonationForm org={org} edit={editing} onCreated={(id) => { setEditing(null); setSelected(id) }} /></div>}
      {list.length === 0 ? <Empty title="No active donations" hint="Listed food appears here with its status and recommended recipients." /> : (
        <div className="space-y-2">
          {list.map((d) => (
            <button key={d.id} type="button" aria-expanded={d.id === selected} onClick={() => setSelected(d.id === selected ? null : d.id)}
              className={`card card-hover flex w-full items-center justify-between gap-3 text-left ${d.id === selected ? '!border-sage' : ''}`}>
              <div><b className="font-serif text-lg text-ivory">{d.food}</b><Muted>{d.quantity} {d.unit} · {d.category} · collect before {fmtTime(d.collection_deadline)}</Muted></div>
              <StatusChip status={d.status} />
            </button>
          ))}
        </div>
      )}
      {sel && ACTIVE_DONATION.concat('EXPIRED / WINDOW MISSED').includes(sel.status) && (
        <>
          {approved && canEdit(sel) && <div className="mt-3"><button type="button" className="btn-outline btn-sm" onClick={() => { setParams({}); setEditing(sel) }}>Edit details</button></div>}
          <DonationDetail key={sel.id} donation={sel} />
        </>
      )}
    </>
  )
}

export function DonorOffers() {
  const { ws, org, donations } = useDonor()
  if (!ws) return <PageSkeleton />
  if (!org) return <Setup />
  const rows = donations.flatMap((d) => d.matches.map((m) => ({ ...m, food: d.food, unit: d.unit, donation: d })))
  return (
    <>
      <PageTitle title="Incoming offers" sub="Responses from NGOs to the allocations you sent. You choose the split; each NGO accepts or declines its share." />
      <DataTable
        rowKey={(r) => r.id} rows={rows} searchLabel="Search offers" emptyTitle="No offers yet" emptyHint="When you send a donation to recommended NGOs, their responses appear here."
        filters={[{ label: 'Status', get: (r) => r.status }]}
        columns={[
          { key: 'n', header: 'NGO', render: (r) => <b className="font-medium text-ivory">{r.org_name}</b>, text: (r) => r.org_name },
          { key: 'f', header: 'Donation', render: (r) => r.food, text: (r) => r.food },
          { key: 'q', header: 'Quantity', render: (r) => `${r.quantity} ${r.unit}` },
          { key: 's', header: 'Status', render: (r) => <StatusChip status={r.status} /> },
          { key: 'c', header: 'Courier', render: (r) => (r.own_transport ? 'NGO collects' : r.volunteer_name ?? 'Not assigned yet'), text: (r) => r.volunteer_name ?? '' },
        ]}
      />
    </>
  )
}

export function DonorHistory() {
  const { ws, org, donations } = useDonor()
  const [sel, setSel] = useState<string | null>(null)
  if (!ws) return <PageSkeleton />
  if (!org) return <Setup />
  const rows = donations.filter((d) => !ACTIVE_DONATION.includes(d.status))
  const open = donations.find((d) => d.id === sel)
  return (
    <>
      <PageTitle title="Donation history" sub="Completed, cancelled, rejected and expired donations." />
      <DataTable
        rowKey={(d) => d.id} rows={rows} searchLabel="Search history" emptyTitle="No finished donations yet"
        filters={[{ label: 'Status', get: (d) => d.status }]}
        columns={[
          { key: 'f', header: 'Food', render: (d) => <b className="font-medium text-ivory">{d.food}</b>, text: (d) => d.food },
          { key: 'q', header: 'Quantity', render: (d) => `${d.quantity} ${d.unit}` },
          { key: 'c', header: 'Listed', render: (d) => fmtTime(d.created_at) },
          { key: 'r', header: 'Recipients', render: (d) => d.matches.map((m) => m.org_name).join(', ') || '—', text: (d) => d.matches.map((m) => m.org_name).join(' ') },
          { key: 's', header: 'Outcome', render: (d) => <StatusChip status={d.status} /> },
          { key: 'x', header: '', render: (d) => <button type="button" className="text-xs text-sage hover:underline" onClick={() => setSel(d.id === sel ? null : d.id)}>Timeline</button> },
        ]}
      />
      {open && <DonationDetail key={open.id} donation={open} />}
    </>
  )
}

export function DonorProfile() {
  const { ws, org } = useDonor()
  if (!ws) return <PageSkeleton />
  return (
    <>
      <PageTitle title="Restaurant profile" sub="Your pickup location and contact details. Changes apply to future donations." />
      <OrgForm kind="donor" org={org} />
    </>
  )
}
