---
name: sound-design
description: Choosing music and placing sound effects from the bundled library. Load when writing the storyboard's music and sound fields.
---
# Sound

The library is listed in `reference/sounds.json`. Use only the ids found there.

- One music track, or none. Choose by feeling. Volume 0.35 to 0.6, lower if there is narration (0.15).
- An effect needs a visible cause on screen: a foot, a door, a train, a hand on paper. No sound for things that only fade in.
- Two to three effects per scene at most. Most scenes need one. Silence before the turn is an effect.
- Place an effect at the moment of contact, not at the start of the move.
- Beds such as `rain` and `wind` run the length of the scene at 0.25 to 0.45. Continue them across neighbouring scenes in the same place.
- Do not put a whoosh on every cut. One per film is plenty.

`sound` entries: `{ "sound": "rain", "at": 0, "volume": 0.35, "duration": 4.2 }`, with `at` in seconds from the start of that scene.
