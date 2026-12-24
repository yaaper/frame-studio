---
name: score
description: Writing the music of one film for a small band, note by note, on its cuts and words. Load before writing or changing music.js.
---
# The score

A track that is laid under a film is wallpaper. A score knows what happens next. Write this film's music so that somebody who only hears it could guess the story.

**Before the first note, decide four things** and write them as comments at the top of `music.js`.

1. **The band.** Three to six players who belong to this place, time and person. A night clerk in 1971: upright bass, vibraphone, a woodblock clock, one cello. A fishing village: accordion, nylon guitar, whistle. A courtroom: bassoon, pizzicato, timpani. A story from India: sitar, shanai, harmonium, hand drums. Never piano over a pad, never a build-up of drums that means nothing.
2. **The motif.** Three to six notes that belong to the main thing or person. It is heard when they first matter, comes back changed when they change, and is missing or broken when they are gone.
3. **The pulse.** Take it from something in the film: steps, a clock, a train, a heart, rain in a gutter. It may stop, stumble or hurry with the story.
4. **The silences.** At least one, where the story turns: just before the reveal, or under the sentence that hurts. Stop every player, let nothing ring on. This is the strongest note you have.

**Write scene by scene.** One idea for each scene, and a different one for the next: alone, then two, then all, then nothing. New players enter with a reason. Say for each scene in a comment what happens on screen and what the band does about it.

**Hit what matters.** The first beat of a new idea lies on the cut, `m.scene(id).at`. A word that turns the story gets one dry chord, one drum, or a sudden hole: `m.said('tomorrow')`. Three or four such places in a film. If every word is hit, it becomes a cartoon.

**Answer the voice, do not talk over it.** While it speaks, play low and short, or hold one quiet note. In its pauses the band may say something: two notes of a muted trumpet after a dry remark are a joke everybody understands.

**Harmony with a colour.** Not four chords in a circle. Stay on one minor chord with its sixth, move a bass line down in half steps, let two notes rub against each other for a second when something is wrong, open into a plain major chord once, when it is deserved. Keep chords to three or four notes, spread wide.

**Human hands.** Vary the strength of notes. Let the off-beats be late if the story is lazy. No bar comes back exactly: change the last beat, leave one out, give it to another player. The app compares bars and sends back music that repeats itself, that ignores the cuts, or that never stops.

**The end.** The last note says how the story ends: answered, open, or cut off in the middle. No fade-out.

## The size of it

About 6 to 12 notes a second of film in busy places, one or none in quiet ones. A 30 second film has 100 to 250 notes. Loops in the code are for pulses, not for whole bars.

## How a scene sounds in code

```js
// scene-003, he goes along the shelf. The clock walks with him, one shelf too far, and stops.
const c = m.scene('scene-003'); const q = 0.46
m.walk('bass', c.at, q, ['D2', 'F2', 'E2', null, 'Eb2', 'D2'], 72)
for (let i = 0; i < 5; i++) m.note('clock', c.at + i * q + 0.02, 0.08, i % 2 ? 'E5' : 'F5', 44 - i * 3)
const found = m.said('suitcase', { scene: 'scene-003' })
m.chord('low', found, 1.6, ['D3', 'Eb3'], 58, 0.002)      // two notes that rub: it should not be there
m.line('bells', found + 0.5, q, [[0, 1.5, 'A5', 52], [1, 1, 'G#5', 46]])  // his motif, the last note wrong
```

If the person named a kind of music, that comes first, played by people who would play it.
