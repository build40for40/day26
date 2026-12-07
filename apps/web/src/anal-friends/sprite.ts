import type { Look } from '@day26/shared'

export type Mood = 'neutral' | 'happy' | 'mad' | 'sad'
/** rest: arms down. half and up: arms on the way up and right up. down: head on the table, doh. */
export type Pose = 'rest' | 'half' | 'up' | 'down'

/** One run of same-coloured pixels on a row, so a sprite is ~60 rects rather than ~250. */
export interface Run {
  x: number
  y: number
  w: number
  c: string
}

export const SPRITE_W = 18
export const SPRITE_H = 20

const SKIN = [
  ['#f8d5b8', '#e2b190'],
  ['#eab68e', '#cc9468'],
  ['#c98d5f', '#a8703f'],
  ['#9a6440', '#7b4b2c'],
  ['#6b4329', '#52321d'],
] as const
const HAIR = ['#2b1b12', '#5a3a1e', '#a0522d', '#e0b85c', '#151515', '#b9b4ad', '#c2412d']
const SHIRT = ['#e8483b', '#3b7dd8', '#f2b134', '#2fa36b', '#8e5cc9', '#ef6f9c', '#18a999', '#f07f2a']
const INK = '#2a1d17'
const OUTLINE = '#1a1210'
const MOUTH = '#7a2e22'

const SWEAT = '#4ea8ff'

/** An 8-bit friend on an 18 × 20 grid, with a dark outline round everything. */
export function spritePixels(look: Look, mood: Mood, party: boolean, pose: Pose = 'rest', sweat = false): Run[] {
  const g: (string | null)[][] = Array.from({ length: SPRITE_H }, () => Array<string | null>(SPRITE_W).fill(null))
  const P = (x: number, y: number, c: string | null) => {
    const row = g[y + 1]
    if (row && x + 1 >= 0 && x + 1 < SPRITE_W) row[x + 1] = c
  }
  const R = (x0: number, y0: number, x1: number, y1: number, c: string) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) P(x, y, c)
  }
  const [skin, shade] = SKIN[look.skin % SKIN.length]!
  const hair = HAIR[look.hair % HAIR.length]!
  const shirt = SHIRT[look.shirt % SHIRT.length]!

  // Arms come in mirrored pairs: x on the left, 15 - x on the right.
  const arms = (cells: readonly (readonly [number, number])[], c: string) => {
    for (const [x, y] of cells) {
      P(x, y, c)
      P(15 - x, y, c)
    }
  }

  if (pose === 'down') {
    headDown(look, P, R, skin, shade, hair, shirt, sweat)
    return outlined(g)
  }

  // Shoulders, neck, head, ears.
  R(3, 13, 12, 13, shirt)
  R(2, 14, 13, 17, shirt)
  if (pose === 'half') {
    arms([[1, 13], [1, 12], [0, 12]], shirt)
    arms([[0, 11], [0, 10]], skin)
  } else if (pose === 'up') {
    arms([[2, 13], [1, 13], [1, 12], [1, 11], [1, 10]], shirt)
    arms([[1, 9], [1, 8], [1, 7], [0, 6], [1, 6]], skin)
  }
  R(6, 12, 9, 12, shade)
  P(7, 13, skin)
  P(8, 13, skin)
  R(4, 4, 11, 11, skin)
  for (const [x, y] of [[4, 4], [11, 4], [4, 11], [11, 11]] as const) P(x, y, null)
  P(3, 7, skin)
  P(12, 7, skin)
  P(3, 8, shade)
  P(12, 8, shade)

  const short = () => {
    R(4, 3, 11, 4, hair)
    R(5, 2, 10, 2, hair)
    P(3, 4, hair)
    P(12, 4, hair)
    P(3, 5, hair)
    P(12, 5, hair)
  }
  switch (look.hairStyle) {
    case 'short':
      short()
      break
    case 'long':
      short()
      R(3, 5, 3, 12, hair)
      R(12, 5, 12, 12, hair)
      break
    case 'bob':
      short()
      R(4, 5, 11, 5, hair)
      R(3, 5, 3, 10, hair)
      R(12, 5, 12, 10, hair)
      break
    case 'bun':
      short()
      R(6, 0, 9, 1, hair)
      break
    case 'afro':
      R(4, 0, 11, 0, hair)
      R(3, 1, 12, 4, hair)
      R(2, 2, 2, 8, hair)
      R(13, 2, 13, 8, hair)
      R(3, 5, 3, 8, hair)
      R(12, 5, 12, 8, hair)
      break
    case 'bald':
      P(3, 6, hair)
      P(12, 6, hair)
      P(9, 5, '#ffffff')
      break
    case 'spiky':
      R(4, 3, 11, 4, hair)
      for (const x of [4, 6, 8, 10]) {
        P(x, 2, hair)
        P(x + 1, 2, hair)
        P(x, 1, hair)
      }
      break
    case 'cap': {
      const cap = SHIRT[(look.shirt + 3) % SHIRT.length]!
      R(5, 1, 10, 1, cap)
      R(4, 2, 11, 3, cap)
      R(3, 4, 12, 4, cap)
      P(7, 2, '#ffffff')
      break
    }
    case 'hijab': {
      // A headscarf round the face, over the ears and neck.
      const scarf = SHIRT[(look.shirt + 5) % SHIRT.length]!
      R(5, 1, 10, 1, scarf)
      R(4, 2, 11, 4, scarf)
      R(3, 3, 3, 13, scarf)
      R(12, 3, 12, 13, scarf)
      R(4, 11, 4, 13, scarf)
      R(11, 11, 11, 13, scarf)
      R(5, 12, 10, 13, scarf)
      break
    }
  }

  if (look.beard) {
    R(4, 8, 4, 10, hair)
    R(11, 8, 11, 10, hair)
    R(5, 10, 6, 10, hair)
    R(9, 10, 10, 10, hair)
    R(5, 11, 10, 11, hair)
  }
  if (look.earrings) {
    P(3, 9, '#ffd23f')
    P(12, 9, '#ffd23f')
  }

  if (party) {
    R(7, -1, 8, -1, '#ffffff')
    R(7, 0, 8, 0, '#ff5aa5')
    R(6, 1, 9, 1, '#ffd23f')
    R(5, 2, 10, 2, '#ff5aa5')
  }

  P(6, 7, INK)
  P(9, 7, INK)
  if (look.glasses) for (const x of [5, 7, 8, 10]) P(x, 7, '#4a4f57')
  switch (mood) {
    case 'neutral':
      R(7, 10, 8, 10, MOUTH)
      break
    case 'happy':
      P(6, 9, MOUTH)
      R(7, 10, 8, 10, MOUTH)
      P(9, 9, MOUTH)
      P(5, 9, '#f08a8a')
      P(10, 9, '#f08a8a')
      break
    case 'mad':
      P(5, 5, INK)
      P(6, 6, INK)
      P(10, 5, INK)
      P(9, 6, INK)
      R(7, 9, 8, 9, MOUTH)
      P(6, 10, MOUTH)
      P(9, 10, MOUTH)
      R(5, 8, 5, 9, '#e8483b')
      R(10, 8, 10, 9, '#e8483b')
      break
    case 'sad':
      P(5, 6, INK)
      P(6, 5, INK)
      P(9, 5, INK)
      P(10, 6, INK)
      R(7, 9, 8, 9, MOUTH)
      P(6, 10, MOUTH)
      P(9, 10, MOUTH)
      P(6, 8, SWEAT)
      P(6, 9, SWEAT)
      break
  }

  return outlined(g)
}

