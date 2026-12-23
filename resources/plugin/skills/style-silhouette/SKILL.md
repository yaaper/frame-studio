---
name: style-silhouette
description: The Silhouette look. Dark figures against lit air, with light and weather doing the acting. Load for any project whose style is silhouette.
---
# Silhouette

**Light is the main character.** Decide where it comes from in each scene: a train, a door, a lamp, a window, the moon. Everything between that light and us is dark. The story is told by light arriving, moving or going out.

**Palette.** One cold family from near-black to mid (`#0d1a21`, `#1f4450`, `#5d7f79` or a sibling) and one warm light (`#ffd79a` to `#d79a62`). Warm appears only where the light is. Never pure black and never flat: the sky is a gradient of 3 to 4 stops.

**Depth.** Five layers at least, each paler with distance: sky 0, far .12, middle .3, near .55, stage 1, foreground 1.6 to 1.8. The foreground is a post, a doorframe or a shoulder crossing the edge of the frame, nearly black.

**Figures.** `look: "solid"`, colour a shade darker than the stage, with `rim` in the light's colour on the lit side (`dx` positive when the light is on the right). Tell people apart by hat, coat, height and stoop. 420 to 700 px tall, or tiny (220) against something huge. No faces, so tilt the head to show thought.

**Air.** One particle system per scene: dust in light, rain or snow. Light cones are gradients from .6 to 0 opacity. Mist is wide flat ellipses at .2 to .3 drifting slowly. A vignette sits over everything.

**Motion.** Slow. One camera push per scene, 4 to 8 seconds, `sine.inOut`. Figures move late and little. Then one fast thing: a flicker, a door, a head turning.

**Lettering.** Reel Serif, sentence case, 84 to 120 px, pale and centred in the sky. `from: 'blur'`, slowly. One or two lines in the whole film.

**Mistakes.** Figures lit from the front. Every scene a wide shot of a standing man. Warm light with no source. Grey fog over everything. Moving the camera and the figure and the weather at once.
