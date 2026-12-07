#!/usr/bin/env node
/**
 * Pure Node.js pixel-art quantizer & metadata-free PNG encoder for Day 26 Pub.
 *
 * Writes PNG files with ONLY IHDR, IDAT, and IEND chunks (zero EXIF/text metadata).
 *
 * Usage:
 *   node quantize.mjs background <in> [out.png] [palette.json]
 *   node quantize.mjs sprite <in> <out.png> [--height 32] [--palette <palette.json>]
 *   node quantize.mjs verify <file.png> [file2.png ...]
 */

import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ART_DIR = path.resolve(__dirname, '..')
const DEFAULT_BG_OUT = path.join(ART_DIR, 'pub-background.png')
const DEFAULT_PALETTE_OUT = path.join(ART_DIR, 'palette.json')

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

// --- CRC32 for PNG chunks ---
const CRC_TABLE = new Uint32Array(256)
for (let n = 0; n < 256; n++) {
  let c = n
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  }
  CRC_TABLE[n] = c >>> 0
}

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii')
  const lenBuf = Buffer.alloc(4)
  lenBuf.writeUInt32BE(data.length, 0)
  const crcInput = Buffer.concat([typeBuf, data])
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(crcInput), 0)
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf])
}

/**
 * Encodes RGBA Uint8Array into a strictly clean PNG containing ONLY IHDR, IDAT, IEND.
 */
export function encodeCleanPng(width, height, rgba) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  ihdr[10] = 0 // compression
  ihdr[11] = 0 // filter
  ihdr[12] = 0 // interlace

  const stride = width * 4
  const raw = Buffer.alloc(height * (1 + stride))
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + stride)
    raw[rowStart] = 0 // filter: None
    const srcStart = y * stride
    for (let i = 0; i < stride; i++) {
      raw[rowStart + 1 + i] = rgba[srcStart + i]
    }
  }

  const compressed = zlib.deflateSync(raw, { level: 9 })
  return Buffer.concat([
    PNG_SIG,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ])
}

function paethPredictor(a, b, c) {
  const p = a + b - c
  const pa = Math.abs(p - a)
  const pb = Math.abs(p - b)
  const pc = Math.abs(p - c)
  if (pa <= pb && pa <= pc) return a
  if (pb <= pc) return b
  return c
}

export function listPngChunks(buf) {
  if (buf.length < 8 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error('Not a valid PNG file')
  }
  const chunks = []
  let offset = 8
  while (offset + 8 <= buf.length) {
    const length = buf.readUInt32BE(offset)
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii')
    const data = buf.subarray(offset + 8, offset + 8 + length)
    chunks.push({ type, length, data })
    offset += 12 + length
  }
  return chunks
}

function decodePngBuffer(buf) {
  const chunks = listPngChunks(buf)
  let width = 0
  let height = 0
  let bitDepth = 0
  let colorType = 0
  let interlace = 0
  let palette = null
  let trns = null
  const idats = []

  for (const ch of chunks) {
    if (ch.type === 'IHDR') {
      width = ch.data.readUInt32BE(0)
      height = ch.data.readUInt32BE(4)
      bitDepth = ch.data[8]
      colorType = ch.data[9]
      interlace = ch.data[12]
    } else if (ch.type === 'PLTE') {
      palette = ch.data
    } else if (ch.type === 'tRNS') {
      trns = ch.data
    } else if (ch.type === 'IDAT') {
      idats.push(ch.data)
    }
  }

  if (bitDepth !== 8 || interlace !== 0) {
    throw new Error(`Unsupported PNG format (bitDepth=${bitDepth}, interlace=${interlace})`)
  }

  const channelsByType = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }
  const bpp = channelsByType[colorType]
  if (!bpp) {
    throw new Error(`Unsupported PNG colorType=${colorType}`)
  }

  const inflated = zlib.inflateSync(Buffer.concat(idats))
  const stride = width * bpp
  const recon = new Uint8Array(height * stride)

  let inPos = 0
  for (let y = 0; y < height; y++) {
    const filter = inflated[inPos++]
    const rowOff = y * stride
    const prevRowOff = (y - 1) * stride
    for (let x = 0; x < stride; x++) {
      const rawByte = inflated[inPos++]
      const a = x >= bpp ? recon[rowOff + x - bpp] : 0
      const b = y > 0 ? recon[prevRowOff + x] : 0
      const c = y > 0 && x >= bpp ? recon[prevRowOff + x - bpp] : 0
      let val = rawByte
      if (filter === 1) val = (rawByte + a) & 0xff
      else if (filter === 2) val = (rawByte + b) & 0xff
      else if (filter === 3) val = (rawByte + ((a + b) >> 1)) & 0xff
      else if (filter === 4) val = (rawByte + paethPredictor(a, b, c)) & 0xff
      else if (filter !== 0) throw new Error(`Unknown PNG filter ${filter}`)
      recon[rowOff + x] = val
    }
  }

  const rgba = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dst = (y * width + x) * 4
      const src = y * stride + x * bpp
      if (colorType === 6) {
        rgba[dst] = recon[src]
        rgba[dst + 1] = recon[src + 1]
        rgba[dst + 2] = recon[src + 2]
        rgba[dst + 3] = recon[src + 3]
      } else if (colorType === 2) {
        rgba[dst] = recon[src]
        rgba[dst + 1] = recon[src + 1]
        rgba[dst + 2] = recon[src + 2]
        rgba[dst + 3] = 255
      } else if (colorType === 3) {
        const idx = recon[src]
        rgba[dst] = palette[idx * 3]
        rgba[dst + 1] = palette[idx * 3 + 1]
        rgba[dst + 2] = palette[idx * 3 + 2]
        rgba[dst + 3] = trns && idx < trns.length ? trns[idx] : 255
      } else if (colorType === 0) {
        const g = recon[src]
        rgba[dst] = g
        rgba[dst + 1] = g
        rgba[dst + 2] = g
        rgba[dst + 3] = 255
      } else if (colorType === 4) {
        const g = recon[src]
        rgba[dst] = g
        rgba[dst + 1] = g
        rgba[dst + 2] = g
        rgba[dst + 3] = recon[src + 1]
      }
    }
  }

  return { width, height, rgba }
}

/**
 * Loads any image (PNG, JPEG, WebP, etc.) as 8-bit RGBA, converting via macOS sips if needed.
 */
