---
name: style-pencil-sketch
description: The Pencil sketch look. Graphite on paper that redraws itself, hatching for shade and one coloured pencil. Load for any project whose style is pencil-sketch.
---
# Pencil sketch

**What it is.** A sketchbook page that breathes. Lines wander, go over themselves and change a few times a second. It feels private, so it suits memories, letters and small true stories.

**Setup in every scene.** `s.sheet('paper').step(12)`: paper with grain, twelve drawings a second. A `notebook` sheet for school or diaries, `kraft` for parcels and old notes.

**Drawing.** Write plain SVG shapes, then `s.sketch('.group', { tool: 'pencil' })`. Main lines 5 to 6 px, detail 3 to 4, far things 3 px inside a group at 50% opacity. `fill="paper"` on anything that must hide what is behind it.

**Shade is hatching.** `data-hatch="angle gap"`: 52 13 for middle grey, 82 9 for dark, 8 24 for ground. All light comes from one side, so hatch the side away from it. Never flat grey fills, never gradients or blur.

**One coloured pencil.** Usually red `#c8402f`. It belongs to the thing the story turns on and follows it through the film. Nothing else is coloured.

**People.** `look: "pencil"`, 560 to 760 px. `shirt` takes the coloured pencil. Quiet acting: head, lean, hands. Give each gesture room.

**Drawing on.** `s.sketch(…, { at, dur, each, tip: true })` draws with a pencil in view. Add `one: true` for a hand that finishes each line before it starts the next, big shapes first, shading last. Use it once or twice in a film, for a thing that arrives in the story. The first frame already holds the subject.

**Camera.** A slow push-in, 1.0 to 1.15 over the whole scene, or still. Depth from three layers at most.

**Lettering.** Reel Hand 700 or 500 in graphite `#37332f`, 84 to 120 px, few words, set by hand beside the subject.

**Joins.** Cuts and `crossfade`. 

**Mistakes.** Perfect circles and rulers. Hatching everything until nothing stands out: leave half of the page bare. Outlines without hatching, which looks unfinished. Two accent colours. The pencil tip in every scene.
