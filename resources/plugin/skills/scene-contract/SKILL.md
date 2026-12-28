---
name: scene-contract
description: The file format every scene follows, the scene kit API, and what makes a scene seekable and editable. Load before writing or changing any scene file.
---
# Scene contract

A scene is two files in `scenes/<scene-id>/`:

- `scene.html`: a `<style>`, one `<div class="frame">` and one `<script>`, in that order. No `<html>`, `<head>` or `<body>`.
- `scene.json`: `{ "id": "scene-001", "duration": 4.2, "elements": [ { "id": "girl", "name": "The girl", "type": "figure" } ] }`

`duration` is exactly the duration the storyboard gives that scene.

```html
<style>
.frame{background:#f1ecdf}
.title{position:absolute;left:96px;top:236px;margin:0;font:500 112px/1.02 "Reel Hand"}
</style>
<div class="frame" data-scene="scene-001">
  <svg class="wx" viewBox="0 0 1080 1920">…</svg>
  <h1 class="title" data-el="title">Take mine.</h1>
</div>
<script>
RM.scene('scene-001', (s) => { const { tl, D } = s; /* place moves on tl, in seconds from 0 to D */ })
</script>
```

`.frame` already fills the picture and clips. `.wx` fills the frame, for SVG and canvas layers. Styles and ids are private to the scene, so short names are safe.

Read `reference/kit.md` for the whole kit API and `reference/example.html` for a finished scene in this look. Read both once, before the first scene.

## Rules the app checks

1. Call `RM.scene(id, build)` exactly once, with this scene's id. Everything moves through `s.tl` and the kit. There is no other animation library.
2. Every visible change is a function of time. No `Date.now`, `Math.random`, timers, `requestAnimationFrame`, CSS animations or transitions. Use `s.rand()` for variety.
3. No network, no imports, no `fetch`, no external URLs, no `eval`, no `window` or `document` tricks. Use `s.$`. Everything is drawn in the file. Fonts available by name: Reel Hand, Reel Serif, Reel Wide (width axis 62 to 125, weight 100 to 900), Reel Poster, Reel Text, Reel Type (a typewriter).
4. The story's motion ends by `D`. `repeat: -1` is allowed for weather, wheels and clocks.
5. Do not animate `display` or `visibility`. Use opacity.
6. Do not put a CSS `transform` on an element the timeline moves. Start states go in `fromTo`.
7. Draw at the film's size, given in the task (`viewBox` to match).
8. The caption band is reserved: when the storyboard has captions, keep people, props and lettering out of the band the app names in its message. Never draw caption text inside a scene.

## Moments that can be heard

Nothing in a scene makes a sound by itself. Mark every moment where something would be heard, with the exact time of the contact: `tl.to('.cup', { y: 0, duration: 0.2, ease: 'power3.in' }, 1.1); s.hit('cup lands on the table', 1.3)`. Two to six in a scene: steps, hands on things, doors, paper, a coat, something that falls. Name what touches what. The sounds are built from these names later.

## Moments that must be right

`s.check('her hand is on the lock', 2.4)` for the two to four moments that carry the scene. The review looks at exactly these frames. Say what must be seen, not what the code does.

## Shared drawings

A thing, a room or a drawn person that several scenes show lies in `parts/` and comes in with `s.place` or `look: 'drawn'`, see reel:shared-drawings. Do not draw it again.

## Maps

A real map of any place comes from `s.atlas`, see reel:maps. Never draw a coast or a country from memory.

## Editable elements

Give the 3 to 8 things a person would want to change a `data-el="short-id"`, and list them in `scene.json`. Figures made with `s.figure` register themselves under their cast name.

- Types: `text`, `figure`, `shape`, `group`, `background`.
- HTML elements with `data-el` must be `position:absolute`.
- A shape recolours its `fill`. If its colour lives elsewhere, add `data-color="stroke"` or `data-color="background-color"`.
- Keep ids stable when you revise a scene. The person's own edits are stored against them.

Everything else needs no registration.

## Working method

Write `scene.html`, then `scene.json`, then move on to the next scene. The app loads each scene the moment both files exist, so finish one completely before starting another.