export function loadImageRgba(filePath) {
  const buf = fs.readFileSync(filePath)
  const isPng = buf.length >= 8 && buf.subarray(0, 8).equals(PNG_SIG)
  if (isPng) {
    try {
      return decodePngBuffer(buf)
    } catch {
      // Fall through to sips conversion (e.g. 16-bit or interlaced PNG)
    }
  }

  const tmpPath = `/tmp/quantize-sips-${process.pid}-${Date.now()}.png`
  try {
    execFileSync('/usr/bin/sips', ['-s', 'format', 'png', filePath, '--out', tmpPath], {
      stdio: 'pipe',
    })
    const converted = fs.readFileSync(tmpPath)
    return decodePngBuffer(converted)
  } finally {
    if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath)
  }
}

// --- Colour utilities ---
function toHex(r, g, b) {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
  )
}

function hexToRgb(hex) {
  const clean = hex.replace('#', '')
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
    hex: '#' + clean.toLowerCase(),
  }
}

/**
 * Redmean perceptual RGB distance squared (fast and accurate for pixel art).
 */
function colorDistSq(r1, g1, b1, r2, g2, b2) {
  const rmean = (r1 + r2) * 0.5
  const dr = r1 - r2
  const dg = g1 - g2
  const db = b1 - b2
  return ((2 + rmean / 256) * dr * dr) + (4 * dg * dg) + ((2 + (255 - rmean) / 256) * db * db)
}

function rgbToHsv(r, g, b) {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const d = max - min
  let h = 0
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6
    else if (max === gn) h = (bn - rn) / d + 2
    else h = (rn - gn) / d + 4
    h *= 60
    if (h < 0) h += 360
  }
  const s = max === 0 ? 0 : d / max
  return { h, s, v: max }
}

// --- Nearest-neighbour resize (with optional center-crop to target aspect ratio) ---
function resizeNearest(img, targetW, targetH, cropToAspect = false) {
  let sx0 = 0
  let sy0 = 0
  let sw = img.width
  let sh = img.height

  if (cropToAspect) {
    const srcAspect = img.width / img.height
    const dstAspect = targetW / targetH
    if (srcAspect > dstAspect + 0.005) {
      sw = Math.round(img.height * dstAspect)
      sx0 = Math.floor((img.width - sw) / 2)
    } else if (srcAspect < dstAspect - 0.005) {
      sh = Math.round(img.width / dstAspect)
      sy0 = Math.floor((img.height - sh) / 2)
    }
  }

  const out = new Uint8Array(targetW * targetH * 4)
  for (let y = 0; y < targetH; y++) {
    const sy = Math.min(img.height - 1, sy0 + Math.floor(((y + 0.5) * sh) / targetH))
    for (let x = 0; x < targetW; x++) {
      const sx = Math.min(img.width - 1, sx0 + Math.floor(((x + 0.5) * sw) / targetW))
      const srcIdx = (sy * img.width + sx) * 4
      const dstIdx = (y * targetW + x) * 4
      out[dstIdx] = img.rgba[srcIdx]
      out[dstIdx + 1] = img.rgba[srcIdx + 1]
      out[dstIdx + 2] = img.rgba[srcIdx + 2]
      out[dstIdx + 3] = img.rgba[srcIdx + 3]
    }
  }
  return { width: targetW, height: targetH, rgba: out }
}

// --- Deterministic PRNG for reproducible k-means++ ---
function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Cohesive anchor colours guaranteed to exist (or be closely represented) in the 32-colour
 * world palette so character sprites (skin, navy jumper, jeans, red scarf, green bottle/coat,
 * beer foam, dark outline) blend naturally into the pub room.
 */
const WORLD_ANCHORS = [
  '#1a1210', // master hard dark outline
  '#f4e7ce', // cream / beer foam / shirt highlight
  '#e3b289', // light warm skin
  '#b57c56', // medium warm skin
  '#75472d', // deep warm skin / leather
  '#2c4366', // navy jumper / cool pub shadow accent
  '#5d7b9e', // slate denim / office shirt blue
  '#b83735', // football scarf / bright burgundy red
  '#3e6b46', // pub bottle green / jacket
]

function buildWorldPalette(img, targetCount = 32) {
  // Collect unique sampled pixels (stride 1 since 240x180 = 43200 pixels is very fast)
  const samples = []
  for (let i = 0; i < img.rgba.length; i += 4) {
    if (img.rgba[i + 3] < 128) continue
    samples.push([img.rgba[i], img.rgba[i + 1], img.rgba[i + 2]])
  }

  const anchors = WORLD_ANCHORS.map(hexToRgb)
  const kScene = Math.max(16, targetCount - anchors.length + 2)
  const rand = mulberry32(0x26b00b)

  // K-means++ initialization
  const centroids = []
  const first = samples[Math.floor(rand() * samples.length)]
  centroids.push([...first])

  const minDists = new Float64Array(samples.length).fill(Infinity)
  while (centroids.length < kScene) {
    const last = centroids[centroids.length - 1]
    let total = 0
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i]
      const d = colorDistSq(s[0], s[1], s[2], last[0], last[1], last[2])
      if (d < minDists[i]) minDists[i] = d
      total += minDists[i]
    }
    let pick = rand() * total
    let chosenIdx = 0
    for (let i = 0; i < samples.length; i++) {
      pick -= minDists[i]
      if (pick <= 0) {
        chosenIdx = i
        break
      }
    }
    centroids.push([...samples[chosenIdx]])
  }

  // Lloyd iterations
  for (let iter = 0; iter < 18; iter++) {
    const sumR = new Float64Array(kScene)
    const sumG = new Float64Array(kScene)
    const sumB = new Float64Array(kScene)
    const counts = new Uint32Array(kScene)

    for (let i = 0; i < samples.length; i++) {
      const [r, g, b] = samples[i]
      let best = 0
      let bestD = Infinity
      for (let c = 0; c < kScene; c++) {
        const d = colorDistSq(r, g, b, centroids[c][0], centroids[c][1], centroids[c][2])
        if (d < bestD) {
          bestD = d
          best = c
        }
      }
      sumR[best] += r
      sumG[best] += g
      sumB[best] += b
      counts[best]++
    }

    for (let c = 0; c < kScene; c++) {
      if (counts[c] > 0) {
        centroids[c][0] = Math.round(sumR[c] / counts[c])
        centroids[c][1] = Math.round(sumG[c] / counts[c])
        centroids[c][2] = Math.round(sumB[c] / counts[c])
      }
    }
  }

  // Start palette with mandatory anchors, then add distinct scene centroids
  const palette = anchors.map((c) => ({ ...c, locked: true }))
  const MIN_DIST_SQ = 26 * 26 * 4

  // Sort scene centroids by how far they are from existing palette so vibrant highlights survive
  const remaining = centroids.map(([r, g, b]) => ({ r, g, b, hex: toHex(r, g, b), locked: false }))
  while (palette.length < targetCount && remaining.length > 0) {
    let bestIdx = -1
    let bestMinDist = -1
    for (let i = 0; i < remaining.length; i++) {
      const cand = remaining[i]
      let minD = Infinity
      for (const p of palette) {
        const d = colorDistSq(cand.r, cand.g, cand.b, p.r, p.g, p.b)
        if (d < minD) minD = d
      }
      if (minD > bestMinDist) {
        bestMinDist = minD
        bestIdx = i
      }
    }
    if (bestIdx === -1) break
    const [picked] = remaining.splice(bestIdx, 1)
    if (bestMinDist >= MIN_DIST_SQ || palette.length < targetCount) {
      palette.push(picked)
    }
  }

  // Sort cleanly: #1a1210 first, then ascending luminance
  const [outline, ...rest] = palette
  rest.sort((a, b) => {
    const la = 0.299 * a.r + 0.587 * a.g + 0.114 * a.b
    const lb = 0.299 * b.r + 0.587 * b.g + 0.114 * b.b
    return la - lb
  })

  return [outline, ...rest].slice(0, targetCount).map(({ r, g, b }) => ({
    r,
    g,
    b,
    hex: toHex(r, g, b),
  }))
}

