# Sets with real light

`s.model` builds a small world out of solid shapes, with a sun, lamps, soft shadows and a camera with a lens. Metres, `y` up. Seen from the front, `x` runs to the right and `z` towards you. Everything is placed and moved by numbers.

```html
<div class="frame" data-scene="scene-001"><canvas class="wx set"></canvas></div>
```
```js
const m = s.model('.set', { light: 'lamp', blur: 0.4, camera: { look: [0, 1, 0], far: 10, turn: 30, up: 24, fov: 30 } })
const room = m.room({ w: 3.4, d: 3.8, doors: [{ on: 'back', x: -0.9, name: 'door' }] })
const desk = m.desk({ x: 0.8, z: -1.3 })
const he = m.person('clerk', { x: 0.5, z: 0.3, turn: -70 })
he.walk({ to: [-0.2, 1], at: 0.2 }).reach('R', desk, { at: 1.6, p: [0, 0.8, 0.3] })
tl.to(room.doors.door, { turn: 96, duration: 0.5, ease: 'power3.out' }, 3)
m.camera({ far: 7, turn: 18 }, { at: 0, dur: 3 })
```

One canvas is one set. All sets of a film share one renderer, so a film may have as many scenes as it likes. HTML and SVG can lie under or over the canvas.

## Placing and moving

Every thing gives back an object. Its numbers can be read, set, and moved with `tl.to(thing, { x: 1, turn: 40, duration: 1 }, 0.5)`:

- `x y z` where it stands. `turn` around the upright axis, `tip` forward, `lean` to the side, in degrees. `grow` size, `sx sy sz` stretched.
- `color`, `glow` (0 dark, 1 to 6 shines), `clear` (1 solid, 0.1 glass), `rough` (0 mirror, 1 chalk), `metal` (0 to 1), `show` (0 or 1, with `tl.set`), `shadow: false`.
- `name: 'safe'` lets the person click, move and colour it by hand. Give it to the 3 to 8 things that matter and list them in `scene.json` as `group`. People have the name of their cast entry.
- `in: group` puts it into a `m.group({ x, z, turn })` and it moves along. `pivot: [x, y, z]` turns it around another point of itself, and lets it grow from there.
- `m.where(thing, [x, y, z])` is a point on it in the set, right now. `m.each((t) => …)` runs before every frame, in the order in which things were made: what others need has to be set before them. `m.project([x, y, z])` gives `[x, y, px per metre]` in the picture, also in `s.canvas` and `s.onFrame`: for marks, labels and lines of the page that sit on the set.

Everything stands on its `y`: a box of `h: 0.7` with `y: 0` reaches up to 0.7. Balls, tubes and globes have their `x y z` in the middle.

## Shapes

| | |
|---|---|
| `m.box({ w, h, d, round })` | `round` is the radius of the edges |
| `m.cyl({ r, r2, h, sides })` | `r2` at the top. 5 or 6 sides for a coarse look. `open: true` leaves the lid off, for glasses and jars |
| `m.ball({ r })`, `m.bar({ r, r2, h })` | A bar has round ends. A ball takes `paint` like a card: once around it from left to right, bottom to top. The middle of the picture is at the back, `turn: 180` brings it to the front |
| `m.turned({ profile: [[r, y], …] })` | Turned on a lathe, from the bottom to the top: bottles, bells, lamps |
| `m.tube({ points: [[x, y, z], …], r, closed })` | Bent softly through its points. `bend: false` for corners. Move `upto` from 0 to 1 and it grows along its way, `from` takes it away again from the start |
| `m.slab({ points: [[x, y], …], d, round })` | An outline with a thickness, its middle at z = 0 |
| `m.wall({ w, h, d, holes: [{ x, y, w, h }] })` | |
| `m.card({ w, h, paint: (g, w, h, t) => … })` | A picture painted on a sheet that faces +z. `live: true` paints again for every frame, after everything has moved. `sharp: 2` for more detail |
| `m.ground({ color })`, `m.land({ w, d, points, height: (x, z) => y, paintBy: (x, z, y) => colour })` | |
| `m.globe({ r, paint, air })` | A world. See style-deep-space |

Soft bodies, such as organs, animals, stones, dough: round pieces that melt into one skin without a seam.

