import { mulberry32, seedFromString } from './daily'

/*
 * Anal Friends: one dinner a day, the same for everyone. A receipt, 4 to 6 friends,
 * at most 2 of them with a rule about how they pay, and the player works out what
 * every friend owes in one go.
 *
 * Prices are final: no tax, tip or service. Money is whole minor units (cents, pence).
 * The generator rolls dinners from the date's seed and throws away any where a share
 * wouldn't come out to exact money.
 *
 * To add a city, add an entry to CITIES. To add a personality, add it to BadgeId,
 * BADGES, SPECIALS, and the switches in solve() and ruleFor().
 */

type Rng = () => number

export type Kind = 'food' | 'drink'
export type BadgeId = 'easy' | 'fair' | 'teetotal' | 'tight' | 'generous' | 'wine' | 'birthday'
export type GenerousMode = 'half' | 'quarter' | 'round' | 'cover'
export type HairStyle = 'short' | 'long' | 'bun' | 'afro' | 'bald' | 'spiky' | 'cap'

export interface Money {
  symbol: string
  /** Digits after the point: 2 for cents, 0 for yen. */
  minor: number
}

export interface MenuItem {
  name: string
  price: number
  veg: boolean
}

export interface Item {
  name: string
  price: number
  qty: number
  kind: Kind
  wine: boolean
  /** The friend's seat, or null for things ordered for the table. */
  owner: number | null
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
  badge: BadgeId
  mode?: GenerousMode
  /** For a generous friend in "cover" mode: who they've got. */
  covers?: number
  /** For an easy-going friend someone else is paying for. */
  coveredBy?: number
  veg: boolean
  reason: string
  look: Look
}

export interface City {
  id: string
  name: string
  flag: string
  money: Money
  roundStep: number
  restaurants: readonly (readonly [string, string])[]
  servers: readonly string[]
  water: string
  menu: {
    mains: MenuItem[]
    shared: MenuItem[]
    drinks: MenuItem[]
    glasses: MenuItem[]
    bottles: MenuItem[]
  }
}

export interface Step {
  title: string
  lines: string[]
  result?: string
}

export interface Solution {
  /** What each friend owes, by seat. */
  amounts: number[]
  total: number
  share: number
  steps: Step[]
}

export interface Dinner {
  date: string
  number: number
  city: City
  restaurant: string
  address: string
  server: string
  tableNo: number
  time: string
  friends: Friend[]
  items: Item[]
  solution: Solution
}

export const LAUNCH_DATE = '2026-12-07'

