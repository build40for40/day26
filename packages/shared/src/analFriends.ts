import { isDateString, randomPuzzleSeed, resolvePuzzleSeed, seededRng } from './daily'
import { cleanName } from './scores'

/*
 * Anal Friends: five quick bills a day, the same for everyone. Each bill is a short
 * receipt from somewhere in London, a few friends, a one-line story and one question
 * with one answer, about 30 seconds of mental maths each.
 *
 * Dinner comes up 2 to 4 times a game, and the other bills rotate through the café,
 * the pub, a club, a takeaway and brunch. To add a venue, add it to VenueId, VENUES
 * and GENERATORS. Money is whole pence.
 */

type Rng = () => number

export type HairStyle = 'short' | 'long' | 'bob' | 'bun' | 'afro' | 'bald' | 'spiky' | 'cap' | 'hijab'
export type VenueId = 'dinner' | 'cafe' | 'pub' | 'club' | 'takeaway' | 'brunch'

export interface Money {
  symbol: string
  /** Digits after the point: 2 for pence. */
  minor: number
}

export interface Look {
  skin: number
  hair: number
  hairStyle: HairStyle
  shirt: number
  glasses: boolean
  beard?: boolean
  earrings?: boolean
}

export interface Friend {
  name: string
  look: Look
  /** Wears a party hat. */
  birthday?: boolean
}

export interface Line {
  name: string
  qty: number
  price: number
  /** Who ordered it, when that matters for the question. */
  who?: string
}

export interface Round {
  venue: VenueId
  place: string
  friends: Friend[]
  /** The friend the question is about, or -1 for the whole group. */
  target: number
  /** The setup, a sentence each. */
  story: string[]
  lines: Line[]
  /** Whether the receipt prints its total. Off when the total is the question. */
  showTotal: boolean
  question: string
  answer: number
  working: string[]
}

export interface DailyGame {
  date: string
  number: number
  rounds: Round[]
}

export const LAUNCH_DATE = '2026-12-07'
export const ROUNDS_PER_GAME = 5
export const POINTS_PER_BILL = 100
/**
 * Timer settings: seconds a bill and points for each right bill. There's always a clock,
 * because the clock is what makes it exciting. The shorter it is, the more it's worth.
 */
export const TIMERS: readonly { seconds: number; points: number; label: string }[] = [
  { seconds: 60, points: 125, label: 'Easy' },
  { seconds: 30, points: 200, label: 'Hard' },
  { seconds: 15, points: 300, label: 'Super hard' },
]
/** Games saved when there was no timer or a 45 second one still score what they did then. */
const OLD_TIMERS: Record<number, number> = { 0: POINTS_PER_BILL, 45: 150 }
/** Points for a right bill with this timer. */
export const pointsPerBill = (seconds: number) =>
  TIMERS.find((t) => t.seconds === seconds)?.points ?? OLD_TIMERS[seconds] ?? POINTS_PER_BILL
export const GBP: Money = { symbol: '£', minor: 2 }

export const VENUES: Record<VenueId, { name: string; emoji: string; places: string[] }> = {
  dinner: { name: 'Dinner', emoji: '🍝', places: ['The Wonky Goose', 'Smoke & Salt', 'The Dog & Trombone', 'Corner Bistro', 'The Dining Room', 'Plates & Mates'] },
  cafe: { name: 'Café', emoji: '☕', places: ['Bean There', 'The Daily Grind', 'Brew & Bun', 'Flat White Lies'] },
  pub: { name: 'Pub', emoji: '🍺', places: ['The Crown & Crumpet', 'The Pearly King', 'The Hare & Hangover', 'The Rusty Anchor'] },
  club: { name: 'Club', emoji: '🪩', places: ['Basement 45', 'Fabrique', 'The Glitter Box', 'Night Owl'] },
  takeaway: { name: 'Takeaway', emoji: '🥡', places: ['Night Bite', 'Munchies Express', 'The 24 Hour Kitchen'] },
  brunch: { name: 'Brunch', emoji: '🥂', places: ['Eggs & Bubbles', 'The Avo Club', 'Sunday Best', 'Brunch Club E8'] },
}

