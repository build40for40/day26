import {
  CRATES_COLS,
  CRATES_ROWS,
  type BoardState,
  type ClearImpact,
  type CrateKind,
  type CrateQueueItem,
  type PlacedCrate,
} from './types'

const MIN_QUEUE_LENGTH = 3
const SPAWN_COOLDOWN_MS = 120

interface CrateSpec {
  width: 1 | 2
  height: 1 | 2
  maxHp: number
}

function getCrateSpec(kind: CrateKind): CrateSpec {
  if (kind === 'steel') {
    return { width: 2, height: 2, maxHp: 2 }
  }
  return { width: 1, height: 1, maxHp: 1 }
}

function rectsOverlap(
  aCol: number,
  aRow: number,
  aWidth: number,
  aHeight: number,
  bCol: number,
  bRow: number,
  bWidth: number,
  bHeight: number,
): boolean {
  return (
    aCol < bCol + bWidth &&
    aCol + aWidth > bCol &&
    aRow < bRow + bHeight &&
    aRow + aHeight > bRow
  )
}

function refillQueue(board: BoardState): void {
  while (board.nextQueue.length < MIN_QUEUE_LENGTH) {
    board.nextQueue.push({ kind: 'wood' })
  }
}

export function createBoardState(rng?: () => number): BoardState {
  const board: BoardState = {
    cols: CRATES_COLS,
    rows: CRATES_ROWS,
    placed: [],
    falling: null,
    nextQueue: [{ kind: 'wood' }, { kind: 'wood' }, { kind: 'wood' }],
    nextCrateId: 1,
    alive: true,
    spawnCooldownMs: 0,
  }
  spawnNextCrate(board, rng)
  return board
}

export function getColumnHeights(board: BoardState): number[] {
  const heights = new Array<number>(board.cols).fill(0)
  for (const crate of board.placed) {
    const height = board.rows - crate.row
    for (let c = crate.col; c < crate.col + crate.width; c++) {
      if (c >= 0 && c < board.cols) {
        const current = heights[c] ?? 0
        if (height > current) {
          heights[c] = height
        }
      }
    }
  }
  return heights
}

export function getMaxHeight(board: BoardState): number {
  let max = 0
  for (const h of getColumnHeights(board)) {
    if (h > max) max = h
  }
  return max
}

export function canPlaceCrate(
  board: BoardState,
  col: number,
  row: number,
  width: 1 | 2,
  height: 1 | 2,
  ignoreId?: number,
): boolean {
  if (col < 0 || col + width > board.cols || row < 0 || row + height > board.rows) {
    return false
  }
  for (const placed of board.placed) {
    if (ignoreId !== undefined && placed.id === ignoreId) continue
    if (
      rectsOverlap(col, row, width, height, placed.col, placed.row, placed.width, placed.height)
    ) {
      return false
    }
  }
  return true
}

export function getLandingRow(
  board: BoardState,
  col: number,
  width: 1 | 2,
  height: 1 | 2,
  fromRow = 0,
): number {
  if (col < 0 || col + width > board.cols) return -1
  const startRow = Math.max(0, Math.floor(fromRow))
  if (!canPlaceCrate(board, col, startRow, width, height)) {
    return -1
  }
  let row = startRow
  const maxRow = board.rows - height
  while (row + 1 <= maxRow && canPlaceCrate(board, col, row + 1, width, height)) {
    row += 1
  }
  return row
}

export function settleGravity(board: BoardState): void {
  let moved = true
  while (moved) {
    moved = false
    const bottomUp = [...board.placed].sort(
      (a, b) => b.row + b.height - (a.row + a.height) || a.col - b.col,
    )
    for (const crate of bottomUp) {
      while (
        canPlaceCrate(board, crate.col, crate.row + 1, crate.width, crate.height, crate.id)
      ) {
        crate.row += 1
        moved = true
      }
    }
  }
}

export function spawnNextCrate(board: BoardState, _rng?: () => number): boolean {
  if (!board.alive) return false

  if (board.nextQueue.length === 0) {
    board.nextQueue.push({ kind: 'wood' })
  }
  const next = board.nextQueue.shift()!
  refillQueue(board)

  const spec = getCrateSpec(next.kind)
  const spawnCol = Math.floor((board.cols - spec.width) / 2)

  if (!canPlaceCrate(board, spawnCol, 0, spec.width, spec.height)) {
    board.falling = null
    board.alive = false
    return false
  }

  board.falling = {
    id: board.nextCrateId++,
    kind: next.kind,
    col: spawnCol,
    y: 0,
    width: spec.width,
    height: spec.height,
    hp: spec.maxHp,
    maxHp: spec.maxHp,
  }
  board.spawnCooldownMs = 0
  return true
}

export function enqueueIncomingCrates(
  board: BoardState,
  items: readonly CrateQueueItem[],
): void {
  if (items.length === 0) return
  board.nextQueue.unshift(...items.map((item) => ({ ...item })))
}

