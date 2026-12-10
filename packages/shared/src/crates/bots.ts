import {
  bombBottomRow,
  clearTallestCrates,
  createBoardState,
  enqueueIncomingCrates,
  getColumnHeights,
  getMaxHeight,
  hardDropFallingCrate,
  moveFallingCrate,
  stepBoard,
} from './board'
import { generateMathSet, matchMathAnswer, replaceMathProblem } from './maths'
import {
  canAffordAbility,
  createDefaultEffects,
  cycleTargetMode,
  getAbilityEffectPayload,
  getDropSpeedMultiplier,
  getPointsMultiplier,
  getShopAbility,
  isScrambled,
  resolveTarget,
} from './shop'
import {
  CRATES_DANGER_ROW,
  CRATES_ROWS,
  TARGET_MODES,
  type ClearImpact,
  type MatchFeedEvent,
  type MathProblem,
  type MathSet,
  type MathTier,
  type OpponentSummary,
  type PlayerState,
  type ShopAbilityId,
  type TargetMode,
} from './types'

export type BotSkill = 'slow' | 'average' | 'fast'

export interface BotBrain {
  skill: BotSkill
  moveCooldownMs: number
  solveCooldownMs: number
  shopCooldownMs: number
  solveSpeedFactor: number
}

export interface CratesMatchState {
  players: PlayerState[]
  humanId: string
  humanMaths: MathSet
  startedAtMs: number
  nowMs: number
  phase: 'playing' | 'finished'
  winnerId: string | null
  feed: MatchFeedEvent[]
  nextFeedId: number
  botBrains: Record<string, BotBrain>
}

export interface CreateCratesMatchOptions {
  botCount: number
  playerName?: string
  nowMs?: number
  rng?: () => number
}

const MIN_BOTS = 1
const MAX_BOTS = 39
const MAX_FEED_EVENTS = 25

const BASE_DROP_SPEED_START = 1.35
const BASE_DROP_SPEED_MAX = 5.5
const DROP_RAMP_DURATION_MS = 210_000 // 3.5 minutes

const BOT_CALLSIGNS: readonly string[] = [
  'Gantry',
  'Rivet',
  'Winch',
  'Bollard',
  'Tugboat',
  'Pier 9',
  'Dockhand',
  'Cargo',
  'Quay',
  'Ironclad',
  'Capstan',
  'Derrick',
  'Hoist',
  'Shackle',
  'Keel',
  'Stern',
  'Rustbelt',
  'Slipway',
  'Barge',
  'Manifest',
  'Tally',
  'Pallet',
  'Forklift',
  'Beacon',
  'Harbour',
  'Lockgate',
  'Drydock',
  'Tonnage',
  'Ballast',
  'Crane 4',
  'Sling',
  'Hawser',
  'Wharf',
  'Tideway',
  'Mooring',
  'Siren',
  'Foundry',
  'Girder',
  'Strut',
  'Bulkhead',
  'Kestrel',
  'Anvil',
] as const

const TIER_REWARDS: Record<MathTier, { points: 1 | 3 | 5; clears: 1 | 2 | 3 }> = {
  easy: { points: 1, clears: 1 },
  medium: { points: 3, clears: 2 },
  hard: { points: 5, clears: 3 },
}

function randRange(min: number, max: number, rng: () => number): number {
  return min + rng() * (max - min)
}

function pickSkill(rng: () => number): BotSkill {
  const roll = rng()
  if (roll < 0.3) return 'slow'
  if (roll < 0.75) return 'average'
  return 'fast'
}

function nextMoveCooldown(skill: BotSkill, rng: () => number): number {
  switch (skill) {
    case 'slow':
      return randRange(650, 950, rng)
    case 'average':
      return randRange(450, 700, rng)
    case 'fast':
      return randRange(280, 480, rng)
  }
}