/*
 * The regulars: 25 friends with fixed names and looks, so the same faces keep turning up
 * across the week. Skin 0 to 4 runs light to dark. Hair: 0 dark brown, 1 brown, 2 auburn,
 * 3 blonde, 4 black, 5 grey, 6 ginger. Shirts are 8 colours.
 */
type Regular = readonly [name: string, look: Look]
const L = (skin: number, hair: number, hairStyle: HairStyle, shirt: number, extra: Partial<Look> = {}): Look => ({
  skin, hair, hairStyle, shirt, glasses: false, ...extra,
})
export const CAST: readonly Regular[] = [
  ['Priya', L(2, 4, 'long', 5, { earrings: true })],
  ['Mei', L(0, 4, 'bob', 6, { glasses: true })],
  ['Rosa', L(1, 1, 'long', 0, { earrings: true })],
  ['Zara', L(3, 4, 'bun', 4, { earrings: true })],
  ['Nia', L(4, 4, 'afro', 2, { earrings: true })],
  ['Ivy', L(0, 3, 'long', 3)],
  ['Hana', L(1, 0, 'bob', 7)],
  ['Noor', L(2, 4, 'hijab', 1)],
  ['Bea', L(0, 6, 'bun', 3, { glasses: true })],
  ['Amara', L(4, 4, 'bun', 7, { earrings: true })],
  ['Esme', L(0, 2, 'bob', 4)],
  ['Ines', L(1, 0, 'long', 6, { earrings: true })],
  ['Tom', L(0, 1, 'short', 1)],
  ['Kofi', L(4, 4, 'short', 2, { beard: true })],
  ['Ali', L(2, 4, 'short', 3, { beard: true })],
  ['Dev', L(2, 4, 'spiky', 7)],
  ['Finn', L(0, 6, 'short', 3)],
  ['Leo', L(1, 0, 'spiky', 0)],
  ['Raj', L(3, 5, 'bald', 1, { glasses: true })],
  ['Yusuf', L(3, 4, 'short', 6, { beard: true })],
  ['Olu', L(4, 4, 'cap', 4)],
  ['Luca', L(1, 0, 'short', 5, { beard: true })],
  ['Gus', L(0, 5, 'bald', 2, { beard: true })],
  ['Theo', L(0, 3, 'cap', 0, { glasses: true })],
  ['Sam', L(2, 1, 'short', 4, { glasses: true })],
]

const pick = <T>(r: Rng, a: readonly T[]): T => a[Math.floor(r() * a.length)]!
const shuffle = <T>(r: Rng, a: readonly T[]): T[] => {
  const out = a.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}
const between = (r: Rng, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1))
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
export const lineTotal = (l: Line) => l.price * l.qty
const F = (x: number) => formatMoney(x, GBP)

export function dinnerNumber(date: string): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${LAUNCH_DATE}T00:00:00Z`)) / 864e5) + 1
}

/** The day before a YYYY-MM-DD date. */
export function previousDate(date: string): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) - 864e5).toISOString().slice(0, 10)
}

/** Bonus games from before launch, so the archive has plenty in it from day one. */
export const BONUS_GAMES = 100
/** What unlocking one archive game costs, in pence. */
export const ARCHIVE_PRICE_PENCE = 100

const shiftDate = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 864e5).toISOString().slice(0, 10)
const ARCHIVE_START = shiftDate(LAUNCH_DATE, -BONUS_GAMES)

/** Every game you can buy on `today`: every earlier day back to the first bonus game, newest first. */
export function archiveDates(today: string): string[] {
  const dates: string[] = []
  for (let d = previousDate(today); d >= ARCHIVE_START; d = previousDate(d)) dates.push(d)
  return dates
}

/** A past day's game that's in the archive. Today's game is always free, so it never is. */
export const isArchiveDate = (date: unknown, today: string): date is string =>
  typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= ARCHIVE_START && date < today && shiftDate(date, 0) === date

/** "#3" for a real day, "Bonus 12" for the games from before launch (Bonus 1 is the day before). */
export const gameLabel = (number: number) => (number >= 1 ? `#${number}` : `Bonus ${1 - number}`)

