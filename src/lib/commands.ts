// Pure state transitions. Every status change is validated against the allowed transitions
// and logged with timestamp + responsible account. In Phase 2 these become Postgres
// functions / Edge Functions; the rules stay the same.
import { DONOR_LOCATION, DONOR_NAME } from './config'
import { ACTIVE_STATUSES, rankRecipients, validateAllocation } from './matching'
import type { Allocation, AllocationStatus, AppState, Donation, DietType, FoodCategory, Result, Storage, Urgency, Verification } from './types'

export interface Ctx {
  now: number
  /** Responsible account recorded in the audit log. */
  actor: string
}

const fail = (error: string): Result => ({ ok: false, error })
const done = (state: AppState): Result => ({ ok: true, state })

/** Allowed allocation status transitions (server-side rule, not just UI). */
export const TRANSITIONS: Record<AllocationStatus, AllocationStatus[]> = {
  MATCHED: ['ACCEPTED', 'REJECTED', 'CANCELLED', 'EXPIRED'],
  ACCEPTED: ['PICKUP ASSIGNED', 'CANCELLED', 'EXPIRED'],
  'PICKUP ASSIGNED': ['COLLECTED', 'CANCELLED', 'EXPIRED'],
  COLLECTED: ['DELIVERED', 'FAILED DELIVERY'],
  DELIVERED: [],
  REJECTED: [],
  CANCELLED: [],
  EXPIRED: [],
  'FAILED DELIVERY': [],
}

export const actorName = (s: AppState): string =>
  s.role === 'donor'
    ? `${DONOR_NAME} (donor)`
    : s.role === 'ngo'
      ? (s.orgs.find((o) => o.id === s.orgId)?.name ?? 'NGO')
      : s.role === 'volunteer'
        ? (s.vols.find((v) => v.id === s.volId)?.name ?? 'Volunteer')
        : 'Admin'

function transition(s: AppState, aid: string, to: AllocationStatus, what: string, ctx: Ctx, patch: Partial<Allocation> = {}): Result {
  const a = s.allocs.find((x) => x.id === aid)
  if (!a) return fail('Allocation not found.')
  if (!TRANSITIONS[a.status].includes(to)) return fail(`Cannot change status from ${a.status} to ${to}.`)
  let reqs = s.reqs
  if (to === 'DELIVERED') {
    const cat = s.dons.find((d) => d.id === a.donationId)?.category
    const r = s.reqs.find((r) => r.orgId === a.orgId && r.category === cat && r.qty > 0)
    if (r) reqs = s.reqs.map((x) => (x.id === r.id ? { ...x, qty: Math.max(0, x.qty - a.qty) } : x))
  }
  return done({
    ...s,
    reqs,
    allocs: s.allocs.map((x) => (x.id === aid ? { ...x, ...patch, status: to } : x)),
    log: [...s.log, { t: ctx.now, actor: ctx.actor, what, donationId: a.donationId, allocationId: aid }],
  })
}

export interface DonationInput {
  food: string
  category: FoodCategory
  diet: DietType
  qty: number
  unit: string
  preparedAt: number
  storage: Storage
  handling: string
  address: string
  deadline: number
  description: string
  confirmed: boolean
}

export function listDonation(s: AppState, i: DonationInput, ctx: Ctx): Result {
  if (!i.food.trim() || !(i.qty > 0) || !i.address.trim() || Number.isNaN(i.deadline) || Number.isNaN(i.preparedAt)) {
    return fail('Please complete food name, quantity, preparation time, pickup address and deadline.')
  }
  if (!Number.isInteger(i.qty)) return fail('Quantity must be a whole number.')
  if (i.deadline <= ctx.now) return fail('Collection deadline must be in the future.')
  if (i.deadline <= i.preparedAt) return fail('Collection deadline must be after the preparation time.')
  if (!i.confirmed) return fail('Please confirm the details are accurate. N.E.S.T. does not certify food safety.')
  const id = 'd' + s.seq
  const d: Donation = {
    id,
    food: i.food.trim(),
    category: i.category,
    diet: i.diet,
    qty: i.qty,
    unit: i.unit,
    preparedAt: i.preparedAt,
    storage: i.storage,
    handling: i.handling.trim(),
    address: i.address.trim(),
    lat: DONOR_LOCATION.lat,
    lng: DONOR_LOCATION.lng,
    deadline: i.deadline,
    description: i.description.trim(),
    createdAt: ctx.now,
  }
  return done({
    ...s,
    seq: s.seq + 1,
    selectedDonationId: id,
    dons: [...s.dons, d],
    log: [...s.log, { t: ctx.now, actor: ctx.actor, what: 'Donation listed', donationId: id }],
  })
}

