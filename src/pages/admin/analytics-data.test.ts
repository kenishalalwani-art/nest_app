import { describe, expect, it } from 'vitest'
import { dailyCounts } from './analytics-data'

describe('dailyCounts', () => {
  it('returns one bucket per day, oldest first, counting only real timestamps', () => {
    const now = new Date()
    const yesterday = new Date(now.getTime() - 24 * 3600_000)
    const old = new Date(now.getTime() - 40 * 24 * 3600_000)
    const out = dailyCounts([now.toISOString(), now.toISOString(), yesterday.toISOString(), old.toISOString()], 7)
    expect(out).toHaveLength(7)
    expect(out[6].count).toBe(2)
    expect(out[5].count).toBe(1)
    expect(out.reduce((a, b) => a + b.count, 0)).toBe(3)
  })
  it('is all zeros with no data', () => {
    expect(dailyCounts([], 3).every((d) => d.count === 0)).toBe(true)
  })
})
