---
name: style-comic-ink
description: The Comic ink look. A page of a comic in black brush ink with one red and one yellow, whose panels slam in, move and break. Load for any project whose style is comic-ink.
---
# Comic ink

**What it is.** One sheet of paper on which panels appear, push each other away and give way. The page is the stage, and it plays along.

**The page.** Paper `#fbf6ea`, margin 36 px, gutters 22 px, edges a little slanted. A panel is four corners, `p0` to `p7`, that move on the timeline, with `k`, `ox`, `oy` for what it shows. Take `panel`, `corners` and `slam` from the example. The first panel fills the page. A new one slams in within 0.17 s, and the old ones shrink and stay visible. Three to five in a scene, the most important one is the largest.

**Break it once.** In each film one frame gives way: somebody falls out, holds on to its line, climbs into the next panel. Once in a film, at the turn.

**Ink.** Half of every picture is black `#120f14`. `pull` is one line of the brush, thick in the middle, `shape` a form with a contour that is thicker away from the light, `feather` a row of strokes from black into light, `burst` lines of shock. No grey, no dots, no gradients.

**Colour.** Red `#e5281c` and yellow `#ffc61a`, flat, for grounds. Neighbouring panels change colour.

**People.** Copy `inked`. `cloth`, `legs`, `gloves`, `shoes`, `skin` are colours, black parts get lines of light by themselves. `mask`, `hat` beanie, fedora, cap, `hair` slick, bob, `scarf`, `coat`. Poses: stand, leap, land, sneak, tip, hang, fall, punch, point. `spin` turns the whole body. White gloves and shoes keep a black figure readable. `face` alone, 400 px large, makes a close-up: smirk, grit, yell.

**Shots.** Far, eyes, hand or foot, then the whole body in trouble. Never two of the same size in a row.

**Sounds.** `sound(g, 'KRAK', …)` letters them by hand, 150 to 230 px, turned by 8 to 12 degrees, over the edge of a panel. Three at most in a scene, four or five letters each. The sound of the film hits at the same moment.

**Movement.** `s.step(12)`. Lines are redrawn six times a second. An action, then half a second in which everything hangs, then the fall. The page may scroll after somebody.

**Violence** is a sound, a star, a hat that flies. Never blood.

**Captions** are boxes of the narrator, in the first person if possible, dry against the action.

**Story shape.** Pride, a small noise, the look, the consequence.

**Joins.** Cuts, always on a hit.

**Mistakes.** Pinned photographs, dotted routes and printed dots belong to Living scrapbook. Thin, even lines. Lettering over a face. Panels that only stand there. A third colour.
