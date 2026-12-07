import { mulberry32, randInt, seedFromString } from './daily'

/** First Anal Friends puzzle is Day 26 itself, 7 Dec 2026. */
export const EPOCH_DATE = '2026-12-07'
export const MAX_GUESSES = 5

export type Face = 'happy' | 'mad' | 'sad'
export type CityId = 'nyc' | 'london' | 'rome'
export type PersonalityId = 'easy' | 'fair' | 'teetotal' | 'tight' | 'generous' | 'wine' | 'birthday'
export type ItemKind = 'food' | 'drink' | 'wine'
export type Diet = 'none' | 'veggie'

export const FACE_EMOJI: Record<Face, string> = {
  happy: '😊',
  mad: '😠',
  sad: '😢',
}

export interface Personality {
  id: PersonalityId
  badge: string
  label: string
}

/** Add a city or a personality by extending these maps. The generator reads them. */
export const PERSONALITIES: Record<PersonalityId, Personality> = {
  easy: { id: 'easy', badge: '🤷', label: 'Easy-going' },
  fair: { id: 'fair', badge: '⚖️', label: 'Fair-minded' },
  teetotal: { id: 'teetotal', badge: '🚫🍺', label: 'Teetotal' },
  tight: { id: 'tight', badge: '🧾', label: 'Tight' },
  generous: { id: 'generous', badge: '💸', label: 'Generous' },
  wine: { id: 'wine', badge: '🍷', label: 'Wine person' },
  birthday: { id: 'birthday', badge: '🎂', label: 'Birthday' },
}

export type Generous =
  | { kind: 'percent'; percent: number }
  | { kind: 'cover'; friendIndex: number }

export interface City {
  id: CityId
  name: string
  flag: string
  currency: string
}

export interface Item {
  name: string
  priceCents: number
  kind: ItemKind
  /** Friend index, or -1 for the table. */
  owner: number
}

export interface Friend {
  name: string
  personality: PersonalityId
  reason: string
  diet: Diet
  palette: number
  generous?: Generous
}

export interface Group {
  cents: number
  friendIndexes: number[]
}

export interface StepLine {
  text: string
  amountCents?: number
  indent?: number
  tone?: 'muted' | 'total' | 'person' | 'rule'
}

export interface Dinner {
  date: string
  puzzleNumber: number
  city: City
  restaurant: string
  howBillsWork: string[]
  taxMilliPercent: number
  tipMilliPercent: number
  serviceMilliPercent: number
  copertoCents: number
  friends: Friend[]
  items: Item[]
  subtotalCents: number
  taxCents: number
  tipCents: number
  serviceCents: number
  copertoTotalCents: number
  totalCents: number
  sharesCents: number[]
  itemShareCents: number[]
  extraShareCents: number[]
  itemPayers: number[][]
  groups: Group[]
  steps: StepLine[]
}

interface Dish {
  name: string
  priceCents: number
  kind: ItemKind
  veggie?: boolean
}

interface CitySpec {
  city: City
  restaurants: string[]
  mains: Dish[]
  veggieMains: Dish[]
  shared: Dish[]
  drinks: Dish[]
  wines: Dish[]
  extras: Dish[]
  /** NYC 8.875% is 8875, London service 12.5% is 12500, 20% tip is 20000. */
  taxMilliPercent: number
  tipMilliPercentChoices: number[]
  serviceMilliPercent: number
  copertoChoices: number[]
  /** Nudge the subtotal by this many cents to keep tax and service exact. */
  nudgeStep: number
}

const NAMES = [
  'Jo',
  'Tom',
  'Priya',
  'Ben',
  'Sam',
  'Alex',
  'Mei',
  'Luca',
  'Nina',
  'Omar',
  'Kit',
  'Drew',
  'Helen',
  'Ravi',
  'Sofi',
  'Will',
  'Lawrence',
  'Samira',
] as const

const TEMPLATES: PersonalityId[][] = [
  ['teetotal'],
  ['birthday'],
  ['wine'],
  ['tight'],
  ['fair'],
  ['generous'],
  ['teetotal', 'wine'],
  ['birthday', 'teetotal'],
  ['birthday', 'wine'],
  ['birthday', 'tight'],
  ['birthday', 'fair'],
  ['tight', 'wine'],
  ['fair', 'wine'],
  ['fair', 'teetotal'],
  ['teetotal', 'tight'],
  ['birthday', 'teetotal', 'wine'],
  ['birthday', 'tight', 'wine'],
  ['birthday', 'fair', 'wine'],
  ['tight', 'teetotal', 'wine'],
  ['fair', 'teetotal', 'wine'],
  ['birthday', 'teetotal', 'tight'],
  ['birthday', 'fair', 'teetotal'],
]

