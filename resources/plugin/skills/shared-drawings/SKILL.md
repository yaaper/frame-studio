---
name: shared-drawings
description: Drawings that several scenes of a film share, such as a prop, a room or a person drawn in parts. Load before drawing the first scene that shows one, and before changing a file in parts/.
---
# Shared drawings

A thing that is seen twice is drawn once. It lies in `parts/<id>.svg`, and every scene asks for it by name. So the suitcase in the last scene is the suitcase of the first one, down to the scratch.

**What to share.** A prop the story turns on. A room the film comes back to. A person drawn in parts. Not a cloud, not a thing that is seen once.

## Drawing one

- One `<svg>` with a `viewBox` that fits the thing, no background. Only shapes: no image, script, style, text, filter or link.
- One `<g id="…">` for every part that moves, opens, breaks or is taken away: `lid`, `handle`, `lock`. Draw what is behind it too, so that nothing is missing when it is gone.
- In the technique and the palette of the look: a chalk film gets chalk lines, a paper film flat pieces.
- A room has one group for each distance, back to front, with `data-depth` (wall 0.3, furniture 0.7, near edge 1.3), a `viewBox` of the film's size, and 200 px more on every side than the frame shows.
- 5 to 40 shapes. At most 30 KB.

## Using one

```js
const bag = s.place('.things', 'suitcase', { x: 640, y: 1500, width: 420 })
bag.turn('lid', -70, { pin: 'bottom left', at: s.said('opened'), dur: 0.35 })
her.reach('R', ...bag.at('handle'), { at: 0.8 })
```

- `x, y` is where its foot stands. `from: 'middle' | 'corner' | 'top'` changes that. Also `height`, `facing: -1`, `turn`, `name` (a second copy needs its own), `without: ['ticket']`, `only: ['lamp']`, `colors: { '#2b493d': '#7a2f2a' }`.
- `on: { case: [540, 1060], bow: [540, 843] }` instead of a place and a size: these two parts lie exactly on these two points. With one part it is only moved there. Use it for close-ups and for things in a hand.
- It gives back `at('part')`, a point in the picture for a hand or a look, `turn(part, degrees, { pin, at, dur })`, `shift(part, { x, y }, { at, dur })`, `show(part, false, { at })`, `part(id)` and `node` for the timeline.
- Its state belongs to the scene. If the last scene ended with the lid open, this one starts with the lid open: `turn` it at 0 with `dur: 0.01`.
- Animate the whole with `s.tl.to(bag.node, …)`. Never copy its shapes into a scene.

## A person drawn in parts

`s.figure('.people', 'clerk', { look: 'drawn', x: 420, y: 1560, height: 980 })` gives the drawing `clerk` a skeleton. It stands as it was drawn, and then does what kit figures do: `pose`, `walk`, `reach`, `letGo`, `hold`, `face`, `mood`, `brow`, `talk`, `emote`. Limbs bend at the elbow and the knee.

- Better in the cast: `"clerk": { "look": "drawn", "drawing": "clerk", "height": 980 }`. Then every scene has the same person.
- They are seen nearly from the front. `L` is the arm on the side they look to: use it for what is in front of them. `R` reaches across the chest.
- Good at standing, talking, reaching, giving, walking, leaning. They cannot sit in side view: let them sit behind a table, seen from the waist up.
- What they hold in the drawing has a part of its own (`held-ticket`). Leave it out with `without: ['held-ticket']` in scenes where it is not in the hand.
- `colors` changes clothes. `lookX`, `lookY` move the eyes.
- Use them in looks with outlines and flat colour, and in paper films. Chalk, pencil, stick people, silhouettes and ink keep the figures of their look.

If you write such a drawing yourself: groups `head` (in it `hair`, `eyes`, `eyebrow-left`, `eyebrow-right`, `mouth`), `body`, `arm-left`, `arm-right`, `leg-left`, `leg-right`, `shoe-left`, `shoe-right`. Arms a little away from the body, each limb with a round end that goes on under the clothes.
