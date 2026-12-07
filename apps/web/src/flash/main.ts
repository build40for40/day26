import '../styles/base.css'

import { createApp } from 'vue'
import { analFriendsReturnState, getAuth, pubReturnState } from './auth'
import FlashPage from './FlashPage.vue'

// Pub and Anal Friends use the existing allowlisted Flash callback, then go back to their own saved game.
const params = new URLSearchParams(window.location.search)
const returnTo = { [pubReturnState]: 'pub/', [analFriendsReturnState]: 'anal-friends/' }[params.get('state') ?? '']
if (params.has('code') && returnTo) {
  void getAuth().finally(() => window.location.replace(`${import.meta.env.BASE_URL}${returnTo}`)).catch(() => {})
} else {
  createApp(FlashPage).mount('#app')
}
