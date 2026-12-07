import { describe, expect, it } from 'vitest'
import {
  archiveDates,
  BONUS_GAMES,
  CAST,
  gameLabel,
  gamePoints,
  generateGame,
  generateRandomAnalFriendsGame,
  isArchiveDate,
  LAUNCH_DATE,
  lineTotal,
  parseAnalFriendsScore,
  parseMoney,
  ROUNDS_PER_GAME,
  shareText,
  VENUES,
  type VenueId,
} from './analFriends'
import { DAILY_PUZZLE_COUNT, DAILY_PUZZLE_INPUTS, dailyPuzzleInput, randomPuzzleSeed } from './daily'

const dailyGames = DAILY_PUZZLE_INPUTS.map((input) => generateGame(input))
const dailyRounds = dailyGames.flatMap((g) => g.rounds)
const dates = Array.from({ length: 400 }, (_, i) => new Date(Date.UTC(2026, 11, 7 + i)).toISOString().slice(0, 10))
const games = dates.map((d) => generateGame(d))
const rounds = games.flatMap((g) => g.rounds)

describe('generateGame', () => {
  it('is the same game for the same date', () => {
    expect(generateGame('2026-12-07')).toEqual(generateGame('2026-12-07'))
  })

  it('serves a different game for a test variant', () => {
    expect(generateGame('2026-12-07', 'abc').rounds).not.toEqual(generateGame('2026-12-07').rounds)
  })

  it('has five bills, with dinner 2 to 4 times and no other venue twice', () => {
    for (const g of games) {
      expect(g.rounds).toHaveLength(ROUNDS_PER_GAME)
      const dinners = g.rounds.filter((r) => r.venue === 'dinner').length
      expect(dinners).toBeGreaterThanOrEqual(2)
      expect(dinners).toBeLessThanOrEqual(4)
      const others = g.rounds.filter((r) => r.venue !== 'dinner').map((r) => r.venue)
      expect(new Set(others).size).toBe(others.length)
    }
  })

  it('uses every venue', () => {
    expect(new Set(rounds.map((r) => r.venue))).toEqual(new Set(Object.keys(VENUES) as VenueId[]))
  })

  it('has new friends on every bill', () => {
    for (const g of games) {
      const names = g.rounds.flatMap((r) => r.friends.map((f) => f.name))
      expect(new Set(names).size).toBe(names.length)
    }
  })

  it('keeps every bill small enough for 30 seconds', () => {
    for (const r of rounds) {
      expect(r.friends.length).toBeGreaterThanOrEqual(2)
      expect(r.friends.length).toBeLessThanOrEqual(5)
      expect(r.lines.length).toBeLessThanOrEqual(10)
      expect(r.working.length).toBeLessThanOrEqual(5)
    }
  })

  it('has a whole-penny answer that the working ends on', () => {
    for (const r of rounds) {
      expect(Number.isInteger(r.answer) && r.answer > 0).toBe(true)
      const fmt = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2 }).format(r.answer / 100)
      expect(r.working.at(-1)).toContain(`£${fmt}`)
      expect([...r.story, r.question, ...r.working].join(' ')).not.toMatch(/NaN|undefined/)
    }
  })

  it('works out the right answer for each kind of bill', () => {
    for (const r of rounds) {
      const total = r.lines.reduce((x, l) => x + lineTotal(l), 0)
      if (r.question.startsWith('How much is the round')) expect(r.answer).toBe(total)
      if (r.question.includes('change')) expect([2000, 5000]).toContain(r.answer + total)
      if (r.story.some((s) => s.includes('birthday'))) expect(r.answer * (r.friends.length - 1)).toBe(total)
      if (r.venue === 'club') expect(r.answer * r.friends.length).toBe(total)
    }
  })

  it('hides the total when the total is the question', () => {
    for (const r of rounds) if (r.question.startsWith('How much')) expect(r.showTotal).toBe(false)
  })
})

describe('points and sharing', () => {
  const g = generateGame('2026-12-07')
  const results = g.rounds.map((r, i) => ({ answer: i === 0 ? null : r.answer, seconds: 12.4 }))

  it('pays more for a shorter clock', () => {
    expect(gamePoints(g, results, 0)).toBe(400)
    expect(gamePoints(g, results, 60)).toBe(500)
    expect(gamePoints(g, results, 45)).toBe(600)
    expect(gamePoints(g, results, 30)).toBe(800)
    expect(gamePoints(g, results, 15)).toBe(1200)
    expect(gamePoints(g, results, 7)).toBe(400)
  })

  it('shares the score, points, timer, time and a face per bill, without amounts', () => {
    const [head, row] = shareText(g, results, 30).split('\n')
    expect(head).toBe('Anal Friends #1 · 4/5 · 800 pts · ⏱30s · 1:02')
    expect(shareText(g, results, 0).split('\n')[0]).toBe('Anal Friends #1 · 4/5 · 400 pts · 1:02')
    expect(row?.match(/😊/g)).toHaveLength(4)
    expect(row?.match(/😢/g)).toHaveLength(1)
    expect(shareText(g, results, 30)).not.toMatch(/£|\d+\.\d\d/)
  })
})

describe('parseMoney', () => {
  it('reads the ways people type money', () => {
    expect(parseMoney('12.5')).toBe(1250)
    expect(parseMoney('£12.50')).toBe(1250)
    expect(parseMoney('12,50')).toBe(1250)
    expect(parseMoney('1,234.50')).toBe(123450)
    expect(parseMoney('')).toBeNull()
    expect(parseMoney('1.2.3')).toBeNull()
  })
})

