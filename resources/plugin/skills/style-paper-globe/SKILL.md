---
name: style-paper-globe
description: The Paper globe look. A globe of printed paper on a sunny desk, turned by hand, with pins, paper flags and one coloured thread. Load for any project whose style is paper-globe.
---
# Paper globe

**What it is.** Somebody shows it to you on the globe that stands on the desk. A finger turns the world, a pin goes in, a thread is pulled tight to the next place. Read `reference/model.md` and the skill reel:maps before the first scene.

**The globe** is `m.earth({ in: tilt, r: 1 })` in a group that leans 18 degrees, on a brass pin and a turned wooden foot. Real coasts, no borders. In `over` paint what makes it paper: twelve strips with pale seams, thin lines of latitude, a dashed equator, one compass rose where there is only water.

**The desk.** Late morning, `light: 'day'`, sun `power` 1.8, `fill` 0.34. More bleaches the paper. The panes of a window lie on a plain wall. Two or three things of the story in front: a reel, scissors, a cup, a ticket.

**Colour.** Cornflower sea, straw land, rust coast, rose wall. One strong colour for the thread, the pins and what travels: red. Nothing else is red.

**The thread** is `e.thread({ places, times, high: 0.012 })`. It lies tight, so it takes the shortest way, and `e.km` gives its length. That is less than a ship sails: say "at least", or say what you counted. Three to five places.

**What travels** rides at `thread.at()` and changes on the way: cotton, yarn, shirt. One solid thing, 0.2 to 0.3 wide.

**Pins.** A flag of card with one word in Reel Text 700, 0.17 high, turned so that it can be read when its place is in front. A flag comes when the thread arrives. Two flags side by side point away from each other.

**The hand** pushes, low on the right, below the flags. While it touches, it goes exactly as far as the paper. Then it lets go and the globe runs on. Bring a place to the front with `e.turnTo(place, angle)`. Add 360 to keep turning the same way.

**Camera.** `fov` 30, `far` 7.6, `up` 17, the whole globe in the picture. Focus on its front: `focus` is `far` minus 0.9. One push in to `far` 5 for the last two pins.

**Hold.** `s.step(12)`.

**Story shape.** Something ordinary. Where it began. How far it went. Back to the hand that holds it.

**Joins.** Cuts, always at the same desk.

**Mistakes.** Stars, black, or a glowing edge: that is Deep space. A globe that spins by itself. Routes nobody can support. Thread in three colours.
