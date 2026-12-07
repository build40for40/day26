export const worlds = {
  space: { icon: '🪐', label: 'Outer Space' },
  jungle: { icon: '🌴', label: 'Jungle' },
  sea: { icon: '🌊', label: 'Under the sea' },
}

export const heroes = {
  robot: { icon: '🤖', label: 'Robot' },
  frog: { icon: '🐸', label: 'Frog' },
  dragon: { icon: '🐉', label: 'Dragon' },
}

export const objects = {
  stars: { icon: '⭐', label: 'Stars' },
  apples: { icon: '🍎', label: 'Apples' },
  shells: { icon: '🐚', label: 'Shells' },
}

export const maths = {
  count: { icon: '123', label: 'Count' },
  spot: { icon: '⚄', label: 'Spot how many' },
  compare: { icon: '⚖', label: 'Which has more?' },
  add: { icon: '+', label: 'Add' },
  subtract: { icon: '−', label: 'Take away' },
  make: { icon: '□', label: 'Make a full frame' },
}

export const ranges = {
  5: { icon: '5', label: 'Up to 5' },
  10: { icon: '10', label: 'Up to 10' },
}
export type NumberRange = keyof typeof ranges

export const rewards = {
  party: { icon: '🎉', label: 'Party pop' },
  stars: { icon: '✨', label: 'Sparkle' },
  rocket: { icon: '🚀', label: 'Rocket!' },
}

export interface Ingredients {
  first: number
  second: number
}

export interface Design {
  world: keyof typeof worlds
  hero: keyof typeof heroes
  object: keyof typeof objects
  maths: keyof typeof maths
  range: NumberRange
  questions: Partial<Record<keyof typeof maths, Ingredients>>
  reward: keyof typeof rewards
  name: string
}

export const outfits: Record<Design['world'], Record<Design['hero'], string>> = {
  space: { robot: 'Moon boots', frog: 'Bubble helmet', dragon: 'Jet pack' },
  jungle: { robot: 'Explorer hat', frog: 'Trail scarf', dragon: 'Leaf cape' },
  sea: { robot: 'Diving helmet', frog: 'Snorkel and flippers', dragon: 'Sea-dragon fins' },
}

const defaultDesign: Design = {
  world: 'space', hero: 'robot', object: 'stars', maths: 'count', range: 5, questions: {}, reward: 'party', name: '',
}
const storageKey = 'day26:maths-maker'

export function loadDesign(): Design {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    const hero = saved?.hero === 'octopus' ? 'dragon' : saved?.hero
    if (saved && Object.hasOwn(worlds, saved.world) && Object.hasOwn(heroes, hero)
      && Object.hasOwn(objects, saved.object) && Object.hasOwn(maths, saved.maths)
      && Object.hasOwn(rewards, saved.reward) && typeof saved.name === 'string') {
      return { world: saved.world, hero, object: saved.object, maths: saved.maths, range: saved.range === 10 ? 10 : 5, questions: saved.questions && typeof saved.questions === 'object' ? saved.questions : {}, reward: saved.reward, name: saved.name.slice(0, 30) }
    }
  } catch {
    // The maker can still run when browser storage is unavailable.
  }
  return { ...defaultDesign, questions: {} }
}

export function saveDesign(design: Design) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(design))
  } catch {
    // The current design stays in memory.
  }
}

export function questionLimits(mode: Design['maths'], range: NumberRange, first: number) {
  return {
    minimum: mode === 'count' || mode === 'spot' ? 1 : 0,
    maximum: mode === 'spot' ? 5 : range,
    secondMaximum: mode === 'add' ? range - first
      : mode === 'subtract' ? first
      : mode === 'compare' ? range
      : 0,
  }
}

