import type { ReactNode } from 'react'
import { fmtTime } from '../lib/format'
import type { HistoryRow } from '../lib/types'
import { Modal, StatusChip } from './ui'
import UserLink from './UserLink'

const Row = ({ k, v }: { k: string; v: ReactNode }) => (
  <div className="flex justify-between gap-4 border-b border-line py-2 text-sm last:border-0"><dt className="text-mute">{k}</dt><dd className="text-right text-ink">{v}</dd></div>
)
const t = (x: string | null) => (x ? fmtTime(x) : '—')

/** Read-only detail of one donation and (if present) one allocation, with links to everyone involved. */
export default function HistoryModal({ row, onClose }: { row: HistoryRow; onClose: () => void }) {
  return (
    <Modal title={row.food} onClose={onClose}>
      <dl>
        <Row k="Donation ID" v={<code className="text-xs">{row.donation_id.slice(0, 8)}</code>} />
        <Row k="Category" v={row.category} />
        <Row k="Quantity listed" v={`${row.donation_qty} ${row.unit}`} />
        <Row k="Status" v={<StatusChip status={row.donation_status} />} />
        <Row k="Created" v={t(row.donation_created)} />
        <Row k="Collection deadline" v={t(row.collection_deadline)} />
        <Row k="Donor" v={<UserLink id={row.donor_id} name={row.donor_name} sub={row.donor_org} />} />
        {row.match_id && (
          <>
            <Row k="Recipient" v={<UserLink id={row.ngo_user_id} name={row.ngo_name} />} />
            <Row k="Quantity allocated" v={`${row.allocated_quantity} ${row.unit}`} />
            <Row k="Allocation status" v={row.match_status && <StatusChip status={row.match_status} />} />
            <Row k="Accepted" v={t(row.accepted_at)} />
            <Row k="Volunteer" v={<UserLink id={row.vol_user_id} name={row.vol_name} />} />
            <Row k="Collected" v={t(row.collected_at)} />
            <Row k="Delivered" v={t(row.delivered_at)} />
            <Row k="Delivery status" v={row.delivery_status ? <StatusChip status={row.delivery_status} /> : '—'} />
          </>
        )}
      </dl>
    </Modal>
  )
}
