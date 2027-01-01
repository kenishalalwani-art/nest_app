import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Mail, Phone, MapPin, CalendarDays } from 'lucide-react'
import DataTable from '../../components/DataTable'
import type { Column } from '../../components/DataTable'
import HistoryModal from '../../components/HistoryModal'
import { ROLE_LABEL } from '../../components/shell/nav-config'
import { Avatar, Empty, Muted, PageSkeleton, Stat, StatusChip, Tabs } from '../../components/ui'
import UserLink from '../../components/UserLink'
import { api } from '../../lib/api'
import { fmtTime } from '../../lib/format'
import type { HistoryRow, UserProfileData } from '../../lib/types'
import { useRemote } from '../../state/useRemote'
import { VerifyActions } from './shared'

type Tab = 'overview' | 'history' | 'details'
const d = (x: string | null | undefined) => (x ? fmtTime(x) : '—')
const collection = (r: HistoryRow) => (r.collected_at ? `Collected ${fmtTime(r.collected_at)}` : r.match_id ? 'Not collected' : '—')

function columnsFor(role: string, open: (r: HistoryRow) => void): Column<HistoryRow>[] {
  const food: Column<HistoryRow> = { key: 'f', header: 'Donation', render: (r) => <><b className="font-medium text-ivory">{r.food}</b><div className="text-xs text-mute">{r.category} · <code>{r.donation_id.slice(0, 8)}</code></div></>, text: (r) => r.food }
  const more: Column<HistoryRow> = { key: 'x', header: '', render: (r) => <button type="button" className="text-xs text-sage hover:underline" onClick={() => open(r)}>Details</button> }
  if (role === 'donor') return [
    food,
    { key: 'q', header: 'Qty', render: (r) => `${r.donation_qty} ${r.unit}` },
    { key: 'c', header: 'Created', render: (r) => d(r.donation_created) },
    { key: 'dl', header: 'Collect before', render: (r) => d(r.collection_deadline) },
    { key: 'n', header: 'Recipient NGO', render: (r) => <UserLink id={r.ngo_user_id} name={r.ngo_name} />, text: (r) => r.ngo_name ?? '' },
    { key: 'a', header: 'Allocation', render: (r) => (r.match_status ? <StatusChip status={r.match_status} /> : <StatusChip status={r.donation_status} />) },
    { key: 'ds', header: 'Delivery', render: (r) => (r.delivery_status ? <StatusChip status={r.delivery_status} /> : '—') },
    { key: 'v', header: 'Volunteer', render: (r) => <UserLink id={r.vol_user_id} name={r.vol_name} />, text: (r) => r.vol_name ?? '' },
    more,
  ]
  if (role === 'ngo') return [
    food,
    { key: 'dn', header: 'Donor', render: (r) => <UserLink id={r.donor_id} name={r.donor_name} sub={r.donor_org} />, text: (r) => r.donor_name },
    { key: 'q', header: 'Quantity', render: (r) => `${r.allocated_quantity} ${r.unit}` },
    { key: 'ac', header: 'Accepted', render: (r) => d(r.accepted_at) },
    { key: 'v', header: 'Volunteer', render: (r) => <UserLink id={r.vol_user_id} name={r.vol_name} />, text: (r) => r.vol_name ?? '' },
    { key: 'co', header: 'Collection', render: collection },
    { key: 'ds', header: 'Delivery', render: (r) => (r.delivery_status ? <StatusChip status={r.delivery_status} /> : <StatusChip status={r.match_status ?? ''} />) },
    { key: 'cd', header: 'Completed', render: (r) => d(r.delivered_at) },
    more,
  ]
  return [
    { key: 'id', header: 'Delivery', render: (r) => <code className="text-xs">{(r.match_id ?? '').slice(0, 8)}</code> },
    food,
    { key: 'dn', header: 'Donor', render: (r) => <UserLink id={r.donor_id} name={r.donor_name} sub={r.donor_org} />, text: (r) => r.donor_name },
    { key: 'n', header: 'Recipient NGO', render: (r) => <UserLink id={r.ngo_user_id} name={r.ngo_name} />, text: (r) => r.ngo_name ?? '' },
    { key: 'p', header: 'Pickup', render: (r) => d(r.collected_at) },
    { key: 'co', header: 'Collection', render: collection },
    { key: 'ds', header: 'Delivery', render: (r) => (r.delivery_status ? <StatusChip status={r.delivery_status} /> : '—') },
    { key: 'cd', header: 'Completed', render: (r) => d(r.delivered_at) },
    more,
  ]
}

