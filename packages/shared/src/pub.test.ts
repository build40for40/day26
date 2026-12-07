import { describe, expect, it } from 'vitest'
import { DAILY_PUZZLE_COUNT, DAILY_PUZZLE_INPUTS, dailyPuzzleInput } from './daily'
import {
  PUB_ARCHETYPES,
  PUB_LEAVING_MS,
  PUB_MAX_OPEN_ORDERS,
  PUB_MENU,
  PUB_POURING_MS,
  PUB_STEP_MS,
  PUB_WRONG_FLASH_MS,
  PubGame,
  buildPubSchedule,
  createPubShift,
  createRandomPubGame,
  createRandomPubShift,
  formatPounds,
  formatShiftTime,
  pubMoodForPatience,
  pubOrderTotal,
  pubShareText,
  pubTip,
} from './pub'

const drink = (id: string) => PUB_MENU.find((d) => d.id === id)!

describe('PUB_MENU', () => {
  it('prices every drink in whole 10p', () => {
    for (const d of PUB_MENU) expect(d.pence % 10).toBe(0)
  })

  it('has four round prices and four that are not', () => {
    expect(PUB_MENU.filter((d) => d.round).every((d) => d.pence % 50 === 0)).toBe(true)
    expect(PUB_MENU.filter((d) => d.round)).toHaveLength(4)
    expect(PUB_MENU.filter((d) => !d.round)).toHaveLength(4)
  })
})

describe('pubOrderTotal', () => {
  it('adds each line times its quantity', () => {
    const order = { lines: [{ drink: drink('lager'), quantity: 2 }, { drink: drink('coke'), quantity: 1 }] }
    expect(pubOrderTotal(order)).toBe(1540)
  })
})

describe('pubTip', () => {
  it('pays up to 15% scaled by patience, rounded to 10p', () => {
    expect(pubTip(1540, 1)).toBe(230)
    expect(pubTip(1540, 0.5)).toBe(120)
    expect(pubTip(1540, 0)).toBe(0)
  })

  it('clamps patience outside 0 to 1', () => {
    expect(pubTip(1540, -0.5)).toBe(0)
    expect(pubTip(1540, 1.5)).toBe(230)
  })
})

describe('formatPounds', () => {
  it('shows pence as pounds', () => {
    expect(formatPounds(1270)).toBe('£12.70')
    expect(formatPounds(250)).toBe('£2.50')
  })
})

describe('formatShiftTime', () => {
  it('formats milliseconds as m:ss', () => {
    expect(formatShiftTime(0)).toBe('0:00')
    expect(formatShiftTime(65_000)).toBe('1:05')
    expect(formatShiftTime(174_900)).toBe('2:54')
  })
})

describe('pubMoodForPatience', () => {
  it('maps patience bands to neutral, impatient and furious', () => {
    expect(pubMoodForPatience(1)).toBe('neutral')
    expect(pubMoodForPatience(0.51)).toBe('neutral')
    expect(pubMoodForPatience(0.5)).toBe('impatient')
    expect(pubMoodForPatience(0.16)).toBe('impatient')
    expect(pubMoodForPatience(0.15)).toBe('furious')
    expect(pubMoodForPatience(0)).toBe('furious')
  })
})

