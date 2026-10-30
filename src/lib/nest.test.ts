import { describe, expect, it } from 'vitest'
import {
  acceptOffer, approveAllocation, cancelDonation, confirmCollection, confirmDelivery,
  listDonation, ownTransport, rejectOffer, reportFailedDelivery, setVerification, takeTask,
} from './commands'
import type { Ctx, DonationInput } from './commands'
import { HOUR, MIN } from './config'
import { rankRecipients, usedCapacity } from './matching'
import { parseDonationText, SAMPLE_TEXT } from './parser'
import { seedState } from './seed'
import { adminStats, computeAlerts, donationStatus, sweepExpired } from './status'
import type { AppState, Donation, Result } from './types'

const NOW = new Date(2026, 9, 30, 11, 0, 0).getTime() // 11:00 local
const ctx = (t = NOW, actor = 'tester'): Ctx => ({ now: t, actor })

function must(r: Result): AppState {
  if (r.ok === false) throw new Error('Expected ok, got error: ' + r.error)
  return r.state
}

const input = (over: Partial<DonationInput> = {}): DonationInput => ({
  food: 'Vegetarian lunch boxes', category: 'Cooked meals', diet: 'Vegetarian', qty: 120, unit: 'boxes',
  preparedAt: NOW - 2 * HOUR, storage: 'ambient', handling: 'covered', address: 'Spice Route Restaurant, C-Scheme, Jaipur',
  deadline: NOW + 4 * HOUR, description: '', confirmed: true, ...over,
})

function listed(over: Partial<DonationInput> = {}): { s: AppState; d: Donation } {
  const s = must(listDonation(seedState(), input(over), ctx()))
  return { s, d: s.dons[s.dons.length - 1] }
}

describe('parser (rule-based fallback)', () => {
  it('extracts the sample text', () => {
    const p = parseDonationText(SAMPLE_TEXT, NOW)
    expect(p.qty).toBe(120)
    expect(p.unit).toBe('boxes')
    expect(p.diet).toBe('Vegetarian')
    expect(p.preparedAt).toBe(new Date(2026, 9, 30, 13, 0).getTime())
    expect(p.deadline).toBe(new Date(2026, 9, 30, 17, 0).getTime())
    expect(p.storage).toBe('ambient')
    expect(p.handling).toBe('Stored in covered containers')
    expect(p.notes).toEqual([])
  })
  it('moves a passed deadline to now+4h and warns', () => {
    const late = new Date(2026, 9, 30, 18, 0).getTime()
    const p = parseDonationText(SAMPLE_TEXT, late)
    expect(p.deadline).toBe(late + 4 * HOUR)
    expect(p.notes.some((n) => n.startsWith('deadline'))).toBe(true)
  })
  it('reports missing fields instead of guessing', () => {
    const p = parseDonationText('some food available', NOW)
    expect(p.qty).toBeUndefined()
    expect(p.notes).toContain('quantity')
    expect(p.notes).toContain('collection deadline')
  })
})

describe('matching engine (numbers from the handoff smoke test)', () => {
  it('ranks Seva 73.3, Asha 72.4, Hope 62.8 and rejects the unverified org', () => {
    const { s, d } = listed()
    const r = rankRecipients(d, s, s.dons, NOW)
    expect(r.ok.map((m) => m.org.id)).toEqual(['o2', 'o1', 'o3'])
    expect(r.ok.map((m) => m.total)).toEqual([73.3, 72.4, 62.8])
    const green = r.no.find((x) => x.org.id === 'o4')
    expect(green?.reasons).toContain('Organisation not verified')
  })
  it('suggests a greedy split of 100 to Seva and 20 to Asha', () => {
    const { s, d } = listed()
    const r = rankRecipients(d, s, s.dons, NOW)
    expect(r.ok.map((m) => m.suggested)).toEqual([100, 20, 0])
  })
  it('excludes veg-only recipients for non-vegetarian food', () => {
    const { s, d } = listed({ diet: 'Non-vegetarian' })
    const r = rankRecipients(d, s, s.dons, NOW)
    expect(r.ok.map((m) => m.org.id)).toEqual(['o2'])
    expect(r.no.filter((x) => x.reasons.includes('Vegetarian-only kitchen')).length).toBe(2)
  })
  it('requires cold storage for refrigerated food', () => {
    const { s, d } = listed({ storage: 'refrigerated' })
    const r = rankRecipients(d, s, s.dons, NOW)
    expect(r.no.find((x) => x.org.id === 'o3')?.reasons).toContain('No cold storage for this food')
  })
  it('excludes recipients that cannot collect before the deadline', () => {
    const { s, d } = listed({ deadline: NOW + 20 * MIN })
    const r = rankRecipients(d, s, s.dons, NOW)
    expect(r.ok.length).toBe(0)
    expect(r.no.some((x) => x.reasons.some((t) => t.startsWith('Cannot be collected in time')))).toBe(true)
  })
  it('returns no matches (never invents one) when no category fits', () => {
    const { s, d } = listed({ category: 'Bakery', qty: 10 })
    const r = rankRecipients(d, s, s.dons, NOW)
    // Only Asha accepts Bakery; with a 20-minute window nobody is feasible
    const tight = listed({ category: 'Dairy', qty: 10, deadline: NOW + 10 * MIN })
    expect(rankRecipients(tight.d, tight.s, tight.s.dons, NOW).ok).toEqual([])
    expect(r.ok.map((m) => m.org.id)).toEqual(['o1'])
  })
})

