import { useEffect, useState } from 'react'
import L from 'leaflet'
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import iconUrl from 'leaflet/dist/images/marker-icon.png'
import iconRetina from 'leaflet/dist/images/marker-icon-2x.png'
import shadowUrl from 'leaflet/dist/images/marker-shadow.png'
import { reverseGeocode, searchPlaces } from '../lib/geo'
import type { Place } from '../lib/geo'
import { ErrorText, Muted } from './ui'

const pin = L.icon({ iconUrl, iconRetinaUrl: iconRetina, shadowUrl, iconSize: [25, 41], iconAnchor: [12, 41] })
const JAIPUR: [number, number] = [26.9124, 75.7873]

export interface Loc { lat: number | null; lng: number | null; address: string }

function ClickToSet({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onPick(e.latlng.lat, e.latlng.lng) })
  return null
}
function Recenter({ lat, lng }: { lat: number | null; lng: number | null }) {
  const map = useMap()
  useEffect(() => {
    if (lat !== null && lng !== null) map.flyTo([lat, lng], Math.max(map.getZoom(), 15), { duration: 0.6 })
  }, [lat, lng, map])
  return null
}

/** Address search, "use my location" and a click-to-place map. Keeps the address text editable. */
export default function LocationPicker({ value, onChange }: { value: Loc; onChange: (v: Loc) => void }) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Place[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function search() {
    if (q.trim().length < 3) return setErr('Type at least 3 characters of the address.')
    setBusy(true)
    setErr(null)
    try {
      const r = await searchPlaces(q.trim())
      setResults(r)
      if (!r.length) setErr('No match found. Try a nearby landmark, or click the map to place the pin.')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Search failed.')
    } finally {
      setBusy(false)
    }
  }
  async function pick(lat: number, lng: number, label?: string) {
    onChange({ lat, lng, address: label ?? value.address })
    setResults([])
    if (!label) {
      const a = await reverseGeocode(lat, lng)
      if (a) onChange({ lat, lng, address: a })
    }
  }
  function locate() {
    setErr(null)
    if (!navigator.geolocation) return setErr('Your browser does not support location. Search an address instead.')
    navigator.geolocation.getCurrentPosition(
      (p) => void pick(p.coords.latitude, p.coords.longitude),
      () => setErr('Could not get your location. Allow location access, or search an address.'),
      { enableHighAccuracy: true, timeout: 10_000 },
    )
  }

  const center: [number, number] = value.lat !== null && value.lng !== null ? [value.lat, value.lng] : JAIPUR
  return (
    <div>
      <label className="label" htmlFor="addr-search">Find the address</label>
      <div className="flex gap-2">
        <input
          id="addr-search"
          className="field"
          placeholder="e.g. C-Scheme, Jaipur"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void search() } }}
        />
        <button type="button" className="btn-outline whitespace-nowrap" onClick={() => void search()} disabled={busy}>{busy ? 'Searching…' : 'Search'}</button>
        <button type="button" className="btn-outline whitespace-nowrap" onClick={locate}>Use my location</button>
      </div>
      {results.length > 0 && (
        <ul className="mt-1 rounded-md border border-line bg-card text-sm">
          {results.map((r) => (
            <li key={`${r.lat},${r.lng}`}>
              <button type="button" className="block w-full px-3 py-2 text-left hover:bg-line" onClick={() => void pick(r.lat, r.lng, r.label)}>{r.label}</button>
            </li>
          ))}
        </ul>
      )}
      <ErrorText>{err}</ErrorText>
      <div className="mt-2 h-56 overflow-hidden rounded-lg border border-line">
        <MapContainer center={center} zoom={value.lat !== null ? 15 : 12} style={{ height: '100%', width: '100%' }} scrollWheelZoom={false}>
          <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <ClickToSet onPick={(lat, lng) => void pick(lat, lng)} />
          <Recenter lat={value.lat} lng={value.lng} />
          {value.lat !== null && value.lng !== null && <Marker position={[value.lat, value.lng]} icon={pin} />}
        </MapContainer>
      </div>
      <Muted className="mt-1">
        {value.lat !== null && value.lng !== null ? `Pin set at ${value.lat.toFixed(5)}, ${value.lng.toFixed(5)}. Click the map to move it.` : 'Search, use your location, or click the map to place the pin.'}
      </Muted>
      <label className="label" htmlFor="addr-text">Address (shown to volunteers)</label>
      <input id="addr-text" className="field" value={value.address} onChange={(e) => onChange({ ...value, address: e.target.value })} />
    </div>
  )
}