describe('createPubShift / buildPubSchedule', () => {
  it('is deterministic for the same date and differs across dates', () => {
    const a = buildPubSchedule('2026-12-07', 40)
    const b = buildPubSchedule('2026-12-07', 40)
    const c = buildPubSchedule('2026-12-08', 40)

    expect(a).toEqual(b)
    expect(a).not.toEqual(c)
  })

  it('starts customer 1 at 0ms, customer 2 at 2500ms, and increases monotonically', () => {
    const schedule = buildPubSchedule('2026-12-07', 50)
    expect(schedule[0]!.id).toBe(1)
    expect(schedule[0]!.arrivalMs).toBe(0)
    expect(schedule[1]!.id).toBe(2)
    expect(schedule[1]!.arrivalMs).toBe(2500)

    for (let i = 1; i < schedule.length; i++) {
      expect(schedule[i]!.id).toBe(i + 1)
      expect(schedule[i]!.arrivalMs).toBeGreaterThan(schedule[i - 1]!.arrivalMs)
      expect(schedule[i]!.step).toBe(Math.floor(schedule[i]!.arrivalMs / PUB_STEP_MS))
    }
  })

  it('uses only round-priced drinks in the first 30 seconds across 30 days', () => {
    for (let day = 1; day <= 30; day++) {
      const date = `2026-12-${String(day).padStart(2, '0')}`
      const schedule = buildPubSchedule(date, 25)
      const firstStep = schedule.filter((c) => c.arrivalMs < 30_000)
      expect(firstStep.length).toBeGreaterThanOrEqual(5)
      for (const customer of firstStep) {
        expect(customer.step).toBe(0)
        expect(customer.order.lines.length).toBeGreaterThanOrEqual(1)
        expect(customer.order.lines.length).toBeLessThanOrEqual(2)
        for (const line of customer.order.lines) {
          expect(line.drink.round).toBe(true)
          expect(line.quantity).toBeGreaterThanOrEqual(1)
          expect(line.quantity).toBeLessThanOrEqual(2)
        }
      }
    }
  })

  it('brings in non-round drinks after 30 seconds and scales orders across steps', () => {
    const schedule = buildPubSchedule('2026-12-07', 60)
    const after30 = schedule.filter((c) => c.arrivalMs >= 30_000)
    const nonRoundSeen = after30.some((c) => c.order.lines.some((l) => !l.drink.round))
    expect(nonRoundSeen).toBe(true)

    const step3Plus = schedule.filter((c) => c.step >= 3)
    expect(step3Plus.length).toBeGreaterThan(0)
    for (const c of step3Plus) {
      expect(c.order.lines.length).toBeGreaterThanOrEqual(2)
      expect(c.order.lines.length).toBeLessThanOrEqual(c.step === 3 ? 3 : 4)
      for (const line of c.order.lines) {
        expect(line.quantity).toBeGreaterThanOrEqual(1)
        expect(line.quantity).toBeLessThanOrEqual(3)
      }
    }
  })

  it('never repeats the same drink id within an order and keeps patience in 38s to 45s', () => {
    const schedule = buildPubSchedule('2026-12-15', 80)
    for (let i = 0; i < schedule.length; i++) {
      const c = schedule[i]!
      const ids = c.order.lines.map((l) => l.drink.id)
      expect(new Set(ids).size).toBe(ids.length)
      expect(c.patienceDurationMs).toBeGreaterThanOrEqual(38_000)
      expect(c.patienceDurationMs).toBeLessThanOrEqual(45_000)
      expect(PUB_ARCHETYPES).toContain(c.archetype)
      if (i > 0) {
        expect(c.archetype).not.toBe(schedule[i - 1]!.archetype)
      }
    }
  })

  it('tightens arrival intervals as the shift progresses', () => {
    const shift = createPubShift('2026-12-07')
    const all = Array.from({ length: 70 }, () => shift.next())
    const step0Gaps: number[] = []
    const step5Gaps: number[] = []
    for (let i = 2; i < all.length; i++) {
      const gap = all[i]!.arrivalMs - all[i - 1]!.arrivalMs
      const prevStep = Math.floor(all[i - 1]!.arrivalMs / PUB_STEP_MS)
      if (prevStep === 0) step0Gaps.push(gap)
      if (prevStep === 5) step5Gaps.push(gap)
    }
    expect(step0Gaps.length).toBeGreaterThan(0)
    expect(step5Gaps.length).toBeGreaterThan(0)
    for (const g of step0Gaps) {
      expect(g).toBeGreaterThanOrEqual(5500)
      expect(g).toBeLessThanOrEqual(6500)
    }
    for (const g of step5Gaps) {
      expect(g).toBeGreaterThanOrEqual(2500)
      expect(g).toBeLessThanOrEqual(3100)
    }
  })

  it('maps calendar dates onto the 365 canonical daily puzzle inputs', () => {
    const date = '2026-12-07'
    const canonical = dailyPuzzleInput(date)
    expect(buildPubSchedule(date, 20)).toEqual(buildPubSchedule(canonical, 20))
    // 365 days later wraps to the same canonical daily input.
    expect(buildPubSchedule('2027-12-07', 20)).toEqual(buildPubSchedule(date, 20))
    expect(buildPubSchedule('2026-12-08', 20)).not.toEqual(buildPubSchedule(date, 20))
  })

  it('generates valid Pub shifts for all 365 daily puzzle inputs', () => {
    expect(DAILY_PUZZLE_INPUTS).toHaveLength(DAILY_PUZZLE_COUNT)
    const fingerprints = new Set<string>()

    for (const input of DAILY_PUZZLE_INPUTS) {
      const schedule = buildPubSchedule(input, 30)
      expect(schedule).toHaveLength(30)
      expect(schedule[0]!.id).toBe(1)
      expect(schedule[0]!.arrivalMs).toBe(0)
      expect(schedule[1]!.id).toBe(2)
      expect(schedule[1]!.arrivalMs).toBe(2500)

      for (let i = 0; i < schedule.length; i++) {
        const c = schedule[i]!
        expect(c.id).toBe(i + 1)
        if (i > 0) {
          expect(c.arrivalMs).toBeGreaterThan(schedule[i - 1]!.arrivalMs)
          expect(c.archetype).not.toBe(schedule[i - 1]!.archetype)
        }
        expect(PUB_ARCHETYPES).toContain(c.archetype)
        expect(c.patienceDurationMs).toBeGreaterThanOrEqual(38_000)
        expect(c.patienceDurationMs).toBeLessThanOrEqual(45_000)
        expect(c.order.lines.length).toBeGreaterThanOrEqual(1)
        expect(pubOrderTotal(c.order)).toBeGreaterThan(0)

        const ids = c.order.lines.map((l) => l.drink.id)
        expect(new Set(ids).size).toBe(ids.length)
        if (c.arrivalMs < 30_000) {
          for (const line of c.order.lines) {
            expect(line.drink.round).toBe(true)
            expect(line.quantity).toBeGreaterThanOrEqual(1)
            expect(line.quantity).toBeLessThanOrEqual(2)
          }
        }
      }

      fingerprints.add(
        schedule
          .slice(0, 5)
          .map((c) => `${c.archetype}:${c.arrivalMs}:${pubOrderTotal(c.order)}`)
          .join('|'),
      )
    }

    expect(fingerprints.size).toBe(DAILY_PUZZLE_COUNT)
  })

  it('generates fresh valid random shifts for replays', () => {
    const a = createRandomPubShift()
    const b = createRandomPubShift()
    expect(a.seed).not.toBe(b.seed)

    const schedA = buildPubSchedule(a.seed, 15)
    const schedB = buildPubSchedule(b.seed, 15)
    expect(schedA).not.toEqual(schedB)
    expect(schedA[0]!.arrivalMs).toBe(0)
    expect(schedA[1]!.arrivalMs).toBe(2500)

    const game = createRandomPubGame()
    const started = game.start()
    expect(game.status).toBe('playing')
    expect(started.arrived).toHaveLength(1)
    expect(pubOrderTotal(game.selectedOrder!.order)).toBeGreaterThan(0)
  })
})