export function formatMoney(amount: number, money: Money = GBP, withSymbol = true): string {
  const f = new Intl.NumberFormat('en-GB', { minimumFractionDigits: money.minor, maximumFractionDigits: money.minor })
  return (amount < 0 ? '−' : '') + (withSymbol ? money.symbol : '') + f.format(Math.abs(amount) / 10 ** money.minor)
}

/** Reads "12.50", "£12.50", "12,50" or "1,234.50" into minor units. Null if it isn't a number. */
export function parseMoney(text: string, money: Money = GBP): number | null {
  let t = text.replace(/[^\d.,]/g, '')
  if (!/\d/.test(t)) return null
  if (t.includes(',') && !t.includes('.') && /,\d{1,2}$/.test(t)) t = t.replace(/,(\d{1,2})$/, '.$1')
  t = t.replace(/,/g, '')
  if ((t.match(/\./g) ?? []).length > 1) return null
  const v = Number(t)
  return Number.isFinite(v) ? Math.round(v * 10 ** money.minor) : null
}

// Menus, in pence. Kept to round-ish prices so the sums work in your head.
type Dish = readonly [string, number]
const DINNER_MAINS: Dish[] = [
  ['Fish & chips', 1600], ['Steak frites', 2400], ['Mushroom risotto', 1450], ['Chicken katsu', 1500],
  ['Lamb curry', 1700], ['Burger', 1400], ['Carbonara', 1350], ['Veggie Wellington', 1800], ['Ribeye', 2800],
  ['Sea bass', 2100], ['Halloumi salad', 1200], ['Pie & mash', 1500],
]
const DINNER_DRINKS: Dish[] = [['Pint', 650], ['Glass of red', 800], ['Glass of white', 750], ['G&T', 900], ['Spritz', 950]]
const DINNER_SHARED: Dish[] = [['Garlic bread', 600], ['Chips', 500], ['Calamari', 900], ['Nachos', 1200], ['Olives', 450], ['Halloumi fries', 800]]
const COFFEES: Dish[] = [['Flat white', 340], ['Oat latte', 380], ['Cappuccino', 350], ['Americano', 300], ['Chai latte', 360], ['Mocha', 390]]
const PASTRIES: Dish[] = [['Croissant', 280], ['Cinnamon bun', 350], ['Banana bread', 320], ['Pain au chocolat', 300], ['Toastie', 650]]
const PUB_DRINKS: Dish[] = [['Pint of lager', 680], ['Pint of IPA', 720], ['Guinness', 690], ['Cider', 650], ['G&T', 950], ['Lime & soda', 250], ['Small white wine', 700]]
const CLUB_BOTTLES: Dish[] = [['Bottle of prosecco', 6000], ['Bottle of vodka', 12000], ['Bottle of champagne', 15000], ['Bucket of beers', 4800]]
const TAKEAWAY_MAINS: Dish[] = [
  ['Chicken tikka', 1150], ['Lamb bhuna', 1250], ['Sweet & sour chicken', 950], ['Pad thai', 1100], ['Margherita', 1200],
  ['Pepperoni pizza', 1400], ['Bao (3)', 900],
]
const TAKEAWAY_SIDES: Dish[] = [['Egg fried rice', 450], ['Naan', 350], ['Spring rolls', 500], ['Chips', 300]]
const BRUNCH_SIDES: Dish[] = [['Hash browns', 500], ['Extra bacon', 400], ['Avocado', 300], ['Halloumi', 450], ['Mushrooms', 350]]

const line = (d: Dish, who?: string, qty = 1): Line => ({ name: d[0], price: d[1], qty, who })

interface Ctx {
  r: Rng
  /** Regulars already out today, so every bill has new faces. */
  used: Set<string>
}

/** n regulars for a bill, avoiding anyone already out today where possible. */
function gang(ctx: Ctx, n: number): Friend[] {
  const free = CAST.filter(([name]) => !ctx.used.has(name))
  const picked = shuffle(ctx.r, free.length >= n ? free : CAST).slice(0, n)
  for (const [name] of picked) ctx.used.add(name)
  return picked.map(([name, look]) => ({ name, look: { ...look } }))
}