const CITY_SPECS: CitySpec[] = [
  {
    city: { id: 'nyc', name: 'New York', flag: '🇺🇸', currency: '$' },
    restaurants: ["Joe's Table", 'The Copper Spoon', 'West Side Gravy', 'Brooklyn Counter'],
    mains: [
      { name: 'Smash burger', priceCents: 1800, kind: 'food' },
      { name: 'Roast chicken', priceCents: 2400, kind: 'food' },
      { name: 'Steak frites', priceCents: 3200, kind: 'food' },
      { name: 'Pork chop', priceCents: 2600, kind: 'food' },
      { name: 'Salmon plate', priceCents: 2800, kind: 'food' },
      { name: 'Mac and cheese', priceCents: 1600, kind: 'food', veggie: true },
      { name: 'Veggie burger', priceCents: 1700, kind: 'food', veggie: true },
      { name: 'Mushroom pasta', priceCents: 1900, kind: 'food', veggie: true },
    ],
    veggieMains: [
      { name: 'Mac and cheese', priceCents: 1600, kind: 'food', veggie: true },
      { name: 'Veggie burger', priceCents: 1700, kind: 'food', veggie: true },
      { name: 'Mushroom pasta', priceCents: 1900, kind: 'food', veggie: true },
      { name: 'Kale caesar', priceCents: 1500, kind: 'food', veggie: true },
    ],
    shared: [
      { name: 'Fries for the table', priceCents: 800, kind: 'food', veggie: true },
      { name: 'Pickle plate', priceCents: 600, kind: 'food', veggie: true },
      { name: 'Truffle fries', priceCents: 1200, kind: 'food', veggie: true },
      { name: 'Cornbread', priceCents: 700, kind: 'food', veggie: true },
    ],
    drinks: [
      { name: 'House lager', priceCents: 800, kind: 'drink' },
      { name: 'IPA', priceCents: 900, kind: 'drink' },
      { name: 'Old fashioned', priceCents: 1400, kind: 'drink' },
      { name: 'Cola', priceCents: 400, kind: 'drink' },
      { name: 'Soda water', priceCents: 300, kind: 'drink' },
    ],
    wines: [
      { name: 'Cabernet bottle', priceCents: 4800, kind: 'wine' },
      { name: 'Pinot noir bottle', priceCents: 4200, kind: 'wine' },
      { name: 'House red bottle', priceCents: 3600, kind: 'wine' },
    ],
    extras: [
      { name: 'Side slaw', priceCents: 400, kind: 'food', veggie: true },
      { name: 'Pickles', priceCents: 300, kind: 'food', veggie: true },
      { name: 'Extra bread', priceCents: 200, kind: 'food', veggie: true },
    ],
    taxMilliPercent: 8875,
    tipMilliPercentChoices: [18000, 20000, 22000],
    serviceMilliPercent: 0,
    copertoChoices: [0],
    nudgeStep: 800,
  },
  {
    city: { id: 'london', name: 'London', flag: '🇬🇧', currency: '£' },
    restaurants: ['The Peckish Fox', 'Manor Road Kitchen', 'The Old Hat', 'Limehouse Larder'],
    mains: [
      { name: 'Fish and chips', priceCents: 1650, kind: 'food' },
      { name: 'Bangers and mash', priceCents: 1450, kind: 'food' },
      { name: 'Sunday roast', priceCents: 1850, kind: 'food' },
      { name: 'Chicken pie', priceCents: 1550, kind: 'food' },
      { name: 'Mushroom risotto', priceCents: 1400, kind: 'food', veggie: true },
      { name: 'Halloumi burger', priceCents: 1500, kind: 'food', veggie: true },
      { name: 'Veggie pie', priceCents: 1350, kind: 'food', veggie: true },
    ],
    veggieMains: [
      { name: 'Mushroom risotto', priceCents: 1400, kind: 'food', veggie: true },
      { name: 'Halloumi burger', priceCents: 1500, kind: 'food', veggie: true },
      { name: 'Veggie pie', priceCents: 1350, kind: 'food', veggie: true },
      { name: 'Beetroot salad', priceCents: 1200, kind: 'food', veggie: true },
    ],
    shared: [
      { name: 'Olives', priceCents: 450, kind: 'food', veggie: true },
      { name: 'Garlic bread', priceCents: 500, kind: 'food', veggie: true },
      { name: 'Nduja bites', priceCents: 650, kind: 'food' },
      { name: 'Loaded chips', priceCents: 400, kind: 'food', veggie: true },
    ],
    drinks: [
      { name: 'Pint of bitter', priceCents: 550, kind: 'drink' },
      { name: 'Pint of lager', priceCents: 600, kind: 'drink' },
      { name: 'Gin and tonic', priceCents: 750, kind: 'drink' },
      { name: 'Coke', priceCents: 300, kind: 'drink' },
      { name: 'Elderflower press', priceCents: 350, kind: 'drink' },
    ],
    wines: [
      { name: 'Malbec bottle', priceCents: 2800, kind: 'wine' },
      { name: 'Rioja bottle', priceCents: 3200, kind: 'wine' },
      { name: 'House red bottle', priceCents: 2400, kind: 'wine' },
    ],
    extras: [
      { name: 'Bread basket', priceCents: 300, kind: 'food', veggie: true },
      { name: 'Side salad', priceCents: 400, kind: 'food', veggie: true },
      { name: 'Mash', priceCents: 350, kind: 'food', veggie: true },
    ],
    taxMilliPercent: 0,
    tipMilliPercentChoices: [0],
    serviceMilliPercent: 12500,
    copertoChoices: [0],
    nudgeStep: 8,
  },
  {
    city: { id: 'rome', name: 'Rome', flag: '🇮🇹', currency: '€' },
    restaurants: ['Trattoria Luca', 'Nonna Rita', 'Osteria del Vicolo', 'Al Porto'],
    mains: [
      { name: 'Carbonara', priceCents: 1400, kind: 'food' },
      { name: 'Amatriciana', priceCents: 1300, kind: 'food' },
      { name: 'Saltimbocca', priceCents: 1800, kind: 'food' },
      { name: 'Cacio e pepe', priceCents: 1200, kind: 'food', veggie: true },
      { name: 'Melanzane', priceCents: 1400, kind: 'food', veggie: true },
      { name: 'Risotto ai funghi', priceCents: 1500, kind: 'food', veggie: true },
      { name: 'Ossobuco', priceCents: 2200, kind: 'food' },
    ],
    veggieMains: [
      { name: 'Cacio e pepe', priceCents: 1200, kind: 'food', veggie: true },
      { name: 'Melanzane', priceCents: 1400, kind: 'food', veggie: true },
      { name: 'Risotto ai funghi', priceCents: 1500, kind: 'food', veggie: true },
      { name: 'Insalata mista', priceCents: 900, kind: 'food', veggie: true },
    ],
    shared: [
      { name: 'Antipasti', priceCents: 1400, kind: 'food', veggie: true },
      { name: 'Bruschetta', priceCents: 800, kind: 'food', veggie: true },
      { name: 'Focaccia', priceCents: 600, kind: 'food', veggie: true },
      { name: 'Olives', priceCents: 500, kind: 'food', veggie: true },
    ],
    drinks: [
      { name: 'Peroni', priceCents: 500, kind: 'drink' },
      { name: 'Aperol spritz', priceCents: 700, kind: 'drink' },
      { name: 'Chinotto', priceCents: 300, kind: 'drink' },
      { name: 'Aqua frizzante', priceCents: 200, kind: 'drink' },
    ],
    wines: [
      { name: 'Chianti flask', priceCents: 2200, kind: 'wine' },
      { name: 'Barolo', priceCents: 3800, kind: 'wine' },
      { name: 'House red litre', priceCents: 1600, kind: 'wine' },
    ],
    extras: [
      { name: 'Tiramisu', priceCents: 700, kind: 'food', veggie: true },
      { name: 'Gelato', priceCents: 500, kind: 'food', veggie: true },
      { name: 'Panna cotta', priceCents: 600, kind: 'food', veggie: true },
    ],
    taxMilliPercent: 0,
    tipMilliPercentChoices: [0],
    serviceMilliPercent: 0,
    copertoChoices: [200, 250, 300],
    nudgeStep: 50,
  },
]

