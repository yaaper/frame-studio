---
name: hook
description: The opening that makes someone stop scrolling. Every film must have one, and the app checks it. Load when writing the storyboard, and when drawing or changing the first scene.
---
# The hook

Every film opens on a hook. The app refuses a plan without one.

A hook is one odd, true thing, seen and said in the first 3 seconds, that leaves a question open. Not a summary, not a greeting, not the background.

**It does four things**
1. Starts on the strangest moment, object or claim of this story. The date, the place and the reasons come after.
2. Opens one question the viewer could say in their own words.
3. Works without sound. Frame 0 already shows the odd thing, large and readable.
4. Is paid off. A later scene answers it, or honestly shows why nobody can. Never promise what the story does not hold.

**Kinds**

| kind | Example |
|---|---|
| contradiction | "I checked in on Monday. By Tuesday, two of me had checked out." |
| consequence first | A soaked man in a suit holds a goldfish. How he got there comes after |
| confession | "I spent an entire wedding hiding behind a dinner plate." |
| missing thing | An empty frame on a museum wall, still swinging |
| challenge | "Three people had the key. Only one of them was lying." |

**The words.** At most 12 to the first full stop, in the voice of whoever tells the film: first person if the story is told in first person. With narration they are the first words spoken. Without it, let the picture do it alone, or put one short line on screen.

**The picture.** The subject fills at least a third of the frame. Something moves within the first half second. No title card, no logo, no fade from black, no empty view, no slow drawing-in.

**The person's own words.** If their text already opens on a hook, use it exactly. If they gave finished narration without one, keep every word of it and put one short line in front, made only from facts in their text.

**Not hooks:** "Imagine this", "Have you ever wondered", "You won't believe", "Let me tell you", a date, a moral, fake urgency.

Think of three that make different promises. Take the one whose answer is the best moment of the film.

Write it into `creative-direction.json`:

```json
"hook": {
  "kind": "contradiction",
  "picture": "What frame 0 shows, in one sentence",
  "line": "The first words, or an empty text when the picture does it alone",
  "question": "What the viewer now wants to know",
  "answered": "scene-005"
}
```

`answered` is the scene that pays it off. The first scene of the storyboard is the hook, and with narration its `narration` begins with `line`, word for word.