function quantizeToPalette(img, palette, preserveAlpha = false) {
  const out = new Uint8Array(img.rgba.length)
  for (let i = 0; i < img.rgba.length; i += 4) {
    const a = img.rgba[i + 3]
    if (preserveAlpha && a < 128) {
      out[i] = 0
      out[i + 1] = 0
      out[i + 2] = 0
      out[i + 3] = 0
      continue
    }
    const r = img.rgba[i]
    const g = img.rgba[i + 1]
    const b = img.rgba[i + 2]
    let best = palette[0]
    let bestD = Infinity
    for (let p = 0; p < palette.length; p++) {
      const c = palette[p]
      const d = colorDistSq(r, g, b, c.r, c.g, c.b)
      if (d < bestD) {
        bestD = d
        best = c
      }
    }
    out[i] = best.r
    out[i + 1] = best.g
    out[i + 2] = best.b
    out[i + 3] = 255
  }
  return { width: img.width, height: img.height, rgba: out }
}

// --- Sprite green-screen chroma-key + despill + trim ---
function isGreenScreenPixel(r, g, b, strict = false) {
  const maxRB = Math.max(r, b)
  const dominance = g - maxRB
  const { h, s, v } = rgbToHsv(r, g, b)
  const isGreenHue = h >= 72 && h <= 165

  if (strict) {
    return (g > 110 && dominance > 35) || (isGreenHue && s > 0.45 && v > 0.45 && dominance > 28)
  }
  return (
    (g > 75 && dominance > 20) ||
    (isGreenHue && s > 0.25 && v > 0.25 && dominance > 14)
  )
}

function stripGreenScreen(img) {
  const { width, height } = img
  const rgba = new Uint8Array(img.rgba)
  const transparent = new Uint8Array(width * height)

  const idxOf = (x, y) => y * width + x

  // 1. Border flood-fill for green-screen and existing transparency
  const queue = []
  const enqueueIfKey = (x, y) => {
    const idx = idxOf(x, y)
    if (transparent[idx]) return
    const p = idx * 4
    if (rgba[p + 3] < 128 || isGreenScreenPixel(rgba[p], rgba[p + 1], rgba[p + 2], false)) {
      transparent[idx] = 1
      queue.push(idx)
    }
  }

  for (let x = 0; x < width; x++) {
    enqueueIfKey(x, 0)
    enqueueIfKey(x, height - 1)
  }
  for (let y = 0; y < height; y++) {
    enqueueIfKey(0, y)
    enqueueIfKey(width - 1, y)
  }

  let head = 0
  while (head < queue.length) {
    const cur = queue[head++]
    const cx = cur % width
    const cy = (cur - cx) / width
    if (cx > 0) enqueueIfKey(cx - 1, cy)
    if (cx + 1 < width) enqueueIfKey(cx + 1, cy)
    if (cy > 0) enqueueIfKey(cx, cy - 1)
    if (cy + 1 < height) enqueueIfKey(cx, cy + 1)
  }

  // 2. Interior enclosed green holes (between legs, arms, handle loops)
  for (let i = 0; i < width * height; i++) {
    if (transparent[i]) continue
    const p = i * 4
    if (rgba[p + 3] < 128 || isGreenScreenPixel(rgba[p], rgba[p + 1], rgba[p + 2], true)) {
      transparent[i] = 1
    }
  }

  // 3. Erode 1px bright green anti-aliased halo touching transparency
  const haloRemove = []
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = idxOf(x, y)
      if (transparent[idx]) continue
      const touchesTrans =
        (x > 0 && transparent[idx - 1]) ||
        (x + 1 < width && transparent[idx + 1]) ||
        (y > 0 && transparent[idx - width]) ||
        (y + 1 < height && transparent[idx + width])
      if (!touchesTrans) continue
      const p = idx * 4
      const r = rgba[p]
      const g = rgba[p + 1]
      const b = rgba[p + 2]
      if (g > 80 && g - Math.max(r, b) > 14) {
        haloRemove.push(idx)
      }
    }
  }
  for (const idx of haloRemove) transparent[idx] = 1

  // 4. Apply transparency & despill remaining border pixels
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = idxOf(x, y)
      const p = idx * 4
      if (transparent[idx]) {
        rgba[p] = 0
        rgba[p + 1] = 0
        rgba[p + 2] = 0
        rgba[p + 3] = 0
        continue
      }
      const touchesTrans =
        (x > 0 && transparent[idx - 1]) ||
        (x + 1 < width && transparent[idx + 1]) ||
        (y > 0 && transparent[idx - width]) ||
        (y + 1 < height && transparent[idx + width])
      if (touchesTrans) {
        const maxRB = Math.max(rgba[p], rgba[p + 2])
        if (rgba[p + 1] > maxRB + 6) {
          rgba[p + 1] = maxRB + 4
        }
      }
    }
  }

  return { width, height, rgba }
}

function trimTransparent(img) {
  let minX = img.width
  let minY = img.height
  let maxX = -1
  let maxY = -1

  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      const a = img.rgba[(y * img.width + x) * 4 + 3]
      if (a >= 128) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    throw new Error('Sprite is completely transparent after chroma-key removal')
  }

  const w = maxX - minX + 1
  const h = maxY - minY + 1
  const rgba = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const src = ((minY + y) * img.width + (minX + x)) * 4
      const dst = (y * w + x) * 4
      rgba[dst] = img.rgba[src]
      rgba[dst + 1] = img.rgba[src + 1]
      rgba[dst + 2] = img.rgba[src + 2]
      rgba[dst + 3] = img.rgba[src + 3]
    }
  }
  return { width: w, height: h, rgba }
}

