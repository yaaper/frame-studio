# Sounds

```js
RM.sounds((f) => {
  f.bed('rain on the office window', 0, f.scene('scene-004').end, f.low(f.take('bed-rain', 2), 2400), { db: -36 })
  f.put('the suitcase lands on the counter', f.hit('scene-005', 'suitcase lands'),
    f.mix(f.take('wood-heavy'), f.gain(f.take('leather'), 0.5), f.later(f.gain(f.take('latch'), 0.35), 0.05)), { db: -12, pan: 0.2, room: 'room' })
})
```

`f` knows the film like the music does: `f.seconds`, `f.scenes`, `f.scene(id)`, `f.said('word', { scene })`, and `f.hit(scene, name)`, the moments that the scenes marked.

| Placing | |
|---|---|
| `f.put(name, at, sound, { db, pan, room, wet })` | A noise. Its loud moment falls on `at`, however long it swells before. `db` is its peak: -8 a shock, -14 a clear action, -22 a detail, -30 barely there |
| `f.bed(name, from, to, sound, { db, in, out })` | Lies under a stretch and is made as long as needed. `db` is its average: -34 present, -40 felt |

`name` says what is heard, in words for the person. They see it on the timeline. `room`: close, room, cabin, hall, street, cellar, dream. Use the same room for one place.

| Sources | |
|---|---|
| `f.take('step-wood')` | A real recording from takes.json. Every call brings the next one, so steps differ. `f.take('step-wood', 3)` is a certain one. Write the name directly, not in a variable |
| `f.thump(from, to, decay)` | A low blow that falls in pitch: `f.thump(140, 60, 0.07)` |
| `f.ring([[hz, decay, strength], …])` | Something struck that sounds on: glass, a small bell |
| `f.tick(decay, low, high)` | The bare contact |
| `f.swish(seconds, from, to, top)` | Air. `top` is where it is loudest, 0 to 1 |
| `f.drops(seconds, perSecond)`, `f.noise(seconds)`, `f.hum(seconds, [[hz, strength], …])` | Water, air, machines |
| `f.wave(seconds, (t) => value)` | Anything else |

| Shaping | |
|---|---|
| `f.mix(a, b, …)`, `f.later(x, seconds)` | Together, and one after the other |
| `f.gain(x, 0.5)` or `f.gain(x, (t, u) => …)` | Louder, softer, or a curve. `u` runs from 0 to 1 |
| `f.pitch(x, 0.8)` | Bigger and slower below 1, smaller and quicker above |
| `f.cut(x, from, to)`, `f.fade(x, in, out)`, `f.loop(x, seconds)` | |
| `f.low(x, hz)`, `f.high(x, hz)`, `f.band(x, from, to)` | Behind a door: `low` at 700. Through a phone: `band` 400 to 2800 |
