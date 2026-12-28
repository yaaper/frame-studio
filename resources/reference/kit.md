# Scene kit

`RM.scene(id, (s) => { … })` gives you:

| | |
|---|---|
| `s.tl` | The timeline, described below |
| `s.D` | Scene length in seconds |
| `s.W`, `s.H` | Frame size |
| `s.$(q)`, `s.$$(q)` | Query inside this scene |
| `s.rand()`, `s.rnd(a,b)` | Seeded randomness. Same result every render |
| `s.svg(tag, attrs, parent)` | Make an SVG node |
| `s.said('ticket', { nth, or })` | The second at which the voice says that word, or those words in a row. `nth: 2` for the second time. `or` is used when nobody says it |
| `s.hit('cup lands', t)` | Marks a moment that can be heard, and gives `t` back. The sound of the film is built for these moments |
| `s.check('hand on the lock', t)` | Marks a moment that has to be right, for the review, and gives `t` back |
| `s.place(parent, 'suitcase', { x, y, width })` | Puts a shared drawing from `parts/` into the scene, see reel:shared-drawings |
| `s.loud(t)` | How loud the voice is, 0 to 1. Nothing when there is no voice |
| `s.onFrame((t) => …)` | Runs for every frame with scene time. Draw from `t` alone, never from the last frame |
| `s.onLate((t) => …)` | The same, but after everything else and after a 3D set is drawn. For a canvas that paints over the picture of another one |

## Timeline

`tl.fromTo('.sun', { y: 80, opacity: 0 }, { y: 0, opacity: 1, duration: 1, ease: 'power3.out' }, 0.4)`

- `tl.to(target, vars, at)`, `tl.from`, `tl.fromTo(target, from, to, at)`, `tl.set(target, vars, at)`. Always give `at`, in seconds.
- Targets: a selector in this scene, a node, a list, or a plain object of numbers.
- Move with `x`, `y`, `xPercent`, `yPercent`, `rotation`, `scale`, `scaleX`, `scaleY`, `skewX`. Things turn and scale around their own centre. Change that with `origin: '50% 100%'`, or in SVG units with `origin: '540 960'`.
- Any CSS property works in camelCase: `opacity`, `clipPath`, `filter`, `color`, `backgroundColor`, `fill`, `stroke`, `strokeDashoffset`, `letterSpacing`, `fontStretch`, `fontWeight`. Use the same units on both ends.
- `attr: { d: '…', cx: 40 }` for SVG attributes. Two paths morph when their commands match.
- `textContent` counts between numbers, or swaps text with `set`.
- `duration`, `delay`, `ease`, `stagger: 0.05` or `{ each, from: 'end' | 'center' | 'random' }`, `repeat`, `repeatDelay`, `yoyo`. Any value can be a function `(i) => …`.
- There are no callbacks. Use `s.onFrame` when something must be worked out per frame.

## Figures

`const girl = s.figure('.people', 'girl', { x: 300, y: 1500, pose: 'stand', facing: 1 })`

The parent is an SVG `<g>`. `girl` is looked up in `cast` in `creative-direction.json`, so the same person looks the same in every scene. `x, y` is where the feet touch the ground. Feet stay grounded in every pose.

Cast fields: `build` adult | child | elder, `height` in px (500 to 760 fills a frame well, 250 to 400 for distance), `look` ink | solid (toon, stick, pencil and chalk are described under Cartoon people, comic under Scrapbook, drawn for people from `parts/` in reel:shared-drawings), `color`, `paper` (face fill for ink), `accent`, `hair` none | tuft | bob | bun | long | cap | hat | beanie | hood, `outfit` none | coat | dress | shirt, `extras` any of beard, glasses, scarf, backpack, `stroke` (ink line width), `rim` { color, dx, dy } for a lit edge on solid figures.

Second and later copies of the same person need `{ name: 'girl-2' }`.

