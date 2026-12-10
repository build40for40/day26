<script setup lang="ts">
import { computed } from 'vue'
import {
  SHOP_ABILITIES,
  TARGET_MODES,
  type ActiveEffects,
  type ShopAbilityDef,
  type ShopAbilityId,
  type TargetMode,
} from '../../../../packages/shared/src/crates/types'

const props = withDefaults(
  defineProps<{
    points: number
    targetMode: TargetMode
    effects: ActiveEffects
    nowMs: number
    disabled?: boolean
  }>(),
  {
    disabled: false,
  },
)

const emit = defineEmits<{
  buy: [abilityId: ShopAbilityId]
  selectTargetMode: [mode: TargetMode]
}>()

const TARGET_LABELS: Record<TargetMode, string> = {
  leader: 'Leader',
  random: 'Random',
  attackers: 'Attackers',
  'nearly-out': 'Nearly Out',
}

interface EffectChip {
  id: string
  label: string
  seconds: number
  kind: 'buff' | 'debuff' | 'gold'
}

const activeEffectChips = computed<EffectChip[]>(() => {
  const chips: EffectChip[] = []
  const { effects, nowMs } = props

  if (effects.doublePointsUntilMs > nowMs) {
    chips.push({
      id: 'double-points',
      label: '2× PTS',
      seconds: Math.ceil((effects.doublePointsUntilMs - nowMs) / 1000),
      kind: 'gold',
    })
  }
  if (effects.slowCraneUntilMs > nowMs) {
    chips.push({
      id: 'slow-crane',
      label: 'SLOW',
      seconds: Math.ceil((effects.slowCraneUntilMs - nowMs) / 1000),
      kind: 'buff',
    })
  }
  if (effects.overclockedUntilMs > nowMs) {
    chips.push({
      id: 'overclocked',
      label: 'OVERCLOCK',
      seconds: Math.ceil((effects.overclockedUntilMs - nowMs) / 1000),
      kind: 'debuff',
    })
  }
  if (effects.scrambledUntilMs > nowMs) {
    chips.push({
      id: 'scrambled',
      label: 'SCRAMBLED',
      seconds: Math.ceil((effects.scrambledUntilMs - nowMs) / 1000),
      kind: 'debuff',
    })
  }
  return chips
})

function isAffordable(ability: ShopAbilityDef): boolean {
  return !props.disabled && props.points >= ability.cost
}

function onBuy(ability: ShopAbilityDef) {
  if (!isAffordable(ability)) return
  emit('buy', ability.id)
}

function onSelectTarget(mode: TargetMode) {
  if (props.disabled) return
  emit('selectTargetMode', mode)
}
</script>

<template>
  <section class="shop-panel" :class="{ 'is-disabled': disabled }" aria-label="Point Shop">
    <!-- Top Row: Points Bank + Active Buff/Debuff Chips -->
    <div class="bank-row">
      <div class="points-bank">
        <span class="bank-label">POINTS</span>
        <span class="bank-value">{{ points }}</span>
        <span class="bank-unit">pts</span>
      </div>

      <div v-if="activeEffectChips.length > 0" class="effects-strip" aria-live="polite">
        <span
          v-for="chip in activeEffectChips"
          :key="chip.id"
          class="effect-chip"
          :class="`chip-${chip.kind}`"
        >
          {{ chip.label }} {{ chip.seconds }}s
        </span>
      </div>
    </div>

    <!-- Targeting Selector Row -->
    <div class="target-block">
      <div class="section-heading">
        <span class="heading-label">TARGET</span>
        <span class="tab-hint"><kbd>TAB</kbd> cycle</span>
      </div>
      <div class="target-pills" role="radiogroup" aria-label="Targeting mode">
        <button
          v-for="mode in TARGET_MODES"
          :key="mode"
          type="button"
          role="radio"
          class="target-pill"
          :class="{ 'is-active': targetMode === mode }"
          :aria-checked="targetMode === mode"
          :disabled="disabled"
          @mousedown.prevent
          @click="onSelectTarget(mode)"
        >
          {{ TARGET_LABELS[mode] }}
        </button>
      </div>
    </div>

    <!-- 7-Button Point Shop Grid -->
    <div class="shop-block">
      <div class="section-heading">
        <span class="heading-label">POINT SHOP</span>
        <span class="legend">
          <span class="legend-dot is-attack" />ATK
          <span class="legend-dot is-self" />SELF
        </span>
      </div>

      <div class="abilities-grid">
        <button
          v-for="ability in SHOP_ABILITIES"
          :key="ability.id"
          type="button"
          class="ability-btn"
          :class="[
            ability.target === 'opponent' ? 'is-attack' : 'is-self',
            { 'is-affordable': isAffordable(ability) },
          ]"
          :disabled="!isAffordable(ability)"
          :title="`${ability.name} (${ability.cost} pts): ${ability.description}`"
          @mousedown.prevent
          @click="onBuy(ability)"
        >
          <div class="ability-top">
            <kbd class="hotkey-badge">{{ ability.hotkey }}</kbd>
            <span class="cost-tag">{{ ability.cost }} pts</span>
          </div>

          <div class="ability-name">{{ ability.name }}</div>
          <div class="ability-meta">
            <span class="short-label">{{ ability.shortLabel }}</span>
            <span class="role-tag">{{ ability.target === 'opponent' ? 'ATK' : 'SELF' }}</span>
          </div>
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.shop-panel {
  display: flex;
  flex-direction: column;
  gap: 11px;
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

.shop-panel.is-disabled {
  opacity: 0.72;
}

.bank-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 9px;
  background: #0d1219;
  border: 1px solid #26303d;
}

