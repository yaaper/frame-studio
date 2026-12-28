---
name: style-night-city
description: The Night city look. A model of a town at night after rain, seen from street height, with lit windows that lie upside down in the wet cobbles. Load for any project whose style is night-city.
---
# Night city

**What it is.** The rain has just stopped. Every light in the town is there twice, once in a window and once in the street. Whoever switches a light on or off tells the story. Read `reference/model.md` before the first scene.

**The street.** Narrow: 4 m of cobbles, kerbs, house fronts at x = -3 and 3, one house across the far end about 18 m away. Two to four floors. The `front` function in the example builds a house with real openings and one painted strip behind each floor, so a whole floor goes dark with one number. Use the same street in every scene and stand somewhere else in it.

**Wet ground.** `world.wet: 1`. The ground is a painted card with `wide: true`, `shadow: false`, `rough: 0.3`: stones nearly solid, puddles half clear. Without puddles it is only a dark road.

**Light.** `light: 'night'`, fog from 12 m. Eight lamps at once: two or three street lamps, one shop, one window with `shadow: true`. Windows are amber, a few pink or pale blue. One neon sign at most. The sky is dark blue, never black.

**One warm thing.** The person or car that matters has the only strong colour outside the windows: a red coat, a yellow taxi. When the town goes dark, a weak cold lamp behind the camera keeps that colour readable.

**People.** One, seldom two. Whole figure, about a quarter of the picture high, with something in the hand that says why they are out. In windows people are black shapes: a head, a raised arm.

**Camera.** Eye level to second floor, 1.4 to 3.5 m high, `up` close to 0, `fov` 45 to 50. It looks along the street and moves slowly forwards or back. Never from above into a room. `blur` 0.1 or less, 0 with stars.

**Hold.** `s.step(12)`.

**Changes.** Light is the event. It goes from far to near or floor by floor, 0.05 seconds each, with a sound for the lamps that count. Then nothing for half a second.

**Lettering.** Only what hangs in a street: a sign, a house number.

**Joins.** Cuts. A cut into darkness is good.

**Mistakes.** So dark that the person is gone. All windows the same colour. A window light that burns out the house next to it. Reflections of things that float. Feet in the caption: feet stay above 0.75 of the height.