function pick<T>(rng: () => number, items: readonly T[]): T {
  return items[randInt(rng, 0, items.length - 1)]!
}

function pickN<T>(rng: () => number, items: readonly T[], n: number): T[] {
  const copy = [...items]
  const out: T[] = []
  for (let i = 0; i < n; i++) {
    const j = randInt(rng, 0, copy.length - 1)
    out.push(copy.splice(j, 1)[0]!)
  }
  return out
}

function sum(ns: number[]): number {
  return ns.reduce((a, b) => a + b, 0)
}

function splitExact(amount: number, n: number): number | null {
  if (n <= 0 || amount % n !== 0) return null
  return amount / n
}

/** milliPercent 20000 is 20%, 8875 is 8.875%, 12500 is 12.5%. */
function applyMilliPercent(cents: number, milliPercent: number): number | null {
  if (milliPercent === 0) return 0
  const product = cents * milliPercent
  if (product % 100_000 !== 0) return null
  return product / 100_000
}

function cloneDish(dish: Dish, owner: number): Item {
  return { name: dish.name, priceCents: dish.priceCents, kind: dish.kind, owner }
}

export function puzzleNumber(date: string): number {
  const day = Date.parse(`${date}T00:00:00Z`)
  const epoch = Date.parse(`${EPOCH_DATE}T00:00:00Z`)
  return Math.round((day - epoch) / 86_400_000) + 1
}

export function previousLondonDate(date: string): string {
  const day = Date.parse(`${date}T00:00:00Z`) - 86_400_000
  return new Date(day).toISOString().slice(0, 10)
}

export function formatMoney(currency: string, cents: number): string {
  const sign = cents < 0 ? '−' : ''
  const abs = Math.abs(cents)
  const whole = Math.floor(abs / 100)
  const frac = String(abs % 100).padStart(2, '0')
  return `${sign}${currency}${whole}.${frac}`
}

export function parseMoney(input: string): number | null {
  const text = input.trim().replace(/[£$€,\s]/g, '')
  if (!text || !/^\d+(\.\d{0,2})?$/.test(text)) return null
  const [whole, frac = ''] = text.split('.')
  return Number(whole) * 100 + Number(frac.padEnd(2, '0').slice(0, 2))
}

export function formatDuration(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000))
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export function milliPercentLabel(milliPercent: number): string {
  return `${milliPercent / 1000}%`
}

export function facesForGuess(guessCents: number[], sharesCents: number[]): Face[] {
  return sharesCents.map((share, i) => {
    const guess = guessCents[i] ?? 0
    if (guess === share) return 'happy'
    return guess > share ? 'mad' : 'sad'
  })
}

export function expandGroupGuess(groups: Group[], groupCents: number[]): number[] {
  const n = groups.reduce((total, group) => total + group.friendIndexes.length, 0)
  const out = Array.from({ length: n }, () => 0)
  groups.forEach((group, i) => {
    const cents = groupCents[i] ?? 0
    for (const index of group.friendIndexes) out[index] = cents
  })
  return out
}

export function shareText(dinner: Dinner, faceRows: Face[][], timeMs: number, won: boolean): string {
  const score = won ? `${faceRows.length}/${MAX_GUESSES}` : `X/${MAX_GUESSES}`
  const rows = faceRows.map((row) => row.map((face) => FACE_EMOJI[face]).join('')).join('\n')
  return `Anal Friends #${dinner.puzzleNumber} ${dinner.city.flag} ${dinner.city.name} · ${score} · ${formatDuration(timeMs)}\n${rows}`
}

