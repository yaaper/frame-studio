---
name: style-flat-people
description: The Flat people look. Editorial illustration in flat colour, with large bodies, small heads, one loud pattern and slanted rooms, for stories about how we live. Load for any project whose style is flat-people.
---
# Flat people

**What it is.** Ordinary moments between ordinary people, drawn with scissors in mind. The body tells the story, the face adds one line to it.

**People.** Copy `folk` from the example. `folk('.people', 'mia', { x, y, h, facing, skin, hair, top, legs, shoes, pose })`, 1000 to 1250 px tall for two, 700 for a group. `y` is the ground. `pose` takes stand, phone, back, sit, slump, point, call, hips, open, or numbers in parts of the height. `reach` puts a hand on a point, `hold` puts a thing in it, `walk` and `talk` do what they say. `look` from -1 to 1 turns the head, 0 looks at us. `hair` bob, long, crop, quiff, bun, curls. `hat` beanie. `extras` beard, glasses, earring, phones.

**Weight.** Nobody stands straight. They lean on walls, sink into chairs, push a hip out, carry their shoulders. Change `lean`, `hunch` and the feet before you change the face.

**Clothes.** One person has a pattern: `check`, `stripe`, `pin`, `dot`, `tooth`. It lies flat and does not bend with the cloth. Everybody else is one colour with one fold. Large coats, wide trousers, heavy shoes.

**Faces.** Eyes are dots. Lids down means reading or shame, brows up means surprise. Show one change of face in a scene, at the turn.

**Colour.** Five: indigo `#20183c`, vermilion `#f2502f`, rose `#f7b9b2`, cream `#ffefd8`, green `#2f7d6b`, and the skins. Another film may take five others. Shadows are the same colour printed over with one thin ink, `shade` does that. No gradients, no outlines, no textures.

**Rooms.** Two walls and a floor with one corner that is not in the middle. Every edge runs at a slant. Three or four things in it, one of them very large: a number, a lamp, a window, a table.

**Light** is a hard shape. For darkness lay one violet sheet with `mix-blend-mode: multiply` over everything and cut a hole into it. It switches from one frame to the next.

**Camera.** Slow push, 1 to 1.06, then once to about 1.25 at the turn.

**Movement.** Long stillness with one small habit, a foot, a thumb. Then one fast move of the whole body, 0.2 s, and a slow one after it.

**Lettering.** Reel Wide 900 on a thing in the room, slanted like its wall. One word or number.

**Story shape.** What we all do. The day it does not work. What we see then.

**Joins.** Cuts. `wipe-left` for another place.

**Mistakes.** Smiling office people with laptops. Heads larger than a tenth of the body. Two patterns in one picture. Hands under the captions. People side by side without a slant between them.
