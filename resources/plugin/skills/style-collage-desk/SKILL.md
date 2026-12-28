---
name: style-collage-desk
description: The Collage desk look. Halftone photographs cut out with scissors and pushed over coloured paper in stop motion. Load for any project whose style is collage-desk.
---
# Collage desk

**What it is.** Somebody cuts pictures out of old magazines and explains the story by pushing them around. The photographs are our own: figures and things with real light, printed as black dots. Read `reference/model.md` before the first scene.

**A cut-out** is a `<canvas class="cutout">` with its own size and `s.model` in it, with `world: { print: 8.5, margin: 13, hard: 1.5 }`, no ground, `blur: 0`, a camera that looks almost straight at the thing (`fov` 9 to 16, far away). `print` is the size of the dots, `margin` the white edge. The canvas gets a `drop-shadow` and is moved as a whole with the timeline. Two to four cut-outs in a scene, one of them large. `keep: 0.8` leaves one thing in its own colours.

**Paper.** Two or three large flat fields in strong colours: mustard, brick, bottle green, cream. Straight scissor cuts, a sheet of squared paper, a circle behind the main person. Never a photograph of a desk, no wood.

**Movement.** `s.step(12)`. Everything is pushed: it slides in, stops hard, is lifted and set down again, tips by one or two degrees. Things that run stand still while the road is pulled through under them. Mark paper sounds with `s.hit`.

**Surprise by layers.** The best move of the look: something is pulled away or slides in underneath, and the picture means something else.

**Words.** Typed labels in Reel Type on strips of paper, turned a little, 56 to 90 px. Two at most: a place, a fact. One strip may be red.

**Truth.** A year, a distance and a name are only on a strip if they are checked.

**Camera.** Almost still, zoom 1 to 1.06.

**Joins.** Cuts, `wipe-left` for a sheet that is pulled away.

**Mistakes.** Cut-outs without a white edge. Everything the same size. Grey on grey. Red thread, pins and evidence: that belongs to Case board and Living scrapbook. Layers of cut paper with puppets: that is Paper theatre.
