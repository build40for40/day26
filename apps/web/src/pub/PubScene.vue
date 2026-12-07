<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import type { PubSceneState, SceneCustomer } from './types'
import {
  BARTENDER_POS,
  DOOR_POS,
  POUR_WAIT_POS,
  QUEUE_SLOTS,
  SCENE_HEIGHT,
  SCENE_WIDTH,
  drawAmbientEffects,
  drawBackground,
  drawBarCounterOverlay,
  preloadBackground,
  type Point,
} from './background'
import { drawBartender, drawCustomer, preloadCharacterSprites } from './characters'

const props = defineProps<{ state?: PubSceneState }>()
const emit = defineEmits<{ selectCustomer: [id: number] }>()

const canvas = ref<HTMLCanvasElement>()

interface RenderedCustomer {
  customer: SceneCustomer
  x: number
  y: number
  facing: 'left' | 'right' | 'front'
  walking: boolean
  carryingDrinks: boolean
}

// Track smoothly interpolated positions for each customer by ID
const trackedPositions = new Map<number, Point>()
let bartenderX = BARTENDER_POS.x
let lastRendered: RenderedCustomer[] = []
let rafId: number | null = null
let lastFrameTime = 0
let localAnimMs = 0

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function easeOutCubic(t: number): number {
  const c = 1 - clamp01(t)
  return 1 - c * c * c
}

function easeInOutQuad(t: number): number {
  const x = clamp01(t)
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2
}

function slotPosition(slot: number): Point {
  const idx = Math.max(0, Math.min(QUEUE_SLOTS.length - 1, Math.floor(slot)))
  return QUEUE_SLOTS[idx]!
}

function computeCustomerVisuals(customers: SceneCustomer[], dtMs: number): RenderedCustomer[] {
  const activeIds = new Set<number>()
  const followFactor = 1 - Math.exp(-Math.max(dtMs, 16) / 95)
  const result: RenderedCustomer[] = []

  for (const c of customers) {
    activeIds.add(c.id)
    const slotTarget = slotPosition(c.slot)
    let pos = trackedPositions.get(c.id)
    if (!pos) {
      if (c.phase === 'entering') {
        const t = easeOutCubic(c.phaseProgress)
        pos = { x: lerp(DOOR_POS.x, slotTarget.x, t), y: lerp(DOOR_POS.y, slotTarget.y, t) }
      } else if (c.phase === 'leaving') {
        const t = easeInOutQuad(c.phaseProgress)
        pos = { x: lerp(POUR_WAIT_POS.x, DOOR_POS.x, t), y: lerp(POUR_WAIT_POS.y, DOOR_POS.y, t) }
      } else if (c.phase === 'pouring') {
        pos = { x: POUR_WAIT_POS.x, y: POUR_WAIT_POS.y }
      } else {
        pos = { x: slotTarget.x, y: slotTarget.y }
      }
      trackedPositions.set(c.id, pos)
    }

    const prevX = pos.x
    const prevY = pos.y
    let walking = false
    let carryingDrinks = false

    if (c.phase === 'entering') {
      const t = easeOutCubic(c.phaseProgress)
      const targetX = lerp(DOOR_POS.x, slotTarget.x, t)
      const targetY = lerp(DOOR_POS.y, slotTarget.y, t)
      pos.x = lerp(pos.x, targetX, Math.max(followFactor, 0.45))
      pos.y = lerp(pos.y, targetY, Math.max(followFactor, 0.45))
      walking = c.phaseProgress < 0.98
    } else if (c.phase === 'queued') {
      const dx = slotTarget.x - pos.x
      const dy = slotTarget.y - pos.y
      const dist = Math.hypot(dx, dy)
      if (dist > 0.5) {
        pos.x += dx * followFactor
        pos.y += dy * followFactor
        walking = dist > 1.1
      } else {
        pos.x = slotTarget.x
        pos.y = slotTarget.y
      }
    } else if (c.phase === 'pouring') {
      const dx = POUR_WAIT_POS.x - pos.x
      const dy = POUR_WAIT_POS.y - pos.y
      const dist = Math.hypot(dx, dy)
      if (dist > 0.5) {
        pos.x += dx * Math.max(followFactor, 0.25)
        pos.y += dy * Math.max(followFactor, 0.25)
        walking = dist > 1.2
      } else {
        pos.x = POUR_WAIT_POS.x
        pos.y = POUR_WAIT_POS.y
      }
      carryingDrinks = c.phaseProgress >= 0.65
    } else {
      // leaving
      const t = easeInOutQuad(c.phaseProgress)
      const targetX = lerp(POUR_WAIT_POS.x, DOOR_POS.x, t)
      const targetY = lerp(POUR_WAIT_POS.y, DOOR_POS.y, t)
      pos.x = lerp(pos.x, targetX, Math.max(followFactor, 0.45))
      pos.y = lerp(pos.y, targetY, Math.max(followFactor, 0.45))
      walking = true
      carryingDrinks = true
    }

    const vx = pos.x - prevX
    const vy = pos.y - prevY
    let facing: 'left' | 'right' | 'front' = 'front'
    if (walking && Math.abs(vx) > 0.15) {
      facing = vx < 0 ? 'left' : 'right'
    } else if (c.phase === 'leaving') {
      facing = 'left'
    } else if (c.phase === 'pouring' || c.selected) {
      facing = 'front'
    } else if (Math.abs(vx) <= 0.15 && Math.abs(vy) <= 0.15) {
      // Subtle varied idle facing toward the middle of the bar
      facing = pos.x < 104 ? 'right' : pos.x > 136 ? 'left' : 'front'
    }

    result.push({
      customer: c,
      x: pos.x,
      y: pos.y,
      facing,
      walking,
      carryingDrinks,
    })
  }

  for (const id of trackedPositions.keys()) {
    if (!activeIds.has(id)) trackedPositions.delete(id)
  }

  // Y-sort ascending so nearer customers overlap ones further back cleanly
  result.sort((a, b) => a.y - b.y || a.customer.id - b.customer.id)
  return result
}

