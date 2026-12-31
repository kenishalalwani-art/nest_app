import { useState } from 'react'
import DonationDetail from '../components/DonationDetail'
import DonationForm from '../components/DonationForm'
import OrgForm from '../components/OrgForm'
import { Empty, Muted, PageTitle, Spinner, Stat, StatusChip } from '../components/ui'
import { fmtTime } from '../lib/format'
import { useWorkspace } from '../state/workspace-context'

export default function DonorPage() {
  const { ws } = useWorkspace()
  const [selected, setSelected] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState(false)
  if (!ws) return <Spinner />
  const org = ws.organisation
  if (!org) {
    return (
      <>
        <PageTitle title="Set up your organisation" sub="Tell us who you are and where food is collected from. You only do this once." />
        <OrgForm kind="donor" />
      </>
    )
  }
  const donations = ws.donations ?? []
  const delivered = donations.filter((d) => d.status === 'DELIVERED').reduce((a, d) => a + d.quantity, 0)
  const sel = donations.find((d) => d.id === selected) ?? null

  return (
    <>
      <PageTitle title={org.name} sub={`${org.subtype ?? 'Donor'} · ${org.address}`} />
      <div className="grid grid-cols-3 gap-3">
        <Stat value={donations.length} label="Donations listed" />
        <Stat value={donations.filter((d) => ['MATCHED', 'ACCEPTED', 'PICKUP ASSIGNED', 'COLLECTED', 'PARTIALLY ACCEPTED'].includes(d.status)).length} label="In progress" />
        <Stat value={delivered} label="Portions delivered" />
      </div>
      <div className="mt-4 flex gap-2">
        <button type="button" className="btn" onClick={() => { setAdding(!adding); setEditing(false) }}>{adding ? 'Close form' : 'List surplus food'}</button>
        <button type="button" className="btn-outline" onClick={() => { setEditing(!editing); setAdding(false) }}>{editing ? 'Close' : 'Edit organisation'}</button>
      </div>
      {editing && <div className="mt-3"><OrgForm kind="donor" org={org} onDone={() => setEditing(false)} /></div>}
      {adding && <div className="mt-3"><DonationForm org={org} onCreated={(id) => { setAdding(false); setSelected(id) }} /></div>}

      <h2 className="mb-2 mt-6 font-serif text-lg font-bold text-forest">Your donations</h2>
      {donations.length === 0 ? (
        <Empty title="No donations yet" hint="List your first surplus and we will rank the best-fit organisations." />
      ) : (
        <div className="space-y-2">
          {donations.map((d) => (
            <button
              key={d.id} type="button" onClick={() => setSelected(d.id === selected ? null : d.id)} aria-expanded={d.id === selected}
              className={`card flex w-full items-center justify-between gap-2 text-left ${d.id === selected ? 'border-teal' : ''}`}
            >
              <div>
                <b>{d.food}</b>
                <Muted>{d.quantity} {d.unit} · collect before {fmtTime(d.collection_deadline)}</Muted>
              </div>
              <StatusChip status={d.status} />
            </button>
          ))}
        </div>
      )}
      {sel && <DonationDetail key={sel.id} donation={sel} />}
    </>
  )
}
