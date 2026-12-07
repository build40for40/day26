import { describe, expect, it } from 'vitest'
import {
  buildAnalFriends,
  drinkCentsPaidBy,
  expandGroupGuess,
  facesForGuess,
  formatDuration,
  formatMoney,
  MAX_GUESSES,
  milliPercentLabel,
  ownItemCents,
  parseMoney,
  previousLondonDate,
  puzzleNumber,
  shareText,
  stillToPay,
  wineCentsPaidBy,
} from './analFriends'

const days = (n: number) =>
  Array.from({ length: n }, (_, i) => {
    const t = Date.parse('2026-12-07T00:00:00Z') + i * 86_400_000
    return new Date(t).toISOString().slice(0, 10)
  })

describe('buildAnalFriends', () => {
  it('is the same for everyone on a day and changes the next day', () => {
    expect(buildAnalFriends('2026-12-07')).toEqual(buildAnalFriends('2026-12-07'))
    expect(buildAnalFriends('2026-12-07').items).not.toEqual(buildAnalFriends('2026-12-08').items)
  })

  it('numbers puzzles from 7 Dec 2026', () => {
    expect(puzzleNumber('2026-12-07')).toBe(1)
    expect(puzzleNumber('2026-12-18')).toBe(12)
  })

  it('builds a valid dinner for hundreds of days', () => {
    for (const date of days(400)) {
      const dinner = buildAnalFriends(date)
      expect(dinner.date).toBe(date)
      expect(dinner.friends.length).toBeGreaterThanOrEqual(4)
      expect(dinner.friends.length).toBeLessThanOrEqual(8)
      expect(dinner.friends.filter((f) => f.personality !== 'easy').length).toBeLessThanOrEqual(3)
      expect(dinner.groups.length).toBeGreaterThanOrEqual(2)
      expect(dinner.groups.length).toBeLessThanOrEqual(4)
      expect(dinner.sharesCents.reduce((a, b) => a + b, 0)).toBe(dinner.totalCents)
      expect(dinner.sharesCents.every((c) => Number.isInteger(c) && c >= 0)).toBe(true)
      expect(new Set(dinner.groups.map((g) => g.cents)).size).toBe(dinner.groups.length)
      expect(dinner.steps.length).toBeGreaterThan(5)
      expect(dinner.howBillsWork.length).toBeGreaterThan(1)

      const assigned = dinner.itemPayers.reduce((total, payers, i) => {
        const item = dinner.items[i]!
        return total + (item.priceCents / payers.length) * payers.length
      }, 0)
      expect(assigned).toBe(dinner.subtotalCents)
    }
  })

  it('keeps city extras exact', () => {
    for (const date of days(200)) {
      const dinner = buildAnalFriends(date)
      if (dinner.city.id === 'nyc') {
        expect(dinner.taxCents).toBe((dinner.subtotalCents * dinner.taxMilliPercent) / 100_000)
        expect(dinner.tipCents).toBe((dinner.subtotalCents * dinner.tipMilliPercent) / 100_000)
        expect(dinner.taxMilliPercent).toBe(8875)
        expect([18000, 20000, 22000]).toContain(dinner.tipMilliPercent)
      }
      if (dinner.city.id === 'london') {
        expect(dinner.serviceCents).toBe(dinner.subtotalCents / 8)
        expect(dinner.serviceMilliPercent).toBe(12500)
      }
      if (dinner.city.id === 'rome') {
        expect(dinner.copertoTotalCents).toBe(dinner.copertoCents * dinner.friends.length)
        expect(dinner.copertoCents).toBeGreaterThan(0)
      }
      expect(dinner.subtotalCents + dinner.taxCents + dinner.tipCents + dinner.serviceCents + dinner.copertoTotalCents).toBe(
        dinner.totalCents,
      )
    }
  })

  it('applies personality rules', () => {
    let saw = { birthday: false, teetotal: false, wine: false, tight: false, cover: false, percent: false }
    for (const date of days(400)) {
      const dinner = buildAnalFriends(date)
      dinner.friends.forEach((friend, i) => {
        if (friend.personality === 'birthday') {
          saw.birthday = true
          expect(dinner.sharesCents[i]).toBe(0)
        }
        if (friend.personality === 'teetotal') {
          saw.teetotal = true
          expect(drinkCentsPaidBy(i, dinner.items, dinner.itemPayers)).toBe(0)
        }
        if (friend.personality === 'wine') {
          saw.wine = true
          const wineTotal = dinner.items.filter((item) => item.kind === 'wine').reduce((a, b) => a + b.priceCents, 0)
          expect(wineCentsPaidBy(i, dinner.items, dinner.itemPayers)).toBe(wineTotal)
          expect(wineTotal).toBeGreaterThan(0)
        }
        if (friend.personality === 'tight') {
          saw.tight = true
          dinner.items.forEach((item, itemIndex) => {
            if (item.owner === -1) expect(dinner.itemPayers[itemIndex]).not.toContain(i)
          })
          expect(ownItemCents(i, dinner.items)).toBeGreaterThan(0)
        }
        if (friend.personality === 'generous' && friend.generous?.kind === 'cover') {
          saw.cover = true
          expect(dinner.sharesCents[friend.generous.friendIndex]).toBe(0)
          expect(dinner.sharesCents[i]).toBeGreaterThan(0)
        }
        if (friend.personality === 'generous' && friend.generous?.kind === 'percent') {
          saw.percent = true
          expect(dinner.sharesCents[i]).toBe((dinner.totalCents * friend.generous.percent) / 100)
        }
      })
    }
    expect(saw).toEqual({ birthday: true, teetotal: true, wine: true, tight: true, cover: true, percent: true })
  })
})

describe('money helpers', () => {
  it('formats and parses amounts', () => {
    expect(formatMoney('£', 1234)).toBe('£12.34')
    expect(formatMoney('$', 0)).toBe('$0.00')
    expect(parseMoney('12.4')).toBe(1240)
    expect(parseMoney('£12.40')).toBe(1240)
    expect(parseMoney('12')).toBe(1200)
    expect(parseMoney('nope')).toBeNull()
  })

  it('formats time and tax labels', () => {
    expect(formatDuration(252_000)).toBe('4:12')
    expect(formatDuration(4_000)).toBe('0:04')
    expect(milliPercentLabel(20000)).toBe('20%')
    expect(milliPercentLabel(8875)).toBe('8.875%')
  })

  it('builds Wordle-style share text', () => {
    const dinner = buildAnalFriends('2026-12-07')
    const guess = dinner.sharesCents.map((c, i) => (i === 0 ? c + 1 : c))
    const faces = facesForGuess(guess, dinner.sharesCents)
    const text = shareText(dinner, [faces], 252_000, false)
    expect(text).toContain(`Anal Friends #1 ${dinner.city.flag} ${dinner.city.name} · X/5 · 4:12`)
    expect([...text.split('\n')[1]!].length).toBe(dinner.friends.length)
    expect(MAX_GUESSES).toBe(5)
  })

  it('expands a group guess onto each friend', () => {
    const dinner = buildAnalFriends('2026-12-07')
    const groupCents = dinner.groups.map((g) => g.cents)
    expect(expandGroupGuess(dinner.groups, groupCents)).toEqual(dinner.sharesCents)
    expect(stillToPay(dinner, groupCents)).toBe(0)
    expect(stillToPay(dinner, dinner.groups.map(() => 0))).toBe(dinner.totalCents)
  })

  it('names yesterday', () => {
    expect(previousLondonDate('2026-12-08')).toBe('2026-12-07')
  })
})
