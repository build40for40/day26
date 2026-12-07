<script setup lang="ts">
import { computed, onMounted, ref, watchEffect } from 'vue'
import type {
  ActiveEffects,
  BoardState,
  ClearImpact,
  CrateQueueItem,
  FallingCrate,
  PlacedCrate,
} from '../../../../packages/shared/src/crates/types'

const props = withDefaults(
  defineProps<{
    board: BoardState
    effects: ActiveEffects
    nowMs: number
    recentImpacts?: readonly (ClearImpact & { atMs: number })[]
    koOverlay?: boolean
  }>(),
  {
    recentImpacts: () => [],
    koOverlay: false,
  },
)

const LOGICAL_WIDTH = 360
const LOGICAL_HEIGHT = 620
const GRID_X = 20
const GRID_Y = 42
const CELL_SIZE = 40
const DANGER_ROW = 3
const IMPACT_DURATION_MS = 350

const canvasRef = ref<HTMLCanvasElement | null>(null)

const isScrambled = computed(() => props.effects.scrambledUntilMs > props.nowMs)
const isOverclocked = computed(() => props.effects.overclockedUntilMs > props.nowMs)
const isSlowed = computed(() => props.effects.slowCraneUntilMs > props.nowMs)
const isDoublePoints = computed(() => props.effects.doublePointsUntilMs > props.nowMs)

const nextPreview = computed<readonly CrateQueueItem[]>(() => props.board.nextQueue.slice(0, 3))

interface EffectBadge {
  key: string
  label: string
  seconds: string
  tone: 'slow' | 'overclock' | 'double' | 'scramble'
}

const activeBadges = computed<EffectBadge[]>(() => {
  const badges: EffectBadge[] = []
  const now = props.nowMs
  if (props.effects.slowCraneUntilMs > now) {
    badges.push({
      key: 'slow',
      label: 'SLOW',
      seconds: `${((props.effects.slowCraneUntilMs - now) / 1000).toFixed(1)}s`,
      tone: 'slow',
    })
  }
  if (props.effects.overclockedUntilMs > now) {
    badges.push({
      key: 'overclock',
      label: 'OVERCLOCK',
      seconds: `${((props.effects.overclockedUntilMs - now) / 1000).toFixed(1)}s`,
      tone: 'overclock',
    })
  }
  if (props.effects.doublePointsUntilMs > now) {
    badges.push({
      key: 'double',
      label: '2× PTS',
      seconds: `${((props.effects.doublePointsUntilMs - now) / 1000).toFixed(1)}s`,
      tone: 'double',
    })
  }
  if (props.effects.scrambledUntilMs > now) {
    badges.push({
      key: 'scramble',
      label: 'SCRAMBLE',
      seconds: `${((props.effects.scrambledUntilMs - now) / 1000).toFixed(1)}s`,
      tone: 'scramble',
    })
  }
  return badges
})

function rectsOverlap(
  colA: number,
  rowA: number,
  wA: number,
  hA: number,
  colB: number,
  rowB: number,
  wB: number,
  hB: number,
): boolean {
  return colA < colB + wB && colA + wA > colB && rowA < rowB + hB && rowA + hA > rowB
}

function computeLandingRow(board: BoardState, falling: FallingCrate): number {
  let row = Math.max(0, Math.floor(falling.y))
  while (row + falling.height < board.rows) {
    const nextRow = row + 1
    let blocked = false
    for (const placed of board.placed) {
      if (
        rectsOverlap(
          falling.col,
          nextRow,
          falling.width,
          falling.height,
          placed.col,
          placed.row,
          placed.width,
          placed.height,
        )
      ) {
        blocked = true
        break
      }
    }
    if (blocked) break
    row = nextRow
  }
  return row
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.lineTo(x + w - radius, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius)
  ctx.lineTo(x + w, y + h - radius)
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
  ctx.lineTo(x + radius, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius)
  ctx.lineTo(x, y + radius)
  ctx.quadraticCurveTo(x, y, x + radius, y)
  ctx.closePath()
}

