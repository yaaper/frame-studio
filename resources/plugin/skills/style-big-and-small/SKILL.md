---
name: style-big-and-small
description: The Big and small look. Things stand side by side at their true size on one yellow ground, and each pull of the camera makes the last giant small. Load for any project whose style is big-and-small.
---
# Big and small

**What it is.** We believe that something is huge, until the next one stands beside it. Four to six things in a row, from the smallest to the largest, then one that nobody expected. Read `reference/model.md` before the first scene.

**True sizes.** Look every size up, with its year, and build each thing in real metres. A group `real` holds them all, and its `grow` is 1 divided by the scale. Move the scale by its logarithm, and the camera stays where it is. So an ant and a mountain can stand in one scene. Hide what is more than fifty times smaller or larger than the picture with `show`.

**The steps.** Each thing is 4 to 90 times as large as the last. More than that needs a beat of empty ground, and a label on the tiny thing that was large before.

**Ground and air.** One yellow for both, ground `#e58a10`, `back` from `#f6a81f` to `#ffc240`, `fog` 0.11 from 12 m, so that there is no horizon. No scenery. Clouds only where the picture is kilometres high, at their true height.

**The scale.** Darker lines run away over the ground, with their distance painted at the end: millimetres, centimetres, metres, kilometres. Every power of ten has its own group that fades in and out.

**Light.** Low sun from the left and a little behind, `power` 3.1, `fill` 0.58. Long shadows to the right, towards the next thing.

**Things.** One strong colour each, far from yellow: red, slate blue, deep green, graphite. 10 to 170 shapes. Something that would lie in nature may stand, if it is clear that it was put there: the whale stands on its tail.

**Camera.** `far` 11, `up` 9, `fov` 29. The new thing is 55 to 60 per cent of the picture high, right of the middle, the last one small to its left. A pull takes 0.7 s, fast in the middle, then 0.6 s of rest.

**Lettering.** One size at the top left in Reel Poster, 250 px, that counts along with the pull. Below it the name in Reel Text 700, 54 px. What was large keeps a 40 px label with a line.

**The turn.** The last thing arrives differently: it falls, rolls in, or has been there all the time.

**Money** becomes piles of real notes: 100 notes are about 1 cm.

**Joins.** Cuts, at the scale where the last scene ended.

**Mistakes.** Two things in a wrong ratio. A pull without a rest. Yellow or white things. Everything in a row at one size.