const plus = (parts: number[]) => (parts.length > 1 ? `${parts.map(F).join(' + ')} = ${F(sum(parts))}` : F(parts[0] ?? 0))

type DinnerKind = 'fair' | 'birthday' | 'teetotal' | 'tight'
type Gen = (ctx: Ctx, kind?: DinnerKind) => Omit<Round, 'venue' | 'place'> | null

/** Dinner: everyone has a main, some have a drink, and something for the table. */
const dinner: Gen = (ctx, kind = 'fair') => {
  const { r } = ctx
  const n = between(r, 3, 4)
  const friends = gang(ctx, n)
  const t = Math.floor(r() * n)
  const other = (t + 1 + Math.floor(r() * (n - 1))) % n
  const mains = friends.map((f) => line(pick(r, DINNER_MAINS), f.name))
  const drinks = friends.flatMap((f, i) => (kind === 'teetotal' && i === t) || r() < 0.4 ? [] : [line(pick(r, DINNER_DRINKS), f.name)])
  const shared = line(pick(r, DINNER_SHARED))
  const lines = [...mains, ...drinks, shared]
  const total = sum(lines.map(lineTotal))
  const own = (i: number) => lines.filter((l) => l.who === friends[i]!.name).map(lineTotal)
  const T = friends[t]!.name

  switch (kind) {
    case 'fair': {
      if (shared.price % n) return null
      const mine = own(t)
      const answer = sum(mine) + shared.price / n
      return {
        friends, target: t, lines, showTotal: true,
        story: [`${T} is fair-minded: pays for what they had, plus an equal share of the ${shared.name.toLowerCase()}.`],
        question: `What does ${T} owe?`, answer,
        working: [`${T}'s own: ${plus(mine)}`, `${shared.name} ${F(shared.price)} ÷ ${n} = ${F(shared.price / n)}`, `${F(sum(mine))} + ${F(shared.price / n)} = ${F(answer)}`],
      }
    }
    case 'birthday': {
      if (total % (n - 1)) return null
      friends[other]!.birthday = true
      const B = friends[other]!.name
      return {
        friends, target: t, lines, showTotal: true,
        story: [`It's ${B}'s birthday, so ${B} pays nothing.`, 'Everyone else splits the whole bill evenly.'],
        question: `What does ${T} owe?`, answer: total / (n - 1),
        working: [`Total ${F(total)} ÷ ${n - 1} people = ${F(total / (n - 1))}`],
      }
    }
    case 'teetotal': {
      const food = [...mains, shared].map(lineTotal)
      if (sum(food) % n) return null
      return {
        friends, target: t, lines, showTotal: true,
        story: [`${T} doesn't drink, so pays an equal share of the food only (mains and ${shared.name.toLowerCase()}).`],
        question: `What does ${T} owe?`, answer: sum(food) / n,
        working: [`Food: ${plus(food)}`, `${F(sum(food))} ÷ ${n} = ${F(sum(food) / n)}`],
      }
    }
    case 'tight': {
      const mine = own(other)
      const rest = total - sum(mine)
      if (rest % (n - 1)) return null
      const K = friends[other]!.name
      return {
        friends, target: t, lines, showTotal: true,
        story: [`${K} is skint till payday and only pays for their own order.`, 'Everyone else splits the rest evenly.'],
        question: `What does ${T} owe?`, answer: rest / (n - 1),
        working: [`${K}'s order: ${plus(mine)}`, `${F(total)} − ${F(sum(mine))} = ${F(rest)}`, `${F(rest)} ÷ ${n - 1} = ${F(rest / (n - 1))}`],
      }
    }
  }
}