export function plainRule(friend: Friend, friends: Friend[]): string {
  const name = friend.name
  switch (friend.personality) {
    case 'easy':
      return `${name} is easy-going. They split the leftover equally, after the special rules.`
    case 'fair':
      return `${name} is fair-minded. They pay for what they ordered, plus an equal share of shared dishes.`
    case 'teetotal':
      return `${name} is not drinking. They pay an equal share of the food and nothing towards drinks.`
    case 'tight':
      return `${name} pays only for their own items.`
    case 'generous': {
      const g = friend.generous
      if (g?.kind === 'percent') return `${name} is covering ${g.percent}% of the whole bill.`
      if (g?.kind === 'cover') {
        const who = friends[g.friendIndex]?.name ?? 'a friend'
        return `${name} said they have got ${who}. ${who} pays nothing.`
      }
      return `${name} is putting extra on their card.`
    }
    case 'wine':
      return `${name} wanted the expensive wine, so they are covering all the wine.`
    case 'birthday':
      return `It is ${name}'s birthday, so they pay nothing. Split their bit across everyone else.`
  }
}

function howBillsWork(spec: CitySpec, tipMilliPercent: number, copertoCents: number): string[] {
  const { city } = spec
  if (city.id === 'nyc') {
    return [
      'Prices are before tax.',
      `NYC sales tax ${milliPercentLabel(spec.taxMilliPercent)} is added on the receipt.`,
      `Tip is ${milliPercentLabel(tipMilliPercent)} of the pre-tax subtotal, already on the bill.`,
      'Tax and tip follow the same split as the food and drink.',
    ]
  }
  if (city.id === 'london') {
    return [
      'Prices already include VAT.',
      'Discretionary service 12.5% is already on the receipt.',
      'Service follows the same split as the food and drink.',
    ]
  }
  return [
    'Prices already include IVA.',
    `Coperto is ${formatMoney(city.currency, copertoCents)} a head, already on the receipt.`,
    'If someone pays nothing, the others split that person\'s cover.',
    'Tight friends pay only their own cover.',
  ]
}

function reasonFor(rng: () => number, friend: Friend, friends: Friend[]): string {
  const name = friend.name
  switch (friend.personality) {
    case 'easy':
      return pick(rng, [`${name} is happy to just split it.`, `${name} does not want a fuss.`, `${name} already reached for the card, then paused.`])
    case 'fair':
      return pick(rng, [`${name} only had a smaller plate, so they want to pay for what they had.`, `${name} is keeping a kind little tally.`])
    case 'teetotal':
      return pick(rng, [`${name} is driving.`, `${name} is on a dry month, still.`, `${name} has an early train.`])
    case 'tight':
      return pick(rng, [`${name} is between jobs.`, `${name} is saving for the flat.`, `${name} paid for the last three taxis.`])
    case 'generous': {
      const g = friend.generous
      if (g?.kind === 'cover') {
        const who = friends[g.friendIndex]?.name ?? 'them'
        return pick(rng, [`${name} just got paid, so they have got ${who}.`, `${name} lost a bet, so they have got ${who}.`])
      }
      if (g?.kind === 'percent') {
        return pick(rng, [`${name} just got paid.`, `${name} said this one is on them, half the bill.`])
      }
      return `${name} just got paid.`
    }
    case 'wine':
      return pick(rng, [
        `${name} wanted the expensive wine, so they are covering all the wine.`,
        `${name} picked the bottle, so the bottle is on them.`,
      ])
    case 'birthday':
      return pick(rng, [`It is ${name}'s birthday. Don't you dare let them pay.`, `${name} is the birthday human tonight.`])
  }
}

function payingIndexes(friends: Friend[]): number[] {
  // Cover is applied after the split, so covered friends still "pay" during assignment.
  return friends.map((_, i) => i).filter((i) => friends[i]!.personality !== 'birthday')
}

function payersForItem(item: Item, friends: Friend[], paying: number[]): number[] | null {
  const tight = (i: number) => friends[i]!.personality === 'tight'
  const teetotal = (i: number) => friends[i]!.personality === 'teetotal'
  const fair = (i: number) => friends[i]!.personality === 'fair'
  const wineGuy = paying.find((i) => friends[i]!.personality === 'wine')

  if (item.kind === 'wine') {
    if (wineGuy !== undefined) return [wineGuy]
    const drinkers = paying.filter((i) => !teetotal(i) && !tight(i))
    return drinkers.length ? drinkers : null
  }

  if (item.kind === 'drink') {
    if (item.owner >= 0 && paying.includes(item.owner) && tight(item.owner)) return [item.owner]
    const drinkers = paying.filter((i) => !teetotal(i) && !tight(i))
    return drinkers.length ? drinkers : null
  }

  if (item.owner === -1) {
    const sharedPayers = paying.filter((i) => !tight(i))
    return sharedPayers.length ? sharedPayers : null
  }

  const owner = item.owner
  const ownerPays = paying.includes(owner)
  if (ownerPays && (tight(owner) || fair(owner))) return [owner]
  if (!ownerPays) {
    const rest = paying.filter((i) => !tight(i) && !fair(i))
    if (rest.length) return rest
    const shared = paying.filter((i) => !tight(i))
    return shared.length ? shared : null
  }
  const rest = paying.filter((i) => !tight(i) && !fair(i))
  return rest.length ? rest : null
}

