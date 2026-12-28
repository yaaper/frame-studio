---
name: style-clay-village
description: The Clay village look. A village pressed from clay by hand, with coiled houses, fat trees and small people with large eyes, filmed picture by picture. Load for any project whose style is clay-village.
---
# Clay village

**What it is.** A folk tale on a table top. Everything was rolled, pressed and stuck together by somebody's hands, and moved a little between two pictures. Read `reference/model.md` before the first scene.

**Clay only.** `stuff: 'clay'` on every shape, water and clouds too. Nothing thinner than 1.5 cm, no sharp edges. Things are built the way clay is: walls from rolled coils (one `m.turned` with a wavy profile), roofs with pressed discs, a well from flattened balls, flowers from six balls and a stem. Lean and stretch each house a little. The loop with `n.seed` at the top of the example changes the dents six times a second. Keep it.

**The place.** Three or four round houses, two or three trees, soft hills, blue sky with two clouds. One thing in the middle of the village matters: a well, an oven, a bell, a tree. Build it once as a function and use it in every scene.

**Colour.** Warm ground, cream walls, roofs in brick red, teal and mustard. One colour is missing at first and arrives with the turn: water blue, bread gold, blossom pink.

**Light.** `light: 'day'`, warm sun from the front left, `soft: 0.1`. Evening for sad scenes, never black.

**People.** `body: 'clay'`, 1.1 to 1.5 m tall, two or three. Give children a larger head (`head.grow = 1.3`) and hair of clay balls. The mouth is a small shape of its own that is swapped: calm, "oh", laughing. Look with `eyeX` and `eyeY`. Set the first pose in `person.state`, so that the first picture is right.

**Movement.** `s.step(12)`. Water, smoke and light are pieces that appear one after the other, 0.08 s apart, with a small `back.out`. Nothing flows smoothly.

**Camera.** Low, 8 to 14 degrees up, `fov: 30`, 6 to 7 m away, `blur: 0.4`. It creeps closer while we wait and steps back when the good thing happens. Sky in the upper fifth, open ground under the feet for the words.

**Lettering.** None, or one word pressed into a clay sign, 60 px or larger.

**Story shape.** Something has been missing for a long time. Somebody small tries again. It comes back, and it reaches everybody.

**Joins.** Cuts. `dip` for a night.

**Mistakes.** Shiny plastic: only water is glossy. Thin legs, straight walls, grey light. Faces turned away. Ten villagers who do nothing.
