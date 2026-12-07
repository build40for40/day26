import { mulberry32, seedFromString } from './daily'

/*
 * Anal Friends: five quick bills a day, the same for everyone. Each bill is a short
 * receipt from somewhere in London, a few friends, a one-line story and one question
 * with one answer. About 30 seconds each.
 *
 * Dinner comes up 2 to 4 times a game, and the other bills rotate through the café,
 * the pub, a club, a takeaway and brunch. To add a venue, add it to VenueId, VENUES
 * and GENERATORS. Money is whole pence.
 */

type Rng = () => number

export type HairStyle = 'short' | 'long' | 'bun' | 'afro' | 'bald' | 'spiky' | 'cap'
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
/** The countdown per bill when the timer is on. It's also the difficulty target: a bill should take about this long. */
export const ROUND_SECONDS = 30
export const POINTS_PER_BILL = 100
/** Playing against the clock is worth 50% more. */
export const TIMER_BONUS = 1.5
export const GBP: Money = { symbol: '£', minor: 2 }

export const VENUES: Record<VenueId, { name: string; emoji: string; places: string[] }> = {
  dinner: { name: 'Dinner', emoji: '🍝', places: ['The Wonky Goose', 'Smoke & Salt', 'The Dog & Trombone', 'Corner Bistro', 'The Dining Room', 'Plates & Mates'] },
  cafe: { name: 'Café', emoji: '☕', places: ['Bean There', 'The Daily Grind', 'Brew & Bun', 'Flat White Lies'] },
  pub: { name: 'Pub', emoji: '🍺', places: ['The Crown & Crumpet', 'The Pearly King', 'The Hare & Hangover', 'The Rusty Anchor'] },
  club: { name: 'Club', emoji: '🪩', places: ['Basement 45', 'Fabrique', 'The Glitter Box', 'Night Owl'] },
  takeaway: { name: 'Takeaway', emoji: '🥡', places: ['Night Bite', 'Munchies Express', 'The 24 Hour Kitchen'] },
  brunch: { name: 'Brunch', emoji: '🥂', places: ['Eggs & Bubbles', 'The Avo Club', 'Sunday Best', 'Brunch Club E8'] },
}