interface Settlement {
  itemShareCents: number[]
  extraShareCents: number[]
  sharesCents: number[]
  itemPayers: number[][]
}

function settle(
  friends: Friend[],
  items: Item[],
  subtotalCents: number,
  extrasByRateCents: number,
  copertoCents: number,
  copertoTotalCents: number,
  totalCents: number,
): Settlement | null {
  const n = friends.length
  const paying = payingIndexes(friends)
  const itemPayers: number[][] = []
  const itemShareCents = Array.from({ length: n }, () => 0)

  for (const item of items) {
    const payers = payersForItem(item, friends, paying)
    if (!payers) return null
    const each = splitExact(item.priceCents, payers.length)
    if (each === null) return null
    itemPayers.push(payers)
    for (const i of payers) itemShareCents[i]! += each
  }
  if (sum(itemShareCents) !== subtotalCents) return null

  const extraShareCents = Array.from({ length: n }, () => 0)
  if (copertoTotalCents > 0) {
    const tights = paying.filter((i) => friends[i]!.personality === 'tight')
    const others = paying.filter((i) => friends[i]!.personality !== 'tight')
    const leftover = copertoTotalCents - tights.length * copertoCents
    if (leftover < 0) return null
    if (tights.length && leftover > 0 && others.length === 0) return null
    for (const i of tights) extraShareCents[i]! += copertoCents
    if (others.length) {
      const each = splitExact(leftover, others.length)
      if (each === null) return null
      for (const i of others) extraShareCents[i]! += each
    } else if (leftover !== 0) return null
  }

  if (extrasByRateCents > 0) {
    for (let i = 0; i < n; i++) {
      const piece = itemShareCents[i]!
      if (piece === 0) continue
      const product = extrasByRateCents * piece
      if (product % subtotalCents !== 0) return null
      extraShareCents[i]! += product / subtotalCents
    }
  }

  let sharesCents = friends.map((_, i) => itemShareCents[i]! + extraShareCents[i]!)

  const percentFriend = friends.findIndex((f) => f.personality === 'generous' && f.generous?.kind === 'percent')
  if (percentFriend >= 0) {
    const percent = friends[percentFriend]!.generous as { kind: 'percent'; percent: number }
    if ((totalCents * percent.percent) % 100 !== 0) return null
    const gPay = (totalCents * percent.percent) / 100
    const others = paying.filter((i) => i !== percentFriend)
    const oldOthers = totalCents - sharesCents[percentFriend]!
    const newOthers = totalCents - gPay
    if (oldOthers <= 0 || others.length === 0) return null
    const next = [...sharesCents]
    for (const i of others) {
      const product = next[i]! * newOthers
      if (product % oldOthers !== 0) return null
      next[i] = product / oldOthers
    }
    next[percentFriend] = gPay
    sharesCents = next
  }

  for (const [i, friend] of friends.entries()) {
    if (friend.personality !== 'generous' || friend.generous?.kind !== 'cover') continue
    const j = friend.generous.friendIndex
    if (j === i || j < 0 || j >= n) return null
    if (friends[j]!.personality === 'birthday') return null
    sharesCents[i]! += sharesCents[j]!
    sharesCents[j] = 0
  }

  if (sum(sharesCents) !== totalCents) return null
  if (sharesCents.some((c) => c < 0 || !Number.isInteger(c))) return null
  return { itemShareCents, extraShareCents, sharesCents, itemPayers }
}

function groupShares(sharesCents: number[]): Group[] {
  const map = new Map<number, number[]>()
  sharesCents.forEach((cents, i) => {
    const list = map.get(cents) ?? []
    list.push(i)
    map.set(cents, list)
  })
  return [...map.entries()]
    .map(([cents, friendIndexes]) => ({ cents, friendIndexes }))
    .sort((a, b) => a.friendIndexes[0]! - b.friendIndexes[0]!)
}

function extraLabel(spec: CitySpec): string {
  if (spec.city.id === 'nyc') return `tax and tip`
  if (spec.city.id === 'london') return `service`
  return `coperto`
}

