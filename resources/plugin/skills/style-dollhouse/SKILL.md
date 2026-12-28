---
name: style-dollhouse
description: The Dollhouse look. A tall house with its front swung open, several rooms at once, each with its own wallpaper, light and small life, and a camera that travels between them. Load for any project whose style is dollhouse.
---
# Dollhouse

**What it is.** The front is open and we see what everybody does at the same moment. They cannot see each other. That is where the story comes from. Read `reference/model.md` before the first scene.

**One house for the film.** Two full floors and an attic, 4.6 m wide, 2.3 m deep, rooms 2.2 m high, about 7 m to the ridge. Three to five rooms. Build it once as a function with the same numbers in every scene. White wood runs in front of every wall and floor. The two halves of the front hang open at the sides.

**Rooms.** Each has one wallpaper with a small pattern (dots, stripes, tiles) in its own colour: yellow kitchen, mint bathroom, coral bedroom. Six to ten things in it, the largest at the back. One thing in the whole house breaks the pattern, such as a red chair. That one is the story.

**Light.** Day: `light: 'day'`, blue sky, a lawn. Every room has a lamp of its own that points down, `reach` about 3, so that it stays in its room. A room nobody talks about is dark wood without a lamp. Switching its light on is the event.

**People.** `body: 'clay'` with `stuff: 'paint'`: painted dolls with large eyes, adults 1.5 to 1.65 `tall`, children 1.0 to 1.15. Each has one small action that repeats: brushing, jumping, swinging legs. Whoever matters stops doing it. For a dress use the `skirt` function in the example. Set the first pose directly on `state`, so that the first frame is right.

**Camera.** From the front, `turn` under 8 degrees, `up` 1 to 6, at a table 15 to 20. `fov` 30. The whole house from 20 m, a room from 6 to 9 m. It travels up, down or sideways through the walls in about 1.5 seconds and rests in each room for at least one.

**Hold.** `s.step(12)`.

**Story shape.** Show the house and count. Go to the detail that does not add up. Travel to the room that explains it.

**Joins.** Cuts between rooms at the same size, or one travel.

**Mistakes.** All rooms busy at the same time. Lamps that burn out a face: keep 0.8 m away and `power` near 2. Furniture in front of hands. Evening so dark that it looks like a crime scene.