function drawWoodCrate(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
): void {
  const pad = 1.5
  const bx = x + pad
  const by = y + pad
  const bw = size - pad * 2
  const bh = size - pad * 2

  // Base warm timber fill
  const baseGrad = ctx.createLinearGradient(bx, by, bx, by + bh)
  baseGrad.addColorStop(0, '#c88b52')
  baseGrad.addColorStop(0.5, '#b1723a')
  baseGrad.addColorStop(1, '#8f5626')
  ctx.fillStyle = baseGrad
  ctx.fillRect(bx, by, bw, bh)

  // Horizontal wood plank seams
  ctx.strokeStyle = 'rgba(62, 34, 12, 0.45)'
  ctx.lineWidth = 1
  for (let i = 1; i <= 3; i++) {
    const py = Math.round(by + (bh * i) / 4) + 0.5
    ctx.beginPath()
    ctx.moveTo(bx + 3, py)
    ctx.lineTo(bx + bw - 3, py)
    ctx.stroke()
  }

  // Diagonal wooden brace
  ctx.save()
  ctx.beginPath()
  ctx.rect(bx + 4, by + 4, bw - 8, bh - 8)
  ctx.clip()

  ctx.strokeStyle = '#75441d'
  ctx.lineWidth = 7.5
  ctx.beginPath()
  ctx.moveTo(bx + 2, by + bh - 2)
  ctx.lineTo(bx + bw - 2, by + 2)
  ctx.stroke()

  ctx.strokeStyle = '#c98f55'
  ctx.lineWidth = 4.5
  ctx.beginPath()
  ctx.moveTo(bx + 2, by + bh - 2)
  ctx.lineTo(bx + bw - 2, by + 2)
  ctx.stroke()
  ctx.restore()

  // Outer timber frame planks
  const frame = 4.5
  ctx.strokeStyle = '#d8a169'
  ctx.lineWidth = 1.5
  ctx.strokeRect(bx + 0.75, by + 0.75, bw - 1.5, bh - 1.5)

  // Inner bevel recess
  ctx.strokeStyle = 'rgba(56, 30, 10, 0.7)'
  ctx.lineWidth = 1
  ctx.strokeRect(bx + frame, by + frame, bw - frame * 2, bh - frame * 2)

  // Bottom/right shadow bevel
  ctx.fillStyle = 'rgba(43, 22, 8, 0.45)'
  ctx.fillRect(bx, by + bh - 2.5, bw, 2.5)
  ctx.fillRect(bx + bw - 2.5, by, 2.5, bh)

  // Outer crisp dark border
  ctx.strokeStyle = '#3a200d'
  ctx.lineWidth = 1.25
  ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1)

  // Subtle corner nails
  ctx.fillStyle = '#3e2723'
  const nailOffsets: readonly [number, number][] = [
    [bx + 3.2, by + 3.2],
    [bx + bw - 3.2, by + 3.2],
    [bx + 3.2, by + bh - 3.2],
    [bx + bw - 3.2, by + bh - 3.2],
  ]
  for (const [nx, ny] of nailOffsets) {
    ctx.beginPath()
    ctx.arc(nx, ny, 1.3, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawSteelContainer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  widthPx: number,
  heightPx: number,
  cracked: boolean,
  nowMs: number,
): void {
  const pad = 2
  const bx = x + pad
  const by = y + pad
  const bw = widthPx - pad * 2
  const bh = heightPx - pad * 2

  // Base industrial steel gradient
  const steelGrad = ctx.createLinearGradient(bx, by, bx, by + bh)
  steelGrad.addColorStop(0, '#5a6b7f')
  steelGrad.addColorStop(0.5, '#435265')
  steelGrad.addColorStop(1, '#2c3847')
  ctx.fillStyle = steelGrad
  ctx.fillRect(bx, by, bw, bh)

  // Corrugated vertical metal ribs
  const ribInset = 8
  const ribTop = by + ribInset
  const ribBottom = by + bh - ribInset
  const ribCount = 6
  const ribSpan = (bw - ribInset * 2) / ribCount
  for (let i = 0; i < ribCount; i++) {
    const rx = bx + ribInset + i * ribSpan
    ctx.fillStyle = 'rgba(203, 213, 225, 0.14)'
    ctx.fillRect(rx + 1.5, ribTop, ribSpan * 0.42, ribBottom - ribTop)
    ctx.fillStyle = 'rgba(15, 23, 42, 0.38)'
    ctx.fillRect(rx + ribSpan * 0.58, ribTop, ribSpan * 0.3, ribBottom - ribTop)
  }

  // Horizontal steel reinforcement band
  const midY = by + bh / 2
  ctx.fillStyle = '#364557'
  ctx.fillRect(bx + 5, midY - 6, bw - 10, 12)
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)'
  ctx.lineWidth = 1
  ctx.strokeRect(bx + 5.5, midY - 5.5, bw - 11, 11)

  // Bold outer steel framing
  ctx.strokeStyle = '#7c8ea3'
  ctx.lineWidth = 2.5
  ctx.strokeRect(bx + 1.5, by + 1.5, bw - 3, bh - 3)

  ctx.strokeStyle = '#182230'
  ctx.lineWidth = 1.5
  ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1)

  // Corner gusset plates + rivets
  const cornerSize = 10
  const corners: readonly [number, number][] = [
    [bx + 2, by + 2],
    [bx + bw - cornerSize - 2, by + 2],
    [bx + 2, by + bh - cornerSize - 2],
    [bx + bw - cornerSize - 2, by + bh - cornerSize - 2],
  ]
  for (const [cx, cy] of corners) {
    ctx.fillStyle = '#64748b'
    ctx.fillRect(cx, cy, cornerSize, cornerSize)
    ctx.strokeStyle = '#1e293b'
    ctx.lineWidth = 1
    ctx.strokeRect(cx + 0.5, cy + 0.5, cornerSize - 1, cornerSize - 1)

    ctx.fillStyle = '#cbd5e1'
    ctx.beginPath()
    ctx.arc(cx + cornerSize / 2, cy + cornerSize / 2, 1.8, 0, Math.PI * 2)
    ctx.fill()
  }

  // Subtle industrial stencil label
  ctx.fillStyle = cracked ? '#fde68a' : 'rgba(226, 232, 240, 0.65)'
  ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(cracked ? '1 HIT!' : 'STEEL 2×2', bx + bw / 2, midY + 0.5)

  // Cracked state: amber warning tint + dramatic jagged cracks
  if (cracked) {
    const pulse = 0.18 + 0.1 * Math.sin(nowMs * 0.015)
    ctx.fillStyle = `rgba(245, 158, 11, ${pulse.toFixed(3)})`
    ctx.fillRect(bx + 2, by + 2, bw - 4, bh - 4)

    ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)'
    ctx.lineWidth = 2
    ctx.strokeRect(bx + 2, by + 2, bw - 4, bh - 4)

    const crackPaths: readonly (readonly [number, number][])[] = [
      [
        [bx + 12, by + 6],
        [bx + 26, by + 22],
        [bx + 21, by + 35],
        [bx + 39, by + 48],
        [bx + 34, by + 64],
        [bx + 49, by + bh - 6],
      ],
      [
        [bx + bw - 10, by + 16],
        [bx + bw - 26, by + 29],
        [bx + 39, by + 48],
      ],
      [
        [bx + 21, by + 35],
        [bx + 8, by + 45],
      ],
    ]

    // Glowing amber under-crack
    ctx.save()
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.8)'
    ctx.lineWidth = 3.5
    for (const path of crackPaths) {
      const first = path[0]
      if (!first) continue
      ctx.beginPath()
      ctx.moveTo(first[0], first[1])
      for (let i = 1; i < path.length; i++) {
        const pt = path[i]
        if (pt) ctx.lineTo(pt[0], pt[1])
      }
      ctx.stroke()
    }

    // Crisp dark jagged fissure on top
    ctx.strokeStyle = '#1c1917'
    ctx.lineWidth = 1.6
    for (const path of crackPaths) {
      const first = path[0]
      if (!first) continue
      ctx.beginPath()
      ctx.moveTo(first[0], first[1])
      for (let i = 1; i < path.length; i++) {
        const pt = path[i]
        if (pt) ctx.lineTo(pt[0], pt[1])
      }
      ctx.stroke()
    }
    ctx.restore()
  }
}

