---
name: style-wooden-toys
description: The Wooden toys look. Painted wooden toys on a nursery floor, peg people, block cars and letters on cubes, for how things work between many people. Load for any project whose style is wooden-toys.
---
# Wooden toys

**What it is.** A child's floor on which a grown-up question is played through. Many small toys follow one simple rule, and we see what comes of it. Read `reference/model.md` before the first scene.

**The toys.** Painted wood: `stuff: 'wood'`, `rough: 0.3`, `round` edges. Each is made of three to twelve plain shapes. A car is two blocks and four discs, a tree a cone on a stick, a shop a block with an arch. Build small toys three times too large in a group with `grow: 1/3`, then the grain is fine enough.

**The rule is real.** Work the behaviour out once at the start of the scene, as the example does with its 22 cars: every toy only knows the one in front. Then read positions from that table by time. Do not animate a result that you would like to see. Numbers and experiments need a source.

**Set.** Honey-coloured planks, one round rug, one board or road on it. At the edges three to five large blurred toys. The board is quiet, dark blue or green, so that the toys stand out.

**Colour.** Eight clean paints. Red belongs to one toy: the one that the story follows. Its marker is red too.

**Light.** `light: 'day'`, `power` about 2, a warm window from the left, soft short shadows.

**People.** `body: 'peg'`. They have no arms: they turn, hop, tip over, stand together or apart. Turn their heads a little towards the camera.

**Camera.** Two views. Close and low (15 to 20 degrees, 2 m) on the one toy that does something. Then high (50 to 58 degrees, 9 to 10 m) on all of them. The move between them is the idea of the scene and takes about 1.5 s.

**Lettering.** Only on wooden cubes, Reel Wide 900, one letter or digit on a cube, eight cubes at most.

**Hold.** `s.step(12)`. Nothing may travel more than half its distance to the next one in a step, or it seems to run the wrong way.

**Story shape.** Everybody is reasonable. One does a small thing. Everybody pays. What one could do instead.

**Joins.** Cuts, always the same floor.

**Mistakes.** A full nursery. Plastic colours without grain. Several things that are red. A pointer that hides behind a figure.
