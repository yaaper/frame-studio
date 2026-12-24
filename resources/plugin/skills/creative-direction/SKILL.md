---
name: creative-direction
description: Fixing the palette, cast, environment and composition so every scene belongs to the same film. Load when writing creative-direction.json or changing the overall look.
---
# Creative direction

Decide once, then obey it in every scene.

**Palette.** Four to six colours, named by job: `ground`, `ink`, `mid`, `light`, `accent`. One accent, and it means something (the umbrella, the lit window, the deadline). It appears on that thing and nowhere else. Write exact hex values and use only those, plus tints of them for depth.

**Cast.** One entry per person, keyed by a short lowercase id. Tell people apart by outline first: build, height, hat, coat. If two characters would match with their colours removed, change one. The same id is reused when the person ages; add a second entry such as `girl-grown` that keeps one visible trait.

**Composition for a phone.**
- One subject. It fills at least a third of the frame height in most scenes.
- Vary shot size: a wide, then a close detail, then a medium. Two neighbouring scenes never share the same framing.
- Vertical frames reward height: tall doors, rain, stairs, a small figure under a large sky.
- Leave one large quiet area in every frame. Fill at most two thirds.
- Keep faces and lettering inside 9% to 69% of the height, and 7% from the sides.
- Overlap things. A foreground shape crossing the frame edge gives depth for free.

**Type.** One family, the look's own. At most two sizes per scene. Smallest readable size is 44 px.

`creative-direction.json` fields: `title`, `logline`, `format`, `tone`, `palette` (object of names to hex), `cast` (object of ids to kit cast fields), `environment`, `motion`, `sound`, and `hook`, which every film must have (see reel:hook).
