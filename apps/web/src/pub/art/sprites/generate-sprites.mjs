import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

const SPRITES_DIR = import.meta.dirname
const PALETTE_PATH = path.resolve(SPRITES_DIR, '../palette.json')

const paletteList = JSON.parse(fs.readFileSync(PALETTE_PATH, 'utf8'))
const PALETTE_BY_HEX = new Map(paletteList.map((c) => [c.hex.toLowerCase(), c]))

function rgb(hex) {
  const c = PALETTE_BY_HEX.get(hex.toLowerCase())
  if (!c) throw new Error(`Colour ${hex} is not in palette.json`)
  return c
}

// Curated aliases strictly mapped to apps/web/src/pub/art/palette.json
const C = {
  O: '#1a1210', // Outline & eyes
  P0: '#1c1a2e', // Deepest indigo / black beanie / black tee
  P1: '#2c2745', // Dark indigo / jeans / shadow
  P2: '#4b3d69', // Purple cardigan shadow
  P3: '#786899', // Purple cardigan main
  B0: '#2d1b14', // Darkest brown
  B1: '#472a1d', // Dark brown
  B2: '#6b3e26', // Medium brown
  B3: '#8f5732', // Warm brown (apron/hair hi)
  B4: '#b87842', // Tan leather / bucket hat
  B5: '#d9a05b', // Light tan / hat highlight
  Y1: '#e8b84b', // Gold / beer / scarf stripe
  Y2: '#f7db7c', // Bright gold / beer highlight
  N1: '#d4692a', // Burnt orange (hoodie shade)
  N2: '#f08c38', // Bright orange (hoodie main)
  R0: '#4a1622', // Deep burgundy
  R1: '#752030', // Crimson shadow
  R2: '#a8323b', // Pub red (tie/kit/scarf)
  R3: '#db5858', // Bright red / blush / furious flush
  U0: '#1e2d47', // Deep navy
  U1: '#304c75', // Navy mid
  U2: '#567aa6', // Sky/steel blue
  G1: '#5c606e', // Dark slate grey
  G2: '#8e95a3', // Silver grey
  E0: '#22402b', // Dark forest green
  E1: '#3c6e47', // Olive green
  E2: '#6ea362', // Light olive green
  S0: '#6e4430', // Deep brown skin
  S1: '#ad7350', // Medium-deep skin
  S2: '#d9a079', // Medium-light skin
  S3: '#f2c9a5', // Fair warm skin
  W: '#f5ebd6', // Cream white / foam
}

// Verify every alias is in palette.json
for (const hex of Object.values(C)) rgb(hex)

// ---- Pure Node metadata-free PNG encoder (ONLY IHDR, IDAT, IEND) ----

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii')
  const lenBuf = Buffer.alloc(4)
  lenBuf.writeUInt32BE(data.length, 0)
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf])
}

export function encodeCleanPng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const stride = width * 4
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1)
    raw[rowStart] = 0
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride)
  }
  const compressed = zlib.deflateSync(raw, { level: 9 })
  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ])
}

// ---- 24 x 32 pixel grid drawing helper ----

const W = 24
const H = 32

function createGrid() {
  const g = Array.from({ length: H }, () => Array(W).fill(null))
  const P = (x, y, hex) => {
    if (x >= 0 && x < W && y >= 0 && y < H) g[y][x] = hex
  }
  const R = (x0, y0, x1, y1, hex) => {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) P(x, y, hex)
    }
  }
  const get = (x, y) => (x >= 0 && x < W && y >= 0 && y < H ? g[y][x] : null)
  return { g, P, R, get }
}

function addOutline(grid) {
  const { g, P } = grid
  const edges = []
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (g[y][x] !== null) continue
      const touches =
        (y > 0 && g[y - 1][x] !== null) ||
        (y < H - 1 && g[y + 1][x] !== null) ||
        (x > 0 && g[y][x - 1] !== null) ||
        (x < W - 1 && g[y][x + 1] !== null)
      if (touches) edges.push([x, y])
    }
  }
  for (const [x, y] of edges) P(x, y, C.O)
}

function gridToRgba(grid) {
  const buf = Buffer.alloc(W * H * 4)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const hex = grid.g[y][x]
      if (!hex) continue
      const col = rgb(hex)
      const o = (y * W + x) * 4
      buf[o] = col.r
      buf[o + 1] = col.g
      buf[o + 2] = col.b
      buf[o + 3] = 255
    }
  }
  return buf
}

