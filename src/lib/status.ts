// Derived donation status, auto-expiry, alerts and admin stats. Ported from dstat/sweep/alerts/adminV.
import type { AppState, Donation, DonationStatus, Role, Allocation } from './types'

const FLOW = ['MATCHED', 'ACCEPTED', 'PICKUP ASSIGNED', 'COLLECTED'] as const

/** Donation status is derived from its allocations, never stored. */
export function donationStatus(d: Donation, allocs: Allocation[]): DonationStatus {
  const a = allocs.filter((x) => x.donationId === d.id)
  if (d.cancelled) return 'CANCELLED'
  if (!a.length) return 'LISTED'
  const live = a.filter((x) => x.status !== 'REJECTED')
  if (!live.length) return 'REJECTED'
  if (live.every((x) => x.status === 'DELIVERED')) return 'DELIVERED'
  const inFlow = live.filter((x) => (FLOW as readonly string[]).includes(x.status))
  if (inFlow.length) {
    return inFlow.slice().sort((x, y) => FLOW.indexOf(x.status as never) - FLOW.indexOf(y.status as never))[0].status
  }
  if (live.some((x) => x.status === 'DELIVERED')) return 'DELIVERED'
  return live.some((x) => x.status === 'FAILED DELIVERY') ? 'FAILED DELIVERY' : 'EXPIRED / WINDOW MISSED'
}

/** Mark allocations whose collection window has passed. Returns a new state only if something changed. */
export function sweepExpired(state: AppState, now: number): AppState {
  let changed = false
  const allocs = state.allocs.map((a) => {
    const d = state.dons.find((x) => x.id === a.donationId)
    if (d && ['MATCHED', 'ACCEPTED', 'PICKUP ASSIGNED'].includes(a.status) && now > d.deadline) {
      changed = true
      return { ...a, status: 'EXPIRED' as const }
    }
    return a
  })
  if (!changed) return state
  const log = [...state.log]
  allocs.forEach((a, i) => {
    if (a.status === 'EXPIRED' && state.allocs[i].status !== 'EXPIRED') {
      log.push({ t: now, actor: 'system', what: 'Collection window missed', donationId: a.donationId, allocationId: a.id })
    }
  })
  return { ...state, allocs, log }
}

export interface Alert {
  text: string
}

export function computeAlerts(state: AppState, now: number): Alert[] {
  const out: { roles: Role[]; orgId?: string; text: string }[] = []
  for (const a of state.allocs) {
    const d = state.dons.find((x) => x.id === a.donationId)
    const o = state.orgs.find((x) => x.id === a.orgId)
    if (!d || !o) continue
    const m = (d.deadline - now) / 60_000
    if (a.status === 'MATCHED' && m < 60 && m > 0) {
      out.push({ roles: ['ngo', 'admin'], orgId: a.orgId, text: `Unaccepted offer: ${a.qty} portions of ${d.food} to ${o.name}, ${Math.round(m)} min left` })
    }
    if (['ACCEPTED', 'PICKUP ASSIGNED'].includes(a.status) && m < 45 && m > 0) {
      out.push({ roles: ['volunteer', 'admin', 'ngo', 'donor'], orgId: a.orgId, text: `Collection deadline in ${Math.round(m)} min: ${d.food} → ${o.name} (${a.status.toLowerCase()})` })
    }
    if (a.status === 'EXPIRED') {
      out.push({ roles: ['admin', 'donor'], text: `Overdue: collection window missed for ${d.food} → ${o.name}` })
    }
  }
  return out
    .filter((x) => x.roles.includes(state.role) && (state.role !== 'ngo' || x.orgId === state.orgId))
    .map((x) => ({ text: x.text }))
}

export interface AdminStats {
  totalDonations: number
  portionsDelivered: number
  activeDonations: number
  pendingMatches: number
  successfulDeliveries: number
  failedOrMissed: number
  organisations: number
  verifiedOrgs: number
  activeVolunteers: number
  unmetRequirement: number
  avgMatchSeconds: number
  byStatus: Record<string, number>
  demandByCategory: Record<string, number>
}

const TERMINAL: DonationStatus[] = ['DELIVERED', 'CANCELLED', 'REJECTED', 'FAILED DELIVERY', 'EXPIRED / WINDOW MISSED']

export function adminStats(state: AppState): AdminStats {
  const by = (list: string[]) => state.allocs.filter((x) => list.includes(x.status))
  const delivered = by(['DELIVERED'])
  const byStatus: Record<string, number> = {}
  state.dons.forEach((d) => {
    const k = donationStatus(d, state.allocs)
    byStatus[k] = (byStatus[k] || 0) + 1
  })
  const demandByCategory: Record<string, number> = {}
  state.reqs.forEach((r) => {
    demandByCategory[r.category] = (demandByCategory[r.category] || 0) + r.qty
  })
  const matchTimes = state.allocs.map((a) => {
    const d = state.dons.find((x) => x.id === a.donationId)
    return d ? a.createdAt - d.createdAt : 0
  })
  return {
    totalDonations: state.dons.length,
    portionsDelivered: delivered.reduce((s, a) => s + a.qty, 0),
    activeDonations: state.dons.filter((d) => !TERMINAL.includes(donationStatus(d, state.allocs))).length,
    pendingMatches: by(['MATCHED']).length,
    successfulDeliveries: delivered.length,
    failedOrMissed: by(['FAILED DELIVERY', 'EXPIRED']).length,
    organisations: state.orgs.length,
    verifiedOrgs: state.orgs.filter((o) => o.verification === 'verified').length,
    activeVolunteers: state.vols.filter((v) => v.available).length,
    unmetRequirement: state.reqs.reduce((s, r) => s + r.qty, 0),
    avgMatchSeconds: matchTimes.length ? Math.round(matchTimes.reduce((s, x) => s + x, 0) / matchTimes.length / 1000) : 0,
    byStatus,
    demandByCategory,
  }
}
