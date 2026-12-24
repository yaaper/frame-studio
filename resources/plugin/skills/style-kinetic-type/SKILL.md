---
name: style-kinetic-type
description: The Kinetic type look. Words as actors, cut to a beat, in flat colour. Load for any project whose style is kinetic-type.
---
# Kinetic type

**The word acts out its meaning.** "Later" stretches. "Heavy" drops and the frame shakes. "Gone" leaves. If a word could swap animations with its neighbour, neither is right yet.

**Write first.** Short spoken sentences, second person, concrete. One idea per scene, 1 to 7 words on screen at a time. The script is the film, so make it argue: claim, cost, turn, instruction. About 45 to 70 words in 30 seconds.

**Beat.** Choose one tempo for the film, 96 to 124 beats a minute, and write it into `sound` in creative-direction.json: the music is written to it afterwards. At 112, define `const beat = 60 / 112` and place every event on `beat * n`. Cuts land on whole beats. Scene lengths are multiples of 2 beats where possible (1.071 s).

**Type.** Reel Wide. The loud word is 900 weight, uppercase, 220 to 620 px, tracking -.035em, line height .8 to .9, and it nearly touches the edges: use `s.fit(q, 940)`. The quiet line is 500 weight, sentence case, 54 to 72 px. Two sizes per scene, with a ratio of at least 4 to 1. Left aligned or filling the width. Avoid centring everything.

**Colour.** Three flat colours: paper `#ece7db`, ink `#141311`, and one hot colour for this film. Whole-frame colour changes carry the structure: paper for the claim, hot for the cost, ink for the instruction. No gradients, shadows, outlines or glows.

**Shapes.** One graphic idea per scene at most, built from the same flat colours: a clock, a calendar grid, a bar that fills, a block that crushes the word. It must do something to the type.

**Toolbox.** `fontStretch` 62% to 125%. `scaleY` from a pinned edge. Letters pushed out by the next word. A line that becomes a wall of repeats. A number that runs. Colour flooding by `clip-path`. A hard cut on the bar to the opposite colour.

**Elements.** Register the loud words as `text` so they can be edited. Do not register an element you split into words with different colours.

**Mistakes.** Every word fading up. The same entrance twice in a row. Centred medium-size text. Long sentences. Lines that land after the beat. Text leaving before it can be read.
