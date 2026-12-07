import { describe, expect, it } from 'vitest'
import { generateDinner, lineTotal, parseMoney, reactions, shareText, solve, CITIES, MAX_GUESSES } from './analFriends'

const dates = Array.from({ length: 400 }, (_, i) => new Date(Date.UTC(2026, 11, 7 + i)).toISOString().slice(0, 10))

describe('generateDinner', () => {
  const dinners = dates.map(generateDinner)

  it('is the same dinner for the same date', () => {
    const a = generateDinner('2026-12-07')
    const b = generateDinner('2026-12-07')
    expect(a.solution.amounts).toEqual(b.solution.amounts)
    expect(a.items).toEqual(b.items)
  })

  it('keeps to the table limits', () => {
    for (const d of dinners) {
      expect(d.friends.length).toBeGreaterThanOrEqual(4)
      expect(d.friends.length).toBeLessThanOrEqual(8)
      expect(d.friends.filter((f) => f.badge !== 'easy').length).toBeLessThanOrEqual(3)
      expect(d.friends.some((f) => f.badge === 'easy')).toBe(true)
    }
  })

  it('comes out to exact money that adds up to the bill', () => {
    for (const d of dinners) {
      const s = d.solution
      for (const a of s.amounts) expect(Number.isInteger(a) && a >= 0).toBe(true)
      expect(s.amounts.reduce((x, y) => x + y, 0)).toBe(s.total)
      expect(s.itemsSubtotal + s.extras.reduce((x, [, a]) => x + a, 0)).toBe(s.total)
      expect(s.itemsSubtotal).toBe(d.items.reduce((x, it) => x + lineTotal(it), 0))
    }
  })

  it('groups friends into 2 to 4 boxes of one rule each', () => {
    for (const d of dinners) {
      const { groups, amounts, zeroes } = d.solution
      expect(groups.length).toBeGreaterThanOrEqual(2)
      expect(groups.length).toBeLessThanOrEqual(4)
      for (const g of groups) for (const i of g.members) expect(amounts[i]).toBe(g.amount)
      expect(new Set(groups.map((g) => g.amount)).size).toBe(groups.length)
      const covered = groups.flatMap((g) => g.members).length + zeroes.length
      expect(covered).toBe(d.friends.length)
    }
  })

  it('solves the same way twice', () => {
    for (const d of dinners.slice(0, 50)) {
      const again = solve({ city: d.city, setup: d.setup, friends: d.friends, items: d.items })
      expect(again?.amounts).toEqual(d.solution.amounts)
    }
  })

  it('serves every city', () => {
    expect(new Set(dinners.map((d) => d.city.id))).toEqual(new Set(CITIES.map((c) => c.id)))
  })

  it('keeps wine guy days free of wine by the glass, and teetotallers off the drinks', () => {
    for (const d of dinners) {
      const wineGuy = d.friends.some((f) => f.badge === 'wine')
      if (wineGuy) expect(d.items.filter((it) => it.wine).every((it) => it.owner === null)).toBe(true)
      else expect(d.items.some((it) => it.wine && it.owner === null)).toBe(false)
      d.friends.forEach((f, i) => {
        if (f.badge === 'teetotal') expect(d.items.filter((it) => it.owner === i && it.kind === 'drink' && it.price > 0)).toEqual([])
      })
    }
  })

  it('writes working that ends on the bill total', () => {
    for (const d of dinners.slice(0, 30)) {
      expect(d.solution.steps.at(-1)?.result).toContain('✓')
      expect(d.solution.steps.flatMap((s) => s.lines).join(' ')).not.toMatch(/NaN|undefined/)
    }
  })
})

describe('guessing', () => {
  const d = generateDinner('2026-12-07')
  const right = d.solution.groups.map((g) => g.amount)

  it('makes everyone happy with the right answer', () => {
    expect(reactions(d, right).every((r) => r === 0)).toBe(true)
  })

  it('shows mad for overcharged and sad for undercharged', () => {
    const over = right.map((a, i) => (i === 0 ? a + 1 : a))
    const under = right.map((a, i) => (i === 0 ? a - 1 : a))
    const first = d.solution.groups[0]!.members[0]!
    expect(reactions(d, over)[first]).toBe(1)
    expect(reactions(d, under)[first]).toBe(-1)
  })

  it('shares a spoiler-free line per guess', () => {
    const text = shareText(d, [right], true, 252)
    expect(text.split('\n')[0]).toBe(`Anal Friends #1 ${d.city.flag} ${d.city.name} · 1/${MAX_GUESSES} · 4:12`)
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
