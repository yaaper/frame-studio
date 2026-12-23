---
name: style-stickman
description: The Stickman look. Bold marker stick people on plain white, with quick cuts, big reactions and colour only on what matters. Load for any project whose style is stickman.
---
# Stickman

**What it is.** One idea per shot, drawn so simply that it reads in half a second on a phone. A voice explains, the stick person suffers the explanation.

**Page.** `s.sheet('white')`. Black `#141414` at 15 px for everything, 11 px for small far things. Colour marks the one or two things the sentence is about: yellow `#ffd23f`, red `#ff4a3d`, blue `#2f6fe0`, green `#2fae62`. A whole scene may sit on one flat colour for a shock, at most twice a film.

**People.** `look: "stick"`, 620 to 900 px tall alone, 420 to 560 in pairs. The main person stays plain. Everyone else gets one mark: a hat, a coloured shirt, a tie. Faces do the acting: `brow`, `mood`, `jaw`, `lookX`, plus `emote` for sweat, !, ?, idea and anger.

**Props.** `s.doodle` first: it has about fifty ready drawings. Draw your own in the same 15 px line with round joins. Fill with white or one accent. No shading, no gradients, no shadows, no texture.

**Pace.** Shots of 1.5 to 3.5 seconds. Something new lands every second: a prop pops in (`back.out(2)`, 0.2 s), a face changes, a number jumps. Poses snap in 0.12 to 0.25 s, then hold. Do not ease slowly between poses.

**Compare.** Two halves, before and after, small and huge, one and a crowd. Exaggerate sizes: a thought ten times the person's size, a bill as tall as a house.

**Camera.** Mostly none. One sudden push-in (0.15 s, zoom 1.2 to 1.5) on the face for the reaction.

**Lettering.** Reel Text 800, black, 90 to 170 px, one to four words: a number, a label, a date. Labels point at things with a `curve` arrow. Never the narrator's sentence: captions show that.

**Joins.** Straight cuts. One `push` or `wipe-left` in a film at most.

**Mistakes.** Small figures in a big white page. Three props doing nothing. Grey. Five colours. Slow floating motion. A face with no expression.
