<script setup lang="ts">
import { computed, ref } from 'vue'
import type { MathProblem, MathSet, MathTier } from '../../../../packages/shared/src/crates/types'

const props = withDefaults(
  defineProps<{
    problems: MathSet
    inputValue: string
    lockoutUntilMs: number
    nowMs: number
    lastSolvedTier?: MathTier | null
    doublePointsActive?: boolean
    disabled?: boolean
  }>(),
  {
    lastSolvedTier: null,
    doublePointsActive: false,
    disabled: false,
  },
)

const emit = defineEmits<{
  digit: [value: string]
  backspace: []
  submit: []
}>()

const showKeypad = ref(false)

interface TierMeta {
  tier: MathTier
  label: string
  problem: MathProblem
  pointsDisplay: number
  cratesLabel: string
}

const tiers = computed<TierMeta[]>(() => {
  const mult = props.doublePointsActive ? 2 : 1
  const order: readonly { tier: MathTier; label: string }[] = [
    { tier: 'easy', label: 'EASY' },
    { tier: 'medium', label: 'MEDIUM' },
    { tier: 'hard', label: 'HARD' },
  ]
  return order.map(({ tier, label }) => {
    const problem = props.problems[tier]
    return {
      tier,
      label,
      problem,
      pointsDisplay: problem.points * mult,
      cratesLabel: `-${problem.clears} ${problem.clears === 1 ? 'crate' : 'crates'}`,
    }
  })
})

const lockoutRemainingMs = computed(() => Math.max(0, props.lockoutUntilMs - props.nowMs))
const isLocked = computed(() => lockoutRemainingMs.value > 0)
const lockoutProgressPct = computed(() =>
  Math.min(100, Math.max(0, (lockoutRemainingMs.value / 1000) * 100)),
)
const lockoutSecondsLabel = computed(() => (lockoutRemainingMs.value / 1000).toFixed(1) + 's')

const canSubmit = computed(
  () => !props.disabled && !isLocked.value && props.inputValue.trim().length > 0,
)

const keypadDigits = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '-', '0'] as const

function onDigitClick(value: string) {
  if (props.disabled || isLocked.value) return
  emit('digit', value)
}

function onBackspaceClick() {
  if (props.disabled || isLocked.value) return
  emit('backspace')
}

function onSubmitClick() {
  if (!canSubmit.value) return
  emit('submit')
}
</script>

<template>
  <section class="maths-panel" :class="{ 'is-disabled': disabled }" aria-label="Mental Maths">
    <div class="maths-header">
      <span class="panel-title">SOLVE TO CLEAR</span>
      <span v-if="doublePointsActive" class="double-badge">2× PTS ACTIVE</span>
      <span v-else class="auto-hint">Auto-matches any card</span>
    </div>

    <div class="cards-grid">
      <article
        v-for="item in tiers"
        :key="item.tier"
        class="math-card"
        :class="[
          `tier-${item.tier}`,
          {
            'is-solved': lastSolvedTier === item.tier,
            'is-doubled': doublePointsActive,
          },
        ]"
      >
        <div class="card-top">
          <span class="tier-tag">{{ item.label }}</span>
          <span class="clears-badge">{{ item.cratesLabel }}</span>
        </div>

        <div class="expression">{{ item.problem.expression }}</div>

        <div class="card-bottom">
          <span class="points-badge" :class="{ 'is-doubled': doublePointsActive }">
            +{{ item.pointsDisplay }} {{ item.pointsDisplay === 1 ? 'pt' : 'pts' }}
          </span>
        </div>
      </article>
    </div>

    <div
      class="answer-terminal"
      :class="{
        'is-locked': isLocked,
        'has-value': inputValue.length > 0,
      }"
    >
      <div class="readout-row">
        <div class="readout-screen" role="status" aria-live="polite">
          <template v-if="isLocked">
            <span class="locked-text">LOCKED</span>
            <span class="locked-timer">{{ lockoutSecondsLabel }}</span>
          </template>
          <template v-else-if="inputValue.length > 0">
            <span class="readout-value">{{ inputValue }}</span>
            <span v-if="!disabled" class="cursor-bar" aria-hidden="true" />
          </template>
          <template v-else>
            <span class="readout-placeholder">Type answer + Enter</span>
            <span v-if="!disabled" class="cursor-bar is-idle" aria-hidden="true" />
          </template>
        </div>

        <button
          type="button"
          class="action-btn backspace-btn"
          title="Backspace"
          :disabled="disabled || isLocked || inputValue.length === 0"
          @mousedown.prevent
          @click="onBackspaceClick"
        >
          ⌫
        </button>

        <button
          type="button"
          class="action-btn submit-btn"
          :disabled="!canSubmit"
          @mousedown.prevent
          @click="onSubmitClick"
        >
          <span class="submit-label">ENTER</span>
          <span class="submit-glyph" aria-hidden="true">↵</span>
        </button>
      </div>

      <div v-if="isLocked" class="lockout-track" aria-hidden="true">
        <div class="lockout-fill" :style="{ width: `${lockoutProgressPct}%` }" />
      </div>

      <div class="terminal-footer">
        <span class="key-hint">Digits <kbd>0–9</kbd> · <kbd>Enter</kbd> to fire</span>
        <button
          type="button"
          class="keypad-toggle"
          :aria-expanded="showKeypad"
          @mousedown.prevent
          @click="showKeypad = !showKeypad"
        >
          {{ showKeypad ? 'Hide Pad' : 'Keypad' }}
        </button>
      </div>

      <div v-if="showKeypad" class="touch-keypad">
        <button
          v-for="key in keypadDigits"
          :key="key"
          type="button"
          class="pad-key"
          :disabled="disabled || isLocked"
          @mousedown.prevent
          @click="onDigitClick(key)"
        >
          {{ key }}
        </button>
        <button
          type="button"
          class="pad-key pad-del"
          :disabled="disabled || isLocked || inputValue.length === 0"
          @mousedown.prevent
          @click="onBackspaceClick"
        >
          ⌫
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.maths-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border-radius: 12px;
  background: linear-gradient(180deg, #1b222c 0%, #131820 100%);
  border: 1px solid #2e3846;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.05),
    0 8px 24px rgba(0, 0, 0, 0.35);
  color: #edf2f7;
  user-select: none;
}

