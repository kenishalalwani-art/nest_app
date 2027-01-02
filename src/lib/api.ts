// Thin typed wrappers over the database functions. All business rules live in Postgres (supabase/migrations).
import { supabase } from './supabase'
import type { AvailableDonation, Directory, PublicImpact, RankRow, UserProfileData, Workspace } from './types'

/** Calls a database function and turns database errors into readable Error messages. */
async function rpc<T = unknown>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new Error(friendly(error.message))
  return data as T
}

function friendly(msg: string): string {
  if (/permission denied/i.test(msg)) return 'You do not have permission to do that.'
  if (/JWT|not authenticated/i.test(msg)) return 'Your session expired. Please sign in again.'
  return msg
}

export const errorMessage = (e: unknown): string => (e instanceof Error ? e.message : 'Something went wrong. Please try again.')

export const api = {
  workspace: async () => {
    await supabase.rpc('sweep_expired') // marks missed collection windows; safe and idempotent
    return rpc<Workspace>('get_workspace')
  },
  saveOrganisation: (p: Record<string, unknown>) => rpc<string>('save_organisation', { p }),
  saveVolunteer: (lat: number, lng: number, phone: string) => rpc<string>('save_volunteer', { p_lat: lat, p_lng: lng, p_phone: phone }),
  setAvailability: (v: boolean) => rpc('set_availability', { p_available: v }),
  updateName: (name: string) => rpc('update_my_name', { p_name: name }),
  postRequirement: (category: string, qty: number, urgency: string) =>
    rpc('post_requirement', { p_category: category, p_qty: qty, p_urgency: urgency }),
  deleteRequirement: (id: string) => rpc('delete_requirement', { p_id: id }),
  createDonation: (p: Record<string, unknown>) => rpc<string>('create_donation', { p }),
  rank: (donation: string) => rpc<RankRow[]>('rank_recipients', { p_donation: donation }),
  createMatches: (donation: string, alloc: Record<string, number>) => rpc<number>('create_matches', { p_donation: donation, p_alloc: alloc }),
  cancelDonation: (id: string) => rpc('cancel_donation', { p_donation: id }),
  respondOffer: (match: string, accept: boolean) => rpc('respond_offer', { p_match: match, p_accept: accept }),
  ownTransport: (match: string) => rpc('use_own_transport', { p_match: match }),
  takeTask: (match: string) => rpc('take_task', { p_match: match }),
  confirmCollection: (match: string) => rpc('confirm_collection', { p_match: match }),
  confirmDelivery: (match: string, code: string) => rpc<'ok' | 'wrong_code' | 'locked'>('confirm_delivery', { p_match: match, p_code: code }),
  reportFailed: (match: string) => rpc('report_failed_delivery', { p_match: match }),
  setOrgVerification: (org: string, status: string) => rpc('set_org_verification', { p_org: org, p_status: status }),
  setVolunteerVerification: (vol: string, status: string) => rpc('set_volunteer_verification', { p_volunteer: vol, p_status: status }),
  adminFailMatch: (match: string) => rpc('admin_fail_match', { p_match: match }),
  adminDirectory: () => rpc<Directory>('admin_directory'),
  adminUserProfile: (id: string) => rpc<UserProfileData>('admin_user_history', { p_user: id }),
  updateDonation: (p: Record<string, unknown>) => rpc('update_donation', { p }),
  ngoAvailable: () => rpc<AvailableDonation[]>('ngo_available_donations'),
  publicImpact: () => rpc<PublicImpact>('public_impact'),
  markNotificationsRead: () => rpc('mark_notifications_read'),
}

export interface AiDonationFields {
  food: string | null; quantity: number | null; unit: string | null; category: string | null; diet: string | null
  storage: string | null; handling: string | null; hours_until_deadline: number | null; hours_since_prepared: number | null
}
/** Optional AI reading of donation text. Returns null when the AI is unavailable so callers can use the rule-based parser. */
export async function extractDonationAI(text: string): Promise<AiDonationFields | null> {
  try {
    const { data, error } = await supabase.functions.invoke('extract-donation', { body: { text } })
    if (error || !data || typeof data !== 'object' || 'error' in data) return null
    return data as AiDonationFields
  } catch { return null }
}