/** Café: one friend gets the coffees in, or pays for everything with a note. */
const cafe: Gen = (ctx) => {
  const { r } = ctx
  const n = between(r, 2, 4)
  const friends = gang(ctx, n)
  const t = Math.floor(r() * n)
  const T = friends[t]!.name
  const coffees = friends.map((f) => line(pick(r, COFFEES), f.name))
  const food = friends.flatMap((f) => (r() < 0.6 ? [line(pick(r, PASTRIES), f.name)] : []))
  const lines = [...coffees, ...food]
  const total = sum(lines.map(lineTotal))
  if (r() < 0.5) {
    const mine = food.filter((l) => l.who === T).map(lineTotal)
    const cups = coffees.map(lineTotal)
    const answer = sum(cups) + sum(mine)
    return {
      friends, target: t, lines, showTotal: true,
      story: [`${T} said "I'll get the coffees". Everyone pays for their own food.`],
      question: `What does ${T} pay?`, answer,
      working: [`Coffees: ${plus(cups)}`, ...(mine.length ? [`${T}'s food: ${F(sum(mine))}`, `${F(sum(cups))} + ${F(sum(mine))} = ${F(answer)}`] : [`${T} had no food, so ${T} pays ${F(answer)}`])],
    }
  }
  const note = total <= 1800 ? 2000 : total <= 4500 ? 5000 : null
  if (!note) return null
  return {
    friends, target: t, lines, showTotal: false,
    story: [`${T} pays for everything with a ${F(note).replace('.00', '')} note.`],
    question: `How much change does ${T} get?`, answer: note - total,
    working: [`Total: ${plus(lines.map(lineTotal))}`, `${F(note)} − ${F(total)} = ${F(note - total)}`],
  }
}

/** Pub: someone's round. The tab doesn't print a total, that's the question. */
const pub: Gen = (ctx) => {
  const { r } = ctx
  const kinds = shuffle(r, PUB_DRINKS).slice(0, between(r, 2, 3))
  const qtys = kinds.map(() => between(r, 1, 3))
  const n = sum(qtys)
  if (n < 3 || n > 6) return null
  const friends = gang(ctx, Math.min(n, 5))
  const t = Math.floor(r() * friends.length)
  const T = friends[t]!.name
  const lines = kinds.map((d, i) => line(d, undefined, qtys[i]))
  const total = sum(lines.map(lineTotal))
  const parts = lines.map((l) => (l.qty > 1 ? `${l.qty} × ${F(l.price)} = ${F(lineTotal(l))}` : `${l.name} ${F(l.price)}`))
  if (r() < 0.5 || total >= 5000) {
    return {
      friends, target: t, lines, showTotal: false,
      story: [`It's ${T}'s round.`],
      question: `How much is the round?`, answer: total,
      working: [...parts, `Together: ${F(total)}`],
    }
  }
  return {
    friends, target: t, lines, showTotal: false,
    story: [`It's ${T}'s round, and ${T} hands over a £50 note.`],
    question: `How much change does ${T} get?`, answer: 5000 - total,
    working: [...parts, `Together: ${F(total)}`, `£50.00 − ${F(total)} = ${F(5000 - total)}`],
  }
}

/** Club: one friend paid entry for everyone and a bottle for the table. Everyone pays them back. */
const club: Gen = (ctx) => {
  const { r } = ctx
  const n = between(r, 3, 5)
  const friends = gang(ctx, n)
  const t = Math.floor(r() * n)
  const T = friends[t]!.name
  const entry = pick(r, [1000, 1200, 1500, 2000])
  const bottle = pick(r, CLUB_BOTTLES)
  if (bottle[1] % n) return null
  const lines = [line(['Entry', entry], undefined, n), line(bottle)]
  const answer = entry + bottle[1] / n
  return {
    friends, target: -1, lines, showTotal: true,
    story: [`${T} paid everyone's entry and a ${bottle[0].toLowerCase()} for the table.`, `Everyone pays ${T} back an equal share, ${T} included.`],
    question: `What's each person's share?`, answer,
    working: [`Entry is ${F(entry)} each`, `${bottle[0]} ${F(bottle[1])} ÷ ${n} = ${F(bottle[1] / n)}`, `${F(entry)} + ${F(bottle[1] / n)} = ${F(answer)}`],
  }
}

