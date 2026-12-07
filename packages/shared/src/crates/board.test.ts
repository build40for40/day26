import { describe, expect, it } from 'vitest'
import {
  bombBottomRow,
  canPlaceCrate,
  clearTallestCrates,
  createBoardState,
  enqueueIncomingCrates,
  getColumnHeights,
  getLandingRow,
  getMaxHeight,
  hardDropFallingCrate,
  moveFallingCrate,
  settleGravity,
  spawnNextCrate,
  stepBoard,
} from './board'
import { CRATES_COLS, CRATES_ROWS, type BoardState, type PlacedCrate } from './types'

function makeCrate(
  id: number,
  kind: 'wood' | 'steel',
  col: number,
  row: number,
  hp?: number,
): PlacedCrate {
  const size = kind === 'steel' ? 2 : 1
  const maxHp = kind === 'steel' ? 2 : 1
  return {
    id,
    kind,
    col,
    row,
    width: size,
    height: size,
    hp: hp ?? maxHp,
    maxHp,
  }
}

function emptyBoard(): BoardState {
  const board = createBoardState()
  board.falling = null
  return board
}

describe('createBoardState', () => {
  it('creates an 8x14 alive board with 3 queued wood crates and an active falling crate', () => {
    const board = createBoardState()
    expect(board.cols).toBe(CRATES_COLS)
    expect(board.rows).toBe(CRATES_ROWS)
    expect(board.alive).toBe(true)
    expect(board.placed).toEqual([])
    expect(board.nextQueue).toHaveLength(3)
    expect(board.nextQueue.every((item) => item.kind === 'wood')).toBe(true)
    expect(board.falling).not.toBeNull()
    expect(board.falling?.kind).toBe('wood')
    expect(board.falling?.col).toBe(3)
    expect(board.falling?.y).toBe(0)
  })
})

describe('placement, landing row, and column heights', () => {
  it('validates bounds and overlaps for 1x1 wood and 2x2 steel crates', () => {
    const board = emptyBoard()
    board.placed.push(makeCrate(1, 'wood', 2, 13))
    board.placed.push(makeCrate(2, 'steel', 4, 12))

    // Bounds
    expect(canPlaceCrate(board, -1, 13, 1, 1)).toBe(false)
    expect(canPlaceCrate(board, 8, 13, 1, 1)).toBe(false)
    expect(canPlaceCrate(board, 7, 12, 2, 2)).toBe(false)
    expect(canPlaceCrate(board, 0, 13, 2, 2)).toBe(false)
    expect(canPlaceCrate(board, 0, -1, 1, 1)).toBe(false)

    // Overlaps
    expect(canPlaceCrate(board, 2, 13, 1, 1)).toBe(false)
    expect(canPlaceCrate(board, 2, 12, 1, 1)).toBe(true)
    expect(canPlaceCrate(board, 3, 12, 2, 2)).toBe(false) // overlaps col 4
    expect(canPlaceCrate(board, 5, 11, 2, 2)).toBe(false) // overlaps (5, 12)
    expect(canPlaceCrate(board, 6, 12, 2, 2)).toBe(true)
  })

  it('computes landing rows accurately for 1x1 and 2x2 crates', () => {
    const board = emptyBoard()
    expect(getLandingRow(board, 0, 1, 1)).toBe(13)
    expect(getLandingRow(board, 0, 2, 2)).toBe(12)

    board.placed.push(makeCrate(1, 'wood', 3, 13))
    expect(getLandingRow(board, 3, 1, 1)).toBe(12)
    // A 2x2 in cols 2..3 must rest on top of the wood crate at (3, 13) -> rows 11..12
    expect(getLandingRow(board, 2, 2, 2)).toBe(11)
    // A 2x2 in cols 3..4 also rests at row 11
    expect(getLandingRow(board, 3, 2, 2)).toBe(11)
    // A 2x2 in cols 4..5 reaches the floor
    expect(getLandingRow(board, 4, 2, 2)).toBe(12)
  })

  it('reports column heights and max height only from placed crates', () => {
    const board = createBoardState() // has a falling crate at y=0, which must not count
    expect(getColumnHeights(board)).toEqual([0, 0, 0, 0, 0, 0, 0, 0])
    expect(getMaxHeight(board)).toBe(0)

    board.placed.push(makeCrate(10, 'wood', 1, 13))
    board.placed.push(makeCrate(11, 'steel', 4, 10)) // spans cols 4 and 5, top at row 10 -> height 4
    expect(getColumnHeights(board)).toEqual([0, 1, 0, 0, 4, 4, 0, 0])
    expect(getMaxHeight(board)).toBe(4)
  })
})

