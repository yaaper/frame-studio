---
name: style-pixel-diorama
description: The Pixel diorama look. One small square of the world, cut out like a slice of cake over a bright plain ground, in crisp coarse pixels and always from the same corner. Load for any project whose style is pixel-diorama.
---
# Pixel diorama

**What it is.** A piece of the world, 5 by 5, hangs in the air. One sees what grows on it and what lies under it. Time runs over it, and one thing stays. Read `reference/model.md` before the first scene, and take `crisp`, `box`, `wave` and `dog` from the example.

**The pixels.** `pixels: 180`, and after the set `crisp([colours])`: every pixel takes the nearest of about 45 fixed colours. That makes the edges hard and the colours clean. The list is the paintbox of the whole film. Leave out what is not needed, and put in every ground colour with its own shadow. `gloss: 0`, `glow: 0`, `edges: 0`, `grain: 0`. `s.step(12)`.

**The view never changes.** `turn: 45, up: 32, fov: 8, far: 107`. No camera moves at all. A new place is a new square.

**The square.** Top at y = 0, three deep. The two cut faces are painted cards: grass, dark earth, light earth, stones, rock, with layers that run on around the corner. Hide something small down there, a bone, a mole, a fish in the cut pond. On top, one house, one tree, one water, one bed, one fence. Shapes from boxes and balls with 6 to 10 sides, no cubes of earth.

**Ground.** One bright colour that fills the picture, and the shadow of the square on it. It changes at once when a season or a chapter does: mint, yellow, apricot, pale blue.

**The inhabitant** is about 20 pixels high, in the strongest colour, in front and never behind the tree. It acts with its whole body: sits, turns the head, jumps. Every chapter leaves something on it.

**The edge.** Who leaves the world walks through its edge and is gone: `world.cut` at x = 2.5 and a group with `cut: true`.

**Change** comes as a wave from the back corner to the front in 0.35 seconds, tile by tile. The sun goes round once in each chapter, 1 to 1.5 seconds, and all shadows with it.

**Lettering.** None in the set. Captions dark on the bright ground, below the square.

**Joins.** Hard cuts from square to square. The colour of the ground tells that it is another place.

**Mistakes.** A camera that turns. Smooth, blurred pixels. A ground between two colours of the list, it gets stripes. A figure as pale as the snow. More than six things on top. Hearts, coins, menus.
