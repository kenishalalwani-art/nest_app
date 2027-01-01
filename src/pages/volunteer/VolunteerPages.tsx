import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, MapPinned, Route, Truck } from 'lucide-react'
import DataTable from '../../components/DataTable'
import type { Loc } from '../../components/LocationPicker'
import LazyPicker from '../../components/LazyPicker'
import TaskActions from '../../components/TaskActions'
import { Empty, ErrorText, Muted, Notice, PageSkeleton, PageTitle, Section, Stat, StatusChip } from '../../components/ui'
import { api } from '../../lib/api'
import { SPEED_KMH, VOLUNTEER_HANDLING_MIN } from '../../lib/config'
import { fmtTime } from '../../lib/format'
import { haversineKm, travelMinutes } from '../../lib/geo'
import { LIVE_DELIVERY } from '../../lib/status'
import type { Task } from '../../lib/types'
import { useAuth } from '../../state/auth-context'
import { useToast } from '../../state/toast-context'
import { useWorkspace } from '../../state/workspace-context'

function useVol() {
  const { ws, act } = useWorkspace()
  const toast = useToast()
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    const m = await act(fn)
    toast.push(m ?? ok, m ? 'error' : 'ok')
    return m
  }
  return { ws, v: ws?.volunteer ?? null, run }
}

const routeUrl = (t: Task, from?: { lat: number; lng: number }) => {
  const pts = [from ? `${from.lat},${from.lng}` : `${t.pickup_lat},${t.pickup_lng}`, `${t.pickup_lat},${t.pickup_lng}`]
  if (!from && t.dropoff_lat != null) pts[1] = `${t.dropoff_lat},${t.dropoff_lng}`
  return `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${pts.join(';')}`
}

function TaskCard({ t, from, children }: { t: Task; from?: { lat: number; lng: number }; children?: ReactNode }) {
  const km = from && t.pickup_lat != null && t.pickup_lng != null ? haversineKm(from.lat, from.lng, t.pickup_lat, t.pickup_lng) : null
  return (
    <div className="card">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <b className="font-serif text-xl text-ivory">{t.quantity} {t.unit} · {t.food}</b>
          <Muted>Collect before {fmtTime(t.collection_deadline)}{km != null ? ` · ${km.toFixed(1)} km to pickup, ~${travelMinutes(km, SPEED_KMH, VOLUNTEER_HANDLING_MIN)} min` : ''}</Muted>
        </div>
        {t.status && <StatusChip status={t.status} />}
      </div>
      <ol className="mt-4 space-y-3 border-l border-line pl-4 text-sm">
        <li><span className="text-xs uppercase tracking-wider text-mute">Pickup</span><div className="text-ink">{t.pickup_address}</div></li>
        <li><span className="text-xs uppercase tracking-wider text-mute">Deliver to</span><div className="text-ink">{t.dropoff_name}{t.dropoff_address ? `, ${t.dropoff_address}` : ''}</div></li>
      </ol>
      <a className="mt-3 inline-flex items-center gap-1.5 text-sm text-sage hover:underline" target="_blank" rel="noreferrer" href={routeUrl(t, from)}><Route size={14} /> Open route in OpenStreetMap</a>
      {children}
    </div>
  )
}