describe('settleGravity', () => {
  it('keeps a 2x2 steel crate suspended if supported on only one side', () => {
    const board = emptyBoard()
    const support = makeCrate(1, 'wood', 2, 13)
    const steel = makeCrate(2, 'steel', 2, 11) // rests on (2,13); col 3 is empty below
    board.placed.push(support, steel)

    settleGravity(board)
    expect(steel.row).toBe(11)
    expect(support.row).toBe(13)
  })

  it('drops an unsupported 2x2 steel crate and crates stacked on top of it', () => {
    const board = emptyBoard()
    const steel = makeCrate(1, 'steel', 2, 8) // unsupported
    const woodOnTop = makeCrate(2, 'wood', 3, 7) // sitting on top of steel
    board.placed.push(woodOnTop, steel)

    settleGravity(board)
    expect(steel.row).toBe(12)
    expect(woodOnTop.row).toBe(11)
  })

  it('cascades a stack of mixed wood and steel crates cleanly', () => {
    const board = emptyBoard()
    const floorWood = makeCrate(1, 'wood', 4, 13)
    const midSteel = makeCrate(2, 'steel', 3, 6) // will stop on floorWood at row 11
    const topWood = makeCrate(3, 'wood', 3, 2) // will stop on midSteel at row 10
    board.placed.push(topWood, midSteel, floorWood)

    settleGravity(board)
    expect(floorWood.row).toBe(13)
    expect(midSteel.row).toBe(11)
    expect(topWood.row).toBe(10)
  })
})

describe('WASD movement and collision blocking', () => {
  it('moves falling crate left/right and respects walls', () => {
    const board = createBoardState()
    expect(board.falling?.col).toBe(3)

    expect(moveFallingCrate(board, -1)).toBe(true)
    expect(board.falling?.col).toBe(2)

    expect(moveFallingCrate(board, -1)).toBe(true)
    expect(moveFallingCrate(board, -1)).toBe(true)
    expect(board.falling?.col).toBe(0)
    expect(moveFallingCrate(board, -1)).toBe(false)
    expect(board.falling?.col).toBe(0)

    for (let i = 0; i < 7; i++) {
      expect(moveFallingCrate(board, 1)).toBe(true)
    }
    expect(board.falling?.col).toBe(7)
    expect(moveFallingCrate(board, 1)).toBe(false)
  })

  it('blocks horizontal movement into placed crates across fractional y rows', () => {
    const board = createBoardState()
    board.placed.push(makeCrate(10, 'wood', 4, 6))
    board.falling!.col = 3
    board.falling!.y = 5.4 // spans rows 5 and 6

    expect(moveFallingCrate(board, 1)).toBe(false)
    expect(board.falling!.col).toBe(3)

    // Above row 5.0 it only occupies row 5, so moving right succeeds
    board.falling!.y = 5.0
    expect(moveFallingCrate(board, 1)).toBe(true)
    expect(board.falling!.col).toBe(4)
  })

  it('respects right wall for 2x2 steel crates', () => {
    const board = emptyBoard()
    enqueueIncomingCrates(board, [{ kind: 'steel', fromId: 'bot-1' }])
    expect(spawnNextCrate(board)).toBe(true)
    expect(board.falling?.width).toBe(2)
    expect(board.falling?.col).toBe(3)

    expect(moveFallingCrate(board, 1)).toBe(true) // col 4
    expect(moveFallingCrate(board, 1)).toBe(true) // col 5
    expect(moveFallingCrate(board, 1)).toBe(true) // col 6 (occupies 6..7)
    expect(moveFallingCrate(board, 1)).toBe(false)
    expect(board.falling?.col).toBe(6)
  })
})

