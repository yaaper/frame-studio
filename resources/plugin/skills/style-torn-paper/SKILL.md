---
name: style-torn-paper
description: The Torn paper look. Large flat sheets of coloured paper with ragged white edges; the picture is torn open and another one lies under it. Load for any project whose style is torn-paper.
---
# Torn paper

**What it is.** Two pictures lie on each other. The upper one is what is said, the lower one is what was so. Once in a film, or once in a scene, the upper one is torn open. Decide what lies underneath before you draw anything.

**A piece** is made by `tornPaper(s).paper(parent, points, { color, core, from, rough, seed, name })` from `reference/example.html`: a rough outline in px, a coloured surface, a ragged edge, and the white core of the paper. `core` 8 to 15 for normal pieces, 26 for the largest, 0 where an edge lies outside the picture. `from` is the side it was pulled from: there the white is widest. `rough: 0.6` for things smaller than 200 px, or they fall apart.

**Few pieces.** Eight to sixteen in a picture. A ship is a hull, a deck and two funnels. A face is a head, hair, a nose and two eyes. If a pen would add a line, leave it out. No outlines, no gradients, no drawn detail.

**Colour.** Above: cream `#f0dfbd`, coral `#f0785a`, petrol `#1d6f78`, a paler green, white. Below: almost black `#141924`, one dark blue, and one loud red `#d8322a` that does not exist above. When the red appears, everybody has understood.

**Layers.** Three groups with `drop-shadow`: below, above, and the sheet that is torn. The shadow is short and firm with a wide soft one under it.

**The tear.** It goes from edge to edge, never in a straight line. First 200 px and a stop, then a second pull, then all the way in 0.45 s. The sheet bends down behind the pull, falls by a third of the picture, and stays in view at the bottom with its white edge. Mark every pull with `s.hit`.

**Movement.** Before the tear almost nothing: a ship 280 px in the whole scene, water 40 px. After it the lower picture goes on moving slowly.

**Lettering.** One word of three to six letters, torn too, 250 px high, drawn as outlines like the other pieces. It says the opposite of what we find.

**Camera.** Still. After the tear a slow zoom to 1.05.

**Captions.** On paper strips, on the dark of the lower picture.

**Joins.** The next scene lies under this one. Cuts otherwise.

**Mistakes.** Clean edges: that is Paper theatre. Photographs: that is Collage desk. White edges of the same width all around. Small scraps everywhere. A tear that shows nothing new.
