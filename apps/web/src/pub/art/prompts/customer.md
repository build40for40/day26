# Customer sprite prompt

Gemini prompt for a Pub game customer sprite. Start with one customer to settle the style, then reuse the approved sprite as the reference for every other customer and mood.

**Model:** `gemini-3-pro-image-preview` (Nano Banana Pro). **Aspect ratio:** 1:1.

## Prompt 1: the first customer (style test)

```
A single pixel art character sprite for a 2D pub game: a London pub regular in his thirties, with short messy brown hair and a short beard, wearing a navy blue jumper over a checked shirt collar, dark jeans and brown boots.

Style: chunky retro pixel art for a 2D indie game, as if drawn at very low resolution and scaled up with hard square pixels. Bold dark outlines, flat colour fills with one or two shading steps, no gradients, no blur, no anti-aliasing, minimal dithering. A limited palette of warm, slightly muted colours.

Pose and proportions:
- Full body, standing still, facing the camera, arms relaxed by the sides, a neutral relaxed expression.
- Chunky, cute proportions: the head is about 40 percent of the total height, with a short body and small feet, like a 24 by 32 pixel sprite scaled up.
- Seen from a top-down three-quarter view, looking down at about 45 degrees, so a little of the top of the head shows.
- A 1 pixel dark outline around the whole character.
- Centred in the image, with plenty of empty space around it.

Background: one flat, solid pure green (#00FF00) filling the entire image. No floor, no ground shadow, no scenery. Do not use any green on the character itself.

Only one character. No text, no UI, no border, no watermark.
```

## Prompt 2: more customers (once the style is approved)

Attach the approved sprite as a reference image, then swap in a description from the list below.

```
Using the attached sprite as the exact reference for style, proportions, outline thickness, pixel size, pose and camera angle, draw a new customer for the same game: [CUSTOMER]. Same flat solid pure green (#00FF00) background, no shadow, no green on the character, one character only, no text.
```

Customers to start with:
- an office worker in a grey suit with a loosened red tie and a lanyard
- a student in an oversized orange hoodie and a black beanie
- an older woman with a grey bob, round glasses and a purple cardigan
- a tourist with a bucket hat, a big backpack and a camera round the neck
- a football fan in a striped scarf and a team shirt
- a bartender in a black t-shirt and a long brown apron (staff, stands behind the bar)

## Prompt 3: moods (for the patience meter)

Attach the sprite to change, then pick a mood.

```
Draw the attached character again, identical in every way: same pixels, colours, outfit, proportions and pose. Only change the expression and body language so they look [MOOD]. Same flat solid pure green (#00FF00) background, no text.
```

- **Happy:** smiling, holding a pint of beer
- **Impatient:** frowning, arms crossed, tapping a foot
- **Furious:** red face, clenched fists, small puffs of steam above the head

## After generating

1. Remove the #00FF00 background and trim to the character.
2. Shrink with nearest-neighbour scaling until the character is 32 pixels tall.
3. Map to the pub background's saved palette so they sit in the same world.
4. Check: it reads clearly at 32 pixels, the outline is unbroken, and it looks like it stands on the pub floor.

Walking, bobbing and facing left or right are done in code, so there are no animation frames to generate.
