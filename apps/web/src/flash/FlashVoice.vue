<script setup lang="ts">
import { h, ref } from 'vue'

const agentId = 'agent_9701m98ekw7weg5vre1xcwb11e0g'
const loading = ref(false)
const open = ref(false)
const error = ref('')
const Widget = () => h('elevenlabs-convai', { 'agent-id': agentId })

async function talk() {
  if (loading.value) return
  if (open.value) {
    open.value = false
    return
  }
  loading.value = true
  error.value = ''
  try {
    if (!customElements.get('elevenlabs-convai')) {
      await new Promise<void>((resolve, reject) => {
        const script = document.createElement('script')
        script.src = 'https://unpkg.com/@elevenlabs/convai-widget-embed@0.30.0'
        script.onload = () => resolve()
        script.onerror = () => {
          script.remove()
          reject(new Error('Voice widget failed to load'))
        }
        document.head.append(script)
      })
    }
    if (!customElements.get('elevenlabs-convai')) throw new Error('Voice widget did not initialize')
    open.value = true
  } catch {
    error.value = 'Flash’s voice is taking a catnap. Try again.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="voice">
    <button
      type="button"
      class="voice-chip"
      :aria-expanded="open"
      :aria-label="open ? 'Close Flash chat' : 'Talk to Flash'"
      :aria-busy="loading"
      :disabled="loading"
      @click="talk"
    >
      <span aria-hidden="true">{{ loading ? 'Calling…' : open ? 'Close' : 'Talk to Flash' }}</span>
    </button>
    <p v-if="error" class="voice-error" role="status">{{ error }}</p>
    <Widget v-if="open" />
  </div>
</template>

<style scoped>
.voice-chip {
  position: absolute;
  z-index: 1;
  left: 26%;
  bottom: 15%;
  translate: -50% 50%;
  rotate: -14deg;
  display: grid;
  place-items: center;
  width: clamp(3.65rem, 14vw, 4.75rem);
  aspect-ratio: 1;
  padding: .45rem;
  border: 2px solid #f1d6a2;
  border-radius: 50%;
  background: repeating-conic-gradient(#dbc192 0deg 12deg, #761e33 12deg 45deg);
  box-shadow: 0 4px 0 #481023, 1px 9px 12px #05070dbb;
  color: #fff2d6;
  line-height: 1;
  transition: rotate .2s ease-out, scale .2s ease-out;
}

.voice-chip span {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  padding: .2rem;
  border: 1px dashed #d0ad75;
  border-radius: 50%;
  background: radial-gradient(#85283e, #531324);
  font-size: clamp(.63rem, 2.3vw, .79rem);
}

.voice-chip:not(:disabled):hover,
.voice-chip:focus-visible {
  rotate: -3deg;
  scale: 1.07;
}

.voice-chip:focus-visible {
  outline: 2px solid white;
  outline-offset: 4px;
}

.voice-error {
  color: var(--bad);
  font-size: .875rem;
}

@media (prefers-reduced-motion: reduce) {
  .voice-chip { transition: none; }
}
</style>
