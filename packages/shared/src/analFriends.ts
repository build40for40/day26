import { mulberry32, seedFromString } from './daily'

/*
 * Anal Friends: one dinner a day, the same for everyone. A receipt, 4 to 8 friends
 * with rules about how they pay, and the player works out what each friend owes.
 *
 * Money is always whole minor units (cents, pence). The generator rolls dinners
 * from the date's seed and throws away any where a share wouldn't come out exact.
 *
 * To add a city, add an entry to CITIES. To add a personality, add it to BadgeId,
 * BADGES, SPECIALS, and the switch in solve(), ruleFor() and explain().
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

export interface CitySetup {
  tip?: number
  cover?: number
}

export interface City {
  id: string
  name: string
  flag: string
  money: Money
  /** Every rule-based share is a whole number of these, so the shortcut always works. */
  chunk: number
  roundStep: number
  restaurants: readonly (readonly [string, string])[]
  servers: readonly string[]
  water: string
  menu: {
    mains: MenuItem[]
    sides: MenuItem[]
    shared: MenuItem[]
    drinks: MenuItem[]
    glasses: MenuItem[]
    bottles: MenuItem[]
  }
  setup(r: Rng): CitySetup
  /** Base amount times num / den gives what's actually paid. */
  multiplier(s: CitySetup): readonly [number, number]
  coverPerHead(s: CitySetup): number
  extras(itemsSubtotal: number, s: CitySetup, n: number): [string, number][]
  /** Tacked onto rules, like ", plus tax and tip on it". */
  onTop: string
  howBills(s: CitySetup): string[]
  shortcut(s: CitySetup): string
  /** One line of working that takes a base amount to what's paid, or null if nothing gets added. */
  addOn(base: number, paid: number, s: CitySetup): string | null
}

export interface Group {
  amount: number
  members: number[]
}

export interface Step {
  title: string
  lines: string[]
  result?: string
}

export interface Solution {
  amounts: number[]
  itemsSubtotal: number
  extras: [string, number][]
  total: number
  /** Friends who owe the same, one input box each. Zero payers aren't in here. */
  groups: Group[]
  /** Friends who pay nothing (birthday, covered). */
  zeroes: number[]
  share: number
  steps: Step[]
}

