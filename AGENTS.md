# Day 26: Rusty mental maths

Day 26 of 40 for 40, Monday 7 December 2026. Shared context lives in `../AGENTS.md`.

**Problem owner:** Ben

**Form factor:** web app

**The problem:**

I used to be able to do quick mental maths and was pretty decent at it. Like every skill it has atrophied and now I can mostly do only the most basic calculations like when you receive a bill and have to split it 3 ways.

Help me keep this skill fresh.

Until the app has a name it's served at `build40for40.com/day26/`, and the repo is renamed after the app when it does.

## From the ideation session

Source: the "Day 26 - ideation" page in Superthread, under the Day 26 page.

**Audience:** the average person, not the elite. Addition, subtraction, multiplication and division, no square roots. Played on a phone in dead time, a healthier alternative to doomscrolling. Not a financial-literacy game.

**MVP:** three games, with the aim of playing them every day.
1. **Pub game:** Overcooked-style drink orders with prices that get harder like Tetris, with a max backlog of orders.
2. **Cheetah Maths (the flash card game, with Flash the cheetah as the character):** two very long numbers to add or subtract, visible only while a button is held. Lowest total time wins (time held plus time answering).
3. **Anal Friends:** a short daily timed bill-splitting game. Friends have conditions (fair split, one doesn't drink), like a knapsack puzzle, then you do the maths on the receipt.

**Stretch:** the DIY "will it fit?" game (work out object dimensions from a few clues in a photo).

**Parked ideas:** Lego mental maths, a mental maths age on onboarding, a Wordle-style daily format, and tricks and techniques (left to right addition, multiplying by 11, Countdown-style).

**Killed:** You vs an AI.

**Open:** the app name.

## Who builds what

- **Lawrence:** Anal Friends (the bill splitting game).
- **Samira:** Cheetah Maths, the flash card game.
- **Ben:** the repo scaffolding.

Requirements are in `REQUIREMENTS.md`.

## Stack and layout

A pnpm workspace, all TypeScript, set up as the monorepo rule in `../AGENTS.md` says (root `pnpm-workspace.yaml`, one `pnpm-lock.yaml`, pnpm pinned under `packageManager`).

- `apps/web`: Vue 3 and Vite, one site with a page per game. Each game has a folder with its own `index.html` and entry (`flash/`, `pub/`, `anal-friends/`) listed in `vite.config.ts`. Builds to `apps/web/dist/day26/`.
- `packages/shared`: code every game imports. The daily seed (`londonDate`, `mulberry32`), the Flash rounds (`buildFlashGame`), the score checks (`parseScore`), the Anal Friends dinners (`generateDinner`) and the Pub shift, menu and totals (`PUB_MENU`, `PubGame`, `createPubShift`, `pubOrderTotal`, `pubTip`).
- `workers/api`: one Worker named `day26` that serves `apps/web/dist` as static assets on `build40for40.com/day26/*` and runs only `/day26/api/*`. The leaderboard is a D1 database called `day26`, with migrations in `workers/api/migrations/`.

Tests sit next to their code as `*.test.ts`. Every package has `check` (type-check, then tests).

## Commands

- `pnpm install`, then `pnpm check` runs type-checks and tests in every package.
- `pnpm --filter @day26/web fake`: the web app on http://localhost:5173/day26/ with an in memory leaderboard, so the page clicks through with no Worker.
- `pnpm dev`: Vite plus `wrangler dev` together, with Vite proxying `/day26/api` to the Worker. Needs `pnpm build` first for the Worker's assets folder to exist.
- `pnpm build`: type-check and build the web app.
- Run wrangler as `pnpm wrangler <args>` inside `workers/api`, never `npx wrangler`.

## CI and CD

`.github/workflows/ci.yml` uses the shared actions in `build40for40/actions`.

- Every PR and every push to `main` runs the `check` job: `pnpm check`, `pnpm build`, then a PR preview link commented on the PR. The preview is a separate Worker version, so it shares the production database.
- A push to `main` also runs `deploy` after `check`: it applies the D1 migrations first, then deploys the Worker.
- Secrets: none of our own. The Worker only needs the `CLOUDFLARE_API_TOKEN` org secret. WorkOS client ids are public and live in `packages/shared/src/workos.ts`.
- Changes reach `main` through PRs once CI is required on it.

## Sign-in

Playing and reading the leaderboard need no account. Posting a score does, the same way Joyo does it.

- The results screen loads `@workos-inc/authkit-js` only when there's a score to post (`apps/web/src/flash/auth.ts`). It uses the production WorkOS client on build40for40.com and staging on localhost and PR previews. `pnpm fake` has a fake sign-in.
- The redirect address is the game's page, `<origin>/day26/flash/`. Each origin needs that address added to its WorkOS client, or WorkOS shows a "redirect URI invalid" page.
- `POST /day26/api/scores` needs `Authorization: Bearer <access token>`. The Worker verifies it with `jose` (`workers/api/src/auth.ts`) and saves the score under the token's `sub`, never anything the page sends. Never store the email.
- `wrangler dev` shows the Worker the production hostname, so copy `workers/api/.dev.vars.example` to `.dev.vars` for the staging client.

## Flash decisions that came out of building it

- One go a day per device, remembered in localStorage. Reloading mid game counts as the go. A wrong answer doesn't end the game, but only 5 out of 5 can be posted, and the Worker checks the answers itself by rebuilding the day's game.
- The score is the total of time held plus time answering, with answering capped at 60 seconds a round. The Worker rejects totals under 0.8 seconds a round and keeps a signed-in player's first score of the day (one row per account and date).
- Add and subtract grow 3, 4, 5, 6, 6 digits across rounds 1, 2 and 5. Multiply is 3 digits by 1 or 2 digits, and divide is a 2 digit answer times a divisor from 2 to 19.

## Anal Friends decisions that came out of building it

- One dinner a day in one city (New York, London or Rome), 4 to 8 friends, at most 3 with a rule other than 🤷 easy-going. Cities and personalities are data in `packages/shared/src/analFriends.ts`.
- Rule-based friends pay first, then the 🤷 easy-going lot split whatever's left evenly. The 🍷 wine guy and a 💸 "I've got Jo" friend join that split. Food for the table is ÷ everyone at the table, birthday included.
- City extras go on each person's bit at the same rate (New York tax and tip, London 12.5% service), and Rome's coperto counts as each person's own food. Every rule-based bit is a whole number of $8 (New York) or 8p (London), so the shortcuts on the "how bills work" card always come out exact.
- The generator rerolls orders until every share is exact money, adds up to the bill, and makes 2 to 4 answer boxes of one rule each. Tests check it across 400 days.
- One go a day per device, with the guesses, timer and streak in localStorage. No leaderboard yet. In dev, `?date=YYYY-MM-DD` plays another day.

## Pub decisions that came out of building it

- Deterministic daily customer stream seeded by `pub:<date>`, stepping up every 30 seconds (round-priced drinks only in the first 30 seconds, all 8 drinks from 30 seconds on, up to 4 lines and quantity 3, tightening arrivals past 3 minutes). When all open orders are cleared early, the clock fast-forwards to the next arrival so the bar never sits empty.
- Pixel art rendered on a `240 × 180` Canvas 2D (`apps/web/src/pub/PubScene.vue`) from a shared 32-colour master palette (`apps/web/src/pub/art/palette.json`): a handcrafted British pub background plus 26 `24 × 32` sprites (6 customer archetypes across 4 moods, plus the bartender idle and pouring).
- Compact 390px portrait layout with the till display and Serve button side by side so the pub, tickets and keypad fit on a phone screen without vertical scrolling.
- One go a day per device, with takings, tips, streak and a shareable shift summary in localStorage. Reloading mid shift counts as the go. No leaderboard yet. In dev, `?date=YYYY-MM-DD` plays another day.