const pick = <T>(r: Rng, a: readonly T[]): T => a[Math.floor(r() * a.length)]!
const shuffle = <T>(r: Rng, a: readonly T[]): T[] => {
  const out = a.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
export const lineTotal = (it: Item) => it.price * it.qty

export function dinnerNumber(date: string): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${LAUNCH_DATE}T00:00:00Z`)) / 864e5) + 1
}

/** The day before a YYYY-MM-DD date. */
export function previousDate(date: string): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) - 864e5).toISOString().slice(0, 10)
}

export function formatMoney(amount: number, money: Money, withSymbol = true): string {
  const f = new Intl.NumberFormat('en-GB', { minimumFractionDigits: money.minor, maximumFractionDigits: money.minor })
  return (amount < 0 ? '−' : '') + (withSymbol ? money.symbol : '') + f.format(Math.abs(amount) / 10 ** money.minor)
}

/** Reads "12.50", "£12.50", "12,50" or "1,234.50" into minor units. Null if it isn't a number. */
export function parseMoney(text: string, money: Money): number | null {
  let t = text.replace(/[^\d.,]/g, '')
  if (!/\d/.test(t)) return null
  if (t.includes(',') && !t.includes('.') && /,\d{1,2}$/.test(t)) t = t.replace(/,(\d{1,2})$/, '.$1')
  t = t.replace(/,/g, '')
  if ((t.match(/\./g) ?? []).length > 1) return null
  const v = Number(t)
  return Number.isFinite(v) ? Math.round(v * 10 ** money.minor) : null
}

const menu = (rows: [string, number, ('v' | '')?][]): MenuItem[] =>
  rows.map(([name, price, v]) => ({ name, price, veg: v === 'v' }))

export const CITIES: City[] = [
  {
    id: 'nyc',
    name: 'New York',
    flag: '🇺🇸',
    money: { symbol: '$', minor: 2 },
    roundStep: 1000,
    restaurants: [
      ['THE LUCKY ELBOW', '214 BLEECKER ST, NEW YORK NY'],
      ["PAPPY'S CHOPHOUSE", '88 ORCHARD ST, NEW YORK NY'],
      ['DINER DELUXE', '1120 2ND AVE, NEW YORK NY'],
      ['NOHO TAVERN & GRILL', '31 GREAT JONES ST, NEW YORK NY'],
    ],
    servers: ['DESTINY', 'MIKE R', 'JAYDEN', 'CARLA', 'TONY'],
    water: 'Tap water',
    menu: {
      mains: menu([
        ['Smash burger', 2400], ['Steak frites', 4200], ['Chicken parm', 3200], ['Spicy rigatoni', 2800, 'v'],
        ['Mushroom risotto', 3000, 'v'], ['Fish tacos', 2600], ['Braised short rib', 4400], ['Lobster roll', 3800],
        ['Eggplant parm', 2700, 'v'], ['Cacio e pepe', 2500, 'v'], ['Half roast chicken', 3100], ['Kale caesar', 1900, 'v'],
        ['Pastrami on rye', 2300],
      ]),
      shared: menu([
        ['Truffle fries', 1400], ['Burrata', 2100], ['Buffalo wings', 1800], ['Fried calamari', 1800],
        ['Mozzarella sticks', 1200], ['Guac & chips', 1600], ['Shishito peppers', 1200], ['Pretzel & beer cheese', 1500],
      ]),
      drinks: menu([
        ['IPA', 900], ['Lager', 800], ['Margarita', 1700], ['Old fashioned', 1900], ['Negroni', 1800],
        ['Espresso martini', 1900], ['Diet Coke', 400], ['Lemonade', 600], ['Iced tea', 500], ['Ginger ale', 500],
      ]),
      glasses: menu([['Glass of pinot noir', 1600], ['Glass of sauv blanc', 1500]]),
      bottles: menu([['Napa cabernet', 12000], ['Barolo', 14000], ['Champagne', 16000], ['Sancerre', 8800], ['Malbec', 7200]]),
    },
  },
  {
    id: 'ldn',
    name: 'London',
    flag: '🇬🇧',
    money: { symbol: '£', minor: 2 },
    roundStep: 1000,
    restaurants: [
      ['THE DOG & TROMBONE', '14 CAMDEN PASSAGE, LONDON N1'],
      ['THE PEARLY KING', '221 BETHNAL GREEN RD, LONDON E2'],
      ['THE CROWN & CRUMPET', '9 BOROUGH HIGH ST, LONDON SE1'],
      ['THE WONKY GOOSE', '62 STOKE NEWINGTON CHURCH ST, N16'],
    ],
    servers: ['DAZ', 'MAGDA', 'CHLOE', 'OBI', 'SIOBHAN'],
    water: 'Tap water',
    menu: {
      mains: menu([
        ['Fish & chips', 1950], ['Sunday roast', 2400], ['Pie & mash', 1750], ['Chicken tikka masala', 1650],
        ['Steak & ale pie', 1800], ['Mushroom Wellington', 2100, 'v'], ['Bangers & mash', 1600],
        ['Halloumi burger', 1500, 'v'], ['Veggie roast', 1900, 'v'], ["Ploughman's", 1400, 'v'], ['Ribeye', 3200],
      ]),
      shared: menu([
        ['Chips for the table', 600], ['Scotch eggs', 900], ['Sourdough & butter', 600], ['Halloumi fries', 800],
        ['Pork scratchings', 400], ['Padrón peppers', 700], ['Onion rings', 600],
      ]),
      drinks: menu([
        ['Pint of lager', 680], ['Pint of IPA', 720], ['Guinness', 690], ['Gin & tonic', 950], ['Aperol spritz', 1100],
        ['Cider', 650], ['Diet Coke', 320], ['Lime & soda', 250], ['Elderflower presse', 380],
      ]),
      glasses: menu([['Glass of rosé', 850], ['Glass of Malbec', 900]]),
      bottles: menu([['Rioja', 3800], ['Chablis', 5200], ['Malbec', 3400], ['Sancerre', 5800], ['Champagne', 7500]]),
    },
  },
  {
    id: 'rom',
    name: 'Rome',
    flag: '🇮🇹',
    money: { symbol: '€', minor: 2 },
    roundStep: 1000,
    restaurants: [
      ['OSTERIA DEL GATTO PIGRO', 'VIA DEL MORO 14, ROMA'],
      ['TRATTORIA LA FORCHETTA STORTA', 'VIA OSTIENSE 112, ROMA'],
      ['DA FRANCO AL VICOLETTO', 'VICOLO DEL CINQUE 9, ROMA'],
    ],
    servers: ['FRANCO', 'GIULIA', 'MARCO', 'NONNA ROSA'],
    water: 'Acqua del rubinetto',
    menu: {
      mains: menu([
        ['Cacio e pepe', 1200, 'v'], ['Carbonara', 1300], ['Amatriciana', 1250], ['Saltimbocca', 1800],
        ['Pizza margherita', 900, 'v'], ['Pizza diavola', 1100], ['Gnocchi al pomodoro', 1100, 'v'],
        ['Coda alla vaccinara', 1700], ['Abbacchio', 1900], ['Gricia', 1200], ['Parmigiana', 1300, 'v'],
      ]),
      shared: menu([
        ['Supplì (4)', 1000], ['Carciofi alla giudia', 800], ['Fiori di zucca', 900], ['Bruschetta', 600],
        ['Tagliere misto', 1800], ['Puntarelle', 750],
      ]),
      drinks: menu([
        ['Spritz', 800], ['Peroni', 500], ['Negroni', 1000], ['Limoncello', 400], ['Coca-Cola', 350],
        ['Acqua frizzante', 300], ['Chinotto', 350],
      ]),
      glasses: menu([['Calice di rosso', 600], ['Calice di bianco', 550]]),
      bottles: menu([['Brunello', 6500], ['Barolo', 7500], ['Chianti Classico', 3200], ['Frascati', 2200], ['Amarone', 8000]]),
    },
  },
]

export const BADGES: Record<BadgeId, { emoji: string; name: string }> = {
  easy: { emoji: '🤷', name: 'Easy-going' },
  fair: { emoji: '⚖️', name: 'Fair-minded' },
  teetotal: { emoji: '🚫🍺', name: 'Teetotal' },
  tight: { emoji: '🧾', name: 'Tight' },
  generous: { emoji: '💸', name: 'Generous' },
  wine: { emoji: '🍷', name: 'Wine guy' },
  birthday: { emoji: '🎂', name: 'Birthday' },
}

const SPECIALS: BadgeId[] = ['fair', 'teetotal', 'tight', 'generous', 'wine', 'birthday']

const NAMES = [
  'Jo', 'Tom', 'Sam', 'Priya', 'Kofi', 'Mei', 'Ali', 'Rosa', 'Dev', 'Ana', 'Finn', 'Zara', 'Leo', 'Nia', 'Raj', 'Ivy',
  'Max', 'Yusuf', 'Hana', 'Olu', 'Bea', 'Kit', 'Luca', 'Ines', 'Tariq', 'Noor', 'Cal', 'Femi',
]

const REASONS: Record<string, string[]> = {
  easy: [
    "{n} said 'just split it' before the menus arrived.",
    '{n} is just happy to be out of the house.',
    "{n} has never once checked a bill and isn't starting now.",
    '{n} came for the vibes, not the arithmetic.',
    '{n} is too full to argue about money.',
  ],
  fair: [
    '{n} ordered light and would like that noted.',
    '{n} keeps a spreadsheet for fun. Respect.',
    '{n} believes in fairness, and in itemised receipts.',
    "{n} has a calculator app open under the table. It's fine.",
  ],
  teetotal: [
    '{n} is running a half marathon on Sunday.',
    "{n} doesn't drink, never has, and is still the loudest one here.",
    '{n} is driving everyone home. Legend.',
  ],
  tight: [
    "{n}'s between jobs right now, so just their own plate tonight.",
    '{n} is saving for a flat deposit. Every penny counts.',
    '{n} is off travelling next month and on a proper budget.',
    '{n} just paid a vet bill the size of a car. Own plate only.',
  ],
  half: ["{n} just got promoted and won't stop mentioning it."],
  quarter: ['{n} owes everyone from last time and knows it.'],
  round: ['Payday was yesterday and {n} is feeling flush.'],
  cover: ['{n} keeps saying "I\'ve got {o}", and means it.'],
  wine: [
    "{n} wanted the expensive wine, so {n}'s covering all the wine.",
    "{n} insisted on 'something decent' off the wine list. Fair enough: {n} pays for it.",
  ],
  birthday: ["It's {n}'s birthday! Nobody lets the birthday person pay."],
  covered: ['{n} is sorted tonight. {o} said "I\'ve got {n}".'],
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

function makeItem(m: MenuItem, kind: Kind, owner: number | null, wine = false): Item {
  return { name: m.name, price: m.price, qty: 1, kind, wine, owner }
}

/** One main each, and maybe one drink. Teetotallers have tap water, which is free. */
function order(r: Rng, city: City, f: Friend, seat: number, wineGuy: boolean): Item[] {
  const M = city.menu
  const out: Item[] = [makeItem(pick(r, f.veg ? M.mains.filter((m) => m.veg) : M.mains), 'food', seat)]
  if (f.badge === 'teetotal') {
    out.push({ name: city.water, price: 0, qty: 1, kind: 'drink', wine: false, owner: seat })
  } else if (r() < 0.75) {
    const glass = !wineGuy && r() < 0.2
    out.push(glass ? makeItem(pick(r, M.glasses), 'drink', seat, true) : makeItem(pick(r, M.drinks), 'drink', seat))
  }
  return out
}

function roundAmount(total: number, n: number, city: City): number {
  return Math.ceil(((total / n) * 1.5) / city.roundStep) * city.roundStep
}

interface Core {
  city: City
  friends: Friend[]
  items: Item[]
}

/** Works out what everyone owes, or null if this dinner doesn't come out to exact money or isn't a fair puzzle. */
export function solve(core: Core): Solution | null {
  const { city, friends, items } = core
  const F = (x: number) => formatMoney(x, city.money)
  const n = friends.length

  const own = friends.map((_, i) => sum(items.filter((it) => it.owner === i).map(lineTotal)))
  const tableItems = items.filter((it) => it.owner === null && it.kind === 'food')
  const tableFood = sum(tableItems.map(lineTotal))
  const wineItems = items.filter((it) => it.wine)
  const wine = sum(wineItems.map(lineTotal))
  const allFood = sum(items.filter((it) => it.kind === 'food').map(lineTotal))
  const total = sum(items.map(lineTotal))

  const amounts: number[] = friends.map(() => NaN)
  const splitters: number[] = []
  friends.forEach((f, i) => {
    switch (f.badge) {
      case 'tight':
        amounts[i] = own[i]!
        break
      case 'fair':
        amounts[i] = own[i]! + tableFood / n
        break
      case 'teetotal':
        amounts[i] = allFood / n
        break
      case 'birthday':
        amounts[i] = 0
        break
      case 'generous':
        if (f.mode === 'half') amounts[i] = total / 2
        else if (f.mode === 'quarter') amounts[i] = total / 4
        else if (f.mode === 'round') amounts[i] = roundAmount(total, n, city)
        else splitters.push(i)
        break
      default:
        // Easy-going and the wine guy split what's left.
        splitters.push(i)
    }
  })
  const fixed = friends.map((_, i) => i).filter((i) => !splitters.includes(i))
  if (fixed.some((i) => !Number.isInteger(amounts[i]))) return null
  const wineIdx = friends.findIndex((f) => f.badge === 'wine')
  const left = total - sum(fixed.map((i) => amounts[i]!)) - (wineIdx >= 0 ? wine : 0)
  const k = splitters.length
  if (k === 0 || left <= 0 || left % k) return null
  const share = left / k
  for (const i of splitters) {
    const f = friends[i]!
    amounts[i] = f.badge === 'wine' ? wine + share : f.badge === 'generous' ? 2 * share : f.coveredBy !== undefined ? 0 : share
  }

  // Is this a fair puzzle? Exact money, adds up, nobody absurd.
  if (amounts.some((a) => !Number.isInteger(a) || a < 0)) return null
  if (sum(amounts) !== total) return null
  const avg = total / n
  if (share < 0.45 * avg || share > 2.2 * avg) return null
  for (const i of fixed) if (friends[i]!.badge !== 'birthday' && amounts[i]! < 0.2 * avg) return null
  const g = friends.findIndex((f) => f.badge === 'generous')
  if (g >= 0) {
    const others = amounts.filter((_, i) => i !== g)
    if (amounts[g]! <= Math.max(...others) || amounts[g]! > 0.6 * total) return null
  }

  // The working, line by line.
  const steps: Step[] = []
  const name = (i: number) => friends[i]!.name
  const ownLine = (i: number) => {
    const parts = items.filter((it) => it.owner === i && it.price > 0).map((it) => `${it.name} ${F(lineTotal(it))}`)
    return parts.length > 1 ? `${parts.join(' + ')} = ${F(own[i]!)}` : (parts[0] ?? F(0))
  }
  steps.push({ title: 'The bill', lines: [`Everything on the receipt adds up to ${F(total)}`] })
  if (friends.some((f) => f.badge === 'fair')) {
    steps.push({
      title: 'Food for the table',
      lines: [`${tableItems.map((it) => `${it.name} ${F(lineTotal(it))}`).join(' + ')}`],
      result: `÷ ${n} people = ${F(tableFood / n)} each`,
    })
  }
  if (friends.some((f) => f.badge === 'teetotal')) {
    const mains = friends.map((_, i) => sum(items.filter((it) => it.owner === i && it.kind === 'food').map(lineTotal)))
    steps.push({
      title: 'All the food',
      lines: [`Mains: ${mains.map(F).join(' + ')} = ${F(sum(mains))}`, `Plus the table's food ${F(tableFood)} = ${F(allFood)}`],
      result: `÷ ${n} people = ${F(allFood / n)} each`,
    })
  }
  friends.forEach((f, i) => {
    const pays = `${f.name} pays ${F(amounts[i]!)}`
    switch (f.badge) {
      case 'tight':
        steps.push({ title: `🧾 ${f.name}`, lines: [`Own order: ${ownLine(i)}`], result: pays })
        break
      case 'fair':
        steps.push({
          title: `⚖️ ${f.name}`,
          lines: [`Own order: ${ownLine(i)}`, `Plus a share of the table: ${F(own[i]!)} + ${F(tableFood / n)}`],
          result: pays,
        })
        break
      case 'teetotal':
        steps.push({ title: `🚫🍺 ${f.name}`, lines: ['Nothing for drinks, just a share of all the food'], result: pays })
        break
      case 'birthday':
        steps.push({ title: `🎂 ${f.name}`, lines: ["It's their birthday"], result: `${f.name} pays nothing` })
        break
      case 'generous':
        if (f.mode === 'half') steps.push({ title: `💸 ${f.name}`, lines: [`Half of ${F(total)}`], result: pays })
        if (f.mode === 'quarter') steps.push({ title: `💸 ${f.name}`, lines: [`A quarter of ${F(total)}`], result: pays })
        if (f.mode === 'round') steps.push({ title: `💸 ${f.name}`, lines: [`Puts in a round ${F(amounts[i]!)}`], result: pays })
        break
      case 'wine':
        steps.push({
          title: `🍷 ${f.name}'s wine`,
          lines: [wineItems.map((it) => `${it.name} ${F(lineTotal(it))}`).join(' + ')],
          result: `The wine comes to ${F(wine)}`,
        })
        break
    }
  })
  const taken = [...fixed.filter((i) => amounts[i]! > 0).map((i) => amounts[i]!), ...(wineIdx >= 0 ? [wine] : [])]
  const splitLines = [
    taken.length ? `${F(total)} − ${taken.map(F).join(' − ')} = ${F(left)} left` : `Nobody has a rule, so it's all ${F(left)}`,
    `${F(left)} ÷ ${k} (${splitters.map(name).join(', ')}) = ${F(share)} each`,
  ]
  for (const i of splitters) {
    const f = friends[i]!
    if (f.badge === 'wine') splitLines.push(`${f.name}: ${F(wine)} wine + ${F(share)} = ${F(amounts[i]!)}`)
    if (f.badge === 'generous') splitLines.push(`${f.name}: own share + ${name(f.covers!)}'s = 2 × ${F(share)} = ${F(amounts[i]!)}`)
    if (f.coveredBy !== undefined) splitLines.push(`${f.name} pays nothing: ${name(f.coveredBy)}'s got it`)
  }
  steps.push({ title: 'Splitting the rest', lines: splitLines, result: `One share is ${F(share)}` })
  steps.push({ title: 'Check', lines: [`${amounts.filter((a) => a > 0).map(F).join(' + ')} = ${F(total)}`], result: 'Matches the bill ✓' })

  return { amounts, total, share, steps }
}