function nextSolveCooldown(
  skill: BotSkill,
  tier: MathTier,
  speedFactor: number,
  rng: () => number,
): number {
  let baseMin: number
  let baseMax: number

  if (skill === 'slow') {
    if (tier === 'easy') {
      baseMin = 5_800
      baseMax = 7_800
    } else if (tier === 'medium') {
      baseMin = 9_500
      baseMax = 13_000
    } else {
      baseMin = 14_000
      baseMax = 18_500
    }
  } else if (skill === 'average') {
    if (tier === 'easy') {
      baseMin = 4_500
      baseMax = 6_200
    } else if (tier === 'medium') {
      baseMin = 7_400
      baseMax = 10_000
    } else {
      baseMin = 11_000
      baseMax = 14_500
    }
  } else {
    if (tier === 'easy') {
      baseMin = 3_600
      baseMax = 5_000
    } else if (tier === 'medium') {
      baseMin = 6_000
      baseMax = 8_200
    } else {
      baseMin = 9_000
      baseMax = 12_000
    }
  }

  return randRange(baseMin, baseMax, rng) * speedFactor
}

function nextShopCooldown(rng: () => number): number {
  return randRange(4_000, 7_000, rng)
}

function pushFeedEvent(
  match: CratesMatchState,
  kind: MatchFeedEvent['kind'],
  message: string,
): void {
  match.feed.push({
    id: match.nextFeedId++,
    atMs: match.nowMs,
    message,
    kind,
  })
  if (match.feed.length > MAX_FEED_EVENTS) {
    match.feed.splice(0, match.feed.length - MAX_FEED_EVENTS)
  }
}

function shuffleCallsigns(rng: () => number): string[] {
  const pool = [...BOT_CALLSIGNS]
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = pool[i]!
    pool[i] = pool[j]!
    pool[j] = tmp
  }
  return pool
}

export function getBaseDropSpeed(elapsedMs: number): number {
  if (elapsedMs <= 0) return BASE_DROP_SPEED_START
  const t = Math.min(1, elapsedMs / DROP_RAMP_DURATION_MS)
  const curve = 0.65 * t + 0.35 * t * t
  return BASE_DROP_SPEED_START + (BASE_DROP_SPEED_MAX - BASE_DROP_SPEED_START) * curve
}

export function createCratesMatch(options: CreateCratesMatchOptions): CratesMatchState {
  const rng = options.rng ?? Math.random
  const nowMs = options.nowMs ?? 0
  const botCount = Math.max(MIN_BOTS, Math.min(MAX_BOTS, Math.floor(options.botCount)))
  const playerName = options.playerName?.trim() || 'You'
  const humanId = 'human'

  const human: PlayerState = {
    id: humanId,
    name: playerName,
    isBot: false,
    board: createBoardState(rng),
    points: 0,
    totalPointsEarned: 0,
    solvedCount: 0,
    koCount: 0,
    targetMode: 'leader',
    lastAttackerId: null,
    effects: createDefaultEffects(),
    eliminatedAtMs: null,
    placement: null,
  }

  const players: PlayerState[] = [human]
  const botBrains: Record<string, BotBrain> = {}
  const callsigns = shuffleCallsigns(rng)

  for (let i = 0; i < botCount; i++) {
    const id = `bot-${i + 1}`
    const name = callsigns[i] ?? `Dock ${i + 1}`
    const skill = pickSkill(rng)
    const speedFactor = randRange(0.9, 1.15, rng)
    const targetModeIdx = Math.min(
      TARGET_MODES.length - 1,
      Math.floor(rng() * TARGET_MODES.length),
    )

    players.push({
      id,
      name,
      isBot: true,
      board: createBoardState(rng),
      points: 0,
      totalPointsEarned: 0,
      solvedCount: 0,
      koCount: 0,
      targetMode: TARGET_MODES[targetModeIdx] ?? 'leader',
      lastAttackerId: null,
      effects: createDefaultEffects(),
      eliminatedAtMs: null,
      placement: null,
    })

    botBrains[id] = {
      skill,
      moveCooldownMs: nextMoveCooldown(skill, rng),
      solveCooldownMs: nextSolveCooldown(skill, 'easy', speedFactor, rng),
      shopCooldownMs: nextShopCooldown(rng),
      solveSpeedFactor: speedFactor,
    }
  }

  const match: CratesMatchState = {
    players,
    humanId,
    humanMaths: generateMathSet(rng),
    startedAtMs: nowMs,
    nowMs,
    phase: 'playing',
    winnerId: null,
    feed: [],
    nextFeedId: 1,
    botBrains,
  }

  pushFeedEvent(match, 'system', `Shift started — ${players.length} dockyards active.`)
  return match
}