export interface Dinner {
  date: string
  number: number
  city: City
  setup: CitySetup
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
export const MAX_GUESSES = 5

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

const usd: Money = { symbol: '$', minor: 2 }
const gbp: Money = { symbol: '£', minor: 2 }
const eur: Money = { symbol: '€', minor: 2 }

/** NYC: 8.875% sales tax and the tip both go on the pre-tax subtotal. Every $8 of food costs this much. */
const per8 = (s: CitySetup) => (800 * (108875 + (s.tip ?? 20) * 1000)) / 100000

export const CITIES: City[] = [
  {
    id: 'nyc',
    name: 'New York',
    flag: '🇺🇸',
    money: usd,
    chunk: 800,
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
      sides: menu([
        ['Mac & cheese', 1200, 'v'], ['Side salad', 900, 'v'], ['NY cheesecake', 1400, 'v'], ['Brownie sundae', 1300, 'v'],
        ['Clam chowder', 1100],
      ]),
      shared: menu([
        ['Truffle fries', 1400], ['Burrata', 2100], ['Buffalo wings', 1900], ['Fried calamari', 1800],
        ['Mozzarella sticks', 1300], ['Guac & chips', 1600], ['Shishito peppers', 1200], ['Pretzel & beer cheese', 1500],
      ]),
      drinks: menu([
        ['IPA', 900], ['Lager', 800], ['Margarita', 1700], ['Old fashioned', 1900], ['Negroni', 1800],
        ['Espresso martini', 1900], ['Diet Coke', 400], ['Lemonade', 600], ['Iced tea', 500], ['Ginger ale', 500],
      ]),
      glasses: menu([['Glass of pinot noir', 1600], ['Glass of sauv blanc', 1500]]),
      bottles: menu([
        ['Napa cabernet', 12000], ['Barolo', 14000], ['Champagne', 16000], ['Sancerre', 8800], ['Malbec', 7200],
        ['Chianti riserva', 9600],
      ]),
    },
    setup: (r) => ({ tip: pick(r, [18, 20, 22]) }),
    multiplier: (s) => [108875 + (s.tip ?? 20) * 1000, 100000],
    coverPerHead: () => 0,
    extras: (sub, s) => [
      ['Sales tax 8.875%', (sub * 8875) / 100000],
      [`Tip ${s.tip}% (pre-tax)`, (sub * (s.tip ?? 20)) / 100],
    ],
    onTop: ', plus tax and tip on it',
    howBills: (s) => [
      'Menu prices are before tax. Welcome to America.',
      'Sales tax is 8.875% of the subtotal.',
      `Tip is ${s.tip}% of the subtotal before tax, and it's already on the receipt.`,
      'Everyone pays tax and tip on their own bit, at the same rate.',
    ],
    shortcut: (s) =>
      `Every $8 on the menu costs ${formatMoney(per8(s), usd)} once tax and tip land, and every rule-based bit tonight is a whole number of $8s.`,
    addOn: (base, paid, s) =>
      `${formatMoney(base, usd)} is ${base / 800} × $8, and each $8 costs ${formatMoney(per8(s), usd)}: ${base / 800} × ${formatMoney(per8(s), usd)} = ${formatMoney(paid, usd)}`,
  },
  {
    id: 'ldn',
    name: 'London',
    flag: '🇬🇧',
    money: gbp,
    chunk: 8,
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
      sides: menu([
        ['Sticky toffee pud', 800, 'v'], ['Cauliflower cheese', 600, 'v'], ['Eton mess', 750, 'v'],
        ['Mushy peas', 400, 'v'], ['Soup of the day', 700, 'v'],
      ]),
      shared: menu([
        ['Chips for the table', 550], ['Scotch eggs', 900], ['Sourdough & butter', 600], ['Halloumi fries', 800],
        ['Pork scratchings', 400], ['Padrón peppers', 700], ['Onion rings', 600],
      ]),
      drinks: menu([
        ['Pint of lager', 680], ['Pint of IPA', 720], ['Guinness', 690], ['Gin & tonic', 950], ['Aperol spritz', 1100],
        ['Cider', 650], ['Diet Coke', 320], ['Lime & soda', 250], ['Elderflower presse', 380],
      ]),
      glasses: menu([['Glass of rosé', 850], ['Glass of Malbec', 900]]),
      bottles: menu([
        ['Rioja', 3800], ['Chablis', 5200], ['Malbec', 3400], ['Sancerre', 5800], ['Champagne', 7600], ['Picpoul', 3200],
      ]),
    },
    setup: () => ({}),
    multiplier: () => [9, 8],
    coverPerHead: () => 0,
    extras: (sub) => [['Service 12.5% (optional)', sub / 8]],
    onTop: ', plus 12.5% service on it',
    howBills: () => [
      'VAT is already in the menu prices. Never add it.',
      'A 12.5% service charge goes on the subtotal. It says "optional". This lot always pay it.',
      'Everyone pays service on their own bit.',
    ],
    shortcut: () =>
      '12.5% is one eighth: divide by 8 and add it on, so £8 becomes £9. Every rule-based bit tonight divides by 8 cleanly.',
    addOn: (base, paid) =>
      `${formatMoney(base, gbp)} + one eighth for service (${formatMoney(base / 8, gbp)}) = ${formatMoney(paid, gbp)}`,
  },
  {
    id: 'rom',
    name: 'Rome',
    flag: '🇮🇹',
    money: eur,
    chunk: 1,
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
      sides: menu([
        ['Tiramisù', 650, 'v'], ['Panna cotta', 600, 'v'], ['Cicoria ripassata', 550, 'v'],
        ['Carciofo alla romana', 700, 'v'], ['Gelato', 500, 'v'],
      ]),
      shared: menu([
        ['Supplì (4)', 1000], ['Carciofi alla giudia', 800], ['Fiori di zucca', 900], ['Bruschetta', 650],
        ['Tagliere misto', 1800], ['Puntarelle', 750],
      ]),
      drinks: menu([
        ['Spritz', 800], ['Peroni', 500], ['Negroni', 1000], ['Limoncello', 400], ['Coca-Cola', 350],
        ['Acqua frizzante', 300], ['Chinotto', 350],
      ]),
      glasses: menu([['Calice di rosso', 600], ['Calice di bianco', 550]]),
      bottles: menu([
        ['Brunello', 6500], ['Barolo', 7500], ['Chianti Classico', 3200], ['Frascati', 2200], ['Amarone', 8000],
        ['Montepulciano', 2600],
      ]),
    },
    setup: (r) => ({ cover: pick(r, [250, 300]) }),
    multiplier: () => [1, 1],
    coverPerHead: (s) => s.cover ?? 0,
    extras: (_sub, s, n) => [[`Coperto ${n} × ${formatMoney(s.cover ?? 0, eur)}`, n * (s.cover ?? 0)]],
    onTop: '',
    howBills: (s) => [
      'No tax to add and no tip expected. Prices are prices.',
      `Coperto is a cover charge of ${formatMoney(s.cover ?? 0, eur)} a head, for the bread, the tablecloth and the honour of sitting down.`,
      "Everyone's coperto counts as their own item, and as food.",
    ],
    shortcut: () => 'No percentages tonight. Add, split, and remember the coperto.',
    addOn: () => null,
  },
]