- `fig.pose('reach', { at, dur, ease })`. Names: stand, relaxed, wave, reach, offer, carry, slump, lookUp, lookBack, think, cheer, point, kneel, sit, sitSlump, fall, crouch.
- `fig.pose({ head: -12, armR: [70, 30], lean: 8, mood: 0.6 }, { at, dur })`. Only the parts you name move. Angles are degrees. Limbs: 0 hangs down, positive swings forward. `armR: [shoulder, elbow]`, `legR: [hip, knee]`. `head` positive looks down. `lift` raises the whole body in px. `mood` runs from -1 (distress) to 1 (joy). `lookX`, `lookY` move the eyes. `alpha` fades.
- `fig.walk({ to: 700, at, dur })`, or `run: true`. Steps match the distance, so feet do not slide. A comfortable walk covers about 0.45 of the figure's height per second. Give it time.
- `fig.face(-1, { at, dur })` turns around. `fig.mood(v, { at })`.
- `fig.reach('R', x, y, { at, dur })` puts the hand exactly on a point of the drawing and keeps it there while the body moves. A second `reach` carries it on, `fig.letGo('R', { at, dur })` gives the arm back to the pose. Use it for everything that is touched: a cup, a door, another hand. If the point is further away than the arm is long, let the person lean or step closer first.
- `fig.hold('R', node, { angle, dx, dy, upright })` puts an SVG group in a hand. Draw it with the grip at 0,0.
- Sitting: `sit` puts the hips about 0.235 of the height above the ground. Draw the seat there.

R is the near arm and leg, L the far one.

## Camera and depth

Give SVG groups or HTML layers `data-depth`. 0 never moves, 1 moves fully, above 1 is foreground.
`s.camera({ zoom: 1.15, x: 40, y: 80 }, { at, dur, ease })`. `x, y` pan toward that offset, in px of the unzoomed picture. `shake: 6` for impact, back to 0 after.
Oversize layers by 200 px on each side so edges never show.

## Text

- `s.words('.title', { at, by: 'words' | 'chars', from: 'rise' | 'drop' | 'slam' | 'blur' | 'pop' | 'type' | 'swing' | 'squash', each: 0.07, dur, out: 'up' | 'down' | 'fade' | 'blur', outAt })`
- `s.split(el, 'words' | 'chars')` returns spans to animate yourself.
- `s.fit('.big', 940)` sizes one line of text to a width in px.
- Reel Wide: animate `fontStretch` '62%' to '125%', and `fontWeight`.

Use either `words` or `split` on an element, once.

## Drawing and air

- `s.draw('.line', { at, dur, each })` draws stroked paths on.
- `s.boil('.group', { scale: 4 })` gives static ink art a hand-inked wobble. One small group per scene.
- `s.rain(canvas, { count, color: '29,31,30', alpha, wind, speed, size })`, `s.snow(…)`, `s.dust(…)`. The canvas is `<canvas class="wx rain">`.
- `s.canvas(canvas, (g, t, w, h) => …)` for your own drawing.
- `s.flicker('.lamp', { at, dur, low })`.
- `s.util.jit(a, b)` stable noise from -1 to 1. Also `lerp`, `clamp`, `smooth`.

- `s.step(12)` holds every drawing in the scene for 1/12 s, so it moves like drawings on paper. `s.camera` still moves smoothly. Call it once, first. A camera of your own, a plain object moved on the timeline, stays smooth with `s.glide.push(cam)`.

## Cartoon people

Looks `toon` (thick outline, colour, for sets), `stick` (bold marker), `pencil` and `chalk` share one body and take more cast fields:

