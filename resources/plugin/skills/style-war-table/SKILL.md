---
name: style-war-table
description: The War table look. A real map on a table under a swaying lamp, with carved wooden pieces that are pushed across it. Load for any project whose style is war-table.
---
# War table

**What it is.** Someone who was there explains it on the map, at night, with whatever pieces lie on the table. Read `reference/model.md` and the skill reel:maps before the first scene.

**The map is true.** `m.atlas({ show: [places], w: 2.7, d: 3.3 })` prints real coasts. Places come from `map.at(place)`, sizes from `map.size(km)`, distances from `map.km(a, b)`. No borders: many are disputed. Where the way is not known for sure, let the voice say so.

**The table.** `light: 'lamp'`, dark planks, one lamp with `aim` and `shadow: true` that sways a little. At the edge of the sheet two or three things of the period: a cup, a compass, papers.

**Pieces.** Carved and painted, simple, 6 to 20 cm: blocks with a small flag for an army, a ship with one sail, a house for a town, white-tipped cones for mountains, one piece that nobody forgets (an elephant, a wooden horse, a red coin). One colour for each side, the same all film. Not more than twelve on the table.

**What happens is pushed.** Pieces slide, are turned, are taken away, fall over. Mark the knock of wood with `s.hit`. A way is an `m.arrow` that grows, with the piece at its head. Mountains rise when the voice reaches them.

**Camera.** From above first (50 to 60 degrees) so that we know where we are. Then low along the way (30 to 40), close to the piece. One map view and one close view in a scene.

**Names.** Reel Serif on the map with `m.pin`, 48 to 58 px, two or three. They go when the camera goes down.

**Hold.** `s.step(12)`.

**Story shape.** What did they want, what stood in the way, the way nobody expected, what it cost.

**Joins.** Cuts. The same table through the film.

**Mistakes.** A map with nothing on it that moves. Pieces so large that they hide the place. Arrows in five directions. Numbers of soldiers without a source.
