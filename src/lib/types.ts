export const FOOD_CATEGORIES = ['Cooked meals', 'Bakery', 'Packaged food', 'Produce', 'Dairy'] as const
export type FoodCategory = (typeof FOOD_CATEGORIES)[number]
export const UNITS = ['portions', 'boxes', 'meals', 'plates', 'packets', 'kg'] as const
export type DietType = 'Vegetarian' | 'Non-vegetarian'
export type Storage = 'ambient' | 'refrigerated'
export type Urgency = 'critical' | 'high' | 'medium' | 'low'
export type Verification = 'pending' | 'verified' | 'rejected'
export type Role = 'donor' | 'ngo' | 'volunteer' | 'admin'

export const DONOR_SUBTYPES = ['Restaurant', 'Hotel', 'Canteen', 'Event venue', 'Hostel', 'Bakery', 'Other'] as const
export const NGO_SUBTYPES = ['NGO', 'Shelter', 'Community kitchen', 'Orphanage', 'Old-age home', 'Other'] as const

export interface Profile { id: string; full_name: string; role: Role; email: string | null }
export interface Notice { id: string; title: string; message: string; is_read: boolean; created_at: string }
export interface Organisation {
  id: string; name: string; organisation_type: 'donor' | 'ngo'; subtype: string | null; address: string | null; city: string | null
  phone: string | null; latitude: number | null; longitude: number | null; verification: Verification
  categories: string[]; capacity: number; vegetarian_only: boolean; has_cold_storage: boolean; created_at: string
}
export interface TimelineEvent { at: string; actor: string; what: string }

export interface DonorMatch {
  id: string; organisation_id: string; org_name: string; quantity: number; status: string; score: number | null
  explanation: string | null; own_transport: boolean; volunteer_name: string | null
}
export interface DonorDonation {
  id: string; food: string; category: FoodCategory; diet: DietType; quantity: number; unit: string; prepared_at: string
  storage: Storage; handling: string | null; address: string; latitude: number | null; longitude: number | null
  collection_deadline: string; description: string | null; status: string; created_at: string
  matches: DonorMatch[]; events: TimelineEvent[]
}
export interface Offer {
  id: string; quantity: number; status: string; score: number | null; explanation: string | null; own_transport: boolean
  created_at: string; food: string; category: string; diet: string; unit: string; collection_deadline: string
  pickup_address: string; pickup_lat: number | null; pickup_lng: number | null; donor_name: string | null
  handover_code: string | null; volunteer_name: string | null
}
export interface Requirement { id: string; category: string; quantity: number; urgency: Urgency }
export interface VolunteerRec {
  id: string; latitude: number | null; longitude: number | null; available: boolean; verification: Verification; phone: string | null
}
export interface Task {
  id: string; quantity: number; food: string; unit: string; collection_deadline: string; pickup_address: string
  pickup_lat: number | null; pickup_lng: number | null; dropoff_name: string; dropoff_address: string | null
  dropoff_lat: number | null; dropoff_lng: number | null; status?: string; created_at?: string
}
export interface AdminOrg {
  id: string; name: string; type: string; subtype: string | null; address: string | null; verification: Verification
  capacity: number; categories: string[]; owner_name: string; owner_email: string | null; created_at: string
}
export interface AdminVolunteer {
  id: string; name: string; email: string | null; phone: string | null; verification: Verification; available: boolean; created_at: string
}
export interface AdminStats {
  total_donations: number; portions_delivered: number; active_donations: number; pending_matches: number
  successful_deliveries: number; failed_or_missed: number; organisations: number; verified_orgs: number
  active_volunteers: number; unmet_requirement: number; users: number
}
export interface AttentionItem {
  id: string; status: string; quantity: number; food: string; org_name: string; created_at: string; wrong_code_attempts: number | null
}

/** Result of get_workspace(): fields depend on the signed-in role. */
export interface Workspace {
  profile: Profile
  notifications: Notice[]
  organisation?: Organisation | null
  donations?: DonorDonation[]
  free_capacity?: number
  requirements?: Requirement[]
  offers?: Offer[]
  volunteer?: VolunteerRec | null
  open_tasks?: Task[]
  my_tasks?: Task[]
  stats?: AdminStats
  by_status?: Record<string, number>
  demand_by_category?: Record<string, number>
  weekday_counts?: number[]
  organisations?: AdminOrg[]
  volunteers?: AdminVolunteer[]
  attention?: AttentionItem[]
  events?: TimelineEvent[]
}

export interface RankRow {
  org_id: string; org_name: string; eligible: boolean; reasons: string[]; total: number | null
  s_urg: number | null; s_dist: number | null; s_qty: number | null; s_comp: number | null; s_cap: number | null
  km: number | null; mins: number | null; max_alloc: number; free_cap: number; need: number; req_urgency: string | null
  suggested: number; explanation: string | null
}

export interface DirectoryUser {
  id: string; name: string; role: Role; email: string | null; created_at: string; org_id: string | null; vol_id: string | null; org_name: string | null
  subtype: string | null; verification: Verification | null; address: string | null; phone: string | null; available: boolean | null
}
/** One donation x allocation row, as returned by the admin history functions. */
export interface HistoryRow {
  donation_id: string; food: string; category: string; unit: string; donation_qty: number; donation_created: string; collection_deadline: string
  donation_status: string; donor_id: string; donor_name: string; donor_org: string
  match_id: string | null; allocated_quantity: number | null; match_status: string | null; match_created: string | null; accepted_at: string | null
  ngo_user_id: string | null; ngo_name: string | null; delivery_status: string | null; collected_at: string | null; delivered_at: string | null
  vol_user_id: string | null; vol_name: string | null
}
export interface Directory {
  users: DirectoryUser[]
  donations: Pick<HistoryRow, 'donation_id' | 'food' | 'category' | 'unit' | 'donation_qty' | 'donation_created' | 'collection_deadline' | 'donation_status' | 'donor_id' | 'donor_name' | 'donor_org'>[]
  allocations: HistoryRow[]
}
export interface UserProfileData {
  profile: { id: string; full_name: string; role: Role; email: string | null; created_at: string; last_sign_in_at: string | null; email_confirmed: boolean }
  organisation: Organisation | null
  volunteer: (VolunteerRec & { created_at?: string }) | null
  stats: Record<string, number>
  rows: HistoryRow[]
  row_total: number
  requirements: { id: string; category: string; quantity: number; urgency: Urgency; created_at: string }[]
}
export interface AvailableDonation {
  id: string; food: string; category: string; diet: string; quantity: number; unit: string; collection_deadline: string; storage: string
  donor_name: string; km: number; mins: number; score: number; max_alloc: number
}
export interface PublicImpact {
  portions_delivered: number; deliveries_completed: number; donations_listed: number; verified_organisations: number; verified_volunteers: number
}
