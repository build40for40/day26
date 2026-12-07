import '../styles/base.css'

import { createApp } from 'vue'
import { getAuth, pubReturnState } from './auth'
import FlashPage from './FlashPage.vue'

// Pub uses the existing allowlisted Flash callback, then returns to its own saved shift.
const params = new URLSearchParams(window.location.search)
if (params.has('code') && params.get('state') === pubReturnState) {
  void getAuth().finally(() => window.location.replace(`${import.meta.env.BASE_URL}pub/`)).catch(() => {})
} else {
  createApp(FlashPage).mount('#app')
}