function tryDinner(r: Rng, city: City, date: string): Dinner | null {
  const n = 4 + Math.floor(r() * 3)
  const specials = shuffle(r, SPECIALS).slice(0, pick(r, [1, 2, 2]))
  const badges = shuffle(r, [...specials, ...Array<BadgeId>(n - specials.length).fill('easy')])
  const names = shuffle(r, NAMES).slice(0, n)
  const wineSeat = badges.indexOf('wine')
  if (wineSeat >= 0 && r() < 0.5) names[wineSeat] = 'Ben'
  const friends: Friend[] = badges.map((badge, i) => ({ name: names[i]!, badge, veg: r() < 0.3, reason: '', look: randomLook(r) }))

  const g = badges.indexOf('generous')
  if (g >= 0) {
    const mode = pick(r, ['half', 'round', 'cover', 'cover', ...(n >= 6 ? (['quarter'] as const) : [])] as GenerousMode[])
    friends[g]!.mode = mode
    if (mode === 'cover') {
      const c = pick(r, friends.map((_, i) => i).filter((i) => badges[i] === 'easy'))
      friends[g]!.covers = c
      friends[c]!.coveredBy = g
    }
  }

  const M = city.menu
  const wineGuy = wineSeat >= 0
  const bottles = wineGuy ? [makeItem(pick(r, M.bottles), 'drink', null, true)] : []
  const orders: Item[][] = friends.map((f, i) => order(r, city, f, i, wineGuy))

  // Reroll the table dish and orders until everything comes out exact.
  for (let t = 0; t < 400; t++) {
    if (t > 0) {
      const a = Math.floor(r() * n)
      orders[a] = order(r, city, friends[a]!, a, wineGuy)
    }
    const table = [makeItem(pick(r, M.shared), 'food', null)]
    const items = [...orders.flat(), ...table, ...bottles]
    const solution = solve({ city, friends, items })
    if (!solution) continue

    const fill = (s: string, i: number, o?: number) =>
      s.replaceAll('{n}', friends[i]!.name).replaceAll('{o}', o === undefined ? '' : friends[o]!.name)
    friends.forEach((f, i) => {
      if (f.coveredBy !== undefined) f.reason = fill(pick(r, REASONS.covered!), i, f.coveredBy)
      else if (f.badge === 'generous') f.reason = fill(pick(r, REASONS[f.mode!]!), i, f.covers)
      else if (f.badge === 'teetotal' && date.slice(5, 7) === '12')
        f.reason = fill(pick(r, [...REASONS.teetotal!, `{n} is doing Dry December. Day ${Number(date.slice(8))} and thriving.`]), i)
      else f.reason = fill(pick(r, REASONS[f.badge]!), i)
    })
    const [restaurant, address] = pick(r, city.restaurants)
    return {
      date,
      number: dinnerNumber(date),
      city,
      restaurant: restaurant!,
      address: address!,
      server: pick(r, city.servers),
      tableNo: 2 + Math.floor(r() * 30),
      time: `${19 + Math.floor(r() * 3)}:${String(Math.floor(r() * 60)).padStart(2, '0')}`,
      friends,
      items,
      solution,
    }
  }
  return null
}