const NAMES = [
  'Jo', 'Tom', 'Sam', 'Priya', 'Kofi', 'Mei', 'Ali', 'Rosa', 'Dev', 'Ana', 'Finn', 'Zara', 'Leo', 'Nia', 'Raj', 'Ivy',
  'Max', 'Yusuf', 'Hana', 'Olu', 'Bea', 'Kit', 'Luca', 'Ines', 'Tariq', 'Noor', 'Cal', 'Femi', 'Ben', 'Gus', 'Amara',
  'Theo', 'Lola', 'Ravi', 'Esme', 'Jonah',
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

// Menus, in pence. Every price is whole pounds or 50p, so a bill works in your head in about 30 seconds.
type Dish = readonly [string, number]
const DINNER_MAINS: Dish[] = [
  ['Fish & chips', 1600], ['Steak frites', 2400], ['Mushroom risotto', 1400], ['Chicken katsu', 1500],
  ['Lamb curry', 1700], ['Burger', 1400], ['Carbonara', 1300], ['Veggie Wellington', 1800], ['Ribeye', 2800],
  ['Sea bass', 2100], ['Halloumi salad', 1200], ['Pie & mash', 1500],
]
const DINNER_DRINKS: Dish[] = [['Pint', 600], ['Glass of red', 800], ['Glass of white', 700], ['G&T', 900], ['Spritz', 1000]]
const DINNER_SHARED: Dish[] = [['Garlic bread', 600], ['Chips', 400], ['Calamari', 900], ['Nachos', 1200], ['Olives', 400], ['Halloumi fries', 800]]
const COFFEES: Dish[] = [['Flat white', 350], ['Oat latte', 400], ['Cappuccino', 350], ['Americano', 300], ['Chai latte', 400], ['Mocha', 450]]
const PASTRIES: Dish[] = [['Croissant', 300], ['Cinnamon bun', 350], ['Banana bread', 300], ['Pain au chocolat', 300], ['Toastie', 600]]
const PUB_DRINKS: Dish[] = [['Pint of lager', 600], ['Pint of IPA', 700], ['Guinness', 650], ['Cider', 550], ['G&T', 900], ['Lime & soda', 250], ['Small white wine', 750]]
const CLUB_BOTTLES: Dish[] = [['Bottle of prosecco', 6000], ['Bottle of vodka', 12000], ['Bottle of champagne', 15000], ['Bucket of beers', 4800]]
const TAKEAWAY_MAINS: Dish[] = [
  ['Chicken tikka', 1100], ['Lamb bhuna', 1200], ['Sweet & sour chicken', 950], ['Pad thai', 1100], ['Margherita', 1000],
  ['Pepperoni pizza', 1200], ['Bao (3)', 900],
]
const TAKEAWAY_SIDES: Dish[] = [['Egg fried rice', 400], ['Naan', 300], ['Spring rolls', 500], ['Chips', 300]]
const BRUNCH_SIDES: Dish[] = [['Hash browns', 400], ['Extra bacon', 400], ['Avocado', 300], ['Halloumi', 500], ['Mushrooms', 300]]

/** Splits that come out in whole pounds, or 50p when the split is the easy part. */
const pounds = (x: number, n: number) => x % (100 * n) === 0
const halves = (x: number, n: number) => x % (50 * n) === 0

const line = (d: Dish, who?: string, qty = 1): Line => ({ name: d[0], price: d[1], qty, who })

interface Ctx {
  r: Rng
  /** Names already used today, so every bill has new friends. */
  used: Set<string>
}

function randomLook(r: Rng): Look {
  return {
    skin: Math.floor(r() * 5),
    hair: Math.floor(r() * 7),
    hairStyle: pick(r, ['short', 'long', 'bun', 'afro', 'bald', 'spiky', 'cap'] as const),
    shirt: Math.floor(r() * 8),
    glasses: r() < 0.25,
  }
}

function gang(ctx: Ctx, n: number): Friend[] {
  const free = NAMES.filter((x) => !ctx.used.has(x))
  const names = shuffle(ctx.r, free.length >= n ? free : NAMES).slice(0, n)
  for (const x of names) ctx.used.add(x)
  return names.map((name) => ({ name, look: randomLook(ctx.r) }))
}

const plus = (parts: number[]) => (parts.length > 1 ? `${parts.map(F).join(' + ')} = ${F(sum(parts))}` : F(parts[0] ?? 0))

type DinnerKind = 'fair' | 'birthday' | 'teetotal' | 'tight'
type Gen = (ctx: Ctx, kind?: DinnerKind) => Omit<Round, 'venue' | 'place'> | null

/** Dinner: everyone has a main, one or two have a drink, and something for the table. */
const dinner: Gen = (ctx, kind = 'fair') => {
  const { r } = ctx
  const n = between(r, 3, 4)
  const friends = gang(ctx, n)
  const t = Math.floor(r() * n)
  const other = (t + 1 + Math.floor(r() * (n - 1))) % n
  const mains = friends.map((f) => line(pick(r, DINNER_MAINS), f.name))
  const drinkers = shuffle(r, friends.filter((_, i) => !(kind === 'teetotal' && i === t))).slice(0, between(r, 1, 2))
  const drinks = friends.filter((f) => drinkers.includes(f)).map((f) => line(pick(r, DINNER_DRINKS), f.name))
  const shared = line(pick(r, DINNER_SHARED))
  const lines = [...mains, ...drinks, shared]
  const total = sum(lines.map(lineTotal))
  const own = (i: number) => lines.filter((l) => l.who === friends[i]!.name).map(lineTotal)
  const T = friends[t]!.name

  switch (kind) {
    case 'fair': {
      if (!halves(shared.price, n)) return null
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
      if (!pounds(total, n - 1)) return null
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
      // The receipt prints the total, so the food is the total minus a drink or two.
      const drinkTotal = sum(drinks.map(lineTotal))
      const food = total - drinkTotal
      if (!pounds(food, n)) return null
      return {
        friends, target: t, lines, showTotal: true,
        story: [`${T} doesn't drink, so the drinkers pay for the drinks.`, 'The food (mains and the ' + shared.name.toLowerCase() + ') is split evenly between everyone.'],
        question: `What does ${T} owe?`, answer: food / n,
        working: [`Drinks: ${plus(drinks.map(lineTotal))}`, `Food: ${F(total)} − ${F(drinkTotal)} = ${F(food)}`, `${F(food)} ÷ ${n} = ${F(food / n)}`],
      }
    }
    case 'tight': {
      const mine = own(other)
      const rest = total - sum(mine)
      if (!pounds(rest, n - 1)) return null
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
  const n = between(r, 2, 3)
  const friends = gang(ctx, n)
  const t = Math.floor(r() * n)
  const T = friends[t]!.name
  const coffees = friends.map((f) => line(pick(r, COFFEES), f.name))
  const food = friends.flatMap((f) => (r() < 0.5 ? [line(pick(r, PASTRIES), f.name)] : []))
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
  const note = total <= 1000 ? 1000 : total <= 2000 ? 2000 : null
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
  const kinds = shuffle(r, PUB_DRINKS).slice(0, 2)
  const qtys = kinds.map(() => between(r, 1, 3))
  const n = sum(qtys)
  if (n < 3 || n > 5) return null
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
  if (!pounds(bottle[1], n)) return null
  const lines = [line(['Entry', entry], undefined, n), line(bottle)]
  const answer = entry + bottle[1] / n
  return {
    friends, target: -1, lines, showTotal: true,
    story: [`${T} paid everyone's entry and a ${bottle[0].toLowerCase()} for the table.`, `Everyone pays ${T} back an equal share, ${T} included.`],
    question: `What's each person's share?`, answer,
    working: [`Entry is ${F(entry)} each`, `${bottle[0]} ${F(bottle[1])} ÷ ${n} = ${F(bottle[1] / n)}`, `${F(entry)} + ${F(bottle[1] / n)} = ${F(answer)}`],
  }
}

/** Takeaway: own food, with the delivery fee split evenly. */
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
  if (food.length > 7) return null
  const fee = line(['Delivery fee', pick(r, [200, 300, 400, 500, 600])])
  if (!halves(fee.price, n)) return null
  const mine = food.filter((l) => l.who === T).map(lineTotal)
  const answer = sum(mine) + fee.price / n
  return {
    friends, target: t, lines: [...food, fee], showTotal: true,
    story: ['Everyone pays for their own food, and the delivery fee is split evenly.'],
    question: `What does ${T} owe?`, answer,
    working: [`${T}'s food: ${plus(mine)}`, `Delivery ${F(fee.price)} ÷ ${n} = ${F(fee.price / n)}`, `${F(sum(mine))} + ${F(fee.price / n)} = ${F(answer)}`],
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
  const bottomless = pick(r, [3000, 3500, 4000])
  const foodOnly = pick(r, [1800, 2000, 2200])
  const sides = shuffle(r, BRUNCH_SIDES).slice(0, between(r, 1, 2)).map((d) => line(d))
  const sideTotal = sum(sides.map(lineTotal))
  if (!halves(sideTotal, n)) return null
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

/** Today's five bills. Same date, same game, for everyone. */
export function generateGame(date: string): DailyGame {
  const r = mulberry32(seedFromString(`anal-friends:v4:${date}`))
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
    throw new Error(`No ${venue} bill came out for ${date}`)
  })
  return { date, number: dinnerNumber(date), rounds }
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

/** 100 a bill, or 150 with the timer on. */
export function gamePoints(game: DailyGame, results: readonly RoundResult[], timed: boolean): number {
  return billsRight(game, results) * POINTS_PER_BILL * (timed ? TIMER_BONUS : 1)
}

export function shareText(game: DailyGame, results: readonly RoundResult[], timed: boolean): string {
  const right = billsRight(game, results)
  const secs = Math.round(sum(results.map((x) => x.seconds)))
  const time = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`
  const row = game.rounds.map((rd, i) => `${VENUES[rd.venue].emoji}${results[i]?.answer === rd.answer ? '😊' : '😢'}`).join(' ')
  return `Anal Friends #${game.number} · ${right}/${game.rounds.length} · ${gamePoints(game, results, timed)} pts · ${timed ? '⏱ ' : ''}${time}\n${row}`
}