describe('hardDropFallingCrate and stepBoard', () => {
  it('hard drops active crate to landing row and spawns the next crate', () => {
    const board = createBoardState()
    const firstId = board.falling!.id
    moveFallingCrate(board, -1) // col 2

    expect(hardDropFallingCrate(board)).toBe(true)
    expect(board.placed).toHaveLength(1)
    expect(board.placed[0]).toMatchObject({ id: firstId, col: 2, row: 13, kind: 'wood' })
    expect(board.falling).not.toBeNull()
    expect(board.falling?.id).not.toBe(firstId)
  })

  it('steps falling crate at normal vs soft-drop speed and locks at landing row', () => {
    const board = createBoardState()
    const firstId = board.falling!.id

    // Normal drop at 2 cells/sec for 500ms -> y = 1.0
    const s1 = stepBoard(board, 500, 2, false)
    expect(s1).toEqual({ locked: false, toppedOut: false })
    expect(board.falling?.y).toBeCloseTo(1.0)

    // Soft drop at base 2 cells/sec uses max(2*4, 14) = 14 cells/sec; 500ms -> +7 cells -> y = 8.0
    const s2 = stepBoard(board, 500, 2, true)
    expect(s2).toEqual({ locked: false, toppedOut: false })
    expect(board.falling?.y).toBeCloseTo(8.0)

    // Another 500ms soft drop -> 8 + 7 = 15 >= 13 -> locks at row 13
    const s3 = stepBoard(board, 500, 2, true)
    expect(s3).toEqual({ locked: true, toppedOut: false })
    expect(board.falling).toBeNull()
    expect(board.placed).toHaveLength(1)
    expect(board.placed[0]).toMatchObject({ id: firstId, row: 13 })

    // Cooldown ticks down and spawns next crate
    const s4 = stepBoard(board, 50, 2, false)
    expect(s4).toEqual({ locked: false, toppedOut: false })
    expect(board.falling).toBeNull()

    const s5 = stepBoard(board, 100, 2, false)
    expect(s5).toEqual({ locked: false, toppedOut: false })
    expect(board.falling).not.toBeNull()
  })
})

describe('clearTallestCrates', () => {
  it('clears the highest crates and requires 2 hits to destroy a 2x2 steel container', () => {
    const board = emptyBoard()
    const baseWood = makeCrate(1, 'wood', 3, 13)
    const steel = makeCrate(2, 'steel', 2, 11) // row 11 is tallest
    const sideBase = makeCrate(3, 'wood', 6, 13)
    const sideWood = makeCrate(4, 'wood', 6, 12) // supported by sideBase at row 13
    board.placed.push(baseWood, steel, sideBase, sideWood)

    // Hit 1: cracks steel (hp 2 -> 1)
    const hit1 = clearTallestCrates(board, 1)
    expect(hit1).toEqual([
      {
        crateId: 2,
        col: 2,
        row: 11,
        width: 2,
        height: 2,
        kind: 'steel',
        destroyed: false,
      },
    ])
    expect(steel.hp).toBe(1)
    expect(board.placed).toHaveLength(4)

    // Hits 2 & 3: destroys steel, then destroys sideWood at row 12
    const hits23 = clearTallestCrates(board, 2)
    expect(hits23).toHaveLength(2)
    expect(hits23[0]).toMatchObject({ crateId: 2, kind: 'steel', destroyed: true })
    expect(hits23[1]).toMatchObject({ crateId: 4, kind: 'wood', destroyed: true })
    expect(board.placed).toEqual([baseWood, sideBase])
  })

  it('settles gravity after clearing a crate that supported another', () => {
    const board = emptyBoard()
    const bottom = makeCrate(1, 'wood', 0, 13)
    const top = makeCrate(2, 'wood', 0, 12)
    board.placed.push(bottom, top)

    const impacts = clearTallestCrates(board, 5)
    expect(impacts).toHaveLength(2)
    expect(board.placed).toEqual([])
  })

  it('breaks ties using rng when provided and deterministically when omitted', () => {
    const boardA = emptyBoard()
    boardA.placed.push(makeCrate(1, 'wood', 1, 13), makeCrate(2, 'wood', 5, 13))
    const impactsA = clearTallestCrates(boardA, 1)
    expect(impactsA[0]?.crateId).toBe(1)

    const boardB = emptyBoard()
    boardB.placed.push(makeCrate(1, 'wood', 1, 13), makeCrate(2, 'wood', 5, 13))
    const impactsB = clearTallestCrates(boardB, 1, () => 0.99)
    expect(impactsB[0]?.crateId).toBe(2)
  })
})