.maths-panel.is-disabled {
  opacity: 0.72;
}

.maths-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.panel-title {
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.12em;
  color: #94a3b8;
}

.auto-hint {
  font-size: 11px;
  color: #64748b;
}

.double-badge {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.08em;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(245, 158, 11, 0.18);
  border: 1px solid rgba(251, 191, 36, 0.65);
  color: #fcd34d;
  animation: pulseGold 1.2s ease-in-out infinite;
}

.cards-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.math-card {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 9px 9px;
  border-radius: 10px;
  background: #10151c;
  border: 1px solid #2a3441;
  border-top-width: 3px;
  transition:
    transform 120ms ease,
    border-color 140ms ease,
    box-shadow 180ms ease;
}

.tier-easy {
  border-top-color: #10b981;
}

.tier-medium {
  border-top-color: #f59e0b;
}

.tier-hard {
  border-top-color: #ef4444;
}

.math-card.is-solved {
  animation: solvedFlash 420ms ease-out;
}

.tier-easy.is-solved {
  border-color: #34d399;
  box-shadow: 0 0 18px rgba(16, 185, 129, 0.45);
}

.tier-medium.is-solved {
  border-color: #fbbf24;
  box-shadow: 0 0 18px rgba(245, 158, 11, 0.45);
}

.tier-hard.is-solved {
  border-color: #f87171;
  box-shadow: 0 0 18px rgba(239, 68, 68, 0.45);
}

.card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}

.tier-tag {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.08em;
}

.tier-easy .tier-tag {
  color: #34d399;
}

.tier-medium .tier-tag {
  color: #fbbf24;
}

.tier-hard .tier-tag {
  color: #f87171;
}

.clears-badge {
  font-size: 10px;
  font-weight: 700;
  color: #cbd5e1;
  background: rgba(148, 163, 184, 0.14);
  padding: 1px 5px;
  border-radius: 4px;
  white-space: nowrap;
}

.expression {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: clamp(16px, 1.9vw, 20px);
  font-weight: 800;
  letter-spacing: -0.02em;
  text-align: center;
  color: #f8fafc;
  padding: 4px 0;
  white-space: nowrap;
}

.card-bottom {
  display: flex;
  justify-content: center;
}

.points-badge {
  font-size: 11px;
  font-weight: 800;
  padding: 2px 8px;
  border-radius: 999px;
  letter-spacing: 0.02em;
}

.tier-easy .points-badge {
  color: #6ee7b7;
  background: rgba(16, 185, 129, 0.14);
  border: 1px solid rgba(16, 185, 129, 0.35);
}

.tier-medium .points-badge {
  color: #fcd34d;
  background: rgba(245, 158, 11, 0.14);
  border: 1px solid rgba(245, 158, 11, 0.35);
}

.tier-hard .points-badge {
  color: #fca5a5;
  background: rgba(239, 68, 68, 0.16);
  border: 1px solid rgba(239, 68, 68, 0.38);
}

.points-badge.is-doubled {
  color: #fef08a;
  background: rgba(245, 158, 11, 0.28);
  border-color: #fbbf24;
  box-shadow: 0 0 10px rgba(251, 191, 36, 0.25);
}

.answer-terminal {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 9px;
  border-radius: 10px;
  background: #0b0f15;
  border: 1.5px solid #334155;
  transition:
    border-color 140ms ease,
    box-shadow 140ms ease;
}

.answer-terminal.has-value {
  border-color: #f59e0b;
  box-shadow: 0 0 0 1px rgba(245, 158, 11, 0.25);
}

