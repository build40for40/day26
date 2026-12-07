export const CRATES_COLS = 8
export const CRATES_ROWS = 14
export const CRATES_DANGER_ROW = 3 // rows 0..2 from top are the ceiling danger zone

export type CrateKind = 'wood' | 'steel'

/**
 * A crate locked on the grid.
 * Row 0 is the top of the dockyard; row CRATES_ROWS - 1 is the floor.
 * For 1x1 ('wood'), width=1, height=1, hp=1.
 * For 2x2 ('steel'), width=2, height=2, hp=2 (1 when cracked).
 */
export interface PlacedCrate {
  id: number
  kind: CrateKind
  col: number // top-left column (0 .. CRATES_COLS - width)
  row: number // top-left row (0 .. CRATES_ROWS - height)
  width: 1 | 2
  height: 1 | 2
  hp: number
  maxHp: number
}

/**
 * Currently falling crate controlled by WASD.
 * `y` is continuous in grid-row units so rendering is smooth;
 * `Math.floor(y)` is its current top row.
 */
export interface FallingCrate {
  id: number
  kind: CrateKind
  col: number
  y: number
  width: 1 | 2
  height: 1 | 2
  hp: number
  maxHp: number
}

export interface CrateQueueItem {
  kind: CrateKind
  /** Optional sender id if this crate came from an opponent attack */
  fromId?: string
}

export type MathTier = 'easy' | 'medium' | 'hard'

export interface MathProblem {
  tier: MathTier
  expression: string
  answer: number
  points: 1 | 3 | 5
  clears: 1 | 2 | 3
}

export type MathSet = Record<MathTier, MathProblem>

export type TargetMode = 'leader' | 'random' | 'attackers' | 'nearly-out'

export const TARGET_MODES: readonly TargetMode[] = [
  'leader',
  'random',
  'attackers',
  'nearly-out',
] as const

export type ShopAbilityId =
  | 'send-crates'
  | 'heavy-container'
  | 'slow-crane'
  | 'overclock-target'
  | 'double-points'
  | 'scramble'
  | 'emergency-bomb'

export interface ShopAbilityDef {
  id: ShopAbilityId
  name: string
  shortLabel: string
  cost: number
  hotkey: string
  target: 'opponent' | 'self'
  durationMs?: number
  description: string
}

export const SHOP_ABILITIES: readonly ShopAbilityDef[] = [
  {
    id: 'send-crates',
    name: 'Send Crates',
    shortLabel: '+2 Wood',
    cost: 3,
    hotkey: 'Q',
    target: 'opponent',
    description: 'Drops 2 wooden 1×1 crates on target',
  },
  {
    id: 'heavy-container',
    name: 'Heavy Container',
    shortLabel: '2×2 Steel',
    cost: 6,
    hotkey: 'E',
    target: 'opponent',
    description: 'Drops a 2×2 steel container on target',
  },
  {
    id: 'slow-crane',
    name: 'Slow Crane',
    shortLabel: 'Slow Self',
    cost: 4,
    hotkey: 'R',
    target: 'self',
    durationMs: 10_000,
    description: 'Slows your own drop speed for 10s',
  },
  {
    id: 'overclock-target',
    name: 'Overclock Target',
    shortLabel: 'Speed Foe',
    cost: 5,
    hotkey: 'F',
    target: 'opponent',
    durationMs: 10_000,
    description: "Speeds up target's drops for 10s",
  },
  {
    id: 'double-points',
    name: 'Double Points',
    shortLabel: '2× Points',
    cost: 6,
    hotkey: 'Z',
    target: 'self',
    durationMs: 12_000,
    description: '2× points on solved maths for 12s',
  },
  {
    id: 'scramble',
    name: 'Scramble',
    shortLabel: 'Scramble',
    cost: 7,
    hotkey: 'X',
    target: 'opponent',
    durationMs: 6_000,
    description: "Shakes target's board & hides preview for 6s",
  },
  {
    id: 'emergency-bomb',
    name: 'Emergency Bomb',
    shortLabel: 'Clear Row',
    cost: 8,
    hotkey: 'C',
    target: 'self',
    description: 'Clears your entire bottom row',
  },
] as const

export interface ActiveEffects {
  slowCraneUntilMs: number
  overclockedUntilMs: number
  doublePointsUntilMs: number
  scrambledUntilMs: number
}

export interface BoardState {
  cols: number
  rows: number
  placed: PlacedCrate[]
  falling: FallingCrate | null
  nextQueue: CrateQueueItem[]
  nextCrateId: number
  alive: boolean
  /** Timestamp (ms) when the next automatic crate spawns if falling is null */
  spawnCooldownMs: number
}

export interface ClearImpact {
  crateId: number
  col: number
  row: number
  width: 1 | 2
  height: 1 | 2
  kind: CrateKind
  destroyed: boolean
}

export interface PlayerState {
  id: string
  name: string
  isBot: boolean
  board: BoardState
  points: number
  totalPointsEarned: number
  solvedCount: number
  koCount: number
  targetMode: TargetMode
  lastAttackerId: string | null
  effects: ActiveEffects
  /** Eliminated timestamp in ms, or null if still alive */
  eliminatedAtMs: number | null
  /** Placement rank (1 = winner), set when eliminated or match ends */
  placement: number | null
}

/** Compact snapshot used by the OpponentWall UI */
export interface OpponentSummary {
  id: string
  name: string
  alive: boolean
  points: number
  /** Height (0..CRATES_ROWS) for each of the 8 columns */
  columnHeights: number[]
  maxHeight: number
  isTargeted: boolean
  isAttacker: boolean
  isOverclocked: boolean
  isScrambled: boolean
  placement: number | null
}

export interface MatchFeedEvent {
  id: number
  atMs: number
  message: string
  kind: 'attack' | 'ko' | 'buff' | 'system'
}
