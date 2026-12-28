---
name: style-storybook
description: The Storybook look. A painted picture book at dusk with soft shapes, sprayed shadows and people in big coats. Load for any project whose style is storybook.
---
# Storybook

**What it is.** A page of a picture book that somebody painted long ago, and that starts to move while it is read aloud.

**Shapes.** Large, soft, without outlines. Hills like blankets, trees like one brush mark, houses with steep roofs. Draw plain SVG with flat fills and call `s.gouache` on each layer: it adds brush strokes and a shadow of small dots. On a shape or its group: `data-from` the side the shadow comes from in degrees (0 right, 90 below, -90 above), `data-reach` how far it goes, 0 to 1, `data-shade` its colour. `data-reach="0"` for small lit things such as windows.

**Depth.** Five to seven layers with `data-depth` from 0.1 to 1.3. Far ones paler and warmer, near ones darker. A dark strip of grass at the bottom.

**Colour.** One time of day for the film: dusk (plum, coral, teal, ochre), early morning (rose, grey-blue, straw), snow at night (ink, ice, one yellow). Six colours. Shadows are violet, never black.

**Light** is the event. Small yellow lights go on, one after another, on a `<canvas class="wx glow">` with `mix-blend-mode:screen`. See `reference/example.html`.

**People.** `look: "gouache"`: `build` elder, adult or child, `outfit` coat or dress for the finest shape, `hair` short, bob, long, bun, curly, tuft, ponytail, `hat` beanie, hood, fedora, cap, `extras` scarf, beard, glasses. 600 to 700 px, a child 400 to 450. They act with the whole coat: bend, lift an arm, take a hand. `reach` for everything they touch.

**Camera.** Slow, zoom 1 to 1.12. People stand in the lower middle, their faces above 70% of the height.

**Hold.** `s.step(12)`.

**Story shape.** A small thing somebody does every day. The day it is different. What comes back. Told plainly, without a moral at the end.

**Joins.** `crossfade`, or a cut.

**Mistakes.** Outlines. Pure black or white. Cute faces in the moon. Many small details of the same size. Everybody smiling.