describe('bombBottomRow', () => {
  it('destroys all wood and steel crates touching the floor and settles crates above', () => {
    const board = emptyBoard()
    const floorWood = makeCrate(1, 'wood', 0, 13)
    const aboveWood = makeCrate(2, 'wood', 0, 12)
    const floorSteel = makeCrate(3, 'steel', 3, 12) // rows 12..13 -> touches floor
    const aboveSteel = makeCrate(4, 'wood', 4, 11) // resting on floorSteel
    const highSteel = makeCrate(5, 'steel', 6, 10) // resting on a wood crate
    const supportWood = makeCrate(6, 'wood', 6, 12)
    const floorSupport = makeCrate(7, 'wood', 6, 13)
    board.placed.push(
      floorWood,
      aboveWood,
      floorSteel,
      aboveSteel,
      highSteel,
      supportWood,
      floorSupport,
    )

    const impacts = bombBottomRow(board)
    const destroyedIds = impacts.map((i) => i.crateId).sort((a, b) => a - b)
    expect(destroyedIds).toEqual([1, 3, 7])
    expect(impacts.every((i) => i.destroyed)).toBe(true)

    // Remaining crates should have dropped via gravity
    expect(aboveWood.row).toBe(13)
    expect(aboveSteel.row).toBe(13)
    expect(supportWood.row).toBe(13)
    expect(highSteel.row).toBe(11)
  })
})

describe('enqueueIncomingCrates', () => {
  it('prepends attack crates to the front of nextQueue in order', () => {
    const board = createBoardState()
    enqueueIncomingCrates(board, [
      { kind: 'steel', fromId: 'rival-1' },
      { kind: 'wood', fromId: 'rival-1' },
    ])

    expect(board.nextQueue[0]).toEqual({ kind: 'steel', fromId: 'rival-1' })
    expect(board.nextQueue[1]).toEqual({ kind: 'wood', fromId: 'rival-1' })
    expect(board.nextQueue.length).toBe(5)

    // Hard-dropping current crate spawns the incoming steel container immediately
    hardDropFallingCrate(board)
    expect(board.falling?.kind).toBe('steel')
    expect(board.falling?.width).toBe(2)

    hardDropFallingCrate(board)
    expect(board.falling?.kind).toBe('wood')
    expect(board.nextQueue.length).toBeGreaterThanOrEqual(3)
  })
})

describe('top-out elimination', () => {
  it('eliminates the player when the spawn position is blocked', () => {
    const board = createBoardState()
    // Drop 14 crates straight down in the spawn column (col 3)
    for (let i = 0; i < CRATES_ROWS; i++) {
      expect(board.alive).toBe(true)
      hardDropFallingCrate(board)
    }

    // After the 14th crate fills row 0 in col 3, the next spawn fails -> KO
    expect(board.alive).toBe(false)
    expect(board.falling).toBeNull()
    expect(getMaxHeight(board)).toBe(CRATES_ROWS)

    // Further actions on a dead board are safe no-ops
    expect(moveFallingCrate(board, 1)).toBe(false)
    expect(hardDropFallingCrate(board)).toBe(false)
    expect(spawnNextCrate(board)).toBe(false)
    expect(stepBoard(board, 1000, 2, false)).toEqual({ locked: false, toppedOut: false })
  })

  it('reports toppedOut from stepBoard when spawn after cooldown is blocked', () => {
    const board = emptyBoard()
    // Block row 0 at center column 3
    board.placed.push(makeCrate(1, 'wood', 3, 0))
    board.spawnCooldownMs = 50

    const res = stepBoard(board, 100, 2, false)
    expect(res).toEqual({ locked: false, toppedOut: true })
    expect(board.alive).toBe(false)
  })
})