```js
const { limb, egg, sum, skin, body } = m
const bean = skin('bean', sum([egg([0, 0.2, 0], [0.3, 0.2, 0.2]), limb([0.2, 0.2, 0], [0.5, 0.4, 0], 0.12, 0.08)], 0.1), [-0.4, -0.1, -0.3], [0.7, 0.6, 0.3], 0.02)
body(bean, { x: 1, color: '#c2574a' })
```

`limb(from, to, r, r2)` and `egg(middle, [rx, ry, rz])` are pieces, the number after the list in `sum` is how softly they melt. `skin(name, shape, corner, corner, cell)` makes the shape once for the whole film, `body` puts it into the set as often as you like. A sixtieth of its size is a good cell. A last argument `(x, y, z) => [r, g, b]` colours it.

`stuff`: plain, paint, plaster, wood, cloth, metal, chrome, gold, card, concrete, clay, brick, tiles, planks, grass, plastic, rubber, glass, leather, shell, stream. Colour comes on top. `size` for the width of tiles and planks.

- `shell` is a skin that one can look through, with an edge that shines: a body, a cell, a bubble. `clear` 0.2 to 0.6, `glow` 0.6 to 2. What lies inside stays visible. Things one can look through are drawn from far to near by their middle: if a long sheet covers what lies on it, give the upper one `layer: 1`. A lens would blur it with what is behind, so `blur: 0`, unless something solid is in it.
- `stream` runs along a tube in pulses: move `flow` on the timeline, 1 is one pulse further, `beats` is how many lie on the tube. Put it into a wider tube of glass.

## Ready things

`m.room({ w, d, h, wall, floor, open: ['front', 'right'], windows: [{ on, x, y, w, h, glow, bars }], doors: [{ on, x, w, name, color, turn }] })`. Doors are in `room.doors[name]`: `turn` 0 is shut.

Inside: `table desk chair armchair bed shelf books cabinet rug frame clock telephone papers bottle cup suitcase crate barrel stairs safe gold plant`. Most take `x y z turn color` and their size as `w h d`. `cabinet.drawers[i]` slides with `z`. `safe.door` opens with `turn` (`hinge: 'right'` to 118, otherwise to -112), `safe.wheel` turns with `lean`. `clock({ from: 2.5, speed: 60 })`. `telephone.receiver`.

Lamps: `deskLamp hangLamp streetLamp`, with `power`, `on(at)` and `off(at)`.

Outside: `house({ lit })`, `block({ floors, lit })`, `tree({ h, kind: 'round' | 'pine' | 'bare' })`, `car({ color, lights })` with `car.drive(metres, { at, dur })`, `fence`, `rocks`, `air({ n, fall, color })` for snow, dust and sparks (`ball: 0.9` keeps it inside a ball of that size, `stir: { v: 1 }` whirls it), `beam` for lit air, `stars`.

On a table: `m.atlas({ show: [places], w, d })` is a real map, printed on a sheet. `map.at(place)`, `map.put(thing, place)`, `map.size(km)`, `map.km(a, b)`. `m.arrow({ in: map, points: [[x, z], …], width, color, at, dur })` grows, and `arrow.at(0.5)` is the point half way.

The whole Earth: `const e = m.earth({ r: 1, sea, land })` is a ball with the real coasts. `e.at(place, up)` is a point on it, `e.put(thing, place)` puts something there upright, `e.thread({ places, times, color, high })` leads a thread from place to place and gives `at()`, the point it has reached. `e.turnTo(place, angle)` is the `turn` that brings a place to the front, for a camera at `angle`. For a leaning axis put it into a group that leans. Give the camera a `focus` of its distance less `r`, or the front of the ball is blurred.

Coasts to fly over: `const r = m.relief({ show: [places], across: km, w: 6, d: 8 })` raises real land out of the sea. `r.at(place)`, `r.put(thing, place)`, `r.size(km)`, `r.height(x, z)`, below 0 at sea. Its height only tells land from water. North is away from you.

Both, and `m.atlas`, take their own colours (`sea`, `land`, `coast`, for the relief `shallow` and `cliff`) and `over: (g, …) => …` to paint more onto the surface. `high` and `points` make the coast of a relief taller and finer.

Places with a common name need their country: `'Dover, United Kingdom'`. Alone, the largest one is taken.

What is missing you build from shapes. Six to twelve shapes make a thing that everybody knows.

## People

