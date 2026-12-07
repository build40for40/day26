# Crates

Multiplayer mental-maths Battle Royale (`2–40` players) with a dockyard/warehouse crate-stacking theme.

- **Specification:** See [SPEC.md](./SPEC.md) for the full game design, rules, maths tiers, point shop, and phased delivery plan.
- **Subagent Workflow:** See [WORKFLOW.md](./WORKFLOW.md) for the wave-based unit-of-work breakdown.
- **Current phase:** Phase 1 (playable prototype with local bot opponents) before wiring up Phase 2 (Cloudflare Durable Objects WebSocket rooms).
- **Repo conventions:** Shared rules and simulation live in `packages/shared/src/crates.ts` (with `crates.test.ts`); Vue 3 + Canvas UI lives in this folder (`apps/web/src/crates/`) with its entry HTML at `apps/web/crates/index.html`.