// ---- Shared chunky Gungeon / Travellers Rest character primitives ----

function drawPint(grid, x, y) {
  // Crisp frothy pint glass anchored at top-left (x, y), 5x7 inner + 1px dark rim
  const { P, R } = grid
  // Dark outer glass outline so it separates cleanly from body/arm
  R(x - 1, y - 1, x + 4, y + 6, C.O)
  // Creamy beer foam cap
  R(x, y, x + 3, y + 1, C.W)
  P(x + 1, y - 1, C.W)
  P(x + 2, y - 1, C.W)
  // Golden amber beer body
  R(x, y + 2, x + 3, y + 5, C.Y1)
  // Bright glass highlight strip on left
  P(x + 1, y + 2, C.Y2)
  P(x + 1, y + 3, C.Y2)
  P(x + 1, y + 4, C.Y2)
  // Deeper beer shade on right
  P(x + 3, y + 3, C.B4)
  P(x + 3, y + 4, C.B4)
  P(x + 3, y + 5, C.B4)
  // Glass base
  R(x, y + 5, x + 3, y + 5, C.B5)
  P(x + 3, y + 5, C.B4)
}

function drawHeadBase(grid, skin, shade, mood) {
  const { P, R } = grid
  const faceMain = mood === 'furious' ? C.R3 : skin
  const faceShade = mood === 'furious' ? C.R2 : shade

  // Rounded chunky head: x 7..16, y 6..13
  R(7, 6, 16, 13, faceMain)
  // Round corners
  P(7, 6, null)
  P(16, 6, null)
  P(7, 13, null)
  P(16, 13, null)
  // Subtle lower cheek & jaw shading (top-down 45 deg lighting from above)
  R(8, 13, 15, 13, faceShade)
  P(7, 12, faceShade)
  P(16, 12, faceShade)
  // Cute ears
  P(6, 9, faceMain)
  P(6, 10, faceShade)
  P(17, 9, faceMain)
  P(17, 10, faceShade)
  // Chin separator line
  R(8, 14, 15, 14, C.O)
}

function drawFaceExpression(grid, mood, opts = {}) {
  const { P, R } = grid
  const hasBeard = opts.beard || false
  const hasGlasses = opts.glasses || false
  const hasMoustache = opts.moustache || false
  const lidColor = opts.skin || C.S2
  const eyeColor = C.O
  const mouthDark = C.B0

  // Eyes: chunky 1x2 vertical eyes at x=9 and x=14, y=9..10
  P(9, 9, eyeColor)
  P(9, 10, eyeColor)
  P(14, 9, eyeColor)
  P(14, 10, eyeColor)

  if (mood === 'neutral') {
    if (hasMoustache) {
      // Friendly slight grin tucked under moustache
      P(11, 12, C.R2)
      P(12, 12, C.R2)
    } else if (hasBeard) {
      P(11, 12, C.R1)
      P(12, 12, C.R1)
    } else {
      // Friendly subtle smile
      P(11, 12, mouthDark)
      P(12, 12, mouthDark)
    }
  } else if (mood === 'happy') {
    // Cheerful rosy cheeks
    P(8, 11, C.R3)
    P(15, 11, C.R3)
    // Bright happy eyes
    P(9, 9, C.O)
    P(9, 10, C.O)
    P(14, 9, C.O)
    P(14, 10, C.O)
    // Big happy grin
    P(10, 11, mouthDark)
    P(13, 11, mouthDark)
    R(11, 12, 12, 12, C.W)
    P(10, 12, mouthDark)
    P(13, 12, mouthDark)
  } else if (mood === 'impatient') {
    // Unimpressed half-lidded squint + angled furrowed brows
    P(8, 8, C.O)
    P(9, 8, C.O)
    P(10, 8, C.B1)
    P(15, 8, C.O)
    P(14, 8, C.O)
    P(13, 8, C.B1)
    // Squinted eyes (clear 1px eyelid below brow, shifted side-glance)
    P(9, 9, lidColor)
    P(14, 9, lidColor)
    P(9, 10, eyeColor)
    P(10, 10, eyeColor)
    P(14, 10, eyeColor)
    P(15, 10, eyeColor)
    // Tight flat frown
    R(10, 12, 13, 12, mouthDark)
    P(10, 13, mouthDark)
  } else if (mood === 'furious') {
    // Sharp V angry eyebrows
    P(8, 7, C.O)
    P(9, 8, C.O)
    P(10, 8, C.O)
    P(15, 7, C.O)
    P(14, 8, C.O)
    P(13, 8, C.O)
    // Intense eyes
    P(9, 9, C.O)
    P(9, 10, C.O)
    P(14, 9, C.O)
    P(14, 10, C.O)
    // Red blush intensification
    P(8, 11, C.R2)
    P(15, 11, C.R2)
    // Shouting downturned mouth
    R(10, 11, 13, 11, C.O)
    P(10, 12, C.O)
    P(13, 12, C.O)
    R(11, 12, 12, 12, C.R0)
  }

  if (hasMoustache) {
    // Warm classic handlebar/pub landlord moustache
    R(10, 11, 13, 11, C.B2)
    P(9, 11, C.B3)
    P(14, 11, C.B3)
    if (mood === 'happy') {
      R(11, 12, 12, 12, C.W)
    }
  }

  if (hasGlasses) {
    // Compact round frames (y 8..10) so smile & rosy cheeks stay clean at y 11..12
    P(8, 8, C.G1)
    P(9, 8, C.G2)
    P(10, 8, C.G1)
    P(8, 9, C.W) // specular lens glint
    P(8, 10, C.G1)
    P(10, 9, C.G1)
    P(10, 10, C.G1)
    // Bridge
    R(11, 9, 12, 9, C.G1)
    // Right lens
    P(13, 8, C.G1)
    P(14, 8, C.G2)
    P(15, 8, C.G1)
    P(13, 9, C.W)
    P(13, 10, C.G1)
    P(15, 9, C.G1)
    P(15, 10, C.G1)
    // Keep eyes crisp inside glasses
    if (mood === 'impatient') {
      P(9, 10, C.O)
      P(14, 10, C.O)
    } else {
      P(9, 9, C.O)
      P(9, 10, C.O)
      P(14, 9, C.O)
      P(14, 10, C.O)
    }
  }
}