describe('the regulars', () => {
  it('are 25 different names', () => {
    expect(new Set(CAST.map(([name]) => name)).size).toBe(25)
  })

  it('always look the same, whichever bill they turn up on', () => {
    const looks = new Map(CAST.map(([name, look]) => [name, JSON.stringify(look)]))
    for (const r of rounds) for (const f of r.friends) expect(JSON.stringify(f.look)).toBe(looks.get(f.name))
  })
})

describe('places', () => {
  it('never sends you to the same place twice in a day', () => {
    for (const g of games) expect(new Set(g.rounds.map((r) => r.place)).size).toBe(g.rounds.length)
  })
})

describe('archive', () => {
  it('has the 100 bonus games plus every earlier day, newest first', () => {
    const onLaunch = archiveDates(LAUNCH_DATE)
    expect(onLaunch).toHaveLength(BONUS_GAMES)
    expect(onLaunch[0]).toBe('2026-12-06')
    const later = archiveDates('2026-12-10')
    expect(later).toHaveLength(BONUS_GAMES + 3)
    expect(later[0]).toBe('2026-12-09')
    expect(later.at(-1)).toBe(onLaunch.at(-1))
  })

  it('never sells today, the future or nonsense', () => {
    const today = '2026-12-10'
    expect(isArchiveDate('2026-12-09', today)).toBe(true)
    expect(isArchiveDate(archiveDates(today).at(-1), today)).toBe(true)
    expect(isArchiveDate(today, today)).toBe(false)
    expect(isArchiveDate('2026-12-11', today)).toBe(false)
    expect(isArchiveDate('2020-01-01', today)).toBe(false)
    expect(isArchiveDate('2026-11-31', today)).toBe(false)
    expect(isArchiveDate(20261209, today)).toBe(false)
  })

  it('labels bonus games without negative numbers', () => {
    expect(gameLabel(generateGame(LAUNCH_DATE).number)).toBe('#1')
    expect(gameLabel(generateGame('2026-12-06').number)).toBe('Bonus 1')
    expect(gameLabel(generateGame(archiveDates(LAUNCH_DATE).at(-1)!).number)).toBe('Bonus 100')
  })

  it('makes a fair game for every bonus day', () => {
    for (const date of archiveDates(LAUNCH_DATE)) {
      for (const r of generateGame(date).rounds) expect(Number.isInteger(r.answer)).toBe(true)
    }
  })
})

describe('365 daily puzzle inputs and random replays', () => {
  it('generates 365 deterministic daily games with valid whole-penny bills', () => {
    expect(DAILY_PUZZLE_INPUTS).toHaveLength(DAILY_PUZZLE_COUNT)
    expect(dailyGames).toHaveLength(365)
    expect(dailyRounds).toHaveLength(365 * ROUNDS_PER_GAME)

    for (let i = 0; i < DAILY_PUZZLE_INPUTS.length; i++) {
      const input = DAILY_PUZZLE_INPUTS[i]!
      const g = dailyGames[i]!
      expect(g.number).toBe(i + 1)
      expect(g.rounds).toHaveLength(ROUNDS_PER_GAME)
      expect(generateGame(input)).toEqual(g)

      const names = g.rounds.flatMap((r) => r.friends.map((f) => f.name))
      expect(new Set(names).size).toBe(names.length)
      expect(new Set(g.rounds.map((r) => r.place)).size).toBe(g.rounds.length)

      for (const r of g.rounds) {
        expect(Number.isInteger(r.answer) && r.answer > 0).toBe(true)
        const fmt = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2 }).format(r.answer / 100)
        expect(r.working.at(-1)).toContain(`£${fmt}`)
        expect([...r.story, r.question, ...r.working].join(' ')).not.toMatch(/NaN|undefined/)
      }
    }
  })

  it('maps calendar dates onto the 365 canonical daily puzzle inputs', () => {
    expect(generateGame('2026-12-07').rounds).toEqual(generateGame(dailyPuzzleInput('2026-12-07')).rounds)
    expect(generateGame('2027-06-15').rounds).toEqual(generateGame(dailyPuzzleInput('2027-06-15')).rounds)
    // 365 days after launch wraps back to day-001.
    expect(generateGame('2027-12-07').rounds).toEqual(generateGame('2026-12-07').rounds)
  })

  it('generates fresh random replay games with valid whole-penny bills', () => {
    const a = generateRandomAnalFriendsGame()
    const b = generateRandomAnalFriendsGame()
    const c = generateGame(randomPuzzleSeed('anal-friends'))

    for (const g of [a, b, c]) {
      expect(g.rounds).toHaveLength(ROUNDS_PER_GAME)
      for (const r of g.rounds) {
        expect(Number.isInteger(r.answer) && r.answer > 0).toBe(true)
      }
    }
    expect(a.date).not.toBe(b.date)
    expect(a.rounds).not.toEqual(b.rounds)

    const results = a.rounds.map((r) => ({ answer: r.answer, seconds: 10 }))
    expect(shareText(a, results, 30).split('\n')[0]).toBe('Anal Friends Random · 5/5 · 1000 pts · ⏱30s · 0:50')
  })

  it('scores daily submissions against the 365-mapped puzzle for today', () => {
    const today = '2026-12-07'
    const game = generateGame(today)
    const parsed = parseAnalFriendsScore(
      {
        date: today,
        name: 'Ben',
        timer: 30,
        results: game.rounds.map((r) => ({ answer: r.answer, seconds: 10 })),
      },
      today,
    )
    expect(parsed).toEqual({
      date: today,
      name: 'Ben',
      timer: 30,
      billsRight: 5,
      points: 1000,
      totalMs: 50000,
    })
  })
})
