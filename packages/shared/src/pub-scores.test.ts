import { expect, it } from 'vitest'
import { PubGame, pubOrderTotal } from './pub'
import { parsePubScore, type PubScoreEvent } from './pub-scores'

const date = '2026-12-07'

it('replays the submitted shift and calculates the actual takings', () => {
  const game = new PubGame(date)
  game.start()
  const events: PubScoreEvent[] = []
  for (let i = 0; i < 80; i++) {
    events.push(35.75)
    game.tick(35.75)
  }
  const order = game.selectedOrder!
  events.push([order.id, 1], [order.id, pubOrderTotal(order.order)])
  game.serve(1)
  game.serve(pubOrderTotal(order.order))
  while (game.status === 'playing') {
    events.push(100)
    game.tick(100)
  }
  expect(parsePubScore({ date, name: ' Pat ', events, takingsPence: 999_999 }, date)).toEqual({
    date,
    name: 'Pat',
    takingsPence: game.takingsPence,
    ordersServed: 1,
  })
  expect(parsePubScore({ date, name: 'Pat', events: events.slice(0, -1) }, date)).toBeNull()
  expect(parsePubScore({ date, name: 'Pat', events: [[999, 1], ...events] }, date)).toBeNull()
  expect(parsePubScore({ date, name: 'Pat', events }, '2026-12-08')).toBeNull()
})
