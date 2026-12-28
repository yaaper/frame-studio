---
name: style-dot-crowd
description: The Dot crowd look. Every dot is one person seen from above; hundreds or thousands of them form numbers, walk into groups and light up where it happens. Load for any project whose style is dot-crowd.
---
# Dot crowd

**What it is.** A statistic made of the people it is about. One dot is one person, always, and the film says so by going close enough to see a head and two shoulders.

**The count is right.** If the voice says 2,300, there are 2,300 dots. Work the chance out, then draw lots with `mulberry(seed)`, and pick a seed whose result is the likely one. A share is shown as whole people: 51 of 100 rooms, not 50.7 per cent of a person.

**The page.** One flat deep colour for the film: petrol `#07384a`, or wine, or dark olive. No texture, no gradient. Floors of groups are one step lighter.

**Colour.** Clothes in cream, salmon and aqua, mixed, about half of them cream. One hot colour, `#f0492e`, floods the floor where it happens. Yellow `#ffd23c` belongs to the people it is about, to their line and their label. Nothing else is hot or yellow.

**Drawing.** All on one canvas with `s.canvas`. Below 14 px of radius a person is a plain disc, above 23 px shoulders, arms and a head, and in between one turns into the other. Each has a flat shadow, down and to the right. Work with places in the page and one camera `{ x, y, z }`; move the zoom by its logarithm. Something drawn a hundred times is drawn once on a hidden canvas and stamped.

**Life.** They never stand quite still: 5 per cent of their radius, each in its own time, and heads that turn. They walk with a small sway, start up to 0.35 s apart, need 1 to 1.4 s, and look where they go. Send everybody to the nearest free place, so that nobody crosses the whole crowd.

**Shapes.** A numeral with strokes 160 px wide, rings, rows, rooms, a map, two halves. Ten by ten for a hundred. One change of order takes at most 1.5 s, then it rests for 0.5 s.

**Lettering.** One number at a time in Reel Text 800, 190 px, below the captions, its unit beside it at 0.42 of the size. Labels 58 px next to a person, never on one.

**Camera.** From far to one person or one group and back, once in a scene. The way back is the surprise.

**Joins.** The crowd walks on into the next shape. Cuts otherwise.

**Mistakes.** Dots that mean ten people. Dots that fly. A rainbow. Heads like eyes: the head has to be wider than the shoulders are deep. A crowd behind the captions that is not dimmed.
