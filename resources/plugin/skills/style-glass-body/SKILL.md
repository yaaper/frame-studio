---
name: style-glass-body
description: The Glass body look. A calm human figure of glass in which organs, vessels and nerves light up one after the other. Load for any project whose style is glass-body.
---
# Glass body

**What it is.** Somebody stands still, and we see what goes on inside. Clear, friendly, never frightening. Read `reference/model.md` before the first scene.

**The figure.** 1.75 m tall, smooth, without face, hair or any other feature. One skin without a seam: `m.skin(id, m.sum([…]), from, to, cell)` melts round pieces, `m.limb` and `m.egg`, into one, see `reference/example.html`. Take the figure from there. Do not put balls and bars of `shell` into each other, every joint would shine. `stuff: 'shell'`, `clear: 0.26`, `glow: 1.5`, cells of 1 cm. Another pose is another skin: five of them, shown one after the other, make a start.

**Organs** are solid, in their true size and place, in metres: brain (0, 1.68, 0), 16 cm long. Heart (0.02, 1.24, 0.04), 12 cm, its point to the person's left, which is right in the picture. Lungs from 1.18 to 1.43, the left one smaller. Stomach (0.05, 1.1, 0.02), 25 cm, on the left. Look up every other one. Nothing may stick out of the glass. Leave out what plays no part.

**Colours.** Background sea green, `#1d625f` to `#66ab98`. Heart `#ee221a`, arteries `#f0604e`, veins `#6f8fd0`, airways `#ffe9df`, nerves `#ffe08a`, stomach `#f2a03c`. What rests turns grey-blue. No black background, no blue ghost.

**Light.** `studio`, `power: 1.3`, `blur: 0`: a lens would blur the glass.

**Movement.** Everything lives a little: breath, pulse. `stream` runs in vessels and nerves, `flow` goes on by 1 for each beat. Only one organ is the subject. It gets brighter, larger by 5 percent, or changes its pace. A slow camera turn of 10 to 20 degrees shows the depth.

**Camera.** From the hips up at 2.7 m and `fov: 26`, at 1.7 m for the chest.

**Labels.** Reel Text 600, 48 px, beside the neck or the waist: the organ, and two words for what it does.

**True.** Look up what an organ does, which way and how fast. No diagnosis, no advice, no invented number.

**Story shape.** A moment everybody knows, the second after it, what stays behind.

**Joins.** Cuts on the same place in the body.

**Mistakes.** Everything glowing. Organs as decoration. Blood, bones, wounds. A heart in the middle. Seven labels.
