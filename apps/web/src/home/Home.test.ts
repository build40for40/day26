import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import Home from './Home.vue'

describe('Home', () => {
  it('links to a page for each game', () => {
    const links = mount(Home).findAll('a')
    expect(links.map((a) => a.text())).toEqual([
      expect.stringContaining('Play Flash'),
      expect.stringContaining('Pub game'),
      expect.stringContaining('Anal Friends'),
    ])
    expect(links.map((a) => a.attributes('href'))).toEqual(['/flash/', '/pub/', '/anal-friends/'])
  })
})
