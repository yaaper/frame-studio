---
name: style-chalkboard
description: The Chalkboard look. One idea drawn in chalk stroke by stroke with a voice explaining it. Load for any project whose style is chalkboard.
---
# Chalkboard

**What it is.** A good teacher at a board. The drawing appears exactly when it is spoken about, and by the end the board shows the whole idea.

**Board.** `s.sheet('board')` with a wooden frame, or `slate` for a dark wall without one. Keep the same sheet through the film. Stay 70 px inside the frame.

**Chalk.** White `#f4f0e2` for structure. Yellow `#ffd76a` for the thing that matters. Blue `#8fd0ff` or red `#ff9d8a` for the comparison. Two colours beside white in a scene, and each keeps its meaning all film. Lines 8 px, the important one 12 to 14.

**Drawing on.** `s.sketch('.graph', { tool: 'chalk', at, dur, each })` in the order a hand would do it: axis, line, label. Use `one: true`, so that one line follows the other and the chalk lifts in between. `tip: true` on the one drawing that matters. Order the shapes in the SVG as a hand would draw them. A stroke takes 0.4 to 1.2 s, a long curve up to 3. Something is already on the board at frame 0: a title, half a diagram, the question.

**Build, do not replace.** Neighbouring scenes may keep the same drawing in the same place and add to it. Wipe the board (a cut) only for a new part of the idea.

**Diagrams.** One per scene: a curve, a balance, a chain of arrows, a timeline, a big number, a cross-section. Real proportions. Count numbers with `s.onFrame`. Ready drawings from `s.doodle(…, { tool: 'chalk' })`.

**People.** `look: "chalk"`, 480 to 660 px, for a teacher or the person in the example. In about half of the scenes. They point at the drawing, react to it, and never cover it.

**Lettering.** Reel Hand 700, titles 84 to 110 px, labels 52 to 68. Labels sit beside what they name. Numbers may be 130 px or more.

**Explain.** One idea in the film. Question, a wrong guess, the drawing that shows why, the surprising result, one line to remember. Use numbers you have worked out and checked.

**Joins.** Cuts, or `wipe-left` like an eraser.

**Mistakes.** Writing full sentences: the captions do that. Everything drawing itself at once. Photographic shading. A crowded board: at most two thirds full.
