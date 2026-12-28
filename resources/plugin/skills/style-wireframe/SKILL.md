---
name: style-wireframe
description: The Wireframe look. A world of thin glowing amber lines on black that is only there once an echo has measured it, with one ice blue accent. Load for any project whose style is wireframe.
---
# Wireframe

**What it is.** It is dark, and a machine feels its way. Whatever it measures lights up as edges, fades a little, and stays as a faint drawing. Read `reference/model.md` before the first scene, and take `wire`, `edges`, `echo` and `strokes` from the example.

**The picture.** Real 3D, but no light and no surfaces: `sun.power: 0`, `fill: 0`, `back` pure black, `blur: 0`, `glow: 0.8`. Everything is a thin tube that shines by itself.

**Lines.** `wire(points)` is one line with sharp corners. `edges({ w, h, d })` is a box with a black body in it, which hides what is behind. Use it for everything that is built. Rock and ground stay open, one sees through them. Radius 0.006 to 0.009 for what passes close to the lens, 0.012 to 0.022 for what is 10 m away. Then all lines look alike.

**Colour.** Amber `#ff9a2e` for the world. Ice blue `#8fe6ff` for the one who measures and for the one thing that does not belong here. Never a third colour.

**The echo.** A pulse leaves, and every line lights when the sound has been there and back: `2 × distance / 24` seconds. It flashes, falls to a fifth in half a second and stays. So the near is drawn before the far, and nothing appears for no reason. One pulse every 0.85 seconds. Before the great moment, one second of nothing.

**Straight or crooked.** What nature made is bent and uneven, with rings of 13 or 30 points. What somebody made is exact. That difference is the surprise.

**People** are seldom here. If one is needed: a figure of ten lines, never a face.

**Camera.** Steep behind the probe on the way down, `up` 76 to 80. At the bottom it swings to 8 degrees and creeps closer. `fov` 54 to 62.

**Lettering.** Only numbers, written in single strokes beside the probe with `strokes`. One at a time, 60 px, on a small black field. Captions on a black strip.

**Movement.** Even and mechanical, no bounce.

**Joins.** Cuts into black, and the next pulse draws the new place.

**Mistakes.** Everything lit from the start. So many lines that they close up. Coloured surfaces. Green, that is Radar room. White on blue, that is Blueprint. Invented depths told as facts.
