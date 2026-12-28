---
name: style-swiss-poster
description: The Swiss poster look. Black bars, circles and one red on a strict grid, moving on the beat, with lettering built from the same forms. Load for any project whose style is swiss-poster.
---
# Swiss poster

**What it is.** A form is somebody. A bar is a person, a train, a note, a day. We learn the rule in two seconds, then one form breaks it, and at the end the forms stand still and are a word.

**The grid.** 25 modules of 38.4 px between two margins of 60. `const G = 960 / 25, X = (n) => 60 + n * G`. A bar is 2 modules wide, the next one begins 4 further on. Every edge that rests lies on a module. Write positions as `X(n)`, never as loose numbers.

**Colour.** Paper `#f6f5f1`, black `#0d0d0d`, one red `#e4120f`. Red is the one who is different, and at most one other thing that belongs to it. No grey, no outline, no shadow, no texture, no gradient.

**Size.** One form is huge and cut off by the edge: a circle of 640 px, bars that run out of the picture. A third of the picture stays empty, and the empty part is not in the middle.

**The beat.** Choose 100 to 126 beats a minute and place everything on `beat * n`. A move takes 0.17 s with `power4.out`, and then it stands. The one who breaks the rule is the only one that is ever diagonal, soft or off the beat. Leave one or two beats of silence before the turn.

**Lettering.** Two kinds. The word at the end is built from the forms: stems are the bars that were there all along, the round parts are strokes 2 modules wide that draw themselves in 0.25 to 0.45 s, small letters are 11 modules high, capitals 14. `curve()` in `reference/example.html` shows O, n, t, m and e. Everything else is Reel Wide 700 at `font-stretch: 92%`, one size, 130 to 150 px, on the left edge of a module. Times, numbers and single words only.

**Truth.** If a clock shows seven, its hand stands at seven. If seven bars are counted, there are seven.

**Camera.** None. If something has to come nearer, it grows on the grid.

**Joins.** Cuts on the beat. The last forms of one scene are the first of the next.

**Mistakes.** Words that slam in one after the other: that is Kinetic type. A second colour. Centred things. Bounces and elastic. Bars that only decorate. A turn in which the red one is merely red, and does nothing else than the others do.
