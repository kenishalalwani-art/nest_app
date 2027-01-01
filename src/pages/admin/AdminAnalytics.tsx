import { Bar as RBar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Empty, Muted, PageSkeleton, PageTitle, Stat } from '../../components/ui'
import { useWorkspace } from '../../state/workspace-context'
import { useDirectory } from './useDirectory'

const COLORS = ['#9DBE9F', '#F2F0E8', '#D9A15B', '#6F8F9A', '#E07A72', '#7C8C6E']
const tip = { contentStyle: { background: '#1D241F', border: '1px solid #2E372F', borderRadius: 12, color: '#F2F0E8' } }
const axis = { tick: { fill: '#A7AEA5', fontSize: 11 }, tickLine: false, axisLine: false } as const
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export default function AdminAnalytics() {
  const { ws } = useWorkspace()
  const { data: dir, loading } = useDirectory()
  if (!ws?.stats || loading) return <PageSkeleton />
  if (!dir) return <Empty title="Could not load analytics" />
  const s = ws.stats
  const byStatus = Object.entries(ws.by_status ?? {}).map(([name, value]) => ({ name, value }))
  const demand = Object.entries(ws.demand_by_category ?? {}).map(([name, value]) => ({ name, value }))
  const weekday = (ws.weekday_counts ?? []).map((count, i) => ({ name: DAYS[i], count }))
  const byCategory = Object.entries(dir.donations.reduce<Record<string, number>>((a, d) => ({ ...a, [d.category]: (a[d.category] ?? 0) + d.donation_qty }), {})).map(([name, value]) => ({ name, value }))
  const rate = s.total_donations ? Math.round((dir.donations.filter((d) => d.donation_status === 'DELIVERED').length / s.total_donations) * 100) : 0

  return (
    <>
      <PageTitle title="Analytics" sub="Calculated live from donations, allocations and requirements. Small counts mean small samples, not trends." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat value={s.portions_delivered} label="Portions delivered" />
        <Stat value={`${rate}%`} label="Donations fully delivered" hint={`of ${s.total_donations}`} />
        <Stat value={s.unmet_requirement} label="Open NGO demand" hint="portions" />
        <Stat value={s.failed_or_missed} label="Failed or missed" />
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="card"><h2 className="mb-3 text-lg text-ivory">Donations by status</h2>
          {byStatus.length === 0 ? <Muted>No donations yet.</Muted> : (
            <div className="h-64" role="img" aria-label="Donations by status"><ResponsiveContainer><PieChart><Pie data={byStatus} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={2} stroke="#1D241F">
              {byStatus.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip {...tip} /></PieChart></ResponsiveContainer></div>
          )}
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-mute">{byStatus.map((b, i) => <li key={b.name}><span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />{b.name.toLowerCase()} ({b.value})</li>)}</ul>
        </div>
        <div className="card"><h2 className="mb-3 text-lg text-ivory">Portions listed by category</h2>
          {byCategory.length === 0 ? <Muted>No donations yet.</Muted> : (
            <div className="h-64" role="img" aria-label="Portions listed by category"><ResponsiveContainer><BarChart data={byCategory} margin={{ left: -15 }}><CartesianGrid stroke="#2E372F" vertical={false} /><XAxis dataKey="name" {...axis} /><YAxis {...axis} /><Tooltip {...tip} cursor={{ fill: '#252D27' }} /><RBar dataKey="value" name="Portions" fill="#9DBE9F" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div>
          )}
        </div>
        <div className="card"><h2 className="mb-3 text-lg text-ivory">Open demand by category</h2>
          {demand.length === 0 ? <Muted>No open requirements.</Muted> : (
            <div className="h-64" role="img" aria-label="Open demand by category"><ResponsiveContainer><BarChart data={demand} margin={{ left: -15 }}><CartesianGrid stroke="#2E372F" vertical={false} /><XAxis dataKey="name" {...axis} /><YAxis {...axis} /><Tooltip {...tip} cursor={{ fill: '#252D27' }} /><RBar dataKey="value" name="Portions needed" fill="#D9A15B" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div>
          )}
        </div>
        <div className="card"><h2 className="mb-3 text-lg text-ivory">Donations listed by weekday</h2>
          <div className="h-64" role="img" aria-label="Donations listed by weekday"><ResponsiveContainer><BarChart data={weekday} margin={{ left: -15 }}><CartesianGrid stroke="#2E372F" vertical={false} /><XAxis dataKey="name" {...axis} /><YAxis allowDecimals={false} {...axis} /><Tooltip {...tip} cursor={{ fill: '#252D27' }} /><RBar dataKey="count" name="Donations" fill="#F2F0E8" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div>
          <Muted className="mt-1">All-time counts.</Muted>
        </div>
      </div>
    </>
  )
}