function ensureDir(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
}

// --- CLI Commands ---
function cmdBackground(args) {
  const inFile = args[0]
  if (!inFile) {
    console.error('Usage: node quantize.mjs background <in> [out.png] [palette.json]')
    process.exit(1)
  }
  const outPng = args[1] || DEFAULT_BG_OUT
  const outPalette = args[2] || DEFAULT_PALETTE_OUT

  const raw = loadImageRgba(inFile)
  const resized = resizeNearest(raw, 240, 180, true)
  const palette = buildWorldPalette(resized, 32)
  const quantized = quantizeToPalette(resized, palette, false)

  ensureDir(outPng)
  ensureDir(outPalette)
  fs.writeFileSync(outPng, encodeCleanPng(quantized.width, quantized.height, quantized.rgba))
  fs.writeFileSync(outPalette, JSON.stringify(palette, null, 2) + '\n')

  console.log(`Background: ${raw.width}x${raw.height} -> 240x180 (${palette.length} colours)`)
  console.log(`  PNG:     ${outPng}`)
  console.log(`  Palette: ${outPalette}`)
}

function cmdSprite(args) {
  let targetHeight = 32
  let palettePath = DEFAULT_PALETTE_OUT
  const positional = []

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--height' && args[i + 1]) {
      targetHeight = parseInt(args[++i], 10)
    } else if (args[i] === '--palette' && args[i + 1]) {
      palettePath = args[++i]
    } else {
      positional.push(args[i])
    }
  }

  const [inFile, outFile] = positional
  if (!inFile || !outFile) {
    console.error('Usage: node quantize.mjs sprite <in> <out.png> [--height 32] [--palette <path>]')
    process.exit(1)
  }

  const palette = JSON.parse(fs.readFileSync(palettePath, 'utf8'))
  const raw = loadImageRgba(inFile)
  const keyed = stripGreenScreen(raw)
  const trimmed = trimTransparent(keyed)
  const targetWidth = Math.max(1, Math.round((trimmed.width / trimmed.height) * targetHeight))
  const resized = resizeNearest(trimmed, targetWidth, targetHeight, false)
  const quantized = quantizeToPalette(resized, palette, true)

  ensureDir(outFile)
  fs.writeFileSync(outFile, encodeCleanPng(quantized.width, quantized.height, quantized.rgba))
  console.log(
    `Sprite: ${raw.width}x${raw.height} -> trim ${trimmed.width}x${trimmed.height} -> ${quantized.width}x${quantized.height} -> ${outFile}`,
  )
}

function cmdVerify(args) {
  if (args.length === 0) {
    console.error('Usage: node quantize.mjs verify <file.png> [...]')
    process.exit(1)
  }
  const allowed = new Set(['IHDR', 'IDAT', 'IEND'])
  let ok = true
  for (const file of args) {
    const buf = fs.readFileSync(file)
    const chunks = listPngChunks(buf)
    const types = chunks.map((c) => c.type)
    const bad = types.filter((t) => !allowed.has(t))
    const ihdr = chunks.find((c) => c.type === 'IHDR')
    const w = ihdr ? ihdr.data.readUInt32BE(0) : 0
    const h = ihdr ? ihdr.data.readUInt32BE(4) : 0
    if (bad.length > 0) {
      console.error(`FAIL ${file} (${w}x${h}): disallowed chunks [${bad.join(', ')}]`)
      ok = false
    } else {
      console.log(`OK   ${file} (${w}x${h}): chunks [${types.join(', ')}]`)
    }
  }
  if (!ok) process.exit(1)
}

/**
 * Handcrafted 240x180 Travellers Rest x Enter the Gungeon British pub interior
 * rendered strictly from apps/web/src/pub/art/palette.json.
 */
