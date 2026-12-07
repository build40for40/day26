import { describe, expect, it } from 'vitest'
import { mulberry32 } from '../daily'
import { getMaxHeight } from './board'
import {
  createCratesMatch,
  cycleHumanTargetMode,
  getBaseDropSpeed,
  getHumanPlayer,
  getOpponentSummaries,
  hardDropHumanCrate,
  moveHumanCrate,
  setHumanTargetMode,
  stepCratesMatch,
  submitHumanAnswer,
  usePlayerAbility,
} from './bots'
import { CRATES_ROWS } from './types'

describe('getBaseDropSpeed', () => {
  it('starts at 1.35 cells/sec and ramps smoothly up to 5.5 cells/sec', () => {
    expect(getBaseDropSpeed(-1000)).toBeCloseTo(1.35, 5)
    expect(getBaseDropSpeed(0)).toBeCloseTo(1.35, 5)

    const at60s = getBaseDropSpeed(60_000)
    const at120s = getBaseDropSpeed(120_000)
    const at180s = getBaseDropSpeed(180_000)
    const at210s = getBaseDropSpeed(210_000)
    const at300s = getBaseDropSpeed(300_000)

    expect(at60s).toBeGreaterThan(1.35)
    expect(at120s).toBeGreaterThan(at60s)
    expect(at180s).toBeGreaterThan(at120s)
    expect(at210s).toBeCloseTo(5.5, 5)
    expect(at300s).toBeCloseTo(5.5, 5)
  })
})

describe('createCratesMatch', () => {
  it('creates matches with 1, 19, and 39 bots and clamps out-of-range counts', () => {
    const m1 = createCratesMatch({ botCount: 1, rng: mulberry32(1) })
    expect(m1.players).toHaveLength(2)
    expect(m1.players[0]?.isBot).toBe(false)
    expect(m1.players[1]?.isBot).toBe(true)

    const m19 = createCratesMatch({ botCount: 19, rng: mulberry32(2) })
    expect(m19.players).toHaveLength(20)

    const m39 = createCratesMatch({ botCount: 39, playerName: 'Ben', rng: mulberry32(3) })
    expect(m39.players).toHaveLength(40)
    expect(getHumanPlayer(m39).name).toBe('Ben')

    // All 39 bots have distinct names and brains
    const botNames = new Set(m39.players.slice(1).map((p) => p.name))
    expect(botNames.size).toBe(39)
    expect(Object.keys(m39.botBrains)).toHaveLength(39)

    // Skill variety across 39 bots
    const skills = new Set(Object.values(m39.botBrains).map((b) => b.skill))
    expect(skills.size).toBe(3)

    // Clamping
    expect(createCratesMatch({ botCount: 0, rng: mulberry32(4) }).players).toHaveLength(2)
    expect(createCratesMatch({ botCount: 99, rng: mulberry32(5) }).players).toHaveLength(40)
  })
})

