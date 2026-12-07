import type { CustomerArchetype, CustomerMood } from './types'

export interface DrawCustomerOpts {
  archetype: CustomerArchetype
  mood: CustomerMood
  x: number
  y: number
  facing: 'left' | 'right' | 'front'
  walking: boolean
  animMs: number
  carryingDrinks?: boolean
  selected?: boolean
  wrongFlash?: number
}

const SPRITE_W = 24
const SPRITE_H = 32

type BartenderVariant = 'bartender' | 'bartender-pouring'
type CustomerSpriteKey = `${CustomerArchetype}:${CustomerMood}`
type SpriteKey = CustomerSpriteKey | BartenderVariant

// Static new URL(..., import.meta.url) entries so Vite bundles every PNG cleanly.
const SPRITE_URLS: Record<SpriteKey, string> = {
  'regular:neutral': new URL('./art/sprites/regular.png', import.meta.url).href,
  'regular:impatient': new URL('./art/sprites/regular-impatient.png', import.meta.url).href,
  'regular:furious': new URL('./art/sprites/regular-furious.png', import.meta.url).href,
  'regular:happy': new URL('./art/sprites/regular-happy.png', import.meta.url).href,

  'office:neutral': new URL('./art/sprites/office.png', import.meta.url).href,
  'office:impatient': new URL('./art/sprites/office-impatient.png', import.meta.url).href,
  'office:furious': new URL('./art/sprites/office-furious.png', import.meta.url).href,
  'office:happy': new URL('./art/sprites/office-happy.png', import.meta.url).href,

  'student:neutral': new URL('./art/sprites/student.png', import.meta.url).href,
  'student:impatient': new URL('./art/sprites/student-impatient.png', import.meta.url).href,
  'student:furious': new URL('./art/sprites/student-furious.png', import.meta.url).href,
  'student:happy': new URL('./art/sprites/student-happy.png', import.meta.url).href,

  'older-woman:neutral': new URL('./art/sprites/older-woman.png', import.meta.url).href,
  'older-woman:impatient': new URL('./art/sprites/older-woman-impatient.png', import.meta.url).href,
  'older-woman:furious': new URL('./art/sprites/older-woman-furious.png', import.meta.url).href,
  'older-woman:happy': new URL('./art/sprites/older-woman-happy.png', import.meta.url).href,

  'tourist:neutral': new URL('./art/sprites/tourist.png', import.meta.url).href,
  'tourist:impatient': new URL('./art/sprites/tourist-impatient.png', import.meta.url).href,
  'tourist:furious': new URL('./art/sprites/tourist-furious.png', import.meta.url).href,
  'tourist:happy': new URL('./art/sprites/tourist-happy.png', import.meta.url).href,

  'football-fan:neutral': new URL('./art/sprites/football-fan.png', import.meta.url).href,
  'football-fan:impatient': new URL('./art/sprites/football-fan-impatient.png', import.meta.url).href,
  'football-fan:furious': new URL('./art/sprites/football-fan-furious.png', import.meta.url).href,
  'football-fan:happy': new URL('./art/sprites/football-fan-happy.png', import.meta.url).href,

  bartender: new URL('./art/sprites/bartender.png', import.meta.url).href,
  'bartender-pouring': new URL('./art/sprites/bartender-pouring.png', import.meta.url).href,
}

const loadedSprites = new Map<SpriteKey, HTMLImageElement>()
let preloadPromise: Promise<void> | null = null

function isJsdomEnvironment(): boolean {
  return typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)
}

function loadOne(key: SpriteKey, url: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image()
    let settled = false
    const finish = (ok: boolean) => {
      if (settled) return
      settled = true
      if (ok) loadedSprites.set(key, img)
      resolve()
    }
    const timer = setTimeout(() => finish(false), 3000)
    img.onload = () => {
      clearTimeout(timer)
      finish(true)
    }
    img.onerror = () => {
      clearTimeout(timer)
      finish(false)
    }
    img.src = url
    if (img.complete && img.naturalWidth > 0) {
      clearTimeout(timer)
      finish(true)
    }
  })
}

