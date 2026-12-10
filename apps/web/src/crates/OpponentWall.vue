<script setup lang="ts">
import { computed } from 'vue'
import {
  CRATES_DANGER_ROW,
  CRATES_ROWS,
  type OpponentSummary,
} from '../../../../packages/shared/src/crates/types'

const props = defineProps<{
  opponents: readonly OpponentSummary[]
  aliveCount: number
  totalCount: number
}>()

const emit = defineEmits<{
  selectOpponent: [id: string]
}>()

const DANGER_HEIGHT = CRATES_ROWS - CRATES_DANGER_ROW
const DANGER_LINE_TOP_PCT = `${(CRATES_DANGER_ROW / CRATES_ROWS) * 100}%`
const COLUMN_INDICES = [0, 1, 2, 3, 4, 5, 6, 7] as const

const isDense = computed(() => props.opponents.length > 20)
const isVeryDense = computed(() => props.opponents.length > 30)

function isInDanger(opponent: OpponentSummary): boolean {
  return opponent.alive && opponent.maxHeight >= DANGER_HEIGHT
}

function getColumnHeight(opponent: OpponentSummary, colIndex: number): number {
  const raw = opponent.columnHeights[colIndex] ?? 0
  return Math.max(0, Math.min(CRATES_ROWS, raw))
}

function getBarHeightPct(height: number): string {
  return `${(height / CRATES_ROWS) * 100}%`
}

function isColumnDanger(height: number): boolean {
  return height >= DANGER_HEIGHT
}

function cardAriaLabel(opponent: OpponentSummary): string {
  if (!opponent.alive) {
    const rank = opponent.placement !== null ? ` #${opponent.placement}` : ''
    return `${opponent.name}, knocked out${rank}`
  }
  const tags: string[] = [`${opponent.points} points`]
  if (opponent.isTargeted) tags.push('targeted')
  if (opponent.isAttacker) tags.push('attacked you')
  if (isInDanger(opponent)) tags.push('danger zone')
  if (opponent.isOverclocked) tags.push('overclocked')
  if (opponent.isScrambled) tags.push('scrambled')
  return `${opponent.name}: ${tags.join(', ')}`
}
</script>

<template>
  <section class="opponent-wall" aria-label="Opponents">
    <header class="wall-header">
      <div class="wall-title-group">
        <span class="live-dot" aria-hidden="true" />
        <h2 class="wall-title">DOCKYARDS</h2>
      </div>
      <div class="alive-counter" aria-live="polite">
        <span class="alive-label">ALIVE</span>
        <span class="alive-value">{{ aliveCount }}</span>
        <span class="alive-sep">/</span>
        <span class="alive-total">{{ totalCount }}</span>
      </div>
    </header>

    <div
      v-if="opponents.length > 0"
      class="wall-grid"
      :class="{
        'wall-grid--dense': isDense,
        'wall-grid--very-dense': isVeryDense,
      }"
    >
      <button
        v-for="opp in opponents"
        :key="opp.id"
        type="button"
        class="opp-card"
        :class="{
          'opp-card--danger': isInDanger(opp),
          'opp-card--targeted': opp.alive && opp.isTargeted,
          'opp-card--attacker': opp.alive && opp.isAttacker,
          'opp-card--ko': !opp.alive,
          'opp-card--scrambled': opp.alive && opp.isScrambled,
        }"
        :disabled="!opp.alive"
        :aria-pressed="opp.alive && opp.isTargeted"
        :aria-label="cardAriaLabel(opp)"
        @click="emit('selectOpponent', opp.id)"
      >
        <!-- Corner reticle brackets when targeted -->
        <span
          v-if="opp.alive && opp.isTargeted"
          class="target-badge"
          title="Current target"
          aria-hidden="true"
        >
          <svg viewBox="0 0 16 16" class="reticle-icon">
            <circle cx="8" cy="8" r="4.5" fill="none" stroke="currentColor" stroke-width="1.6" />
            <path
              d="M8 1.5v2.5M8 12v2.5M1.5 8H4M12 8h2.5"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linecap="round"
            />
          </svg>
        </span>

        <!-- Card header: name + points -->
        <div class="opp-header">
          <span class="opp-name" :title="opp.name">{{ opp.name }}</span>
          <span class="opp-pts" :title="`${opp.points} points`">{{ opp.points }}</span>
        </div>

        <!-- Mini 8-column stack visualizer -->
        <div class="mini-board" aria-hidden="true">
          <div class="danger-line" :style="{ top: DANGER_LINE_TOP_PCT }" />
          <div class="mini-bars">
            <div v-for="colIdx in COLUMN_INDICES" :key="colIdx" class="mini-col">
              <div
                class="mini-bar"
                :class="{
                  'mini-bar--danger': isColumnDanger(getColumnHeight(opp, colIdx)),
                  'mini-bar--ko': !opp.alive,
                }"
                :style="{ height: getBarHeightPct(getColumnHeight(opp, colIdx)) }"
              />
            </div>
          </div>

          <!-- Status / attacker badges overlay inside bottom-left of mini board -->
          <div
            v-if="opp.alive && (opp.isAttacker || opp.isOverclocked || opp.isScrambled)"
            class="status-strip"
          >
            <span
              v-if="opp.isAttacker"
              class="status-badge status-badge--attacker"
              title="Attacked you"
            >
              !
            </span>
            <span
              v-if="opp.isOverclocked"
              class="status-badge status-badge--overclock"
              title="Overclocked"
            >
              ⚡
            </span>
            <span
              v-if="opp.isScrambled"
              class="status-badge status-badge--scramble"
              title="Scrambled"
            >
              ~
            </span>
          </div>
        </div>

        <!-- KO Stamp Overlay -->
        <div v-if="!opp.alive" class="ko-overlay" aria-hidden="true">
          <span class="ko-stamp">KO</span>
          <span v-if="opp.placement !== null" class="ko-rank">#{{ opp.placement }}</span>
        </div>
      </button>
    </div>

    <div v-else class="wall-empty">NO OPPONENTS</div>
  </section>
