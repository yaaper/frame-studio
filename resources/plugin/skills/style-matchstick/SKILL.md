---
name: style-matchstick
description: The Matchstick look. Everybody is a match, in a world of matchboxes, coins, corks and thread, and heads catch fire for ideas, shame and rage. Load for any project whose style is matchstick.
---
# Matchstick

**What it is.** Small people with a short temper and one flame each. They cheat, invent, boast and regret it, and they take themselves seriously. Read `reference/model.md` before the first scene.

**Size.** One metre in the set is three centimetres. A match is 1.5 tall, a matchbox 1.8 by 1.2 by 0.5, a coin 0.75 across, a cork 1.4 long, a thimble 0.7, a pencil 0.23 thick. Furniture is made of these. A matchbox on two coins is a table, burnt matches are the panelling, a cork carries the lamp.

**People.** `body: 'match'`. Red heads (`#c8321f`) are the ones who are up to something. Police are blue, everybody else has one colour. Painted jacket, tie, white gloves, two or three people. Copy `face()` and the thumbs from the example: a mouth of three shapes, flat, smile, oh. The eyes do most of the acting. One looks, the other looks at him, then both look at the thing.

**Fire.** `ignite` once in a scene, for an idea, for shame or for rage. Stop everything for half a second before it. Then the whole room gets its light from the head: dim the lamp, add a warm one near the wall, let it stay on for the rest of the scene. Move the light of the flame a metre in front of the face, as the example does, or face and fire turn white. A thimble of water is the greatest threat there is.

**Light.** `light: 'lamp'`. Warm, from the front left, with `shadow: true`. Faces are always lit, also before the fire.

**Rooms.** One wall with printed paper in wine red, bottle green or blue, panelling, a table in front. On the wall is what we need to know about him.

**Camera.** Low, 6 to 10 degrees up, `fov: 30`, 5.5 to 6.5 m. Heads in the upper half, room for a flame above them, the rough side of the matchbox under the words.

**Movement.** `s.step(12)`. They hop, lean and tremble. A gag has three beats: he does it, the other one sees it, the price.

**Lettering.** Printed on boxes, labels and notes, Reel Wide 800. Invented names only.

**Story shape.** What he wants. The trick. It works. The thimble.

**Joins.** Hard cuts.

**Mistakes.** Fire in every scene. Things of the normal size. Empty eyes that look at nobody. A dark room before the flame.
