import { londonDateLabel, randInt, randomPuzzleSeed, resolvePuzzleSeed, seededRng } from './daily'

export interface PubDrink {
  id: string
  name: string
  pence: number
  /** Round-priced drinks come first; the rest join from the second difficulty step. */
  round: boolean
}

export interface PubOrderLine {
  drink: PubDrink
  quantity: number
}

export interface PubOrder {
  lines: PubOrderLine[]
}

export type PubCustomerArchetype = 'regular' | 'office' | 'student' | 'older-woman' | 'tourist' | 'football-fan'
export type PubCustomerMood = 'neutral' | 'impatient' | 'furious' | 'happy'
export type PubCustomerPhase = 'entering' | 'queued' | 'pouring' | 'leaving'
export type PubGameStatus = 'ready' | 'playing' | 'paused' | 'gameover'

export const PUB_ARCHETYPES: readonly PubCustomerArchetype[] = [
  'regular',
  'office',
  'student',
  'older-woman',
  'tourist',
  'football-fan',
]

export const PUB_MENU: readonly PubDrink[] = [
  { id: 'coke', name: 'Coke', pence: 300, round: true },
  { id: 'lime-soda', name: 'Lime and soda', pence: 250, round: true },
  { id: 'ale', name: 'Pint of ale', pence: 550, round: true },
  { id: 'wine-bottle', name: 'Bottle of house wine', pence: 2400, round: true },
  { id: 'lager', name: 'Pint of lager', pence: 620, round: false },
  { id: 'stout', name: 'Pint of stout', pence: 640, round: false },
  { id: 'cider', name: 'Pint of cider', pence: 590, round: false },
  { id: 'red', name: 'Glass of red', pence: 730, round: false },
]

const ROUND_DRINKS = PUB_MENU.filter((d) => d.round)

export const PUB_MAX_OPEN_ORDERS = 10
export const PUB_MAX_TIP = 0.15
export const PUB_STEP_MS = 30_000
export const PUB_ENTERING_MS = 900
export const PUB_POURING_MS = 1400
export const PUB_LEAVING_MS = 1200
export const PUB_WRONG_FLASH_MS = 800
export const PUB_WRONG_PATIENCE_PENALTY = 0.25
export const PUB_EMPTY_FAST_FORWARD_GAP_MS = 900
export const PUB_EMPTY_FAST_FORWARD_RATE = 3.5

const PUB_LAUNCH_DATE = '2026-12-07'

export function pubOrderTotal(order: PubOrder): number {
  return order.lines.reduce((sum, line) => sum + line.drink.pence * line.quantity, 0)
}

/** Up to 15% of the order, scaled by the patience left (0 to 1), rounded to 10p. */
export function pubTip(totalPence: number, patience: number): number {
  const share = Math.min(Math.max(patience, 0), 1) * PUB_MAX_TIP
  return Math.round((totalPence * share) / 10) * 10
}

/** 1270 → "£12.70" */
export function formatPounds(pence: number): string {
  return `£${(pence / 100).toFixed(2)}`
}

