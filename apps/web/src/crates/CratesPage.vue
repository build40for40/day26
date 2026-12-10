<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  createCratesMatch,
  cycleHumanTargetMode,
  getHumanPlayer,
  getOpponentSummaries,
  getShopAbilityByHotkey,
  hardDropHumanCrate,
  moveHumanCrate,
  setHumanTargetMode,
  stepCratesMatch,
  submitHumanAnswer,
  usePlayerAbility,
  type ClearImpact,
  type CratesMatchState,
  type MathTier,
  type ShopAbilityId,
  type TargetMode,
} from '@day26/shared'

import DockyardCanvas from './DockyardCanvas.vue'
import MathsPanel from './MathsPanel.vue'
import OpponentWall from './OpponentWall.vue'
import ShopPanel from './ShopPanel.vue'

interface BotOption {
  count: number
  label: string
  players: string
}

const BOT_OPTIONS: readonly BotOption[] = [
  { count: 5, label: '5 Bots', players: '6P' },
  { count: 19, label: '19 Bots', players: '20P' },
  { count: 39, label: '39 Bots', players: '40P' },
] as const

const IMPACT_TTL_MS = 450
const SOLVED_FLASH_TTL_MS = 450
const MAX_INPUT_LENGTH = 6
const LOCKOUT_MS = 1000

const screen = ref<'lobby' | 'playing'>('lobby')
const selectedBotCount = ref<number>(19)
const match = ref<CratesMatchState | null>(null)
const inputValue = ref('')
const lockoutUntilMs = ref(0)
const lastSolvedTier = ref<MathTier | null>(null)
const lastSolvedAtMs = ref(0)
const recentImpacts = ref<Array<ClearImpact & { atMs: number }>>([])
const softDrop = ref(false)

let rafId: number | null = null
let lastFrameTs = 0

const human = computed(() => (match.value ? getHumanPlayer(match.value) : null))
const opponents = computed(() => (match.value ? getOpponentSummaries(match.value) : []))
const aliveCount = computed(() =>
  match.value ? match.value.players.filter((p) => p.board.alive).length : 0,
)
const totalCount = computed(() => (match.value ? match.value.players.length : 0))

const isGameOver = computed(() => {
  const m = match.value
  const h = human.value
  if (!m || !h) return false
  return !h.board.alive || m.phase === 'finished'
})

const isVictory = computed(() => {
  const m = match.value
  const h = human.value
  if (!m || !h) return false
  return m.winnerId === h.id || h.placement === 1
})

const finalPlacement = computed(() => {
  const h = human.value
  if (!h) return 1
  return h.placement ?? Math.max(1, aliveCount.value)
})

const doublePointsActive = computed(() => {
  const m = match.value
  const h = human.value
  if (!m || !h) return false
  return h.effects.doublePointsUntilMs > m.nowMs
})

const recentFeed = computed(() => {
  const m = match.value
  if (!m) return []
  return m.feed.slice(-5).reverse()
})

const survivalMs = computed(() => {
  const m = match.value
  const h = human.value
  if (!m || !h) return 0
  const endMs = h.eliminatedAtMs ?? m.nowMs
  return Math.max(0, endMs - m.startedAtMs)
})

const survivalTimeLabel = computed(() => formatDuration(survivalMs.value))

