import { useEffect, useMemo, useState } from 'react'
import { api, errorMessage } from '../lib/api'
import { fmtTime, minutesLeft } from '../lib/format'
import type { DonorDonation, RankRow } from '../lib/types'
import { useWorkspace } from '../state/workspace-context'
import { ErrorText, Muted, Notice, ScoreBreakdown, Spinner, StatusChip, Timeline } from './ui'

const OPEN = new Set(['LISTED', 'EXPIRED'])

export default function DonationDetail({ donation: d }: { donation: DonorDonation }) {
  const { act, now } = useWorkspace()
  const [rows, setRows] = useState<RankRow[] | null>(null)
  const [alloc, setAlloc] = useState<Record<string, number>>({})
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const canMatch = d.status === 'LISTED' && d.matches.length === 0
  const left = minutesLeft(d.collection_deadline, now)

  useEffect(() => {
    if (!canMatch) return
    let live = true
    api.rank(d.id).then(
      (r) => {
        if (!live) return
        setRows(r)
        setAlloc(Object.fromEntries(r.filter((x) => x.eligible && x.suggested > 0).map((x) => [x.org_id, x.suggested])))
      },
      (e: unknown) => { if (live) setErr(errorMessage(e)) },
    )
    return () => { live = false }
  }, [canMatch, d.id])

  const total = useMemo(() => Object.values(alloc).reduce((a, b) => a + (b || 0), 0), [alloc])
  const eligible = rows?.filter((r) => r.eligible) ?? []
  const ineligible = rows?.filter((r) => !r.eligible) ?? []

  async function send() {
    setErr(null)
    const chosen = Object.fromEntries(Object.entries(alloc).filter(([, q]) => q > 0))
    if (!Object.keys(chosen).length) return setErr('Allocate a quantity to at least one organisation.')
    if (total > d.quantity) return setErr(`You allocated ${total} but only ${d.quantity} ${d.unit} are available.`)
    setBusy(true)
    const m = await act(() => api.createMatches(d.id, chosen).catch((x: unknown) => { throw new Error(errorMessage(x)) }))
    setBusy(false)
    if (m) setErr(m)
  }
  async function cancel() {
    if (!window.confirm('Cancel this donation? Any open offers will be withdrawn.')) return
    const m = await act(() => api.cancelDonation(d.id))
    if (m) setErr(m)
  }

  return (
    <div className="card mt-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-serif text-xl font-bold text-forest">{d.food}</h2>
          <Muted>
            {d.quantity} {d.unit} · {d.category} · {d.diet} · {d.storage === 'refrigerated' ? 'refrigerated' : 'room temperature'}
          </Muted>
          <Muted>Prepared {fmtTime(d.prepared_at)} · collect before {fmtTime(d.collection_deadline)}{left > 0 && !['DELIVERED', 'CANCELLED'].includes(d.status) ? ` (${left} min left)` : ''}</Muted>
          <Muted>Pickup: {d.address}</Muted>
        </div>
        <StatusChip status={d.status} />
      </div>
      <Notice>The collection deadline is a logistics window set by you. It is not a food-safety expiry.</Notice>

      {canMatch && (
        <>
          <h3 className="mt-4 font-serif text-lg font-bold text-forest">Recommended recipients</h3>
          <Muted>Ranked by rules in the database. Edit the split if you wish, then send the offers. Recipients must accept before anything happens.</Muted>
          {!rows && !err && <Spinner label="Ranking recipients…" />}
          {rows && eligible.length === 0 && <Notice tone="warn">No eligible organisation right now. Check that NGOs are verified, have an open requirement and are within reach before the deadline.</Notice>}
          {eligible.map((r, i) => (
            <div key={r.org_id} className="mt-2 rounded-lg border border-line p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><b>{i + 1}. {r.org_name}</b> <span className="text-sm text-mute">· score {Math.round(r.total ?? 0)} · {r.km} km · ~{r.mins} min</span></div>
                <label className="text-sm">Allocate
                  <input
                    aria-label={`Quantity for ${r.org_name}`} type="number" min={0} max={r.max_alloc}
                    className="field ml-2 inline-block !w-24" value={alloc[r.org_id] ?? 0}
                    onChange={(e) => setAlloc({ ...alloc, [r.org_id]: Math.max(0, Math.min(r.max_alloc, Number(e.target.value) || 0)) })}
                  />
                </label>
              </div>
              <ScoreBreakdown row={r} />
              {r.explanation && <Muted>{r.explanation}</Muted>}
              <Muted>Needs {r.need} · free capacity {r.free_cap} · max {r.max_alloc}</Muted>
            </div>
          ))}
          {eligible.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <b className={total > d.quantity ? 'text-bad' : ''}>Allocated {total} / {d.quantity} {d.unit}</b>
              <button type="button" className="btn" disabled={busy} onClick={() => void send()}>{busy ? 'Sending…' : 'Send offers'}</button>
            </div>
          )}
          {ineligible.length > 0 && (
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-mute">{ineligible.length} organisation(s) not eligible</summary>
              <ul className="mt-1 list-disc pl-5 text-mute">
                {ineligible.map((r) => <li key={r.org_id}><b>{r.org_name}</b>: {r.reasons.join('; ')}</li>)}
              </ul>
            </details>
          )}
        </>
      )}

      {d.matches.length > 0 && (
        <>
          <h3 className="mt-4 font-serif text-lg font-bold text-forest">Offers</h3>
          {d.matches.map((m) => (
            <div key={m.id} className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-3 text-sm">
              <div>
                <b>{m.org_name}</b> · {m.quantity} {d.unit}{m.score != null ? ` · score ${Math.round(m.score)}` : ''}
                <div className="text-mute">
                  {m.own_transport ? 'Recipient is collecting' : m.volunteer_name ? `Volunteer: ${m.volunteer_name}` : 'No courier yet'}
                </div>
              </div>
              <StatusChip status={m.status} />
            </div>
          ))}
        </>
      )}
      {OPEN.has(d.status) && d.matches.length > 0 && <Muted className="mt-2">All offers ended. You can list the food again with a new deadline.</Muted>}

      <h3 className="mt-4 font-serif text-lg font-bold text-forest">Timeline</h3>
      <Timeline entries={d.events} />
      <ErrorText>{err}</ErrorText>
      {!['DELIVERED', 'CANCELLED', 'EXPIRED'].includes(d.status) && <button type="button" className="btn-danger mt-4" onClick={() => void cancel()}>Cancel donation</button>}
    </div>
  )
}
