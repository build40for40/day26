<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { formatTime } from '@day26/shared'
import { fetchLeaderboard, type LeaderboardRow } from './api'

const props = defineProps<{ date: string; refresh?: number }>()

const rows = ref<LeaderboardRow[] | null>(null)
const error = ref('')

async function load() {
  error.value = ''
  try {
    rows.value = await fetchLeaderboard(props.date)
  } catch (e) {
    error.value = e instanceof Error ? e.message : "The leaderboard isn't loading right now."
  }
}

onMounted(load)
defineExpose({ load })
</script>

<template>
  <section class="card">
    <h2>Today's leaderboard</h2>
    <p v-if="error" class="error">{{ error }} <button class="secondary" @click="load">Try again</button></p>
    <p v-else-if="rows === null" class="muted">Loading…</p>
    <p v-else-if="rows.length === 0" class="muted">Nobody yet. Be the first.</p>
    <ol v-else>
      <li v-for="(row, i) in rows" :key="i">
        <span>{{ row.name }}</span>
        <strong>{{ formatTime(row.totalMs) }}</strong>
      </li>
    </ol>
  </section>
</template>

<style scoped>
h2 {
  font-size: 1.1rem;
  margin: 0 0 0.5rem;
}
ol {
  margin: 0;
  padding-left: 1.5rem;
}
li {
  padding: 0.25rem 0;
}
li span {
  display: inline-block;
  max-width: 14rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: bottom;
}
li strong {
  float: right;
}
.error {
  color: var(--bad);
}
</style>
