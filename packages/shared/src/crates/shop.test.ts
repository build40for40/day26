import { describe, expect, it } from 'vitest'
import {
  canAffordAbility,
  createDefaultEffects,
  cycleTargetMode,
  getAbilityEffectPayload,
  getDropSpeedMultiplier,
  getPointsMultiplier,
  getShopAbility,
  getShopAbilityByHotkey,
  isScrambled,
  resolveTarget,
} from './shop'
import {
  CRATES_COLS,
  CRATES_ROWS,
  SHOP_ABILITIES,
  TARGET_MODES,
  type PlayerState,
  type ShopAbilityId,
  type TargetMode,
} from './types'

function makePlayer(overrides: Partial<PlayerState> & { id: string; alive?: boolean }): PlayerState {
  const { alive = true, ...rest } = overrides
  return {
    name: overrides.id,
    isBot: false,
    board: {
      cols: CRATES_COLS,
      rows: CRATES_ROWS,
      placed: [],
      falling: null,
      nextQueue: [],
      nextCrateId: 1,
      alive,
      spawnCooldownMs: 0,
    },
    points: 0,
    totalPointsEarned: 0,
    solvedCount: 0,
    koCount: 0,
    targetMode: 'leader',
    lastAttackerId: null,
    effects: createDefaultEffects(),
    eliminatedAtMs: alive ? null : 1000,
    placement: null,
    ...rest,
  }
}

describe('createDefaultEffects', () => {
  it('initializes all effect timers to 0', () => {
    expect(createDefaultEffects()).toEqual({
      slowCraneUntilMs: 0,
      overclockedUntilMs: 0,
      doublePointsUntilMs: 0,
      scrambledUntilMs: 0,
    })
  })
})

describe('getShopAbility & getShopAbilityByHotkey', () => {
  it('returns the matching definition for every shop ability id', () => {
    for (const def of SHOP_ABILITIES) {
      expect(getShopAbility(def.id)).toBe(def)
    }
  })

  it('matches hotkeys case-insensitively for Q/E/R/F/Z/X/C', () => {
    const expected: Record<string, ShopAbilityId> = {
      Q: 'send-crates',
      E: 'heavy-container',
      R: 'slow-crane',
      F: 'overclock-target',
      Z: 'double-points',
      X: 'scramble',
      C: 'emergency-bomb',
    }

    for (const [key, abilityId] of Object.entries(expected)) {
      expect(getShopAbilityByHotkey(key)?.id).toBe(abilityId)
      expect(getShopAbilityByHotkey(key.toLowerCase())?.id).toBe(abilityId)
    }
  })

  it('returns null for non-shop keys', () => {
    for (const key of ['W', 'A', 'S', 'D', 'w', '1', '', 'Tab', 'Enter', ' ']) {
      expect(getShopAbilityByHotkey(key)).toBeNull()
    }
  })
})

describe('cycleTargetMode', () => {
  it('cycles through TARGET_MODES in order and wraps around', () => {
    let mode: TargetMode = TARGET_MODES[0]!
    const visited: TargetMode[] = [mode]
    for (let i = 0; i < TARGET_MODES.length; i++) {
      mode = cycleTargetMode(mode)
      visited.push(mode)
    }
    expect(visited).toEqual(['leader', 'random', 'attackers', 'nearly-out', 'leader'])
  })
})

