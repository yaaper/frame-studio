---
name: style-data-skyline
description: The Data skyline look. Numbers as the towers of a city by the water at dusk, true in height, with windows that can be counted. Load for any project whose style is data-skyline.
---
# Data skyline

**What it is.** A quay at sunset with one plot for each value. When a number is spoken, its tower goes up. The outlier makes the camera back away. Read `reference/model.md` before the first scene.

**True heights.** One scale for the whole film, written at the top of the scene: `const PER = 7 / 920` makes 920 mm seven units tall. A floor is a round amount (20 mm), a window a quarter of it, a bright belt every fifth floor. The height is the exact value, not the rounded one. All towers have the same width and depth. No masts, no spires, no other buildings: whatever stands up in this town is a number. Far away there are only hills. Take the values from a primary source.

**Small values stay small.** A plot with a thin line of light says that its value was nearly nothing.

**The set.** Quay 0.36 high, plots 0.5 apart, towers 0.36 wide, a letter or a year on the quay wall below each. Six to fourteen towers.

**Water.** `world.wet: 1`, and over it a sheet of small waves with streaks painted half clear, so that the towers hang in it upside down. The sky is a painted card at z = -14 without `wide`: then it is mirrored too.

**Light and colour.** Low sun from the left, sky from indigo to orange. Amber windows for the ordinary, aqua for the values the story is about. Two groups, never more.

**Growing.** Body with `sy`, facades with `upto`, one number between 0 and 1 for both. Small ones 0.3 seconds, the outlier 1.3 with `power2.inOut`.

**Camera.** `fov` 30, close to the water, `up` between 3 and -3. It starts near the small values, 9 to 10 units away, and backs off to 22 while the outlier is still rising. `turn` below 18, or the comparison suffers.

**People.** One small person with one strong colour, in a boat or on the quay, who reacts.

**Lettering.** Reel Wide 800, `font-stretch` 80%, 132 px, white, in the free sky beside the roof. It counts with the tower. One number at a time, with its unit.

**Story shape.** The small ones, longer than comfortable. The first tall one. The outlier.

**Joins.** Cuts in the same light, or the same quay with other numbers.

**Mistakes.** Decoration that looks like a value. A scale that starts above zero. Two scales in one film. The top of the outlier outside the picture at the end.
