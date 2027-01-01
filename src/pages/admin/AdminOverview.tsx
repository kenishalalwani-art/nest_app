import { Link } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ClipboardList, Package, ShieldAlert, Truck, Users } from 'lucide-react'
import DataTable from '../../components/DataTable'
import { Empty, PageSkeleton, PageTitle, Section, Stat, StatusChip, Timeline, Muted } from '../../components/ui'
import UserLink from '../../components/UserLink'
import { fmtTime } from '../../lib/format'
import { useWorkspace } from '../../state/workspace-context'
import { VerifyActions } from './shared'
import { useDirectory } from './useDirectory'
import { dailyCounts } from './analytics-data'

export default function AdminOverview() {
  const { ws } = useWorkspace()
  const { data: dir, loading, error } = useDirectory()
  if (!ws?.stats || loading) return <PageSkeleton />
  if (!dir) return <Empty title="Could not load the directory" hint={error ?? undefined} />
  const s = ws.stats
  const pending = dir.users.filter((u) => u.verification === 'pending')
  const activeAlloc = dir.allocations.filter((a) => ['MATCHED', 'ACCEPTED', 'PICKUP ASSIGNED', 'COLLECTED'].includes(a.match_status ?? '')).length
  const series = dailyCounts(dir.donations.map((d) => d.donation_created), 14)

  return (
    <>
      <PageTitle eyebrow="Control centre" title={`Welcome back, ${ws.profile.full_name.split(' ')[0]}`} sub="Live figures from the NEST database." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat value={s.users} label="Users" icon={<Users size={16} />} />
        <Stat value={pending.length} label="Pending verification" icon={<ShieldAlert size={16} />} />
        <Stat value={s.total_donations} label="Donations" icon={<Package size={16} />} />
        <Stat value={activeAlloc} label="Active allocations" icon={<ClipboardList size={16} />} />
        <Stat value={s.successful_deliveries} label="Deliveries completed" hint={`${s.portions_delivered} portions`} icon={<Truck size={16} />} />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <div className="card">
          <h2 className="text-lg text-ivory">Donations listed, last 14 days</h2>
          <div className="mt-3 h-56" role="img" aria-label="Donations listed per day over the last 14 days">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ left: -20, right: 8, top: 8 }}>
                <defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#9DBE9F" stopOpacity={0.5} /><stop offset="1" stopColor="#9DBE9F" stopOpacity={0} /></linearGradient></defs>
                <CartesianGrid stroke="#2E372F" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#A7AEA5', fontSize: 11 }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
                <YAxis allowDecimals={false} tick={{ fill: '#A7AEA5', fontSize: 11 }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ background: '#1D241F', border: '1px solid #2E372F', borderRadius: 12, color: '#F2F0E8' }} />
                <Area type="monotone" dataKey="count" name="Donations" stroke="#9DBE9F" fill="url(#ga)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="card">
          <div className="flex items-center justify-between"><h2 className="text-lg text-ivory">Pending approval</h2><Link to="/app/users" className="text-xs text-sage hover:underline">All users</Link></div>
          {pending.length === 0 ? <Muted className="mt-3">Nobody is waiting for approval.</Muted> : (
            <ul className="mt-3 space-y-3">
              {pending.slice(0, 5).map((u) => (
                <li key={u.id} className="flex items-center justify-between gap-2">
                  <div className="min-w-0"><UserLink id={u.id} name={u.org_name ?? u.name} sub={u.role === 'ngo' ? 'NGO' : u.role === 'donor' ? 'Restaurant / donor' : 'Volunteer'} /></div>
                  <VerifyActions user={u} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <Section title="Recent donations" action={<Link to="/app/donations" className="text-sm text-sage hover:underline">View all</Link>}>
        <DataTable
          rowKey={(d) => d.donation_id} rows={dir.donations.slice(0, 20)} pageSize={5} searchLabel="Search donations" emptyTitle="No donations yet"
          columns={[
            { key: 'f', header: 'Food', render: (d) => <><b className="font-medium text-ivory">{d.food}</b><div className="text-xs text-mute">{d.donation_qty} {d.unit} · {d.category}</div></>, text: (d) => d.food },
            { key: 'd', header: 'Donor', render: (d) => <UserLink id={d.donor_id} name={d.donor_name} sub={d.donor_org} />, text: (d) => d.donor_name + d.donor_org },
            { key: 'c', header: 'Created', render: (d) => fmtTime(d.donation_created) },
            { key: 's', header: 'Status', render: (d) => <StatusChip status={d.donation_status} /> },
          ]}
        />
      </Section>

      <Section title="Needs attention">
        {(ws.attention ?? []).length === 0 ? <Empty title="Nothing needs attention" /> : (
          <ul className="space-y-2">{(ws.attention ?? []).map((a) => (
            <li key={a.id} className="card flex flex-wrap items-center justify-between gap-2 !py-3 text-sm">
              <span><b className="text-ivory">{a.quantity} · {a.food}</b> → {a.org_name}{a.wrong_code_attempts ? ` · ${a.wrong_code_attempts} wrong code attempts` : ''}</span>
              <StatusChip status={a.status} />
            </li>
          ))}</ul>
        )}
      </Section>

      <Section title="Recent activity"><div className="card"><Timeline entries={(ws.events ?? []).slice(0, 12)} /></div></Section>
    </>
  )
}
