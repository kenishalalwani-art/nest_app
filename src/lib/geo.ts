/** Great-circle distance in km (haversine). Used only for volunteer ETA estimates; ranking is done in the database. */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const r = (x: number) => (x * Math.PI) / 180
  const h = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lng2 - lng1) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}

export const travelMinutes = (km: number, speedKmh: number, handlingMin: number): number =>
  Math.round((km / speedKmh) * 60) + handlingMin

export interface Place { lat: number; lng: number; label: string }

/** Address search through OpenStreetMap Nominatim (no API key). Called only on an explicit user action. */
export async function searchPlaces(q: string): Promise<Place[]> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=in&q=${encodeURIComponent(q)}`
  const res = await fetch(url, { headers: { Accept: 'application/json' } })
  if (!res.ok) throw new Error('Address search is unavailable right now. You can click on the map instead.')
  const rows = (await res.json()) as { lat: string; lon: string; display_name: string }[]
  return rows.map((r) => ({ lat: Number(r.lat), lng: Number(r.lon), label: r.display_name }))
}

export async function reverseGeocode(lat: number, lng: number): Promise<string | null> {
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`)
    if (!res.ok) return null
    const j = (await res.json()) as { display_name?: string }
    return j.display_name ?? null
  } catch {
    return null
  }
}
