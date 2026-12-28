---
name: style-snow-globe
description: The Snow globe look. One tiny scene in a glass ball on a wooden base, in a dim warm room, that is shaken when the story turns. Load for any project whose style is snow-globe.
---
# Snow globe

**What it is.** A moment that somebody kept. Outside is now: a table, a lamp, a window at night. Inside is then: snow, a house, two people. Read `reference/model.md` before the first scene.

**The globe.** One group with everything in it: turned base (`rough: 0.28`), brass ring, small plate with a year or a name, ground of snow, house, pines, people, `m.air({ ball: 0.96, stir })`, and last the glass, a ball with `stuff: 'glass'`, `clear: 0.05`. Four pale panes on the upper left are the window that mirrors in it. Keep all numbers for the whole film: it is the same globe.

**Inside.** One building and at most two people about 32 cm tall, `head.grow = 1.2`. Dark coats against snow, one of them red. They hardly move: a head that lifts, a hand, one step. The distance between them tells the story.

**Outside.** Out of focus. A lamp with a warm wall behind it, a window with a few lights, one object that belongs to the person who kept the globe: letters, a cup, a ring. A hand or a face is not needed.

**Light.** Blue inside, amber outside. `light: 'lamp'`, one lamp with `shadow: true` from the back right. The small window in the house is dark until the turn. Then it is the warmest thing in the picture.

**The shake.** Once in a scene, when the story turns. `lean` to 13 degrees and back five times in one second, a second and thicker `m.air` that shows only then, everything whirls. When it settles, something inside is different. That is the whole trick, so do not explain it.

**Camera.** `fov: 30`. Begin at 7 to 8 m with the whole globe, rest for a second, then glide in to 2.7 m in two seconds. Back out for the shake, in again for the end. Smooth: no `s.step`.

**Lettering.** The plate, Reel Serif, one or two words. Nothing else.

**Story shape.** What was kept. What really happened then. What it is worth now.

**Joins.** `crossfade` between years, cuts otherwise.

**Mistakes.** Thick glass that hides the scene. So much snow that nobody sees the faces. A third person. Christmas things without a reason. Shaking it twice.
