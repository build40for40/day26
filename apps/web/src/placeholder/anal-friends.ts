import '../styles/base.css'

import { createApp, h } from 'vue'
import ComingSoon from './ComingSoon.vue'

createApp({
  render: () =>
    h(ComingSoon, {
      title: 'Anal Friends',
      blurb: 'The bill arrives and the friends have conditions. Split it fairly before the timer runs out.',
    }),
}).mount('#app')
