import { useState } from 'react'
import LocationPicker from '../components/LocationPicker'
import type { Loc } from '../components/LocationPicker'
import TaskActions from '../components/TaskActions'
import { Empty, ErrorText, Muted, Notice, PageTitle, Spinner, StatusChip } from '../components/ui'
import { api } from '../lib/api'
import { SPEED_KMH, VOLUNTEER_HANDLING_MIN } from '../lib/config'
import { fmtTime } from '../lib/format'
import { haversineKm, travelMinutes } from '../lib/geo'
import type { Task } from '../lib/types'
import { useWorkspace } from '../state/workspace-context'

const routeUrl = (t: Task, from?: { lat: number; lng: number }) => {
  const pts = [from ? `${from.lat},${from.lng}` : null, `${t.pickup_lat},${t.pickup_lng}`, t.dropoff_lat != null ? `${t.dropoff_lat},${t.dropoff_lng}` : null].filter(Boolean)
  return `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${pts.slice(0, 2).join(';')}`
}

export default function VolunteerPage() {
  const { ws, act } = useWorkspace()
  const [loc, setLoc] = useState<Loc | null>(null)
  const [phone, setPhone] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  if (!ws) return <Spinner />
  const v = ws.volunteer

  async function run(fn: () => Promise<unknown>) {
    setErr(null)
    const m = await act(fn)
    if (m) setErr(m)
    return m
  }

  if (!v || editing) {
    const cur: Loc = loc ?? { lat: v?.latitude ?? null, lng: v?.longitude ?? null, address: '' }
    return (
      <>
        <PageTitle title="Volunteer profile" sub="Your location is used to show how far each pickup is. An administrator verifies volunteers before they can accept tasks." />
        <div className="card">
          <label className="label !mt-0" htmlFor="vphone">Phone</label>
          <input id="vphone" className="field" inputMode="tel" value={phone || v?.phone || ''} onChange={(e) => setPhone(e.target.value)} />
          <div className="label">Your usual starting location</div>
          <LocationPicker value={cur} onChange={setLoc} />
          <ErrorText>{err}</ErrorText>
          <button
            type="button" className="btn mt-4"
            onClick={async () => {
              if (cur.lat == null || cur.lng == null) return setErr('Set your location first.')
              const m = await run(() => api.saveVolunteer(cur.lat as number, cur.lng as number, phone || v?.phone || ''))
              if (!m) setEditing(false)
            }}
          >Save profile</button>
        </div>
      </>
    )
  }

  const from = v.latitude != null && v.longitude != null ? { lat: v.latitude, lng: v.longitude } : undefined
  const verified = v.verification === 'verified'
  const info = (t: Task) => {
    if (!from || t.pickup_lat == null || t.pickup_lng == null) return null
    const km = haversineKm(from.lat, from.lng, t.pickup_lat, t.pickup_lng)
    return `${km.toFixed(1)} km away · ~${travelMinutes(km, SPEED_KMH, VOLUNTEER_HANDLING_MIN)} min`
  }

  return (
    <>
      <PageTitle title={`Hello, ${ws.profile.full_name}`} sub="Pick up accepted donations and deliver them to the receiving organisation." />
      {v.verification === 'pending' && <Notice tone="warn">Verification pending. You can browse tasks, but you can accept them only after an administrator verifies you.</Notice>}
      {v.verification === 'rejected' && <Notice tone="warn">Your volunteer profile was not verified. Please contact the administrator.</Notice>}
      <div className="card flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={v.available} onChange={(e) => void run(() => api.setAvailability(e.target.checked))} />
          I am available for tasks
        </label>
        <StatusChip status={v.verification} />
        <button type="button" className="btn-outline" onClick={() => setEditing(true)}>Edit profile / location</button>
      </div>
      <ErrorText>{err}</ErrorText>

      <h2 className="mb-2 mt-6 font-serif text-lg font-bold text-forest">My tasks</h2>
      {(ws.my_tasks ?? []).length === 0 ? <Empty title="No active tasks" /> : (
        <div className="space-y-2">
          {(ws.my_tasks ?? []).map((t) => (
            <div key={t.id} className="card">
              <div className="flex justify-between gap-2">
                <div>
                  <b>{t.quantity} {t.unit} · {t.food}</b>
                  <Muted>From {t.pickup_address}</Muted>
                  <Muted>To {t.dropoff_name}{t.dropoff_address ? `, ${t.dropoff_address}` : ''}</Muted>
                  <Muted>Collect before {fmtTime(t.collection_deadline)}</Muted>
                  <a className="text-sm text-forest underline" target="_blank" rel="noreferrer" href={routeUrl(t, from)}>Open route in OpenStreetMap</a>
                </div>
                {t.status && <StatusChip status={t.status} />}
              </div>
              {t.status && <TaskActions matchId={t.id} status={t.status} />}
            </div>
          ))}
        </div>
      )}

      <h2 className="mb-2 mt-6 font-serif text-lg font-bold text-forest">Open tasks</h2>
      {(ws.open_tasks ?? []).length === 0 ? <Empty title="No open tasks right now" hint="New accepted donations appear here automatically." /> : (
        <div className="space-y-2">
          {(ws.open_tasks ?? []).map((t) => (
            <div key={t.id} className="card flex flex-wrap items-center justify-between gap-2">
              <div>
                <b>{t.quantity} {t.unit} · {t.food}</b>
                <Muted>From {t.pickup_address} to {t.dropoff_name}</Muted>
                <Muted>{info(t) ?? 'Set your location to see distance'} · collect before {fmtTime(t.collection_deadline)}</Muted>
              </div>
              <button type="button" className="btn" disabled={!verified || !v.available} title={!verified ? 'Needs verification' : !v.available ? 'Turn on availability' : ''} onClick={() => void run(() => api.takeTask(t.id))}>Accept task</button>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
