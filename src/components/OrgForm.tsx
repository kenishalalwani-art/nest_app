import { useState } from 'react'
import type { FormEvent } from 'react'
import { api, errorMessage } from '../lib/api'
import { DONOR_SUBTYPES, FOOD_CATEGORIES, NGO_SUBTYPES } from '../lib/types'
import type { Organisation } from '../lib/types'
import { useAuth } from '../state/auth-context'
import { useWorkspace } from '../state/workspace-context'
import type { Loc } from './LocationPicker'
import LazyPicker from './LazyPicker'
import { ErrorText } from './ui'

/** Create or edit the signed-in user's organisation (donor or NGO). */
export default function OrgForm({ kind, org, onDone }: { kind: 'donor' | 'ngo'; org?: Organisation | null; onDone?: () => void }) {
  const { act } = useWorkspace()
  const { session } = useAuth()
  const meta = (session?.user.user_metadata ?? {}) as Record<string, string | undefined>
  const subtypes = kind === 'donor' ? DONOR_SUBTYPES : NGO_SUBTYPES
  const [name, setName] = useState(org?.name ?? meta.org_name ?? '')
  const [subtype, setSubtype] = useState(org?.subtype ?? meta.subtype ?? subtypes[0])
  const [phone, setPhone] = useState(org?.phone ?? meta.phone ?? '')
  const [city, setCity] = useState(org?.city ?? meta.city ?? '')
  const [loc, setLoc] = useState<Loc>({ lat: org?.latitude ?? null, lng: org?.longitude ?? null, address: org?.address ?? '' })
  const [cats, setCats] = useState<string[]>(org?.categories ?? [])
  const [capacity, setCapacity] = useState(String(org?.capacity ?? ''))
  const [vegOnly, setVegOnly] = useState(org?.vegetarian_only ?? false)
  const [cold, setCold] = useState(org?.has_cold_storage ?? false)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setErr(null)
    if (!name.trim()) return setErr('Enter your organisation name.')
    if (loc.lat == null || loc.lng == null) return setErr('Set your location: search the address, use your current location, or click the map.')
    if (!loc.address.trim()) return setErr('Enter the address.')
    if (kind === 'ngo') {
      if (!cats.length) return setErr('Choose at least one food category you accept.')
      if (!(Number(capacity) >= 1)) return setErr('Enter how many portions you can take at a time (at least 1).')
    }
    setBusy(true)
    const m = await act(() =>
      api.saveOrganisation({
        name, subtype, phone, city, address: loc.address, latitude: loc.lat, longitude: loc.lng,
        categories: kind === 'ngo' ? cats : [], capacity: kind === 'ngo' ? Number(capacity) : 0,
        vegetarian_only: vegOnly, has_cold_storage: cold,
      }).catch((x: unknown) => { throw new Error(errorMessage(x)) }),
    )
    setBusy(false)
    if (m) setErr(m)
    else onDone?.()
  }

  return (
    <form onSubmit={submit} className="card !p-6" noValidate>
      <label className="label !mt-0" htmlFor="oname">{kind === 'donor' ? 'Business / organisation name' : 'Organisation name'}</label>
      <input id="oname" className="field" value={name} onChange={(e) => setName(e.target.value)} />
      <div className="grid gap-x-3 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor="otype">Type</label>
          <select id="otype" className="field" value={subtype} onChange={(e) => setSubtype(e.target.value)}>
            {subtypes.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="ophone">Phone</label>
          <input id="ophone" className="field" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="ocity">City</label>
          <input id="ocity" className="field" value={city} onChange={(e) => setCity(e.target.value)} />
        </div>
      </div>
      <div className="label">Location</div>
      <LazyPicker value={loc} onChange={setLoc} />
      {kind === 'ngo' && (
        <>
          <fieldset className="mt-3">
            <legend className="label !mt-0">Food categories you accept</legend>
            <div className="flex flex-wrap gap-3">
              {FOOD_CATEGORIES.map((c) => (
                <label key={c} className="flex items-center gap-1.5 text-sm">
                  <input type="checkbox" checked={cats.includes(c)} onChange={(e) => setCats(e.target.checked ? [...cats, c] : cats.filter((x) => x !== c))} />
                  {c}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="label" htmlFor="ocap">Capacity: portions you can take at a time</label>
          <input id="ocap" className="field max-w-[12rem]" type="number" min={1} value={capacity} onChange={(e) => setCapacity(e.target.value)} />
        </>
      )}
      <div className="mt-3 flex flex-wrap gap-4 text-sm">
        {kind === 'ngo' && (
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={vegOnly} onChange={(e) => setVegOnly(e.target.checked)} />Vegetarian food only</label>
        )}
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={cold} onChange={(e) => setCold(e.target.checked)} />{kind === 'ngo' ? 'We have cold storage' : 'We can keep food refrigerated'}</label>
      </div>
      <ErrorText>{err}</ErrorText>
      <button type="submit" className="btn mt-4" disabled={busy}>{busy ? 'Saving…' : org ? 'Save changes' : 'Save organisation'}</button>
    </form>
  )
}