describe('PubGame', () => {
  it('spawns customer 1 immediately on start and triggers game over when an 11th arrives', () => {
    const game = new PubGame('2026-12-07')
    expect(game.status).toBe('ready')
    expect(game.openOrders).toHaveLength(0)

    const started = game.start()
    expect(game.status).toBe('playing')
    expect(started.arrived).toHaveLength(1)
    expect(game.openOrders).toHaveLength(1)
    expect(game.selectedOrder?.id).toBe(1)

    let guard = 0
    while (game.status === 'playing' && guard < 1000) {
      game.tick(500)
      guard++
    }
    expect(game.status).toBe('gameover')
    expect(game.openOrders).toHaveLength(PUB_MAX_OPEN_ORDERS)
  })

  it('penalises wrong answers and rewards right answers with tips, pouring and leaving', () => {
    const game = new PubGame('2026-12-07')
    game.start()
    game.tick(3000) // customer 2 also arrives
    expect(game.openOrders.length).toBeGreaterThanOrEqual(2)

    const first = game.selectedOrder!
    const before = first.patience
    const total = pubOrderTotal(first.order)

    const wrong = game.serve(total + 10)
    expect(wrong.ok).toBe(false)
    if (!wrong.ok && wrong.reason === 'wrong') {
      expect(wrong.patience).toBeCloseTo(Math.max(0, before - 0.25), 5)
    }
    expect(first.wrongFlash).toBe(1)
    expect(game.wrongAttempts).toBe(1)

    game.tick(PUB_WRONG_FLASH_MS)
    expect(first.wrongFlash).toBe(0)

    const expectedTip = pubTip(total, first.patience)
    const right = game.serve(total)
    expect(right).toEqual({
      ok: true,
      customerId: first.id,
      orderPence: total,
      tipPence: expectedTip,
      totalPence: total + expectedTip,
    })
    expect(first.phase).toBe('pouring')
    expect(first.mood).toBe('happy')
    expect(game.bartenderPouring).toBe(true)
    expect(game.ordersServed).toBe(1)
    expect(game.ordersTotalPence).toBe(total)
    expect(game.tipsTotalPence).toBe(expectedTip)
    expect(game.selectedOrder?.id).toBe(2)

    game.tick(PUB_POURING_MS)
    expect(first.phase).toBe('leaving')
    expect(game.bartenderPouring).toBe(false)

    game.tick(PUB_LEAVING_MS)
    expect(game.customers.find((c) => c.id === first.id)).toBeUndefined()
  })

  it('pauses and resumes without advancing elapsed time', () => {
    const game = new PubGame('2026-12-07')
    game.start()
    game.tick(1000)
    const beforePause = game.elapsedMs
    game.pause()
    expect(game.status).toBe('paused')
    game.tick(5000)
    expect(game.elapsedMs).toBe(beforePause)
    game.resume()
    expect(game.status).toBe('playing')
    game.tick(500)
    expect(game.elapsedMs).toBe(beforePause + 500)
  })

  it('fast-forwards the shift clock when the bar is empty while keeping pouring animations at normal speed', () => {
    const game = new PubGame('2026-12-07')
    game.start()
    const first = game.selectedOrder!
    const served = game.serve(pubOrderTotal(first.order))
    expect(served.ok).toBe(true)
    expect(game.openOrders).toHaveLength(0)

    // Customer #2 arrives at 2500ms (> 900ms away), so 200ms ticks advance the shift clock by 700ms (3.5x).
    game.tick(200)
    expect(game.elapsedMs).toBe(700)
    expect(first.phase).toBe('pouring')
    expect(first.phaseProgress).toBeCloseTo(200 / PUB_POURING_MS, 5)

    // Another 300ms advances by 1050ms -> elapsedMs = 1750ms (750ms until #2, <= 900ms).
    game.tick(300)
    expect(game.elapsedMs).toBe(1750)
    expect(first.phaseProgress).toBeCloseTo(500 / PUB_POURING_MS, 5)

    // Within 900ms of next arrival, clock returns to normal 1x speed.
    game.tick(200)
    expect(game.elapsedMs).toBe(1950)
    expect(game.openOrders).toHaveLength(0)

    // Reaching 2500ms spawns customer #2 right on schedule.
    game.tick(600)
    expect(game.openOrders).toHaveLength(1)
    expect(game.openOrders[0]!.id).toBe(2)

    // Serving #2 immediately (large gap to #3) caps fast-forward cleanly at next arrival on a big tick.
    const second = game.selectedOrder!
    expect(game.serve(pubOrderTotal(second.order)).ok).toBe(true)
    expect(game.openOrders).toHaveLength(0)
    const schedule = buildPubSchedule('2026-12-07', 3)
    const thirdArrival = schedule[2]!.arrivalMs
    game.tick(5000)
    expect(game.elapsedMs).toBe(thirdArrival)
    expect(game.openOrders).toHaveLength(1)
    expect(game.openOrders[0]!.id).toBe(3)
  })
})

describe('pubShareText', () => {
  it('builds a clean share card without mid-sentence dashes', () => {
    const text = pubShareText({
      date: '2026-12-07',
      takingsPence: 14860,
      ordersPence: 13240,
      tipsPence: 1620,
      ordersServed: 19,
      elapsedMs: 174_000,
    })
    expect(text).toContain('Pub shift #1')
    expect(text).toContain('£148.60')
    expect(text).toContain('£132.40 orders + £16.20 tips')
    expect(text).toContain('19 rounds served')
    expect(text).toContain('2:54')
    expect(text).not.toMatch(/[—–]| - /)
  })

  it('labels replay bonus shifts cleanly', () => {
    const text = pubShareText({
      date: '2026-12-07',
      takingsPence: 9200,
      ordersPence: 8400,
      tipsPence: 800,
      ordersServed: 10,
      elapsedMs: 95_000,
      replay: true,
    })
    expect(text).toContain('Pub bonus shift')
    expect(text).toContain('£92.00')
    expect(text).not.toMatch(/[—–]| - /)
  })
})
