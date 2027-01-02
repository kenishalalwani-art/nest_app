import { useState } from 'react'
import type { FormEvent } from 'react'
import { api, extractDonationAI } from '../lib/api'
import { HOUR } from '../lib/config'
import { localInputToIso, toLocalInput } from '../lib/format'
import { parseDonationText, SAMPLE_TEXT } from '../lib/parser'
import { FOOD_CATEGORIES, UNITS } from '../lib/types'
import type { DietType, DonorDonation, FoodCategory, Organisation, Storage } from '../lib/types'
import { useToast } from '../state/toast-context'
import { useWorkspace } from '../state/workspace-context'
import type { Loc } from './LocationPicker'
import LazyPicker from './LazyPicker'
import { ErrorText, Muted, Notice } from './ui'

export default function DonationForm({ org, onCreated, edit }: { org: Organisation; onCreated: (id: string) => void; edit?: DonorDonation }) {
  const { act, now } = useWorkspace()
  const [text, setText] = useState(edit?.description ?? '')
  const [notes, setNotes] = useState<string[]>([])
  const [food, setFood] = useState(edit?.food ?? '')
  const [category, setCategory] = useState<FoodCategory>(edit?.category ?? 'Cooked meals')
  const [diet, setDiet] = useState<DietType>(edit?.diet ?? 'Vegetarian')
  const [qty, setQty] = useState(edit ? String(edit.quantity) : '')
  const [unit, setUnit] = useState<string>(edit?.unit ?? 'portions')
  const [prep, setPrep] = useState(toLocalInput(edit ? Date.parse(edit.prepared_at) : now - HOUR))
  const [deadline, setDeadline] = useState(toLocalInput(edit ? Date.parse(edit.collection_deadline) : now + 4 * HOUR))
  const [storage, setStorage] = useState<Storage>(edit?.storage ?? 'ambient')
  const [handling, setHandling] = useState(edit?.handling ?? '')
  const [loc, setLoc] = useState<Loc>({ lat: org.latitude, lng: org.longitude, address: org.address ?? '' })
  const [useOrgLoc, setUseOrgLoc] = useState(true)
  const [confirmed, setConfirmed] = useState(false)
  const toast = useToast()
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [reading, setReading] = useState(false)
  const [engine, setEngine] = useState<'ai' | 'rules' | null>(null)

  async function extract() {
    setReading(true)
    const ai = await extractDonationAI(text)
    setReading(false)
    if (ai) {
      const now = Date.now()
      if (ai.food) setFood(ai.food)
      if (ai.quantity) setQty(String(ai.quantity))
      if (ai.unit && (UNITS as readonly string[]).includes(ai.unit)) setUnit(ai.unit)
      if (ai.diet === 'Vegetarian' || ai.diet === 'Non-vegetarian') setDiet(ai.diet)
      if (ai.category && (FOOD_CATEGORIES as readonly string[]).includes(ai.category)) setCategory(ai.category as typeof category)
      if (ai.storage === 'ambient' || ai.storage === 'refrigerated') setStorage(ai.storage)
      if (ai.handling) setHandling(ai.handling)
      if (ai.hours_since_prepared !== null && ai.hours_since_prepared >= 0) setPrep(toLocalInput(now - ai.hours_since_prepared * HOUR))
      if (ai.hours_until_deadline !== null && ai.hours_until_deadline > 0) setDeadline(toLocalInput(now + ai.hours_until_deadline * HOUR))
      setNotes(['everything (read with AI, suggestions only)'])
      setEngine('ai')
      return
    }
    setEngine('rules')
    const p = parseDonationText(text, Date.now())
    if (p.food) setFood(p.food)
    if (p.qty) setQty(String(p.qty))
    if (p.unit && (UNITS as readonly string[]).includes(p.unit)) setUnit(p.unit)
    setDiet(p.diet)
    setCategory(p.category)
    setStorage(p.storage)
    if (p.handling) setHandling(p.handling)
    if (p.preparedAt) setPrep(toLocalInput(p.preparedAt))
    if (p.deadline) setDeadline(toLocalInput(p.deadline))
    setNotes(p.notes)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setErr(null)
    if (!food.trim()) return setErr('Enter what food it is.')
    if (!(Number(qty) >= 1)) return setErr('Enter a quantity of at least 1.')
    if (!prep || !deadline) return setErr('Enter the preparation time and collection deadline.')
    if (new Date(deadline).getTime() <= Date.now()) return setErr('The collection deadline must be in the future.')
    if (new Date(deadline) <= new Date(prep)) return setErr('The collection deadline must be after the preparation time.')
    if (!confirmed) return setErr('Please confirm the details are accurate.')
    setBusy(true)
    let id = ''
    const m = await act(async () => {
      const payload = {
        food, category, diet, quantity: Number(qty), unit, prepared_at: localInputToIso(prep), storage, handling,
        collection_deadline: localInputToIso(deadline), description: text, confirmed: true,
        address: useOrgLoc ? org.address : loc.address, latitude: useOrgLoc ? org.latitude : loc.lat, longitude: useOrgLoc ? org.longitude : loc.lng,
      }
      if (edit) { await api.updateDonation({ ...payload, id: edit.id }); id = edit.id } else id = await api.createDonation(payload)
    })
    setBusy(false)
    if (m) setErr(m)
    else { toast.push(edit ? 'Donation updated.' : 'Donation listed.'); onCreated(id) }
  }

  return (
    <form onSubmit={submit} className="card !p-6" noValidate>
      <label className="label !mt-0" htmlFor="dtext">Describe the surplus (optional)</label>
      <textarea id="dtext" className="field min-h-[5rem]" value={text} onChange={(e) => setText(e.target.value)} placeholder={SAMPLE_TEXT} />
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className="btn-outline" onClick={extract} disabled={!text.trim() || reading}>{reading ? 'Reading…' : 'Fill the form from this text'}</button>
        <button type="button" className="btn-outline" onClick={() => setText(SAMPLE_TEXT)}>Use an example</button>
      </div>
      <Muted className="mt-1">{engine === 'ai' ? 'Read with AI.' : engine === 'rules' ? 'AI reading is unavailable, so simple built-in rules were used.' : 'Reads quantity, times and diet from your text.'} It only fills the fields; you review everything below.</Muted>
      {notes.length > 0 && <Notice tone="warn">Please double-check: {notes.join(', ')}.</Notice>}

      <div className="grid gap-x-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="dfood">Food</label>
          <input id="dfood" className="field" value={food} onChange={(e) => setFood(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="dcat">Category</label>
          <select id="dcat" className="field" value={category} onChange={(e) => setCategory(e.target.value as FoodCategory)}>
            {FOOD_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="dqty">Quantity</label>
            <input id="dqty" className="field" type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="dunit">Unit</label>
            <select id="dunit" className="field" value={unit} onChange={(e) => setUnit(e.target.value)}>
              {UNITS.map((u) => <option key={u}>{u}</option>)}
            </select>
          </div>
        </div>
        <div>
          <label className="label" htmlFor="ddiet">Veg / non-veg</label>
          <select id="ddiet" className="field" value={diet} onChange={(e) => setDiet(e.target.value as DietType)}>
            <option>Vegetarian</option><option>Non-vegetarian</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="dprep">Prepared at</label>
          <input id="dprep" className="field" type="datetime-local" value={prep} onChange={(e) => setPrep(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="ddl">Collect before</label>
          <input id="ddl" className="field" type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="dstore">Storage</label>
          <select id="dstore" className="field" value={storage} onChange={(e) => setStorage(e.target.value as Storage)}>
            <option value="ambient">Room temperature</option><option value="refrigerated">Needs refrigeration</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="dhand">Handling note (optional)</label>
          <input id="dhand" className="field" value={handling} onChange={(e) => setHandling(e.target.value)} />
        </div>
      </div>

      <label className="mt-3 flex items-center gap-1.5 text-sm">
        <input type="checkbox" checked={useOrgLoc} onChange={(e) => setUseOrgLoc(e.target.checked)} />
        Pickup is at my organisation’s address ({org.address})
      </label>
      {!useOrgLoc && <div className="mt-2"><LazyPicker value={loc} onChange={setLoc} /></div>}

      <label className="mt-4 flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
        <span>I confirm these details are accurate. I understand N.E.S.T. does not certify that food is safe to eat.</span>
      </label>
      <ErrorText>{err}</ErrorText>
      <button type="submit" className="btn mt-4" disabled={busy}>{busy ? 'Saving…' : edit ? 'Save changes' : 'List donation'}</button>
    </form>
  )
}
