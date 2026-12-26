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
- `person`: one for each main character, alone, whole from the hat to the shoes even if the film never shows the legs, arms a little away from the body, in the clothes of most scenes. What they hold in one scene only does not belong in the picture. `thing`: a prop the story turns on. `place`: a setting that is used more than once. `moment`: the hook, or the one frame the film is remembered for.
- Every prompt stands alone. The program knows nothing about the film and does not see the other pictures: say who or what, age, build, clothes, light, colours as hex values from your palette.
- Describe the drawing style of this film's look in one sentence, the same sentence in every prompt.
- No lettering, no brands, no living person's likeness, no other artist's or studio's name.
- A film that is only type needs none: `{ "pictures": [] }`.

## Drawing from them

Read each picture before the first scene that uses it. Take over what a picture does better than words: the silhouette, the proportions, where the light comes from, how things overlap, which few details make it this thing and no other.

- **The look wins.** Redraw in the technique of this film. A chalk film stays chalk, a stick figure stays a stick figure and takes over only hat, hair, height and posture.
- **Shapes.** People and things may also have a drawing in parts, `parts/<id>.svg`. It is a shared drawing, load reel:shared-drawings. Use it with `s.place`, and people with `look: 'drawn'`, wherever the look has outlines and flat colour or cut paper. Never paste its shapes into a scene.
- Before the first scene, look at each drawing you will use. Repair it in place only if a part is missing that has to move. Do not draw it again: other colours come with `colors`, parts that are not needed go with `without`.
- **In every other look**, people are kit figures. Set their cast fields after the picture, so the same person is there in every scene.
- A `moment` is for composition and light. Who somebody is comes from the `person` picture.
- When a picture and the story disagree, the story is right.
