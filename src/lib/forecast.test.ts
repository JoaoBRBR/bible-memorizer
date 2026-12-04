import { describe, expect, it } from 'vitest'
import { dueForecast } from './forecast'

const NOW = new Date(2026, 11, 4, 15) // 4 Dec 2026, 15:00
const at = (d: number, h: number) => new Date(2026, 11, d, h).getTime()

describe('dueForecast', () => {
  it('has one bucket per day, starting today', () => {
    const f = dueForecast([], NOW)
    expect(f).toHaveLength(7)
    expect(f.map((d) => d.today)).toEqual([true, false, false, false, false, false, false])
    expect(f.every((d) => d.count === 0)).toBe(true)
  })
  it('counts overdue verses and verses due later today as today', () => {
    const f = dueForecast([at(1, 9), at(4, 8), at(4, 18), at(4, 23)], NOW)
    expect(f[0].count).toBe(4)
    expect(f[1].count).toBe(0)
  })
  it('puts each later verse on its own day, and ignores what is beyond the window', () => {
    const f = dueForecast([at(5, 0), at(5, 23), at(6, 12), at(10, 12), at(11, 0), at(30, 12)], NOW)
    expect(f.map((d) => d.count)).toEqual([0, 2, 1, 0, 0, 0, 1])
  })
  it('works across a month boundary', () => {
    const f = dueForecast([new Date(2026, 11, 31, 10).getTime(), new Date(2027, 0, 1, 10).getTime()], new Date(2026, 11, 30, 9))
    expect(f.map((d) => d.count).slice(0, 3)).toEqual([0, 1, 1])
  })
})
