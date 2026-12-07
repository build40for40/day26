import { describe, expect, it } from 'vitest'
import { generateDinner, lineTotal, marks, parseMoney, shareText, solve, CITIES } from './analFriends'

const dates = Array.from({ length: 400 }, (_, i) => new Date(Date.UTC(2026, 11, 7 + i)).toISOString().slice(0, 10))

describe('generateDinner', () => {
  const dinners = dates.map(generateDinner)

  it('is the same dinner for the same date', () => {
    const a = generateDinner('2026-12-07')
    const b = generateDinner('2026-12-07')
    expect(a.solution.amounts).toEqual(b.solution.amounts)
    expect(a.items).toEqual(b.items)
  })

  it('keeps the table small', () => {
    for (const d of dinners) {
      expect(d.friends.length).toBeGreaterThanOrEqual(4)
      expect(d.friends.length).toBeLessThanOrEqual(6)
      expect(d.friends.filter((f) => f.badge !== 'easy').length).toBeLessThanOrEqual(2)
      expect(d.friends.some((f) => f.badge === 'easy')).toBe(true)
    }
  })

  it('keeps the receipt short: one main and at most one drink each, one dish for the table', () => {
    for (const d of dinners) {
      d.friends.forEach((_, i) => {
        const mine = d.items.filter((it) => it.owner === i)
        expect(mine.filter((it) => it.kind === 'food')).toHaveLength(1)
        expect(mine.filter((it) => it.kind === 'drink').length).toBeLessThanOrEqual(1)
      })
      expect(d.items.filter((it) => it.owner === null && it.kind === 'food')).toHaveLength(1)
    }
  })

  it('comes out to exact money that adds up to the bill, with nothing added on', () => {
    for (const d of dinners) {
      const s = d.solution
      for (const a of s.amounts) expect(Number.isInteger(a) && a >= 0).toBe(true)
      expect(s.amounts.reduce((x, y) => x + y, 0)).toBe(s.total)
      expect(s.total).toBe(d.items.reduce((x, it) => x + lineTotal(it), 0))
    }
  })

  it('solves the same way twice', () => {
    for (const d of dinners.slice(0, 50)) {
      expect(solve({ city: d.city, friends: d.friends, items: d.items })?.amounts).toEqual(d.solution.amounts)
    }
  })

  it('serves every city', () => {
    expect(new Set(dinners.map((d) => d.city.id))).toEqual(new Set(CITIES.map((c) => c.id)))
  })

  it('keeps wine guy days free of wine by the glass, and teetotallers off the drinks', () => {
    for (const d of dinners) {
      if (d.friends.some((f) => f.badge === 'wine')) expect(d.items.filter((it) => it.wine).every((it) => it.owner === null)).toBe(true)
      else expect(d.items.some((it) => it.wine && it.owner === null)).toBe(false)
      d.friends.forEach((f, i) => {
        if (f.badge === 'teetotal') expect(d.items.filter((it) => it.owner === i && it.kind === 'drink' && it.price > 0)).toEqual([])
      })
    }
  })

  it('writes working that ends on the bill total', () => {
    for (const d of dinners.slice(0, 60)) {
      expect(d.solution.steps.at(-1)?.result).toContain('✓')
      expect(d.solution.steps.flatMap((s) => s.lines).join(' ')).not.toMatch(/NaN|undefined/)
    }
  })
})

describe('one shot', () => {
  const d = generateDinner('2026-12-07')
  const right = d.solution.amounts

  it('marks every friend right with the right answer', () => {
    expect(marks(d, right).every(Boolean)).toBe(true)
  })

  it('marks a friend wrong when their amount is off by a penny', () => {
    expect(marks(d, right.map((a, i) => (i === 0 ? a + 1 : a)))).toEqual(right.map((_, i) => i !== 0))
  })

  it('shares the score and a face per friend, without the amounts', () => {
    const text = shareText(d, right.map((a, i) => (i === 0 ? a + 1 : a)), 252)
    const [head, faces] = text.split('\n')
    expect(head).toBe(`Anal Friends #1 ${d.city.flag} ${d.city.name} · ${right.length - 1}/${right.length} · 4:12`)
    expect(faces).toBe(['😢', ...right.slice(1).map(() => '😊')].join(''))
    expect(text).not.toMatch(/\d+\.\d\d/)
  })
})

describe('parseMoney', () => {
  const gbp = { symbol: '£', minor: 2 }
  it('reads the ways people type money', () => {
    expect(parseMoney('12.5', gbp)).toBe(1250)
    expect(parseMoney('£12.50', gbp)).toBe(1250)
    expect(parseMoney('12,50', gbp)).toBe(1250)
    expect(parseMoney('1,234.50', gbp)).toBe(123450)
    expect(parseMoney('', gbp)).toBeNull()
    expect(parseMoney('1.2.3', gbp)).toBeNull()
  })
})