.answer-terminal.is-locked {
  border-color: #ef4444;
  background: #1a0d10;
  box-shadow: 0 0 14px rgba(239, 68, 68, 0.28);
  animation: lockoutShake 360ms cubic-bezier(0.36, 0.07, 0.19, 0.97);
}

.readout-row {
  display: flex;
  align-items: stretch;
  gap: 6px;
}

.readout-screen {
  flex: 1;
  min-height: 44px;
  padding: 0 12px;
  border-radius: 7px;
  background: #070a0f;
  border: 1px solid #1e293b;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 4px;
  overflow: hidden;
}

.readout-value {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 24px;
  font-weight: 800;
  letter-spacing: 0.06em;
  color: #f8fafc;
}

.readout-placeholder {
  font-size: 13px;
  font-weight: 600;
  color: #64748b;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cursor-bar {
  display: inline-block;
  width: 2.5px;
  height: 22px;
  border-radius: 1px;
  background: #f59e0b;
  animation: cursorBlink 950ms steps(2, start) infinite;
}

.cursor-bar.is-idle {
  height: 16px;
  background: #475569;
}

.locked-text {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 16px;
  font-weight: 900;
  letter-spacing: 0.14em;
  color: #f87171;
}

.locked-timer {
  margin-left: auto;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 13px;
  font-weight: 700;
  color: #fca5a5;
}

.action-btn {
  border: 1px solid #334155;
  border-radius: 7px;
  font-weight: 800;
  cursor: pointer;
  transition:
    background-color 120ms ease,
    border-color 120ms ease,
    transform 80ms ease;
}

.action-btn:active:not(:disabled) {
  transform: translateY(1px);
}

.action-btn:disabled {
  opacity: 0.38;
  cursor: not-allowed;
}

.backspace-btn {
  width: 40px;
  background: #17202b;
  color: #cbd5e1;
  font-size: 16px;
}

.backspace-btn:hover:not(:disabled) {
  background: #233041;
  border-color: #475569;
}

.submit-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 0 13px;
  background: linear-gradient(180deg, #f59e0b 0%, #d97706 100%);
  border-color: #fbbf24;
  color: #0b0f15;
  font-size: 12px;
  letter-spacing: 0.06em;
}

.submit-btn:hover:not(:disabled) {
  background: linear-gradient(180deg, #fbbf24 0%, #f59e0b 100%);
}

.submit-glyph {
  font-size: 14px;
  line-height: 1;
}

.lockout-track {
  height: 4px;
  width: 100%;
  border-radius: 999px;
  background: rgba(239, 68, 68, 0.2);
  overflow: hidden;
}

.lockout-fill {
  height: 100%;
  background: linear-gradient(90deg, #ef4444, #f97316);
  transition: width 40ms linear;
}

.terminal-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.key-hint {
  font-size: 11px;
  color: #64748b;
}

.key-hint kbd {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 10px;
  font-weight: 700;
  padding: 1px 4px;
  border-radius: 3px;
  background: #1e293b;
  border: 1px solid #334155;
  color: #cbd5e1;
}

.keypad-toggle {
  background: transparent;
  border: 1px solid #2e3846;
  border-radius: 5px;
  padding: 2px 7px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: #94a3b8;
  cursor: pointer;
}

.keypad-toggle:hover {
  border-color: #475569;
  color: #e2e8f0;
}

.touch-keypad {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  padding-top: 4px;
}

.pad-key {
  height: 36px;
  border-radius: 7px;
  border: 1px solid #2e3846;
  background: #17202b;
  color: #f1f5f9;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 16px;
  font-weight: 800;
  cursor: pointer;
}

.pad-key:hover:not(:disabled) {
  background: #233041;
  border-color: #475569;
}

.pad-key:active:not(:disabled) {
  transform: translateY(1px);
}

.pad-key:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.pad-del {
  color: #fca5a5;
}

@keyframes cursorBlink {
  0%,
  49% {
    opacity: 1;
  }
  50%,
  100% {
    opacity: 0;
  }
}

@keyframes lockoutShake {
  0%,
  100% {
    transform: translateX(0);
  }
  18% {
    transform: translateX(-6px);
  }
  36% {
    transform: translateX(6px);
  }
  54% {
    transform: translateX(-4px);
  }
  72% {
    transform: translateX(4px);
  }
  88% {
    transform: translateX(-2px);
  }
}

@keyframes solvedFlash {
  0% {
    transform: scale(1.04);
    filter: brightness(1.35);
  }
  100% {
    transform: scale(1);
    filter: brightness(1);
  }
}

@keyframes pulseGold {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.72;
  }
}

@media (max-width: 420px) {
  .cards-grid {
    grid-template-columns: 1fr;
  }

  .math-card {
    flex-direction: row;
    align-items: center;
    padding: 8px 10px;
  }

  .card-top {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
