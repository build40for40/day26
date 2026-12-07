import type { VenueId } from '@day26/shared'

/**
 * 8-bit icons drawn in the same style as the friends: a dark outline round everything.
 * Each icon is a 12 × 12 grid. A dot is see-through, any other letter is a colour from PALETTE.
 * Emojis stay in the share text only, because group chats can't show pixel art.
 */
export type IconName = VenueId | 'flame' | 'clock'

const PALETTE: Record<string, string> = {
  k: '#1e1e1e', // outline
  w: '#ffffff',
  c: '#fff3b0', // cream
  y: '#ffc72c', // yellow
  a: '#f2a900', // beer
  r: '#d62128', // red
  d: '#a8141b', // dark red
  b: '#6b3b1f', // coffee
  g: '#9aa3ad', // grey
  s: '#c9ced6', // steam
}

const ICONS: Record<IconName, string[]> = {
  brunch: [
    '...kkkkkk...',
    '...kcwcyk...',
    '...kyyyyk...',
    '...kywyyk...',
    '...kyyyyk...',
    '....kyyk....',
    '.....kk.....',
    '.....kk.....',
    '.....kk.....',
    '.....kk.....',
    '...kkkkkk...',
    '............',
  ],
  dinner: [
    '.........k..',
    '........k...',
    '.......k....',
    '...ryrryr...',
    '..yryyyyry..',
    '.yyyyryyyyy.',
    'kkkkkkkkkkkk',
    'kwwwwwwwwwwk',
    '.kwwwwwwwwk.',
    '..kssssssk..',
    '...kkkkkk...',
    '............',
  ],
  cafe: [
    '...s..s.....',
    '....s..s....',
    '...s..s.....',
    '............',
    '.kkkkkkkk...',
    '.kbbbbbbkkk.',
    '.kwwwwwwk.k.',
    '.kwwwwwwk.k.',
    '.kwwwwwwkkk.',
    '..kwwwwk....',
    'kkkkkkkkkk..',
    '............',
  ],
  pub: [
    '............',
    '..kkkkkkk...',
    '.kwwwwwwwk..',
    '.kwcwwwcwkk.',
    '.kaaaaaaak.k',
    '.kayaaaaak.k',
    '.kaaaaaaak.k',
    '.kaaaayaakk.',
    '.kaaaaaaak..',
    '.kaaaaaaak..',
    '.kkkkkkkkk..',
    '............',
  ],
  club: [
    '.....k......',
    '.....k....y.',
    '...kkkkk.yyy',
    '..kgwgwgk.y.',
    '.kwgwgwgwk..',
    '.kgwgwgwgk..',
    '.kwgwgwgwk..',
    '.kgwgwgwgk..',
    '..kgwgwgk...',
    'y..kkkkk....',
    '............',
    '............',
  ],
  takeaway: [
    '..k.....k...',
    '...k...k....',
    '....k.k.....',
    '.kkkkkkkkkk.',
    '.kwwwwwwwwk.',
    '..kwwrrwwk..',
    '..kwrwwrwk..',
    '..kwwrrwwk..',
    '..kwwwwwwk..',
    '...kwwwwk...',
    '...kkkkkk...',
    '............',
  ],
  flame: [
    '.....r......',
    '....rr......',
    '....ryr..r..',
    '...ryyr.rr..',
    '..ryyyyrrr..',
    '..ryyyyyyr..',
    '.ryyccyyyr..',
    '.ryycccyyr..',
    '.ryycccyyr..',
    '..ryyccyr...',
    '...rrrrr....',
    '............',
  ],
  clock: [
    '..kkkkkkkk..',
    '.kwwwwwwwwk.',
    'kwwwwkwwwwwk',
    'kwwwwkwwwwwk',
    'kwwwwkwwwwwk',
    'kwwwwkkkkwwk',
    'kwwwwwwwwwwk',
    'kwwwwwwwwwwk',
    'kwwwwwwwwwwk',
    '.kwwwwwwwwk.',
    '..kkkkkkkk..',
    '............',
  ],
}

export interface IconRun {
  x: number
  y: number
  w: number
  c: string
}

/** One rect per run of same-coloured pixels on a row. */
export function iconRuns(name: IconName): IconRun[] {
  const runs: IconRun[] = []
  ICONS[name].forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      const ch = row[x]!
      let end = x + 1
      while (end < row.length && row[end] === ch) end++
      const c = PALETTE[ch]
      if (c) runs.push({ x, y, w: end - x, c })
      x = end
    }
  })
  return runs
}