/** Takeaway: own food, with the delivery and service fees split evenly. */
const takeaway: Gen = (ctx) => {
  const { r } = ctx
  const n = between(r, 3, 4)
  const friends = gang(ctx, n)
  const t = Math.floor(r() * n)
  const T = friends[t]!.name
  // A main each, and maybe a side.
  const food = friends.flatMap((f) => {
    const order = [pick(r, TAKEAWAY_MAINS)]
    if (r() < 0.5) order.push(pick(r, TAKEAWAY_SIDES))
    return order.map((d) => line(d, f.name))
  })
  const fees = [line(['Delivery fee', pick(r, [199, 249, 299, 349])]), line(['Service fee', pick(r, [99, 149, 199])])]
  const feeTotal = sum(fees.map(lineTotal))
  if (feeTotal % n) return null
  const mine = food.filter((l) => l.who === T).map(lineTotal)
  const answer = sum(mine) + feeTotal / n
  return {
    friends, target: t, lines: [...food, ...fees], showTotal: true,
    story: ['Everyone pays for their own food, and the fees are split evenly.'],
    question: `What does ${T} owe?`, answer,
    working: [`${T}'s food: ${plus(mine)}`, `Fees: ${plus(fees.map(lineTotal))} ÷ ${n} = ${F(feeTotal / n)}`, `${F(sum(mine))} + ${F(feeTotal / n)} = ${F(answer)}`],
  }
}

/** Brunch: bottomless or food only, plus extra sides split evenly. */
const brunch: Gen = (ctx) => {
  const { r } = ctx
  const n = between(r, 3, 4)
  const friends = gang(ctx, n)
  const dry = Math.floor(r() * n)
  const t = r() < 0.6 ? dry : (dry + 1) % n
  const T = friends[t]!.name
  const bottomless = pick(r, [3200, 3500, 3800])
  const foodOnly = pick(r, [1800, 2000, 2200])
  const sides = shuffle(r, BRUNCH_SIDES).slice(0, between(r, 1, 2)).map((d) => line(d))
  const sideTotal = sum(sides.map(lineTotal))
  if (sideTotal % n) return null
  const D = friends[dry]!.name
  const lines = [line(['Bottomless brunch', bottomless], undefined, n - 1), line(['Brunch, no booze', foodOnly], D), ...sides]
  const mineBase = t === dry ? foodOnly : bottomless
  const answer = mineBase + sideTotal / n
  return {
    friends, target: t, lines, showTotal: true,
    story: [`${D} isn't drinking, so has the brunch without the booze.`, 'Extra sides are split evenly.'],
    question: `What does ${T} owe?`, answer,
    working: [`${T}'s brunch: ${F(mineBase)}`, `Sides: ${plus(sides.map(lineTotal))} ÷ ${n} = ${F(sideTotal / n)}`, `${F(mineBase)} + ${F(sideTotal / n)} = ${F(answer)}`],
  }
}

const GENERATORS: Record<VenueId, Gen> = { dinner, cafe, pub, club, takeaway, brunch }

/**
 * Generates five Anal Friends bills.
 * - A `YYYY-MM-DD` date maps deterministically to one of the 365 set daily puzzle inputs (`day-001`..`day-365`).
 * - A canonical `day-NNN` input or a random seed from `randomPuzzleSeed()` is used directly.
 * - A variant serves a different game, for testing.
 */
export function generateGame(dateOrSeed: string, variant = ''): DailyGame {
  const resolved = resolvePuzzleSeed(dateOrSeed)
  const r = seededRng(`anal-friends:v3:${resolved}${variant ? `:${variant}` : ''}`)
  const dinners = between(r, 2, 4)
  const others = shuffle(r, ['cafe', 'pub', 'club', 'takeaway', 'brunch'] as VenueId[]).slice(0, ROUNDS_PER_GAME - dinners)
  const order = shuffle(r, [...Array<VenueId>(dinners).fill('dinner'), ...others])
  const dinnerKinds = shuffle(r, ['fair', 'birthday', 'teetotal', 'tight'] as DinnerKind[])
  const ctx: Ctx = { r, used: new Set() }
  let d = 0
  const usedPlaces = new Set<string>()
  const rounds = order.map((venue) => {
    const kind = venue === 'dinner' ? dinnerKinds[d++] : undefined
    for (let attempt = 0; attempt < 500; attempt++) {
      const before = new Set(ctx.used)
      const made = GENERATORS[venue](ctx, kind)
      if (made && Number.isInteger(made.answer) && made.answer > 0) {
        const places = VENUES[venue].places.filter((p) => !usedPlaces.has(p))
        const place = pick(r, places.length ? places : VENUES[venue].places)
        usedPlaces.add(place)
        return { venue, place, ...made }
      }
      ctx.used = before
    }
    throw new Error(`No ${venue} bill came out for ${dateOrSeed}`)
  })
  const dayMatch = /^day-(\d+)$/.exec(dateOrSeed)
  const number = isDateString(dateOrSeed) ? dinnerNumber(dateOrSeed) : dayMatch ? Number(dayMatch[1]) : 0
  return { date: dateOrSeed, number, rounds }
}

