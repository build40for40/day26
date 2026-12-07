import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import Home from './Home.vue'

describe('Home', () => {
  it('links to Flash practice and to each daily game', () => {
    const links = mount(Home).findAll('a')
    expect(links.map((a) => a.attributes('href'))).toEqual([
      '/flash/?practice=1',
      '/flash/',
      '/pub/',
      '/anal-friends/',
    ])
  })
})