export function getHumanPlayer(match: CratesMatchState): PlayerState {
  const first = match.players[0]
  if (first && first.id === match.humanId) {
    return first
  }
  const found = match.players.find((p) => p.id === match.humanId)
  if (!found) {
    throw new Error(`Human player "${match.humanId}" not found in match`)
  }
  return found
}

function finalizeEliminations(
  match: CratesMatchState,
  newlyEliminated: PlayerState[],
): string[] {
  if (newlyEliminated.length === 0) return []

  const alivePlayers = match.players.filter((p) => p.board.alive)
  const remainingAlive = alivePlayers.length
  const eliminatedIds: string[] = []

  // Sort simultaneously eliminated players so higher points gets the better placement
  const ordered = [...newlyEliminated].sort(
    (a, b) => a.totalPointsEarned - b.totalPointsEarned || a.points - b.points,
  )

  for (let i = 0; i < ordered.length; i++) {
    const p = ordered[i]!
    const placement = remainingAlive + ordered.length - i
    p.eliminatedAtMs = match.nowMs
    p.placement = placement
    eliminatedIds.push(p.id)

    if (p.lastAttackerId) {
      const attacker = match.players.find((candidate) => candidate.id === p.lastAttackerId)
      if (attacker) {
        attacker.koCount += 1
        pushFeedEvent(match, 'ko', `${attacker.name} KO'd ${p.name} (#${placement})`)
      } else {
        pushFeedEvent(match, 'ko', `${p.name} topped out (#${placement})`)
      }
    } else {
      pushFeedEvent(match, 'ko', `${p.name} topped out (#${placement})`)
    }
  }

  if (remainingAlive === 1) {
    const winner = alivePlayers[0]!
    winner.placement = 1
    match.winnerId = winner.id
    match.phase = 'finished'
    pushFeedEvent(match, 'system', `${winner.name} wins the dockyard!`)
  } else if (remainingAlive === 0) {
    const winner = ordered[ordered.length - 1]!
    winner.placement = 1
    match.winnerId = winner.id
    match.phase = 'finished'
    pushFeedEvent(match, 'system', `${winner.name} wins the dockyard!`)
  }

  return eliminatedIds
}

export function moveHumanCrate(match: CratesMatchState, dx: -1 | 1): boolean {
  if (match.phase !== 'playing') return false
  const human = getHumanPlayer(match)
  return moveFallingCrate(human.board, dx)
}

export function hardDropHumanCrate(match: CratesMatchState, rng?: () => number): boolean {
  if (match.phase !== 'playing') return false
  const human = getHumanPlayer(match)
  const wasAlive = human.board.alive
  const ok = hardDropFallingCrate(human.board, rng)
  if (wasAlive && !human.board.alive && human.eliminatedAtMs === null) {
    finalizeEliminations(match, [human])
  }
  return ok
}

export function setHumanTargetMode(match: CratesMatchState, mode: TargetMode): void {
  const human = getHumanPlayer(match)
  human.targetMode = mode
}

export function cycleHumanTargetMode(match: CratesMatchState): TargetMode {
  const human = getHumanPlayer(match)
  human.targetMode = cycleTargetMode(human.targetMode)
  return human.targetMode
}