/** Generates a fresh random five-bill Anal Friends game for signed-in "Play again" replays. */
export function generateRandomAnalFriendsGame(seed: string = randomPuzzleSeed('anal-friends')): DailyGame {
  return generateGame(seed)
}

export interface RoundResult {
  /** What the player typed, or null if the timer ran out. */
  answer: number | null
  seconds: number
}

/** How many bills were right. */
export function billsRight(game: DailyGame, results: readonly RoundResult[]): number {
  return results.filter((x, i) => x.answer === game.rounds[i]?.answer).length
}

/** Bills right times the points the timer setting is worth. */
export function gamePoints(game: DailyGame, results: readonly RoundResult[], timerSeconds: number): number {
  return billsRight(game, results) * pointsPerBill(timerSeconds)
}

export function shareText(game: DailyGame, results: readonly RoundResult[], timerSeconds: number): string {
  const right = billsRight(game, results)
  const secs = Math.round(sum(results.map((x) => x.seconds)))
  const time = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`
  const row = game.rounds.map((rd, i) => `${VENUES[rd.venue].emoji}${results[i]?.answer === rd.answer ? '😊' : '😢'}`).join(' ')
  const label = isDateString(game.date) || /^day-\d+$/.test(game.date) ? gameLabel(game.number) : 'Random'
  return `Anal Friends ${label} · ${right}/${game.rounds.length} · ${gamePoints(game, results, timerSeconds)} pts · ${timerSeconds ? `⏱${timerSeconds}s · ` : ''}${time}\n${row}`
}

/** What the score screen posts to the leaderboard. The Worker works out the score itself from these. */
export interface AnalFriendsScoreSubmission {
  date: string
  name: string
  /** Seconds a bill on the clock: one of TIMERS. */
  timer: number
  results: RoundResult[]
}

export interface AnalFriendsScore {
  date: string
  name: string
  timer: number
  billsRight: number
  points: number
  totalMs: number
}

/**
 * Checks a posted game and scores it. `today` is the London date, because only today's real game
 * can go on the board. The day's bills are the same for everyone, so they're rebuilt here and the
 * answers marked against them: the page never says how many it got right. Null if anything's off.
 */
export function parseAnalFriendsScore(body: unknown, today: string): AnalFriendsScore | null {
  if (typeof body !== 'object' || body === null) return null
  const { date, name, timer, results } = body as Record<string, unknown>
  if (date !== today || typeof name !== 'string' || !cleanName(name)) return null
  if (typeof timer !== 'number' || !TIMERS.some((t) => t.seconds === timer)) return null
  if (!Array.isArray(results) || results.length !== ROUNDS_PER_GAME) return null
  const clean: RoundResult[] = []
  for (const r of results as unknown[]) {
    if (typeof r !== 'object' || r === null) return null
    const { answer, seconds } = r as Record<string, unknown>
    if (answer !== null && !(Number.isSafeInteger(answer) && (answer as number) >= 0)) return null
    // A bill can't take longer than its clock (a little slack for the last tick), and nobody
    // reads a receipt and types an answer in under a second, so time can't win a tie by script.
    if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds > timer + 1) return null
    if (seconds < (answer === null ? 0 : 1)) return null
    clean.push({ answer: answer as number | null, seconds })
  }
  const game = generateGame(today)
  return {
    date: today,
    name: cleanName(name),
    timer,
    billsRight: billsRight(game, clean),
    points: gamePoints(game, clean, timer),
    totalMs: Math.round(clean.reduce((a, r) => a + r.seconds, 0) * 1000),
  }
}