export function preloadCharacterSprites(): Promise<void> {
  if (preloadPromise) return preloadPromise
  if (typeof Image === 'undefined' || isJsdomEnvironment()) {
    preloadPromise = Promise.resolve()
    return preloadPromise
  }
  const entries = Object.entries(SPRITE_URLS) as [SpriteKey, string][]
  preloadPromise = Promise.all(entries.map(([key, url]) => loadOne(key, url))).then(() => undefined)
  return preloadPromise
}

// Kick off background decode on module load in real browsers so sprites are ready fast.
if (typeof window !== 'undefined' && typeof Image !== 'undefined' && !isJsdomEnvironment()) {
  void preloadCharacterSprites()
}

interface FallbackStyle {
  hair: string
  skin: string
  top: string
  accent: string
  legs: string
}

const FALLBACK_STYLES: Record<CustomerArchetype | 'bartender', FallbackStyle> = {
  regular: { hair: '#6b3e26', skin: '#f2c9a5', top: '#304c75', accent: '#f5ebd6', legs: '#2c2745' },
  office: { hair: '#2d1b14', skin: '#d9a079', top: '#5c606e', accent: '#a8323b', legs: '#5c606e' },
  student: { hair: '#1c1a2e', skin: '#ad7350', top: '#f08c38', accent: '#f5ebd6', legs: '#1c1a2e' },
  'older-woman': { hair: '#8e95a3', skin: '#f2c9a5', top: '#786899', accent: '#f5ebd6', legs: '#752030' },
  tourist: { hair: '#b87842', skin: '#f2c9a5', top: '#3c6e47', accent: '#b87842', legs: '#b87842' },
  'football-fan': { hair: '#2d1b14', skin: '#6e4430', top: '#a8323b', accent: '#e8b84b', legs: '#1e2d47' },
  bartender: { hair: '#6b3e26', skin: '#f2c9a5', top: '#1c1a2e', accent: '#8f5732', legs: '#1c1a2e' },
}

function drawGroundShadow(ctx: CanvasRenderingContext2D, cx: number, cy: number, selected: boolean, animMs: number) {
  // Subtle dark pixel shadow ellipse under the feet
  ctx.fillStyle = 'rgba(26, 18, 16, 0.44)'
  ctx.fillRect(cx - 5, cy - 2, 10, 3)
  ctx.fillRect(cx - 6, cy - 1, 12, 1)

  if (selected) {
    // Crisp pulsing amber-gold floor ring under the selected customer
    const bright = Math.floor(animMs / 280) % 2 === 0
    ctx.fillStyle = bright ? '#f7db7c' : '#f08c38'
    ctx.fillRect(cx - 6, cy - 3, 12, 1)
    ctx.fillRect(cx - 6, cy + 1, 12, 1)
    ctx.fillRect(cx - 7, cy - 2, 1, 3)
    ctx.fillRect(cx + 6, cy - 2, 1, 3)
  }
}

function drawFallbackCharacter(
  ctx: CanvasRenderingContext2D,
  kind: CustomerArchetype | 'bartender',
  left: number,
  top: number,
  furious: boolean,
  withPint: boolean,
) {
  const s = FALLBACK_STYLES[kind]
  // Dark outer outline block
  ctx.fillStyle = '#1a1210'
  ctx.fillRect(left + 6, top + 2, 12, 13)
  ctx.fillRect(left + 5, top + 14, 14, 11)
  ctx.fillRect(left + 6, top + 24, 12, 7)

  // Hair / hat
  ctx.fillStyle = s.hair
  ctx.fillRect(left + 7, top + 3, 10, 4)

  // Face
  ctx.fillStyle = furious ? '#db5858' : s.skin
  ctx.fillRect(left + 7, top + 7, 10, 7)
  ctx.fillStyle = '#1a1210'
  ctx.fillRect(left + 9, top + 9, 1, 2)
  ctx.fillRect(left + 14, top + 9, 1, 2)

  // Torso & outfit accent
  ctx.fillStyle = s.top
  ctx.fillRect(left + 6, top + 15, 12, 9)
  ctx.fillStyle = s.accent
  ctx.fillRect(left + 10, top + 15, 4, 6)

  // Legs & shoes
  ctx.fillStyle = s.legs
  ctx.fillRect(left + 7, top + 24, 4, 4)
  ctx.fillRect(left + 13, top + 24, 4, 4)
  ctx.fillStyle = '#472a1d'
  ctx.fillRect(left + 7, top + 28, 4, 2)
  ctx.fillRect(left + 13, top + 28, 4, 2)

  if (withPint) {
    ctx.fillStyle = '#1a1210'
    ctx.fillRect(left + 17, top + 13, 6, 8)
    ctx.fillStyle = '#f5ebd6'
    ctx.fillRect(left + 18, top + 14, 4, 2)
    ctx.fillStyle = '#e8b84b'
    ctx.fillRect(left + 18, top + 16, 4, 4)
  }
}

