import { useState } from 'react'
import DataTable from '../../components/DataTable'
import HistoryModal from '../../components/HistoryModal'
import { Empty, PageSkeleton, PageTitle, StatusChip } from '../../components/ui'
import UserLink from '../../components/UserLink'
import { fmtTime } from '../../lib/format'
import type { HistoryRow } from '../../lib/types'
import { useDirectory } from './useDirectory'

const open = (set: (r: HistoryRow) => void, r: HistoryRow) => (
  <button type="button" className="text-xs text-sage hover:underline" onClick={() => set(r)}>Details</button>
)

export function AdminDonationsPage() {
  const { data: dir, loading, error } = useDirectory()
  const [sel, setSel] = useState<HistoryRow | null>(null)
  if (loading) return <PageSkeleton />
  if (!dir) return <Empty title="Could not load donations" hint={error ?? undefined} />
  const rowFor = (id: string) => dir.allocations.find((a) => a.donation_id === id)
  return (
    <>
      <PageTitle title="Donations" sub="Every donation listed on NEST, newest first." />
      <DataTable
        rowKey={(d) => d.donation_id} rows={dir.donations} searchLabel="Search donations"
        filters={[{ label: 'Status', get: (d) => d.donation_status }, { label: 'Category', get: (d) => d.category }]}
        columns={[
          { key: 'f', header: 'Food', render: (d) => <><b className="font-medium text-ivory">{d.food}</b><div className="text-xs text-mute">{d.category}</div></>, text: (d) => d.food },
          { key: 'q', header: 'Quantity', render: (d) => `${d.donation_qty} ${d.unit}` },
          { key: 'd', header: 'Donor', render: (d) => <UserLink id={d.donor_id} name={d.donor_name} sub={d.donor_org} />, text: (d) => d.donor_name + d.donor_org },
          { key: 'c', header: 'Created', render: (d) => fmtTime(d.donation_created) },
          { key: 'dl', header: 'Collect before', render: (d) => fmtTime(d.collection_deadline) },
          { key: 's', header: 'Status', render: (d) => <StatusChip status={d.donation_status} /> },
          { key: 'x', header: '', render: (d) => open(setSel, rowFor(d.donation_id) ?? ({ ...d, match_id: null } as unknown as HistoryRow)) },
        ]}
      />
      {sel && <HistoryModal row={sel} onClose={() => setSel(null)} />}
    </>
  )
}

export function AdminAllocationsPage({ deliveriesOnly = false }: { deliveriesOnly?: boolean }) {
  const { data: dir, loading, error } = useDirectory()
  const [sel, setSel] = useState<HistoryRow | null>(null)
  if (loading) return <PageSkeleton />
  if (!dir) return <Empty title="Could not load data" hint={error ?? undefined} />
  const rows = dir.allocations.filter((a) => !deliveriesOnly || a.delivery_status)
  return (
    <>
      <PageTitle title={deliveriesOnly ? 'Deliveries' : 'Allocations'} sub={deliveriesOnly ? 'Allocations that have a delivery record: collection and handover progress.' : 'Every allocation of a donation to a recipient NGO.'} />
      <DataTable
        rowKey={(a) => a.match_id ?? a.donation_id} rows={rows} searchLabel="Search" emptyTitle={deliveriesOnly ? 'No deliveries yet' : 'No allocations yet'}
        filters={[{ label: deliveriesOnly ? 'Delivery' : 'Status', get: (a) => (deliveriesOnly ? a.delivery_status : a.match_status) ?? '' }]}
        columns={[
          { key: 'f', header: 'Donation', render: (a) => <><b className="font-medium text-ivory">{a.food}</b><div className="text-xs text-mute">{a.allocated_quantity} {a.unit}</div></>, text: (a) => a.food },
          { key: 'd', header: 'Donor', render: (a) => <UserLink id={a.donor_id} name={a.donor_name} sub={a.donor_org} />, text: (a) => a.donor_name },
          { key: 'n', header: 'Recipient NGO', render: (a) => <UserLink id={a.ngo_user_id} name={a.ngo_name} />, text: (a) => a.ngo_name ?? '' },
          { key: 'v', header: 'Volunteer', render: (a) => <UserLink id={a.vol_user_id} name={a.vol_name} />, text: (a) => a.vol_name ?? '' },
          { key: 's', header: 'Allocation', render: (a) => a.match_status && <StatusChip status={a.match_status} /> },
          ...(deliveriesOnly ? [
            { key: 'ds', header: 'Delivery', render: (a: HistoryRow) => a.delivery_status && <StatusChip status={a.delivery_status} /> },
            { key: 'done', header: 'Completed', render: (a: HistoryRow) => (a.delivered_at ? fmtTime(a.delivered_at) : '—') },
          ] : [{ key: 'c', header: 'Created', render: (a: HistoryRow) => (a.match_created ? fmtTime(a.match_created) : '—') }]),
          { key: 'x', header: '', render: (a) => open(setSel, a) },
        ]}
      />
      {sel && <HistoryModal row={sel} onClose={() => setSel(null)} />}
    </>
  )
}