`m.person(castId, { x, z, turn, pose, sides, y })`. `turn: 0` looks towards you, 90 to the right. Cast fields: `outfit` shirt, suit, coat, uniform, labcoat, robe, dress, apron. `hat` none, fedora, cap, police, beanie, helmet, hardhat, tophat, crown. `hair` none, short, bob, long, ponytail, bun. `extras` glasses, beard, moustache, scarf, backpack. Colours `skin shirt sleeve trousers shoes hairColor hatColor accent gloves`. `tall` in metres, `girth`. `shorts: true` leaves the lower legs bare.

- `pose(name or numbers, { at, dur })`: stand, relaxed, sit, sitSlump, think, reach, offer, point, wave, cheer, carry, slump, lookUp, lookBack, hips, kneel, crouch, scared, push, phone, write, creep. In numbers: `armR: [shoulder, elbow]`, `legR: [hip, knee]`, `outR` lifts an arm to the side, `nod look tilt` for the head, `lean side twist` for the body.
- How somebody stands in the first picture is given with `pose` in the options, a name or numbers. A `pose` at 0 seconds only arrives after it.
- `walk({ to: [x, z] or [[x, z], …], at, dur, run })`. The feet keep to the ground. About 1.2 m in a second. `turn(degrees, { at })`.
- `reach('R', [x, y, z] or thing, { at, dur, p })` puts the hand on it and keeps it there, also while the thing moves. A second `reach` carries the hand on to the next thing. An arm is 0.55 m long: step closer or bend down first. `letGo('R', { at })`.
- `hold('R')` gives a group that stays in the hand. Build the thing in it, around 0 0 0.
- `sit` needs a chair of `h: 0.45` under them.
- `body` (in the cast or in the options) is what they are made of. `figure` is the normal one. `clay`: short legs, a big head, large eyes. `peg`: a turned wooden toy without arms and legs, it hops. `match`: a square stick with a head on it, thin arms, large eyes, it hops. `skin` is the colour of the head, `arms`, `wood` and `gloves` are for matches.
- Large eyes look around: `pose({ eyeX: 1, eyeY: -0.5, brow: 0.8 })`, each from -1 to 1. `brow` below 0 is angry, above 0 startled. `mouth('smile', { at })`: flat, smile, laugh, sad, oh. `say({ at, dur })` nods and opens the mouth with the voice.
- `ignite({ at, dur, size })` sets the head on fire, with light. Made for matches.

## Light

`light`: day, evening, night, lamp, studio, dark. Change what you need: `sun: { from: [x, y, z], color, power, soft }`, `world: { fill, sky, soil, back: [top, bottom], horizon: [0.3, 0.8] }`. `soft` is the width of a shadow's edge in metres. On a very long or wide set shadows get coarse: `reach` and `around: [x, y, z]` in `sun` say how far, and around which point, they are drawn.

`m.lamp({ x, y, z, color, power, reach, aim: [x, y, z], angle, shadow, in })`. Eight at once. One of them may have `shadow: true`. Move `power` on the timeline to switch it.

`world` can also take: `fog` with `fogFrom`, `glow` (how far bright things shine), `corners` (dark where things meet), `bright`, `colour`, `contrast`, `edges` (dark rim of the picture), `grain`, `line` (an ink line around shapes), `wet` (1 mirrors everything in the ground, which has to be `clear` about 0.55 with `shadow: false`: the clearer it is, the stronger the mirror. Things with `wide: true` are left out), `pixels`, `shades`, `facets` and `snap` (see style-low-poly), `print` and `margin` (see style-collage-desk), `etch` and `flat` (below), `cut` (see style-cutaway).

### A set as a print

Three ways turn what the lens sees into something printed. All take `paper`, `dark`, `hard` (contrast, 1 to 2) and `keep` (0 to 1 of the real colours). The ground is clear, so the canvas can lie on anything, with a white edge of `margin` px, or none with `margin: 0`. `whole: true` prints the whole picture with its background. Use `blur: 0`, `glow: 0`, `edges: 0`, `grain: 0`, and one strong sun from the side: the light makes the drawing.

