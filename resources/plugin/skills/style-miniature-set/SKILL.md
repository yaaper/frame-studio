---
name: style-miniature-set
description: The Miniature set look. A lit model of a room, seen from above with two walls removed, small jointed people and a travelling camera. Load for any project whose style is miniature-set.
---
# Miniature set

**What it is.** Somebody built the place where it happened as a model, switched on one lamp, and looks in. We see where everybody stood. Read `reference/model.md` before the first scene.

**One set for the film.** A story has one or two places. Build the room once as a function at the top of each scene with the same numbers, so that a chair stays where it was. The story moves through it, the furniture does not.

**The room.** `m.room` with `open: ['front', 'right']`, 3 to 4.5 m wide, 2.6 m high. Walls in one deep colour (green, blue-grey, wine), warm wood floor, pale trim. Eight to fourteen things in it, each with a reason. The thing that matters stands free and faces the camera.

**Light tells the story.** Start with `light: 'lamp'`. One lamp in the room is on, the rest is dusk. New light is an event: a safe that shines, a door that opens to a lit hall, a torch. Only one lamp has `shadow: true`: the one whose shadow we should see.

**People.** `m.person(id, …)`, two or three at most. They walk, turn, reach (`reach('R', thing)`), hold and look. Their faces are small, so the body acts: a step back, a bent knee, arms that fly up. Turn them so that we see what the hands do.

**Camera.** It looks down 20 to 30 degrees, `fov` 28 to 32, 9 to 12 m away, and travels in one slow move per beat. Closer (5 to 7 m) for a hand on a lock. `blur: 0.5`, with the focus on the thing that counts. Keep the lower quarter of the picture floor or dark.

**Hold.** `s.step(12)`: figures move by hand, the camera glides.

**Story shape.** Begin with somebody doing the thing. Say where the mistake was. Evidence stays visible: an open drawer, a second cup.

**Joins.** Cuts. `dip` when time passes.

**Mistakes.** A room so dark that nobody sees who is in it: the subject is always lit. Furniture between the camera and the hands. An empty floor in the middle. Floating things: everything stands on something.
