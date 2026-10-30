import { useMemo, useState } from 'react'
import { approveAllocation, cancelDonation } from '../lib/commands'
import { fmtTime } from '../lib/format'
import { rankRecipients } from '../lib/matching'
import { donationStatus } from '../lib/status'
import type { Donation } from '../lib/types'
import { useStore } from '../state/StoreProvider'
import { ErrorText, Muted, ScoreBreakdown, StatusChip, Timeline } from './ui'

/** Matching results + allocation approval + tracking for one donation. Re-mounted per donation (key). */
export default function DonationDetail({ donation: d }: { donation: Donation }) {
  const { state, now, run } = useStore()
  const status = donationStatus(d, state.allocs)
  const allocs = state.allocs.filter((a) => a.donationId === d.id)
  const result = useMemo(() => (allocs.length ? null : rankRecipients(d, state, state.dons, now)), [allocs.length, d, state, now])
  const [amounts, setAmounts] = useState<Record<string, string>>(() => {
    const r = rankRecipients(d, state, state.dons, Date.now())
    return Object.fromEntries(r.ok.map((m) => [m.org.id, String(m.suggested)]))
  })
  const [error, setError] = useState<string | null>(null)
  const timeline = state.log.filter((l) => l.donationId === d.id)

  function approve() {
    const nums = Object.fromEntries(Object.entries(amounts).map(([k, v]) => [k, Number(v) || 0]))
    setError(run((s, ctx) => approveAllocation(s, d.id, nums, ctx)))
  }

  return (
    <div className="card mt-3">
      <h3 className="font-serif text-lg font-bold text-forest">
        {d.food} <StatusChip status={status} />
      </h3>
      <Muted>
        {d.qty} {d.unit} · {d.diet} · {d.category} · prepared {fmtTime(d.preparedAt)} · collect by {fmtTime(d.deadline)}
      </Muted>

      {result && !d.cancelled && (
        <div className="mt-3">
          {result.ok.length ? (
            <>
              <h4 className="text-sm font-semibold text-forest">Ranked recipients</h4>
              {result.ok.map((m) => (
                <div key={m.org.id} className="my-2 rounded-lg border border-line p-3">
                  <div className="flex items-center justify-between gap-2">
                    <b>{m.org.name}</b>
                    <span className="rounded-full bg-teal px-2.5 py-0.5 text-xs font-medium text-white">{m.total}/100</span>
                  </div>
                  <ScoreBreakdown scores={m.scores} />
                  <Muted>{m.explanation}</Muted>
                  <label className="label" htmlFor={`al_${m.org.id}`}>Allocate (max {m.maxAlloc})</label>
                  <input
                    id={`al_${m.org.id}`}
                    type="number"
                    min={0}
                    max={m.maxAlloc}
                    className="field max-w-[140px]"
                    value={amounts[m.org.id] ?? '0'}
                    onChange={(e) => setAmounts((a) => ({ ...a, [m.org.id]: e.target.value }))}
                  />
                </div>
              ))}
              <Muted>
                Explanations are templates built from the computed scores (Gemini not connected). Splitting across recipients
                needs your approval below; the engine re-checks every cap when you approve.
              </Muted>
              <button type="button" className="btn mt-2" onClick={approve}>Approve allocation</button>
            </>
          ) : (
            <div className="rounded-lg border border-warn p-3 text-sm text-warn">
              <b>No suitable recipient found.</b> Try a later collection deadline, a different category, or contact community
              volunteers directly. N.E.S.T. will not invent a match.
            </div>
          )}
          {result.no.length > 0 && (
            <div className="mt-3">
              <h4 className="text-sm font-semibold text-forest">Not eligible</h4>
              {result.no.map((x) => (
                <Muted key={x.org.id}>✕ {x.org.name}: {x.reasons.join('; ')}</Muted>
              ))}
            </div>
          )}
        </div>
      )}

      {allocs.length > 0 && (
        <div className="mt-3 space-y-1.5">
          {allocs.map((a) => (
            <div key={a.id} className="text-sm">
              → {state.orgs.find((o) => o.id === a.orgId)?.name}: {a.qty} <StatusChip status={a.status} />
            </div>
          ))}
        </div>
      )}

      <ErrorText>{error}</ErrorText>
      <h4 className="mb-1 mt-4 text-sm font-semibold text-forest">Tracking</h4>
      <Timeline entries={timeline} />
      {!['DELIVERED', 'CANCELLED'].includes(status) && (
        <button
          type="button"
          className="btn-danger mt-3"
          onClick={() => setError(run((s, ctx) => cancelDonation(s, d.id, ctx)))}
        >
          Cancel donation
        </button>
      )}
    </div>
  )
}