function drawPatienceBar(ctx: CanvasRenderingContext2D, x: number, y: number, patience: number, animMs: number): void {
  const w = 16
  const bx = Math.max(2, Math.min(SCENE_WIDTH - w - 4, Math.round(x) - Math.floor(w / 2) - 1))
  const by = Math.max(2, Math.round(y) - 37)
  const p = clamp01(patience)
  const fillW = Math.round(p * w)

  const criticalFlash = p <= 0.15 && Math.floor(animMs / 200) % 2 === 0
  ctx.fillStyle = criticalFlash ? '#f5ebd6' : '#1a1210'
  ctx.fillRect(bx, by, w + 2, 4)
  ctx.fillStyle = '#1c1a2e'
  ctx.fillRect(bx + 1, by + 1, w, 2)

  if (fillW > 0) {
    let topCol = '#6ea362'
    let botCol = '#3c6e47'
    if (p <= 0.15) {
      topCol = '#db5858'
      botCol = '#a8323b'
    } else if (p <= 0.5) {
      topCol = '#e8b84b'
      botCol = '#d4692a'
    }
    ctx.fillStyle = topCol
    ctx.fillRect(bx + 1, by + 1, fillW, 1)
    ctx.fillStyle = botCol
    ctx.fillRect(bx + 1, by + 2, fillW, 1)
  }
}

function drawSelectionChevron(ctx: CanvasRenderingContext2D, x: number, y: number, animMs: number): void {
  const bob = Math.floor(animMs / 210) % 2 === 0 ? 0 : -2
  const cx = Math.round(x)
  const tipY = Math.max(6, Math.round(y) - 39 + bob)

  // Crisp pixel downward pointer arrow with #1a1210 dark outline
  ctx.fillStyle = '#1a1210'
  ctx.fillRect(cx - 4, tipY - 5, 9, 2)
  ctx.fillRect(cx - 3, tipY - 3, 7, 1)
  ctx.fillRect(cx - 2, tipY - 2, 5, 1)
  ctx.fillRect(cx - 1, tipY - 1, 3, 1)
  ctx.fillRect(cx, tipY, 1, 1)

  ctx.fillStyle = '#f7db7c'
  ctx.fillRect(cx - 3, tipY - 4, 7, 1)
  ctx.fillStyle = '#f08c38'
  ctx.fillRect(cx - 2, tipY - 3, 5, 1)
  ctx.fillRect(cx - 1, tipY - 2, 3, 1)
  ctx.fillRect(cx, tipY - 1, 1, 1)
}

function drawWrongFlashBubble(ctx: CanvasRenderingContext2D, x: number, y: number, wrongFlash: number, animMs: number): void {
  const jitter = Math.floor(animMs / 65) % 2 === 0 ? -1 : 1
  const bx = Math.max(2, Math.min(SCENE_WIDTH - 13, Math.round(x) + 6 + jitter))
  const by = Math.max(2, Math.round(y) - 34)

  // Bubble outline & cream body
  ctx.fillStyle = '#1a1210'
  ctx.fillRect(bx, by, 11, 9)
  ctx.fillRect(bx - 1, by + 6, 2, 2)
  ctx.fillStyle = wrongFlash > 0.5 ? '#f5ebd6' : '#f2c9a5'
  ctx.fillRect(bx + 1, by + 1, 9, 7)
  ctx.fillRect(bx, by + 6, 1, 1)

  // Crisp pixel crimson X inside bubble
  ctx.fillStyle = '#a8323b'
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(bx + 3 + i, by + 2 + i, 1, 1)
    ctx.fillRect(bx + 7 - i, by + 2 + i, 1, 1)
  }
  ctx.fillStyle = '#db5858'
  ctx.fillRect(bx + 5, by + 4, 1, 1)
}