export function submitHumanAnswer(
  match: CratesMatchState,
  rawInput: string,
  rng?: () => number,
): { matched: MathProblem | null; pointsAwarded: number; impacts: ClearImpact[] } {
  if (match.phase !== 'playing') {
    return { matched: null, pointsAwarded: 0, impacts: [] }
  }

  const human = getHumanPlayer(match)
  if (!human.board.alive) {
    return { matched: null, pointsAwarded: 0, impacts: [] }
  }

  const matched = matchMathAnswer(match.humanMaths, rawInput)
  if (!matched) {
    return { matched: null, pointsAwarded: 0, impacts: [] }
  }

  const pointsAwarded = matched.points * getPointsMultiplier(human.effects, match.nowMs)
  human.points += pointsAwarded
  human.totalPointsEarned += pointsAwarded
  human.solvedCount += 1

  const impacts = clearTallestCrates(human.board, matched.clears, rng)
  match.humanMaths = replaceMathProblem(match.humanMaths, matched.tier, rng)

  return { matched, pointsAwarded, impacts }
}

export function usePlayerAbility(
  match: CratesMatchState,
  actorId: string,
  abilityId: ShopAbilityId,
  rng?: () => number,
): { ok: boolean; targetId?: string; impacts?: ClearImpact[] } {
  if (match.phase !== 'playing') {
    return { ok: false }
  }

  const actor = match.players.find((p) => p.id === actorId)
  if (!actor || !actor.board.alive) {
    return { ok: false }
  }

  if (!canAffordAbility(actor.points, abilityId)) {
    return { ok: false }
  }

  const def = getShopAbility(abilityId)
  const payload = getAbilityEffectPayload(abilityId)

  if (def.target === 'opponent') {
    const target = resolveTarget(
      actor,
      match.players,
      (p) => getMaxHeight(p.board),
      rng ?? Math.random,
    )
    if (!target) {
      return { ok: false }
    }

    actor.points -= def.cost
    target.lastAttackerId = actor.id

    if (payload.kind === 'crates') {
      enqueueIncomingCrates(
        target.board,
        payload.items.map((kind) => ({ kind, fromId: actor.id })),
      )
    } else if (payload.kind === 'opponent-debuff') {
      if (payload.debuff === 'overclocked') {
        target.effects.overclockedUntilMs =
          Math.max(target.effects.overclockedUntilMs, match.nowMs) + payload.durationMs
      } else {
        target.effects.scrambledUntilMs =
          Math.max(target.effects.scrambledUntilMs, match.nowMs) + payload.durationMs
      }
    }

    if (actor.id === match.humanId || target.id === match.humanId) {
      pushFeedEvent(match, 'attack', `${actor.name} hit ${target.name} with ${def.name}`)
    }

    return { ok: true, targetId: target.id }
  }

  actor.points -= def.cost

  if (payload.kind === 'self-buff') {
    if (payload.buff === 'slowCrane') {
      actor.effects.slowCraneUntilMs =
        Math.max(actor.effects.slowCraneUntilMs, match.nowMs) + payload.durationMs
    } else {
      actor.effects.doublePointsUntilMs =
        Math.max(actor.effects.doublePointsUntilMs, match.nowMs) + payload.durationMs
    }

    if (actor.id === match.humanId) {
      pushFeedEvent(match, 'buff', `${actor.name} activated ${def.name}`)
    }

    return { ok: true }
  }

  const impacts = bombBottomRow(actor.board)
  if (actor.id === match.humanId) {
    pushFeedEvent(match, 'buff', `${actor.name} triggered ${def.name}`)
  }

  return { ok: true, impacts }
}

function chooseBotTargetColumn(player: PlayerState): number | null {
  const falling = player.board.falling
  if (!falling) return null

  const heights = getColumnHeights(player.board)
  const maxCol = player.board.cols - falling.width

  let bestCol = falling.col
  let bestPeak = Number.POSITIVE_INFINITY
  let bestDist = Number.POSITIVE_INFINITY

  for (let col = 0; col <= maxCol; col++) {
    let peak = 0
    for (let c = col; c < col + falling.width; c++) {
      const h = heights[c] ?? 0
      if (h > peak) peak = h
    }
    const dist = Math.abs(col - falling.col)
    if (peak < bestPeak || (peak === bestPeak && dist < bestDist)) {
      bestPeak = peak
      bestDist = dist
      bestCol = col
    }
  }

  return bestCol
}

