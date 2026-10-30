import { useState } from 'react'
import { Bar as RBar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Bar, Empty, ErrorText, Muted, PageTitle, Stat, StatusChip } from '../components/ui'
import { setVerification } from '../lib/commands'
import { fmtTime } from '../lib/format'
import { adminStats } from '../lib/status'
import { useStore } from '../state/StoreProvider'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export default function AdminPage() {
  const { state, run, reset } = useStore()
  const [error, setError] = useState<string | null>(null)
  const s = adminStats(state)

  const forecast = Math.round(state.hist.reduce((a, b) => a + b, 0) / state.hist.length)
  const chart = [
    ...state.hist.map((v, i) => ({ day: DAYS[i], value: v, est: false })),
    { day: 'Next', value: forecast, est: true },
  ]
  const maxStatus = Math.max(1, ...Object.values(s.byStatus))
  const maxDemand = Math.max(1, ...Object.values(s.demandByCategory))

  const cards: [string, number][] = [
    ['Total donations', s.totalDonations],
    ['Portions delivered', s.portionsDelivered],
    ['Active donations', s.activeDonations],
    ['Pending matches', s.pendingMatches],
    ['Successful deliveries', s.successfulDeliveries],
    ['Failed / missed', s.failedOrMissed],
    ['Organisations', s.organisations],
    ['Verified orgs', s.verifiedOrgs],
    ['Active volunteers', s.activeVolunteers],
    ['Unmet requirement (portions)', s.unmetRequirement],
    ['Avg match time (s)', s.avgMatchSeconds],
  ]

  return (
    <>
      <PageTitle title="Admin dashboard" sub="Live platform statistics computed from the demo records below." />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
        {cards.map(([label, v]) => <Stat key={label} value={v} label={label} />)}
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="card">
          <h2 className="font-serif text-lg font-bold text-forest">Organisation verification</h2>
          <ErrorText>{error}</ErrorText>
          <ul className="mt-2 space-y-3">
            {state.orgs.map((o) => (
              <li key={o.id}>
                <b>{o.name}</b> <StatusChip status={o.verification} />
                <div className="flex flex-wrap gap-2">
                  {o.verification !== 'verified' && (
                    <button type="button" className="btn mt-1" onClick={() => setError(run((st, ctx) => setVerification(st, o.id, 'verified', ctx)))}>
                      Verify
                    </button>
                  )}
                  {o.verification !== 'rejected' && (
                    <button type="button" className="btn-outline mt-1" onClick={() => setError(run((st, ctx) => setVerification(st, o.id, 'rejected', ctx)))}>
                      Reject
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="card">
          <h2 className="font-serif text-lg font-bold text-forest">Donations by status (live)</h2>
          <div className="mt-2">
            {Object.keys(s.byStatus).length === 0 ? (
              <Empty title="No donations yet" hint="Create one from the Donor workspace." />
            ) : (
              Object.entries(s.byStatus).map(([k, v]) => <Bar key={k} label={k} value={v} max={maxStatus} />)
            )}
          </div>
          <h3 className="mb-1 mt-4 text-sm font-semibold text-forest">Open demand by category (portions)</h3>
          {Object.keys(s.demandByCategory).length === 0 ? (
            <Muted>No open requirements.</Muted>
          ) : (
            Object.entries(s.demandByCategory).map(([k, v]) => <Bar key={k} label={k} value={v} max={maxDemand} />)
          )}
        </div>
      </div>

      <div className="card mt-4">
        <h2 className="font-serif text-lg font-bold text-forest">
          Donations per weekday <span className="ml-1 rounded-full bg-warn px-2 py-0.5 text-xs font-medium text-white">simulated history + naive forecast</span>
        </h2>
        <div className="mt-3 h-52 w-full max-w-xl">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
              <XAxis dataKey="day" tick={{ fontSize: 12, fill: 'var(--mut)' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 12, fill: 'var(--mut)' }} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip
                cursor={{ fill: 'var(--bd)', opacity: 0.4 }}
                contentStyle={{ background: 'var(--card)', border: '1px solid var(--bd)', borderRadius: 8, color: 'var(--ink)' }}
                formatter={(v) => [String(v), 'Donations (simulated)']}
              />
              <RBar dataKey="value" radius={[3, 3, 0, 0]}>
                {chart.map((c) => (
                  <Cell key={c.day} fill={c.est ? 'transparent' : 'var(--t)'} stroke={c.est ? 'var(--g)' : 'none'} strokeDasharray={c.est ? '4 3' : undefined} />
                ))}
              </RBar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <Muted>
          Dashed bar = next-day estimate (~{forecast}), the plain mean of 7 <b>simulated</b> days. A 7-point demo series cannot
          give a reliable real-world forecast; real trends appear once the database holds real donations.
        </Muted>
      </div>

      <div className="card mt-4">
        <h2 className="font-serif text-lg font-bold text-forest">Audit log (latest)</h2>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px]">
            <tbody>
              {state.log.length === 0 ? (
                <tr><td className="py-1.5 text-mute">No events</td></tr>
              ) : (
                state.log.slice(-10).reverse().map((l, i) => (
                  <tr key={i} className="border-b border-line">
                    <td className="whitespace-nowrap py-1.5 pr-3">{fmtTime(l.t)}</td>
                    <td className="py-1.5 pr-3">{l.actor}</td>
                    <td className="py-1.5">{l.what}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <button type="button" className="btn-outline mt-3" onClick={reset}>Reset demo data</button>
      </div>
    </>
  )
}
