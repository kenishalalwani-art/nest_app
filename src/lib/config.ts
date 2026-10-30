import type { FactorScores, Urgency } from './types'

/**
 * Matching weights. These are illustrative design choices, NOT validated values.
 * They must sum to 1.
 */
export const WEIGHTS: Record<keyof FactorScores, number> = {
  urg: 0.3,
  dist: 0.25,
  qty: 0.2,
  comp: 0.15,
  cap: 0.1,
}

export const URGENCY_SCORE: Record<Urgency, number> = { critical: 100, high: 75, medium: 50, low: 25 }
/** Urgency score when the recipient has no open requirement for the category. */
export const NO_REQUIREMENT_URGENCY = 20
/** Compatibility score when the category is accepted but not currently requested. */
export const UNREQUESTED_COMPATIBILITY = 60

/** Travel assumptions (configurable, not measured). */
export const SPEED_KMH = 25
export const HANDLING_MIN = 15
export const VOLUNTEER_HANDLING_MIN = 10
/** Distance score loses this many points per km. */
export const DISTANCE_PENALTY_PER_KM = 7

/** Demo donor pickup location (Spice Route Restaurant, Jaipur). Geocoding arrives with the backend. */
export const DONOR_NAME = 'Spice Route Restaurant'
export const DONOR_LOCATION = { lat: 26.9124, lng: 75.7873 }

export const STORAGE_KEY = 'nest_v2'

export const MIN = 60_000
export const HOUR = 3_600_000