/** Today's dinner. Same date, same dinner, for everyone. */
export function generateDinner(date: string): Dinner {
  const city = pick(mulberry32(seedFromString(`anal-friends:${date}`)), CITIES)
  for (let attempt = 0; attempt < 500; attempt++) {
    const d = tryDinner(mulberry32(seedFromString(`anal-friends:${date}:${attempt}`)), city, date)
    if (d) return d
  }
  throw new Error(`No dinner came out for ${date}`)
}

/** The friend's rule in plain words. */
export function ruleFor(d: Dinner, i: number): string {
  const f = d.friends[i]!
  const n = d.friends.length
  const name = (j: number | undefined) => (j === undefined ? '' : d.friends[j]!.name)
  if (f.coveredBy !== undefined) return `Pays nothing. ${name(f.coveredBy)} is paying ${f.name}'s share.`
  switch (f.badge) {
    case 'easy':
      return "Splits whatever's left evenly, once everyone with a rule has paid."
    case 'fair':
      return `Pays for their own order, plus an equal share of the food for the table (÷ ${n}).`
    case 'teetotal':
      return `Pays nothing towards drinks. Pays an equal share of all the food, mains and table food (÷ ${n}).`
    case 'tight':
      return 'Pays for their own order only. Nothing for the table.'
    case 'wine':
      return "Pays for the bottle of wine, then splits whatever's left evenly with the easy-going lot."
    case 'birthday':
      return 'Pays nothing. The easy-going lot cover their share.'
    case 'generous':
      if (f.mode === 'half') return 'Pays exactly half the bill.'
      if (f.mode === 'quarter') return 'Pays exactly a quarter of the bill.'
      if (f.mode === 'round') return `Puts in exactly ${formatMoney(d.solution.amounts[i]!, d.city.money)}. Keep the change.`
      return `Splits whatever's left evenly with the easy-going lot, and pays ${name(f.covers)}'s share too.`
  }
}

/** Which friends the player charged the right amount, by seat. */
export function marks(d: Dinner, guess: readonly number[]): boolean[] {
  return d.solution.amounts.map((a, i) => guess[i] === a)
}

export function shareText(d: Dinner, guess: readonly number[], seconds: number): string {
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
  const m = marks(d, guess)
  const right = m.filter(Boolean).length
  return [`Anal Friends #${d.number} ${d.city.flag} ${d.city.name} · ${right}/${m.length} · ${time}`, m.map((x) => (x ? '😊' : '😢')).join('')].join('\n')
}