function formatDuration(ms: number): string {
  const totalSec = Math.floor(ms / 1000)
  const mins = Math.floor(totalSec / 60)
  const secs = totalSec % 60
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

function isHumanActive(): boolean {
  const m = match.value
  if (screen.value !== 'playing' || !m || m.phase !== 'playing') return false
  return getHumanPlayer(m).board.alive
}

function stopLoop(): void {
  if (rafId !== null) {
    window.cancelAnimationFrame(rafId)
    rafId = null
  }
  lastFrameTs = 0
  softDrop.value = false
}

function tick(ts: number): void {
  const m = match.value
  if (screen.value !== 'playing' || !m) {
    stopLoop()
    return
  }

  const h = getHumanPlayer(m)
  if (m.phase !== 'playing' || !h.board.alive) {
    stopLoop()
    return
  }

  const rawDt = lastFrameTs === 0 ? 16 : ts - lastFrameTs
  lastFrameTs = ts
  const dt = Math.min(Math.max(0, rawDt), 100)

  stepCratesMatch(m, dt, softDrop.value)

  if (recentImpacts.value.length > 0) {
    recentImpacts.value = recentImpacts.value.filter(
      (impact) => m.nowMs - impact.atMs <= IMPACT_TTL_MS,
    )
  }

  if (lastSolvedTier.value !== null && m.nowMs - lastSolvedAtMs.value > SOLVED_FLASH_TTL_MS) {
    lastSolvedTier.value = null
  }

  if (m.phase === 'playing' && h.board.alive) {
    rafId = window.requestAnimationFrame(tick)
  } else {
    rafId = null
    softDrop.value = false
  }
}

function startMatch(botCount = selectedBotCount.value): void {
  stopLoop()
  selectedBotCount.value = botCount
  match.value = createCratesMatch({ botCount })
  inputValue.value = ''
  lockoutUntilMs.value = 0
  lastSolvedTier.value = null
  lastSolvedAtMs.value = 0
  recentImpacts.value = []
  softDrop.value = false
  screen.value = 'playing'
  rafId = window.requestAnimationFrame(tick)
}

function returnToLobby(): void {
  stopLoop()
  screen.value = 'lobby'
  match.value = null
}

function appendImpacts(impacts: readonly ClearImpact[], nowMs: number): void {
  if (impacts.length === 0) return
  recentImpacts.value = [
    ...recentImpacts.value,
    ...impacts.map((impact) => ({ ...impact, atMs: nowMs })),
  ]
}

function handleDigit(digit: string): void {
  const m = match.value
  if (!isHumanActive() || !m) return
  if (lockoutUntilMs.value > m.nowMs) return
  if (inputValue.value.length >= MAX_INPUT_LENGTH) return
  if (digit === '-' && inputValue.value.length > 0) return
  inputValue.value += digit
}

function handleBackspace(): void {
  const m = match.value
  if (!isHumanActive() || !m) return
  if (lockoutUntilMs.value > m.nowMs) return
  if (inputValue.value.length === 0) return
  inputValue.value = inputValue.value.slice(0, -1)
}

function handleSubmit(): void {
  const m = match.value
  if (!isHumanActive() || !m) return
  if (lockoutUntilMs.value > m.nowMs) return

  const raw = inputValue.value.trim()
  if (raw.length === 0) return

  const result = submitHumanAnswer(m, raw)
  if (result.matched) {
    appendImpacts(result.impacts, m.nowMs)
    lastSolvedTier.value = result.matched.tier
    lastSolvedAtMs.value = m.nowMs
    inputValue.value = ''
  } else {
    lockoutUntilMs.value = m.nowMs + LOCKOUT_MS
    inputValue.value = ''
  }
}

function handleBuy(abilityId: ShopAbilityId): void {
  const m = match.value
  if (!isHumanActive() || !m) return
  const result = usePlayerAbility(m, m.humanId, abilityId)
  if (result.ok && result.impacts && result.impacts.length > 0) {
    appendImpacts(result.impacts, m.nowMs)
  }
}

function handleSelectTargetMode(mode: TargetMode): void {
  const m = match.value
  if (!isHumanActive() || !m) return
  setHumanTargetMode(m, mode)
}

function onKeyDown(e: KeyboardEvent): void {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  const m = match.value
  if (!isHumanActive() || !m) return

  const key = e.key

  if (key === 'a' || key === 'A' || key === 'ArrowLeft') {
    if (key === 'ArrowLeft') e.preventDefault()
    moveHumanCrate(m, -1)
    return
  }

  if (key === 'd' || key === 'D' || key === 'ArrowRight') {
    if (key === 'ArrowRight') e.preventDefault()
    moveHumanCrate(m, 1)
    return
  }

  if (key === 's' || key === 'S' || key === 'ArrowDown') {
    if (key === 'ArrowDown') e.preventDefault()
    softDrop.value = true
    return
  }

  if (key === 'w' || key === 'W' || key === ' ') {
    if (key === ' ') e.preventDefault()
    hardDropHumanCrate(m)
    return
  }

  if (key === 'Tab') {
    e.preventDefault()
    cycleHumanTargetMode(m)
    return
  }

  if (key === 'Backspace') {
    e.preventDefault()
    handleBackspace()
    return
  }

  if (key === 'Enter') {
    e.preventDefault()
    handleSubmit()
    return
  }

  if ((key >= '0' && key <= '9') || key === '-') {
    handleDigit(key)
    return
  }

  const ability = getShopAbilityByHotkey(key)
  if (ability) {
    handleBuy(ability.id)
  }
}

function onKeyUp(e: KeyboardEvent): void {
  if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') {
    softDrop.value = false
  }
}