export function VolunteerOverview() {
  const { ws, v, run } = useVol()
  if (!ws) return <PageSkeleton />
  if (!v) return <VolunteerProfile firstTime />
  const mine = ws.my_tasks ?? []
  const open = ws.open_tasks ?? []
  return (
    <>
      <PageTitle eyebrow="Volunteer" title={`Hello, ${ws.profile.full_name.split(' ')[0]}`} sub="Pick a nearby pickup, collect, and deliver."
        action={<label className="card flex cursor-pointer items-center gap-2 !px-4 !py-2.5 text-sm"><input type="checkbox" checked={v.available} onChange={(e) => void run(() => api.setAvailability(e.target.checked), e.target.checked ? 'You are available.' : 'You are unavailable.')} /> Available for tasks</label>} />
      {v.verification !== 'verified' && <Notice tone="warn">You can browse tasks, but you can accept them only after an administrator verifies you.</Notice>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat value={open.length} label="Open tasks" icon={<MapPinned size={16} />} />
        <Stat value={mine.filter((t) => t.status && LIVE_DELIVERY.includes(t.status)).length} label="Active deliveries" icon={<Truck size={16} />} />
        <Stat value={mine.filter((t) => t.status === 'DELIVERED').length} label="Completed" icon={<CheckCircle2 size={16} />} />
        <Stat value={mine.filter((t) => t.status === 'DELIVERED').reduce((a, t) => a + t.quantity, 0)} label="Portions delivered" />
      </div>
      <Section title="Active deliveries" action={<Link to="/app/deliveries" className="text-sm text-sage hover:underline">Open</Link>}>
        {mine.filter((t) => t.status && LIVE_DELIVERY.includes(t.status)).length === 0 ? <Empty title="No active deliveries" hint="Accept a task to get started." action={<Link to="/app/tasks" className="btn btn-sm">Browse tasks</Link>} /> : (
          <div className="space-y-3">{mine.filter((t) => t.status && LIVE_DELIVERY.includes(t.status)).slice(0, 2).map((t) => <TaskCard key={t.id} t={t} from={v.latitude != null && v.longitude != null ? { lat: v.latitude, lng: v.longitude } : undefined} />)}</div>
        )}
      </Section>
    </>
  )
}

export function VolunteerTasks() {
  const { ws, v, run } = useVol()
  if (!ws) return <PageSkeleton />
  if (!v) return <VolunteerProfile firstTime />
  const from = v.latitude != null && v.longitude != null ? { lat: v.latitude, lng: v.longitude } : undefined
  const open = ws.open_tasks ?? []
  const can = v.verification === 'verified' && v.available
  return (
    <>
      <PageTitle title="Available tasks" sub="Accepted donations waiting for a courier, soonest deadline first." />
      {v.verification !== 'verified' && <Notice tone="warn">Accepting tasks needs administrator verification.</Notice>}
      {v.verification === 'verified' && !v.available && <Notice>Turn on “Available for tasks” on the Overview page to see and accept tasks.</Notice>}
      {open.length === 0 ? <Empty title="No open tasks right now" hint="New accepted donations appear here automatically." /> : (
        <div className="space-y-3">{open.map((t) => (
          <TaskCard key={t.id} t={t} from={from}>
            <button type="button" className="btn mt-4" disabled={!can} onClick={() => void run(() => api.takeTask(t.id), 'Task accepted. Head to pickup.')}>Accept task</button>
          </TaskCard>))}</div>
      )}
    </>
  )
}

export function VolunteerDeliveries() {
  const { ws, v } = useVol()
  if (!ws) return <PageSkeleton />
  if (!v) return <VolunteerProfile firstTime />
  const from = v.latitude != null && v.longitude != null ? { lat: v.latitude, lng: v.longitude } : undefined
  const mine = (ws.my_tasks ?? []).filter((t) => t.status && LIVE_DELIVERY.includes(t.status))
  return (
    <>
      <PageTitle title="My deliveries" sub="Confirm collection at the pickup, then enter the recipient’s 4-digit code on arrival." />
      {mine.length === 0 ? <Empty title="No active deliveries" action={<Link to="/app/tasks" className="btn btn-sm">Browse tasks</Link>} /> : (
        <div className="space-y-3">{mine.map((t) => (
          <TaskCard key={t.id} t={t} from={from}>{t.status && <TaskActions matchId={t.id} status={t.status} />}</TaskCard>))}</div>
      )}
    </>
  )
}

export function VolunteerHistory() {
  const { ws, v } = useVol()
  if (!ws) return <PageSkeleton />
  if (!v) return <VolunteerProfile firstTime />
  const rows = (ws.my_tasks ?? []).filter((t) => !t.status || !LIVE_DELIVERY.includes(t.status))
  return (
    <>
      <PageTitle title="Delivery history" sub="Everything you have delivered, or that did not complete." />
      <DataTable
        rowKey={(t) => t.id} rows={rows} searchLabel="Search deliveries" emptyTitle="No finished deliveries yet"
        filters={[{ label: 'Outcome', get: (t) => t.status ?? '' }]}
        columns={[
          { key: 'f', header: 'Donation', render: (t) => <b className="font-medium text-ivory">{t.food}</b>, text: (t) => t.food },
          { key: 'q', header: 'Quantity', render: (t) => `${t.quantity} ${t.unit}` },
          { key: 'p', header: 'From', render: (t) => <span className="text-mute">{t.pickup_address}</span>, text: (t) => t.pickup_address },
          { key: 'd', header: 'To', render: (t) => t.dropoff_name, text: (t) => t.dropoff_name },
          { key: 'c', header: 'Assigned', render: (t) => (t.created_at ? fmtTime(t.created_at) : '—') },
          { key: 's', header: 'Outcome', render: (t) => t.status && <StatusChip status={t.status} /> },
        ]}
      />
    </>
  )
}

export function VolunteerProfile({ firstTime = false }: { firstTime?: boolean }) {
  const { ws, v, run } = useVol()
  const { session } = useAuth()
  const [loc, setLoc] = useState<Loc | null>(null)
  const [phone, setPhone] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  if (!ws) return <PageSkeleton />
  const meta = (session?.user.user_metadata ?? {}) as Record<string, string | undefined>
  const cur: Loc = loc ?? { lat: v?.latitude ?? null, lng: v?.longitude ?? null, address: '' }
  const ph = phone ?? v?.phone ?? meta.phone ?? ''
  async function save() {
    setErr(null)
    if (cur.lat == null || cur.lng == null) return setErr('Set your starting location first.')
    const m = await run(() => api.saveVolunteer(cur.lat as number, cur.lng as number, ph), 'Profile saved.')
    if (m) setErr(m)
  }
  return (
    <>
      <PageTitle eyebrow={firstTime ? 'Welcome' : undefined} title={firstTime ? 'Set up your volunteer profile' : 'Volunteer profile'} sub="Your location is used to show how far each pickup is. An administrator verifies volunteers before they can accept tasks." />
      <div className="card !p-6">
        <label className="label !mt-0" htmlFor="vphone">Phone</label>
        <input id="vphone" className="field max-w-sm" inputMode="tel" value={ph} onChange={(e) => setPhone(e.target.value)} />
        <div className="label">Your usual starting location</div>
        <LazyPicker value={cur} onChange={setLoc} />
        <ErrorText>{err}</ErrorText>
        <button type="button" className="btn mt-5" onClick={() => void save()}>Save profile</button>
      </div>
    </>
  )
}