/** Donor approves a (possibly edited) split. Caps are recomputed here, not trusted from the form. */
export function approveAllocation(s: AppState, donationId: string, amounts: Record<string, number>, ctx: Ctx): Result {
  const d = s.dons.find((x) => x.id === donationId)
  if (!d) return fail('Donation not found.')
  if (d.cancelled) return fail('This donation was cancelled.')
  if (s.allocs.some((a) => a.donationId === donationId && ACTIVE_STATUSES.includes(a.status))) {
    return fail('This donation already has an active allocation.')
  }
  const result = rankRecipients(d, s, s.dons, ctx.now)
  const err = validateAllocation(result, amounts, d.qty)
  if (err) return fail(err)
  let seq = s.seq
  const created: Allocation[] = []
  const log = [...s.log]
  for (const m of result.ok) {
    const v = amounts[m.org.id] ?? 0
    if (v <= 0) continue
    const a: Allocation = {
      id: 'a' + seq++,
      donationId,
      orgId: m.org.id,
      qty: v,
      score: m.total,
      explanation: m.explanation,
      status: 'MATCHED',
      courier: null,
      code: null,
      createdAt: ctx.now,
    }
    created.push(a)
    log.push({ t: ctx.now, actor: ctx.actor, what: `Allocated ${v} to ${m.org.name} (score ${m.total})`, donationId, allocationId: a.id })
  }
  return done({ ...s, seq, allocs: [...s.allocs, ...created], log })
}

export function cancelDonation(s: AppState, donationId: string, ctx: Ctx): Result {
  const d = s.dons.find((x) => x.id === donationId)
  if (!d) return fail('Donation not found.')
  if (s.allocs.some((a) => a.donationId === donationId && a.status === 'COLLECTED')) {
    return fail('Food is already collected; report a failed delivery instead of cancelling.')
  }
  return done({
    ...s,
    dons: s.dons.map((x) => (x.id === donationId ? { ...x, cancelled: true } : x)),
    allocs: s.allocs.map((a) => (a.donationId === donationId && ['MATCHED', 'ACCEPTED', 'PICKUP ASSIGNED'].includes(a.status) ? { ...a, status: 'CANCELLED' as const } : a)),
    log: [...s.log, { t: ctx.now, actor: ctx.actor, what: 'Donation cancelled', donationId }],
  })
}

/** `code` is generated by the caller so this function stays pure/testable. */
export const acceptOffer = (s: AppState, aid: string, code: string, ctx: Ctx): Result =>
  transition(s, aid, 'ACCEPTED', 'Accepted offer', ctx, { code })
export const rejectOffer = (s: AppState, aid: string, ctx: Ctx): Result => transition(s, aid, 'REJECTED', 'Rejected offer', ctx)
export const ownTransport = (s: AppState, aid: string, ctx: Ctx): Result =>
  transition(s, aid, 'PICKUP ASSIGNED', 'NGO arranged own transport', ctx, { courier: 'own' })

export function takeTask(s: AppState, aid: string, volunteerId: string, ctx: Ctx): Result {
  const a = s.allocs.find((x) => x.id === aid)
  if (!a) return fail('Allocation not found.')
  if (a.courier) return fail('This task has already been taken.')
  const v = s.vols.find((x) => x.id === volunteerId)
  if (!v?.available) return fail('You must be available to accept tasks.')
  return transition(s, aid, 'PICKUP ASSIGNED', 'Volunteer accepted pickup task', ctx, { courier: volunteerId })
}

export const confirmCollection = (s: AppState, aid: string, ctx: Ctx): Result =>
  transition(s, aid, 'COLLECTED', 'Pickup confirmed', ctx)

export function confirmDelivery(s: AppState, aid: string, code: string, ctx: Ctx): Result {
  const a = s.allocs.find((x) => x.id === aid)
  if (!a) return fail('Allocation not found.')
  if (a.status !== 'COLLECTED') return fail('Delivery can only be confirmed after collection.')
  if (!a.code || code.trim() !== a.code) return fail('Handover code does not match. Ask the NGO for the 4-digit code.')
  return transition(s, aid, 'DELIVERED', 'Delivery confirmed with handover code', ctx)
}

export const reportFailedDelivery = (s: AppState, aid: string, ctx: Ctx): Result =>
  transition(s, aid, 'FAILED DELIVERY', 'Delivery failed / reported', ctx)

export function postRequirement(s: AppState, orgId: string, category: FoodCategory, qty: number, urgency: Urgency, ctx: Ctx): Result {
  if (!(qty > 0) || !Number.isInteger(qty)) return fail('Enter a positive whole number of portions.')
  const org = s.orgs.find((o) => o.id === orgId)
  if (!org) return fail('Organisation not found.')
  if (org.verification !== 'verified') return fail('Only verified organisations can post requirements.')
  return done({
    ...s,
    seq: s.seq + 1,
    reqs: [...s.reqs, { id: 'r' + s.seq, orgId, category, qty, urgency }],
    log: [...s.log, { t: ctx.now, actor: ctx.actor, what: `Posted requirement: ${qty} × ${category} (${urgency})` }],
  })
}

export function setVerification(s: AppState, orgId: string, v: Verification, ctx: Ctx): Result {
  if (s.role !== 'admin') return fail('Only an administrator can change verification.')
  const org = s.orgs.find((o) => o.id === orgId)
  if (!org) return fail('Organisation not found.')
  return done({
    ...s,
    orgs: s.orgs.map((o) => (o.id === orgId ? { ...o, verification: v } : o)),
    log: [...s.log, { t: ctx.now, actor: ctx.actor, what: `${org.name}: verification set to ${v}` }],
  })
}

export function toggleAvailability(s: AppState, volId: string): Result {
  return done({ ...s, vols: s.vols.map((v) => (v.id === volId ? { ...v, available: !v.available } : v)) })
}
