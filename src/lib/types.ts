// Domain types for N.E.S.T. (Phase 1: local demo data, no backend).
// These mirror the future Supabase tables so the Phase 2 migration is a straight mapping.

export type Role = 'donor' | 'ngo' | 'volunteer' | 'admin'

export const FOOD_CATEGORIES = ['Cooked meals', 'Bakery', 'Packaged food', 'Produce', 'Dairy'] as const
export type FoodCategory = (typeof FOOD_CATEGORIES)[number]

export const UNITS = ['portions', 'boxes', 'meals', 'plates', 'packets', 'kg'] as const

export type DietType = 'Vegetarian' | 'Non-vegetarian'
export type Storage = 'ambient' | 'refrigerated'
export type Urgency = 'critical' | 'high' | 'medium' | 'low'
export type Verification = 'pending' | 'verified' | 'rejected'

export type AllocationStatus =
  | 'MATCHED'
  | 'ACCEPTED'
  | 'PICKUP ASSIGNED'
  | 'COLLECTED'
  | 'DELIVERED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'FAILED DELIVERY'

export type DonationStatus = AllocationStatus | 'LISTED' | 'EXPIRED / WINDOW MISSED'

export interface Organisation {
  id: string
  name: string
  type: string
  lat: number
  lng: number
  verification: Verification
  categories: FoodCategory[]
  capacity: number
  vegOnly: boolean
  coldStorage: boolean
}

export interface Requirement {
  id: string
  orgId: string
  category: FoodCategory
  /** Portions still needed. Reduced when a delivery completes. */
  qty: number
  urgency: Urgency
}

export interface Volunteer {
  id: string
  name: string
  lat: number
  lng: number
  available: boolean
}

export interface Donation {
  id: string
  food: string
  category: FoodCategory
  diet: DietType
  qty: number
  unit: string
  preparedAt: number
  storage: Storage
  handling: string
  address: string
  lat: number
  lng: number
  /** Collection deadline. This is NOT a food-safety expiry. */
  deadline: number
  description: string
  createdAt: number
  cancelled?: boolean
}

/** One allocation = one donation/recipient pair. The unit of matching, acceptance, pickup and delivery. */
export interface Allocation {
  id: string
  donationId: string
  orgId: string
  qty: number
  score: number
  explanation: string
  status: AllocationStatus
  /** 'own' = NGO collects itself; otherwise a volunteer id; null = unassigned. */
  courier: string | null
  /** 4-digit handover code, set on acceptance. Visible to the recipient only. */
  code: string | null
  createdAt: number
}

export interface LogEntry {
  t: number
  actor: string
  what: string
  donationId?: string
  allocationId?: string
}

export interface AppState {
  role: Role
  orgId: string
  volId: string
  selectedDonationId: string | null
  seq: number
  orgs: Organisation[]
  reqs: Requirement[]
  vols: Volunteer[]
  dons: Donation[]
  allocs: Allocation[]
  log: LogEntry[]
  /** SIMULATED weekday donation counts (Mon..Sun). Not real data. */
  hist: number[]
}

export interface FactorScores {
  urg: number
  dist: number
  qty: number
  comp: number
  cap: number
}

export interface RankedMatch {
  org: Organisation
  scores: FactorScores
  total: number
  km: number
  mins: number
  /** Max this recipient can take: min(donation qty, need, free capacity). */
  maxAlloc: number
  freeCapacity: number
  need: number
  requirement: Requirement | null
  /** Greedy suggested split in score order. Donor may edit. */
  suggested: number
  explanation: string
}

export interface Ineligible {
  org: Organisation
  reasons: string[]
}

export interface RankResult {
  ok: RankedMatch[]
  no: Ineligible[]
}

export type Result = { ok: true; state: AppState } | { ok: false; error: string }
