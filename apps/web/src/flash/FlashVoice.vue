<script setup lang="ts">
import { h, ref } from 'vue'

const agentId = 'agent_9701m98ekw7weg5vre1xcwb11e0g'
const loading = ref(false)
const open = ref(false)
const error = ref('')
const Widget = () => h('elevenlabs-convai', { 'agent-id': agentId })

async function talk() {
  if (loading.value || open.value) return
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
    <button v-if="!open" type="button" class="secondary" :disabled="loading" @click="talk">
      {{ loading ? 'Calling Flash…' : 'Talk to Flash' }}
    </button>
    <p v-if="error" role="status">{{ error }}</p>
    <Widget v-if="open" />
  </div>
</template>

<style scoped>
.voice { margin-top: .75rem; }
</style>
