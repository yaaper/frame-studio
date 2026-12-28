---
name: style-deep-space
description: The Deep space look. One small object in front of an immense world, with one hard sun and a camera that pulls away. Load for any project whose style is deep-space.
---
# Deep space

**What it is.** Something small and precise in front of something so large that it does not fit into the picture. It is quiet. Read `reference/model.md` before the first scene.

**Light.** One sun, from the side: `light: 'dark'`, `sun` with `power` 2.2 to 2.8, `fill` 0.15 to 0.22. Half of everything is black, and that is right. `corners: 0`, `blur: 0`. No second lamp unless a thing really has one.

**Worlds** are `m.globe({ r, paint, air })`. `paint(g, w, h)` draws the whole surface once, longitude across and latitude up: bands for gas, craters and seas for rock, cracks for ice. `air` is the glowing edge, only for worlds that have one. They turn very slowly. A ring is a `card` that lies flat, `clear: 0.98`, painted with thin circles. `m.stars({ far: 70 })` in every scene.

**True to size, or clearly not.** Look up colours, sizes and what a probe looked like. If distances are shortened, let the voice say how far it is.

**The small thing** gets the most work: struts, foil, a dish, a hatch. Metal needs `metal` 0.3 to 0.5 here, or it only shows black sky. It turns a few degrees in a scene.

**Camera.** Start close on the small thing. Then pull away, in one move, slower than feels right. The size of the world is the turn of the scene. Never fly around like a game.

**Composition.** The world cut off by the edge, the small thing in the lower middle, a third of the picture black.

**Words.** None in the picture, or one number.

**Sound.** There is none in space: mark a radio, a breath, a click inside, and leave the rest silent.

**Story shape.** One question that is larger than us, one small thing that went to look.

**Joins.** `crossfade` or `dip`, slow.

**Mistakes.** Blue and purple clouds everywhere. Lens flares. Planets close together like marbles. Fast ships.