function onWindowBlur(): void {
  softDrop.value = false
}

onMounted(() => {
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', onWindowBlur)
})

onUnmounted(() => {
  stopLoop()
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
  window.removeEventListener('blur', onWindowBlur)
})
</script>

<template>
  <div class="crates-root">
    <!-- Lobby / Start Screen -->
    <main v-if="screen === 'lobby'" class="lobby-shell">
      <div class="lobby-card">
        <div class="lobby-topbar">
          <a href="/day26/" class="back-link">← All Games</a>
          <span class="proto-tag">BATTLE ROYALE</span>
        </div>

        <header class="lobby-hero">
          <div class="hazard-bar" aria-hidden="true" />
          <h1 class="lobby-title">CRATES</h1>
          <p class="lobby-tagline">
            Steer falling cargo with <strong>WASD</strong>. Solve mental maths to clear your
            stack, earn points, and bury rival dockyards. Last crane standing wins.
          </p>
        </header>

        <section class="lobby-section" aria-label="Select bot count">
          <div class="section-label">DOCKYARD LOBBY SIZE</div>
          <div class="bot-options" role="radiogroup" aria-label="Lobby size">
            <button
              v-for="opt in BOT_OPTIONS"
              :key="opt.count"
              type="button"
              role="radio"
              class="bot-option-btn"
              :class="{ 'is-selected': selectedBotCount === opt.count }"
              :aria-checked="selectedBotCount === opt.count"
              @click="selectedBotCount = opt.count"
            >
              <span class="bot-option-count">{{ opt.label }}</span>
              <span class="bot-option-players">{{ opt.players }}</span>
            </button>
          </div>
        </section>

        <section class="lobby-section" aria-label="Controls summary">
          <div class="section-label">ZERO-FRICTION CONTROLS</div>
          <ul class="controls-grid">
            <li class="control-item">
              <span class="key-group"><kbd>A</kbd><kbd>D</kbd></span>
              <span class="control-desc">Move crate left / right</span>
            </li>
            <li class="control-item">
              <span class="key-group"><kbd>S</kbd></span>
              <span class="control-desc">Soft drop</span>
            </li>
            <li class="control-item">
              <span class="key-group"><kbd>W</kbd> / <kbd>Space</kbd></span>
              <span class="control-desc">Hard drop</span>
            </li>
            <li class="control-item">
              <span class="key-group"><kbd>0–9</kbd> + <kbd>Enter</kbd></span>
              <span class="control-desc">Solve any maths card</span>
            </li>
            <li class="control-item">
              <span class="key-group"><kbd>Tab</kbd></span>
              <span class="control-desc">Cycle target mode</span>
            </li>
            <li class="control-item">
              <span class="key-group"><kbd>Q E R F Z X C</kbd></span>
              <span class="control-desc">Fire shop abilities</span>
            </li>
          </ul>
        </section>

        <button type="button" class="start-match-btn" @click="startMatch()">
          START MATCH
        </button>
      </div>
    </main>

    <!-- Active Match Screen -->
    <div v-else-if="match && human" class="arena-shell">
      <div class="arena-grid">
        <!-- Left Column: Opponent Wall + Live Event Feed -->
        <aside class="col-left">
          <div class="wall-slot">
            <OpponentWall
              :opponents="opponents"
              :alive-count="aliveCount"
              :total-count="totalCount"
            />
          </div>

          <section class="feed-panel" aria-label="Live event feed">
            <div class="feed-header">
              <span class="feed-title">DOCKYARD LOG</span>
              <span class="feed-count">{{ recentFeed.length }}</span>
            </div>
            <ul class="feed-list">
              <li
                v-for="ev in recentFeed"
                :key="ev.id"
                class="feed-item"
                :class="`feed-${ev.kind}`"
              >
                <span class="feed-dot" aria-hidden="true" />
                <span class="feed-msg">{{ ev.message }}</span>
              </li>
              <li v-if="recentFeed.length === 0" class="feed-empty">Awaiting dockyard events…</li>
            </ul>
          </section>
        </aside>

        <!-- Center Column: Top Status Strip + Dockyard Canvas -->
        <main class="col-center">
          <header class="match-hud">
            <div class="hud-stats">
              <div class="hud-stat">
                <span class="hud-label">ALIVE</span>
                <span class="hud-value is-amber">{{ aliveCount }}/{{ totalCount }}</span>
              </div>
              <div class="hud-stat">
                <span class="hud-label">SOLVED</span>
                <span class="hud-value" data-testid="solved-count">{{ human.solvedCount }}</span>
              </div>
              <div class="hud-stat">
                <span class="hud-label">KOS</span>
                <span class="hud-value">{{ human.koCount }}</span>
              </div>
              <div class="hud-stat">
                <span class="hud-label">TIME</span>
                <span class="hud-value">{{ survivalTimeLabel }}</span>
              </div>
            </div>

            <div class="hud-actions">
              <button
                type="button"
                class="hud-btn"
                title="Restart match"
                @mousedown.prevent
                @click="startMatch()"
              >
                Restart
              </button>
              <button
                type="button"
                class="hud-btn is-ghost"
                title="Return to lobby"
                @mousedown.prevent
                @click="returnToLobby()"
              >
                Lobby
              </button>
            </div>
          </header>

          <div class="canvas-stage">
            <DockyardCanvas
              :board="human.board"
              :effects="human.effects"
              :now-ms="match.nowMs"
              :recent-impacts="recentImpacts"
              :ko-overlay="!human.board.alive"
            />
          </div>
        </main>

        <!-- Right Column: Maths Panel + Point Shop -->
        <aside class="col-right">
          <MathsPanel
            :problems="match.humanMaths"
            :input-value="inputValue"
            :lockout-until-ms="lockoutUntilMs"
            :now-ms="match.nowMs"
            :last-solved-tier="lastSolvedTier"
            :double-points-active="doublePointsActive"
            :disabled="isGameOver"
            @digit="handleDigit"
            @backspace="handleBackspace"
            @submit="handleSubmit"
          />

          <ShopPanel
            :points="human.points"
            :target-mode="human.targetMode"
            :effects="human.effects"
            :now-ms="match.nowMs"
            :disabled="isGameOver"
            @buy="handleBuy"
            @select-target-mode="handleSelectTargetMode"
          />
        </aside>
      </div>

      <!-- Victory / KO Overlay -->
      <div
        v-if="isGameOver"
        class="gameover-backdrop"
        role="dialog"
        aria-modal="true"
        :aria-label="isVictory ? 'Victory' : 'Knocked out'"
      >
        <div class="gameover-card" :class="isVictory ? 'is-victory' : 'is-ko'">
          <div class="gameover-stripe" aria-hidden="true" />
          <div class="gameover-rank">
            {{ isVictory ? '#1 VICTORY!' : `#${finalPlacement} KNOCKED OUT` }}
          </div>
          <p class="gameover-subtitle">
            {{
              isVictory
                ? 'Last crane standing across the dockyard.'
                : `Finished #${finalPlacement} out of ${totalCount} dockyards.`
            }}
          </p>

          <dl class="gameover-stats">
            <div class="stat-box">
              <dt>Problems Solved</dt>
              <dd>{{ human.solvedCount }}</dd>
            </div>
            <div class="stat-box">
              <dt>Total Points</dt>
              <dd>{{ human.totalPointsEarned }}</dd>
            </div>
            <div class="stat-box">
              <dt>KOs</dt>
              <dd>{{ human.koCount }}</dd>
            </div>
            <div class="stat-box">
              <dt>Time Survived</dt>
              <dd>{{ survivalTimeLabel }}</dd>
            </div>
          </dl>

          <div class="gameover-actions">
            <button type="button" class="start-match-btn" @click="startMatch()">
              PLAY AGAIN
            </button>
            <button type="button" class="secondary-btn" @click="returnToLobby()">
              LOBBY
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
*,
*::before,
*::after {
  box-sizing: border-box;
}

