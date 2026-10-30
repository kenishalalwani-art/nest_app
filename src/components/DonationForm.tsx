import { useState } from 'react'
import { listDonation } from '../lib/commands'
import { DONOR_NAME, HOUR } from '../lib/config'
import { fromLocalInput, toLocalInput } from '../lib/format'
import { parseDonationText, SAMPLE_TEXT } from '../lib/parser'
import { FOOD_CATEGORIES, UNITS } from '../lib/types'
import type { DietType, FoodCategory, Storage } from '../lib/types'
import { useStore } from '../state/StoreProvider'
import { ErrorText, Muted } from './ui'

export default function DonationForm() {
  const { run } = useStore()
  const [text, setText] = useState('')
  const [aiNote, setAiNote] = useState<{ notes: string[] } | null>(null)
  const [food, setFood] = useState('')
  const [category, setCategory] = useState<FoodCategory>('Cooked meals')
  const [diet, setDiet] = useState<DietType>('Vegetarian')
  const [storage, setStorage] = useState<Storage>('ambient')
  const [qty, setQty] = useState('')
  const [unit, setUnit] = useState<string>('portions')
  const [prep, setPrep] = useState(() => toLocalInput(Date.now() - 3 * HOUR))
  const [deadline, setDeadline] = useState(() => toLocalInput(Date.now() + 4 * HOUR))
  const [address, setAddress] = useState(`${DONOR_NAME}, C-Scheme, Jaipur`)
  const [handling, setHandling] = useState('')
  const [description, setDescription] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function extract() {
    const p = parseDonationText(text, Date.now())
    if (p.qty !== undefined) setQty(String(p.qty))
    if (p.unit) setUnit(p.unit)
    setDiet(p.diet)
    setFood(p.food ?? '')
    setCategory(p.category)
    if (p.preparedAt !== undefined) setPrep(toLocalInput(p.preparedAt))
    if (p.deadline !== undefined) setDeadline(toLocalInput(p.deadline))
    setStorage(p.storage)
    if (p.handling) setHandling(p.handling)
    setDescription(p.description)
    setConfirmed(false)
    setAiNote({ notes: p.notes })
  }

  function submit() {
    const err = run((s, ctx) =>
      listDonation(
        s,
        {
          food,
          category,
          diet,
          qty: Number(qty),
          unit,
          preparedAt: fromLocalInput(prep),
          storage,
          handling,
          address,
          deadline: fromLocalInput(deadline),
          description,
          confirmed,
        },
        ctx,
      ),
    )
    setError(err)
    if (!err) setConfirmed(false)
  }

  return (
    <div className="card">
      <h2 className="font-serif text-lg font-bold text-forest">New donation</h2>

      <label className="label" htmlFor="ai">
        Describe the surplus in plain language (AI-assisted)
      </label>
      <textarea
        id="ai"
        rows={3}
        className="field"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="e.g. 120 vegetarian lunch boxes prepared at 1 PM, collect before 5 PM"
      />
      <div className="flex flex-wrap gap-2 pt-2">
        <button type="button" className="btn-outline" onClick={() => setText(SAMPLE_TEXT)}>
          Use sample text
        </button>
        <button type="button" className="btn" onClick={extract} disabled={!text.trim()}>
          Extract fields
        </button>
      </div>
      {aiNote && (
        <Muted className="mt-2">
          Fields filled by the <b>rule-based fallback</b> (Gemini not connected). Please review every field.
          {aiNote.notes.length > 0 && <span className="text-warn"> Check: {aiNote.notes.join(', ')}.</span>}
        </Muted>
      )}

      <div className="mt-1 grid grid-cols-1 gap-x-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="food">Food name</label>
          <input id="food" className="field" value={food} onChange={(e) => setFood(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="cat">Category</label>
          <select id="cat" className="field" value={category} onChange={(e) => setCategory(e.target.value as FoodCategory)}>
            {FOOD_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="diet">Vegetarian / non-vegetarian</label>
          <select id="diet" className="field" value={diet} onChange={(e) => setDiet(e.target.value as DietType)}>
            <option>Vegetarian</option>
            <option>Non-vegetarian</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="storage">Storage</label>
          <select id="storage" className="field" value={storage} onChange={(e) => setStorage(e.target.value as Storage)}>
            <option value="ambient">Ambient / covered</option>
            <option value="refrigerated">Refrigerated</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="qty">Quantity</label>
          <input id="qty" type="number" min={1} className="field" value={qty} onChange={(e) => setQty(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="unit">Unit</label>
          <select id="unit" className="field" value={unit} onChange={(e) => setUnit(e.target.value)}>
            {UNITS.map((u) => <option key={u}>{u}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="prep">Prepared at</label>
          <input id="prep" type="datetime-local" className="field" value={prep} onChange={(e) => setPrep(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="dl">Collection deadline</label>
          <input id="dl" type="datetime-local" className="field" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </div>
      </div>

      <label className="label" htmlFor="addr">Pickup location (demo coordinates fixed to a Jaipur restaurant; geocoding not connected)</label>
      <input id="addr" className="field" value={address} onChange={(e) => setAddress(e.target.value)} />
      <label className="label" htmlFor="handling">Handling information</label>
      <input id="handling" className="field" value={handling} onChange={(e) => setHandling(e.target.value)} />
      <label className="label" htmlFor="desc">Additional description</label>
      <input id="desc" className="field" value={description} onChange={(e) => setDescription(e.target.value)} />

      <label className="mt-4 flex items-start gap-2 text-sm text-ink">
        <input type="checkbox" className="mt-1" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
        <span>
          I reviewed every field. I understand the collection deadline is not a food-safety expiry and this app does not
          certify food as safe.
        </span>
      </label>

      <ErrorText>{error}</ErrorText>
      <button type="button" className="btn mt-3" onClick={submit}>
        Submit &amp; find matches
      </button>
    </div>
  )
}
