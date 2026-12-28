---
name: style-paper-theatre
description: The Paper theatre look. A small stage of cut coloured paper, jointed puppets, lamp light and hand-made movement. Load for any project whose style is paper-theatre.
---
# Paper theatre

**What it is.** Somebody built this story on a table out of coloured paper, and moves it by hand while the voice tells it. Everything is a flat piece with a front, an edge and a shadow. Read "Paper theatre" in reference/kit.md.

**The stage.** Four to six layers from back to front, each a group with its own `data-depth`: sky or wall 0.2, far things 0.45, furniture 0.7, people 1, something close at one edge 1.35. Draw plain SVG shapes with flat fills and call `s.cut` on every layer. No strokes, no gradients, no outlines: the pale edge and the shadow separate things. `data-lift` 4 for flat details, 9 for ordinary pieces, 22 for something that stands far off the wall.

**Shapes.** Cut, not drawn. Big simple silhouettes, a few straight cuts where a pen would make a curve. A suitcase is a body, two corners, two locks, a handle. Detail comes from more pieces, not from lines.

**Colour.** Six papers for the whole film, deep and a little dusty: two dark ones for the room, one for the wood, one warm for light, one strong for the thing that matters, bone white. Neighbouring layers differ clearly in brightness, or they melt together. Never pure black, never neon.

**Light.** One source in each scene: a lamp, a window, a fire, the moon. `s.glow` lays it over the scene as folded tracing paper. What matters stands in it. Leave a third of the picture dark.

**People** are `look: "paper"`: long limbs, long faces, brass pins. Tell them apart by silhouette first: hat, coat, height, posture. They act with the whole body, and with small turns of the head and the eyelids. Two people do something with their hands between them. For a close-up, or when there is a reference drawing in parts, copy its groups and make a `s.puppet` of them.

**Movement.** Call `s.step(12)`: every drawing holds for a twelfth of a second, and only the camera glides. Moves are short and then rest. A set may change in view: a piece slides in from the side, swings down on its pin, drops on a thread and trembles. Do that once or twice in a film, when the story jumps, and never at the first frame.

**Camera.** `s.camera` along the layers, slow, 20 to 90 px, zoom 1 to 1.18. Depth is what makes it a theatre, so let one near piece pass.

**Time and place are told by things**: a calendar on the wall whose leaf is torn off, a station sign, a letter with a date, a coat that belongs to its decade, a wireless. Never a box with a year in a corner, never a line of text that floats over the picture.

**Story shape.** Begin inside the strange moment, with one person in it. Do not begin today and jump back. Do not end by coming home to where it began, unless the story does.

**Captions.** The app lays the spoken words down as paper slips near 72% of the height. Keep faces and hands above 64%, and let that band be floor, table edge or dark.

**Joins.** Mostly cuts. `wipe-left` for a page that is pulled away, `dip` when time passes.

**Mistakes.** Everything the same brightness. Outlines. A flat front view with nothing near the lens. Puppets that stand like soldiers: shift a hip, bend an elbow. Curves that are too smooth. Movement that never rests.