function cmdGenerateBg(args) {
  const outPng = args[0] || DEFAULT_BG_OUT
  const palettePath = args[1] || DEFAULT_PALETTE_OUT
  const palette = JSON.parse(fs.readFileSync(palettePath, 'utf8'))

  const byHex = new Map(palette.map((c) => [c.hex.toLowerCase(), c]))
  const col = (hex) => {
    const c = byHex.get(hex.toLowerCase())
    if (!c) throw new Error(`Colour ${hex} is not in ${palettePath}`)
    return c
  }

  // Named palette handles for readability
  const C = {
    ink: col('#1a1210'),
    indigo: col('#1c1a2e'),
    slatePurple: col('#2c2745'),
    plum: col('#4b3d69'),
    lavender: col('#786899'),
    walnut: col('#2d1b14'),
    mahogany: col('#472a1d'),
    oak: col('#6b3e26'),
    honey: col('#8f5732'),
    litHoney: col('#b87842'),
    amberWood: col('#d9a05b'),
    brass: col('#e8b84b'),
    lampCore: col('#f7db7c'),
    fireOrange: col('#d4692a'),
    brightAmber: col('#f08c38'),
    wineDark: col('#4a1622'),
    burgundy: col('#752030'),
    crimson: col('#a8323b'),
    coral: col('#db5858'),
    navyDark: col('#1e2d47'),
    navy: col('#304c75'),
    steelBlue: col('#567aa6'),
    charcoal: col('#5c606e'),
    coolGrey: col('#8e95a3'),
    greenDark: col('#22402b'),
    bottleGreen: col('#3c6e47'),
    leafGreen: col('#6ea362'),
    cream: col('#f5ebd6'),
  }

  const W = 240
  const H = 180
  const rgba = new Uint8Array(W * H * 4)

  const px = (x, y, c) => {
    const xi = x | 0
    const yi = y | 0
    if (xi < 0 || xi >= W || yi < 0 || yi >= H) return
    const i = (yi * W + xi) * 4
    rgba[i] = c.r
    rgba[i + 1] = c.g
    rgba[i + 2] = c.b
    rgba[i + 3] = 255
  }

  const rect = (x, y, w, h, c) => {
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) px(xx, yy, c)
    }
  }

  const strokeRect = (x, y, w, h, c) => {
    rect(x, y, w, 1, c)
    rect(x, y + h - 1, w, 1, c)
    rect(x, y, 1, h, c)
    rect(x + w - 1, y, 1, h, c)
  }

  const box = (x, y, w, h, fill, border = C.ink) => {
    rect(x, y, w, h, fill)
    strokeRect(x, y, w, h, border)
  }

  const hline = (x, y, w, c) => rect(x, y, w, 1, c)
  const vline = (x, y, h, c) => rect(x, y, 1, h, c)

  const ellipse = (cx, cy, rx, ry, fill, border = null) => {
    for (let dy = -ry - 1; dy <= ry + 1; dy++) {
      for (let dx = -rx - 1; dx <= rx + 1; dx++) {
        const d = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry)
        if (d <= 1.0) {
          px(cx + dx, cy + dy, fill)
        } else if (border && d <= 1.28) {
          px(cx + dx, cy + dy, border)
        }
      }
    }
  }

  // =========================================================================
  // 1. OAK FLOORBOARDS (full walkable room y: 36..179)
  // =========================================================================
  rect(0, 0, W, H, C.indigo)
  const plankH = 7
  for (let y = 36; y < H; y++) {
    const plankIdx = Math.floor((y - 36) / plankH)
    const rowInPlank = (y - 36) % plankH
    for (let x = 0; x < W; x++) {
      // Distance from warm bar & central aisle determines stepped lighting tone
      const dxCenter = Math.abs(x - 120)
      const isCornerShadow =
        (x < 22 && y > 138) ||
        (x > 218 && y > 138) ||
        (x < 14 && y > 105) ||
        (x > 226 && y > 105) ||
        y >= 174
      const isOuterShade = dxCenter > 88 || y > 162
      const isBarWarmPool = y >= 58 && y <= 84 && dxCenter < 88

      let tone
      if (isCornerShadow) {
        tone = (x + y) % 4 === 0 ? C.slatePurple : C.indigo
      } else if (isOuterShade) {
        tone = plankIdx % 2 === 0 ? C.mahogany : C.walnut
      } else if (isBarWarmPool) {
        tone = plankIdx % 2 === 0 ? C.honey : C.oak
      } else {
        tone = plankIdx % 2 === 0 ? C.oak : C.mahogany
      }

      // Subtle top plank edge highlight & dark plank seam
      if (rowInPlank === 0) {
        tone = isCornerShadow ? C.ink : isOuterShade ? C.walnut : C.mahogany
      } else if (rowInPlank === 1 && !isCornerShadow && !isOuterShade) {
        tone = isBarWarmPool ? C.litHoney : C.honey
      }

      // Staggered vertical plank joints & subtle wood nail pegs
      const jointOffset = (plankIdx * 29 + 13) % 44
      const localX = (x + jointOffset) % 44
      if (localX === 0 && !isCornerShadow) {
        tone = C.walnut
      } else if ((localX === 2 || localX === 42) && (rowInPlank === 2 || rowInPlank === 5) && !isCornerShadow) {
        tone = isOuterShade ? C.walnut : C.mahogany
      }

      px(x, y, tone)
    }
  }

  // Stepped warm firelight glow on left floor in front of fireplace
  for (let y = 78; y <= 114; y++) {
    for (let x = 30; x <= 56; x++) {
      const dist = Math.hypot((x - 32) * 1.1, (y - 96) * 0.85)
      if (dist < 13) {
        if ((y - 36) % plankH !== 0) px(x, y, dist < 7 ? C.amberWood : C.litHoney)
      } else if (dist < 20) {
        if ((y - 36) % plankH !== 0) px(x, y, C.honey)
      }
    }
  }

  // =========================================================================
  // 2. PATTERNED BURGUNDY & GOLD CENTRAL CARPET (exact 8x7 diamond symmetry!)
  // =========================================================================
  // Interior pattern = 96x84 (8x7 tiles of 12x12) -> outer = 110x98, x: 65..175, y: 66..164
  const cx0 = 65
  const cy0 = 66
  const cw = 110
  const ch = 98
  // Drop shadow around carpet
  rect(cx0 + 1, cy0 + 1, cw, ch, C.walnut)
  box(cx0, cy0, cw, ch, C.wineDark, C.ink)
  // Gold outer trim
  strokeRect(cx0 + 2, cy0 + 2, cw - 4, ch - 4, C.brass)
  strokeRect(cx0 + 3, cy0 + 3, cw - 6, ch - 6, C.litHoney)
  // Inner burgundy field
  rect(cx0 + 5, cy0 + 5, cw - 10, ch - 10, C.burgundy)
  strokeRect(cx0 + 5, cy0 + 5, cw - 10, ch - 10, C.wineDark)

  // Symmetric 8x7 geometric pub carpet diamond weave
  for (let y = cy0 + 7; y < cy0 + ch - 7; y++) {
    for (let x = cx0 + 7; x < cx0 + cw - 7; x++) {
      const gx = (x - cx0 - 7) % 12
      const gy = (y - cy0 - 7) % 12
      const md = Math.abs(gx - 5.5) + Math.abs(gy - 5.5)
      if (md <= 1.1) {
        px(x, y, C.amberWood) // subtle gold pip at diamond centre
      } else if (md >= 4.4 && md <= 5.4) {
        px(x, y, C.wineDark) // dark diamond lattice
      } else if (md >= 2.2 && md <= 3.1) {
        px(x, y, C.crimson) // warm inner diamond ring
      }
    }
  }
  // Carpet corner rosettes (aligned symmetrically with corners)
  for (const [rx, ry] of [
    [cx0 + 7, cy0 + 7],
    [cx0 + cw - 10, cy0 + 7],
    [cx0 + 7, cy0 + ch - 10],
    [cx0 + cw - 10, cy0 + ch - 10],
  ]) {
    rect(rx, ry, 3, 3, C.brass)
    px(rx + 1, ry + 1, C.crimson)
  }

  // =========================================================================
  // 3. BACK WALL & SIDE WALL PANELLING (y: 0..37)
  // =========================================================================
  rect(0, 0, W, 37, C.walnut)
  // Top ceiling shadow cornice
  rect(0, 0, W, 3, C.indigo)
  hline(0, 3, W, C.ink)
  hline(0, 4, W, C.mahogany)

  // Vertical wood wall panelling slats
  for (let x = 14; x < W - 14; x += 8) {
    vline(x, 5, 31, C.ink)
    const lit = x >= 26 && x <= 208
    rect(x + 1, 5, 6, 30, lit ? C.mahogany : C.walnut)
    vline(x + 2, 6, 28, lit ? C.oak : C.mahogany)
  }
  // Dado rail & dark wainscot skirting behind bar
  rect(12, 28, W - 24, 2, C.honey)
  hline(12, 27, W - 24, C.ink)
  hline(12, 30, W - 24, C.ink)
  rect(12, 31, W - 24, 5, C.walnut)
  hline(12, 36, W - 24, C.ink)

  // Behind-bar floorboards (y: 37..43)
  rect(14, 37, W - 28, 7, C.walnut)
  hline(14, 39, W - 28, C.mahogany)
  hline(14, 42, W - 28, C.mahogany)

  // Left & right structural wood wall columns & side cutaway walls
  rect(0, 0, 10, H, C.indigo)
  rect(W - 10, 0, 10, H, C.indigo)
  rect(9, 3, 4, H - 9, C.walnut)
  vline(9, 3, H - 9, C.ink)
  vline(11, 3, H - 9, C.mahogany)
  vline(13, 3, H - 9, C.ink)

  rect(W - 13, 3, 4, H - 9, C.walnut)
  vline(W - 14, 3, H - 9, C.ink)
  vline(W - 12, 3, H - 9, C.mahogany)
  vline(W - 10, 3, H - 9, C.ink)

  // =========================================================================
  // 4. BACK WALL PROPS: SPIRIT SHELVES, BAR MIRROR, BLANK CHALKBOARD, GLASSES
  // =========================================================================
  const drawBottle = (bx, by, bodyCol, hiCol, tall = true) => {
    const bh = tall ? 6 : 5
    const topY = by - bh
    rect(bx + 1, topY - 2, 2, 2, C.ink)
    px(bx + 1, topY - 1, hiCol)
    px(bx + 1, topY - 3, C.brass)
    px(bx + 2, topY - 3, C.ink)
    box(bx, topY, 4, bh, bodyCol, C.ink)
    vline(bx + 1, topY + 1, bh - 2, hiCol)
    hline(bx + 1, topY + 2, 2, C.cream)
  }

  // Shelf 1 (y: 18) — clear below hanging lamps!
  box(22, 18, 54, 2, C.oak, C.ink)
  hline(23, 18, 52, C.litHoney)
  const shelf1Bottles = [
    [25, C.bottleGreen, C.leafGreen, true],
    [31, C.fireOrange, C.brass, false],
    [37, C.crimson, C.coral, true],
    [43, C.navy, C.steelBlue, true],
    [49, C.bottleGreen, C.leafGreen, false],
    [55, C.honey, C.lampCore, true],
    [61, C.plum, C.lavender, true],
    [68, C.bottleGreen, C.leafGreen, true],
  ]
  for (const [bx, bc, hc, tall] of shelf1Bottles) drawBottle(bx, 18, bc, hc, tall)

  // Shelf 2 (y: 27)
  box(22, 27, 54, 2, C.oak, C.ink)
  hline(23, 27, 52, C.litHoney)
  const shelf2Bottles = [
    [25, C.crimson, C.coral, false],
    [31, C.bottleGreen, C.leafGreen, true],
    [37, C.honey, C.brass, true],
    [43, C.plum, C.lavender, false],
    [49, C.navy, C.steelBlue, true],
    [55, C.fireOrange, C.brightAmber, true],
  ]
  for (const [bx, bc, hc, tall] of shelf2Bottles) drawBottle(bx, 27, bc, hc, tall)

  const drawPintGlass = (gx, gy) => {
    box(gx, gy - 5, 4, 5, C.steelBlue, C.ink)
    vline(gx + 1, gy - 4, 3, C.cream)
    px(gx + 2, gy - 4, C.coolGrey)
  }
  drawPintGlass(62, 27)
  drawPintGlass(67, 27)
  drawPintGlass(71, 27)

  // Low glass shelf (y: 35)
  box(24, 35, 50, 2, C.oak, C.ink)
  for (let gx = 27; gx <= 67; gx += 6) drawPintGlass(gx, 35)

  // --- Centre ornate framed pub mirror (x: 84..156, y: 9..28) — clears lamp cleanly! ---
  box(84, 9, 72, 19, C.oak, C.ink)
  strokeRect(85, 10, 70, 17, C.brass)
  strokeRect(86, 11, 68, 15, C.mahogany)
  box(87, 12, 66, 13, C.navy, C.ink)
  rect(88, 13, 64, 4, C.steelBlue)
  for (let i = 0; i < 11; i++) {
    px(95 + i, 23 - i, C.coolGrey)
    px(96 + i, 23 - i, C.cream)
    px(97 + i, 23 - i, C.coolGrey)
    px(126 + i, 23 - i, C.coolGrey)
    px(127 + i, 23 - i, C.cream)
    px(140 + i, 23 - i, C.coolGrey)
  }
  for (const [sx, sy] of [
    [85, 10],
    [154, 10],
    [85, 26],
    [154, 26],
  ]) {
    px(sx, sy, C.lampCore)
  }
  // Low glass rack under mirror
  box(88, 34, 64, 2, C.oak, C.ink)
  hline(89, 34, 62, C.honey)
  for (let gx = 91; gx <= 146; gx += 7) drawPintGlass(gx, 34)

  // --- Right side: BLANK dark chalkboard (x: 164..214, y: 9..27) — spotless slate, zero text! ---
  box(164, 9, 50, 18, C.oak, C.ink)
  strokeRect(165, 10, 48, 16, C.honey)
  box(166, 11, 46, 13, C.indigo, C.ink)
  rect(167, 12, 44, 11, C.navyDark)
  // Subtle top-left diagonal slate sheen (no dots or marks)
  for (let i = 0; i < 6; i++) {
    px(169 + i, 17 - i, C.slatePurple)
    px(170 + i, 17 - i, C.slatePurple)
  }
  // Chalk ledge + two pieces of chalk
  box(166, 25, 46, 3, C.honey, C.ink)
  rect(175, 24, 4, 1, C.cream)
  rect(183, 24, 3, 1, C.lampCore)

  // Right lower bottle & glass rack (y: 35)
  box(166, 35, 48, 2, C.oak, C.ink)
  drawBottle(170, 35, C.bottleGreen, C.leafGreen, false)
  drawBottle(176, 35, C.crimson, C.coral, false)
  drawBottle(182, 35, C.honey, C.brass, false)
  drawBottle(188, 35, C.navy, C.steelBlue, false)
  drawPintGlass(196, 35)
  drawPintGlass(202, 35)
  drawPintGlass(208, 35)

  // =========================================================================
  // 5. LONG MAHOGANY BAR COUNTER (x: 24..216, y: 40..62)
  // =========================================================================
  rect(23, 62, 195, 3, C.walnut)
  rect(25, 65, 191, 1, C.mahogany)

  // Bar side returns (U-shaped ends connecting back toward wall)
  box(24, 34, 7, 27, C.mahogany, C.ink)
  rect(25, 35, 5, 7, C.honey)
  box(209, 34, 7, 27, C.mahogany, C.ink)
  rect(210, 35, 5, 7, C.honey)

  // Bar front panelling (y: 48..61)
  box(24, 48, 192, 14, C.mahogany, C.ink)
  for (let px0 = 28; px0 <= 194; px0 += 20) {
    box(px0, 50, 17, 9, C.oak, C.walnut)
    hline(px0 + 1, 51, 15, C.honey)
    vline(px0 + 1, 51, 7, C.honey)
    rect(px0 + 3, 52, 11, 5, C.mahogany)
    strokeRect(px0 + 3, 52, 11, 5, C.walnut)
  }
  // Brass footrail along base of bar front
  hline(26, 60, 188, C.ink)
  hline(26, 61, 188, C.brass)
  for (let bx = 36; bx <= 204; bx += 24) {
    px(bx, 60, C.lampCore)
    px(bx, 61, C.lampCore)
  }

  // Polished bar counter top (y: 40..48)
  box(22, 40, 196, 9, C.honey, C.ink)
  hline(23, 41, 194, C.litHoney)
  rect(23, 42, 194, 4, C.honey)
  for (const lampX of [54, 120, 186]) {
    rect(lampX - 18, 41, 36, 5, C.litHoney)
    rect(lampX - 10, 42, 20, 3, C.amberWood)
  }
  hline(23, 46, 194, C.amberWood)
  hline(23, 47, 194, C.oak)
  hline(22, 48, 196, C.ink)

  // --- Props on top of the bar ---
  // Vintage pub till on left side of bar (x: 41..61, y: 32..45)
  box(42, 36, 18, 9, C.brass, C.ink)
  rect(43, 37, 16, 3, C.lampCore)
  box(43, 40, 16, 4, C.oak, C.ink)
  for (let kx = 45; kx <= 56; kx += 3) {
    px(kx, 38, C.ink)
    px(kx, 39, C.cream)
  }
  // Side brass crank handle on till
  rect(60, 38, 2, 3, C.brass)
  px(61, 37, C.lampCore)
  px(62, 38, C.ink)
  // Till top display box (blank dark screen, zero numbers)
  box(45, 32, 12, 5, C.coolGrey, C.ink)
  rect(46, 33, 10, 3, C.indigo)
  px(47, 33, C.steelBlue)
  rect(49, 42, 4, 1, C.lampCore)

  // Drip trays
  box(74, 43, 24, 3, C.indigo, C.ink)
  hline(75, 44, 22, C.coolGrey)
  box(140, 43, 24, 3, C.indigo, C.ink)
  hline(141, 44, 22, C.coolGrey)

  // Traditional British brass beer pumps / hand pulls
  const drawBeerPump = (tx, handleCol) => {
    box(tx - 2, 40, 6, 4, C.brass, C.ink)
    vline(tx - 1, 41, 2, C.lampCore)
    rect(tx, 36, 2, 5, C.brass)
    px(tx, 37, C.lampCore)
    px(tx + 2, 37, C.ink)
    // Rounded pub pump badge + handle
    box(tx - 2, 31, 6, 6, handleCol, C.ink)
    rect(tx - 1, 32, 4, 4, handleCol)
    px(tx - 1, 32, C.cream)
    px(tx, 33, C.lampCore)
    // Brass finial
    rect(tx, 29, 2, 2, C.brass)
    px(tx, 29, C.lampCore)
  }
  drawBeerPump(79, C.cream)
  drawBeerPump(91, C.crimson)
  drawBeerPump(145, C.bottleGreen)
  drawBeerPump(157, C.amberWood)

  // Right-end bar props: pub coasters & snack bowl
  box(176, 43, 6, 3, C.burgundy, C.ink)
  box(188, 42, 9, 4, C.cream, C.ink)
  hline(189, 42, 7, C.brass)
  hline(190, 41, 5, C.lampCore)

  // --- Three Warm Hanging Pub Lamps (x: 54, 120, 186) sitting cleanly above props ---
  for (const lx of [54, 120, 186]) {
    vline(lx, 0, 2, C.ink)
    rect(lx - 4, 2, 9, 1, C.ink)
    rect(lx - 5, 3, 11, 2, C.brass)
    strokeRect(lx - 5, 3, 11, 3, C.ink)
    hline(lx - 4, 4, 9, C.amberWood)
    hline(lx - 3, 3, 6, C.lampCore)
    rect(lx - 2, 6, 5, 2, C.lampCore)
    px(lx, 7, C.cream)
    px(lx - 4, 7, C.brass)
    px(lx + 4, 7, C.brass)
  }

  // =========================================================================
  // 6. LEFT EDGE PROPS (x: 0..52): BRICK FIREPLACE, ROUND TABLE + STOOLS, PLANT
  // =========================================================================
  // --- Brick Fireplace with glowing hearth & flagstone apron (x: 9..39, y: 66..114) ---
  // Stone hearth flagstone apron on floor in front of hearth
  box(28, 82, 11, 28, C.charcoal, C.ink)
  rect(29, 83, 9, 26, C.charcoal)
  hline(29, 91, 9, C.ink)
  hline(29, 101, 9, C.ink)
  vline(30, 83, 26, C.coolGrey)
  px(35, 85, C.coolGrey)
  px(35, 95, C.coolGrey)
  px(35, 105, C.coolGrey)

  // Chimney breast
  box(9, 66, 23, 46, C.burgundy, C.ink)
  for (let by = 68; by < 110; by += 4) {
    hline(10, by, 21, C.walnut)
    const off = ((by - 68) / 4) % 2 === 0 ? 0 : 4
    for (let bx = 11 + off; bx < 31; bx += 8) {
      vline(bx, by, 4, C.walnut)
      if (bx + 2 < 31) px(bx + 2, by + 1, C.crimson)
    }
  }
  // Wooden mantelpiece + tiny brass candlestick
  box(8, 74, 26, 5, C.oak, C.ink)
  hline(9, 75, 24, C.litHoney)
  rect(16, 70, 2, 4, C.brass)
  px(16, 69, C.lampCore)
  px(17, 69, C.cream)

  // Arched dark fire opening & warm logs/flames
  box(17, 84, 15, 22, C.ink, C.ink)
  rect(19, 86, 13, 18, C.walnut)
  rect(22, 99, 8, 3, C.mahogany)
  hline(23, 99, 6, C.oak)
  rect(21, 92, 9, 8, C.fireOrange)
  rect(23, 89, 6, 9, C.brightAmber)
  rect(24, 91, 4, 6, C.lampCore)
  rect(25, 93, 2, 3, C.cream)
  px(24, 87, C.brightAmber)
  px(28, 88, C.lampCore)
  px(22, 90, C.coral)

  // --- Helper: small round pub table + 2 stools ---
  const drawStool = (sx, sy) => {
    ellipse(sx, sy + 4, 5, 3, C.walnut)
    rect(sx - 3, sy + 1, 2, 4, C.ink)
    rect(sx + 2, sy + 1, 2, 4, C.ink)
    rect(sx - 1, sy + 2, 2, 4, C.mahogany)
    ellipse(sx, sy, 5, 3, C.honey, C.ink)
    rect(sx - 2, sy - 1, 4, 1, C.litHoney)
  }

  const drawRoundTable = (tx, ty) => {
    ellipse(tx, ty + 8, 12, 6, C.indigo)
    rect(tx - 2, ty + 2, 5, 7, C.walnut)
    strokeRect(tx - 2, ty + 2, 5, 7, C.ink)
    rect(tx - 5, ty + 8, 11, 2, C.ink)
    ellipse(tx, ty + 2, 12, 7, C.mahogany, C.ink)
    ellipse(tx, ty, 12, 7, C.oak, C.ink)
    ellipse(tx, ty - 1, 9, 4, C.honey)
    rect(tx - 4, ty - 1, 3, 2, C.burgundy)
    box(tx + 2, ty - 3, 3, 3, C.brass, C.ink)
    px(tx + 3, ty - 4, C.lampCore)
  }

  // Left-edge table & stools (strictly x <= 48 so middle carpet is 100% clear)
  drawStool(20, 124)
  drawStool(42, 144)
  drawRoundTable(30, 134)

  const drawPlant = (px0, py0) => {
    ellipse(px0, py0 + 6, 7, 3, C.indigo)
    box(px0 - 4, py0, 9, 7, C.oak, C.ink)
    box(px0 - 5, py0 - 2, 11, 3, C.honey, C.ink)
    hline(px0 - 4, py0 - 1, 9, C.litHoney)
    ellipse(px0, py0 - 6, 7, 5, C.greenDark, C.ink)
    ellipse(px0 - 3, py0 - 7, 4, 3, C.bottleGreen)
    ellipse(px0 + 3, py0 - 5, 4, 3, C.bottleGreen)
    ellipse(px0, py0 - 9, 4, 3, C.bottleGreen)
    px(px0 - 4, py0 - 8, C.leafGreen)
    px(px0 - 1, py0 - 10, C.leafGreen)
    px(px0 + 3, py0 - 7, C.leafGreen)
    px(px0 + 1, py0 - 6, C.leafGreen)
  }

  drawPlant(22, 162)

  // =========================================================================
  // 7. RIGHT EDGE PROPS (x: 188..227): DARTBOARD, FRAMED PICTURE, TABLE, PLANT
  // =========================================================================
  // Single tucked bar stool at far-right end of bar (outside queue!)
  drawStool(196, 66)

  // --- Pub Dartboard mounted cleanly inside right wall (x: 209..226, y: 54..76) ---
  rect(210, 76, 16, 2, C.walnut) // subtle wall drop shadow
  box(209, 54, 17, 22, C.walnut, C.ink)
  strokeRect(210, 55, 15, 20, C.mahogany)
  const dcx = 217
  const dcy = 65
  ellipse(dcx, dcy, 6, 7, C.ink, C.ink)
  for (let dy = -5; dy <= 5; dy++) {
    for (let dx = -5; dx <= 5; dx++) {
      const r = Math.hypot(dx, dy)
      if (r <= 5.2) {
        const ang = Math.atan2(dy, dx)
        const slice = Math.floor(((ang + Math.PI) / (2 * Math.PI)) * 12) % 2
        if (r > 4.2) {
          px(dcx + dx, dcy + dy, slice === 0 ? C.crimson : C.bottleGreen)
        } else if (r > 1.6) {
          px(dcx + dx, dcy + dy, slice === 0 ? C.cream : C.ink)
        } else {
          px(dcx + dx, dcy + dy, C.coral)
        }
      }
    }
  }
  px(dcx, dcy, C.lampCore)

  // --- Framed pub landscape picture cleanly inside right wall (x: 212..226, y: 82..97) ---
  rect(213, 97, 13, 2, C.walnut)
  box(212, 82, 14, 15, C.brass, C.ink)
  box(214, 84, 10, 11, C.steelBlue, C.ink)
  rect(215, 89, 8, 5, C.bottleGreen)
  rect(215, 91, 8, 3, C.greenDark)
  px(220, 86, C.lampCore)

  // Right-edge round table & stools (strictly x >= 192 so middle carpet is 100% clear)
  drawStool(218, 112)
  drawStool(196, 134)
  drawRoundTable(208, 122)

  // Bottom-right plant
  drawPlant(216, 162)

  // =========================================================================
  // 8. BOTTOM WALL CUTAWAY, FRONT DOOR & BRISTLE DOORMAT (x: 96..144, y: 165..180)
  // =========================================================================
  box(102, 165, 36, 11, C.litHoney, C.ink)
  strokeRect(104, 167, 32, 7, C.burgundy)
  for (let my = 168; my < 173; my++) {
    for (let mx = 105; mx < 135; mx++) {
      px(mx, my, (mx + my * 2) % 3 === 0 ? C.amberWood : C.litHoney)
    }
  }

  // Bottom cutaway wall left & right of entrance door
  rect(0, 173, 97, 7, C.indigo)
  rect(143, 173, W - 143, 7, C.indigo)
  rect(10, 173, 87, 3, C.walnut)
  rect(143, 173, 87, 3, C.walnut)
  hline(10, 173, 87, C.ink)
  hline(143, 173, 87, C.ink)
  hline(10, 175, 87, C.ink)
  hline(143, 175, 87, C.ink)

  // Wooden door frame posts & brass entrance threshold
  box(96, 170, 6, 10, C.oak, C.ink)
  vline(98, 171, 8, C.honey)
  box(138, 170, 6, 10, C.oak, C.ink)
  vline(140, 171, 8, C.honey)
  rect(102, 176, 36, 2, C.brass)
  hline(102, 176, 36, C.lampCore)
  rect(102, 178, 36, 2, C.indigo)

  ensureDir(outPng)
  fs.writeFileSync(outPng, encodeCleanPng(W, H, rgba))
  console.log(`Generated handcrafted pub background (${W}x${H}) -> ${outPng}`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, ...rest] = process.argv.slice(2)
  if (cmd === 'background') cmdBackground(rest)
  else if (cmd === 'generate-bg') cmdGenerateBg(rest)
  else if (cmd === 'sprite') cmdSprite(rest)
  else if (cmd === 'verify') cmdVerify(rest)
  else {
    console.error('Commands: background | generate-bg | sprite | verify')
    process.exit(1)
  }
}