export const BADGES: Record<BadgeId, { emoji: string; name: string }> = {
  easy: { emoji: '🤷', name: 'Easy-going' },
  fair: { emoji: '⚖️', name: 'Fair-minded' },
  teetotal: { emoji: '🚫🍺', name: 'Teetotal and strict' },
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
    "{n} is too full to argue about money.",
  ],
  fair: [
    '{n} ordered light and would like that noted.',
    '{n} keeps a spreadsheet for fun. Respect.',
    '{n} believes in fairness, and in itemised receipts.',
    "{n} has a calculator app open under the table. It's fine.",
  ],
  teetotal: [
    "{n} is running a half marathon on Sunday.",
    "{n} doesn't drink, never has, and is still the loudest one here.",
    '{n} is driving everyone home. Legend.',
  ],
  tight: [
    "{n}'s between jobs right now, so just their own plate tonight.",
    '{n} is saving for a flat deposit. Every penny counts.',
    "{n} is off travelling next month and on a proper budget.",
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

function makeItem(m: MenuItem, kind: Kind, owner: number | null, opts: { qty?: number; wine?: boolean } = {}): Item {
  return { name: m.name, price: m.price, qty: opts.qty ?? 1, kind, wine: opts.wine ?? false, owner }
}

function addItem(list: Item[], it: Item) {
  const same = list.find((x) => x.name === it.name)
  if (same) same.qty += it.qty
  else list.push(it)
}

function order(r: Rng, city: City, f: Friend, seat: number, wineGuy: boolean): Item[] {
  const M = city.menu
  const out: Item[] = [makeItem(pick(r, f.veg ? M.mains.filter((m) => m.veg) : M.mains), 'food', seat)]
  if (r() < 0.35) out.push(makeItem(pick(r, f.veg ? M.sides.filter((m) => m.veg) : M.sides), 'food', seat))
  if (f.badge === 'teetotal') {
    out.push({ name: city.water, price: 0, qty: 1, kind: 'drink', wine: false, owner: seat })
    return out
  }
  const pool = wineGuy
    ? M.drinks.map((m) => makeItem(m, 'drink', seat))
    : [...M.drinks.map((m) => makeItem(m, 'drink', seat)), ...M.glasses.map((m) => makeItem(m, 'drink', seat, { wine: true }))]
  const drinks = r() < 0.12 ? 0 : r() < 0.4 ? 2 : 1
  for (let j = 0; j < drinks; j++) addItem(out, { ...pick(r, pool) })
  return out
}

function roundAmount(total: number, n: number, city: City): number {
  return Math.ceil(((total / n) * 1.5) / city.roundStep) * city.roundStep
}

interface Core {
  city: City
  setup: CitySetup
  friends: Friend[]
  items: Item[]
}

/** Works out what everyone owes, or null if this dinner doesn't come out to exact money or isn't a fair puzzle. */
export function solve(core: Core): Solution | null {
  const { city, setup, friends, items } = core
  const F = (x: number) => formatMoney(x, city.money)
  const n = friends.length
  const [mn, md] = city.multiplier(setup)
  const cover = city.coverPerHead(setup)
  const withExtras = (b: number) => ((b * mn) % md === 0 ? (b * mn) / md : NaN)
  const ruleBased = (b: number) => (Number.isInteger(b) && b > 0 && b % city.chunk === 0 ? withExtras(b) : NaN)

  const own = friends.map((_, i) => sum(items.filter((it) => it.owner === i).map(lineTotal)) + cover)
  const tableItems = items.filter((it) => it.owner === null && it.kind === 'food')
  const tableFood = sum(tableItems.map(lineTotal))
  const wineItems = items.filter((it) => it.wine)
  const wine = sum(wineItems.map(lineTotal))
  const allFood = sum(items.filter((it) => it.kind === 'food').map(lineTotal)) + n * cover
  const itemsSubtotal = sum(items.map(lineTotal))
  const baseTotal = itemsSubtotal + n * cover
  if (baseTotal % city.chunk) return null
  const extras = city.extras(itemsSubtotal, setup, n)
  if (extras.some(([, a]) => !Number.isInteger(a))) return null
  const total = itemsSubtotal + sum(extras.map((e) => e[1]))
  if (withExtras(baseTotal) !== total) return null

  const amounts: number[] = friends.map(() => NaN)
  const base: number[] = friends.map(() => NaN)
  const splitters: number[] = []
  let wineIdx = -1
  let winePaid = 0
  friends.forEach((f, i) => {
    switch (f.badge) {
      case 'tight':
        base[i] = own[i]!
        amounts[i] = ruleBased(base[i]!)
        break
      case 'fair':
        base[i] = own[i]! + tableFood / n
        amounts[i] = ruleBased(base[i]!)
        break
      case 'teetotal':
        base[i] = allFood / n
        amounts[i] = ruleBased(base[i]!)
        break
      case 'birthday':
        amounts[i] = 0
        break
      case 'wine':
        wineIdx = i
        base[i] = wine
        winePaid = ruleBased(wine)
        splitters.push(i)
        break
      case 'generous':
        if (f.mode === 'half') amounts[i] = total / 2
        else if (f.mode === 'quarter') amounts[i] = total / 4
        else if (f.mode === 'round') amounts[i] = roundAmount(total, n, city)
        else splitters.push(i)
        break
      default:
        splitters.push(i)
    }
  })
  const fixed = friends.map((_, i) => i).filter((i) => !splitters.includes(i))
  if (fixed.some((i) => !Number.isInteger(amounts[i])) || !Number.isInteger(winePaid)) return null
  const left = total - sum(fixed.map((i) => amounts[i]!)) - winePaid
  const k = splitters.length
  if (k === 0 || left <= 0 || left % k) return null
  const share = left / k
  for (const i of splitters) {
    const f = friends[i]!
    amounts[i] = f.badge === 'wine' ? winePaid + share : f.badge === 'generous' ? 2 * share : f.coveredBy !== undefined ? 0 : share
  }

  // Is this a fair puzzle? Exact money, adds up, nobody absurd, groups make sense.
  if (amounts.some((a) => !Number.isInteger(a) || a < 0)) return null
  if (sum(amounts) !== total) return null
  const avg = total / n
  if (share < 0.45 * avg || share > 2.2 * avg) return null
  for (const i of fixed) {
    const f = friends[i]!
    if (f.badge !== 'birthday' && amounts[i]! < 0.2 * avg) return null
  }
  const g = friends.findIndex((f) => f.badge === 'generous')
  if (g >= 0) {
    const others = amounts.filter((_, i) => i !== g)
    if (amounts[g]! <= Math.max(...others) || amounts[g]! > 0.6 * total) return null
  }
  const roleKey = (f: Friend) => `${f.badge}:${f.mode ?? ''}:${f.coveredBy ?? ''}`
  const byAmount = new Map<number, number[]>()
  friends.forEach((_, i) => {
    if (amounts[i]! > 0) byAmount.set(amounts[i]!, [...(byAmount.get(amounts[i]!) ?? []), i])
  })
  const groups: Group[] = [...byAmount].map(([amount, members]) => ({ amount, members }))
  groups.sort((a, b) => a.members[0]! - b.members[0]!)
  if (groups.length < 2 || groups.length > 4) return null
  if (groups.some((gr) => new Set(gr.members.map((i) => roleKey(friends[i]!))).size > 1)) return null
  const zeroes = friends.map((_, i) => i).filter((i) => amounts[i] === 0)

  // The working, line by line.
  const steps: Step[] = []
  const name = (i: number) => friends[i]!.name
  const ownParts = (i: number) => [
    ...items.filter((it) => it.owner === i && it.price > 0).map((it) => `${it.qty > 1 ? `${it.qty} × ` : ''}${it.name} ${F(lineTotal(it))}`),
    ...(cover ? [`coperto ${F(cover)}`] : []),
  ]
  const addOn = (b: number, paid: number) => {
    const line = city.addOn(b, paid, setup)
    return line ? [line] : []
  }
  steps.push({
    title: 'The bill',
    lines: [`Subtotal ${F(itemsSubtotal)}`, ...extras.map(([label, a]) => `${label}: ${F(a)}`)],
    result: `Total ${F(total)}`,
  })
  if (friends.some((f) => f.badge === 'fair')) {
    steps.push({
      title: 'Food for the table',
      lines: [`${tableItems.map((it) => F(lineTotal(it))).join(' + ')} = ${F(tableFood)}`],
      result: `÷ ${n} people = ${F(tableFood / n)} each`,
    })
  }
  if (friends.some((f) => f.badge === 'teetotal')) {
    const seatFood = friends.map((_, i) => sum(items.filter((it) => it.owner === i && it.kind === 'food').map(lineTotal)))
    steps.push({
      title: 'All the food',
      lines: [
        `Everyone's food: ${seatFood.map(F).join(' + ')} = ${F(sum(seatFood))}`,
        ...(tableFood ? [`Plus the table's food ${F(tableFood)}`] : []),
        ...(cover ? [`Plus coperto ${n} × ${F(cover)} = ${F(n * cover)}`] : []),
        `All the food: ${F(allFood)}`,
      ],
      result: `÷ ${n} people = ${F(allFood / n)} each`,
    })
  }
  friends.forEach((f, i) => {
    const pays = `${f.name} pays ${F(amounts[i]!)}`
    switch (f.badge) {
      case 'tight':
        steps.push({ title: `🧾 ${f.name}`, lines: [`Own items: ${ownParts(i).join(' + ')} = ${F(own[i]!)}`, ...addOn(base[i]!, amounts[i]!)], result: pays })
        break
      case 'fair':
        steps.push({
          title: `⚖️ ${f.name}`,
          lines: [
            `Own items: ${ownParts(i).join(' + ')} = ${F(own[i]!)}`,
            `Plus a share of the table: ${F(own[i]!)} + ${F(tableFood / n)} = ${F(base[i]!)}`,
            ...addOn(base[i]!, amounts[i]!),
          ],
          result: pays,
        })
        break
      case 'teetotal':
        steps.push({ title: `🚫🍺 ${f.name}`, lines: [`Nothing for drinks. A share of all the food: ${F(base[i]!)}`, ...addOn(base[i]!, amounts[i]!)], result: pays })
        break
      case 'birthday':
        steps.push({ title: `🎂 ${f.name}`, lines: ["It's their birthday."], result: `${f.name} pays nothing` })
        break
      case 'generous':
        if (f.mode === 'half') steps.push({ title: `💸 ${f.name}`, lines: [`Half of ${F(total)}`], result: pays })
        if (f.mode === 'quarter') steps.push({ title: `💸 ${f.name}`, lines: [`A quarter of ${F(total)}`], result: pays })
        if (f.mode === 'round') steps.push({ title: `💸 ${f.name}`, lines: [`Puts in a round ${F(amounts[i]!)}`], result: pays })
        break
      case 'wine':
        steps.push({
          title: `🍷 ${f.name}'s wine`,
          lines: [`${wineItems.map((it) => `${it.qty > 1 ? `${it.qty} × ` : ''}${it.name} ${F(lineTotal(it))}`).join(' + ')} = ${F(wine)}`, ...addOn(wine, winePaid)],
          result: `The wine comes to ${F(winePaid)}`,
        })
        break
    }
  })
  const taken = [...fixed.filter((i) => amounts[i]! > 0).map((i) => amounts[i]!), ...(wineIdx >= 0 ? [winePaid] : [])]
  const splitLines = [
    taken.length ? `${F(total)} − ${taken.map(F).join(' − ')} = ${F(left)}` : `Nobody has a rule, so it's all ${F(left)}`,
  ]
  splitLines.push(`${F(left)} ÷ ${k} (${splitters.map(name).join(', ')}) = ${F(share)} each`)
  for (const i of splitters) {
    const f = friends[i]!
    if (f.badge === 'wine') splitLines.push(`${f.name}: ${F(winePaid)} wine + ${F(share)} = ${F(amounts[i]!)}`)
    if (f.badge === 'generous') splitLines.push(`${f.name}: own share + ${name(f.covers!)}'s = 2 × ${F(share)} = ${F(amounts[i]!)}`)
    if (f.coveredBy !== undefined) splitLines.push(`${f.name} pays nothing: ${name(f.coveredBy)}'s got it`)
  }
  steps.push({ title: 'Splitting the rest', lines: splitLines, result: `One share is ${F(share)}` })
  steps.push({ title: 'Check', lines: [`${amounts.filter((a) => a > 0).map(F).join(' + ')} = ${F(total)}`], result: 'Matches the bill ✓' })

  return { amounts, itemsSubtotal, extras, total, groups, zeroes, share, steps }
}

function tryDinner(r: Rng, city: City, date: string): Dinner | null {
  const setup = city.setup(r)
  const n = 4 + Math.floor(r() * 5)
  const nSpecial = Math.min(pick(r, [1, 2, 2, 3, 3, 3]), n - 1)
  const specials = shuffle(r, SPECIALS).slice(0, nSpecial)
  const badges = shuffle(r, [...specials, ...Array<BadgeId>(n - nSpecial).fill('easy')])
  const names = shuffle(r, NAMES).slice(0, n)
  const wineSeat = badges.indexOf('wine')
  if (wineSeat >= 0 && r() < 0.5) names[wineSeat] = 'Ben'
  const friends: Friend[] = badges.map((badge, i) => ({ name: names[i]!, badge, veg: r() < 0.3, reason: '', look: randomLook(r) }))

  const easies = friends.map((_, i) => i).filter((i) => badges[i] === 'easy')
  const g = badges.indexOf('generous')
  if (g >= 0) {
    const modes: GenerousMode[] = ['half', 'round', 'cover', 'cover', ...(n >= 6 ? (['quarter'] as const) : [])]
    const mode = pick(r, modes)
    friends[g]!.mode = mode
    if (mode === 'cover') {
      const c = pick(r, easies)
      friends[g]!.covers = c
      friends[c]!.coveredBy = g
    }
  }

  const M = city.menu
  let table: Item[] | null = null
  for (let t = 0; t < 80 && !table; t++) {
    const dishes = shuffle(r, M.shared)
      .slice(0, 1 + Math.floor(r() * 3))
      .map((m) => makeItem(m, 'food', null, { qty: r() < 0.3 ? 2 : 1 }))
    if (!badges.includes('fair') || sum(dishes.map(lineTotal)) % n === 0) table = dishes
  }
  if (!table) return null
  const tableFood = sum(table.map(lineTotal))

  let bottles: Item[] = []
  if (wineSeat >= 0) {
    let found = false
    for (let t = 0; t < 80 && !found; t++) {
      const picked = shuffle(r, M.bottles).slice(0, r() < 0.6 ? 1 : 2)
      bottles = picked.map((m) => makeItem(m, 'drink', null, { wine: true, qty: picked.length === 1 && r() < 0.35 ? 2 : 1 }))
      found = sum(bottles.map(lineTotal)) % city.chunk === 0
    }
    if (!found) return null
  }

  const cover = city.coverPerHead(setup)
  const orders: Item[][] = friends.map(() => [])
  for (let i = 0; i < n; i++) {
    const f = friends[i]!
    if (f.badge === 'tight' || f.badge === 'fair') {
      let ok = false
      for (let t = 0; t < 400 && !ok; t++) {
        orders[i] = order(r, city, f, i, wineSeat >= 0)
        const b = sum(orders[i]!.map(lineTotal)) + cover + (f.badge === 'fair' ? tableFood / n : 0)
        ok = Number.isInteger(b) && b % city.chunk === 0
      }
      if (!ok) return null
    } else orders[i] = order(r, city, f, i, wineSeat >= 0)
  }

  // Reroll a couple of free orders until everything comes out exact.
  const free = friends.map((_, i) => i).filter((i) => badges[i] !== 'tight' && badges[i] !== 'fair')
  const adjusters = [...free.filter((i) => badges[i] === 'teetotal'), ...shuffle(r, free.filter((i) => badges[i] !== 'teetotal'))].slice(0, 2)
  for (let t = 0; t < 3000; t++) {
    if (t > 0) for (const a of adjusters) orders[a] = order(r, city, friends[a]!, a, wineSeat >= 0)
    const items = [...orders.flat(), ...table, ...bottles]
    const solution = solve({ city, setup, friends, items })
    if (!solution) continue

    const fill = (s: string, i: number, o?: number) => s.replaceAll('{n}', friends[i]!.name).replaceAll('{o}', o === undefined ? '' : friends[o]!.name)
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
      setup,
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
  const on = d.city.onTop
  const coperto = d.city.coverPerHead(d.setup) ? ' Their own coperto counts as their own item.' : ''
  const name = (j: number | undefined) => (j === undefined ? '' : d.friends[j]!.name)
  if (f.coveredBy !== undefined)
    return `Would split whatever's left evenly with the others, but ${name(f.coveredBy)} is paying ${f.name}'s share. Pays nothing.`
  switch (f.badge) {
    case 'easy':
      return "Splits whatever's left evenly with the other splitters, once everyone with a rule has paid."
    case 'fair':
      return `Pays for their own items, plus an equal share of the food for the table (÷ all ${n} at the table)${on}.${coperto}`
    case 'teetotal':
      return `Pays nothing towards drinks. Pays an equal share of all the food on the receipt (÷ all ${n} at the table)${on}.${coperto ? ' Coperto counts as food.' : ''}`
    case 'tight':
      return `Pays only for their own items${on}. Nothing for the table.${coperto}`
    case 'wine':
      return `Pays for every bottle of wine${on}, then joins the even split of whatever's left.`
    case 'birthday':
      return 'Pays nothing. Whoever is splitting the rest picks up their share.'
    case 'generous':
      if (f.mode === 'half') return 'Pays exactly half the bill total. Nothing more, nothing less.'
      if (f.mode === 'quarter') return 'Pays exactly a quarter of the bill total.'
      if (f.mode === 'round') return `Puts in exactly ${formatMoney(d.solution.amounts[i]!, d.city.money)}. Keep the change.`
      return `Joins the even split of whatever's left, and pays ${name(f.covers)}'s even share too.`
  }
}

/** What each friend pays, compared with a guess: 1 overcharged (mad), -1 undercharged (sad), 0 spot on (happy). */
export function reactions(d: Dinner, guess: readonly number[]): number[] {
  const { groups, amounts } = d.solution
  return d.friends.map((_, i) => {
    const gi = groups.findIndex((g) => g.members.includes(i))
    if (gi < 0) return 0
    return Math.sign(guess[gi]! - amounts[i]!)
  })
}

export const FACES = { [-1]: '😢', 0: '😊', 1: '😠' } as Record<number, string>

export function shareText(d: Dinner, guesses: readonly (readonly number[])[], won: boolean, seconds: number): string {
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
  const rows = guesses.map((g) => reactions(d, g).map((x) => FACES[x]).join(''))
  return [`Anal Friends #${d.number} ${d.city.flag} ${d.city.name} · ${won ? guesses.length : 'X'}/${MAX_GUESSES} · ${time}`, ...rows].join('\n')
}