.points-bank {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
}

.bank-label {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.12em;
  color: #94a3b8;
}

.bank-value {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 24px;
  font-weight: 900;
  line-height: 1;
  color: #fbbf24;
  text-shadow: 0 0 12px rgba(251, 191, 36, 0.35);
}

.bank-unit {
  font-size: 12px;
  font-weight: 700;
  color: #d97706;
}

.effects-strip {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 5px;
}

.effect-chip {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.05em;
  padding: 3px 7px;
  border-radius: 999px;
  white-space: nowrap;
}

.chip-gold {
  color: #fef08a;
  background: rgba(245, 158, 11, 0.22);
  border: 1px solid rgba(251, 191, 36, 0.65);
}

.chip-buff {
  color: #6ee7b7;
  background: rgba(16, 185, 129, 0.2);
  border: 1px solid rgba(52, 211, 153, 0.6);
}

.chip-debuff {
  color: #fca5a5;
  background: rgba(239, 68, 68, 0.22);
  border: 1px solid rgba(248, 113, 113, 0.65);
}

.target-block,
.shop-block {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.section-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.heading-label {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.12em;
  color: #94a3b8;
}

.tab-hint {
  font-size: 10px;
  color: #64748b;
}

.tab-hint kbd {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 9px;
  font-weight: 800;
  padding: 1px 4px;
  border-radius: 3px;
  background: #1e293b;
  border: 1px solid #334155;
  color: #cbd5e1;
  margin-right: 3px;
}

.legend {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 10px;
  font-weight: 700;
  color: #64748b;
}

.legend-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  display: inline-block;
}

.legend-dot.is-attack {
  background: #f97316;
}

.legend-dot.is-self {
  background: #10b981;
  margin-left: 5px;
}

.target-pills {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 5px;
}

.target-pill {
  padding: 6px 4px;
  border-radius: 7px;
  border: 1px solid #2b3544;
  background: #10151c;
  color: #94a3b8;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  transition:
    background-color 120ms ease,
    border-color 120ms ease,
    color 120ms ease;
}

.target-pill:hover:not(:disabled) {
  border-color: #475569;
  color: #e2e8f0;
}

.target-pill.is-active {
  background: rgba(245, 158, 11, 0.18);
  border-color: #f59e0b;
  color: #fde68a;
  box-shadow: 0 0 10px rgba(245, 158, 11, 0.22);
}

.target-pill:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.abilities-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}

.ability-btn {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 9px;
  border-radius: 9px;
  border: 1px solid #26303d;
  border-left-width: 3px;
  background: #10151c;
  color: #cbd5e1;
  text-align: left;
  cursor: pointer;
  transition:
    transform 90ms ease,
    border-color 140ms ease,
    background-color 140ms ease,
    box-shadow 140ms ease,
    opacity 140ms ease;
}

.ability-btn.is-attack {
  border-left-color: #ea580c;
}

.ability-btn.is-self {
  border-left-color: #10b981;
}

.ability-btn:disabled {
  opacity: 0.42;
  cursor: not-allowed;
  filter: saturate(0.55);
}

.ability-btn.is-affordable {
  background: #161e29;
  color: #f8fafc;
}

.ability-btn.is-affordable.is-attack {
  border-color: rgba(249, 115, 22, 0.52);
  border-left-color: #f97316;
  box-shadow: 0 0 12px rgba(249, 115, 22, 0.16);
}

.ability-btn.is-affordable.is-self {
  border-color: rgba(16, 185, 129, 0.52);
  border-left-color: #10b981;
  box-shadow: 0 0 12px rgba(16, 185, 129, 0.16);
}

.ability-btn.is-affordable.is-attack:hover {
  background: #211c1a;
  border-color: #fb923c;
  box-shadow: 0 0 16px rgba(249, 115, 22, 0.3);
}

.ability-btn.is-affordable.is-self:hover {
  background: #142422;
  border-color: #34d399;
  box-shadow: 0 0 16px rgba(16, 185, 129, 0.3);
}

.ability-btn.is-affordable:active {
  transform: translateY(1px);
}

/* Make the 7th ability (Emergency Bomb) span full width so the 2-col grid ends cleanly */
.ability-btn:last-child:nth-child(odd) {
  grid-column: 1 / -1;
}

.ability-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.hotkey-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 20px;
  padding: 0 5px;
  border-radius: 5px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11px;
  font-weight: 900;
  background: #0b0f15;
  border: 1px solid #3b4758;
  color: #f8fafc;
}

.ability-btn.is-affordable.is-attack .hotkey-badge {
  border-color: #f97316;
  color: #fdba74;
}

.ability-btn.is-affordable.is-self .hotkey-badge {
  border-color: #10b981;
  color: #6ee7b7;
}

.cost-tag {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11px;
  font-weight: 800;
  color: #fbbf24;
}

.ability-name {
  font-size: 12px;
  font-weight: 800;
  line-height: 1.2;
  color: #f1f5f9;
}

.ability-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.short-label {
  font-size: 11px;
  color: #94a3b8;
}

.role-tag {
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.08em;
  padding: 1px 5px;
  border-radius: 4px;
}

.ability-btn.is-attack .role-tag {
  color: #fdba74;
  background: rgba(249, 115, 22, 0.16);
}

.ability-btn.is-self .role-tag {
  color: #6ee7b7;
  background: rgba(16, 185, 129, 0.16);
}
</style>
