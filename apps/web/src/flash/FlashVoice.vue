<script setup lang="ts">
import type { VoiceConversation } from '@elevenlabs/client'
import { computed, onBeforeUnmount, ref } from 'vue'

const agentId = 'agent_9701m98ekw7weg5vre1xcwb11e0g'
const status = ref<'idle' | 'connecting' | 'connected' | 'ending'>('idle')
const error = ref('')
const busy = computed(() => status.value === 'connecting' || status.value === 'ending')
let session: VoiceConversation | null = null
let disposed = false

async function talk() {
  if (busy.value) return
  error.value = ''
  if (session) {
    status.value = 'ending'
    try {
      await session.endSession()
    } catch {
      error.value = 'The call ended unexpectedly.'
    } finally {
      session = null
      status.value = 'idle'
    }
    return
  }

  status.value = 'connecting'
  let disconnected = false
  try {
    const { VoiceConversation } = await import('@elevenlabs/client')
    if (disposed) return
    const started = await VoiceConversation.startSession({
      agentId,
      connectionType: 'webrtc',
      onDisconnect: () => {
        disconnected = true
        session = null
        if (!disposed && status.value === 'connected') status.value = 'idle'
      },
    })
    if (disposed) {
      await started.endSession()
    } else if (disconnected) {
      status.value = 'idle'
    } else {
      session = started
      status.value = 'connected'
    }
  } catch (cause) {
    if (disposed) return
    status.value = 'idle'
    error.value = cause instanceof Error && cause.name === 'NotAllowedError'
      ? 'Allow microphone access to speak to Flash.'
      : 'Couldn’t connect to Flash. Try again.'
  }
}

onBeforeUnmount(() => {
  disposed = true
  if (status.value === 'connected') void session?.endSession().catch(() => {})
})
</script>

<template>
  <div class="voice">
    <button
      type="button"
      class="fixture"
      :aria-busy="busy"
      :disabled="busy"
      @click="talk"
    >
      <span class="hardware" aria-hidden="true">
        <span class="fitting"></span>
      </span>
      <span class="plaque">
        <span class="lamp" :class="{ lit: status === 'connected' }" aria-hidden="true"></span>
        {{ status === 'connecting' ? 'Connecting…' : status === 'connected' ? 'End call' : status === 'ending' ? 'Ending…' : 'Speak here' }}
      </span>
    </button>
    <p v-if="error" class="voice-error" role="status">{{ error }}</p>
  </div>
</template>

<style scoped>
.voice { flex: 0 0 auto; margin-bottom: .4rem; }
.fixture {
  --brass-edge: #ddb778;
  position: relative;
  flex: 0 0 auto;
  width: clamp(4.4rem, 20vw, 7rem);
  min-height: 3.4rem;
  display: grid;
  justify-items: center;
  gap: .28rem;
  padding: .3rem .2rem;
  border-radius: .4rem;
  border: 1px solid transparent;
  color: #ffedc7;
  background: transparent;
  line-height: 1.1;
}

.fixture:focus-visible {
  outline: 2px solid #fff2cf;
  outline-offset: 3px;
}

.fixture:hover .plaque { border-color: #ffe1a6; }

.hardware {
  position: relative;
  display: grid;
  place-items: center;
  width: 95%;
  height: clamp(2rem, 9vw, 3.1rem);
}

.hardware {
  border: 2px solid #8c632d;
  border-top-color: var(--brass-edge);
  border-radius: .4rem;
  background: linear-gradient(145deg, #e2bf83, #76501f 56%, #bb9252);
  box-shadow: inset 0 0 0 2px #22180d, 0 .25rem .3rem #06070c;
}

.fitting {
  width: 83%;
  height: 62%;
  border: 1px solid #d9b16e;
  border-radius: .18rem;
  background: radial-gradient(circle, #120d0a 35%, #ad8347 40% 52%, transparent 61%) 0 0 / 5px 5px, #322217;
}

.plaque {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: .24rem;
  width: 100%;
  min-height: 1.65rem;
  padding: .2rem;
  border: 1px solid #966d37;
  border-radius: .17rem;
  background: linear-gradient(#2f2017, #170f0b);
  font-size: clamp(.65rem, 2.4vw, .85rem);
  white-space: nowrap;
}

.lamp {
  width: .35rem;
  height: .35rem;
  flex: 0 0 auto;
  border-radius: 50%;
  background: #886836;
}
.lamp.lit {
  background: #ffda8a;
  box-shadow: 0 0 .35rem .12rem #f1aa48;
}

 .voice-error {
  max-width: 10rem;
  margin: .25rem auto;
  color: var(--bad);
  font-size: .85rem;
}
</style>