function statCards(role: string, s: Record<string, number>) {
  if (role === 'donor') return [['Total donations', s.total], ['Completed', s.completed], ['Active', s.active], ['Cancelled', s.cancelled], ['Rejected / expired / failed', s.rejected_or_expired], ['Portions delivered', s.portions_delivered]] as const
  if (role === 'ngo') return [['Allocations', s.allocations_total], ['Completed deliveries', s.completed], ['Pending', s.pending], ['Rejected / cancelled', s.rejected_or_cancelled], ['Portions received', s.portions_received], ['Requirements on record', s.requirements_on_record]] as const
  if (role === 'volunteer') return [['Assigned deliveries', s.assigned], ['Completed', s.completed], ['Active', s.active], ['Failed / cancelled', s.failed_or_cancelled]] as const
  return [] as const
}

function Body({ p, id }: { p: UserProfileData; id: string }) {
  const navigate = useNavigate()
  const [tab, setTab] = useState<Tab>('overview')
  const [sel, setSel] = useState<HistoryRow | null>(null)
  const { role } = p.profile
  const org = p.organisation
  const vol = p.volunteer
  const status = org?.verification ?? vol?.verification ?? null
  const title = org?.name ?? p.profile.full_name
  const cards = statCards(role, p.stats)
  const cols = columnsFor(role, setSel)
  const filterFor = role === 'donor' ? (r: HistoryRow) => r.donation_status : (r: HistoryRow) => r.delivery_status ?? r.match_status ?? ''

  return (
    <>
      <button type="button" onClick={() => navigate(-1)} className="mb-4 inline-flex items-center gap-1.5 text-sm text-mute transition hover:text-ink"><ArrowLeft size={16} /> Back</button>
      <div className="card flex flex-wrap items-center gap-5 !p-6">
        <Avatar name={title} size={72} square={role !== 'volunteer'} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-3xl text-ivory">{title}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-mute">
            <span>{org ? `${p.profile.full_name} · ` : ''}{ROLE_LABEL[role]}</span>
            {status && <StatusChip status={status} />}
            <StatusChip status={p.profile.email_confirmed ? 'email confirmed' : 'email unconfirmed'} />
          </div>
        </div>
        {(role === 'donor' || role === 'ngo' || role === 'volunteer') && (
          <VerifyActions size="md" user={{ role, org_id: org?.id ?? null, vol_id: vol?.id ?? null, verification: status, name: title }} />
        )}
      </div>

      <div className="mt-6">
        <Tabs<Tab> value={tab} onChange={setTab} tabs={[{ id: 'overview', label: 'Overview' }, { id: 'history', label: 'History', count: p.row_total }, { id: 'details', label: 'Details' }]} />
      </div>

      <div className="mt-6" key={tab}>
        {tab === 'overview' && (
          <div className="animate-rise">
            {cards.length === 0 ? <Muted>Administrators have no donation or delivery activity.</Muted> : (
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">{cards.map(([l, v]) => <Stat key={l} label={l} value={v ?? 0} />)}</div>
            )}
            {p.rows.length > 0 && (
              <div className="mt-6">
                <h2 className="mb-3 text-xl text-ivory">Latest activity</h2>
                <DataTable rowKey={(r) => `${r.donation_id}${r.match_id}`} rows={p.rows.slice(0, 5)} columns={cols} pageSize={5} />
              </div>
            )}
          </div>
        )}
        {tab === 'history' && (
          <div className="animate-rise">
            <DataTable
              rowKey={(r) => `${r.donation_id}${r.match_id}`} rows={p.rows} columns={cols} searchLabel="Search history"
              filters={[{ label: 'Status', get: filterFor }]}
              emptyTitle="No history yet" emptyHint="Their donations, allocations and deliveries will appear here."
            />
            {p.row_total > p.rows.length && <Muted className="mt-2">Showing the latest {p.rows.length} of {p.row_total}.</Muted>}
          </div>
        )}
        {tab === 'details' && (
          <div className="grid animate-rise gap-4 md:grid-cols-2">
            <div className="card">
              <h2 className="mb-3 text-lg text-ivory">Account</h2>
              <ul className="space-y-2 text-sm">
                <li className="flex gap-2"><Mail size={16} className="mt-0.5 text-mute" />{p.profile.email ?? '—'}</li>
                {(org?.phone ?? vol?.phone) && <li className="flex gap-2"><Phone size={16} className="mt-0.5 text-mute" />{org?.phone ?? vol?.phone}</li>}
                {org?.address && <li className="flex gap-2"><MapPin size={16} className="mt-0.5 text-mute" />{org.address}{org.city ? `, ${org.city}` : ''}</li>}
                <li className="flex gap-2"><CalendarDays size={16} className="mt-0.5 text-mute" />Registered {d(p.profile.created_at)}</li>
                <li className="text-mute">Last sign-in: {d(p.profile.last_sign_in_at)}</li>
                <li className="text-mute">User ID: <code className="text-xs">{id}</code></li>
              </ul>
            </div>
            {org && (
              <div className="card">
                <h2 className="mb-3 text-lg text-ivory">Organisation</h2>
                <ul className="space-y-2 text-sm">
                  <li>Type: {org.subtype ?? org.organisation_type}</li>
                  {role === 'ngo' && <><li>Accepts: {org.categories.join(', ') || '—'}</li><li>Capacity: {org.capacity} portions</li><li>{org.vegetarian_only ? 'Vegetarian food only' : 'Accepts vegetarian and non-vegetarian'}</li></>}
                  <li>{org.has_cold_storage ? 'Has cold storage' : 'No cold storage'}</li>
                </ul>
              </div>
            )}
            {vol && (
              <div className="card">
                <h2 className="mb-3 text-lg text-ivory">Volunteer</h2>
                <ul className="space-y-2 text-sm"><li>Availability: {vol.available ? 'Available' : 'Not available'}</li><li>Location set: {vol.latitude != null ? 'Yes' : 'No'}</li></ul>
              </div>
            )}
            {role === 'ngo' && (
              <div className="card md:col-span-2">
                <h2 className="mb-1 text-lg text-ivory">Food requirements</h2>
                <Muted className="mb-3">Requirements currently on record. Removed requirements are not retained.</Muted>
                {p.requirements.length === 0 ? <Muted>No requirements posted.</Muted> : (
                  <DataTable rowKey={(r) => r.id} rows={p.requirements} pageSize={6}
                    columns={[
                      { key: 'c', header: 'Category', render: (r) => r.category, text: (r) => r.category },
                      { key: 'q', header: 'Still needed', render: (r) => (r.quantity > 0 ? `${r.quantity} portions` : 'Fulfilled') },
                      { key: 'u', header: 'Urgency', render: (r) => <StatusChip status={r.urgency} /> },
                      { key: 'd', header: 'Posted', render: (r) => d(r.created_at) },
                    ]} />
                )}
              </div>
            )}
          </div>
        )}
      </div>
      {sel && <HistoryModal row={sel} onClose={() => setSel(null)} />}
    </>
  )
}

export default function AdminUserProfile() {
  const { id = '' } = useParams()
  const { data, loading, error } = useRemote(`profile:${id}`, () => api.adminUserProfile(id))
  if (loading) return <PageSkeleton />
  if (!data) return <Empty title="Profile unavailable" hint={error ?? 'This user could not be found.'} />
  return <Body p={data} id={id} />
}