function drawSteamPuffs(ctx: CanvasRenderingContext2D, cx: number, headTopY: number, animMs: number) {
  // Two crisp pixel steam puffs rising above left and right temples
  const period = 900
  for (let i = 0; i < 2; i++) {
    const phase = ((animMs + i * 450) % period) / period
    const rise = Math.floor(phase * 8)
    const drift = i === 0 ? -4 - Math.floor(phase * 2) : 3 + Math.floor(phase * 2)
    const px = cx + drift
    const py = headTopY - 2 - rise

    if (phase < 0.72) {
      ctx.fillStyle = '#1a1210'
      ctx.fillRect(px - 1, py, 4, 2)
      ctx.fillStyle = '#f5ebd6'
      ctx.fillRect(px, py - 1, 2, 2)
      if (phase < 0.38) {
        ctx.fillRect(px - 1, py, 3, 1)
      }
    } else {
      ctx.fillStyle = '#f5ebd6'
      ctx.fillRect(px, py, 1, 1)
    }
  }
}

function drawWrongCue(ctx: CanvasRenderingContext2D, cx: number, headTopY: number) {
  // Tiny comic pixel anger pop mark near top-right of head during wrong-answer flash
  const px = cx + 7
  const py = headTopY + 1
  ctx.fillStyle = '#1a1210'
  ctx.fillRect(px - 1, py - 1, 5, 5)
  ctx.fillStyle = '#db5858'
  ctx.fillRect(px, py, 1, 1)
  ctx.fillRect(px + 2, py, 1, 1)
  ctx.fillRect(px + 1, py + 1, 1, 1)
  ctx.fillRect(px, py + 2, 1, 1)
  ctx.fillRect(px + 2, py + 2, 1, 1)
}

function drawPourFoamBubbles(ctx: CanvasRenderingContext2D, cx: number, topY: number, animMs: number) {
  // Animated frothy golden-cream bubbles rising from the bartender's pouring pint
  const tick = Math.floor(animMs / 150) % 4
  const bx = cx + 8
  const by = topY + 11 - tick
  ctx.fillStyle = '#f5ebd6'
  ctx.fillRect(bx, by, 2, 1)
  ctx.fillStyle = '#f7db7c'
  ctx.fillRect(bx + 2, by + 2, 1, 1)
}