</template>

<style scoped>
.opponent-wall {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
  max-height: 100%;
  padding: 8px;
  background: linear-gradient(180deg, #171b22 0%, #111419 100%);
  border: 1px solid #2b323f;
  border-radius: 8px;
  color: #e5e7eb;
  font-family: ui-monospace, 'SFMono-Regular', Menlo, Monaco, Consolas, monospace;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04);
  overflow: hidden;
}

.wall-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 5px 8px;
  background: #0d1015;
  border: 1px solid #262d39;
  border-left: 3px solid #f59e0b;
  border-radius: 4px;
  flex-shrink: 0;
}

.wall-title-group {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.live-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #22c55e;
  box-shadow: 0 0 6px rgba(34, 197, 94, 0.75);
  flex-shrink: 0;
}

.wall-title {
  margin: 0;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.1em;
  color: #9ca3af;
}

.alive-counter {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  font-variant-numeric: tabular-nums;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.06em;
  color: #f3f4f6;
  white-space: nowrap;
}

.alive-label {
  color: #f59e0b;
  font-size: 10px;
}

.alive-value {
  color: #fef3c7;
  font-size: 13px;
}

.alive-sep,
.alive-total {
  color: #6b7280;
  font-size: 11px;
}

.wall-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
  gap: 6px;
  overflow-y: auto;
  min-height: 0;
  padding: 2px;
  align-content: start;
}

.wall-grid--dense {
  grid-template-columns: repeat(auto-fill, minmax(70px, 1fr));
  gap: 5px;
}

.wall-grid--very-dense {
  grid-template-columns: repeat(auto-fill, minmax(62px, 1fr));
  gap: 4px;
}

.opp-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 5px;
  background: #1b2029;
  border: 1.5px solid #2f3847;
  border-radius: 5px;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.12s ease,
    transform 0.1s ease,
    box-shadow 0.15s ease;
  overflow: hidden;
  min-width: 0;
}

.wall-grid--dense .opp-card {
  padding: 4px;
  gap: 3px;
}

.opp-card:hover:not(:disabled) {
  border-color: #64748b;
  background: #212733;
}

.opp-card:focus-visible {
  outline: 2px solid #fbbf24;
  outline-offset: 1px;
}

.opp-card--attacker {
  border-color: #f97316;
}

.opp-card--danger {
  border-color: #ef4444;
  animation: danger-pulse 0.9s ease-in-out infinite;
}

.opp-card--targeted {
  border-color: #fbbf24;
  box-shadow:
    0 0 0 1px rgba(251, 191, 36, 0.7),
    0 0 10px rgba(245, 158, 11, 0.45);
  background: #24211b;
}

.opp-card--targeted.opp-card--danger {
  border-color: #f87171;
  box-shadow:
    0 0 0 1px rgba(251, 191, 36, 0.85),
    0 0 12px rgba(239, 68, 68, 0.65);
}