describe('allocation safety', () => {
  it('rejects allocations above a recipient cap or above the donation total', () => {
    const { s, d } = listed()
    expect(approveAllocation(s, d.id, { o2: 101 }, ctx()).ok).toBe(false)
    expect(approveAllocation(s, d.id, { o2: 100, o1: 60 }, ctx()).ok).toBe(false)
    expect(approveAllocation(s, d.id, { o2: 1.5 }, ctx()).ok).toBe(false)
    expect(approveAllocation(s, d.id, {}, ctx()).ok).toBe(false)
  })
  it('does not let an unverified organisation receive an allocation', () => {
    const { s, d } = listed()
    // o4 is unverified, so it is not in the eligible list: the request is refused, nothing is created.
    expect(approveAllocation(s, d.id, { o4: 10 }, ctx()).ok).toBe(false)
    // Mixed request: the ineligible org is ignored, only eligible allocations are created.
    const st = must(approveAllocation(s, d.id, { o4: 10, o2: 10 }, ctx()))
    expect(st.allocs.map((a) => a.orgId)).toEqual(['o2'])
  })
  it('prevents a second donation overshooting a need that is already committed', () => {
    const { s, d } = listed()
    const s2 = must(approveAllocation(s, d.id, { o2: 100, o1: 20 }, ctx()))
    expect(usedCapacity(s2.allocs, 'o2')).toBe(100)
    const s3 = must(listDonation(s2, input({ qty: 60 }), ctx()))
    const d2 = s3.dons[s3.dons.length - 1]
    const r = rankRecipients(d2, s3, s3.dons, NOW)
    const seva = r.ok.find((m) => m.org.id === 'o2')!
    expect(seva.requirement).toBeNull() // Seva's 100-portion need is fully committed
    expect(seva.freeCapacity).toBe(50)
    const asha = r.ok.find((m) => m.org.id === 'o1')!
    expect(asha.need).toBe(40) // 60 needed minus 20 committed
    expect(asha.maxAlloc).toBe(40)
  })
})