export function drawCustomer(ctx: CanvasRenderingContext2D, opts: DrawCustomerOpts): void {
  if (!ctx) return
  const cx = Math.round(opts.x)
  const cy = Math.round(opts.y)
  const wrongFlash = opts.wrongFlash ?? 0

  const effectiveMood: CustomerMood = opts.carryingDrinks
    ? 'happy'
    : wrongFlash > 0 && (opts.mood === 'neutral' || opts.mood === 'happy')
      ? 'impatient'
      : opts.mood

  // Compute crisp pixel animation offsets
  let bobY = 0
  let shakeX = 0

  if (opts.walking) {
    // Bouncy 2-step pixel walk bob
    bobY = Math.floor(opts.animMs / 130) % 2 === 1 ? -1 : 0
  } else if (effectiveMood === 'furious') {
    // Agitated micro-tremor
    shakeX = Math.floor(opts.animMs / 80) % 2 === 0 ? 0 : -1
    bobY = Math.floor(opts.animMs / 260) % 2 === 1 ? -1 : 0
  } else if (effectiveMood === 'impatient') {
    // Rhythmic impatient foot-tap jitter
    bobY = Math.floor(opts.animMs / 240) % 4 === 0 ? -1 : 0
  } else {
    // Gentle 1px idle breathing bob
    bobY = Math.floor(opts.animMs / 450) % 2 === 1 ? -1 : 0
  }

  if (wrongFlash > 0) {
    shakeX += Math.round(Math.sin(wrongFlash * Math.PI * 6) * 2)
  }

  ctx.save()
  ctx.imageSmoothingEnabled = false

  drawGroundShadow(ctx, cx, cy, Boolean(opts.selected), opts.animMs)

  const drawCx = cx + shakeX
  const drawTop = cy - SPRITE_H + bobY
  const key: CustomerSpriteKey = `${opts.archetype}:${effectiveMood}`
  const img = loadedSprites.get(key) ?? loadedSprites.get(`${opts.archetype}:neutral`)

  if (opts.facing === 'left') {
    ctx.save()
    ctx.translate(drawCx, 0)
    ctx.scale(-1, 1)
    if (img) {
      ctx.drawImage(img, -Math.floor(SPRITE_W / 2), drawTop, SPRITE_W, SPRITE_H)
    } else {
      drawFallbackCharacter(
        ctx,
        opts.archetype,
        -Math.floor(SPRITE_W / 2),
        drawTop,
        effectiveMood === 'furious',
        effectiveMood === 'happy' || Boolean(opts.carryingDrinks),
      )
    }
    ctx.restore()
  } else {
    const drawLeft = drawCx - Math.floor(SPRITE_W / 2)
    if (img) {
      ctx.drawImage(img, drawLeft, drawTop, SPRITE_W, SPRITE_H)
    } else {
      drawFallbackCharacter(
        ctx,
        opts.archetype,
        drawLeft,
        drawTop,
        effectiveMood === 'furious',
        effectiveMood === 'happy' || Boolean(opts.carryingDrinks),
      )
    }
  }

  // Animated pixel sparkle on the pint glass foam when happy / carrying drinks
  if (effectiveMood === 'happy' || opts.carryingDrinks) {
    if (Math.floor(opts.animMs / 320) % 2 === 0) {
      const glintX = opts.facing === 'left' ? drawCx - 9 : drawCx + 8
      ctx.fillStyle = '#f7db7c'
      ctx.fillRect(glintX, drawTop + 13, 1, 1)
    }
  }

  // Animated rising pixel steam puffs when furious
  if (effectiveMood === 'furious') {
    drawSteamPuffs(ctx, drawCx, drawTop + 2, opts.animMs)
  }

  // Brief comic frown pop cue on wrong answer
  if (wrongFlash > 0.15) {
    drawWrongCue(ctx, drawCx, drawTop + 2)
  }

  ctx.restore()
}

export function drawBartender(
  ctx: CanvasRenderingContext2D,
  opts: { x: number; y: number; pouring: boolean; animMs: number },
): void {
  if (!ctx) return
  const cx = Math.round(opts.x)
  const cy = Math.round(opts.y)

  const bobY = opts.pouring
    ? Math.floor(opts.animMs / 160) % 2 === 1
      ? -1
      : 0
    : Math.floor(opts.animMs / 500) % 2 === 1
      ? -1
      : 0

  const drawLeft = cx - Math.floor(SPRITE_W / 2)
  const drawTop = cy - SPRITE_H + bobY
  const key: BartenderVariant = opts.pouring ? 'bartender-pouring' : 'bartender'
  const img = loadedSprites.get(key) ?? loadedSprites.get('bartender')

  ctx.save()
  ctx.imageSmoothingEnabled = false

  if (img) {
    ctx.drawImage(img, drawLeft, drawTop, SPRITE_W, SPRITE_H)
  } else {
    drawFallbackCharacter(ctx, 'bartender', drawLeft, drawTop, false, opts.pouring)
  }

  if (opts.pouring) {
    drawPourFoamBubbles(ctx, cx, drawTop, opts.animMs)
  }

  ctx.restore()
}
