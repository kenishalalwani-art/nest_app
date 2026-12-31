/** Supabase connection. The publishable (anon) key is public by design: access is enforced by row-level security. */
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL ?? 'https://wmglclztxdjkpfmlnvnp.supabase.co'
export const SUPABASE_KEY: string =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_E_2l60FTYFHsfc1n1RZZGQ_BppcacSi'

/** Travel assumptions (estimates, not measured). Must match the SQL ranking function. */
export const SPEED_KMH = 25
export const VOLUNTEER_HANDLING_MIN = 10
export const MIN = 60_000
export const HOUR = 3_600_000
export const POLL_MS = 15_000

/** Weights shown in the UI. They are applied in the database function `_rank`. Design choices, not validated values. */
export const WEIGHT_LABELS = [
  { key: 's_urg', label: 'Urgency', weight: 30 },
  { key: 's_dist', label: 'Distance', weight: 25 },
  { key: 's_qty', label: 'Quantity', weight: 20 },
  { key: 's_comp', label: 'Category', weight: 15 },
  { key: 's_cap', label: 'Capacity', weight: 10 },
] as const