function drawLegsAndBoots(grid, trouserMain, trouserShade, bootMain, bootHi, bootShade, mood, isSkirt = false) {
  const { P, R } = grid
  if (isSkirt) {
    R(7, 24, 16, 27, trouserMain)
    R(7, 27, 16, 27, trouserShade)
    P(7, 25, trouserShade)
    P(16, 25, trouserShade)
    P(11, 25, trouserShade)
    P(12, 26, trouserShade)
  } else {
    // Left & right legs
    R(7, 24, 16, 25, trouserMain)
    R(7, 26, 10, 27, trouserMain)
    R(13, 26, 16, 27, trouserMain)
    // Inner leg shadow & dark separation
    R(11, 26, 12, 27, C.O)
    P(7, 26, trouserShade)
    P(16, 26, trouserShade)
    P(10, 27, trouserShade)
    P(13, 27, trouserShade)
  }

  // Boots/shoes (impatient shifts right foot slightly forward/up as a foot tap)
  const rightFootY = mood === 'impatient' ? 28 : 29
  // Left boot
  R(7, 28, 10, 30, bootMain)
  R(8, 29, 9, 29, bootHi)
  R(7, 30, 10, 30, bootShade)
  // Right boot
  R(13, rightFootY - 1, 16, rightFootY + 1, bootMain)
  R(14, rightFootY, 15, rightFootY, bootHi)
  R(13, rightFootY + 1, 16, rightFootY + 1, bootShade)
}