- `print: 8.5` dots, as in a newspaper, 5 fine to 14 coarse
- `etch: 7` engraved lines, the number is their distance in px, 5 to 12. They thicken in the shadow, follow the form, and cross in the dark. `etchTurn` their angle, `etchBend` how strongly they follow the form (0 to 20, more for small things), `etchCross: 0` without crossing
- `flat: ['#1b1e3c', '#c8402e', '#f2d8a0']` two to six flat colours from dark to light, like a poster

`line` in `world` also outlines a print. `print` with `keep: 1, margin: 0` gives the lit picture itself on a clear ground, to be painted over in a canvas. `flat` needs plain surfaces (`stuff: 'plain'`, or cloth breaks into specks), and a mid-grey `back`, or pale lines appear at the edges.

### A face from close up

`m.head('anna', { grow: 0.1 })` makes an invented person who blinks, looks and speaks. What they look like stands in the cast, as `head: { … }`, so they are the same in every scene. `m.head({ id: 'anna', … })` makes one on the spot. One unit is ten centimetres (`grow: 0.1` in a set of metres), 0 0 0 lies between the eyes, the face looks to +z. A head takes about a second to make, so two or three in a film. Never a likeness of a real person.

```js
const anna = m.head('anna', { mouths: [[0, 0], [0.4, 0], [0.1, 0.8]] })
anna.to({ lookX: -0.8, brow: -0.6 }, { at: 0.6, dur: 0.15 }); anna.blink(1.2); anna.say([[2, 0.4], [2.2, 0], [2.4, 0.4], [2.7, 0]])
s.tl.to(anna.node, { turn: 30, duration: 0.7 }, 1.4)
```

For grown-ups: a child turns out as a small adult, take `m.person` for them. From 0 to 1: `soft` (0 broad bones, 1 fine ones), `jaw`, `chin`, `nose`, `hook`, `cheeks`, `lips`, `brows`, `bend` (how uneven, 0.3 to 0.8 looks alive), `part`, `recede`, `fringe`, `grey`. In years: `age`. Around 1: `width`, `ears`, `eyes`, `neck`. `glasses: true`. Colours: `skin hairColor browColor lipColor eyeColor hatColor bandColor coat lapel shirt tie scarf`.

- `hair`: none, short, back, crop, ring, bob, long, bun, curly
- `beard`: none, stubble, moustache, walrus, handlebar, full
- `hat`: none, bowler, fedora, flatcap, tophat, scarf
- `collar`: none, shirt, suit, coat, roll, dress, scarf

Numbers for `to`: `lookX lookY` -1 to 1, `lids` 0 shut, 1 normal, 1.2 wide, `squint`, `brow` -1 stern, 1 startled, `sad`, `open` and `smile`. Each pair in `mouths` is a shape of its own, the nearest one is shown. `node` is the head (`turn tip lean`), `base` all of it, `bust` the shoulders, `hat` the hat.

On a whole person: `he.head.show = 0`, then `m.head('anna', { in: he.chest, y: 0.7, z: 0.03, grow: 0.142, collar: 'none' })`.

### A picture of a set inside another set

A photograph on a wall, a screen, a page: make the small set first, on a canvas of its own that lies hidden (`opacity: 0`), and paint that canvas onto a card of the large one.

```js
const small = s.model('.photo', { … , world: { print: 7, … } })
const m = s.model('.set', { … })
m.card({ w: 0.3, h: 0.4, live: true, paint: (g, w, h) => g.drawImage(s.$('.photo'), 0, 0, w, h) })
```

Without `live: true` it is painted once, before the small set was drawn, and stays empty.

## Camera

`far turn up look fov`, or `from: [x, y, z]` instead of the first three. `m.camera({ … }, { at, dur, ease })` moves from where it was. `focus` in metres, normally the point it looks at. `blur` 0 to 1. `shake` 1 to 5. `fov` 28 to 32 makes a model, 45 a place.

An upright picture is narrow: at 10 m and `fov: 30` it shows about 3 m across and 5.4 m in height.

## Words

`m.pin('.label', thing or [x, y, z], { dx, dy, line: true, at, out, color, on: [x, y, z] })` keeps an HTML or SVG element on a point. `x, y` instead of `dx, dy` for a fixed place in the picture. Give it a `data-el`.

## Before you hand it in

- Look for anything that hides the subject, floats, or stands in something else.
- The subject is the brightest or the most colourful thing in the picture.
- At most about 600 things in a set. Books, windows and leaves count.
- Nothing random: `s.rand()`.
