import { describe, expect, it } from 'vitest'
import { parseDonationText, SAMPLE_TEXT } from './parser'

const NOON = new Date('2026-01-10T12:00:00').getTime()

describe('parseDonationText', () => {
  it('reads quantity, unit, diet and times from the sample text', () => {
    const p = parseDonationText(SAMPLE_TEXT, NOON)
    expect(p.qty).toBe(120)
    expect(p.diet).toBe('Vegetarian')
    expect(p.preparedAt).toBeDefined()
    expect(new Date(p.deadline as number).getHours()).toBe(17)
    expect(p.handling).toMatch(/covered/i)
  })
  it('flags fields it could not read instead of guessing', () => {
    const p = parseDonationText('some food left over', NOON)
    expect(p.notes).toEqual(expect.arrayContaining(['quantity', 'preparation time', 'collection deadline']))
  })
  it('detects non-vegetarian and refrigeration', () => {
    const p = parseDonationText('30 boxes of non veg biryani kept in the fridge', NOON)
    expect(p.diet).toBe('Non-vegetarian')
    expect(p.storage).toBe('refrigerated')
  })
  it('moves a deadline that already passed to 4 hours ahead and says so', () => {
    const p = parseDonationText('10 meals veg prepared at 9 AM collect before 10 AM', NOON)
    expect(p.deadline).toBe(NOON + 4 * 3_600_000)
    expect(p.notes.join(' ')).toMatch(/deadline/)
  })
})