function drawArms(grid, sleeveMain, sleeveShade, skin, shade, mood, opts = {}) {
  const { P, R } = grid
  const cuff = opts.cuff || null
  const bulk = opts.bulk ? 1 : 0 // oversized hoodie sleeves

  if (mood === 'impatient') {
    // Arms crossed across torso!
    R(6 - bulk, 16, 7, 21, sleeveMain)
    R(16, 16, 17 + bulk, 21, sleeveMain)
    P(6 - bulk, 20, sleeveShade)
    P(17 + bulk, 20, sleeveShade)
    // Crossed forearms across chest
    R(7, 19, 16, 21, sleeveMain)
    R(7, 21, 16, 21, sleeveShade)
    R(8, 19, 15, 19, C.O) // subtle dark crease above folded arms
    // Tucked hands peeking out
    P(8, 20, skin)
    P(15, 20, skin)
    return
  }

  if (mood === 'furious') {
    // Clenched fists raised slightly at sides
    R(5 - bulk, 16, 6, 21, sleeveMain)
    R(17, 16, 18 + bulk, 21, sleeveMain)
    P(5 - bulk, 20, sleeveShade)
    P(18 + bulk, 20, sleeveShade)
    // Raised clenched fists
    R(4, 19, 5, 21, skin)
    P(4, 21, shade)
    R(18, 19, 19, 21, skin)
    P(19, 21, shade)
    return
  }

  // Left arm relaxed at side
  R(5 - bulk, 16, 6, 21, sleeveMain)
  P(5 - bulk, 21, cuff || sleeveShade)
  P(6, 21, cuff || sleeveShade)
  P(5, 22, skin)
  P(6, 22, shade)

  if (mood === 'happy' || opts.holdPint) {
    // Right arm raised cheerfully holding a frothy pint glass tucked nicely in hand
    R(17, 16, 18 + bulk, 20, sleeveMain)
    P(17, 20, cuff || sleeveShade)
    drawPint(grid, 18, 14)
    // Hand fingers gripping side of glass
    P(17, 18, skin)
    P(17, 19, skin)
    P(18, 19, shade)
  } else {
    // Right arm relaxed at side
    R(17, 16, 18 + bulk, 21, sleeveMain)
    P(17, 21, cuff || sleeveShade)
    P(18 + bulk, 21, cuff || sleeveShade)
    P(17, 22, shade)
    P(18, 22, skin)
  }

  // Subtle 1px torso-sleeve shadow seam for crisp 3/4 depth
  if (mood !== 'impatient') {
    R(7, 17, 7, 21, sleeveShade)
    R(16, 17, 16, 21, sleeveShade)
  }
}

// ---- Individual Character Builders ----

function buildRegular(mood) {
  const grid = createGrid()
  const { P, R } = grid

  // Torso: Navy blue jumper + checked shirt collar
  R(7, 15, 16, 23, C.U1)
  R(7, 15, 16, 16, C.U2) // top shoulder highlight
  R(7, 22, 16, 23, C.U0) // ribbed jumper hem
  P(7, 17, C.U0)
  P(16, 17, C.U0)
  // Checked collar peeking out
  R(10, 15, 13, 16, C.W)
  P(11, 15, C.U2)
  P(12, 16, C.U2)

  drawLegsAndBoots(grid, C.P1, C.P0, C.B2, C.B3, C.B1, mood)
  drawArms(grid, C.U1, C.U0, C.S3, C.S2, mood, { cuff: C.U0 })

  // Head
  drawHeadBase(grid, C.S3, C.S2, mood)

  // Messy brown hair (3/4 top crown visible)
  R(7, 3, 16, 6, C.B2)
  R(8, 2, 15, 3, C.B3) // bright crown highlight
  P(9, 2, C.B2)
  P(13, 2, C.B2)
  P(6, 5, C.B1)
  P(6, 6, C.B1)
  P(6, 7, C.B1)
  P(17, 5, C.B1)
  P(17, 6, C.B1)
  P(17, 7, C.B1)
  // Messy fringe tufts over forehead
  P(8, 6, C.B1)
  P(10, 7, C.B2)
  P(11, 6, C.B3)
  P(14, 7, C.B2)
  P(15, 6, C.B1)

  // Short scruffy beard along jaw & chin
  R(7, 11, 8, 12, C.B2)
  R(15, 11, 16, 12, C.B2)
  R(8, 13, 15, 13, C.B1)
  R(9, 12, 14, 12, C.B2)

  drawFaceExpression(grid, mood, { beard: true, skin: C.S3 })
  addOutline(grid)
  return grid
}

