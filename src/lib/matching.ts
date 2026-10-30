// Deterministic matching engine. Ported from rank() in nest.html.
// Pure functions only: no React, no clock, no storage. AI never touches scores or eligibility.
// In Phase 2 this module moves server-side (Edge Function / RPC) unchanged.

import {
  DISTANCE_PENALTY_PER_KM,
  HANDLING_MIN,
  NO_REQUIREMENT_URGENCY,
  SPEED_KMH,
  UNREQUESTED_COMPATIBILITY,
  URGENCY_SCORE,
  WEIGHTS,
} from './config'
import { haversineKm, travelMinutes } from './geo'
import type {
  Allocation,
  AllocationStatus,
  Donation,
  FactorScores,
  Organisation,
  RankedMatch,
  RankResult,
  Requirement,
} from './types'

/** Statuses that still reserve recipient capacity and requirement quantity. */
export const ACTIVE_STATUSES: AllocationStatus[] = ['MATCHED', 'ACCEPTED', 'PICKUP ASSIGNED', 'COLLECTED']

export interface MatchContext {
  orgs: Organisation[]
  reqs: Requirement[]
  allocs: Allocation[]
}

/** Quantity already reserved at an organisation by pending/accepted/in-transit allocations. */
export function usedCapacity(allocs: Allocation[], orgId: string): number {
  return allocs.filter((a) => a.orgId === orgId && ACTIVE_STATUSES.includes(a.status)).reduce((s, a) => s + a.qty, 0)
}

/**
 * Quantity of a requirement already promised by in-flight allocations for the same
 * organisation and category. Subtracting this stops two donations in flight from
 * overshooting one need (fixes limitation #2 in the handoff).
 */
export function committedToRequirement(
  allocs: Allocation[],
  donations: Donation[],
  orgId: string,
  category: string,
): number {
  return allocs
    .filter((a) => a.orgId === orgId && ACTIVE_STATUSES.includes(a.status))
    .filter((a) => donations.find((d) => d.id === a.donationId)?.category === category)
    .reduce((s, a) => s + a.qty, 0)
}

const round1 = (n: number) => Math.round(n * 10) / 10

export function weightedTotal(s: FactorScores): number {
  return (Object.keys(WEIGHTS) as (keyof FactorScores)[]).reduce((t, k) => t + WEIGHTS[k] * s[k], 0)
}

/**
 * Rank eligible recipients for a donation.
 * Hard eligibility runs first; ineligible organisations are returned with stated reasons.
 */
export function rankRecipients(donation: Donation, ctx: MatchContext, donations: Donation[], now: number): RankResult {
  const minutesLeft = (donation.deadline - now) / 60_000
  const ok: RankedMatch[] = []
  const no: RankResult['no'] = []

  for (const org of ctx.orgs) {
    const reasons: string[] = []
    if (org.verification !== 'verified') reasons.push('Organisation not verified')
    if (!org.categories.includes(donation.category)) reasons.push('Does not accept ' + donation.category)
    if (donation.diet === 'Non-vegetarian' && org.vegOnly) reasons.push('Vegetarian-only kitchen')
    if (donation.storage === 'refrigerated' && !org.coldStorage) reasons.push('No cold storage for this food')
    const freeCapacity = org.capacity - usedCapacity(ctx.allocs, org.id)
    if (freeCapacity <= 0) reasons.push('No available capacity')
    const km = haversineKm(donation.lat, donation.lng, org.lat, org.lng)
    const mins = travelMinutes(km, SPEED_KMH, HANDLING_MIN)
    if (mins > minutesLeft) {
      reasons.push(`Cannot be collected in time (~${mins} min needed, ${Math.max(0, Math.round(minutesLeft))} left)`)
    }
    if (reasons.length) {
      no.push({ org, reasons })
      continue
    }

    // Open requirement = same category with demand left after subtracting in-flight allocations.
    const committed = (cat: string) => committedToRequirement(ctx.allocs, donations, org.id, cat)
    const requirement =
      ctx.reqs.find((r) => r.orgId === org.id && r.category === donation.category && r.qty - committed(r.category) > 0) ?? null
    const need = requirement ? requirement.qty - committed(requirement.category) : freeCapacity
    const maxAlloc = Math.min(donation.qty, need, freeCapacity)

    const scores: FactorScores = {
      urg: requirement ? URGENCY_SCORE[requirement.urgency] : NO_REQUIREMENT_URGENCY,
      dist: Math.max(0, 100 - km * DISTANCE_PENALTY_PER_KM),
      qty: (100 * Math.min(donation.qty, need)) / Math.max(donation.qty, need),
      comp: requirement ? 100 : UNREQUESTED_COMPATIBILITY,
      cap: 100 * Math.min(1, freeCapacity / donation.qty),
    }
    ok.push({
      org,
      scores,
      total: round1(weightedTotal(scores)),
      km: round1(km),
      mins,
      maxAlloc,
      freeCapacity,
      need,
      requirement,
      suggested: 0,
      explanation: '',
    })
  }

  ok.sort((a, b) => b.total - a.total)

  // Greedy suggested split in score order. The donor can edit and must approve.
  let remaining = donation.qty
  ok.forEach((m, i) => {
    m.suggested = Math.min(remaining, m.maxAlloc)
    remaining -= m.suggested
    m.explanation = explainMatch(m, i + 1, donation)
  })
  return { ok, no }
}

/** Template explanation built only from computed values (AI explanations arrive in Phase 4). */
export function explainMatch(m: RankedMatch, rank: number, donation: Donation): string {
  const need = m.requirement
    ? `Open need: ${m.need} portions, urgency ${m.requirement.urgency}.`
    : 'No open requirement posted; scored as low urgency.'
  return (
    `Ranked #${rank} (${m.total}/100). ${need} About ${m.km} km away, ~${m.mins} min including handling. ` +
    `Can take up to ${m.maxAlloc} of ${donation.qty} portions; ${m.freeCapacity} portions of capacity free.`
  )
}

/**
 * Server-style validation of a donor-approved split. Returns an error string or null.
 * Re-checks caps against the freshly computed ranking, never trusting client numbers.
 */
export function validateAllocation(result: RankResult, amounts: Record<string, number>, donationQty: number): string | null {
  let sum = 0
  let any = false
  for (const m of result.ok) {
    const v = amounts[m.org.id] ?? 0
    if (!Number.isInteger(v) || v < 0 || v > m.maxAlloc) {
      return `${m.org.name}: allocation must be a whole number between 0 and ${m.maxAlloc}.`
    }
    sum += v
    if (v > 0) any = true
  }
  if (sum > donationQty) return `Total allocation exceeds the ${donationQty} portions available.`
  if (!any) return 'Allocate a quantity to at least one recipient.'
  return null
}
