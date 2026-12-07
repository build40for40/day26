export const SCENE_WIDTH = 240
export const SCENE_HEIGHT = 180

export interface Point {
  x: number
  y: number
}

/**
 * Calibrated 240x180 room coordinates matching apps/web/src/pub/art/pub-background.png.
 * All positions represent bottom-centre of a character's feet on the canvas.
 */
export const DOOR_POS: Point = { x: 120, y: 174 }

/** Bartender stands behind the centre of the bar counter, framed in front of the pub mirror. */
export const BARTENDER_POS: Point = { x: 120, y: 51 }

/** Y coordinate of the top lip of the mahogany bar counter (clips/occludes bartender's lower body). */
export const BAR_COUNTER_Y = 40

/** Foreground slice of the bar counter drawn over the bartender's lower half. */
export const BAR_COUNTER_RECT = { x: 22, y: 40, w: 196, h: 24 } as const

/** Right side of the bar in front of the brass taps where paid customers briefly wait for their pour. */
export const POUR_WAIT_POS: Point = { x: 164, y: 76 }

/**
 * 10 walkable queue positions snaking gently left and right down the central burgundy carpet
 * (x: 65..175, y: 66..164). Slot 0 is right at the bar till; slot 9 is nearest the front door.
 */
export const QUEUE_SLOTS: readonly Point[] = [
  { x: 96, y: 77 },
  { x: 124, y: 83 },
  { x: 86, y: 95 },
  { x: 146, y: 97 },
  { x: 114, y: 108 },
  { x: 84, y: 121 },
  { x: 148, y: 123 },
  { x: 116, y: 135 },
  { x: 90, y: 149 },
  { x: 142, y: 152 },
] as const

const BG_URL = new URL('./art/pub-background.png', import.meta.url).href

let bgImage: HTMLImageElement | null = null
let bgLoaded = false
let bgPromise: Promise<HTMLImageElement | null> | null = null

function isJsdomEnvironment(): boolean {
  return typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)
}

export function preloadBackground(): Promise<HTMLImageElement | null> {
  if (bgLoaded && bgImage) return Promise.resolve(bgImage)
  if (bgPromise) return bgPromise
  if (typeof Image === 'undefined' || isJsdomEnvironment()) return Promise.resolve(null)

  bgPromise = new Promise((resolve) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => {
      bgImage = img
      bgLoaded = true
      resolve(img)
    }
    img.onerror = () => {
      resolve(null)
    }
    img.src = BG_URL
  })
  return bgPromise
}

export function isBackgroundLoaded(): boolean {
  return bgLoaded && bgImage !== null
}

/** Palette-matched pixel blockout fallback rendered before pub-background.png finishes decoding. */
export function drawBackgroundFallback(ctx: CanvasRenderingContext2D): void {
  // Warm floorboards
  ctx.fillStyle = '#472a1d'
  ctx.fillRect(0, 0, SCENE_WIDTH, SCENE_HEIGHT)
  // Back wall
  ctx.fillStyle = '#2d1b14'
  ctx.fillRect(0, 0, SCENE_WIDTH, 40)
  // Central burgundy & gold carpet
  ctx.fillStyle = '#1a1210'
  ctx.fillRect(65, 66, 110, 98)
  ctx.fillStyle = '#e8b84b'
  ctx.fillRect(67, 68, 106, 94)
  ctx.fillStyle = '#752030'
  ctx.fillRect(70, 71, 100, 88)
  // Bar counter
  ctx.fillStyle = '#1a1210'
  ctx.fillRect(22, 40, 196, 22)
  ctx.fillStyle = '#8f5732'
  ctx.fillRect(23, 41, 194, 7)
  ctx.fillStyle = '#472a1d'
  ctx.fillRect(23, 48, 194, 13)
  ctx.fillStyle = '#e8b84b'
  ctx.fillRect(26, 61, 188, 1)
  // Doormat
  ctx.fillStyle = '#b87842'
  ctx.fillRect(102, 165, 36, 11)
}

export function drawBackground(ctx: CanvasRenderingContext2D): void {
  ctx.imageSmoothingEnabled = false
  if (bgLoaded && bgImage && bgImage.naturalWidth > 0) {
    ctx.drawImage(bgImage, 0, 0, SCENE_WIDTH, SCENE_HEIGHT)
  } else {
    drawBackgroundFallback(ctx)
  }
}

/**
 * Redraws the mahogany bar counter foreground strip on top of the bartender
 * so the bartender stands naturally behind the wooden bar counter.
 */
export function drawBarCounterOverlay(ctx: CanvasRenderingContext2D): void {
  const { x, y, w, h } = BAR_COUNTER_RECT
  ctx.imageSmoothingEnabled = false
  if (bgLoaded && bgImage && bgImage.naturalWidth > 0) {
    ctx.drawImage(bgImage, x, y, w, h, x, y, w, h)
  } else {
    ctx.fillStyle = '#1a1210'
    ctx.fillRect(x, y, w, 22)
    ctx.fillStyle = '#8f5732'
    ctx.fillRect(x + 1, y + 1, w - 2, 7)
    ctx.fillStyle = '#472a1d'
    ctx.fillRect(x + 1, y + 8, w - 2, 13)
    ctx.fillStyle = '#e8b84b'
    ctx.fillRect(x + 4, y + 21, w - 8, 1)
  }
}

/**
 * Crisp pixel-art animated hearth fire and subtle warm hanging lamp glow.
 */
export function drawAmbientEffects(ctx: CanvasRenderingContext2D, animMs: number): void {
  const fireFrame = Math.floor(animMs / 180) % 4
  const lampPulse = 0.08 + 0.03 * Math.sin(animMs / 700)

  // Subtle warm stepped pixel lamp pools over the 3 hanging pub lamps
  ctx.save()
  ctx.fillStyle = `rgba(247, 219, 124, ${lampPulse.toFixed(3)})`
  for (const lx of [54, 120, 186]) {
    ctx.fillRect(lx - 14, 8, 28, 34)
    ctx.fillRect(lx - 20, 38, 40, 12)
  }

  // Animated crisp pixel flames inside the left brick fireplace hearth (x: 21..30, y: 87..99)
  const tallShift = fireFrame === 1 || fireFrame === 3 ? -1 : 0
  const sway = fireFrame === 2 ? 1 : 0
  ctx.fillStyle = '#2d1b14'
  ctx.fillRect(21, 87, 10, 12)
  ctx.fillStyle = '#d4692a'
  ctx.fillRect(21, 92, 9, 7)
  ctx.fillStyle = '#f08c38'
  ctx.fillRect(23 + sway, 89 + tallShift, 6, 9 - tallShift)
  ctx.fillStyle = '#f7db7c'
  ctx.fillRect(24, 91 + tallShift, 4, 6 - tallShift)
  ctx.fillStyle = '#f5ebd6'
  ctx.fillRect(25 + sway, 93, 2, 3)
  // Rising ember pip
  ctx.fillStyle = fireFrame % 2 === 0 ? '#f7db7c' : '#db5858'
  ctx.fillRect(23 + ((fireFrame * 2) % 6), 88 - (fireFrame % 2), 1, 1)

  // Soft hearth light shimmer on floorboards beside fireplace
  ctx.fillStyle = `rgba(240, 140, 56, ${(0.06 + (fireFrame % 2) * 0.03).toFixed(3)})`
  ctx.fillRect(34, 82, 16, 26)
  ctx.restore()
}
