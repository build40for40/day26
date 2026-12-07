# Pub background prompt

Gemini prompt for the Pub game's background: the empty pub that customers walk into and queue in. Characters, bartenders and drinks are separate sprites drawn on top, so the room must be empty.

**Model:** `gemini-3-pro-image-preview` (Nano Banana Pro). **Aspect ratio:** 4:3.

## Prompt

```
Pixel art game background showing the inside of a cosy traditional British pub at night, seen from a top-down three-quarter view.

Style: chunky retro pixel art for a 2D indie game, as if drawn at very low resolution and scaled up with hard square pixels. Bold dark outlines, flat colour fills with one or two shading steps, no gradients, no blur, no anti-aliasing, minimal dithering. A limited palette of about 32 colours: warm ambers, honey wood browns and deep burgundy, set against cool dark blue and purple shadows, with bright highlights on glass and brass. The camera looks down into the room at about 45 degrees, orthographic, with no perspective distortion.

Layout, which matters for gameplay:
- A long wooden bar counter runs left to right across the upper third of the image, with brass beer pumps and taps on top and a till at one end.
- Behind the bar, against the back wall: shelves of spirit bottles, stacked pint glasses, a mirror, and a blank dark chalkboard with nothing written on it.
- The front door is at the bottom centre of the image, with a doormat.
- The middle of the floor, between the door and the bar, is open wooden floorboards and patterned red carpet, kept completely clear so customers can queue there.
- Small round tables with stools, a fireplace, a dartboard, framed pictures and a few plants sit along the left and right edges only.
- Warm lamp light pools over the bar, and the corners fall into dark shadow.

The room is empty: no people and no animals. No text, letters, numbers or words anywhere, including on signs and the chalkboard. No UI, no border, no frame, no watermark. The scene fills the whole image edge to edge.
```

## Why it's written this way

- **Bar at the top, door at the bottom, clear middle:** customers walk in from the door and queue up to the bar, so the middle has to stay walkable.
- **Decoration only at the edges:** the canvas may crop the sides on narrow phones, so nothing important lives there.
- **No text:** image models garble lettering. Prices and the menu are drawn in code on top.
- **Orthographic, about 45 degrees:** sprites have to stand on the floor without looking like they float or tilt.

## After generating

1. Shrink to 240×180 with nearest-neighbour scaling, so pixels land on a real grid.
2. Reduce to a fixed palette of about 32 colours. Save that palette, because the character sprites get mapped to the same one.
3. Check: the clear floor area reads as walkable, the bar is fully visible, and nothing looks like text.

## Things to try if it misses

- Pixels too fine: add "each pixel is clearly visible, like a 240 by 180 image scaled up 6 times".
- People appear: move "The room is empty" to the first line.
- Too dark for a phone in daylight: change "at night" to "in the early evening" and drop the blue shadows.