describe('resolveTarget', () => {
  it('returns null when there are no alive opponents', () => {
    const actor = makePlayer({ id: 'p1', targetMode: 'leader' })
    const dead1 = makePlayer({ id: 'p2', alive: false, points: 99 })
    const dead2 = makePlayer({ id: 'p3', alive: false, points: 50 })

    expect(resolveTarget(actor, [actor], () => 0)).toBeNull()
    expect(resolveTarget(actor, [actor, dead1, dead2], () => 5)).toBeNull()
  })

  describe('leader mode', () => {
    it('picks the alive opponent with the highest points', () => {
      const actor = makePlayer({ id: 'me', targetMode: 'leader', points: 100 })
      const p1 = makePlayer({ id: 'p1', points: 10 })
      const p2 = makePlayer({ id: 'p2', points: 25 })
      const p3 = makePlayer({ id: 'p3', points: 40, alive: false })

      const target = resolveTarget(actor, [actor, p1, p2, p3], () => 3)
      expect(target?.id).toBe('p2')
    })

    it('breaks ties by totalPointsEarned, then lowest height', () => {
      const actor = makePlayer({ id: 'me', targetMode: 'leader' })
      const heights: Record<string, number> = { p1: 6, p2: 8, p3: 2, p4: 5 }
      const getHeight = (p: PlayerState) => heights[p.id] ?? 0

      // Tie on points (15), p2 wins on totalPointsEarned (30 > 20)
      const p1 = makePlayer({ id: 'p1', points: 15, totalPointsEarned: 20 })
      const p2 = makePlayer({ id: 'p2', points: 15, totalPointsEarned: 30 })
      expect(resolveTarget(actor, [actor, p1, p2], getHeight)?.id).toBe('p2')

      // Tie on points (15) and totalPointsEarned (30), p3 wins on lowest height (2 < 5 < 8)
      const p3 = makePlayer({ id: 'p3', points: 15, totalPointsEarned: 30 })
      const p4 = makePlayer({ id: 'p4', points: 15, totalPointsEarned: 30 })
      expect(resolveTarget(actor, [actor, p2, p4, p3], getHeight)?.id).toBe('p3')
    })
  })

  describe('nearly-out mode', () => {
    it('picks the alive opponent with the highest stack, tie-breaking by lowest points', () => {
      const actor = makePlayer({ id: 'me', targetMode: 'nearly-out' })
      const heights: Record<string, number> = {
        me: 13,
        p1: 7,
        p2: 11,
        p3: 11,
        p4: 13,
      }
      const getHeight = (p: PlayerState) => heights[p.id] ?? 0

      const p1 = makePlayer({ id: 'p1', points: 2 })
      const p2 = makePlayer({ id: 'p2', points: 12 })
      const p3 = makePlayer({ id: 'p3', points: 4 })
      const p4 = makePlayer({ id: 'p4', points: 0, alive: false })

      const target = resolveTarget(actor, [actor, p1, p2, p3, p4], getHeight)
      expect(target?.id).toBe('p3')
    })
  })

  describe('attackers mode', () => {
    it('targets lastAttackerId when that opponent is alive', () => {
      const actor = makePlayer({ id: 'me', targetMode: 'attackers', lastAttackerId: 'p2' })
      const p1 = makePlayer({ id: 'p1' })
      const p2 = makePlayer({ id: 'p2' })
      const p3 = makePlayer({ id: 'p3' })

      const target = resolveTarget(actor, [actor, p1, p2, p3], () => 0, () => 0)
      expect(target?.id).toBe('p2')
    })

    it('falls back to random when lastAttackerId is dead', () => {
      const actor = makePlayer({ id: 'me', targetMode: 'attackers', lastAttackerId: 'p2' })
      const p1 = makePlayer({ id: 'p1' })
      const p2 = makePlayer({ id: 'p2', alive: false })
      const p3 = makePlayer({ id: 'p3' })

      expect(resolveTarget(actor, [actor, p1, p2, p3], () => 0, () => 0)?.id).toBe('p1')
      expect(resolveTarget(actor, [actor, p1, p2, p3], () => 0, () => 0.99)?.id).toBe('p3')
    })

    it('falls back to random when lastAttackerId is null', () => {
      const actor = makePlayer({ id: 'me', targetMode: 'attackers', lastAttackerId: null })
      const p1 = makePlayer({ id: 'p1' })
      const p2 = makePlayer({ id: 'p2' })

      expect(resolveTarget(actor, [actor, p1, p2], () => 0, () => 0.75)?.id).toBe('p2')
    })
  })

  describe('random mode', () => {
    it('selects uniformly among alive opponents using rng', () => {
      const actor = makePlayer({ id: 'me', targetMode: 'random' })
      const p1 = makePlayer({ id: 'p1' })
      const dead = makePlayer({ id: 'dead', alive: false })
      const p2 = makePlayer({ id: 'p2' })
      const p3 = makePlayer({ id: 'p3' })
      const players = [actor, p1, dead, p2, p3]

      expect(resolveTarget(actor, players, () => 0, () => 0.0)?.id).toBe('p1')
      expect(resolveTarget(actor, players, () => 0, () => 0.4)?.id).toBe('p2')
      expect(resolveTarget(actor, players, () => 0, () => 0.99)?.id).toBe('p3')
      // Clamps edge-case rng === 1 safely
      expect(resolveTarget(actor, players, () => 0, () => 1.0)?.id).toBe('p3')
    })
  })
})