html,
body {
  margin: 0;
  padding: 0;
  background: #0a0f17;
  color: #edf2f7;
  font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto,
    sans-serif;
}
</style>

<style scoped>
.crates-root {
  min-height: 100dvh;
  background:
    radial-gradient(circle at 50% 0%, rgba(245, 158, 11, 0.08) 0%, transparent 55%),
    linear-gradient(180deg, #0c121c 0%, #090d14 100%);
  color: #edf2f7;
}

/* ---------------- Lobby ---------------- */
.lobby-shell {
  min-height: 100dvh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px 16px;
}

.lobby-card {
  width: 100%;
  max-width: 540px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 22px;
  border-radius: 14px;
  background: linear-gradient(180deg, #171e28 0%, #10151d 100%);
  border: 1px solid #2c3748;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.06),
    0 20px 48px rgba(0, 0, 0, 0.55);
}

.lobby-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.back-link {
  font-size: 13px;
  font-weight: 700;
  color: #94a3b8;
  text-decoration: none;
  transition: color 120ms ease;
}

.back-link:hover {
  color: #fbbf24;
}

.proto-tag {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.12em;
  padding: 3px 8px;
  border-radius: 999px;
  background: rgba(245, 158, 11, 0.14);
  border: 1px solid rgba(245, 158, 11, 0.45);
  color: #fcd34d;
}

.lobby-hero {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.hazard-bar {
  height: 8px;
  border-radius: 4px;
  background: repeating-linear-gradient(
    -45deg,
    #eab308,
    #eab308 10px,
    #1e293b 10px,
    #1e293b 20px
  );
  border: 1px solid #334155;
}

.lobby-title {
  margin: 0;
  font-size: 40px;
  font-weight: 900;
  letter-spacing: 0.14em;
  line-height: 1.05;
  color: #f8fafc;
  text-shadow: 0 2px 16px rgba(245, 158, 11, 0.25);
}

.lobby-tagline {
  margin: 0;
  font-size: 14px;
  line-height: 1.5;
  color: #cbd5e1;
}

.lobby-tagline strong {
  color: #fbbf24;
}

.lobby-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.section-label {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.12em;
  color: #94a3b8;
}

.bot-options {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.bot-option-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  padding: 11px 8px;
  border-radius: 9px;
  border: 1.5px solid #2b3545;
  background: #0e131b;
  color: #cbd5e1;
  cursor: pointer;
  transition:
    border-color 120ms ease,
    background-color 120ms ease,
    box-shadow 120ms ease,
    transform 80ms ease;
}

.bot-option-btn:hover {
  border-color: #475569;
  background: #151c27;
}

.bot-option-btn.is-selected {
  border-color: #f59e0b;
  background: rgba(245, 158, 11, 0.14);
  color: #fef3c7;
  box-shadow: 0 0 14px rgba(245, 158, 11, 0.22);
}

.bot-option-count {
  font-size: 14px;
  font-weight: 800;
}

.bot-option-players {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11px;
  font-weight: 700;
  color: #f59e0b;
}

.controls-grid {
  list-style: none;
  margin: 0;
  padding: 10px 12px;
  border-radius: 9px;
  background: #0b1017;
  border: 1px solid #232d3b;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 12px;
}

.control-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.key-group {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  font-size: 11px;
  color: #94a3b8;
}

.key-group kbd {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 10px;
  font-weight: 800;
  padding: 2px 5px;
  border-radius: 4px;
  background: #1e293b;
  border: 1px solid #3b485c;
  color: #f8fafc;
}

.control-desc {
  font-size: 11px;
  color: #94a3b8;
}

.start-match-btn {
  width: 100%;
  padding: 13px 18px;
  border-radius: 10px;
  border: 1px solid #fbbf24;
  background: linear-gradient(180deg, #f59e0b 0%, #d97706 100%);
  color: #0b0f15;
  font-size: 15px;
  font-weight: 900;
  letter-spacing: 0.1em;
  cursor: pointer;
  box-shadow: 0 6px 20px rgba(245, 158, 11, 0.3);
  transition:
    background 120ms ease,
    transform 80ms ease,
    box-shadow 120ms ease;
}

.start-match-btn:hover {
  background: linear-gradient(180deg, #fbbf24 0%, #f59e0b 100%);
  box-shadow: 0 8px 24px rgba(245, 158, 11, 0.42);
}

.start-match-btn:active {
  transform: translateY(1px);
}

.secondary-btn {
  width: 100%;
  padding: 11px 16px;
  border-radius: 10px;
  border: 1px solid #334155;
  background: #161e2b;
  color: #e2e8f0;
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.08em;
  cursor: pointer;
}

.secondary-btn:hover {
  border-color: #475569;
  background: #1e293b;
}

/* ---------------- Active Arena ---------------- */
.arena-shell {
  position: relative;
  min-height: 100dvh;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
}

.arena-grid {
  width: 100%;
  max-width: 1400px;
  margin: 0 auto;
  display: grid;
  grid-template-columns: minmax(250px, 1fr) auto minmax(320px, 380px);
  gap: 12px;
  align-items: start;
  flex: 1;
  min-height: 0;
}

.col-left {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  min-height: 0;
}

.wall-slot {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.feed-panel {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 10px;
  border-radius: 8px;
  background: linear-gradient(180deg, #171b22 0%, #111419 100%);
  border: 1px solid #2b323f;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.feed-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.feed-title {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.1em;
  color: #94a3b8;
}

.feed-count {
  font-size: 10px;
  font-weight: 700;
  color: #64748b;
}

.feed-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.feed-item {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  line-height: 1.3;
  color: #cbd5e1;
}

.feed-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
  background: #64748b;
}

.feed-attack .feed-dot {
  background: #f97316;
}

.feed-ko .feed-dot {
  background: #ef4444;
}

.feed-ko .feed-msg {
  color: #fca5a5;
}

.feed-buff .feed-dot {
  background: #10b981;
}

.feed-system .feed-dot {
  background: #fbbf24;
}

.feed-msg {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.feed-empty {
  font-size: 11px;
  color: #64748b;
}

.col-center {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.match-hud {
  width: 100%;
  max-width: 360px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  border-radius: 8px;
  background: #121925;
  border: 1px solid #2a364a;
}

.hud-stats {
  display: flex;
  align-items: center;
  gap: 10px;
}

.hud-stat {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.hud-label {
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: #64748b;
}

.hud-value {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  color: #f1f5f9;
}

.hud-value.is-amber {
  color: #fbbf24;
}

.hud-actions {
  display: flex;
  align-items: center;
  gap: 5px;
}

.hud-btn {
  padding: 4px 8px;
  border-radius: 5px;
  border: 1px solid #334155;
  background: #1c2636;
  color: #e2e8f0;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
}

.hud-btn:hover {
  border-color: #f59e0b;
  color: #fef3c7;
}

.hud-btn.is-ghost {
  background: transparent;
  color: #94a3b8;
}

.canvas-stage {
  width: 100%;
  display: flex;
  justify-content: center;
}

.col-right {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

/* Desktop viewport lock so arena fits cleanly without vertical page scroll */
@media (min-width: 1024px) {
  .arena-shell {
    height: 100dvh;
    overflow: hidden;
  }

  .arena-grid {
    height: 100%;
    align-items: stretch;
  }

  .col-left {
    height: 100%;
    overflow: hidden;
  }

  .col-center {
    height: 100%;
    justify-content: flex-start;
  }

  .canvas-stage :deep(.dockyard-shell) {
    max-width: min(360px, calc((100dvh - 118px) * 360 / 620));
  }

  .col-right {
    height: 100%;
    overflow-y: auto;
  }
}

@media (max-width: 1023px) {
  .arena-grid {
    grid-template-columns: 1fr;
    max-width: 560px;
  }

  .col-center {
    order: 1;
  }

  .col-right {
    order: 2;
  }

  .col-left {
    order: 3;
  }
}

@media (max-width: 480px) {
  .controls-grid {
    grid-template-columns: 1fr;
  }
}

/* ---------------- Victory / KO Overlay ---------------- */
.gameover-backdrop {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(7, 10, 16, 0.78);
  backdrop-filter: blur(4px);
}

.gameover-card {
  width: 100%;
  max-width: 400px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 20px;
  border-radius: 14px;
  background: linear-gradient(180deg, #19212e 0%, #101620 100%);
  border: 1.5px solid #334155;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
  text-align: center;
}

.gameover-card.is-victory {
  border-color: #f59e0b;
  box-shadow:
    0 0 32px rgba(245, 158, 11, 0.25),
    0 24px 60px rgba(0, 0, 0, 0.65);
}

.gameover-card.is-ko {
  border-color: #ef4444;
  box-shadow:
    0 0 32px rgba(239, 68, 68, 0.22),
    0 24px 60px rgba(0, 0, 0, 0.65);
}

.gameover-stripe {
  height: 6px;
  border-radius: 3px;
  background: repeating-linear-gradient(
    -45deg,
    #eab308,
    #eab308 8px,
    #1e293b 8px,
    #1e293b 16px
  );
}

.gameover-card.is-ko .gameover-stripe {
  background: repeating-linear-gradient(
    -45deg,
    #ef4444,
    #ef4444 8px,
    #1e293b 8px,
    #1e293b 16px
  );
}

.gameover-rank {
  font-size: 26px;
  font-weight: 900;
  letter-spacing: 0.08em;
  color: #f8fafc;
}

.gameover-card.is-victory .gameover-rank {
  color: #fcd34d;
}

.gameover-card.is-ko .gameover-rank {
  color: #fca5a5;
}

.gameover-subtitle {
  margin: -6px 0 0;
  font-size: 13px;
  color: #94a3b8;
}

.gameover-stats {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.stat-box {
  padding: 10px 8px;
  border-radius: 8px;
  background: #0b1017;
  border: 1px solid #243041;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.stat-box dt {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #64748b;
}

.stat-box dd {
  margin: 0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 20px;
  font-weight: 900;
  color: #f8fafc;
}

.gameover-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 2px;
}
</style>