function buildOffice(mood) {
  const grid = createGrid()
  const { P, R } = grid

  // Grey suit jacket
  R(7, 15, 16, 23, C.G1)
  R(7, 15, 9, 16, C.G2) // left lapel/shoulder highlight
  R(14, 15, 16, 16, C.G2) // right lapel/shoulder highlight
  R(7, 22, 16, 23, C.P1) // jacket shadow hem
  // Crisp narrow white dress shirt V front (x 10..13 at collar, x 11..12 below)
  R(10, 15, 13, 16, C.W)
  R(11, 17, 12, 20, C.W)
  // Loosened red tie (clearly red, slightly askew)
  P(11, 15, C.R2)
  P(12, 16, C.R3)
  P(12, 17, C.R2)
  P(12, 18, C.R2)
  P(13, 19, C.R3)
  P(13, 20, C.R1)
  // Blue lanyard separated cleanly on left lapel with small ID pass
  P(9, 15, C.U2)
  P(8, 16, C.U2)
  P(8, 17, C.U2)
  P(8, 18, C.U1)
  R(8, 19, 9, 20, C.U2)
  P(9, 20, C.W)

  drawLegsAndBoots(grid, C.G1, C.P1, C.P0, C.G1, C.O, mood)
  drawArms(grid, C.G1, C.P1, C.S2, C.S1, mood, { cuff: C.W })

  // Head
  drawHeadBase(grid, C.S2, C.S1, mood)

  // Neat side-parted dark hair
  R(7, 3, 16, 6, C.B0)
  R(8, 2, 15, 3, C.B1)
  R(9, 3, 13, 4, C.B1)
  P(14, 3, C.B0) // side part
  R(6, 5, 6, 8, C.B0)
  R(17, 5, 17, 8, C.B0)
  R(8, 6, 14, 6, C.B0)

  drawFaceExpression(grid, mood, { skin: C.S2 })
  addOutline(grid)
  return grid
}

function buildStudent(mood) {
  const grid = createGrid()
  const { P, R } = grid

  // Oversized cosy orange hoodie (wider chunky silhouette)
  R(6, 15, 17, 23, C.N2)
  R(7, 15, 16, 16, C.N1) // bunched hood collar
  R(8, 15, 15, 15, C.N2)
  R(6, 22, 17, 23, C.N1) // ribbed hoodie hem
  // Front kangaroo pocket
  R(9, 20, 14, 22, C.N1)
  P(8, 21, C.B2)
  P(15, 21, C.B2)
  // Cream hoodie drawstrings
  P(10, 16, C.W)
  P(10, 17, C.W)
  P(10, 18, C.W)
  P(13, 16, C.W)
  P(13, 17, C.W)
  P(13, 18, C.W)

  drawLegsAndBoots(grid, C.P0, C.P1, C.P1, C.W, C.G1, mood)
  drawArms(grid, C.N2, C.N1, C.S1, C.S0, mood, { cuff: C.N1, bulk: true })

  // Head
  drawHeadBase(grid, C.S1, C.S0, mood)

  // Dark hair peeking under beanie at sides
  P(6, 7, C.P0)
  P(6, 8, C.P0)
  P(17, 7, C.P0)
  P(17, 8, C.P0)

  // Tall ribbed black knit beanie
  R(8, 1, 15, 2, C.P1)
  R(7, 2, 16, 5, C.P0)
  R(8, 2, 14, 3, C.P1) // knit crown highlight
  // Ribbed fold-up cuff
  R(6, 5, 17, 6, C.P1)
  for (let x = 7; x <= 16; x += 2) P(x, 5, C.G1)
  R(7, 6, 16, 6, C.P0)

  drawFaceExpression(grid, mood, { skin: C.S1 })
  addOutline(grid)
  return grid
}

function buildOlderWoman(mood) {
  const grid = createGrid()
  const { P, R } = grid

  // Cosy purple cardigan over cream blouse
  R(7, 15, 16, 23, C.P3)
  R(7, 22, 16, 23, C.P2)
  P(7, 16, C.P2)
  P(16, 16, C.P2)
  // Cream blouse centre strip
  R(10, 15, 13, 22, C.W)
  // Cardigan buttons & gold necklace/brooch
  P(11, 16, C.Y1)
  P(12, 16, C.Y2)
  P(10, 18, C.P2)
  P(10, 20, C.P2)
  P(13, 18, C.P2)
  P(13, 20, C.P2)

  // Burgundy skirt + neat shoes
  drawLegsAndBoots(grid, C.R1, C.R0, C.B0, C.B2, C.O, mood, true)
  drawArms(grid, C.P3, C.P2, C.S3, C.S2, mood, { cuff: C.P2 })

  // Head
  drawHeadBase(grid, C.S3, C.S2, mood)

  // Fluffy silver-grey bob framing cheeks
  R(7, 3, 16, 6, C.G2)
  R(8, 2, 15, 3, C.W) // bright silver hair sheen
  R(9, 4, 14, 4, C.W)
  // Rounded bob sides hugging down to chin
  R(5, 6, 6, 12, C.G2)
  R(17, 6, 18, 12, C.G2)
  P(5, 11, C.G1)
  P(6, 12, C.G1)
  P(18, 11, C.G1)
  P(17, 12, C.G1)
  P(6, 13, C.G1)
  P(17, 13, C.G1)
  // Soft fringe
  R(7, 6, 16, 6, C.G1)
  R(8, 5, 15, 5, C.G2)

  drawFaceExpression(grid, mood, { glasses: true, skin: C.S3 })
  addOutline(grid)
  return grid
}

