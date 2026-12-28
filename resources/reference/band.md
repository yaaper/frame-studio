# The band

```js
RM.music((m) => {
  m.title('A ticket dated tomorrow').sound('old')
  m.band({ bass: 'upright-bass', bells: { play: 'vibraphone', level: -2 }, low: 'cello', clock: 'woodblock' })
  const s = m.scene('scene-002')            // { id, name, at, D, end }
  m.note('bass', s.at, 0.4, 'D2', 84, 0.002) // who, second, length, note, strength 1 to 127, looseness
})
```

`m` knows the film: `m.seconds`, `m.scenes`, `m.scene(id)`, and `m.said('ticket', { scene, nth, or })`, the second at which the voice says a word. Use them instead of numbers you copied: the music then follows when the cut changes.

| | |
|---|---|
| `m.band({ name: 'player' })` | Who plays. `{ play, level, pan }` changes the level in dB or the place, -1 left to 1 right |
| `m.note(who, at, len, key, vel, loose)` | One note. `loose` 0.007 is a relaxed hand, 0.002 hits a cut or a word |
| `m.chord(who, at, len, [keys], vel)` | Together |
| `m.line(who, at, beat, [[beat, len, key, vel?], …], vel, swing)` | A melody in beats of `beat` seconds. Swing 0.5 is straight, 0.64 lazy |
| `m.walk(who, at, beat, [keys], vel)` | One note a beat, `null` rests |
| `m.pulse(who, from, to, step, [keys], v0, v1)` | Even strokes from one moment to another that grow or fade |
| `m.run(who, at, step, [keys], vel, len)` | Notes run after each other |
| `m.sound(kind)` | `warm`, `old` (a worn tape), `clean`, `far` (through a wall) |
| `m.title(text)` | What this piece is called in the app |

Keys: `C4`, `F#3`, `Bb2`, or a number. Drums: `kick stick snare tap slap sweep tom-low tom-mid tom-high hat hat-open pedal crash ride bell tambourine cowbell bongo conga shaker claves block-high block-low triangle`.

**Players.** Keys: piano, electric-piano, celesta, glockenspiel, music-box, vibraphone, marimba, xylophone, church-bells, organ, harmonium, accordion, harmonica. Strings plucked: nylon-guitar, steel-guitar, jazz-guitar, muted-guitar, upright-bass, finger-bass, fretless-bass, pizzicato, harp, sitar, banjo, shamisen, koto, kalimba. Strings bowed: violin, viola, cello, double-bass, fiddle, tremolo-strings, strings, slow-strings. Voices: choir. Brass: trumpet, muted-trumpet, trombone, tuba, french-horn, brass. Reeds and flutes: soprano-sax, alto-sax, tenor-sax, oboe, english-horn, bassoon, clarinet, shanai, piccolo, flute, recorder, pan-flute, shakuhachi, whistle, ocarina. Struck: timpani, taiko, tom, steel-drums, woodblock, drums, drums-brushes, drums-jazz, drums-orchestra. Air: warm-pad, choir-pad, sweep-pad.

The app sets every player to its level, makes room for the voice, and mixes. The low notes of a bass are made audible on phones.