export function moveFallingCrate(board: BoardState, dx: -1 | 1): boolean {
  if (!board.alive || !board.falling) return false

  const falling = board.falling
  const nextCol = falling.col + dx
  const floorRow = Math.max(0, Math.floor(falling.y))
  const ceilRow = Math.max(0, Math.ceil(falling.y))

  if (!canPlaceCrate(board, nextCol, floorRow, falling.width, falling.height)) {
    return false
  }
  if (
    ceilRow !== floorRow &&
    !canPlaceCrate(board, nextCol, ceilRow, falling.width, falling.height)
  ) {
    return false
  }

  falling.col = nextCol
  return true
}

export function hardDropFallingCrate(board: BoardState, rng?: () => number): boolean {
  if (!board.alive || !board.falling) return false

  const falling = board.falling
  const landingRow = getLandingRow(
    board,
    falling.col,
    falling.width,
    falling.height,
    Math.floor(falling.y),
  )

  if (landingRow < 0) {
    board.falling = null
    board.alive = false
    return false
  }

  board.placed.push({
    id: falling.id,
    kind: falling.kind,
    col: falling.col,
    row: landingRow,
    width: falling.width,
    height: falling.height,
    hp: falling.hp,
    maxHp: falling.maxHp,
  })
  board.falling = null
  spawnNextCrate(board, rng)
  return true
}

export function stepBoard(
  board: BoardState,
  dtMs: number,
  dropCellsPerSec: number,
  softDrop: boolean,
  rng?: () => number,
): { locked: boolean; toppedOut: boolean } {
  if (!board.alive || dtMs <= 0) {
    return { locked: false, toppedOut: false }
  }

  if (board.falling === null) {
    board.spawnCooldownMs = Math.max(0, board.spawnCooldownMs - dtMs)
    if (board.spawnCooldownMs <= 0) {
      const spawned = spawnNextCrate(board, rng)
      if (!spawned) {
        return { locked: false, toppedOut: true }
      }
    }
    return { locked: false, toppedOut: false }
  }

  const falling = board.falling
  const landingRow = getLandingRow(
    board,
    falling.col,
    falling.width,
    falling.height,
    Math.floor(falling.y),
  )

  if (landingRow < 0) {
    board.falling = null
    board.alive = false
    return { locked: false, toppedOut: true }
  }

  const speed = softDrop ? Math.max(dropCellsPerSec * 4, 14) : dropCellsPerSec
  const nextY = falling.y + speed * (dtMs / 1000)

  if (nextY >= landingRow) {
    board.placed.push({
      id: falling.id,
      kind: falling.kind,
      col: falling.col,
      row: landingRow,
      width: falling.width,
      height: falling.height,
      hp: falling.hp,
      maxHp: falling.maxHp,
    })
    board.falling = null
    board.spawnCooldownMs = SPAWN_COOLDOWN_MS
    return { locked: true, toppedOut: false }
  }

  falling.y = nextY
  return { locked: false, toppedOut: false }
}

export function clearTallestCrates(
  board: BoardState,
  hits: number,
  rng?: () => number,
): ClearImpact[] {
  const impacts: ClearImpact[] = []

  for (let i = 0; i < hits; i++) {
    if (board.placed.length === 0) break

    let minRow = board.rows
    for (const crate of board.placed) {
      if (crate.row < minRow) minRow = crate.row
    }

    const candidates = board.placed
      .filter((crate) => crate.row === minRow)
      .sort((a, b) => a.col - b.col || a.id - b.id)

    let target: PlacedCrate
    if (candidates.length === 1 || !rng) {
      target = candidates[0]!
    } else {
      const idx = Math.min(candidates.length - 1, Math.floor(rng() * candidates.length))
      target = candidates[idx]!
    }

    target.hp -= 1
    const destroyed = target.hp <= 0

    impacts.push({
      crateId: target.id,
      col: target.col,
      row: target.row,
      width: target.width,
      height: target.height,
      kind: target.kind,
      destroyed,
    })

    if (destroyed) {
      board.placed = board.placed.filter((crate) => crate.id !== target.id)
      settleGravity(board)
    }
  }

  return impacts
}

export function bombBottomRow(board: BoardState): ClearImpact[] {
  const impacts: ClearImpact[] = []
  const remaining: PlacedCrate[] = []

  for (const crate of board.placed) {
    if (crate.row + crate.height === board.rows) {
      impacts.push({
        crateId: crate.id,
        col: crate.col,
        row: crate.row,
        width: crate.width,
        height: crate.height,
        kind: crate.kind,
        destroyed: true,
      })
    } else {
      remaining.push(crate)
    }
  }

  board.placed = remaining
  if (impacts.length > 0) {
    settleGravity(board)
  }

  return impacts
}