type Put = (x: number, y: number, c: string | null) => void
type Fill = (x0: number, y0: number, x1: number, y1: number, c: string) => void

/** Face down on the table: the top of the head, arms flat either side, maybe a bead of sweat. */
function headDown(look: Look, P: Put, R: Fill, skin: string, shade: string, hair: string, shirt: string, sweat: boolean) {
  const top =
    look.hairStyle === 'bald' ? skin
    : look.hairStyle === 'cap' ? SHIRT[(look.shirt + 3) % SHIRT.length]!
    : look.hairStyle === 'hijab' ? SHIRT[(look.shirt + 5) % SHIRT.length]!
    : hair
  // Hunched shoulders, forearms flat on the table with hands peeking out.
  R(2, 13, 13, 17, shirt)
  R(0, 15, 15, 17, shirt)
  P(0, 15, skin)
  P(15, 15, skin)
  // The top of the head, slumped forward.
  R(5, 8, 10, 8, top)
  R(4, 9, 11, 14, top)
  if (look.hairStyle === 'afro') {
    R(3, 9, 12, 14, top)
    R(4, 7, 11, 8, top)
  }
  if (look.hairStyle === 'bun') R(6, 6, 9, 7, top)
  if (look.hairStyle === 'long' || look.hairStyle === 'hijab') {
    R(3, 10, 3, 15, top)
    R(12, 10, 12, 15, top)
  }
  if (look.hairStyle === 'bald') P(6, 10, '#ffffff')
  if (look.hairStyle === 'cap') P(7, 10, '#ffffff')
  if (look.hairStyle !== 'long' && look.hairStyle !== 'hijab' && look.hairStyle !== 'afro') {
    P(3, 12, shade)
    P(12, 12, shade)
  }
  if (sweat) {
    P(13, 7, SWEAT)
    P(13, 8, SWEAT)
    P(14, 6, SWEAT)
  }
}

/** Adds the outline (every empty pixel touching a filled one) and packs the grid into runs. */
function outlined(g: (string | null)[][]): Run[] {
  const edge: [number, number][] = []
  for (let y = 0; y < SPRITE_H; y++)
    for (let x = 0; x < SPRITE_W; x++) {
      if (g[y]![x]) continue
      const near = [g[y - 1]?.[x], g[y + 1]?.[x], g[y]![x - 1], g[y]![x + 1]]
      if (near.some(Boolean)) edge.push([x, y])
    }
  for (const [x, y] of edge) g[y]![x] = OUTLINE

  const runs: Run[] = []
  g.forEach((row, y) => {
    let x = 0
    while (x < SPRITE_W) {
      const c = row[x]
      if (!c) {
        x++
        continue
      }
      let w = 1
      while (row[x + w] === c) w++
      runs.push({ x, y, w, c })
      x += w
    }
  })
  return runs
}
