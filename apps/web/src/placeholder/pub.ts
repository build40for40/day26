import '../styles/base.css'

import { createApp, h } from 'vue'
import ComingSoon from './ComingSoon.vue'

createApp({
  render: () => h(ComingSoon, { title: 'Pub game', blurb: 'Drink orders keep coming and you work out each total. The queue fills up faster and faster.' }),
}).mount('#app')