function buildSteps(
  spec: CitySpec,
  friends: Friend[],
  items: Item[],
  settled: Settlement,
  subtotalCents: number,
  taxCents: number,
  tipCents: number,
  serviceCents: number,
  copertoCents: number,
  copertoTotalCents: number,
  totalCents: number,
  tipMilliPercent: number,
): StepLine[] {
  const { city } = spec
  const money = (cents: number) => formatMoney(city.currency, cents)
  const steps: StepLine[] = [{ text: 'The receipt', tone: 'person' }]

  for (const item of items) {
    const who = item.owner < 0 ? 'table' : friends[item.owner]?.name
    steps.push({
      text: who ? `${item.name} (${who})` : item.name,
      amountCents: item.priceCents,
      indent: 1,
      tone: 'muted',
    })
  }
  steps.push({ text: 'Subtotal', amountCents: subtotalCents, tone: 'total' })
  if (taxCents) {
    steps.push({
      text: `NYC tax ${milliPercentLabel(spec.taxMilliPercent)}`,
      amountCents: taxCents,
      indent: 1,
    })
  }
  if (tipCents) {
    steps.push({
      text: `Tip ${milliPercentLabel(tipMilliPercent)} of the pre-tax amount`,
      amountCents: tipCents,
      indent: 1,
    })
  }
  if (serviceCents) {
    steps.push({ text: 'Service 12.5%', amountCents: serviceCents, indent: 1 })
  }
  if (copertoTotalCents) {
    steps.push({
      text: `Coperto ${friends.length} × ${money(copertoCents)}`,
      amountCents: copertoTotalCents,
      indent: 1,
    })
  }
  steps.push({ text: 'Total', amountCents: totalCents, tone: 'total' })
  steps.push({ text: 'Who pays what', tone: 'person' })

  const seen = new Set<number>()
  friends.forEach((friend, i) => {
    if (seen.has(i)) return
    const bucket = friends
      .map((_, index) => index)
      .filter((index) => friends[index]!.personality === friend.personality && settled.sharesCents[index] === settled.sharesCents[i])
    for (const index of bucket) seen.add(index)
    const badge = PERSONALITIES[friend.personality].badge
    const names = bucket.map((index) => friends[index]!.name).join(', ')
    const each = settled.sharesCents[i]!
    steps.push({
      text: bucket.length > 1 ? `${badge} ${names} each` : `${badge} ${names}`,
      amountCents: each,
      tone: 'person',
    })
    steps.push({ text: plainRule(friend, friends), indent: 1, tone: 'rule' })
    if (friend.personality === 'easy' && bucket.length > 1) {
      const leftover = settled.itemShareCents[i] ?? 0
      const extra = settled.extraShareCents[i] ?? 0
      if (leftover) {
        steps.push({
          text: 'leftover food and drink',
          amountCents: leftover,
          indent: 2,
          tone: 'muted',
        })
      }
      if (extra) {
        steps.push({
          text: extraLabel(spec),
          amountCents: extra,
          indent: 2,
          tone: 'muted',
        })
      }
      return
    }
    items.forEach((item, itemIndex) => {
      const payers = settled.itemPayers[itemIndex] ?? []
      if (!payers.includes(i)) return
      const portion = item.priceCents / payers.length
      const how = payers.length === 1 ? 'all of' : `1/${payers.length} of`
      steps.push({
        text: `${how} ${item.name}`,
        amountCents: portion,
        indent: 2,
        tone: 'muted',
      })
    })
    const extra = settled.extraShareCents[i] ?? 0
    if (extra) {
      steps.push({
        text: extraLabel(spec),
        amountCents: extra,
        indent: 2,
        tone: 'muted',
      })
    }
  })

  steps.push({ text: 'Check: these add up to the total', amountCents: totalCents, tone: 'total' })
  return steps
}

function specialCount(friends: Friend[]): number {
  return friends.filter((f) => f.personality !== 'easy').length
}

function drinkCentsPaidBy(friendIndex: number, items: Item[], itemPayers: number[][]): number {
  let total = 0
  items.forEach((item, i) => {
    if (item.kind !== 'drink' && item.kind !== 'wine') return
    const payers = itemPayers[i] ?? []
    if (!payers.includes(friendIndex)) return
    total += item.priceCents / payers.length
  })
  return total
}

function wineCentsPaidBy(friendIndex: number, items: Item[], itemPayers: number[][]): number {
  let total = 0
  items.forEach((item, i) => {
    if (item.kind !== 'wine') return
    const payers = itemPayers[i] ?? []
    if (!payers.includes(friendIndex)) return
    total += item.priceCents / payers.length
  })
  return total
}

function ownItemCents(friendIndex: number, items: Item[]): number {
  return sum(items.filter((item) => item.owner === friendIndex).map((item) => item.priceCents))
}

function dinnerIsValid(dinner: Dinner): boolean {
  if (dinner.friends.length < 4 || dinner.friends.length > 8) return false
  if (specialCount(dinner.friends) > 3) return false
  if (dinner.groups.length < 2 || dinner.groups.length > 4) return false
  if (sum(dinner.sharesCents) !== dinner.totalCents) return false
  if (dinner.sharesCents.some((c) => c < 0 || !Number.isInteger(c))) return false
  if (new Set(dinner.groups.map((g) => g.cents)).size !== dinner.groups.length) return false

  dinner.friends.forEach((friend, i) => {
    if (friend.personality === 'birthday' && dinner.sharesCents[i] !== 0) throw new Error('birthday')
    if (friend.personality === 'teetotal' && drinkCentsPaidBy(i, dinner.items, dinner.itemPayers) !== 0) {
      throw new Error('teetotal drinks')
    }
    if (friend.personality === 'tight') {
      const shared = dinner.items.some(
        (item, itemIndex) => item.owner === -1 && (dinner.itemPayers[itemIndex] ?? []).includes(i),
      )
      if (shared) throw new Error('tight shared')
    }
  })

  const wineGuy = dinner.friends.findIndex((f) => f.personality === 'wine')
  if (wineGuy >= 0) {
    const wineTotal = sum(dinner.items.filter((item) => item.kind === 'wine').map((item) => item.priceCents))
    if (wineCentsPaidBy(wineGuy, dinner.items, dinner.itemPayers) !== wineTotal) throw new Error('wine')
    dinner.friends.forEach((_, i) => {
      if (i !== wineGuy && wineCentsPaidBy(i, dinner.items, dinner.itemPayers) !== 0) throw new Error('wine others')
    })
  }

  const generousCover = dinner.friends.find((f) => f.personality === 'generous' && f.generous?.kind === 'cover')
  if (generousCover?.generous?.kind === 'cover') {
    if (dinner.sharesCents[generousCover.generous.friendIndex] !== 0) throw new Error('cover')
  }

  return true
}