function drawCrateEntity(
  ctx: CanvasRenderingContext2D,
  crate: PlacedCrate | FallingCrate,
  yRow: number,
  nowMs: number,
): void {
  const x = GRID_X + crate.col * CELL_SIZE
  const y = GRID_Y + yRow * CELL_SIZE
  if (crate.kind === 'steel') {
    drawSteelContainer(
      ctx,
      x,
      y,
      crate.width * CELL_SIZE,
      crate.height * CELL_SIZE,
      crate.hp < crate.maxHp,
      nowMs,
    )
  } else {
    drawWoodCrate(ctx, x, y, CELL_SIZE)
  }
}

function drawWarehouseBackground(
  ctx: CanvasRenderingContext2D,
  cols: number,
  rows: number,
): void {
  const gridW = cols * CELL_SIZE
  const gridH = rows * CELL_SIZE

  // Outer industrial steel casing
  ctx.fillStyle = '#0b111a'
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT)

  // Warehouse bay interior gradient
  const bgGrad = ctx.createLinearGradient(0, GRID_Y, 0, GRID_Y + gridH)
  bgGrad.addColorStop(0, '#0f1724')
  bgGrad.addColorStop(0.55, '#131d2d')
  bgGrad.addColorStop(1, '#1a2638')
  ctx.fillStyle = bgGrad
  ctx.fillRect(GRID_X, GRID_Y, gridW, gridH)

  // Subtle recessed warehouse wall ribs
  ctx.fillStyle = 'rgba(255, 255, 255, 0.018)'
  for (let c = 0; c < cols; c += 2) {
    ctx.fillRect(GRID_X + c * CELL_SIZE, GRID_Y, CELL_SIZE, gridH)
  }

  // Subtle 8x14 grid lines
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)'
  ctx.lineWidth = 1
  for (let c = 1; c < cols; c++) {
    const gx = GRID_X + c * CELL_SIZE + 0.5
    ctx.beginPath()
    ctx.moveTo(gx, GRID_Y)
    ctx.lineTo(gx, GRID_Y + gridH)
    ctx.stroke()
  }
  for (let r = 1; r < rows; r++) {
    const gy = GRID_Y + r * CELL_SIZE + 0.5
    ctx.strokeStyle =
      r % 4 === 0 ? 'rgba(148, 163, 184, 0.15)' : 'rgba(148, 163, 184, 0.08)'
    ctx.beginPath()
    ctx.moveTo(GRID_X, gy)
    ctx.lineTo(GRID_X + gridW, gy)
    ctx.stroke()
  }

  // Left and right vertical steel girders
  for (const pillarX of [0, GRID_X + gridW]) {
    const pillarGrad = ctx.createLinearGradient(pillarX, 0, pillarX + GRID_X, 0)
    pillarGrad.addColorStop(0, '#1e293b')
    pillarGrad.addColorStop(0.5, '#334155')
    pillarGrad.addColorStop(1, '#17202e')
    ctx.fillStyle = pillarGrad
    ctx.fillRect(pillarX, 24, GRID_X, LOGICAL_HEIGHT - 24)

    // Rivets along side pillars
    ctx.fillStyle = 'rgba(203, 213, 225, 0.28)'
    for (let ry = 46; ry < LOGICAL_HEIGHT - 20; ry += 36) {
      ctx.beginPath()
      ctx.arc(pillarX + GRID_X / 2, ry, 2, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // Inner bay shadow framing
  ctx.strokeStyle = '#334155'
  ctx.lineWidth = 1.5
  ctx.strokeRect(GRID_X - 0.5, GRID_Y - 0.5, gridW + 1, gridH + 1)

  // Concrete dockyard floor slab
  const floorY = GRID_Y + gridH
  const floorH = LOGICAL_HEIGHT - floorY
  const floorGrad = ctx.createLinearGradient(0, floorY, 0, LOGICAL_HEIGHT)
  floorGrad.addColorStop(0, '#334155')
  floorGrad.addColorStop(0.3, '#253142')
  floorGrad.addColorStop(1, '#141c28')
  ctx.fillStyle = floorGrad
  ctx.fillRect(0, floorY, LOGICAL_WIDTH, floorH)

  // Subtle floor curb hazard ticks
  ctx.save()
  ctx.beginPath()
  ctx.rect(GRID_X, floorY, gridW, 5)
  ctx.clip()
  ctx.fillStyle = '#eab308'
  ctx.fillRect(GRID_X, floorY, gridW, 5)
  ctx.fillStyle = '#1e293b'
  for (let sx = GRID_X - 10; sx < GRID_X + gridW + 10; sx += 16) {
    ctx.beginPath()
    ctx.moveTo(sx, floorY + 5)
    ctx.lineTo(sx + 6, floorY)
    ctx.lineTo(sx + 13, floorY)
    ctx.lineTo(sx + 7, floorY + 5)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

function drawDangerZone(
  ctx: CanvasRenderingContext2D,
  cols: number,
  inDanger: boolean,
  nowMs: number,
): void {
  const gridW = cols * CELL_SIZE
  const dangerH = DANGER_ROW * CELL_SIZE
  const lineY = GRID_Y + dangerH

  // Diagonal hazard stripes across top 3 rows
  ctx.save()
  ctx.beginPath()
  ctx.rect(GRID_X, GRID_Y, gridW, dangerH)
  ctx.clip()

  if (inDanger) {
    const washAlpha = 0.08 + 0.07 * Math.sin(nowMs * 0.011)
    ctx.fillStyle = `rgba(239, 68, 68, ${washAlpha.toFixed(3)})`
    ctx.fillRect(GRID_X, GRID_Y, gridW, dangerH)
  }

  ctx.strokeStyle = inDanger ? 'rgba(239, 68, 68, 0.16)' : 'rgba(245, 158, 11, 0.07)'
  ctx.lineWidth = 10
  for (let offset = -dangerH; offset < gridW + dangerH; offset += 26) {
    ctx.beginPath()
    ctx.moveTo(GRID_X + offset, GRID_Y + dangerH)
    ctx.lineTo(GRID_X + offset + dangerH, GRID_Y)
    ctx.stroke()
  }
  ctx.restore()

  // Dashed danger line
  ctx.save()
  ctx.setLineDash([7, 5])
  ctx.lineWidth = inDanger ? 2.2 : 1.3
  if (inDanger) {
    const pulse = 0.65 + 0.35 * Math.sin(nowMs * 0.014)
    ctx.strokeStyle = `rgba(248, 113, 113, ${pulse.toFixed(3)})`
    ctx.shadowColor = 'rgba(239, 68, 68, 0.9)'
    ctx.shadowBlur = 10
  } else {
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.4)'
  }
  ctx.beginPath()
  ctx.moveTo(GRID_X, lineY + 0.5)
  ctx.lineTo(GRID_X + gridW, lineY + 0.5)
  ctx.stroke()
  ctx.restore()

  // Small warning label on danger line
  ctx.save()
  ctx.font = '700 9px ui-monospace, SFMono-Regular, Menlo, monospace'
  ctx.textAlign = 'right'
  ctx.textBaseline = 'bottom'
  ctx.fillStyle = inDanger ? 'rgba(252, 165, 165, 0.92)' : 'rgba(251, 191, 36, 0.48)'
  ctx.fillText(inDanger ? '⚠ DANGER ZONE' : 'DANGER LINE', GRID_X + gridW - 6, lineY - 3)
  ctx.restore()
}

function drawCraneRailAndTrolley(
  ctx: CanvasRenderingContext2D,
  board: BoardState,
  slowed: boolean,
  nowMs: number,
): void {
  // Overhead steel I-beam rail
  const beamY = 8
  const beamH = 16

  ctx.fillStyle = '#1e293b'
  ctx.fillRect(0, beamY - 2, LOGICAL_WIDTH, beamH + 4)

  // Yellow & black hazard stripe face on the crane beam
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, beamY, LOGICAL_WIDTH, beamH)
  ctx.clip()
  ctx.fillStyle = '#eab308'
  ctx.fillRect(0, beamY, LOGICAL_WIDTH, beamH)

  ctx.fillStyle = '#1e293b'
  for (let sx = -16; sx < LOGICAL_WIDTH + 16; sx += 24) {
    ctx.beginPath()
    ctx.moveTo(sx, beamY + beamH)
    ctx.lineTo(sx + 10, beamY)
    ctx.lineTo(sx + 21, beamY)
    ctx.lineTo(sx + 11, beamY + beamH)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()

  // Top & bottom metallic beam flanges
  ctx.fillStyle = '#64748b'
  ctx.fillRect(0, beamY - 2, LOGICAL_WIDTH, 2.5)
  ctx.fillStyle = '#475569'
  ctx.fillRect(0, beamY + beamH, LOGICAL_WIDTH, 3)

  // Trolley position aligned with active falling crate (or center of board)
  const falling = board.falling
  const trolleyX = falling
    ? GRID_X + (falling.col + falling.width / 2) * CELL_SIZE
    : GRID_X + (board.cols / 2) * CELL_SIZE

  // Hoist cable(s) down to falling crate
  if (falling) {
    const crateTopY = GRID_Y + falling.y * CELL_SIZE
    const cableStartY = beamY + beamH + 10
    if (crateTopY > cableStartY) {
      ctx.save()
      if (slowed) {
        ctx.strokeStyle = '#38bdf8'
        ctx.shadowColor = 'rgba(56, 189, 248, 0.85)'
        ctx.shadowBlur = 8
        ctx.lineWidth = 2.4
      } else {
        ctx.strokeStyle = '#94a3b8'
        ctx.lineWidth = 2
      }

      if (falling.width === 2) {
        const spread = 16
        for (const dx of [-spread, spread]) {
          ctx.beginPath()
          ctx.moveTo(trolleyX + dx * 0.45, cableStartY)
          ctx.lineTo(trolleyX + dx, crateTopY + 2)
          ctx.stroke()
        }
      } else {
        ctx.beginPath()
        ctx.moveTo(trolleyX, cableStartY)
        ctx.lineTo(trolleyX, crateTopY + 2)
        ctx.stroke()
      }

      // Slow crane cyan pulse ring sliding along cable
      if (slowed) {
        const span = crateTopY - cableStartY
        const pulseY = cableStartY + ((nowMs * 0.06) % Math.max(span, 1))
        ctx.fillStyle = '#7dd3fc'
        ctx.beginPath()
        ctx.arc(trolleyX, pulseY, 3, 0, Math.PI * 2)
        ctx.fill()
      }

      // Spreader bar / clamp right above the falling crate
      const clampW = falling.width === 2 ? 42 : 16
      ctx.fillStyle = slowed ? '#0ea5e9' : '#eab308'
      ctx.fillRect(trolleyX - clampW / 2, crateTopY - 3, clampW, 4)
      ctx.strokeStyle = '#0f172a'
      ctx.lineWidth = 1
      ctx.strokeRect(trolleyX - clampW / 2, crateTopY - 3, clampW, 4)
      ctx.restore()
    }
  }

  // Crane trolley carriage
  const trolleyW = 34
  const trolleyH = 14
  const tx = trolleyX - trolleyW / 2
  const ty = beamY + beamH - 1

  ctx.save()
  if (slowed) {
    ctx.shadowColor = 'rgba(56, 189, 248, 0.7)'
    ctx.shadowBlur = 8
  }
  drawRoundedRect(ctx, tx, ty, trolleyW, trolleyH, 3)
  ctx.fillStyle = slowed ? '#0284c7' : '#334155'
  ctx.fill()
  ctx.strokeStyle = slowed ? '#7dd3fc' : '#eab308'
  ctx.lineWidth = 1.6
  ctx.stroke()

  // Trolley wheels on rail
  ctx.fillStyle = '#cbd5e1'
  for (const wx of [tx + 7, tx + trolleyW - 7]) {
    ctx.beginPath()
    ctx.arc(wx, beamY + beamH + 1, 3, 0, Math.PI * 2)
    ctx.fill()
  }

  // Center pulley drum
  ctx.fillStyle = slowed ? '#38bdf8' : '#facc15'
  ctx.beginPath()
  ctx.arc(trolleyX, ty + trolleyH - 2, 3.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawLandingGhost(
  ctx: CanvasRenderingContext2D,
  board: BoardState,
  falling: FallingCrate,
): void {
  const ghostRow = computeLandingRow(board, falling)
  if (ghostRow <= falling.y + 0.05) return

  const x = GRID_X + falling.col * CELL_SIZE
  const y = GRID_Y + ghostRow * CELL_SIZE
  const w = falling.width * CELL_SIZE
  const h = falling.height * CELL_SIZE

  // Faint vertical column drop guide
  const fallBottomY = GRID_Y + (falling.y + falling.height) * CELL_SIZE
  if (y > fallBottomY) {
    ctx.save()
    ctx.fillStyle =
      falling.kind === 'steel'
        ? 'rgba(148, 163, 184, 0.06)'
        : 'rgba(245, 158, 11, 0.055)'
    ctx.fillRect(x + 2, fallBottomY, w - 4, y - fallBottomY)
    ctx.restore()
  }

  // Translucent ghost outline
  ctx.save()
  const pad = 2.5
  ctx.fillStyle =
    falling.kind === 'steel'
      ? 'rgba(148, 163, 184, 0.14)'
      : 'rgba(245, 158, 11, 0.14)'
  ctx.fillRect(x + pad, y + pad, w - pad * 2, h - pad * 2)

  ctx.setLineDash([5, 4])
  ctx.strokeStyle =
    falling.kind === 'steel'
      ? 'rgba(203, 213, 225, 0.65)'
      : 'rgba(251, 191, 36, 0.65)'
  ctx.lineWidth = 1.8
  ctx.strokeRect(x + pad, y + pad, w - pad * 2, h - pad * 2)
  ctx.restore()
}

function drawClearImpacts(
  ctx: CanvasRenderingContext2D,
  impacts: readonly (ClearImpact & { atMs: number })[],
  nowMs: number,
): void {
  for (const impact of impacts) {
    const age = nowMs - impact.atMs
    if (age < 0 || age > IMPACT_DURATION_MS) continue

    const t = age / IMPACT_DURATION_MS
    const alpha = 1 - t
    const cx = GRID_X + (impact.col + impact.width / 2) * CELL_SIZE
    const cy = GRID_Y + (impact.row + impact.height / 2) * CELL_SIZE
    const baseRadius = impact.width === 2 ? 26 : 16

    ctx.save()

    // Brief bright core flash
    if (t < 0.35) {
      const flashAlpha = (1 - t / 0.35) * 0.75
      const flashGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, baseRadius * 1.4)
      flashGrad.addColorStop(0, `rgba(255, 251, 235, ${flashAlpha.toFixed(3)})`)
      flashGrad.addColorStop(
        0.55,
        impact.kind === 'steel'
          ? `rgba(251, 191, 36, ${(flashAlpha * 0.65).toFixed(3)})`
          : `rgba(245, 158, 11, ${(flashAlpha * 0.65).toFixed(3)})`,
      )
      flashGrad.addColorStop(1, 'rgba(245, 158, 11, 0)')
      ctx.fillStyle = flashGrad
      ctx.beginPath()
      ctx.arc(cx, cy, baseRadius * 1.4, 0, Math.PI * 2)
      ctx.fill()
    }

    // Expanding shockwave ring
    const ringR = baseRadius * (0.45 + t * 1.35)
    ctx.strokeStyle =
      impact.kind === 'steel'
        ? `rgba(251, 191, 36, ${(alpha * 0.9).toFixed(3)})`
        : `rgba(253, 224, 71, ${(alpha * 0.85).toFixed(3)})`
    ctx.lineWidth = Math.max(1, 3.2 * alpha)
    ctx.beginPath()
    ctx.arc(cx, cy, ringR, 0, Math.PI * 2)
    ctx.stroke()

    // Deterministic flying splinters / sparks
    const count = impact.width === 2 ? 12 : 8
    for (let i = 0; i < count; i++) {
      const seed = (impact.crateId * 31 + i * 17) % 360
      const angle = (i / count) * Math.PI * 2 + (seed % 23) * 0.04
      const speed = (impact.width === 2 ? 42 : 30) + (seed % 19)
      const px = cx + Math.cos(angle) * speed * t
      const py = cy + Math.sin(angle) * speed * t + 18 * t * t

      ctx.save()
      ctx.translate(px, py)
      ctx.rotate(angle + t * 4.5)
      ctx.globalAlpha = Math.max(0, alpha)

      if (impact.kind === 'wood') {
        ctx.fillStyle = i % 2 === 0 ? '#d8a169' : '#fbbf24'
        ctx.fillRect(-4, -1.5, 8, 3)
      } else {
        ctx.fillStyle = i % 3 === 0 ? '#f8fafc' : i % 3 === 1 ? '#fbbf24' : '#38bdf8'
        ctx.fillRect(-5, -1, 10, 2)
      }
      ctx.restore()
    }

    ctx.restore()
  }
}

function drawStatusOverlays(
  ctx: CanvasRenderingContext2D,
  cols: number,
  rows: number,
  effects: ActiveEffects,
  nowMs: number,
): void {
  const gridW = cols * CELL_SIZE
  const gridH = rows * CELL_SIZE

  // Overclock: red speed-lines + pulsing crimson bay tint
  if (effects.overclockedUntilMs > nowMs) {
    ctx.save()
    const pulse = 0.18 + 0.1 * Math.sin(nowMs * 0.018)
    ctx.strokeStyle = `rgba(239, 68, 68, ${(pulse + 0.35).toFixed(3)})`
    ctx.lineWidth = 3
    ctx.strokeRect(GRID_X + 1.5, GRID_Y + 1.5, gridW - 3, gridH - 3)

    // Animated downward speed streaks along left & right edges
    ctx.beginPath()
    ctx.rect(GRID_X, GRID_Y, gridW, gridH)
    ctx.clip()

    for (let i = 0; i < 8; i++) {
      const sideX = i % 2 === 0 ? GRID_X + 6 + (i % 4) * 3 : GRID_X + gridW - 6 - (i % 4) * 3
      const streakY = GRID_Y + (((nowMs * 0.45 + i * 79) % (gridH + 60)) - 30)
      const grad = ctx.createLinearGradient(0, streakY - 26, 0, streakY)
      grad.addColorStop(0, 'rgba(239, 68, 68, 0)')
      grad.addColorStop(1, 'rgba(248, 113, 113, 0.55)')
      ctx.strokeStyle = grad
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(sideX, streakY - 26)
      ctx.lineTo(sideX, streakY)
      ctx.stroke()
    }
    ctx.restore()
  }

  // Double Points: subtle warm gold border glow
  if (effects.doublePointsUntilMs > nowMs) {
    ctx.save()
    const pulse = 0.35 + 0.2 * Math.sin(nowMs * 0.01)
    ctx.strokeStyle = `rgba(250, 204, 21, ${pulse.toFixed(3)})`
    ctx.lineWidth = 2
    ctx.strokeRect(GRID_X + 1, GRID_Y + 1, gridW - 2, gridH - 2)
    ctx.restore()
  }
}

function drawKoOverlay(ctx: CanvasRenderingContext2D): void {
  ctx.save()
  ctx.fillStyle = 'rgba(9, 13, 20, 0.72)'
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT)

  const bandY = LOGICAL_HEIGHT / 2 - 42
  const bandH = 84

  ctx.fillStyle = '#18181b'
  ctx.fillRect(0, bandY, LOGICAL_WIDTH, bandH)

  // Top & bottom red/black caution bars
  ctx.fillStyle = '#dc2626'
  ctx.fillRect(0, bandY, LOGICAL_WIDTH, 6)
  ctx.fillRect(0, bandY + bandH - 6, LOGICAL_WIDTH, 6)

  ctx.fillStyle = '#f8fafc'
  ctx.font = '800 28px ui-sans-serif, system-ui, -apple-system, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('TOPPED OUT', LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2 - 8)

  ctx.fillStyle = '#fca5a5'
  ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace'
  ctx.fillText('DOCKYARD KO', LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2 + 20)
  ctx.restore()
}

function render(): void {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const targetW = Math.round(LOGICAL_WIDTH * dpr)
  const targetH = Math.round(LOGICAL_HEIGHT * dpr)
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW
    canvas.height = targetH
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT)

  const board = props.board
  const effects = props.effects
  const nowMs = props.nowMs
  const scrambled = effects.scrambledUntilMs > nowMs
  const slowed = effects.slowCraneUntilMs > nowMs

  ctx.save()
  if (scrambled) {
    const shakeX = Math.sin(nowMs * 0.067) * 3.2
    const shakeY = Math.cos(nowMs * 0.089) * 2.2
    ctx.translate(shakeX, shakeY)
  }

  // 1. Warehouse interior, grid, steel pillars, concrete floor
  drawWarehouseBackground(ctx, board.cols, board.rows)

  // 2. Ceiling danger zone (rows 0..2)
  const inDanger = board.placed.some((crate) => crate.row < DANGER_ROW)
  drawDangerZone(ctx, board.cols, inDanger, nowMs)

  // 3. Landing ghost beneath falling crate
  if (board.falling) {
    drawLandingGhost(ctx, board, board.falling)
  }

  // 4. Locked crates on the grid
  for (const placed of board.placed) {
    drawCrateEntity(ctx, placed, placed.row, nowMs)
  }

  // 5. Overhead crane rail, moving trolley, and hoist cable
  drawCraneRailAndTrolley(ctx, board, slowed, nowMs)

  // 6. Active falling crate
  if (board.falling) {
    drawCrateEntity(ctx, board.falling, board.falling.y, nowMs)
  }

  // 7. Clear impact sparks / wood splinters / flash rings
  if (props.recentImpacts.length > 0) {
    drawClearImpacts(ctx, props.recentImpacts, nowMs)
  }

  // 8. Overclock / Double Points edge visual cues
  drawStatusOverlays(ctx, board.cols, board.rows, effects, nowMs)

  ctx.restore()

  // 9. KO overlay (unshaken for crisp readability)
  if (props.koOverlay) {
    drawKoOverlay(ctx)
  }
}

onMounted(() => {
  render()
})

watchEffect(() => {
  // Touch reactive fields so in-place mutations and frame ticks always redraw
  void props.nowMs
  void props.koOverlay
  void props.effects.slowCraneUntilMs
  void props.effects.overclockedUntilMs
  void props.effects.doublePointsUntilMs
  void props.effects.scrambledUntilMs
  void props.board.alive
  void props.board.placed.length
  void props.board.falling?.col
  void props.board.falling?.y
  void props.recentImpacts.length
  render()
})
</script>

<template>
  <div class="dockyard-shell">
    <div class="dockyard-header">
      <div class="status-strip">
        <template v-if="activeBadges.length > 0">
          <span
            v-for="badge in activeBadges"
            :key="badge.key"
            class="effect-pill"
            :class="`tone-${badge.tone}`"
          >
            <strong>{{ badge.label }}</strong>
            <span>{{ badge.seconds }}</span>
          </span>
        </template>
        <span v-else class="bay-label">DOCKYARD BAY</span>
      </div>

      <div class="next-strip" aria-label="Next crates">
        <span class="next-label">NEXT</span>
        <div v-if="isScrambled" class="next-scrambled">???</div>
        <div v-else class="next-slots">
          <div
            v-for="(item, idx) in nextPreview"
            :key="idx"
            class="next-slot"
            :class="[
              item.kind === 'steel' ? 'is-steel' : 'is-wood',
              { 'is-incoming': Boolean(item.fromId) },
            ]"
            :title="
              item.kind === 'steel'
                ? 'Heavy 2×2 steel container'
                : 'Wooden 1×1 crate'
            "
          >
            <span v-if="item.kind === 'steel'" class="mini-steel">2×2</span>
            <span v-else class="mini-wood" />
          </div>
          <span v-if="nextPreview.length === 0" class="next-empty">—</span>
        </div>
      </div>
    </div>

    <div
      class="canvas-frame"
      :class="{
        'frame-overclock': isOverclocked,
        'frame-slow': isSlowed,
        'frame-double': isDoublePoints,
        'frame-scrambled': isScrambled,
      }"
    >
      <canvas
        ref="canvasRef"
        class="dockyard-canvas"
        :width="LOGICAL_WIDTH"
        :height="LOGICAL_HEIGHT"
      />
    </div>
  </div>