describe('human controls and submitHumanAnswer', () => {
  it('moves, hard-drops, and cycles target mode for the human player', () => {
    const rng = mulberry32(10)
    const match = createCratesMatch({ botCount: 3, rng })
    const human = getHumanPlayer(match)

    const startCol = human.board.falling!.col
    expect(moveHumanCrate(match, -1)).toBe(true)
    expect(human.board.falling!.col).toBe(startCol - 1)
    expect(moveHumanCrate(match, 1)).toBe(true)
    expect(human.board.falling!.col).toBe(startCol)

    expect(hardDropHumanCrate(match, rng)).toBe(true)
    expect(human.board.placed).toHaveLength(1)

    expect(human.targetMode).toBe('leader')
    expect(cycleHumanTargetMode(match)).toBe('random')
    setHumanTargetMode(match, 'nearly-out')
    expect(human.targetMode).toBe('nearly-out')
  })

  it('awards points, applies double points, clears crates, and refreshes only the solved slot', () => {
    const rng = mulberry32(20)
    const match = createCratesMatch({ botCount: 2, nowMs: 1_000, rng })
    const human = getHumanPlayer(match)

    // Drop 3 crates so there are placed crates to clear
    hardDropHumanCrate(match, rng)
    hardDropHumanCrate(match, rng)
    hardDropHumanCrate(match, rng)
    expect(human.board.placed).toHaveLength(3)

    const initialEasy = match.humanMaths.easy
    const initialMed = match.humanMaths.medium
    const initialHard = match.humanMaths.hard

    // Wrong answer
    const wrong = submitHumanAnswer(match, '999999', rng)
    expect(wrong.matched).toBeNull()
    expect(wrong.pointsAwarded).toBe(0)
    expect(wrong.impacts).toHaveLength(0)

    // Correct medium answer
    const res1 = submitHumanAnswer(match, String(initialMed.answer), rng)
    expect(res1.matched?.tier).toBe('medium')
    expect(res1.pointsAwarded).toBe(3)
    expect(res1.impacts).toHaveLength(2)
    expect(human.points).toBe(3)
    expect(human.totalPointsEarned).toBe(3)
    expect(human.solvedCount).toBe(1)
    expect(human.board.placed).toHaveLength(1)
    expect(match.humanMaths.easy).toBe(initialEasy)
    expect(match.humanMaths.hard).toBe(initialHard)
    expect(match.humanMaths.medium.answer).not.toBe(initialMed.answer)

    // Activate double points and solve hard
    human.effects.doublePointsUntilMs = match.nowMs + 10_000
    const res2 = submitHumanAnswer(match, String(match.humanMaths.hard.answer), rng)
    expect(res2.matched?.tier).toBe('hard')
    expect(res2.pointsAwarded).toBe(10)
    expect(human.points).toBe(13)
    expect(human.totalPointsEarned).toBe(13)
    expect(human.solvedCount).toBe(2)
    expect(human.board.placed).toHaveLength(0)

    // Dead human cannot submit answers
    human.board.alive = false
    const resDead = submitHumanAnswer(match, String(match.humanMaths.easy.answer), rng)
    expect(resDead.matched).toBeNull()
    expect(resDead.pointsAwarded).toBe(0)
  })
})

