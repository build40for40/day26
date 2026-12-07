<script setup lang="ts">
defineProps<{ title: string; blurb: string }>()
const home = import.meta.env.BASE_URL
</script>

<template>
  <main>
    <p><a :href="home">All games</a></p>
    <h1>{{ title }}</h1>
    <p class="card">{{ blurb }}</p>
    <p class="muted">Still being built. Check back soon.</p>
  </main>
</template>