</template>

<style scoped>
.dockyard-shell {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  max-width: 360px;
  user-select: none;
}

.dockyard-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 34px;
  padding: 4px 8px;
  background: #111927;
  border: 1px solid #2a394e;
  border-radius: 6px;
}

.status-strip {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  min-width: 0;
}

.bay-label {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #64748b;
}

.effect-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  border-radius: 4px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10px;
  line-height: 1.2;
}

.tone-slow {
  background: rgba(14, 165, 233, 0.18);
  border: 1px solid rgba(56, 189, 248, 0.5);
  color: #7dd3fc;
}

.tone-overclock {
  background: rgba(239, 68, 68, 0.2);
  border: 1px solid rgba(248, 113, 113, 0.55);
  color: #fca5a5;
}

.tone-double {
  background: rgba(234, 179, 8, 0.2);
  border: 1px solid rgba(250, 204, 21, 0.55);
  color: #fde047;
}

.tone-scramble {
  background: rgba(249, 115, 22, 0.22);
  border: 1px solid rgba(251, 146, 60, 0.6);
  color: #fdba74;
}

.next-strip {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.next-label {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #94a3b8;
}

.next-slots {
  display: flex;
  align-items: center;
  gap: 4px;
}

.next-slot {
  width: 24px;
  height: 24px;
  border-radius: 3px;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
}

.next-slot.is-wood {
  background: linear-gradient(180deg, #c88b52 0%, #985d2a 100%);
  border: 1.5px solid #4a2810;
  box-shadow: inset 0 0 0 1px rgba(253, 224, 71, 0.25);
}

.mini-wood {
  width: 14px;
  height: 2px;
  background: rgba(66, 36, 14, 0.65);
  transform: rotate(-45deg);
}

.next-slot.is-steel {
  background: linear-gradient(180deg, #64748b 0%, #334155 100%);
  border: 1.5px solid #94a3b8;
}

.mini-steel {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 8px;
  font-weight: 800;
  color: #e2e8f0;
  letter-spacing: -0.04em;
}

.next-slot.is-incoming {
  outline: 1.5px solid #ef4444;
  outline-offset: 1px;
}

.next-scrambled {
  padding: 2px 10px;
  border-radius: 4px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.14em;
  color: #fef08a;
  border: 1px solid #f59e0b;
  background: repeating-linear-gradient(
    -45deg,
    #7f1d1d,
    #7f1d1d 5px,
    #1c1917 5px,
    #1c1917 10px
  );
  animation: scramble-glitch 0.22s steps(2) infinite;
}

.next-empty {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  color: #475569;
}

.canvas-frame {
  border-radius: 8px;
  overflow: hidden;
  border: 2px solid #2b3a4f;
  background: #0b111a;
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.45);
  transition: border-color 140ms ease, box-shadow 140ms ease;
}

.canvas-frame.frame-slow {
  border-color: #38bdf8;
  box-shadow: 0 0 18px rgba(56, 189, 248, 0.28);
}

.canvas-frame.frame-overclock {
  border-color: #ef4444;
  box-shadow: 0 0 20px rgba(239, 68, 68, 0.35);
}

.canvas-frame.frame-double {
  border-color: #facc15;
}

.canvas-frame.frame-scrambled {
  border-color: #f97316;
}

.dockyard-canvas {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 360 / 620;
}

@keyframes scramble-glitch {
  0% {
    transform: translate(0, 0);
  }
  50% {
    transform: translate(-1px, 1px);
  }
  100% {
    transform: translate(1px, -1px);
  }
}
</style>
