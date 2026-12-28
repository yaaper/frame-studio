---
name: style-flyover
description: The Flyover look. Low flight over real coasts in evening sun, with one track that draws itself across the water and shows how far it really was. Load for any project whose style is flyover.
---
# Flyover

**What it is.** We fly beside somebody who crosses something. Low at first, so that it is large. Then high, so that we see the whole way. Read `reference/model.md` and the skill reel:maps before the first scene.

**The coast** is `m.relief({ show: [places], across: km, w: 14, d: 14, points: 300, high: 0.17 })`, two to three times as wide as the crossing, so that no edge shows. Write the country: `'Dover, United Kingdom'`. The height only tells land from water: no mountains, no valleys. Paint fields in `over`, only where there is land. One landmark for each side, five or six shapes.

**The water.** A second sheet of small waves with `clear: 0.5` and `rough: 0.16` lies on the sea and catches the sun.

**Light.** Low sun from the side, 15 degrees high, warm, against a cool sky. Shadows as long as the things. White surf, haze where the land ends (`fog` 0.085). Move `fogFrom` back when the camera climbs, or the map goes pale.

**Colour.** Teal water, olive and straw land, white cliffs. The track and its person are red, the straight way is white. Nothing else is red but small roofs.

**True ways.** The bends come from what the sources say about tide, wind or road, and the length you draw is the length they give: measure it. Where nobody wrote down the way, let the voice say so. The straight way is the narrowest crossing or `sea.km(a, b)`: say which.

**The person** is as large as a town, on purpose: 0.25 long, one clear movement. Boats keep beside or behind, never in front. When the camera climbs, he grows by half.

**Camera.** `fov` 40. Low: `far` 2.4 to 3.1, `up` 15 to 22, looking back to where he started. Then one climb of 2.5 seconds to `far` 9.6, `up` 52. Smooth, without `s.step`.

**Lettering.** Reel Wide 700, white, 46 px, two names. One number that counts with the track, on a red plate, and one white number to compare it with.

**Clouds** are cotton, few, at the edge, with a shadow on the ground.

**Story shape.** How far it looks. What pushed back. How far it was.

**Joins.** Cuts. `dip` for a night.

**Mistakes.** Flying for its own sake. A track over land. Speed that blurs the coast. Closer than 60 km across: coasts become coarse.
