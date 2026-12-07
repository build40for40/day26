# Crates — Game Specification

**Slug / URL:** `crates` (`/day26/crates/`)  
**Status:** Prototype first (Phase 1: core gameplay + bots; Phase 2: live multiplayer via Durable Objects)

## Overview

**Crates** is a multiplayer mental-maths Battle Royale for 2 to 40 players. Each player runs a dockyard grid where an overhead crane drops crates from the top. Players steer falling crates with `WASD` to keep their stack flat while rapidly solving mental-maths puzzles to clear crates from their tallest columns, earn points, and spend those points on attacks and powerups. Last dockyard standing wins.

---

## Visual Theme

- **Warehouse / Dockyard:** Warm industrial palette with an overhead crane rail, wooden `1×1` crates, reinforced steel `2×2` containers, hazard stripes at the ceiling danger zone, and crisp arcade feedback (sparks/splinters on clear, shake on impact/wrong answer).

---

## Board & Physics

- **Grid size:** `8` columns × `14` rows per player.
- **Crate types:**
  - **Wooden crate (`1×1`):** Standard crate dropped by the crane or sent by opponents. Cleared in 1 hit.
  - **Heavy steel container (`2×2`):** Sent via the point shop. Occupies 2×2 cells and takes **2 hits** to crack and clear.
- **Gravity:** Snappy grid-based gravity. Unsupported crates drop straight down until they hit the floor or another crate. Once a crate lands, it stays locked in place until cleared.
- **Controls (`WASD`):**
  - `A` / `D` — Move active falling crate left / right.
  - `S` — Soft (fast) drop.
  - `W` — Hard drop (instant slam to the bottom of the column).
- **Pure height management:** `WASD` steering is for spreading crates evenly across columns so no single column hits the ceiling. Full horizontal rows do **not** auto-clear — solving maths (or using the Emergency Bomb) is how you clear crates.
- **Top-out (Elimination):** If a crate locks at/above the ceiling or a new crate cannot spawn, the player is KO'd.
- **Pacing:** Base crane drop rate ramps up gradually over the match so games stay punchy (target 2–4 minutes).

---

## Mental Maths & Clearing

Players are always presented with **3 active problems** simultaneously (Easy, Medium, Hard). The generator guarantees all 3 active problems have **distinct answers**.

| Tier | Example Problems | Points | Crates Cleared |
| --- | --- | --- | --- |
| **Easy** | Quick `+` / `−` (e.g. `7 + 8`, `19 − 6`) | **+1 pt** | **1** crate from tallest column(s) |
| **Medium** | 2-digit `+` / `−` or times tables (e.g. `34 + 28`, `7 × 8`) | **+3 pts** | **2** crates from tallest column(s) |
| **Hard** | 2-digit × 1-digit, harder `÷`, or larger `+` (e.g. `16 × 7`, `144 ÷ 12`, `87 + 69`) | **+5 pts** | **3** crates from tallest column(s) |

- **Clearing rule:** Each hit removes the top crate from the player's current tallest column (breaking ties deterministically/randomly). If the top crate is a `2×2` steel container, the first hit cracks it and the second hit destroys it.
- **Problem refresh:** Solving a problem immediately replaces only that slot with a fresh problem whose answer does not match the other two active problems.
- **Wrong answer penalty:** Brief **1 second lockout** on the answer box with a shake animation (input clears).

---

## Zero-Friction Input

- **Single answer box:** Players type a number with their right hand (numpad or top number row) and press `Enter`. The answer automatically matches whichever of Easy / Medium / Hard has that value.
- **No key collision:** The answer input only captures digits (`0–9`), `-`, `Backspace`, and `Enter`. Letter keys (`W`/`A`/`S`/`D`, `Q`/`E`/`R`/`F`/`Z`/`X`/`C`) and `Tab` are handled globally so steering crates and firing powerups never type junk into the answer box or steal focus.

---

## Point Shop & Targeting

### Targeting Modes

Cycle targeting anytime with `Tab` or by clicking one of the 4 targeting pills:

- **Leader** — Targets the alive opponent with the most points (or lowest stack).
- **Random** — Targets a random alive opponent.
- **Attackers** — Targets whoever most recently attacked you (falls back to Random if none).
- **Nearly Out** — Targets the alive opponent with the highest stack (closest to topping out).

### Shop Abilities

All abilities can be triggered via hotkey (left hand around `WASD`) or by clicking the button:

| Ability | Cost | Effect | Hotkey |
| --- | --- | --- | --- |
| **Send Crates** | 3 pts | Drops 2 wooden `1×1` crates onto target's board | `Q` |
| **Heavy Container** | 6 pts | Drops a `2×2` steel container onto target's board | `E` |
| **Slow Crane** | 4 pts | Slows your own drop speed for 10s | `R` |
| **Overclock Target** | 5 pts | Speeds up target's drop speed for 10s | `F` |
| **Double Points** | 6 pts | Doubles points earned from solved maths for 12s | `Z` |
| **Scramble** | 7 pts | Shakes target's board and hides their next-crate preview for 6s | `X` |
| **Emergency Bomb** | 8 pts | Clears your entire bottom row (everything above drops with gravity) | `C` |

---

## Multiplayer & Layout (2–40 Players)

- **Battle Royale:** 2 to 40 players compete simultaneously; last player alive wins.
- **Rooms:** Shareable room code and link. Host can toggle **Fill with Bots** (so 1–N humans can play a full lobby right away).
- **Screen Layout:**
  - **Centre:** Player's dockyard canvas (`8×14` grid + crane + next-crate preview + active buff/debuff timers).
  - **Right / Side panel:** The 3 maths cards (Easy / Medium / Hard), the single auto-matching answer box, targeting pills, and the 7-button point shop with hotkeys.
  - **Flanks / Spectator Wall:** Compact live mini-boards for up to 39 opponents showing stack height bars/cells, danger glow when near the ceiling, active target reticle, and KO badges.

---

## Phased Delivery

### Phase 1: Prototype (Current)

- Pure TypeScript simulation in `packages/shared/src/crates.ts` (with unit tests in `packages/shared/src/crates.test.ts`):
  - Grid physics, `1×1` & `2×2` crates, gravity, top-out detection.
  - Easy / Medium / Hard maths generator with guaranteed distinct answers.
  - Point shop, buffs/debuffs, targeting resolver.
  - Local bot AI (simulating 1 to 39 opponents solving maths, steering crates, and sending attacks).
- Vue 3 + Canvas UI in `apps/web/src/crates/` and entry page `apps/web/crates/index.html` registered in `apps/web/vite.config.ts`.
- Playable immediately offline / in `pnpm --filter @day26/web fake` with selectable bot count (e.g. 5, 19, 39 bots).

### Phase 2: Live Multiplayer

- Cloudflare Durable Object (`CratesRoom`) with WebSockets in `workers/api`:
  - Room creation, short room code + shareable URL, lobby with host start & optional bot fill.
  - Real-time attack relay, targeting, KO events, and throttled mini-board state broadcasts for up to 40 players.
