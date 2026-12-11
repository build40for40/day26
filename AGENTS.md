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
- `packages/shared`: code every game imports. The daily seed (`londonDate`, `mulberry32`), the Flash rounds (`buildFlashGame`), the score checks (`parseScore`), the Anal Friends bills (`generateGame`) and the Pub shift, menu and totals (`PUB_MENU`, `PubGame`, `createPubShift`, `pubOrderTotal`, `pubTip`).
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
- Secrets: the Worker needs the `CLOUDFLARE_API_TOKEN` org secret to deploy, and the `STRIPE_SECRET_KEY` Worker secret to sell archive games (set with `pnpm wrangler secret put STRIPE_SECRET_KEY` in `workers/api`). WorkOS client ids are public and live in `packages/shared/src/workos.ts`.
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

- Five quick bills a day, for a faster payoff than one long dinner. Dinner is 2 to 4 of them, and the rest are a café, pub, club, takeaway or brunch, never the same one twice in a day. Venues, places and menus are data in `packages/shared/src/analFriends.ts`, and adding a venue means a generator there.
- The friends are 25 regulars with fixed names and looks (`CAST` in `packages/shared/src/analFriends.ts`), so the same faces come back across the week. 12 women, 12 men and Sam, and a look should match its name: beards and short hair for the men, long hair, bobs, buns, a hijab and earrings for the women. A day uses up to about 20 of them, never the same one twice.
- Every bill has 2 to 5 friends and asks one question with one amount, like what Dev owes, the cost of a round or the change from £50. London and pounds only.
- A bill should take about 30 seconds of mental maths. We tried rounder, gentler prices (whole pounds and 50p) and went back to these: the bills were fine once the game made sense, so prices like £14.50 and a £3.49 delivery fee stay.
- Prices are final: no tax, tip, service or cover charge. Takeaway delivery and service fees are the one exception, split evenly.
- When the total is the answer, the receipt hides it and shows unit prices, so there's still maths to do.
- There's always a timer, because Ben found the clock is what makes it exciting. Three buttons on the start screen: 60s Easy (125 points a right bill), 30s Hard (200) and 15s Super hard (300), in `TIMERS` in `packages/shared/src/analFriends.ts`. First-timers start on 30s, then it remembers your choice and locks once the first bill is answered. Running out (even after a reload) counts as wrong. No timer and 45s were tried and dropped.
- Answers go in on our own number pad (`BillKeypad.vue`), stuck to the bottom of the screen, because the phone keyboard covered the table and receipt. It's calculator style (1, 2, ., 5, 0 for £12.50, unlike the Pub's till which types pence), and a computer keyboard still works.
- Real receipts don't print who had what, so names are scribbled on in blue biro (Caveat), each at a slight angle. Shared things like chips or a delivery fee stay unmarked.
- Reactions are animated frame by frame, Nintendo style, in `ReactingFriend.vue`, with no emojis on the game screens. Right: the table cheers with arms up and jumps, sparkles pop, then they bounce now and then. Wrong: whoever the question was about slams their head on the table (the table shakes, sweat flies), the rest wince and shake their heads. With reduced motion on, they just take the final pose.
- One go per bill. Right or wrong shows the friends happy or sad, the answer and the working, then the next bill. The end screen shows bills right, points and a share line with no amounts in it (⏱ marks a timed game).
- The generator rerolls until the answer is a whole number of pennies. Tests check it across 400 days.
- One go a day per device, with answers, times and a streak of days played in localStorage. The day's game is under a `v6` key and the stats under `v3`, so streaks survived the changes. In dev, `?date=YYYY-MM-DD` plays another day.
- A daily leaderboard sits under the score card. Anyone can read it, and posting needs sign-in. Most points wins, then quicker total time. Sign-in goes through Flash's callback with `state` set to `analFriendsReturnState`, and `flash/main.ts` sends you back, so no new WorkOS redirect address is needed. The Worker rebuilds the day's game and marks the answers itself, keeps the first post per account (`anal_friends_scores`, migration 0004), and refuses other days, timers not in `TIMERS`, times over the timer and answered bills under a second. Test-reset games and `?date` games can't be posted.
- The archive: one game a day is free, and every earlier day plus 100 bonus games from before launch (`archiveDates`, labelled Bonus 1 to 100 with `gameLabel`) are £1 each. To keep it simple there's no picking: the score screen has one "Play another, £1" button that buys the next game you haven't played, newest first (yesterday, then back through the bonus games), and a paid game you haven't finished comes first for free. `?play=YYYY-MM-DD` plays one. If anyone ever plays the lot, raise `BONUS_GAMES`. Buying needs sign-in, so a game follows the account: the Worker opens a Stripe Checkout Session tagged `metadata.app = day26` (so the site's webhook ignores it), and on the way back with `?paid=<session id>` it reads the session from Stripe itself before saving the unlock to `anal_friends_unlocks` (migration 0005). No webhook. Until the `STRIPE_SECRET_KEY` Worker secret is set, buying answers 503. Archive games skip the streak and the leaderboard. The games are generated in the browser, so the lock is honour system for anyone who reads the code.
- For testing, five quick taps on an invisible spot at the bottom left of the receipt (under the total), or anywhere along the bottom of the score card (over the "New bills in" line), forget today's go and serve a different game on that device. It's live on purpose, and it leaves the stats alone.
- The story is a paper-coloured note, a rule per line with a marker and friends' names highlighted. As a dark card it read like decoration, and Samira missed the second rule.

## Pub decisions that came out of building it

- Deterministic daily customer stream seeded by `pub:<date>`, stepping up every 30 seconds (round-priced drinks only in the first 30 seconds, all 8 drinks from 30 seconds on, up to 4 lines and quantity 3, tightening arrivals past 3 minutes). When all open orders are cleared early, the clock fast-forwards to the next arrival so the bar never sits empty.
- Pixel art rendered on a `240 × 180` Canvas 2D (`apps/web/src/pub/PubScene.vue`) from a shared 32-colour master palette (`apps/web/src/pub/art/palette.json`): a handcrafted British pub background plus 26 `24 × 32` sprites (6 customer archetypes across 4 moods, plus the bartender idle and pouring).
- Compact 390px portrait layout with the till display and Serve button side by side so the pub, tickets and keypad fit on a phone screen without vertical scrolling.
- One go a day per device, with takings, tips, streak and a shareable shift summary in localStorage. Reloading mid shift counts as the go. No leaderboard yet. In dev, `?date=YYYY-MM-DD` plays another day.
