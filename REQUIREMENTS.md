# Requirements

Day 26, Rusty mental maths. A web app on phones, with three MVP games. Answers marked **Open** aren't decided yet, so don't build on a guess.

## Shape of the repo

- **A series of web based games,** all JavaScript (written in TypeScript), in one monorepo. Each game is its own package, so the three people building can work without touching each other's files.
- The home screen and anything shared (the scoring, number helpers, the look) are packages the games import.
- Follows the monorepo rule in `../AGENTS.md`: a pnpm workspace, one root lockfile, the pnpm version pinned in the root `package.json`.
- **Static pages plus a small API:** the games are static files served at `build40for40.com/day26/` through a Cloudflare Worker with static assets. The Worker only gets code for the leaderboard API under `/day26/api/*`.
- **One site, a page per game:** the home screen at `build40for40.com/day26/` links to a page for each game, all in the same build.

## Shared

- **Who:** the average person who used to be decent at mental maths. Addition, subtraction, multiplication and division. No square roots, no financial maths.
- **Where:** a phone browser, used in dead time. Works at 390px wide with no horizontal scroll. Nothing to install, and no account needed to play.
- **Time:** every time shown is Europe/London, with the viewer's local time beside it where it matters.
- **Home:** one screen that lists the three games and opens each.
- **Fresh daily:** each game has a new daily game, the same for everyone like Wordle. It's picked from the date (Europe/London), so every player gets the same numbers with no server needed to hand them out.
- **Scores:** a shared daily leaderboard. Anyone can play and read it. To post a score the player signs in (WorkOS AuthKit, the shared 40 for 40 application) on the results screen, then picks a display name. Never store the email. This needs Worker code and the app's own store (never the site's `40for40` D1).
- **Made up scores:** the hold time is measured in the browser, so the Worker rejects totals under 0.8 seconds a round. This won't stop a determined cheater, and that's accepted for a community game.
- **Repeat players:** only a player's first score of the day counts, per signed-in account.
- **One go a day:** because the numbers are the same all day, replaying would let a player memorise them. Each device gets one go, and a go with a wrong answer can't be posted.
- **Out of scope:** accounts for anything but posting a score, built-in chat, investment or donations, translations, and the DIY "will it fit?" game (the stretch goal).

## 1. Pub game

Overcooked-style drink orders. The player works out the total for each order from the drink prices.

- Orders arrive on a queue and get harder over time, like Tetris.
- There's a maximum backlog of orders. Hitting it ends the round.
- **Open:** the drinks and prices, how orders get harder, how a round is scored, whether it's timed, and how the player enters an answer.
- Graphics take the longest here, so keep them simple for the MVP.

## 2. Cheetah Maths (the flash card game)

The game is themed around **Flash**, a cheetah, because cheetahs are fast and you only get a flash of the numbers. The game is called Cheetah Maths, the character is Flash, and the code folder and URL stay `flash`. **Open:** the cheetah's artwork and how it reacts to a right or wrong answer.

- Two very long numbers to add or subtract. They're visible only while the player holds a button.
- The lowest total time wins. A round's time is the time held plus the time not holding between the first look and submitting the answer (waiting between looks and working the sum out).
- The player can press the button again to see the numbers again. Every extra look costs twice: the time held, and the time passing while they do it.
- Answer time is capped at 60 seconds a round, so a phone call or a locked screen can't wreck a run. Over the cap, the round counts as the cap. Time between rounds doesn't count.
- **Digits:** the numbers start at 3 digits and gain a digit after each right answer, up to 6.
- **Answer:** the player types it, on a number pad.
- **Wrong answer:** the game carries on and the player finishes all 5 rounds, but only 5 out of 5 can go on the leaderboard. The results screen shows how many were right and the time.
- **Rounds:** 5 rounds make a game.
- **Score:** the total time across the rounds (held plus answering). Lower wins. The result screen shows the split.
- **Operations:** the rounds alternate between add, subtract, multiply and divide.
- **Checked by the Worker:** the page sends the five answers with the score. The Worker rebuilds the day's game and refuses anything that isn't 5 out of 5.
- **Multiply and divide:** use shorter numbers than add and subtract, for example 3 digits by 1 or 2 digits. Add and subtract keep growing from 3 to 6 digits.

## 3. Anal Friends (bill splitting)

A short daily timed game. A group of friends has conditions about the bill, like a knapsack puzzle, for example a fair split or one friend who doesn't drink. The player does the maths on the receipt.

- **Open:** the conditions and how many friends, how the receipt is generated, the timer length, how an answer is checked, and whether it's single player only.

## Not decided

- The app name. The repo is `day26` and the app is served at `build40for40.com/day26/` until it has one.
- Whether the mental maths age onboarding is in the MVP. It's currently parked.
