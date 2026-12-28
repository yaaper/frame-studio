---
name: style-blob-folk
description: The Blob folk look. Soft round creatures with large eyes on one bright ground, who show feelings and groups through movement alone. Load for any project whose style is blob-folk.
---
# Blob folk

**What it is.** Something about people, played by creatures that have only a body and two eyes. Everybody recognises somebody. Read `reference/model.md` before the first scene.

**The creatures.** Copy `blob` from the example: `blob({ name, kind, x, z, color, size, legs, top, start })`. `kind` drop, pear, tall, pea, loaf. `top` ears or sprout, `legs` 0.15 to 0.4. No mouths, no arms, no clothes. A crowd mixes all kinds in one colour and has 20 to 45 heads.

**Feelings are shapes.** Move these with `to`:

- afraid: `squash` 0.36, `shiver` 1, `lids` -0.1, `mood` -0.8, `up` 0.5
- proud or relieved: `squash` -0.12, `joy` 0.9
- bored: `lids` 0.4. Stern: `lids` 0.42, `mood` 0.45
- fond: `bend` 0.3 to 0.4 towards the other one, `joy` 0.7
- surprised: `lids` -0.1, then `boing`

**Movement.** `hop`, `turn`, `boing` and `wink` have the squeeze and the wobble in them. The eyes go first, 0.3 s later the body. Smooth, without `s.step`. A crowd does everything together, each one up to 0.05 s late. After a large move hold still for half a second.

**Roles.** One colour is the group, one other colour the one we follow. A third only for a second group. What somebody is, a rule, a fear, a boss, is shown by size, place and direction, not by a label.

**Ground.** One bright colour everywhere, turquoise `#37c6b4` here, `back` the same, so there is no horizon. No scenery. At most one plain thing: a line, a box, a hole.

**Colour.** Violet `#5236d8` against orange `#ff7417`. Creatures are darker than the ground, or their eyes do not shine.

**Light.** `light: 'day'`, `power` 1.75, `fill` 0.42, `glow` 0. More light washes the colours out.

**Camera.** From above, `up` 27 to 31, `fov` 28. Far away, 14 m, for the group, 8.5 m for one of them, and one move between the two. The one we follow stands above the middle, open ground below it for the words. Large blurred backs in the lower corners close the circle.

**Lettering.** None.

**Truth.** Say in the narration when something is a finding, and from which study. The creatures play it, they prove nothing.

**Story shape.** What all do. One does not. What that costs. What helps.

**Joins.** Cuts. Keep the ground colour for the whole film, or change it at the turn.

**Mistakes.** Yellow bodies, goggles, helmets, bean people in suits: they remind of others. Smiles. Everybody hopping all the time. Creatures that stand inside each other. Eyes that look at nothing.
