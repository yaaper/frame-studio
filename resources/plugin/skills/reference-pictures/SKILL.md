---
name: reference-pictures
description: Asking for reference pictures and drawing from them. Load when writing pictures.json, and before drawing scenes of a film that has pictures.
---
# Reference pictures

A picture program draws a few pictures before the scenes. You look at them while you draw. The film itself stays code: no scene shows, links or embeds a picture.

## Asking for them

Write `pictures.json`:

```json
{ "pictures": [
  { "id": "clerk", "kind": "person", "name": "The night clerk", "scenes": ["scene-001", "scene-004"],
    "prompt": "A luggage clerk of about fifty, thin, tired kind eyes, grey moustache. Dark green uniform with brass buttons, flat cap. Bold dark outline, flat colours, one shadow tone." }
] }
```

- Three to six pictures. Each has to answer a question that you could not answer well from memory.
- `person`: one for each main character, alone. `thing`: a prop the story turns on. `place`: a setting that is used more than once. `moment`: the hook, or the one frame the film is remembered for.
- Every prompt stands alone. The program knows nothing about the film and does not see the other pictures: say who or what, age, build, clothes, light, colours as hex values from your palette.
- Describe the drawing style of this film's look in one sentence, the same sentence in every prompt.
- No lettering, no brands, no living person's likeness, no other artist's or studio's name.
- A film that is only type needs none: `{ "pictures": [] }`.

## Drawing from them

Read each picture before the first scene that uses it. Take over what a picture does better than words: the silhouette, the proportions, where the light comes from, how things overlap, which few details make it this thing and no other.

- **The look wins.** Redraw in the technique of this film. A chalk film stays chalk, a stick figure stays a stick figure and takes over only hat, hair, height and posture.
- **People who walk, sit and act** are kit figures. Set their cast fields after the picture, so the same person is there in every scene.
- **Shapes.** Some pictures also have a drawing, `pictures/<id>.svg`, with a group for each part. It is yours to use: copy the groups you need into the scene's SVG, place them with a `transform` on a group around them, recolour them to the palette, and move them with `s.tl`. Turn a limb around its joint with `origin: 'x y'`. Best for close-ups, props and people who stand and only move an arm or the head.
- Ids are private to each scene. Copy only what the frame shows, and leave out what nobody can see at that size.
- A `moment` is for composition and light. Who somebody is comes from the `person` picture.
- When a picture and the story disagree, the story is right.