function nudgeItems(items: Item[], step: number, extras: Dish[], rng: () => number): void {
  const lastFood = [...items].reverse().find((item) => item.kind === 'food')
  if (lastFood && rng() < 0.6) {
    lastFood.priceCents += step
    return
  }
  items.push(cloneDish(pick(rng, extras), -1))
  items[items.length - 1]!.priceCents = Math.max(step, items[items.length - 1]!.priceCents)
}

function makeFriends(rng: () => number, n: number, specials: PersonalityId[]): Friend[] {
  const names = pickN(rng, NAMES, n)
  const palettes = pickN(rng, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], n)
  const specialSeats = pickN(
    rng,
    Array.from({ length: n }, (_, i) => i),
    specials.length,
  )
  const friends: Friend[] = names.map((name, i) => ({
    name,
    personality: 'easy' as PersonalityId,
    reason: '',
    diet: rng() < 0.22 ? 'veggie' : 'none',
    palette: palettes[i]!,
  }))
  specialSeats.forEach((seat, i) => {
    friends[seat]!.personality = specials[i]!
  })

  const generous = friends.find((f) => f.personality === 'generous')
  if (generous) {
    const others = friends.map((_, i) => i).filter((i) => friends[i] !== generous && friends[i]!.personality !== 'birthday')
    if (!others.length) return friends
    if (rng() < 0.5) {
      generous.generous = { kind: 'percent', percent: 50 }
    } else {
      generous.generous = { kind: 'cover', friendIndex: pick(rng, others) }
    }
  }

  for (const friend of friends) friend.reason = reasonFor(rng, friend, friends)
  return friends
}

function makeItems(rng: () => number, spec: CitySpec, friends: Friend[]): Item[] {
  const items: Item[] = []
  const usedMains = new Set<string>()
  friends.forEach((friend, i) => {
    const pool = friend.diet === 'veggie' ? spec.veggieMains : spec.mains
    const choices = pool.filter((d) => !usedMains.has(d.name))
    const dish = pick(rng, choices.length ? choices : pool)
    usedMains.add(dish.name)
    items.push(cloneDish(dish, i))
  })

  const hasFair = friends.some((f) => f.personality === 'fair')
  const sharedCount = hasFair ? randInt(rng, 1, 2) : randInt(rng, 0, 2)
  const usedShared = new Set<string>()
  for (let i = 0; i < sharedCount; i++) {
    const choices = spec.shared.filter((d) => !usedShared.has(d.name))
    const dish = pick(rng, choices.length ? choices : spec.shared)
    usedShared.add(dish.name)
    items.push(cloneDish(dish, -1))
  }

  const hasWine = friends.some((f) => f.personality === 'wine')
  if (hasWine || rng() < 0.35) items.push(cloneDish(pick(rng, spec.wines), -1))

  const hasTeetotal = friends.some((f) => f.personality === 'teetotal')
  friends.forEach((friend, i) => {
    if (friend.personality === 'teetotal' || friend.personality === 'birthday') return
    const chance = friend.personality === 'tight' ? 0.45 : 0.7
    if (rng() < chance) items.push(cloneDish(pick(rng, spec.drinks), i))
  })
  if (hasTeetotal && !items.some((item) => item.kind === 'drink' || item.kind === 'wine')) {
    const drinker = friends.findIndex((f) => f.personality !== 'teetotal' && f.personality !== 'birthday')
    if (drinker >= 0) items.push(cloneDish(pick(rng, spec.drinks), drinker))
  }

  if (friends.some((f) => f.personality === 'birthday') && rng() < 0.6) {
    items.push(cloneDish(pick(rng, spec.extras), friends.findIndex((f) => f.personality === 'birthday')))
  }

  return items
}

function alignSubtotal(items: Item[], spec: CitySpec, rng: () => number): void {
  const total = () => sum(items.map((item) => item.priceCents))
  const step = spec.nudgeStep
  if (step <= 0) return
  const remainder = total() % step
  if (remainder === 0) return
  const need = step - remainder
  const food = items.find((item) => item.kind === 'food' && item.owner === -1) ?? items.find((item) => item.kind === 'food')
  if (food && need < step) {
    food.priceCents += need
    return
  }
  const extra = cloneDish(pick(rng, spec.extras), -1)
  extra.priceCents = need < extra.priceCents ? extra.priceCents + need : need
  // Keep the city step exact after adding.
  const leftover = (total() + extra.priceCents) % step
  if (leftover) extra.priceCents += step - leftover
  items.push(extra)
}

