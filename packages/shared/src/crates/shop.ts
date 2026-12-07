import {
  SHOP_ABILITIES,
  TARGET_MODES,
  type ActiveEffects,
  type CrateKind,
  type PlayerState,
  type ShopAbilityDef,
  type ShopAbilityId,
  type TargetMode,
} from './types'

export const SLOW_CRANE_MULTIPLIER = 0.5
export const OVERCLOCKED_MULTIPLIER = 1.85
export const DOUBLE_POINTS_MULTIPLIER = 2

export type AbilityEffectPayload =
  | { kind: 'crates'; items: CrateKind[] }
  | { kind: 'self-buff'; buff: 'slowCrane' | 'doublePoints'; durationMs: number }
  | { kind: 'opponent-debuff'; debuff: 'overclocked' | 'scrambled'; durationMs: number }
  | { kind: 'self-bomb' }

const ABILITY_BY_ID = new Map<ShopAbilityId, ShopAbilityDef>(
  SHOP_ABILITIES.map((ability) => [ability.id, ability]),
)

const ABILITY_BY_HOTKEY = new Map<string, ShopAbilityDef>(
  SHOP_ABILITIES.map((ability) => [ability.hotkey.toUpperCase(), ability]),
)

export function createDefaultEffects(): ActiveEffects {
  return {
    slowCraneUntilMs: 0,
    overclockedUntilMs: 0,
    doublePointsUntilMs: 0,
    scrambledUntilMs: 0,
  }
}

export function getShopAbility(id: ShopAbilityId): ShopAbilityDef {
  const def = ABILITY_BY_ID.get(id)
  if (!def) {
    throw new Error(`Unknown shop ability: ${id}`)
  }
  return def
}

export function getShopAbilityByHotkey(key: string): ShopAbilityDef | null {
  return ABILITY_BY_HOTKEY.get(key.toUpperCase()) ?? null
}

export function cycleTargetMode(current: TargetMode): TargetMode {
  const idx = TARGET_MODES.indexOf(current)
  const nextIdx = idx === -1 ? 0 : (idx + 1) % TARGET_MODES.length
  return TARGET_MODES[nextIdx] ?? 'leader'
}

function pickRandomOpponent(
  opponents: readonly PlayerState[],
  rng: () => number,
): PlayerState | null {
  if (opponents.length === 0) return null
  const rawIndex = Math.floor(rng() * opponents.length)
  const clampedIndex = Math.min(opponents.length - 1, Math.max(0, rawIndex))
  return opponents[clampedIndex] ?? null
}

export function resolveTarget(
  actor: PlayerState,
  players: readonly PlayerState[],
  getHeight: (p: PlayerState) => number,
  rng: () => number = Math.random,
): PlayerState | null {
  const opponents = players.filter((p) => p.id !== actor.id && p.board.alive)
  if (opponents.length === 0) return null

  switch (actor.targetMode) {
    case 'leader': {
      let best = opponents[0]!
      let bestHeight = getHeight(best)
      for (let i = 1; i < opponents.length; i++) {
        const candidate = opponents[i]!
        const candidateHeight = getHeight(candidate)
        if (
          candidate.points > best.points ||
          (candidate.points === best.points &&
            candidate.totalPointsEarned > best.totalPointsEarned) ||
          (candidate.points === best.points &&
            candidate.totalPointsEarned === best.totalPointsEarned &&
            candidateHeight < bestHeight)
        ) {
          best = candidate
          bestHeight = candidateHeight
        }
      }
      return best
    }

    case 'nearly-out': {
      let best = opponents[0]!
      let bestHeight = getHeight(best)
      for (let i = 1; i < opponents.length; i++) {
        const candidate = opponents[i]!
        const candidateHeight = getHeight(candidate)
        if (
          candidateHeight > bestHeight ||
          (candidateHeight === bestHeight && candidate.points < best.points)
        ) {
          best = candidate
          bestHeight = candidateHeight
        }
      }
      return best
    }

    case 'attackers': {
      if (actor.lastAttackerId !== null) {
        const attacker = opponents.find((p) => p.id === actor.lastAttackerId)
        if (attacker) return attacker
      }
      return pickRandomOpponent(opponents, rng)
    }

    case 'random':
      return pickRandomOpponent(opponents, rng)
  }
}

export function getDropSpeedMultiplier(effects: ActiveEffects, nowMs: number): number {
  let multiplier = 1.0
  if (effects.slowCraneUntilMs > nowMs) {
    multiplier *= SLOW_CRANE_MULTIPLIER
  }
  if (effects.overclockedUntilMs > nowMs) {
    multiplier *= OVERCLOCKED_MULTIPLIER
  }
  return multiplier
}

export function getPointsMultiplier(effects: ActiveEffects, nowMs: number): number {
  return effects.doublePointsUntilMs > nowMs ? DOUBLE_POINTS_MULTIPLIER : 1
}

export function isScrambled(effects: ActiveEffects, nowMs: number): boolean {
  return effects.scrambledUntilMs > nowMs
}

export function canAffordAbility(points: number, id: ShopAbilityId): boolean {
  return points >= getShopAbility(id).cost
}

export function getAbilityEffectPayload(id: ShopAbilityId): AbilityEffectPayload {
  const def = getShopAbility(id)
  switch (id) {
    case 'send-crates':
      return { kind: 'crates', items: ['wood', 'wood'] }
    case 'heavy-container':
      return { kind: 'crates', items: ['steel'] }
    case 'slow-crane':
      return {
        kind: 'self-buff',
        buff: 'slowCrane',
        durationMs: def.durationMs ?? 10_000,
      }
    case 'overclock-target':
      return {
        kind: 'opponent-debuff',
        debuff: 'overclocked',
        durationMs: def.durationMs ?? 10_000,
      }
    case 'double-points':
      return {
        kind: 'self-buff',
        buff: 'doublePoints',
        durationMs: def.durationMs ?? 12_000,
      }
    case 'scramble':
      return {
        kind: 'opponent-debuff',
        debuff: 'scrambled',
        durationMs: def.durationMs ?? 6_000,
      }
    case 'emergency-bomb':
      return { kind: 'self-bomb' }
  }
}