function buildTourist(mood) {
  const grid = createGrid()
  const { P, R } = grid

  // Big tan/brown backpack peeking behind both shoulders!
  R(4, 14, 6, 22, C.B3)
  R(4, 14, 5, 16, C.B4)
  R(17, 14, 19, 22, C.B3)
  R(18, 14, 19, 16, C.B4)
  P(4, 21, C.B2)
  P(19, 21, C.B2)

  // Olive green tourist shirt
  R(7, 15, 16, 23, C.E1)
  R(7, 15, 16, 16, C.E2)
  R(7, 22, 16, 23, C.E0)
  // Backpack straps over shoulders
  R(8, 15, 8, 22, C.B2)
  R(15, 15, 15, 22, C.B2)
  P(8, 16, C.B4)
  P(15, 16, C.B4)

  // Camera strap & camera hanging on chest
  P(10, 15, C.P0)
  P(13, 15, C.P0)
  P(10, 16, C.P0)
  P(13, 16, C.P0)
  P(11, 17, C.P0)
  P(12, 17, C.P0)
  R(9, 18, 14, 20, C.P0) // camera body
  R(10, 18, 13, 18, C.G1) // camera top plate
  P(11, 19, C.G2) // lens ring
  P(12, 19, C.W) // lens reflection!

  // Khaki shorts/trousers + brown hiking boots
  drawLegsAndBoots(grid, C.B4, C.B3, C.B1, C.B3, C.B0, mood)
  drawArms(grid, C.E1, C.E0, C.S3, C.S2, mood, { cuff: C.E2 })

  // Head
  drawHeadBase(grid, C.S3, C.S2, mood)

  // Iconic wide khaki bucket hat
  R(8, 2, 15, 4, C.B4)
  R(9, 2, 14, 3, C.B5) // sunny hat crown highlight
  R(7, 4, 16, 4, C.B2) // hat band
  R(5, 5, 18, 6, C.B4) // wide sloped brim
  R(6, 5, 17, 5, C.B5)
  R(5, 6, 18, 6, C.B3)

  drawFaceExpression(grid, mood, { skin: C.S3 })
  addOutline(grid)
  return grid
}

function buildFootballFan(mood) {
  const grid = createGrid()
  const { P, R } = grid

  // Red & white striped football team shirt
  for (let x = 7; x <= 16; x++) {
    const col = x % 2 === 0 ? C.R2 : C.W
    const shadeCol = x % 2 === 0 ? C.R1 : C.G2
    R(x, 15, x, 22, col)
    P(x, 23, shadeCol)
  }

  // Jeans & sporty trainers
  drawLegsAndBoots(grid, C.U0, C.P0, C.W, C.R2, C.G1, mood)
  drawArms(grid, C.R2, C.R1, C.S0, C.B0, mood, { cuff: C.W })

  // Chunky red & gold striped supporter scarf round neck + hanging tail!
  R(7, 14, 16, 16, C.R2)
  for (let x = 7; x <= 16; x += 2) {
    P(x, 14, C.Y1)
    P(x, 15, C.Y1)
    P(x, 16, C.B4)
  }
  // Hanging scarf end down right-centre of chest (unless arms are crossed over it, keep short)
  const tailEnd = mood === 'impatient' ? 19 : 22
  for (let y = 17; y <= tailEnd; y++) {
    const col = y % 2 === 0 ? C.Y1 : C.R2
    R(12, y, 14, y, col)
  }
  if (tailEnd === 22) {
    P(12, 22, C.Y2)
    P(14, 22, C.Y2)
  }

  // Head
  drawHeadBase(grid, C.S0, C.B0, mood)

  // Short buzz/fade espresso hair (distinct lower crown so it never reads as a beanie)
  R(7, 4, 16, 6, C.B0)
  R(8, 3, 15, 4, C.B1)
  P(9, 3, C.B0)
  P(12, 3, C.B0)
  P(14, 3, C.B0)
  P(7, 6, C.B0)
  P(16, 6, C.B0)

  drawFaceExpression(grid, mood, { skin: C.S0 })
  addOutline(grid)
  return grid
}

