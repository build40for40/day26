import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import Home from './Home.vue'

describe('Home', () => {
  it('links to the daily games, Flash practice and the maker', () => {
    const links = mount(Home).findAll('a')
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