function pickBotMathTier(skill: BotSkill, maxHeight: number, rng: () => number): MathTier {
  const roll = rng()
  const inDanger = maxHeight >= CRATES_ROWS - CRATES_DANGER_ROW - 1

  if (skill === 'slow') {
    if (inDanger) return roll < 0.75 ? 'easy' : 'medium'
    if (roll < 0.65) return 'easy'
    if (roll < 0.92) return 'medium'
    return 'hard'
  }

  if (skill === 'average') {
    if (inDanger) return roll < 0.5 ? 'easy' : roll < 0.85 ? 'medium' : 'hard'
    if (roll < 0.35) return 'easy'
    if (roll < 0.8) return 'medium'
    return 'hard'
  }

  // fast
  if (inDanger) return roll < 0.3 ? 'easy' : roll < 0.7 ? 'medium' : 'hard'
  if (roll < 0.2) return 'easy'
  if (roll < 0.6) return 'medium'
  return 'hard'
}

function chooseBotAbility(
  match: CratesMatchState,
  bot: PlayerState,
  rng: () => number,
): ShopAbilityId | null {
  const maxHeight = getMaxHeight(bot.board)
  const dangerThreshold = CRATES_ROWS - CRATES_DANGER_ROW - 1

  if (maxHeight >= dangerThreshold) {
    if (canAffordAbility(bot.points, 'emergency-bomb')) {
      return 'emergency-bomb'
    }
    if (
      bot.effects.slowCraneUntilMs <= match.nowMs &&
      canAffordAbility(bot.points, 'slow-crane')
    ) {
      return 'slow-crane'
    }
  }

  if (bot.points < 3) return null

  const roll = rng()
  if (
    bot.effects.doublePointsUntilMs <= match.nowMs &&
    canAffordAbility(bot.points, 'double-points') &&
    roll < 0.22
  ) {
    return 'double-points'
  }
  if (canAffordAbility(bot.points, 'scramble') && roll < 0.38) {
    return 'scramble'
  }
  if (canAffordAbility(bot.points, 'heavy-container') && roll < 0.62) {
    return 'heavy-container'
  }
  if (canAffordAbility(bot.points, 'overclock-target') && roll < 0.82) {
    return 'overclock-target'
  }
  if (canAffordAbility(bot.points, 'send-crates')) {
    return 'send-crates'
  }

  return null
}

function botSteerChance(skill: BotSkill, scrambled: boolean): number {
  let base: number
  switch (skill) {
    case 'slow':
      base = 0.35
      break
    case 'average':
      base = 0.55
      break
    case 'fast':
      base = 0.72
      break
  }
  return scrambled ? base * 0.5 : base
}

