// Rule-based donation text extraction. This is the FALLBACK used until the Gemini
// Edge Function exists (Phase 4). It only fills fields; the donor must review all of them.
import { HOUR, MIN } from './config'
import type { DietType, FoodCategory, Storage } from './types'

export interface ParsedDonation {
  qty?: number
  unit?: string
  diet: DietType
  food?: string
  category: FoodCategory
  preparedAt?: number
  deadline?: number
  storage: Storage
  handling?: string
  description: string
  /** Fields the donor should double-check. */
  notes: string[]
}

function at(now: number, h: string, m: string | undefined, ap: string): number {
  const d = new Date(now)
  d.setHours((+h % 12) + (/pm/i.test(ap) ? 12 : 0), +(m || 0), 0, 0)
  return d.getTime()
}

export function parseDonationText(text: string, now: number): ParsedDonation {
  const notes: string[] = []
  const q = text.match(/(\d+)\s*(?:[a-z-]+\s+){0,2}?(boxes|meals|portions|plates|packets|kg)/i)
  const nonVeg = /non[- ]?veg/i.test(text)
  const veg = /veg/i.test(text)
  const diet: DietType = nonVeg ? 'Non-vegetarian' : 'Vegetarian'
  if (!nonVeg && !veg) notes.push('veg/non-veg')
  const prep = text.match(/prepared\s*(?:at|around)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i)
  const before = text.match(/before\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i)
  const f = text.match(/(lunch ?boxes|meals|biryani|sandwiches|bread|rice|curry)/i)

  const out: ParsedDonation = {
    diet,
    category: /bread|bakery|cake/i.test(text) ? 'Bakery' : /fruit|vegetable/i.test(text) ? 'Produce' : 'Cooked meals',
    storage: /refrigerat|fridge|cold/i.test(text) ? 'refrigerated' : 'ambient',
    description: text,
    notes,
  }
  if (q) {
    out.qty = +q[1]
    out.unit = q[2].toLowerCase()
  } else notes.push('quantity')
  if (f) out.food = (nonVeg ? 'Non-vegetarian ' : veg ? 'Vegetarian ' : '') + f[1]
  if (prep) out.preparedAt = at(now, prep[1], prep[2], prep[3])
  else notes.push('preparation time')
  if (before) {
    let v = at(now, before[1], before[2], before[3])
    if (v < now + 30 * MIN) {
      v = now + 4 * HOUR
      notes.push('deadline (stated time already passed today, so it was set to 4 h from now)')
    }
    out.deadline = v
  } else notes.push('collection deadline')
  if (/cover/i.test(text)) out.handling = 'Stored in covered containers'
  return out
}

export const SAMPLE_TEXT =
  'We have 120 vegetarian lunch boxes left from today’s event. They were prepared at 1 PM and need to be collected before 5 PM. They are currently stored appropriately in covered containers.'
