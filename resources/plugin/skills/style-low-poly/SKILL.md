---
name: style-low-poly
description: The Low-poly look. A coarse, faceted night world with few colours, fog and hard lamps. Load for any project whose style is low-poly.
---
# Low-poly

**What it is.** A place remembered by an old machine: big facets, few pixels, colours that step. It is quiet, and something is not right. Read `reference/model.md` before the first scene.

**The picture.** Always the same settings in `world`: `pixels: 270, snap: 270, shades: 22, facets: true`, `blur: 0`. `s.step(15)`. Shapes with `sides: 5` to `7`, `round: 0`, `stuff: 'plain'`. Detail comes from silhouettes, not from texture: a sign, an aerial, a bent post.

**Colour.** Two for the sky (`back`, with `horizon` where it shows above the land), one for the ground, one lamp colour. Dusk pink over violet, green fog under a yellow lamp, snow under blue. Things take the colour of the fog as they get further away. One red thing.

**Fog.** `fog` 0.04 to 0.07 from 8 m on. The world ends in it, and what matters comes out of it.

**Light.** A pool of warm light in a cold place: a window, a pump, headlights. When a light goes out, somebody notices.

**Places** are wide and nearly empty: a petrol station, a platform, a pier, a phone box, a house at the end of a road. Use `m.land` for the ground, with hills far away. Three to six large things.

**People.** `sides: 6, stuff: 'plain'`. One, seldom two. They stand, look, take one step back. The face is a few pixels: never build a scene on it.

**Camera.** Low, 6 to 12 degrees up, `fov` 36 to 42. It creeps closer. Nothing thin in front of the subject.

**Lettering.** Only on things in the world, large: a sign, a clock, a number. On this picture small text cannot be read.

**Joins.** Hard cuts. `dip` for a night that passes.

**Mistakes.** Smooth round shapes. More than four strong colours. A busy place. Jokes about old games: no scores, no hearts, no menus.