describe('effect multipliers and expiry', () => {
  it('computes drop speed multiplier for slow, overclocked, stacked, and expired effects', () => {
    const base = createDefaultEffects()
    expect(getDropSpeedMultiplier(base, 1000)).toBe(1.0)

    const slow = { ...base, slowCraneUntilMs: 5000 }
    expect(getDropSpeedMultiplier(slow, 4999)).toBe(0.5)
    expect(getDropSpeedMultiplier(slow, 5000)).toBe(1.0)
    expect(getDropSpeedMultiplier(slow, 6000)).toBe(1.0)

    const overclocked = { ...base, overclockedUntilMs: 5000 }
    expect(getDropSpeedMultiplier(overclocked, 4999)).toBe(1.85)
    expect(getDropSpeedMultiplier(overclocked, 5000)).toBe(1.0)

    const both = { ...base, slowCraneUntilMs: 5000, overclockedUntilMs: 8000 }
    expect(getDropSpeedMultiplier(both, 3000)).toBeCloseTo(0.5 * 1.85, 6)
    expect(getDropSpeedMultiplier(both, 5000)).toBe(1.85)
    expect(getDropSpeedMultiplier(both, 8000)).toBe(1.0)
  })

  it('computes double points multiplier and respects expiry', () => {
    const effects = { ...createDefaultEffects(), doublePointsUntilMs: 12_000 }
    expect(getPointsMultiplier(effects, 0)).toBe(2)
    expect(getPointsMultiplier(effects, 11_999)).toBe(2)
    expect(getPointsMultiplier(effects, 12_000)).toBe(1)
    expect(getPointsMultiplier(effects, 15_000)).toBe(1)
  })

  it('checks scrambled status and respects expiry', () => {
    const effects = { ...createDefaultEffects(), scrambledUntilMs: 6_000 }
    expect(isScrambled(effects, 5_999)).toBe(true)
    expect(isScrambled(effects, 6_000)).toBe(false)
    expect(isScrambled(effects, 7_000)).toBe(false)
  })
})

describe('canAffordAbility', () => {
  it('checks exact cost boundary for all 7 abilities', () => {
    for (const ability of SHOP_ABILITIES) {
      expect(canAffordAbility(ability.cost - 1, ability.id)).toBe(false)
      expect(canAffordAbility(ability.cost, ability.id)).toBe(true)
      expect(canAffordAbility(ability.cost + 5, ability.id)).toBe(true)
    }
  })
})

describe('getAbilityEffectPayload', () => {
  it('returns the expected payload for all 7 shop abilities', () => {
    expect(getAbilityEffectPayload('send-crates')).toEqual({
      kind: 'crates',
      items: ['wood', 'wood'],
    })
    expect(getAbilityEffectPayload('heavy-container')).toEqual({
      kind: 'crates',
      items: ['steel'],
    })
    expect(getAbilityEffectPayload('slow-crane')).toEqual({
      kind: 'self-buff',
      buff: 'slowCrane',
      durationMs: 10_000,
    })
    expect(getAbilityEffectPayload('overclock-target')).toEqual({
      kind: 'opponent-debuff',
      debuff: 'overclocked',
      durationMs: 10_000,
    })
    expect(getAbilityEffectPayload('double-points')).toEqual({
      kind: 'self-buff',
      buff: 'doublePoints',
      durationMs: 12_000,
    })
    expect(getAbilityEffectPayload('scramble')).toEqual({
      kind: 'opponent-debuff',
      debuff: 'scrambled',
      durationMs: 6_000,
    })
    expect(getAbilityEffectPayload('emergency-bomb')).toEqual({
      kind: 'self-bomb',
    })
  })
})
