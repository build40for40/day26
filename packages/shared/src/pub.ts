export interface PubDrink {
  id: string
  name: string
  pence: number
  /** Round-priced drinks come first; the rest join from the second difficulty step. */
  round: boolean
}

export interface PubOrderLine {
  drink: PubDrink
  quantity: number
}

export interface PubOrder {
  lines: PubOrderLine[]
}

export const PUB_MENU: readonly PubDrink[] = [
  { id: 'coke', name: 'Coke', pence: 300, round: true },
  { id: 'lime-soda', name: 'Lime and soda', pence: 250, round: true },
  { id: 'ale', name: 'Pint of ale', pence: 550, round: true },
  { id: 'wine-bottle', name: 'Bottle of house wine', pence: 2400, round: true },
  { id: 'lager', name: 'Pint of lager', pence: 620, round: false },
  { id: 'stout', name: 'Pint of stout', pence: 640, round: false },
  { id: 'cider', name: 'Pint of cider', pence: 590, round: false },
  { id: 'red', name: 'Glass of red', pence: 730, round: false },
]

export const PUB_MAX_OPEN_ORDERS = 10
export const PUB_MAX_TIP = 0.15

export function pubOrderTotal(order: PubOrder): number {
  return order.lines.reduce((sum, line) => sum + line.drink.pence * line.quantity, 0)
}

/** Up to 15% of the order, scaled by the patience left (0 to 1), rounded to 10p. */
export function pubTip(totalPence: number, patience: number): number {
  const share = Math.min(Math.max(patience, 0), 1) * PUB_MAX_TIP
  return Math.round((totalPence * share) / 10) * 10
}

/** 1270 → "£12.70" */
export function formatPounds(pence: number): string {
  return `£${(pence / 100).toFixed(2)}`
}