describe('usePlayerAbility', () => {
  it('handles all 7 shop abilities, affordability, timer extension, and feed capping', () => {
    const rng = mulberry32(30)
    const match = createCratesMatch({ botCount: 3, nowMs: 5_000, rng })
    const human = getHumanPlayer(match)
    const bot1 = match.players[1]!
    const bot2 = match.players[2]!

    // Unaffordable when 0 points
    expect(usePlayerAbility(match, human.id, 'send-crates', rng)).toEqual({ ok: false })

    // Give bot2 the highest points so 'leader' targets bot2
    bot2.points = 12
    bot2.totalPointsEarned = 12
    bot1.points = 2
    human.points = 100

    // 1. send-crates (cost 3)
    const sendRes = usePlayerAbility(match, human.id, 'send-crates', rng)
    expect(sendRes).toEqual({ ok: true, targetId: bot2.id })
    expect(human.points).toBe(97)
    expect(bot2.lastAttackerId).toBe(human.id)
    expect(bot2.board.nextQueue[0]?.kind).toBe('wood')
    expect(bot2.board.nextQueue[1]?.kind).toBe('wood')
    expect(bot2.board.nextQueue[0]?.fromId).toBe(human.id)

    // 2. heavy-container (cost 6)
    const heavyRes = usePlayerAbility(match, human.id, 'heavy-container', rng)
    expect(heavyRes).toEqual({ ok: true, targetId: bot2.id })
    expect(human.points).toBe(91)
    expect(bot2.board.nextQueue[0]?.kind).toBe('steel')

    // 3. slow-crane (cost 4, 10s) — test stacking too
    expect(usePlayerAbility(match, human.id, 'slow-crane', rng)).toEqual({ ok: true })
    expect(human.effects.slowCraneUntilMs).toBe(15_000)
    expect(usePlayerAbility(match, human.id, 'slow-crane', rng)).toEqual({ ok: true })
    expect(human.effects.slowCraneUntilMs).toBe(25_000)

    // 4. overclock-target (cost 5, 10s)
    const ocRes = usePlayerAbility(match, human.id, 'overclock-target', rng)
    expect(ocRes).toEqual({ ok: true, targetId: bot2.id })
    expect(bot2.effects.overclockedUntilMs).toBe(15_000)

    // 5. double-points (cost 6, 12s)
    expect(usePlayerAbility(match, human.id, 'double-points', rng)).toEqual({ ok: true })
    expect(human.effects.doublePointsUntilMs).toBe(17_000)

    // 6. scramble (cost 7, 6s)
    const scrRes = usePlayerAbility(match, human.id, 'scramble', rng)
    expect(scrRes).toEqual({ ok: true, targetId: bot2.id })
    expect(bot2.effects.scrambledUntilMs).toBe(11_000)

    // 7. emergency-bomb (cost 8)
    hardDropHumanCrate(match, rng)
    moveHumanCrate(match, -1)
    hardDropHumanCrate(match, rng)
    expect(human.board.placed.length).toBeGreaterThanOrEqual(2)
    const bombRes = usePlayerAbility(match, human.id, 'emergency-bomb', rng)
    expect(bombRes.ok).toBe(true)
    expect(bombRes.impacts?.length).toBeGreaterThanOrEqual(2)
    expect(human.board.placed).toHaveLength(0)

    // Feed capping at 25 events
    human.points = 200
    for (let i = 0; i < 30; i++) {
      usePlayerAbility(match, human.id, 'send-crates', rng)
    }
    expect(match.feed.length).toBeLessThanOrEqual(25)
  })

  it('credits KO to lastAttackerId when an attacked player tops out', () => {
    const rng = mulberry32(40)
    const match = createCratesMatch({ botCount: 2, rng })
    const human = getHumanPlayer(match)
    const bot1 = match.players[1]!

    // Fill bot1's spawn column all the way to the top
    bot1.board.placed = []
    for (let row = 0; row < CRATES_ROWS; row++) {
      bot1.board.placed.push({
        id: 100 + row,
        kind: 'wood',
        col: 3,
        row,
        width: 1,
        height: 1,
        hp: 1,
        maxHp: 1,
      })
    }
    bot1.board.falling = null
    bot1.board.spawnCooldownMs = 0

    // Human attacks bot1 so human is lastAttackerId
    human.points = 10
    bot1.points = 50 // ensure 'leader' picks bot1
    expect(usePlayerAbility(match, human.id, 'send-crates', rng).targetId).toBe(bot1.id)

    const { newlyEliminatedIds } = stepCratesMatch(match, 50, false, rng)
    expect(newlyEliminatedIds).toContain(bot1.id)
    expect(bot1.board.alive).toBe(false)
    expect(bot1.placement).toBe(3)
    expect(human.koCount).toBe(1)
  })
})

