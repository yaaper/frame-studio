---
name: style-light-and-smoke
description: The Light and smoke look. Black, and in it only flame, sparks, dust in a beam and smoke that folds into the shape of what was lost. Load for any project whose style is light-and-smoke.
---
# Light and smoke

**What it is.** A poem in the dark. Nothing is shown that does not give light or catch it. Read `reference/model.md` before the first scene, for the hand and the things that a flame lights.

**Black.** `#030406`, and at least half of every picture. Two lights and no more: a warm one that is near (`#ffa254`) and a cold one that is far (`#86aaf0`), a single beam from the upper left. The beam is painted once, point by point with a little noise. As a plain gradient it shows steps.

**One source per scene.** A match, a candle, an ember, a lamp behind a door. A number between 0 and 1 is its strength, and the lamp in the set, the glow and the smoke all follow that number.

**Smoke** is about 480 threads of 60 points, carried by one flow that is worked out once when the scene is built. Near the source it is smooth, higher up it folds into sheets. Draw it in white with `lighter`: first 20 px wide and hardly visible, then 1.7 px. Colour it afterwards with `source-in`. Threads added up in colour turn green and violet.

**The shape.** Every thread has a second place, in a drawing made of lines (`line(n, (u, v) => [x, y])`). Choose something whose outline a child would know: a ship, a tree, a door, a bird, two people. It forms in 1.5 seconds from the bottom to the top, stays for one, sways a little, and a draught takes it. Never twice in a film.

**Fire.** Flames are 26 soft skins, from red and wide to white and narrow, with a blue foot. Sparks fly in arcs and die within 0.7 seconds. When a match goes out it smokes. While it burns it hardly does.

**People** are hands and edges, never faces. A hand is `m.skin`, lit by the flame alone, and lies below the captions.

**One warm point** may travel into the cold shape: a lantern, a window, an eye.

**Camera.** Nearly still, 4% closer over a scene.

**Lettering.** Only captions, in Reel Serif.

**Movement.** The strike is quick, everything after it takes its time.

**Sound.** Mark the strike, the breath, one far thing. Silence between them.

**Joins.** `dip` through black. Or the ember of one scene is the first light of the next.

**Mistakes.** Coloured fog. Smoke everywhere. Three lights. A shape that has to be explained. Letters made of smoke.
