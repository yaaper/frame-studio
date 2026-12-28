---
name: style-wet-neon
description: The Wet neon look. A fast ride through an endless wet street at night, seen from behind, in coarse pixels of magenta and cyan with one yellow thing. Load for any project whose style is wet-neon.
---
# Wet neon

**What it is.** We ride behind somebody through a street that never ends. It rains, the signs smear into the asphalt, and something is not where it should be. Read `reference/model.md` before the first scene, and take `street`, `streak`, `moped` and the rain from the example.

**The picture.** Always the same `world`: `pixels: 216, shades: 15`, `blur: 0`, `glow: 1`, fog from 12 m. No `s.step`: speed has to be smooth.

**The ride.** The riders stay near z = 0. The street moves: everything in it is handed to `street(thing, z)`, comes by and comes again after 54 m. `speed(t)` is one curve for the whole scene, 11 m a second to begin with, 17 when it gets tight, 9 when it is over. Road, houses, wheels and rain all read it.

**Colour.** Magenta `#ff2a86`, cyan `#1fdcff`, houses in dark violet. Yellow `#ffd21f` belongs to one thing only, the one the story is about. When it is gone, there is no yellow in the picture.

**Wet ground.** The road is dark and nearly solid. Every sign has a `streak`: a long broken smear on the road between the light and the lens. Only riders are mirrored, faintly.

**Light tells the story.** What follows us is first a light on the road, with the shadow of the rider in it. It grows for two seconds before anybody sees who it is.

**Signs** are pictures without words: a bowl, a fish, a key, an umbrella, a cup, a moon. Frame and line, one colour. No letters, no brands.

**People.** From behind, one colour each, a round helmet or a clear shape of hair. They act with the head, the lean and one arm. Show who somebody is by what they hold up.

**Camera.** 4.5 to 5.2 m behind, 1.8 to 2.2 m high, `fov` 56, up to 66 at full speed. It looks down a little, so that the road fills the lower half. Wheels stay above 0.78 of the height.

**Rain** comes towards the lens and gets longer with the speed. None within 2 m of the lens.

**Lettering.** None in the street. Captions word by word, the spoken one yellow.

**Joins.** Hard cuts on the beat, or a sign that passes close to the lens.

**Mistakes.** A street that stands still. A perfect mirror instead of streaks. More than one yellow thing. A light that goes grey on the road. Scores, maps, radars, stars or anything else that belongs to a game. A quiet scene: that is Night city.