.opp-card--scrambled {
  border-style: dashed;
}

.opp-card--ko {
  opacity: 0.45;
  cursor: default;
  filter: grayscale(0.65);
  border-color: #242a34;
  background: #13161c;
}

.target-badge {
  position: absolute;
  top: -1px;
  right: -1px;
  z-index: 3;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 17px;
  height: 17px;
  background: linear-gradient(135deg, #f59e0b 0%, #dc2626 100%);
  color: #fffbeb;
  border-bottom-left-radius: 5px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.6);
  pointer-events: none;
}

.reticle-icon {
  width: 12px;
  height: 12px;
}

.opp-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 3px;
  min-width: 0;
}

.opp-card--targeted .opp-header {
  padding-right: 12px;
}

.opp-name {
  font-size: 10px;
  font-weight: 700;
  color: #e5e7eb;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
  flex: 1;
}

.wall-grid--dense .opp-name {
  font-size: 9px;
}

.opp-pts {
  flex-shrink: 0;
  padding: 0 4px;
  border-radius: 3px;
  background: rgba(245, 158, 11, 0.16);
  border: 1px solid rgba(245, 158, 11, 0.35);
  color: #fbbf24;
  font-size: 9px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  line-height: 1.4;
}

.mini-board {
  position: relative;
  height: 46px;
  background: #0d1016;
  border: 1px solid #262e3b;
  border-radius: 3px;
  padding: 2px;
  overflow: hidden;
}

.wall-grid--dense .mini-board {
  height: 38px;
}

.wall-grid--very-dense .mini-board {
  height: 32px;
}

.danger-line {
  position: absolute;
  left: 0;
  right: 0;
  border-top: 1px dashed rgba(239, 68, 68, 0.45);
  pointer-events: none;
  z-index: 1;
}

.mini-bars {
  position: relative;
  z-index: 0;
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: 1.5px;
  height: 100%;
  align-items: end;
}

.mini-col {
  height: 100%;
  display: flex;
  align-items: flex-end;
  background: rgba(255, 255, 255, 0.025);
  border-radius: 1px;
  overflow: hidden;
}

.mini-bar {
  width: 100%;
  background: linear-gradient(180deg, #f59e0b 0%, #b45309 100%);
  border-top: 1px solid #fde68a;
  border-radius: 1px 1px 0 0;
  transition: height 0.14s ease-out;
}

.mini-bar--danger {
  background: linear-gradient(180deg, #ef4444 0%, #ea580c 100%);
  border-top-color: #fecaca;
}

.mini-bar--ko {
  background: #4b5563;
  border-top-color: #6b7280;
}

.status-strip {
  position: absolute;
  top: 2px;
  left: 2px;
  z-index: 2;
  display: inline-flex;
  gap: 2px;
  pointer-events: none;
}

.status-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 13px;
  height: 13px;
  padding: 0 2px;
  border-radius: 2px;
  font-size: 9px;
  font-weight: 900;
  line-height: 1;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.7);
}

.status-badge--attacker {
  background: #ea580c;
  color: #fff7ed;
}

.status-badge--overclock {
  background: #eab308;
  color: #1c1917;
}

.status-badge--scramble {
  background: #a855f7;
  color: #faf5ff;
}

.ko-overlay {
  position: absolute;
  inset: 0;
  z-index: 4;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  background: rgba(10, 12, 16, 0.58);
  pointer-events: none;
}

.ko-stamp {
  padding: 1px 6px;
  border: 2px solid #ef4444;
  border-radius: 3px;
  color: #fca5a5;
  background: rgba(127, 29, 29, 0.75);
  font-size: 12px;
  font-weight: 900;
  letter-spacing: 0.12em;
  transform: rotate(-8deg);
  line-height: 1.1;
}

.ko-rank {
  font-size: 10px;
  font-weight: 800;
  color: #d1d5db;
  font-variant-numeric: tabular-nums;
}

.wall-empty {
  padding: 16px 8px;
  text-align: center;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #6b7280;
}

@keyframes danger-pulse {
  0%,
  100% {
    box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.15);
  }
  50% {
    box-shadow: 0 0 0 2px rgba(239, 68, 68, 0.55), 0 0 10px rgba(239, 68, 68, 0.45);
  }
}

@media (prefers-reduced-motion: reduce) {
  .opp-card--danger {
    animation: none;
    box-shadow: 0 0 0 1.5px rgba(239, 68, 68, 0.7);
  }
  .mini-bar {
    transition: none;
  }
}
</style>
