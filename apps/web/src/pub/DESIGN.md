# Pub game design

What the game does is in the Pub section of `REQUIREMENTS.md`. This is how it looks and how it's built. Tracked on Superthread card 527 on the `day26` board.

## The look

2D pixel art of a cosy British pub, seen from a top-down three-quarter view (the "2.5D" look). Two references, for the feel only, never for their art:

- **Enter the Gungeon:** tiny chunky characters with hard outlines, a dark palette and bright highlights.
- **Travellers Rest:** a warm wooden tavern with the bar along the top wall, tables round the edges and lots of small customers moving about.

The mix: Travellers Rest's layout and warm wood and amber, with Gungeon's chunky characters and cool dark shadows. About 32 colours, flat fills with one or two shading steps, no gradients or blur.

## Layout at 390px

Portrait, one column, no horizontal page scroll.

1. **Top bar:** back to all games, the name, and the takings so far.
2. **The pub scene:** a canvas, 4:3. Customers come in at the door at the bottom, queue up the middle and order at the bar along the top. Decoration sits at the left and right edges, which can be cropped on narrow screens.
3. **Tickets:** one per open order, in a row that scrolls sideways inside itself. Each line shows the quantity, the drink and its price. The selected ticket has an orange outline.
4. **Till:** a display, a 3 × 4 keypad (1 to 9, C, 0, ⌫) and a Serve button.

## How it's built

- **Scene:** plain Canvas 2D in `PubScene.vue`, drawn at 240 × 180 and scaled up with `image-rendering: pixelated`. Walking, a 1px idle bob, facing left or right and speech bubbles are all done in code, so there are no animation frames to draw. No game engine: nothing here needs one.
- **Tickets and till:** Vue and HTML, for sharp text and big tap targets. `TillKeypad.vue` fills digits in from the right like a till.
- **Rules:** the menu, totals and tips live in `packages/shared/src/pub.ts` with tests beside them, like the other games. The daily order generator goes there too, seeded with `londonDate` and `mulberry32` from `daily.ts`.
- **Patience and the queue:** a game loop on `requestAnimationFrame` with its own clock, which stops while `document.hidden` so a hidden tab pauses the game.

## Art

The art is generated with Gemini (`gemini-3-pro-image-preview`), from the prompts in `art/prompts/`:

- `pub-background.md`: the empty pub at 4:3.
- `customer.md`: the first customer as a style test, then more customers and moods using the approved sprite as a reference image.

Every image goes through the same cleanup before it's committed:

1. Remove the flat #00FF00 background (sprites only) and trim.
2. Shrink with nearest-neighbour scaling: the background to 240 × 180, characters to 32px tall.
3. Map everything to the palette saved from the background, so it all sits in one world.

Describe the style in words and never feed Gemini screenshots of the reference games. Generated art is committed under the repo's MIT licence.

**If Gemini's characters won't stay consistent:** fall back to GrafxKid's CC0 [RPG character sprites](https://opengameart.org/content/rpg-character-sprites), recoloured, or draw them in code on a pixel grid the way Anal Friends does in `apps/web/src/anal-friends/sprite.ts`.

## What's here so far

The page lays out the scene, the tickets and the till. The scene is a blocked-out room until the generated background lands, and the tickets are three sample orders you can serve to try the till. Still to build: the daily order generator, customers arriving and queuing, patience and tips, the difficulty steps, game over and one go a day.