export function startingIngredients(design: Design): Ingredients {
  const saved = design.questions[design.maths]
  const limits = questionLimits(design.maths, design.range, 0)
  const fallback = design.maths === 'add' ? 2 : 3
  const first = Math.max(limits.minimum, Math.min(limits.maximum, Number.isInteger(saved?.first) ? saved!.first : fallback))
  const { secondMaximum } = questionLimits(design.maths, design.range, first)
  const second = Math.max(0, Math.min(secondMaximum, Number.isInteger(saved?.second) ? saved!.second : 1))
  return { first, second }
}

export function makeQuestion(mode: Design['maths'], range: NumberRange, previous?: string, random = Math.random) {
  const limit = mode === 'spot' ? 5 : range
  const candidates: { first: number; second: number; key: string }[] = []
  const add = (first: number, second = 0) => candidates.push({ first, second, key: `${first}:${second}` })

  for (let first = 0; first <= limit; first++) {
    if (mode === 'make') add(first)
    else if (mode === 'compare') {
      for (let second = 0; second <= limit; second++) add(first, second)
    } else if (first > 0) {
      if (mode === 'count' || mode === 'spot') add(first)
      else {
        const most = mode === 'add' ? limit - first : first
        for (let second = 0; second <= most; second++) add(first, second)
      }
    }
  }

  const varied = candidates.filter((choice) => choice.key !== previous)
  return createQuestion(mode, range, varied[Math.floor(random() * varied.length)]!, random)
}

export function createQuestion(mode: Design['maths'], range: NumberRange, { first, second }: Ingredients, random = Math.random) {
  const key = `${first}:${second}`
  const limit = mode === 'spot' ? 5 : range
  const answer = mode === 'compare' ? Math.sign(second - first) + 1
    : mode === 'make' ? limit - first
    : mode === 'subtract' ? first - second
    : first + second

  if (mode === 'compare') return { first, second, answer, choices: [0, 1, 2], key }

  const minimum = mode === 'subtract' || mode === 'make' || answer === 0 ? 0 : 1
  const start = Math.max(minimum, Math.min(answer - 1, limit - 2))
  const choices = [start, start + 1, start + 2]
  for (let index = choices.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1))
    const value = choices[index]!
    choices[index] = choices[swap]!
    choices[swap] = value
  }
  return { first, second, answer, choices, key }
}

/** Encode the playable design only. The fragment stays in the browser. */
export function encodeDesign(design: Design): string {
  const { first, second } = startingIngredients(design)
  return new URLSearchParams({
    game: '1',
    world: design.world,
    hero: design.hero,
    objects: design.object,
    type: design.maths,
    range: String(design.range),
    reward: design.reward,
    name: design.name.trim().slice(0, 30),
    first: String(first),
    second: String(second),
  }).toString()
}

function lookup<Key extends string>(choices: Record<Key, unknown>, value: string | null): Key | null {
  return value && Object.hasOwn(choices, value) ? value as Key : null
}

export function decodeDesign(hash: string): Design | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  if (params.get('game') !== '1') return null

  const world = lookup(worlds, params.get('world'))
  const hero = lookup(heroes, params.get('hero'))
  const object = lookup(objects, params.get('objects'))
  const type = lookup(maths, params.get('type'))
  const reward = lookup(rewards, params.get('reward'))
  const range = params.get('range') === '10' ? 10 : params.get('range') === '5' ? 5 : null
  const rawFirst = params.get('first')
  const rawSecond = params.get('second')
  if (!world || !hero || !object || !type || !reward || !range
    || !rawFirst || !rawSecond || !/^\d{1,2}$/.test(rawFirst) || !/^\d{1,2}$/.test(rawSecond)) return null

  const first = Number(rawFirst)
  const second = Number(rawSecond)
  const limits = questionLimits(type, range, first)
  if (first < limits.minimum || first > limits.maximum || second > limits.secondMaximum) return null

  return {
    world, hero, object, maths: type, range, reward,
    name: (params.get('name') ?? '').trim().slice(0, 30),
    questions: { [type]: { first, second } },
  }
}
