---
name: maps
description: Real maps of any place on Earth, drawn in the look of the film, with a route that follows the voice. Load when a story depends on where something happened or how somebody got from one place to another, and before drawing a scene with a map.
---
# Maps

`s.atlas` draws the real coasts, lakes and rivers of any part of the world as plain shapes, and lets the tool of the look redraw them. Never draw a coast, a country or a route from memory: it will be wrong, and people know their own coast.

**When.** The place is the story: how far he had to swim, where the plane was when he jumped, how a thing went around the world. One or two maps in a film, 2 to 4 seconds each. A place that only has a name needs no map.

**One question for each map.** Where is it? How far is it? Which way did they go? The route, a pin or a ring answers it, on the word that says it.

```html
<svg class="wx" viewBox="0 0 1080 1920">
  <g class="map" data-depth="1"></g><g class="way" data-depth="1"></g>
  <g data-depth="1"><g class="plane"><path d="…"/></g></g>
</svg>
<div class="names" data-depth="1" style="position:absolute;inset:0"><p class="from" data-el="from">Portland</p></div>
```
```js
const map = s.atlas('.map', { show: ['Portland, Oregon', 'Seattle'], as: 'paper', sea: '#2c5a6b', land: '#d9b97a' })
const way = map.route('.way', ['Portland, Oregon', 'Seattle'], { times: [s.said('took off'), s.said('Seattle')], color: '#b8402c' })
way.carry('.plane')
map.put('.from', 'Portland, Oregon', { dx: 30, dy: -20 })
s.hit('the last strip lands', way.end)
```

## The map

- `show`: the places that must be seen, as names or `[latitude, longitude]`. The map finds its own size. `'world'` for all of it. In an upright film that is only a strip, so show a part whenever you can.
- `as`, the tool: `plain`, `paper` (Paper theatre), `ink` (Living scrapbook), `pencil`, `chalk`, `marker` (Stickman), `pen`. It has already been redrawn, so do not call `s.cut`, `s.sketch` or `s.ink` on it. In Silhouette, Ink line and Kinetic type use `plain` with two colours of the palette.
- Colours: `sea`, `land`, `coast` (the line), `rivers` (a colour, or `false`). `'none'` leaves one out. Hand tools draw lines only, unless you give `land` a colour. `hatch: true` shades the land. `width` of the coast in px.
- `across: 900` for the kilometres from the left to the right edge, instead of a size of its own. `box: [x0, y0, x1, y1]` for where the places lie in the picture, `frame: [x0, y0, x1, y1]` for a map that is a thing in the picture, such as a sheet on a table.
- On a sheet with a wooden frame, such as `board`, give the map `frame: [34, 34, 1046, 1886]` (34 px less than the film on each side), or its lines run over the wood.
- `at`, `dur`: the coast draws itself, with hand tools and `plain`. Without them it is there from the start.
- Closer than about 60 km across, coasts become coarse: they are exact to half a kilometre, and the smallest islands are missing. Draw a small island yourself, at `map.at([37.827, -122.423])`.
- `detail: 2` if the camera goes closer than 1.4.

## On the map

- `map.at(place)` gives its point in the picture, `map.put(selector, place, { dx, dy })` puts a group or a line of text there. `map.px(12)` is 12 km in px, for a ring around a place. `map.km(a, b)` is the way through the air in whole km. Use it instead of a number you remember.
- A name finds the largest place that has it. Write `'Portland, Maine'` or `'Vancouver, Canada'` for another one. What the map does not know, you give as `[latitude, longitude]`, looked up and not guessed.
- Everything on the map has the `data-depth` of the map. Otherwise it slides off its place when the camera moves.

## The route

- `map.route(parent, [places], { times: [one for each place] })`, or `at` and `dur` for the whole way. It takes the shortest way over the globe, as planes and ships do. `bow: 0.15` bends it, `-0.15` to the other side, a list for each part.
- `kind` line, dashes or dots. `color`, `width`, `gap`. `way.end` is when it arrives.
- `way.carry('.plane')` moves a drawing at its head. Draw it around 0,0 and pointing right. `{ turn: 'flip' }` for something seen from the side, such as a ship: it only turns around, and does not tilt.
- A way along roads or a coast needs its bends as places in between.

## Mistakes

- **Borders.** There are none in the map, on purpose: many are disputed. Do not draw them. Name a region with a word, or mark it with a ring.
- A map without a subject. Something moves on it or lights up, and it is the thing the voice speaks about.
- A thin route as the only movement. On a phone nobody sees it, and the app reports that nothing happens. Make it 14 px or more, let something travel on it, or push the camera slowly along the way.
- More than four names. Two are usually enough, 44 px or larger, beside the place and never on a coast line.
- A place shown more exactly than anyone knows. If nobody knows where he landed, draw the area and not a point.
