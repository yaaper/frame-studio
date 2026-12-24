---
name: foley
description: Building every noise of a film for the moment it belongs to, from real recordings and shaped layers. Load before writing or changing sounds.js.
---
# The sounds

The same whoosh, pop and riser in every video is what makes sound feel cheap. Here nothing comes from a shelf: a suitcase in this story is this suitcase, on this counter, in this room.

**Listen to the story first.** Write at the top of `sounds.js`, as a comment, where each scene is, what it is made of, and which single sound people should remember.

**Every sound has a cause.** Something on screen touches, moves, opens, breaks, or a person off screen does it and the story needs it. No whoosh for a cut, no pop for a word, no riser, no boom for a zoom, no sound for something that only fades in.

**Build it in layers.** What touches, what it is made of, what moves along. A suitcase put down: `wood-heavy`, a little `leather`, the `latch` that rattles 50 ms later. A wet coat: `cloth` and three drops. A hand on a warm handle: `leather`, very quiet, nothing else. Two or three layers, each softer than the one before.

**Make it fit.** Size with `pitch`, distance with `low` and `room`, side with `pan`. A person who walks from left to right pans with the steps. Nobody's steps are all the same: use the next take, change `db` by one or two.

**The place is always there.** One quiet bed for each place, chosen from the story: rain on this window, the hum of the lamp, a road far away. It changes at the cut when the place changes. When something terrible or strange happens, take the bed away for a second. People notice silence without knowing why.

**Leave holes.** Ten to twenty-five sounds in 30 seconds, most of them details at -20 to -30. One or two may be loud. During a sentence only soft ones, in the pauses the ones that count. In the first sentence nothing covers a word.

**On the moment.** Take times from `f.hit(scene, name)`. If a scene marked nothing where something is clearly heard, read its file and take the time from its timeline.

**Comedy** comes from a real sound in the wrong size: a tiny squeak for a big man, a heavy door for a lunch box. Not from cartoon noises.