function stepBotAI(
  match: CratesMatchState,
  bot: PlayerState,
  dtMs: number,
  rng: () => number,
): void {
  const brain = match.botBrains[bot.id]
  if (!brain) return

  const scrambled = isScrambled(bot.effects, match.nowMs)

  // 1. Steer falling crate one step at a time toward the lowest column
  // Bots occasionally miss steering ticks while focused on maths (more so when scrambled)
  brain.moveCooldownMs -= dtMs
  if (brain.moveCooldownMs <= 0) {
    brain.moveCooldownMs = nextMoveCooldown(brain.skill, rng)
    if (rng() < botSteerChance(brain.skill, scrambled)) {
      const targetCol = chooseBotTargetColumn(bot)
      if (targetCol !== null && bot.board.falling) {
        if (targetCol < bot.board.falling.col) {
          moveFallingCrate(bot.board, -1)
        } else if (targetCol > bot.board.falling.col) {
          moveFallingCrate(bot.board, 1)
        }
      }
    }
  }

  // 2. Periodically solve a virtual math problem (slower when scrambled)
  const solveDt = scrambled ? dtMs * 0.65 : dtMs
  brain.solveCooldownMs -= solveDt
  if (brain.solveCooldownMs <= 0) {
    const maxHeight = getMaxHeight(bot.board)
    const tier = pickBotMathTier(brain.skill, maxHeight, rng)
    const reward = TIER_REWARDS[tier]
    const pointsAwarded = reward.points * getPointsMultiplier(bot.effects, match.nowMs)

    bot.points += pointsAwarded
    bot.totalPointsEarned += pointsAwarded
    bot.solvedCount += 1
    clearTallestCrates(bot.board, reward.clears, rng)

    const nextTier = pickBotMathTier(brain.skill, getMaxHeight(bot.board), rng)
    brain.solveCooldownMs = nextSolveCooldown(
      brain.skill,
      nextTier,
      brain.solveSpeedFactor,
      rng,
    )
  }

  // 3. Periodically spend points in the shop
  brain.shopCooldownMs -= dtMs
  if (brain.shopCooldownMs <= 0) {
    brain.shopCooldownMs = nextShopCooldown(rng)
    const ability = chooseBotAbility(match, bot, rng)
    if (ability) {
      usePlayerAbility(match, bot.id, ability, rng)
    }
  }
}

export function stepCratesMatch(
  match: CratesMatchState,
  dtMs: number,
  humanSoftDrop: boolean,
  rng?: () => number,
): { humanLocked: boolean; newlyEliminatedIds: string[] } {
  if (match.phase !== 'playing' || dtMs <= 0) {
    return { humanLocked: false, newlyEliminatedIds: [] }
  }

  const rand = rng ?? Math.random
  match.nowMs += dtMs

  const baseDropSpeed = getBaseDropSpeed(match.nowMs - match.startedAtMs)
  let humanLocked = false
  const newlyEliminated: PlayerState[] = []

  for (const player of match.players) {
    if (!player.board.alive) continue

    if (player.isBot) {
      stepBotAI(match, player, dtMs, rand)
    }

    const speed = baseDropSpeed * getDropSpeedMultiplier(player.effects, match.nowMs)
    const isHuman = player.id === match.humanId
    const stepResult = stepBoard(
      player.board,
      dtMs,
      speed,
      isHuman ? humanSoftDrop : false,
      rand,
    )

    if (isHuman && stepResult.locked) {
      humanLocked = true
    }

    if (stepResult.toppedOut || !player.board.alive) {
      newlyEliminated.push(player)
    }
  }

  const newlyEliminatedIds = finalizeEliminations(match, newlyEliminated)
  return { humanLocked, newlyEliminatedIds }
}

export function getOpponentSummaries(match: CratesMatchState): OpponentSummary[] {
  const human = getHumanPlayer(match)

  let targetedId: string | null = null
  if (human.board.alive && human.targetMode !== 'random') {
    if (human.targetMode === 'attackers') {
      if (human.lastAttackerId !== null) {
        const attacker = match.players.find(
          (p) => p.id === human.lastAttackerId && p.board.alive && p.id !== human.id,
        )
        targetedId = attacker?.id ?? null
      }
    } else {
      const target = resolveTarget(human, match.players, (p) => getMaxHeight(p.board))
      targetedId = target?.id ?? null
    }
  }

  const summaries: OpponentSummary[] = []
  for (const p of match.players) {
    if (p.id === match.humanId) continue

    const columnHeights = getColumnHeights(p.board)
    let maxHeight = 0
    for (const h of columnHeights) {
      if (h > maxHeight) maxHeight = h
    }

    summaries.push({
      id: p.id,
      name: p.name,
      alive: p.board.alive,
      points: p.points,
      columnHeights,
      maxHeight,
      isTargeted: p.board.alive && p.id === targetedId,
      isAttacker: p.board.alive && p.id === human.lastAttackerId,
      isOverclocked: p.effects.overclockedUntilMs > match.nowMs,
      isScrambled: isScrambled(p.effects, match.nowMs),
      placement: p.placement,
    })
  }

  return summaries
}