function tryDinner(rng: () => number, date: string): Dinner | null {
  const spec = pick(rng, CITY_SPECS)
  const n = randInt(rng, 4, 8)
  const template = pick(rng, TEMPLATES)
  if (template.length > n - 1) return null
  const friends = makeFriends(rng, n, template)
  if (specialCount(friends) > 3) return null
  if (friends.some((f) => f.personality === 'generous' && !f.generous)) return null

  const items = makeItems(rng, spec, friends)
  alignSubtotal(items, spec, rng)

  const tipMilliPercent = pick(rng, spec.tipMilliPercentChoices)
  const copertoCents = spec.copertoChoices[0] === 0 ? 0 : pick(rng, spec.copertoChoices)

  for (let bump = 0; bump < 12; bump++) {
    const subtotalCents = sum(items.map((item) => item.priceCents))
    if (subtotalCents <= 0) return null
    const taxCents = applyMilliPercent(subtotalCents, spec.taxMilliPercent)
    const tipCents = applyMilliPercent(subtotalCents, tipMilliPercent)
    const serviceCents = applyMilliPercent(subtotalCents, spec.serviceMilliPercent)
    if (taxCents === null || tipCents === null || serviceCents === null) {
      nudgeItems(items, spec.nudgeStep, spec.extras, rng)
      continue
    }
    const copertoTotalCents = copertoCents * n
    const extrasByRateCents = taxCents + tipCents + serviceCents
    const totalCents = subtotalCents + extrasByRateCents + copertoTotalCents
    const settled = settle(friends, items, subtotalCents, extrasByRateCents, copertoCents, copertoTotalCents, totalCents)
    if (!settled) {
      nudgeItems(items, spec.nudgeStep, spec.extras, rng)
      continue
    }
    const groups = groupShares(settled.sharesCents)
    if (groups.length < 2 || groups.length > 4) {
      nudgeItems(items, spec.nudgeStep, spec.extras, rng)
      continue
    }

    const dinner: Dinner = {
      date,
      puzzleNumber: puzzleNumber(date),
      city: spec.city,
      restaurant: pick(rng, spec.restaurants),
      howBillsWork: howBillsWork(spec, tipMilliPercent, copertoCents),
      taxMilliPercent: spec.taxMilliPercent,
      tipMilliPercent,
      serviceMilliPercent: spec.serviceMilliPercent,
      copertoCents,
      friends,
      items: items.map((item) => ({ ...item })),
      subtotalCents,
      taxCents,
      tipCents,
      serviceCents,
      copertoTotalCents,
      totalCents,
      sharesCents: settled.sharesCents,
      itemShareCents: settled.itemShareCents,
      extraShareCents: settled.extraShareCents,
      itemPayers: settled.itemPayers,
      groups,
      steps: buildSteps(
        spec,
        friends,
        items,
        settled,
        subtotalCents,
        taxCents,
        tipCents,
        serviceCents,
        copertoCents,
        copertoTotalCents,
        totalCents,
        tipMilliPercent,
      ),
    }

    try {
      if (!dinnerIsValid(dinner)) {
        nudgeItems(items, spec.nudgeStep, spec.extras, rng)
        continue
      }
    } catch {
      nudgeItems(items, spec.nudgeStep, spec.extras, rng)
      continue
    }
    return dinner
  }
  return null
}

function fallbackDinner(date: string): Dinner {
  // A known exact London split, used only if the random search never lands.
  const spec = CITY_SPECS[1]!
  const friends: Friend[] = [
    { name: 'Priya', personality: 'birthday', reason: "It is Priya's birthday. Don't you dare let them pay.", diet: 'none', palette: 2 },
    { name: 'Jo', personality: 'easy', reason: 'Jo is happy to just split it.', diet: 'veggie', palette: 0 },
    { name: 'Tom', personality: 'easy', reason: 'Tom does not want a fuss.', diet: 'none', palette: 1 },
    { name: 'Ben', personality: 'easy', reason: 'Ben already reached for the card, then paused.', diet: 'none', palette: 3 },
  ]
  const items: Item[] = [
    { name: 'Halloumi burger', priceCents: 1500, kind: 'food', owner: 0 },
    { name: 'Mushroom risotto', priceCents: 1400, kind: 'food', owner: 1 },
    { name: 'Sunday roast', priceCents: 1850, kind: 'food', owner: 2 },
    { name: 'Fish and chips', priceCents: 1650, kind: 'food', owner: 3 },
    { name: 'Olives', priceCents: 1600, kind: 'food', owner: -1 },
  ]
  const subtotalCents = sum(items.map((item) => item.priceCents))
  const serviceCents = subtotalCents / 8
  const totalCents = subtotalCents + serviceCents
  const settled = settle(friends, items, subtotalCents, serviceCents, 0, 0, totalCents)
  if (!settled) throw new Error('fallback dinner failed')
  return {
    date,
    puzzleNumber: puzzleNumber(date),
    city: spec.city,
    restaurant: 'The Peckish Fox',
    howBillsWork: howBillsWork(spec, 0, 0),
    taxMilliPercent: 0,
    tipMilliPercent: 0,
    serviceMilliPercent: 12500,
    copertoCents: 0,
    friends,
    items,
    subtotalCents,
    taxCents: 0,
    tipCents: 0,
    serviceCents,
    copertoTotalCents: 0,
    totalCents,
    sharesCents: settled.sharesCents,
    itemShareCents: settled.itemShareCents,
    extraShareCents: settled.extraShareCents,
    itemPayers: settled.itemPayers,
    groups: groupShares(settled.sharesCents),
    steps: buildSteps(spec, friends, items, settled, subtotalCents, 0, 0, serviceCents, 0, 0, totalCents, 0),
  }
}

/** The daily dinner: the same receipt for everyone on a London date. */
export function buildAnalFriends(date: string): Dinner {
  const rng = mulberry32(seedFromString(`day26-anal-friends-${date}`))
  for (let i = 0; i < 2500; i++) {
    const dinner = tryDinner(rng, date)
    if (dinner) return dinner
  }
  return fallbackDinner(date)
}

export function stillToPay(dinner: Dinner, groupCents: Array<number | null>): number | null {
  let paid = 0
  for (const [i, group] of dinner.groups.entries()) {
    const cents = groupCents[i]
    if (cents === null || cents === undefined) return null
    paid += cents * group.friendIndexes.length
  }
  return dinner.totalCents - paid
}

export { ownItemCents, drinkCentsPaidBy, wineCentsPaidBy }
