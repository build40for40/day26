import { describe, expect, it } from 'vitest'
import { PUB_MENU, formatPounds, pubOrderTotal, pubTip } from './pub'

const drink = (id: string) => PUB_MENU.find((d) => d.id === id)!

describe('PUB_MENU', () => {
  it('prices every drink in whole 10p', () => {
    for (const d of PUB_MENU) expect(d.pence % 10).toBe(0)
  })

  it('has four round prices and four that are not', () => {
    expect(PUB_MENU.filter((d) => d.round).every((d) => d.pence % 50 === 0)).toBe(true)
    expect(PUB_MENU.filter((d) => d.round)).toHaveLength(4)
    expect(PUB_MENU.filter((d) => !d.round)).toHaveLength(4)
  })
})

describe('pubOrderTotal', () => {
  it('adds each line times its quantity', () => {
    const order = { lines: [{ drink: drink('lager'), quantity: 2 }, { drink: drink('coke'), quantity: 1 }] }
    expect(pubOrderTotal(order)).toBe(1540)
  })
})

describe('pubTip', () => {
  it('pays up to 15% scaled by patience, rounded to 10p', () => {
    expect(pubTip(1540, 1)).toBe(230)
    expect(pubTip(1540, 0.5)).toBe(120)
    expect(pubTip(1540, 0)).toBe(0)
  })
})

describe('formatPounds', () => {
  it('shows pence as pounds', () => {
    expect(formatPounds(1270)).toBe('£12.70')
    expect(formatPounds(250)).toBe('£2.50')
  })
})
