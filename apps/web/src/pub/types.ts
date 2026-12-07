export type CustomerArchetype = 'regular' | 'office' | 'student' | 'older-woman' | 'tourist' | 'football-fan'
export type CustomerMood = 'neutral' | 'impatient' | 'furious' | 'happy'
export type CustomerPhase = 'entering' | 'queued' | 'pouring' | 'leaving'

export interface SceneCustomer {
  id: number
  archetype: CustomerArchetype
  mood: CustomerMood
  phase: CustomerPhase
  patience: number // 0 to 1
  slot: number // 0 (front at bar) to 9
  phaseProgress: number // 0 to 1 within entering/pouring/leaving
  selected: boolean
  itemCount: number
  wrongFlash: number // 0 to 1 decay after wrong answer
}

export interface PubSceneState {
  customers: SceneCustomer[]
  bartenderPouring: boolean
  status: 'ready' | 'playing' | 'paused' | 'gameover'
  elapsedMs: number
}