describe('full donation flow (mirrors tests/smoke-test.js)', () => {
  it('list → approve split → accept → volunteer → collect → deliver → stats', () => {
    const { s, d } = listed()
    let st = must(approveAllocation(s, d.id, { o2: 100, o1: 20 }, ctx()))
    expect(donationStatus(d, st.allocs)).toBe('MATCHED')
    const [seva, asha] = st.allocs
    st = must(acceptOffer(st, seva.id, '4242', ctx(NOW + MIN)))
    st = must(acceptOffer(st, asha.id, '1111', ctx(NOW + MIN)))
    expect(acceptOffer(st, seva.id, '9999', ctx()).ok).toBe(false) // duplicate acceptance blocked
    st = must(takeTask(st, seva.id, 'v1', ctx()))
    expect(takeTask(st, seva.id, 'v2', ctx()).ok).toBe(false) // already taken
    expect(confirmDelivery(st, seva.id, '4242', ctx()).ok).toBe(false) // not collected yet
    st = must(confirmCollection(st, seva.id, ctx()))
    expect(confirmDelivery(st, seva.id, '0000', ctx()).ok).toBe(false) // wrong code
    st = must(confirmDelivery(st, seva.id, '4242', ctx()))
    expect(st.allocs.find((a) => a.id === seva.id)!.status).toBe('DELIVERED')
    expect(st.reqs.find((r) => r.id === 'r2')!.qty).toBe(0)

    const stats = adminStats(st)
    expect(stats.portionsDelivered).toBe(100)
    expect(stats.successfulDeliveries).toBe(1)
    expect(stats.failedOrMissed).toBe(0)
    expect(stats.unmetRequirement).toBe(100)
    // every transition was logged with an actor
    expect(st.log.every((l) => l.actor.length > 0)).toBe(true)
    expect(st.log.filter((l) => l.allocationId === seva.id).length).toBeGreaterThanOrEqual(5)
  })

  it('NGO can use own transport; rejected and failed paths work', () => {
    const { s, d } = listed()
    let st = must(approveAllocation(s, d.id, { o2: 100, o1: 20 }, ctx()))
    const [seva, asha] = st.allocs
    st = must(rejectOffer(st, asha.id, ctx()))
    st = must(acceptOffer(st, seva.id, '2222', ctx()))
    st = must(ownTransport(st, seva.id, ctx()))
    st = must(confirmCollection(st, seva.id, ctx()))
    st = must(reportFailedDelivery(st, seva.id, ctx()))
    expect(adminStats(st).failedOrMissed).toBe(1)
    expect(reportFailedDelivery(st, seva.id, ctx()).ok).toBe(false) // terminal state
  })

  it('cancelling releases capacity and is blocked after collection', () => {
    const { s, d } = listed()
    let st = must(approveAllocation(s, d.id, { o2: 100 }, ctx()))
    const a = st.allocs[0]
    st = must(acceptOffer(st, a.id, '3333', ctx()))
    st = must(takeTask(st, a.id, 'v1', ctx()))
    const c = must(confirmCollection(st, a.id, ctx()))
    expect(cancelDonation(c, d.id, ctx()).ok).toBe(false)
    const x = must(cancelDonation(st, d.id, ctx()))
    expect(donationStatus(x.dons[0], x.allocs)).toBe('CANCELLED')
    expect(usedCapacity(x.allocs, 'o2')).toBe(0)
  })
})

describe('validation, expiry and alerts', () => {
  it('validates the donation form server-style', () => {
    const s = seedState()
    expect(listDonation(s, input({ confirmed: false }), ctx()).ok).toBe(false)
    expect(listDonation(s, input({ qty: 0 }), ctx()).ok).toBe(false)
    expect(listDonation(s, input({ deadline: NOW - 1 }), ctx()).ok).toBe(false)
    expect(listDonation(s, input({ deadline: NOW + HOUR, preparedAt: NOW + 2 * HOUR }), ctx()).ok).toBe(false)
  })
  it('expires missed collection windows and alerts the donor', () => {
    const { s, d } = listed()
    let st = must(approveAllocation(s, d.id, { o2: 100, o1: 20 }, ctx()))
    st = sweepExpired(st, NOW + 5 * HOUR)
    expect(st.allocs.every((a) => a.status === 'EXPIRED')).toBe(true)
    expect(donationStatus(d, st.allocs)).toBe('EXPIRED / WINDOW MISSED')
    expect(computeAlerts({ ...st, role: 'donor' }, NOW + 5 * HOUR).length).toBe(2)
    expect(sweepExpired(st, NOW + 6 * HOUR)).toBe(st) // idempotent
  })
  it('alerts NGOs about unaccepted offers under 60 minutes, scoped to their own org', () => {
    const { s, d } = listed({ deadline: NOW + 50 * MIN })
    const st = must(approveAllocation(s, d.id, { o2: 50 }, ctx()))
    expect(computeAlerts({ ...st, role: 'ngo', orgId: 'o2' }, NOW).length).toBe(1)
    expect(computeAlerts({ ...st, role: 'ngo', orgId: 'o1' }, NOW).length).toBe(0)
  })
  it('only admins can verify organisations', () => {
    const s = seedState()
    expect(setVerification({ ...s, role: 'donor' }, 'o4', 'verified', ctx()).ok).toBe(false)
    const st = must(setVerification({ ...s, role: 'admin' }, 'o4', 'verified', ctx()))
    expect(st.orgs.find((o) => o.id === 'o4')!.verification).toBe('verified')
  })
})
