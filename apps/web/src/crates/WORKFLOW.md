# Crates — Subagent Workflow (Phase 1 Prototype)

This workflow splits the **Crates** Phase 1 prototype (see [SPEC.md](./SPEC.md)) into small, independent units of work with zero overlapping file ownership so subagents can build in parallel waves.

## Shared Contract (Prerequisite)

- **Owner:** Coordinator
- **File:** `packages/shared/src/crates/types.ts`
- Defines all grid constants, crate/board types, maths types, shop ability catalog, targeting modes, and opponent summary snapshots so every wave compiles against the same interfaces.

---

## Wave 1 — Parallel Core Modules & UI Components (6 Subagents)

All 6 units depend only on `packages/shared/src/crates/types.ts` and touch completely disjoint files:

| Unit | Subagent Role | Files Owned | Deliverable |
| --- | --- | --- | --- |
| **1. Maths Generator** | `Maths Engine Builder` | `packages/shared/src/crates/maths.ts`<br>`packages/shared/src/crates/maths.test.ts` | Easy / Medium / Hard generators, guaranteed distinct 3-problem set, auto-match answer checker, deterministic RNG support + unit tests. |
| **2. Board & Gravity** | `Board Physics Builder` | `packages/shared/src/crates/board.ts`<br>`packages/shared/src/crates/board.test.ts` | `8×14` grid, `1×1` wood & `2×2` steel placement, gravity settling, `WASD` move / soft-drop / hard-drop, tallest-column clearing (2 hits for steel), emergency bottom-row bomb, top-out detection + unit tests. |
| **3. Point Shop & Targeting** | `Shop & Targeting Builder` | `packages/shared/src/crates/shop.ts`<br>`packages/shared/src/crates/shop.test.ts` | Target resolver (`leader` / `random` / `attackers` / `nearly-out`), ability validation & purchase, buff/debuff timer helpers, speed multiplier & point multiplier calculators + unit tests. |
| **4. Dockyard Canvas** | `Dockyard Canvas Builder` | `apps/web/src/crates/DockyardCanvas.vue` | Warehouse/dockyard HTML5 Canvas renderer: overhead crane rail & trolley, `8×14` grid, wooden `1×1` crates, steel `2×2` containers (intact & cracked), landing ghost, danger-zone hazard stripes, clear-spark particles, scramble shake & hidden preview. |
| **5. Maths & Shop HUD** | `Maths & Shop HUD Builder` | `apps/web/src/crates/MathsPanel.vue`<br>`apps/web/src/crates/ShopPanel.vue` | 3 active maths cards, single auto-matching answer readout with 1s wrong-answer lockout + shake, active buff timers, 4 targeting pills (`Tab`), and 7-button point shop with hotkey badges (`Q/E/R/F/Z/X/C`). |
| **6. Opponent Wall** | `Opponent Wall Builder` | `apps/web/src/crates/OpponentWall.vue` | Compact responsive grid of up to 39 opponent mini-boards showing per-column stack heights, ceiling danger glow, target reticle, attacker badge, and KO state. |

---

## Wave 2 — Bot Battle Royale Engine (1 Subagent)

Runs once Units 1, 2, and 3 finish:

| Unit | Subagent Role | Files Owned | Deliverable |
| --- | --- | --- | --- |
| **7. Match & Bot AI** | `Match & Bots Builder` | `packages/shared/src/crates/bots.ts`<br>`packages/shared/src/crates/bots.test.ts`<br>`packages/shared/src/crates/index.ts`<br>`packages/shared/src/index.ts` | Full Battle Royale match state (`createCratesMatch`, `stepCratesMatch`, `submitPlayerAnswer`, `usePlayerAbility`, `movePlayerCrate`, `getOpponentSummaries`), realistic bot AI (varied skill tiers, steering to lowest column, solving maths, spending points), pacing ramp + unit tests. |

---

## Wave 3 — Page Integration & Verification (1 Subagent)

Runs once Wave 1 UI components and Wave 2 finish:

| Unit | Subagent Role | Files Owned | Deliverable |
| --- | --- | --- | --- |
| **8. App Integration** | `Crates Integrator` | `apps/web/crates/index.html`<br>`apps/web/src/crates/main.ts`<br>`apps/web/src/crates/CratesPage.vue`<br>`apps/web/src/crates/CratesPage.test.ts`<br>`apps/web/vite.config.ts` | Entry page & Vite registration, `requestAnimationFrame` loop, zero-friction global keyboard handler (WASD + hotkeys + digits/Enter/Backspace), lobby/start screen (5 / 19 / 39 bots), victory/KO screen, integration tests, and full `pnpm check` + `pnpm build` verification. |
