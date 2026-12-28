---
name: style-poster-portrait
description: The Poster portrait look. A monumental face in four flat inks with rays, blocks and huge lettering, printed again in other colours when the story turns. Load for any project whose style is poster-portrait.
---
# Poster portrait

**What it is.** Every scene could hang on a wall. A face, one word, one shape, four inks. Read `reference/model.md` before the first scene.

**The face** is `m.head`, described in "A face from close up", in a canvas with `world: { flat: [dark, …, light], margin: 0, hard: 1.35 }` and a clear ground. Clothes and hair darker than the skin, `fabric: 'plain'`, or the flat colours break up. Light from the upper left, `power` 2.9, `fill` 0.5: the shadow side becomes one large shape. All faces are invented.

**Cropped boldly.** At the turn the face fills the picture from edge to edge, hair and shoulders cut off, `fov` 12 at `far` 17. Before that it may be small and under pressure. The change of size is the drama, and it takes 0.12 seconds.

**Two printings.** Four inks before the turn, four others after it, from dark to light in the same order. Set `m.world.flat` in `m.each`, and change everything in one frame. In the example petrol, sage and pale green become aubergine `#3b0f33`, vermilion `#e8442c`, orange `#ffb02e` and cream `#ffe9cc`. One extra ink for one object: the record is `#14787c`. Not red, blue and cream: that is somebody else's poster.

**Shapes.** Rays, a disc, a block, a slanted field. One of them is a thing from the story, and it is made from the lettering or takes its place: the O of NO becomes a record.

**Lettering.** Reel Poster, one or two words, cut to the full width: 1000 px wide, 300 px high or more. In front of the neck, never over eyes or mouth. Orders and voices of others stand in dark blocks of 158 px. The words have weight: they fall, lie on somebody, fly off.

**Movement.** Smooth, hard starts, long holds. A pulse on the beat of the music, 0.6 seconds in the example.

**Camera.** Only the jump at the turn and a slow drift.

**Joins.** Cuts, always together with new colours.

**No politics.** No raised fists, flags, slogans or leaders. It is about one person and one decision.

**Mistakes.** Gradients. Five words at once. Text over the face. A face that looks at nobody. The hot colours from the start.
