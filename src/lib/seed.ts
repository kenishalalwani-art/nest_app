// LOCAL DEMO DATA. Replaced by Supabase records in Phase 2.
import type { AppState } from './types'

export function seedState(): AppState {
  return {
    role: 'donor',
    orgId: 'o1',
    volId: 'v1',
    selectedDonationId: null,
    seq: 10,
    orgs: [
      { id: 'o1', name: 'Asha Kiran Shelter', type: 'Shelter', lat: 26.926, lng: 75.8235, verification: 'verified', categories: ['Cooked meals', 'Bakery'], capacity: 80, vegOnly: true, coldStorage: true },
      { id: 'o2', name: 'Seva Community Kitchen', type: 'Community kitchen', lat: 26.8851, lng: 75.75, verification: 'verified', categories: ['Cooked meals', 'Packaged food', 'Produce'], capacity: 150, vegOnly: false, coldStorage: true },
      { id: 'o3', name: 'Hope Children’s Trust', type: 'NGO', lat: 26.9855, lng: 75.8513, verification: 'verified', categories: ['Cooked meals', 'Dairy'], capacity: 50, vegOnly: true, coldStorage: false },
      { id: 'o4', name: 'Green Hands Collective (new)', type: 'NGO', lat: 26.9, lng: 75.8, verification: 'pending', categories: ['Cooked meals'], capacity: 100, vegOnly: false, coldStorage: true },
    ],
    reqs: [
      { id: 'r1', orgId: 'o1', category: 'Cooked meals', qty: 60, urgency: 'high' },
      { id: 'r2', orgId: 'o2', category: 'Cooked meals', qty: 100, urgency: 'medium' },
      { id: 'r3', orgId: 'o3', category: 'Cooked meals', qty: 40, urgency: 'critical' },
    ],
    vols: [
      { id: 'v1', name: 'Rohan (community volunteer)', lat: 26.91, lng: 75.79, available: true },
      { id: 'v2', name: 'Meera (Seva Kitchen)', lat: 26.89, lng: 75.76, available: true },
    ],
    dons: [],
    allocs: [],
    log: [],
    // SIMULATED weekday history. Not real data; always labelled in the UI.
    hist: [4, 6, 5, 7, 9, 12, 10],
  }
}
