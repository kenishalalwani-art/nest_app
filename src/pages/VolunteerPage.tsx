import { useState } from 'react'
import TaskActions from '../components/TaskActions'
import { Empty, ErrorText, Muted, PageTitle, StatusChip } from '../components/ui'
import { takeTask, toggleAvailability } from '../lib/commands'
import { SPEED_KMH, VOLUNTEER_HANDLING_MIN } from '../lib/config'
import { haversineKm, travelMinutes } from '../lib/geo'
import { useStore } from '../state/StoreProvider'

export default function VolunteerPage() {
  const { state, now, patch, run } = useStore()
  const vol = state.vols.find((v) => v.id === state.volId) ?? state.vols[0]
  const open = state.allocs.filter((a) => a.status === 'ACCEPTED' && !a.courier)
  const mine = state.allocs.filter((a) => a.courier === vol.id).slice().reverse()
  const [error, setError] = useState<string | null>(null)

  return (
    <>
      <PageTitle title="Volunteer workspace" sub="Pick up accepted donations and deliver them. Delivery is confirmed with the recipient's handover code." />
      <div className="card">
        <label className="label !mt-0" htmlFor="vacct">Demo account</label>
        <select id="vacct" className="field" value={vol.id} onChange={(e) => patch({ volId: e.target.value })}>
          {state.vols.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </select>
        <button type="button" className="btn-outline mt-3" onClick={() => run((s) => toggleAvailability(s, vol.id))}>
          {vol.available ? 'Available · tap to go offline' : 'Offline · tap to go available'}
        </button>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="card">
          <h2 className="font-serif text-lg font-bold text-forest">Available pickup tasks</h2>
          <ErrorText>{error}</ErrorText>
          {!vol.available ? (
            <Muted className="mt-2">You are offline.</Muted>
          ) : open.length === 0 ? (
            <Empty title="No tasks waiting" hint="Tasks appear when an NGO accepts an offer and has not arranged its own transport." />
          ) : (
            open.map((a) => {
              const d = state.dons.find((x) => x.id === a.donationId)
              const o = state.orgs.find((x) => x.id === a.orgId)
              if (!d || !o) return null
              const k1 = haversineKm(vol.lat, vol.lng, d.lat, d.lng)
              const k2 = haversineKm(d.lat, d.lng, o.lat, o.lng)
              const mins = travelMinutes(k1 + k2, SPEED_KMH, VOLUNTEER_HANDLING_MIN)
              const left = Math.round((d.deadline - now) / 60_000)
              return (
                <div key={a.id} className="my-2 rounded-lg border border-line p-3">
                  <b>{a.qty} × {d.food}</b>
                  <Muted>
                    Pickup: {d.address} ({k1.toFixed(1)} km from you)<br />
                    Drop-off: {o.name} ({k2.toFixed(1)} km)<br />
                    Est. {mins} min total · {left} min until collection deadline
                  </Muted>
                  {mins > left && <div className="text-sm text-warn">May not make the deadline</div>}
                  <a
                    className="text-sm text-forest underline"
                    target="_blank"
                    rel="noopener noreferrer"
                    href={`https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${vol.lat},${vol.lng};${d.lat},${d.lng};${o.lat},${o.lng}`}
                  >
                    Suggested route (OpenStreetMap)
                  </a>
                  <Muted>No live GPS tracking in this demo.</Muted>
                  <button type="button" className="btn mt-2" onClick={() => setError(run((s, ctx) => takeTask(s, a.id, vol.id, ctx)))}>
                    Accept task
                  </button>
                </div>
              )
            })
          )}
        </div>

        <div className="card">
          <h2 className="font-serif text-lg font-bold text-forest">My tasks &amp; history</h2>
          {mine.length === 0 ? (
            <Empty title="Nothing yet" hint="Accepted tasks and completed deliveries are listed here." />
          ) : (
            mine.map((a) => {
              const d = state.dons.find((x) => x.id === a.donationId)
              const o = state.orgs.find((x) => x.id === a.orgId)
              return (
                <div key={a.id} className="my-2 rounded-lg border border-line p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span><b>{a.qty} × {d?.food}</b> → {o?.name}</span>
                    <StatusChip status={a.status} />
                  </div>
                  <TaskActions allocation={a} />
                </div>
              )
            })
          )}
        </div>
      </div>
    </>
  )
}
