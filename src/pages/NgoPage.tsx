import { useState } from 'react'
import TaskActions from '../components/TaskActions'
import { Empty, ErrorText, Muted, PageTitle, StatusChip } from '../components/ui'
import { acceptOffer, ownTransport, postRequirement, rejectOffer } from '../lib/commands'
import { fmtTime, newHandoverCode } from '../lib/format'
import { usedCapacity } from '../lib/matching'
import { FOOD_CATEGORIES } from '../lib/types'
import type { FoodCategory, Urgency } from '../lib/types'
import { useStore } from '../state/StoreProvider'

export default function NgoPage() {
  const { state, patch, run } = useStore()
  const org = state.orgs.find((o) => o.id === state.orgId) ?? state.orgs[0]
  const offers = state.allocs.filter((a) => a.orgId === org.id).slice().reverse()
  const reqs = state.reqs.filter((r) => r.orgId === org.id && r.qty > 0)

  const [cat, setCat] = useState<FoodCategory>('Cooked meals')
  const [qty, setQty] = useState('')
  const [urgency, setUrgency] = useState<Urgency>('medium')
  const [reqError, setReqError] = useState<string | null>(null)
  const [offerError, setOfferError] = useState<string | null>(null)

  const free = org.capacity - usedCapacity(state.allocs, org.id)

  return (
    <>
      <PageTitle title="Recipient workspace" sub="Post what you need, then accept or reject matched donation offers." />
      <div className="card">
        <label className="label !mt-0" htmlFor="acct">Demo account</label>
        <select id="acct" className="field" value={org.id} onChange={(e) => patch({ orgId: e.target.value })}>
          {state.orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
        <Muted className="mt-2">
          {org.type} · <StatusChip status={org.verification} /> · accepts {org.categories.join(', ')} · capacity {org.capacity} ({free} free) ·{' '}
          {org.vegOnly ? 'vegetarian only' : 'veg & non-veg'} · {org.coldStorage ? 'cold storage' : 'no cold storage'}
        </Muted>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="card">
          <h2 className="font-serif text-lg font-bold text-forest">Post food requirement</h2>
          <label className="label" htmlFor="rc">Category</label>
          <select id="rc" className="field" value={cat} onChange={(e) => setCat(e.target.value as FoodCategory)}>
            {FOOD_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="rq">Portions needed</label>
              <input id="rq" type="number" min={1} className="field" value={qty} onChange={(e) => setQty(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="ru">Urgency</label>
              <select id="ru" className="field" value={urgency} onChange={(e) => setUrgency(e.target.value as Urgency)}>
                <option>critical</option><option>high</option><option>medium</option><option>low</option>
              </select>
            </div>
          </div>
          <ErrorText>{reqError}</ErrorText>
          <button
            type="button"
            className="btn mt-3"
            onClick={() => {
              const err = run((s, ctx) => postRequirement(s, org.id, cat, Number(qty), urgency, ctx))
              setReqError(err)
              if (!err) setQty('')
            }}
          >
            Post requirement
          </button>
          <h3 className="mb-1 mt-5 text-sm font-semibold text-forest">Open requirements</h3>
          {reqs.length ? reqs.map((r) => <Muted key={r.id}>{r.qty} × {r.category} · {r.urgency}</Muted>) : <Muted>None</Muted>}
        </div>

        <div className="card">
          <h2 className="font-serif text-lg font-bold text-forest">Donation offers &amp; deliveries</h2>
          <ErrorText>{offerError}</ErrorText>
          {offers.length === 0 ? (
            <Empty title="No offers yet" hint="Offers appear here once a donor approves an allocation to your organisation." />
          ) : (
            offers.map((a) => {
              const d = state.dons.find((x) => x.id === a.donationId)
              if (!d) return null
              return (
                <div key={a.id} className="my-2 rounded-lg border border-line p-3">
                  <div className="flex items-center justify-between gap-2">
                    <b>{a.qty} × {d.food}</b>
                    <StatusChip status={a.status} />
                  </div>
                  <Muted>Collect by {fmtTime(d.deadline)} · match score {a.score}</Muted>
                  {a.status === 'MATCHED' && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button type="button" className="btn mt-2" onClick={() => setOfferError(run((s, ctx) => acceptOffer(s, a.id, newHandoverCode(), ctx)))}>
                        Accept {a.qty}
                      </button>
                      <button type="button" className="btn-outline mt-2" onClick={() => setOfferError(run((s, ctx) => rejectOffer(s, a.id, ctx)))}>
                        Reject
                      </button>
                    </div>
                  )}
                  {a.status === 'ACCEPTED' && (
                    <>
                      <Muted className="mt-2">Waiting for a volunteer.</Muted>
                      <button type="button" className="btn-outline mt-2" onClick={() => setOfferError(run((s, ctx) => ownTransport(s, a.id, ctx)))}>
                        Use our own transport
                      </button>
                    </>
                  )}
                  {a.code && ['ACCEPTED', 'PICKUP ASSIGNED', 'COLLECTED'].includes(a.status) && (
                    <div className="mt-2 text-sm">
                      Handover code: <b className="font-mono text-base tracking-widest">{a.code}</b>{' '}
                      <span className="text-mute">(give to the courier at delivery)</span>
                    </div>
                  )}
                  {a.courier === 'own' && <TaskActions allocation={a} />}
                </div>
              )
            })
          )}
        </div>
      </div>
    </>
  )
}
