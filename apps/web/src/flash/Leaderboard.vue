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
  <section class="card leaderboard">
    <h2>Today's leaderboard</h2>
    <p class="muted">Total time · looking + answering</p>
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
.leaderboard {
  background: #0b101a;
  border-color: #a77e48;
}
h2 { margin: 0; color: var(--ink); font-size: 1.25rem; }
ol { margin: 1rem 0 0; padding-left: 1.75rem; }
li { padding: .55rem .1rem .55rem .35rem; border-top: 1px solid var(--line); }
li span { display: inline-block; max-width: calc(100% - 6rem); overflow-wrap: anywhere; }
li strong { float: right; font-variant-numeric: tabular-nums; }
.error { color: var(--bad); }
</style>
