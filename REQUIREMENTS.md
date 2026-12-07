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

Overcooked-style drink orders. The player is on the till: customers walk in, queue at the bar and order, and the player works out what each order costs. Other bartenders make the drinks. How it looks and how it's built is in `apps/web/src/pub/DESIGN.md`.

- **Serving:** each customer's order shows as a ticket. The oldest ticket is selected, and tapping another selects that one instead. The player types the total and presses Serve.
- **Prices on the ticket:** each line shows its price, so the game is pure adding up. A menu board you have to remember is for later.
- **Answer:** a till keypad. Digits fill in from the right (1, 2, 7, 0 shows £12.70), so there's no decimal point key. Clear and delete keys sit beside the digits.
- **Quantities:** a line can be more than one of a drink ("2 × Pint of lager"), which brings in a little multiplication.
- **The menu:** 8 drinks, every price a multiple of 10p. Four have round prices (Coke £3.00, lime and soda £2.50, pint of ale £5.50, bottle of house wine £24.00) and four don't (pint of lager £6.20, pint of stout £6.40, pint of cider £5.90, glass of red £7.30).
- **Getting harder:** the game steps up every 30 seconds or so. Customers arrive faster, orders get more lines (1 up to 4) and bigger quantities (1 up to 3), and the drinks without round prices join from the second step. Tune it so a typical player lasts about 3 minutes.
- **Patience:** every customer has a patience meter that empties while they wait. Serving them pays the order plus a tip of up to 15%, scaled by the patience left and rounded to 10p. At empty they tip nothing, and they stay in the queue fuming rather than leaving.
- **Wrong answer:** the customer frowns, loses a quarter of their patience, and the player tries again. It doesn't end the game.
- **After paying:** the customer waits a moment while a bartender pours, then leaves with the drinks. This is only for show.
- **Game over:** at most 10 orders can be open. When a customer arrives with 10 already waiting, the pub is rammed and the game ends.
- **Score:** takings plus tips, in pounds. Higher wins.
- **Daily:** the customers, their orders and when they arrive (in game time) come from the day's seed, so everyone gets the same pub. One go a day per device, like the other games, and reloading mid game counts as the go.
- **Pause:** the game pauses while the page is hidden, so a notification doesn't end a run.
- **Sound:** none in the MVP.
- **Graphics:** 2D pixel art of the pub from a top-down three-quarter view, kept simple. The art is generated with Gemini from the prompts in `apps/web/src/pub/art/prompts/`.
- **Open:** whether Pub gets a leaderboard in the MVP, and if so how the Worker checks a score. It can rebuild the day's orders from the seed, but tips depend on timing.
- **Later:** bigger tickets for longer orders so the player can choose easy ones first, giving change from a note (subtraction), half pints, a menu board to remember, and other venues (a nightclub, an underground bar, a rooftop) with cocktails or food.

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
