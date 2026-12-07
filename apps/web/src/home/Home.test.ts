import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import Home from './Home.vue'

describe('Home', () => {
  it('links to the daily games, Flash practice and the maker', () => {
    const page = mount(Home)
    const links = page.findAll('a[href^="/"]')
    expect(page.get('#grown-up-games').findAll('article')).toHaveLength(3)
    expect(page.get('#kids-games').get('a').attributes('href')).toBe('/make/')
    expect(links[0]?.classes()).toContain('primary')
    expect(links[1]?.classes()).not.toContain('primary')
    expect(links.map((a) => a.attributes('href'))).toEqual([
      '/flash/',
      '/flash/?practice=1',
      '/pub/',
      '/anal-friends/',
      '/make/',
    ])
  })
})
