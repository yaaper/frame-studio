---
name: style-engraving
description: The Engraving look. A moving steel engraving from an old book, with ruled skies, machines, animals and a printed legend on yellowed paper. Load for any project whose style is engraving.
---
# Engraving

**What it is.** A plate in a learned old book, and something goes wrong in it. The drawing stays perfectly serious. Read `reference/model.md` before the first scene.

**The sheet.** Yellowed paper `#ead6a8` with spots, the pressed mark of the plate, a double border from 52 to 1028 and 172 to 1380, a short title and a plate number above it, "Fig. 1." below. The captions are the legend of the plate. At the bottom a scale in metres, worked out from the camera, so it is true. Take all this from `reference/example.html`.

**The set** is a clear canvas with `etch: 6.2, etchTurn: 8, etchBend: 5, line: 1.5, lineFrom: 0.005, hard: 1.35, margin: 0`, white `paper`, ink `#24170c`. It lies with the sky in one group that is multiplied onto the sheet. Lines only appear in the shade, so colours are chosen by darkness: machine and people pale, trees, roofs and hills dark `#4d4630`, grass `#857a55`. One sun from the upper left, `power` 2.5, `fill` 0.4.

**The sky** is ruled: level lines every 7.2 px that swell upwards and stop where a cloud is. Rain is slanted lines, sea is lines that bend.

**Things** are built from 20 to 60 shapes, with ribs, bands, spokes and wires: an engraver loves detail. A machine must work: something turns the wheel that turns the screw. Look up how it was done in the year of the story.

**Soft things** (animals, smoke, waves) with `m.skin`. Smoke is 40 woolly puffs that overlap, never single balls.

**People** are `m.person` with the face of `m.head`, `grow` 0.14. Full of dignity, also in water. All invented.

**Movement.** Twelve drawings a second. The camera goes along at the side, level, and pushes in once at the end.

**Story shape.** Figure 1 is the plan. Figure 2 is the same, a moment later. Somebody who does not care watches: here a cow.

**Lettering.** Reel Serif, slanted by 0.17, 44 px. A year and a measure are welcome if they are true, or if the whole story is plainly invented.

**Joins.** Cuts, or the next plate.

**Mistakes.** Grey areas without lines. Colour. White hills behind a white machine. A joke in the drawing instead of in what happens. Sea charts belong to Old parchment.
