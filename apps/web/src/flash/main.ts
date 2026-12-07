import '../styles/base.css'

import { createApp } from 'vue'
import { callbackReturnTo, getAuth } from './auth'
import FlashPage from './FlashPage.vue'

// Other games reuse the allowlisted Flash WorkOS callback, then return to their own page once the code is exchanged.
const params = new URLSearchParams(window.location.search)
const returnTo = params.has('code') ? callbackReturnTo(window.location.search) : null
if (returnTo && new URL(returnTo).pathname !== window.location.pathname) {
  void getAuth()
    .catch(() => {})
    .finally(() => window.location.replace(returnTo))
} else {
  createApp(FlashPage).mount('#app')
}