describe('stepCratesMatch & bot AI', () => {
  it('bots steer falling crates toward lower columns, solve virtual maths, and earn points', () => {
    const rng = mulberry32(50)
    const match = createCratesMatch({ botCount: 5, rng })

    // Place crates in col 3 for bot1 so it must steer away from the spawn column
    const bot1 = match.players[1]!
    bot1.board.placed.push(
      { id: 500, kind: 'wood', col: 3, row: CRATES_ROWS - 1, width: 1, height: 1, hp: 1, maxHp: 1 },
      { id: 501, kind: 'wood', col: 3, row: CRATES_ROWS - 2, width: 1, height: 1, hp: 1, maxHp: 1 },
    )
    expect(bot1.board.falling?.col).toBe(3)

    // Step 1 second — bot1 should steer off col 3
    for (let i = 0; i < 20; i++) {
      stepCratesMatch(match, 50, false, rng)
    }
    expect(bot1.board.falling?.col).not.toBe(3)

    // Step another 15 seconds — bots solve virtual maths and earn points
    for (let i = 0; i < 300; i++) {
      stepCratesMatch(match, 50, false, rng)
    }

    const bots = match.players.slice(1)
    const totalSolved = bots.reduce((sum, b) => sum + b.solvedCount, 0)
    const totalEarned = bots.reduce((sum, b) => sum + b.totalPointsEarned, 0)
    expect(totalSolved).toBeGreaterThan(5)
    expect(totalEarned).toBeGreaterThan(5)
  })

  it('runs a full match to finished with a valid winnerId and unique placements 1..N', () => {
    const rng = mulberry32(77)
    const match = createCratesMatch({ botCount: 7, rng })

    // Simulate up to 6 minutes in 100ms steps
    const maxSteps = 3600
    for (let i = 0; i < maxSteps && match.phase === 'playing'; i++) {
      stepCratesMatch(match, 100, false, rng)
    }

    expect(match.phase).toBe('finished')
    expect(match.winnerId).not.toBeNull()

    const winner = match.players.find((p) => p.id === match.winnerId)
    expect(winner).toBeDefined()
    expect(winner?.placement).toBe(1)

    const placements = match.players.map((p) => p.placement)
    expect(placements.every((pl) => pl !== null)).toBe(true)

    const sorted = [...(placements as number[])].sort((a, b) => a - b)
    expect(sorted).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
  })
})

describe('getOpponentSummaries', () => {
  it('returns stable summaries with accurate targeting, attacker, and status flags', () => {
    const rng = mulberry32(99)
    const match = createCratesMatch({ botCount: 3, nowMs: 1_000, rng })
    const human = getHumanPlayer(match)
    const bot1 = match.players[1]!
    const bot2 = match.players[2]!
    const bot3 = match.players[3]!

    bot1.points = 10
    bot2.points = 25
    bot3.points = 5

    // Give bot3 a tall stack
    bot3.board.placed.push({
      id: 999,
      kind: 'wood',
      col: 0,
      row: CRATES_ROWS - 6,
      width: 1,
      height: 1,
      hp: 1,
      maxHp: 1,
    })

    // Mark bot1 as attacker and bot2 as overclocked + scrambled
    human.lastAttackerId = bot1.id
    bot2.effects.overclockedUntilMs = 5_000
    bot2.effects.scrambledUntilMs = 5_000

    // Default target mode is 'leader' -> bot2
    const leaderSummaries = getOpponentSummaries(match)
    expect(leaderSummaries).toHaveLength(3)
    expect(leaderSummaries.map((s) => s.id)).toEqual([bot1.id, bot2.id, bot3.id])
    expect(leaderSummaries[0]?.isAttacker).toBe(true)
    expect(leaderSummaries[0]?.isTargeted).toBe(false)
    expect(leaderSummaries[1]?.isTargeted).toBe(true)
    expect(leaderSummaries[1]?.isOverclocked).toBe(true)
    expect(leaderSummaries[1]?.isScrambled).toBe(true)
    expect(leaderSummaries[2]?.maxHeight).toBe(getMaxHeight(bot3.board))
    expect(leaderSummaries[2]?.maxHeight).toBe(6)

    // 'nearly-out' -> bot3
    setHumanTargetMode(match, 'nearly-out')
    const nearlyOutSummaries = getOpponentSummaries(match)
    expect(nearlyOutSummaries[2]?.isTargeted).toBe(true)
    expect(nearlyOutSummaries[1]?.isTargeted).toBe(false)

    // 'attackers' -> bot1
    setHumanTargetMode(match, 'attackers')
    const attackerSummaries = getOpponentSummaries(match)
    expect(attackerSummaries[0]?.isTargeted).toBe(true)

    // 'random' -> no fixed target (flicker-free)
    setHumanTargetMode(match, 'random')
    const randomSummaries = getOpponentSummaries(match)
    expect(randomSummaries.every((s) => !s.isTargeted)).toBe(true)
  })
})