function render(dtMs: number): void {
  const state = props.state
  const status = state?.status ?? 'ready'
  const pouring = Boolean(state?.bartenderPouring)

  if (status !== 'paused') {
    localAnimMs += dtMs
  }
  const animMs = status === 'playing' && state ? state.elapsedMs : localAnimMs

  // Smooth bartender slide slightly toward right beer taps while pouring
  const targetBartenderX = pouring ? BARTENDER_POS.x + 12 : BARTENDER_POS.x
  if (status !== 'paused') {
    bartenderX = lerp(bartenderX, targetBartenderX, 1 - Math.exp(-Math.max(dtMs, 16) / 110))
  }

  // Always update customer positions so click hit-testing works even in headless/jsdom tests
  const customers = state?.customers ?? []
  const visuals = computeCustomerVisuals(customers, status === 'paused' ? 0 : dtMs)
  lastRendered = visuals

  const el = canvas.value
  if (!el) return
  const ctx = el.getContext('2d')
  if (!ctx) return

  ctx.imageSmoothingEnabled = false

  // 1. Pub room background + animated fireplace & warm hanging lamps
  drawBackground(ctx)
  drawAmbientEffects(ctx, animMs)

  // 2. Bartender behind the bar counter, then mahogany bar foreground strip over lower body
  drawBartender(ctx, {
    x: Math.round(bartenderX),
    y: BARTENDER_POS.y,
    pouring,
    animMs,
  })
  drawBarCounterOverlay(ctx)

  // 3. Y-sorted customers
  for (const v of visuals) {
    const c = v.customer
    drawCustomer(ctx, {
      archetype: c.archetype,
      mood: c.mood,
      x: Math.round(v.x),
      y: Math.round(v.y),
      facing: v.facing,
      walking: v.walking,
      animMs,
      carryingDrinks: v.carryingDrinks,
      selected: c.selected && (c.phase === 'entering' || c.phase === 'queued'),
      wrongFlash: c.wrongFlash,
    })
  }

  // 4. Crisp pixel UI cues drawn on top so no head obscures a patience bar or selection arrow
  for (const v of visuals) {
    const c = v.customer
    if (c.phase === 'entering' || c.phase === 'queued') {
      drawPatienceBar(ctx, v.x, v.y, c.patience, animMs)
      if (c.selected) {
        drawSelectionChevron(ctx, v.x, v.y, animMs)
      }
      if (c.wrongFlash > 0) {
        drawWrongFlashBubble(ctx, v.x, v.y, c.wrongFlash, animMs)
      }
    }
  }
}

function tick(now: number): void {
  const dt = lastFrameTime > 0 ? Math.min(64, Math.max(0, now - lastFrameTime)) : 16
  lastFrameTime = now
  render(dt)
  rafId = requestAnimationFrame(tick)
}

function onCanvasClick(event: MouseEvent): void {
  const el = canvas.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return

  const cx = ((event.clientX - rect.left) / rect.width) * SCENE_WIDTH
  const cy = ((event.clientY - rect.top) / rect.height) * SCENE_HEIGHT

  // Hit-test front-to-back (reverse Y-sort) so the customer visually in front wins
  for (let i = lastRendered.length - 1; i >= 0; i--) {
    const v = lastRendered[i]!
    const { phase, id } = v.customer
    if (phase !== 'entering' && phase !== 'queued') continue
    if (cx >= v.x - 13 && cx <= v.x + 13 && cy >= v.y - 36 && cy <= v.y + 3) {
      emit('selectCustomer', id)
      return
    }
  }
}

watch(
  () => props.state,
  () => {
    render(0)
  },
  { deep: true },
)

onMounted(() => {
  void Promise.all([preloadBackground(), preloadCharacterSprites()]).then(() => {
    render(0)
  })
  render(0)
  if (typeof requestAnimationFrame === 'function') {
    rafId = requestAnimationFrame(tick)
  }
})

onUnmounted(() => {
  if (rafId !== null && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(rafId)
    rafId = null
  }
})
</script>

<template>
  <canvas
    ref="canvas"
    :width="SCENE_WIDTH"
    :height="SCENE_HEIGHT"
    class="scene"
    aria-label="Pub floor showing customers waiting at the bar"
    @click="onCanvasClick"
  />
</template>

<style scoped>
.scene {
  display: block;
  width: 100%;
  aspect-ratio: 4 / 3;
  image-rendering: pixelated;
  border-radius: 0.5rem;
  background: #1a1210;
  cursor: pointer;
  touch-action: manipulation;
  user-select: none;
}
</style>