- `hair` none | short | side | tuft | bob | long | bun | ponytail | curly. `hat` none | tophat | fedora | cap | flatcap | bonnet | helmet | hardhat | crown | beanie | chef | pilot | straw | hood.
- `outfit` shirt | stripes | suit | uniform | apron | overalls | coat | labcoat | dress | robe | none.
- Colours: `skin`, `shirt` (the outfit's main colour), `sleeve`, `trousers`, `shoes`, `gloves`, `accent`, `hairColor`, `hatColor`.
- `extras` backpack, cape, scarf, glasses, moustache, beard, blush. `girth` 0.8 to 1.4 for thin and round people.
- More poses: wave, cheer, think, shrug, hips, scared, salute, dig, push. More pose values: `brow` (-1 angry to 1 worried), `jaw` (0 to 1, mouth open).
- `fig.talk({ at, dur })` moves the mouth, with the recorded voice if there is one. `fig.brow(v, { at })`. `fig.hop({ at, h, times })` jumps, h in px (metres in a world).
- `fig.emote('!', { at, dur, side: 1 })` beside the head. Known: ?, !, sweat, heart, spark, anger, idea, zzz, x.

Animals: `s.animal('.group', 'dog', { x, y, height, pose: 'sit', facing: 1, color, collar })`. Kinds: dog, cat, fox, wolf, horse, cow, pig, sheep, bear, lion, elephant, bird. Poses: stand, sit, lie, sniff, lookUp, lookDown, proud, sad, bark. They `walk({ to, at, dur, run })`, `face`, `pose(name, { at, dur })`, and `hold(node)` in the mouth. A bird has `fly(true, { at })` instead of poses and walking.

## World

A small set with a real camera. Units are metres. x runs left to right, y up, z away from the viewer. Everything is painted, outlined, shaded and put in the right order for you, with shadows and a soft background.

```js
const w = s.world({ time: 'sunset', ground: 'grass', hills: 'soft', camera: { from: [-1.5, 2.4, -8], look: [0, 1.4, 4], fov: 44 } })
w.house({ x: -4, z: 9, w: 5, d: 4, h: 3, color: '#d98a4a', floors: 2, shutters: '#2f6b46' })
const her = w.figure('ada', { x: -1, z: 0.6, pose: 'think' })
her.walk({ to: 0.8, at: 0.3, dur: 2 })
w.camera({ from: [0.4, 1.5, -3.6], look: [0.6, 1.2, 1] }, { at: 0, dur: 4 })
```

- `time` day | morning | sunset | golden | grey | night. `ground` grass | meadow | dry | sand | dirt | snow | concrete | cobble | stone | tile | wood | carpet | road | water | ice | lava | space | none | a colour. `hills` soft | mountains | none. `clouds` a number. `blur` 0 to 1 (0.35), `vignette` 0 to 1.
- `w.camera({ from, look, fov, focus, shake }, { at, dur, ease })`. `focus` is the distance that stays sharp, normally the look point.
- Solid things, each takes `x, z, y, color, turn`: `box({ w, h, d, texture: 'planks' | 'brick' | 'stone', marks })`, `house({ w, d, h, floors, windows, door: 'left' | 'middle' | 'right' | null, roof, roofKind: 'gable' | 'flat', shutters, chimney })`, `drum({ r, h, bands: [{ y, h, color }] })`, `cone({ r, h })`, `ball({ r, y })`, `table({ w, d, h })`, `fence({ from: [x, z], to: [x, z], pickets })`, `tent`.
- Outdoors: `tree({ size, kind: 'round' | 'pine' | 'palm' | 'bare' })`, `bush`, `rock`, `reeds`, `lamp`, `flag({ h, colors: ['#d8433a'], vertical })` (stripes top to bottom, plain red unless you say so: a country's flag must be the right one), `smoke({ x, y, z, size, color, rise, wind })` (also steam, and dust in the colour of the ground), `skyline({ z })`, `hills`, `cloud`, `cutout({ points: [[x, y], …], color })` for a flat far shape.
- On the ground: `patch({ kind, x, z, w, d })` or `patch({ kind, points: [[x, z], …] })`, `road({ x, w })`, `rails({ x })`, `sea({ z })` for water from z to the horizon.
- Indoors: `room({ x, z, w, d, h, color, panel, marks })`, with `hills: 'none'` and a `wood` or `tile` ground. Stand the camera inside the room, or just outside its open front.
- `marks` puts things on a wall of a box, house or room: `[{ on: 'front' | 'back' | 'left' | 'right', x, y, w, h, color, text }]`. x is metres from the middle of the wall, y is the height of the lower edge. Add `window: true`, `round: true` or `arch: true` for that shape, and in a room `door: true`. A text mark is a painted sign: one to three words.
- `w.figure(castId, { x, z, height, pose, facing })` and `w.animal(kind, { x, z, height, name })` give the same figures as above. `walk({ to })` and `move({ x, y, z }, { at, dur })` use metres.
- `w.stand('.ship', { x, y, z, height, facing, shadow })` places your own SVG drawing in the set. Draw it in an SVG group with its ground point at 0,0, so upward is negative y. It returns `pos`, `move`, `hop`, `face`. Inside it you may animate parts with `tl`.
- Numbers of any thing can be tweened: `tl.to(crate, { x: 2, turn: 40, duration: 1 }, 0.5)`, `tl.to(ship.pos, { tilt: 2, … }, 0)`.
- Keep the camera's path free: nothing within 0.6 m of it. A figure 1.7 tall fills the frame height from about 2.2 m away at fov 44, half of it from 4.5 m.

The world is one element called `world`. Figures, animals and things you `stand` stay separately editable.

## Drawing by hand

- `s.sheet('paper')` lays the page under the scene and its grain over it: white, paper, notebook, grid, kraft, board, slate.
- `s.sketch('.house', { tool, color, width, at, dur, each, tip })` redraws plain SVG shapes with a `pencil`, `chalk`, `marker` or `pen`. Without `at` the drawing is simply there. With `at` it is drawn in order. `tip: true` shows the tool. With `one: true` it is drawn one line after another by a hand that lifts in between: `dur` is then the time for the whole drawing, or leave it out and the hand takes the time it needs. `s.sketch(…).end` says when it is done.
- On the shapes: `fill="paper"` covers what is behind, `stroke` and `stroke-width` are kept, `data-hatch="52 13"` shades with strokes (angle, gap), `data-hatch-color`, `data-hatch-opacity`.
- Shapes are replaced when you call `sketch`, so animate their group, not the shapes.
- `s.doodle('.props', 'bulb', { x, y, size, tool, color, fill, at, dur, tip, turn, name })` places a small ready drawing, centred on x, y. Give it a `name` to make it editable. Known: arrow, curve, cross, check, ring, underline, question, bang, bulb, heart, broken, star, bolt, fire, clock, coin, cash, phone, laptop, book, door, window, house, tree, cloud, rain, sun, moon, sign, bubble, thought, brain, up, down, bars, lock, key, lens, cup, bed, desk, chair, grave, skull, crown, gift, car, globe, flag, crowd.

## Paper theatre

- `s.cut('.shelf')` turns plain SVG shapes into cut paper: uneven edges, a pale core, fibres, a shadow. On a shape or its group: flat `fill`, `data-lift` for how far it stands off the layer below (4 flat, 9 normal, 22 far). `data-plain` leaves a shape alone. Shapes are replaced when you cut them, so move their group.
- `look: "paper"` figures work with `s.figure`, with the cast fields of cartoon people. Hair: none, short, side, long, bob, bun, curly, tuft, ponytail. Hats: cap, fedora, tophat, flatcap, beanie, helmet, straw, crown, hood. Extras: beard, moustache, glasses, scarf, blush. `height` 900 to 1300 for a person seen from the knees up behind a table, 600 to 800 whole. `brow` from -1 (stern) to 1 (startled) also moves the eyelids.
- `s.glow('.light', { x, y, to, top, width, color, strength, folds })` lamp light as folded tracing paper: from the point x y down `to` px, `top` wide above and `width` wide below.
- `s.strips('.rain', { count, color, angle, speed, length, width })` paper rain on a `<canvas class="wx rain">`. Clip the canvas to a window with `clip-path:path(…)`.
- `const p = s.puppet('.stranger', { pins: { head: '312 240', 'arm-right': '420 380' } })` makes a puppet of a drawing in parts, such as a reference drawing: each part turns around its pin. `p.turn('arm-right', -35, { at, dur })`, `p.part('hat')` for the timeline.
- `s.step(12)` for the whole scene.

## Storybook paint

- `s.gouache('.hill')` turns plain SVG shapes into painted ones: brush strokes, and a shadow of small dots. On a shape or its group: `data-from` where the shadow comes from in degrees (0 right, 90 below, -90 above), `data-reach` how far it goes from 0 to 1, `data-shade` its colour. Shapes are replaced, so move their group.
- `look: "gouache"` figures work with `s.figure`, with the cast fields of cartoon people. `hair` none, short, side, bob, long, ponytail, bun, curly, tuft. `hat` none, beanie, hood, fedora, cap. `extras` scarf, beard, glasses.

## Sets with real light

`const m = s.model('.set', { light: 'lamp', camera: { … } })` builds rooms, things and people out of solid shapes, with lamps, shadows and a lens. All of it is in `reference/model.md`.

## Maps

`const map = s.atlas('.map', { show: ['Portland, Oregon', 'Seattle'], as: 'paper' })` draws the real coasts of any part of the world in the look of the film. `map.route('.way', [places], { times })` leads a line from place to place, `way.carry('.plane')` moves a drawing along it, `map.at(place)`, `map.put('.name', place)`, `map.km(a, b)`. Load reel:maps before you use it.

## Scrapbook

An evidence page that the whole film shares. Each scene owns one stop on it. A `.photo` is a print pinned there, and its SVG is a full picture of its own.

```html
<div class="frame" data-scene="scene-002">
  <svg class="page" viewBox="0 0 1080 1920">…grey notes around the print…</svg>
  <div class="photo" data-photo="desk" data-label="LUGGAGE DESK" data-entry="0.7 0.6"><svg class="art" viewBox="0 0 1080 1920">…</svg></div>
</div>
```

- `const book = s.scrapbook()` travels in along the dots, enters the first photo, lets colour spread, and at the end drains it, pulls back and travels on. The next scene starts at that spot. The first scene of a film opens on the page instead: `s.scrapbook({ start: { x, y, zoom, turn }, at: 1.6 })`, where `at` is when the camera goes in. The last scene stays.
- `data-label` is typed under the print. `data-entry="x y"` (0 to 1) is where colour starts: put it on the clue. `data-tilt` in degrees. `data-at="x y"` places further prints, in px from the stop. `data-in="1.8"` pins a print to the page at that second: use it for a second or third print, so it is not in view while the camera arrives. A print is 432 px wide on the page.
- `.page` is an SVG on the page around the stop, whose middle is 540 960. Add `data-over` to lay it over the prints.
- By hand, with `s.scrapbook({ auto: false })`: `book.move({ x, y, zoom, turn }, { at, dur })`, `book.into('desk', { at, dur })`, `book.color('desk', 1, { at, dur, from: [0.7, 0.6] })`, 0 drains, `book.out({ at, dur, x, y })`, `book.route([x, y] or 'desk', …, { at, dur, bow })` draws dots, `book.visit('desk', 'train', { at, dur })` does a whole journey. `enter: 'inside'` starts in the print, `exit: 'stay'` ends there.
- `s.ink('.art')` turns plain SVG shapes into brush drawings. Call it before you add people. On a shape: `fill`, `stroke-width` (0 or `stroke="none"` for no contour), `data-shade="#0a3438 20 -10"` a shadow plane (colour, then how far it reaches in from the right and the bottom, minus from the left and the top), `data-lit` the same for light from the left and top, `data-dots="18 90 .36"` printed dots (gap, direction they grow in, size), `data-dots-color`, `data-hatch="70 22 .6"` strokes (angle, gap, how ragged), `data-hatch-color`. `data-plain` leaves a shape alone.
- `s.portrait('.man', 'clerk', { x, y, size, facing })` a person close up, the head about 480 px tall at size 1, x y in its middle. `to({ lookX, lookY, lids, brow, mood, jaw, tilt, turn }, { at, dur })`, `glance(x, { at })`, `talk({ at, dur })`. Cast fields: `hair` none | slick | short | bob | long | bun | curly, `hat` none | fedora | cap | beanie, `outfit` suit | coat | uniform | shirt | dress, `skin`, `shirt`, `under`, `accent`, `hairColor`, `soft: true` for a softer face, `extras` sunglasses, glasses, moustache, beard.
- `const h = s.hand('.hand', 'pinch' | 'reach', { x, y, size, turn, of: 'clerk', name })`. Draw what it holds in `h.grip`, around 0,0, and `s.ink` it. Move the hand with `tl.to(h.node, …)`.
- `look: "comic"` figures work with `s.figure`, with the same cast fields and `trousers`.

## Eases

Arrivals `expo.out`, `power4.out`. Camera and colour `sine.inOut`, `power2.inOut`. Exits `power3.in`. Playful landings `back.out(1.6)`, `elastic.out(1,0.5)`. `none` only for weather, wheels and clocks.