function buildBartender(pouring = false) {
  const grid = createGrid()
  const { P, R } = grid

  // Fitted black t-shirt
  R(7, 15, 16, 23, C.P0)
  R(7, 15, 16, 16, C.P1)
  // Neckline
  R(10, 15, 13, 15, C.S2)

  // Long warm brown pub apron covering chest down past waist
  R(8, 17, 15, 27, C.B3)
  R(9, 17, 14, 18, C.B4) // chest bib highlight
  R(8, 26, 15, 27, C.B2) // lower apron hem
  // Apron straps up to neck
  P(9, 15, C.B2)
  P(9, 16, C.B3)
  P(14, 15, C.B2)
  P(14, 16, C.B3)
  // Brass buckle + waist tie
  P(9, 17, C.Y1)
  P(14, 17, C.Y1)
  R(7, 21, 16, 21, C.B2)
  // Apron front pocket + folded white pub cloth tucked on left hip
  R(10, 22, 14, 24, C.B2)
  R(11, 23, 13, 24, C.B3)
  R(8, 21, 9, 23, C.W)
  P(8, 23, C.G2)

  // Trousers & boots (visible below apron hem)
  R(7, 27, 10, 28, C.P0)
  R(13, 27, 16, 28, C.P0)
  R(7, 29, 10, 30, C.B0)
  R(8, 29, 9, 29, C.B1)
  R(13, 29, 16, 30, C.B0)
  R(14, 29, 15, 29, C.B1)

  // Rolled black tee sleeves + muscular forearms
  R(5, 16, 6, 18, C.P1)
  P(5, 18, C.P0)
  R(5, 19, 6, 22, C.S3)
  P(6, 21, C.S2)

  if (pouring) {
    R(17, 16, 18, 18, C.P1)
    drawPint(grid, 18, 13)
    P(17, 17, C.S3)
    P(17, 18, C.S3)
    P(18, 18, C.S2)
  } else {
    R(17, 16, 18, 18, C.P1)
    P(18, 18, C.P0)
    R(17, 19, 18, 22, C.S3)
    P(17, 21, C.S2)
  }

  // Head
  drawHeadBase(grid, C.S3, C.S2, pouring ? 'happy' : 'neutral')

  // Tidy warm-brown quiff hair
  R(7, 3, 16, 6, C.B2)
  R(8, 2, 15, 3, C.B3)
  R(10, 2, 14, 2, C.B4) // swept quiff shine
  P(6, 5, C.B1)
  P(6, 6, C.B1)
  P(6, 7, C.B1)
  P(17, 5, C.B1)
  P(17, 6, C.B1)
  P(17, 7, C.B1)

  drawFaceExpression(grid, pouring ? 'happy' : 'neutral', { moustache: true })
  addOutline(grid)
  return grid
}

// ---- Generate all sprite PNGs ----

const ARCHETYPES = [
  ['regular', buildRegular],
  ['office', buildOffice],
  ['student', buildStudent],
  ['older-woman', buildOlderWoman],
  ['tourist', buildTourist],
  ['football-fan', buildFootballFan],
]

const MOODS = ['neutral', 'impatient', 'furious', 'happy']

const written = []

for (const [name, builder] of ARCHETYPES) {
  for (const mood of MOODS) {
    const grid = builder(mood)
    const fileName = mood === 'neutral' ? `${name}.png` : `${name}-${mood}.png`
    const outPath = path.join(SPRITES_DIR, fileName)
    fs.writeFileSync(outPath, encodeCleanPng(W, H, gridToRgba(grid)))
    written.push(outPath)
  }
}

// Bartender idle + pouring
for (const [fileName, pouring] of [
  ['bartender.png', false],
  ['bartender-pouring.png', true],
]) {
  const grid = buildBartender(pouring)
  const outPath = path.join(SPRITES_DIR, fileName)
  fs.writeFileSync(outPath, encodeCleanPng(W, H, gridToRgba(grid)))
  written.push(outPath)
}

console.log(`Generated ${written.length} clean 24x32 PNG sprites in ${SPRITES_DIR}`)