/** 174_000 → "2:54" */
export function formatShiftTime(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export function pubShiftNumber(date: string): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${PUB_LAUNCH_DATE}T00:00:00Z`)) / 864e5) + 1
}

export function pubMoodForPatience(patience: number): Exclude<PubCustomerMood, 'happy'> {
  if (patience > 0.5) return 'neutral'
  if (patience > 0.15) return 'impatient'
  return 'furious'
}

export interface PubScheduledCustomer {
  id: number
  archetype: PubCustomerArchetype
  arrivalMs: number
  patienceDurationMs: number
  step: number
  order: PubOrder
}

interface StepConfig {
  minGapMs: number
  maxGapMs: number
  minLines: number
  maxLines: number
  maxQty: number
  roundOnly: boolean
  minPatienceMs: number
  maxPatienceMs: number
}

function stepConfig(step: number): StepConfig {
  if (step <= 0) {
    return {
      minGapMs: 5500,
      maxGapMs: 6500,
      minLines: 1,
      maxLines: 2,
      maxQty: 2,
      roundOnly: true,
      minPatienceMs: 42_000,
      maxPatienceMs: 45_000,
    }
  }
  if (step === 1) {
    return {
      minGapMs: 5000,
      maxGapMs: 5800,
      minLines: 1,
      maxLines: 2,
      maxQty: 2,
      roundOnly: false,
      minPatienceMs: 41_000,
      maxPatienceMs: 44_000,
    }
  }
  if (step === 2) {
    return {
      minGapMs: 4300,
      maxGapMs: 5000,
      minLines: 1,
      maxLines: 3,
      maxQty: 2,
      roundOnly: false,
      minPatienceMs: 40_000,
      maxPatienceMs: 43_000,
    }
  }
  if (step === 3) {
    return {
      minGapMs: 3700,
      maxGapMs: 4400,
      minLines: 2,
      maxLines: 3,
      maxQty: 3,
      roundOnly: false,
      minPatienceMs: 39_000,
      maxPatienceMs: 42_000,
    }
  }
  if (step === 4) {
    return {
      minGapMs: 3100,
      maxGapMs: 3700,
      minLines: 2,
      maxLines: 4,
      maxQty: 3,
      roundOnly: false,
      minPatienceMs: 38_000,
      maxPatienceMs: 41_000,
    }
  }
  if (step === 5) {
    return {
      minGapMs: 2500,
      maxGapMs: 3100,
      minLines: 2,
      maxLines: 4,
      maxQty: 3,
      roundOnly: false,
      minPatienceMs: 38_000,
      maxPatienceMs: 40_000,
    }
  }
  return {
    minGapMs: 2000,
    maxGapMs: 2500,
    minLines: 2,
    maxLines: 4,
    maxQty: 3,
    roundOnly: false,
    minPatienceMs: 38_000,
    maxPatienceMs: 40_000,
  }
}

export interface PubShift {
  readonly date: string
  readonly seed: string
  next(): PubScheduledCustomer
  peek(): PubScheduledCustomer
}

/**
 * Deterministic customer stream seeded by a London date (mapped to one of 365
 * canonical daily inputs) or any explicit seed string (such as a random replay seed).
 */
export function createPubShift(dateOrSeed: string): PubShift {
  const seed = resolvePuzzleSeed(dateOrSeed)
  const rng = seededRng(`pub:${seed}`)
  let nextId = 1
  let lastArrivalMs = 0
  let prevArchetype: PubCustomerArchetype | null = null
  let buffered: PubScheduledCustomer | null = null

  function generateOne(): PubScheduledCustomer {
    const id = nextId++
    let arrivalMs: number
    if (id === 1) {
      arrivalMs = 0
    } else if (id === 2) {
      arrivalMs = 2500
    } else {
      const prevStep = Math.floor(lastArrivalMs / PUB_STEP_MS)
      const gapCfg = stepConfig(prevStep)
      arrivalMs = lastArrivalMs + randInt(rng, gapCfg.minGapMs, gapCfg.maxGapMs)
    }
    lastArrivalMs = arrivalMs

    const step = Math.floor(arrivalMs / PUB_STEP_MS)
    const cfg = stepConfig(step)

    let archetype = PUB_ARCHETYPES[randInt(rng, 0, PUB_ARCHETYPES.length - 1)]!
    if (archetype === prevArchetype) {
      const idx = PUB_ARCHETYPES.indexOf(archetype)
      archetype = PUB_ARCHETYPES[(idx + 1 + randInt(rng, 0, PUB_ARCHETYPES.length - 2)) % PUB_ARCHETYPES.length]!
    }
    prevArchetype = archetype

    const pool = (cfg.roundOnly ? ROUND_DRINKS : PUB_MENU).slice()
    const lineCount = Math.min(randInt(rng, cfg.minLines, cfg.maxLines), pool.length)
    const lines: PubOrderLine[] = []
    for (let i = 0; i < lineCount; i++) {
      const pick = randInt(rng, i, pool.length - 1)
      const drink = pool[pick]!
      pool[pick] = pool[i]!
      pool[i] = drink
      lines.push({ drink, quantity: randInt(rng, 1, cfg.maxQty) })
    }

    const patienceDurationMs = randInt(rng, cfg.minPatienceMs, cfg.maxPatienceMs)
    return {
      id,
      archetype,
      arrivalMs,
      patienceDurationMs,
      step,
      order: { lines },
    }
  }

  return {
    date: dateOrSeed,
    seed,
    peek() {
      if (!buffered) buffered = generateOne()
      return buffered
    },
    next() {
      const c = buffered ?? generateOne()
      buffered = null
      return c
    },
  }
}

/** Fresh randomly seeded customer stream for signed-in "Play again" replay shifts. */
export function createRandomPubShift(seed: string = randomPuzzleSeed('pub')): PubShift {
  return createPubShift(seed)
}

export function buildPubSchedule(dateOrSeed: string, count = 60): PubScheduledCustomer[] {
  const shift = createPubShift(dateOrSeed)
  const list: PubScheduledCustomer[] = []
  for (let i = 0; i < count; i++) list.push(shift.next())
  return list
}

export interface PubActiveCustomer {
  id: number
  archetype: PubCustomerArchetype
  mood: PubCustomerMood
  phase: PubCustomerPhase
  patience: number
  patienceDurationMs: number
  slot: number
  phaseProgress: number
  itemCount: number
  wrongFlash: number
  order: PubOrder
}

export interface PubSceneCustomerSnapshot {
  id: number
  archetype: PubCustomerArchetype
  mood: PubCustomerMood
  phase: PubCustomerPhase
  patience: number
  slot: number
  phaseProgress: number
  selected: boolean
  itemCount: number
  wrongFlash: number
}

export interface PubSceneSnapshot {
  customers: PubSceneCustomerSnapshot[]
  bartenderPouring: boolean
  status: PubGameStatus
  elapsedMs: number
}

export type PubServeOutcome =
  | { ok: true; customerId: number; orderPence: number; tipPence: number; totalPence: number }
  | { ok: false; reason: 'not-playing' | 'no-order' }
  | { ok: false; reason: 'wrong'; customerId: number; patience: number }

export interface PubTickResult {
  arrived: PubActiveCustomer[]
  gameOver: boolean
}

export class PubGame {
  readonly date: string
  readonly seed: string
  private shift: PubShift
  status: PubGameStatus = 'ready'
  elapsedMs = 0
  ordersTotalPence = 0
  tipsTotalPence = 0
  ordersServed = 0
  wrongAttempts = 0
  customers: PubActiveCustomer[] = []
  selectedId: number | null = null

  constructor(dateOrSeed: string) {
    this.date = dateOrSeed
    this.shift = createPubShift(dateOrSeed)
    this.seed = this.shift.seed
  }

  get takingsPence(): number {
    return this.ordersTotalPence + this.tipsTotalPence
  }

  get openOrders(): PubActiveCustomer[] {
    return this.customers.filter((c) => c.phase === 'entering' || c.phase === 'queued')
  }

  get selectedOrder(): PubActiveCustomer | null {
    const open = this.openOrders
    if (!open.length) return null
    return open.find((c) => c.id === this.selectedId) ?? open[0]!
  }

  get bartenderPouring(): boolean {
    return this.customers.some((c) => c.phase === 'pouring')
  }

  get sceneState(): PubSceneSnapshot {
    const activeSelectedId = this.selectedOrder?.id ?? null
    return {
      customers: this.customers.map((c) => ({
        id: c.id,
        archetype: c.archetype,
        mood: c.mood,
        phase: c.phase,
        patience: c.patience,
        slot: c.slot,
        phaseProgress: c.phaseProgress,
        selected: (c.phase === 'entering' || c.phase === 'queued') && c.id === activeSelectedId,
        itemCount: c.itemCount,
        wrongFlash: c.wrongFlash,
      })),
      bartenderPouring: this.bartenderPouring,
      status: this.status,
      elapsedMs: this.elapsedMs,
    }
  }

  start(): PubTickResult {
    if (this.status !== 'ready') return { arrived: [], gameOver: false }
    this.status = 'playing'
    this.elapsedMs = 0
    return this.spawnDue(0)
  }

  pause(): void {
    if (this.status === 'playing') this.status = 'paused'
  }

  resume(): void {
    if (this.status === 'paused') this.status = 'playing'
  }

  select(id: number): boolean {
    const match = this.openOrders.find((c) => c.id === id)
    if (!match) return false
    this.selectedId = match.id
    return true
  }

  tick(dtMs: number): PubTickResult {
    if (this.status !== 'playing' || dtMs <= 0) return { arrived: [], gameOver: false }
    const prevElapsed = this.elapsedMs
    const nextArrival = this.shift.peek().arrivalMs
    const remaining = nextArrival - this.elapsedMs
    const fastForward = this.openOrders.length === 0 && remaining > PUB_EMPTY_FAST_FORWARD_GAP_MS
    const clockAdvance = fastForward ? Math.min(dtMs * PUB_EMPTY_FAST_FORWARD_RATE, remaining) : dtMs
    this.elapsedMs += clockAdvance

    const surviving: PubActiveCustomer[] = []
    for (const c of this.customers) {
      if (c.phase === 'entering' || c.phase === 'queued') {
        c.patience = Math.max(0, c.patience - dtMs / c.patienceDurationMs)
        c.mood = pubMoodForPatience(c.patience)
        if (c.wrongFlash > 0) {
          c.wrongFlash = Math.max(0, c.wrongFlash - dtMs / PUB_WRONG_FLASH_MS)
        }
        if (c.phase === 'entering') {
          c.phaseProgress += dtMs / PUB_ENTERING_MS
          if (c.phaseProgress >= 1) {
            c.phase = 'queued'
            c.phaseProgress = 0
          }
        }
        surviving.push(c)
      } else if (c.phase === 'pouring') {
        c.phaseProgress += dtMs / PUB_POURING_MS
        if (c.phaseProgress >= 1) {
          c.phase = 'leaving'
          c.phaseProgress = 0
        }
        surviving.push(c)
      } else {
        c.phaseProgress += dtMs / PUB_LEAVING_MS
        if (c.phaseProgress < 1) surviving.push(c)
      }
    }
    this.customers = surviving
    this.reindexSlots()

    return this.spawnDue(prevElapsed)
  }

  serve(pence: number): PubServeOutcome {
    if (this.status !== 'playing') return { ok: false, reason: 'not-playing' }
    const target = this.selectedOrder
    if (!target) return { ok: false, reason: 'no-order' }

    const expected = pubOrderTotal(target.order)
    if (pence !== expected) {
      this.wrongAttempts += 1
      target.patience = Math.max(0, target.patience - PUB_WRONG_PATIENCE_PENALTY)
      target.mood = pubMoodForPatience(target.patience)
      target.wrongFlash = 1
      return { ok: false, reason: 'wrong', customerId: target.id, patience: target.patience }
    }

    const tipPence = pubTip(expected, target.patience)
    this.ordersTotalPence += expected
    this.tipsTotalPence += tipPence
    this.ordersServed += 1

    target.phase = 'pouring'
    target.phaseProgress = 0
    target.mood = 'happy'
    target.wrongFlash = 0

    this.reindexSlots()
    this.selectedId = this.openOrders[0]?.id ?? null

    return {
      ok: true,
      customerId: target.id,
      orderPence: expected,
      tipPence,
      totalPence: expected + tipPence,
    }
  }

  private spawnDue(prevElapsed: number): PubTickResult {
    const arrived: PubActiveCustomer[] = []
    while (this.shift.peek().arrivalMs <= this.elapsedMs) {
      const openCount = this.openOrders.length
      if (openCount >= PUB_MAX_OPEN_ORDERS) {
        this.status = 'gameover'
        this.elapsedMs = Math.max(prevElapsed, this.shift.peek().arrivalMs)
        return { arrived, gameOver: true }
      }
      const next = this.shift.next()
      const ageMs = Math.max(0, this.elapsedMs - next.arrivalMs)
      const patience = Math.max(0, 1 - ageMs / next.patienceDurationMs)
      const entered = ageMs >= PUB_ENTERING_MS
      const customer: PubActiveCustomer = {
        id: next.id,
        archetype: next.archetype,
        mood: pubMoodForPatience(patience),
        phase: entered ? 'queued' : 'entering',
        patience,
        patienceDurationMs: next.patienceDurationMs,
        slot: openCount,
        phaseProgress: entered ? 0 : ageMs / PUB_ENTERING_MS,
        itemCount: next.order.lines.reduce((sum, l) => sum + l.quantity, 0),
        wrongFlash: 0,
        order: next.order,
      }
      this.customers.push(customer)
      arrived.push(customer)
      this.reindexSlots()
      if (this.selectedId === null) {
        this.selectedId = customer.id
      }
    }
    return { arrived, gameOver: false }
  }

  private reindexSlots(): void {
    let slot = 0
    for (const c of this.customers) {
      if (c.phase === 'entering' || c.phase === 'queued') {
        c.slot = slot++
      }
    }
  }
}

/** Creates a fresh randomly seeded PubGame for signed-in "Play again" replay shifts. */
export function createRandomPubGame(seed: string = randomPuzzleSeed('pub')): PubGame {
  return new PubGame(seed)
}

export interface PubShareInput {
  date: string
  takingsPence: number
  ordersPence: number
  tipsPence: number
  ordersServed: number
  elapsedMs: number
  replay?: boolean
}

export function pubShareText(result: PubShareInput): string {
  const label = londonDateLabel(result.date)
  const header = result.replay
    ? `🍺 Pub bonus shift · ${label}`
    : `🍺 Pub shift #${pubShiftNumber(result.date)} · ${label}`
  const rounds = result.ordersServed === 1 ? '1 round' : `${result.ordersServed} rounds`
  return [
    header,
    `💷 ${formatPounds(result.takingsPence)} (${formatPounds(result.ordersPence)} orders + ${formatPounds(result.tipsPence)} tips)`,
    `🍻 ${rounds} served · ⏱ ${formatShiftTime(result.elapsedMs)}`,
  ].join('\n')
}
