---
name: style-flat-planets
description: The Flat planets look. The solar system as a warm printed chart with flat discs, sprayed shadows, rings of light, true orbits and one small traveller. Load for any project whose style is flat-planets.
---
# Flat planets

**What it is.** A page from an old travel poster that is also exact. One fact about space, shown by a small person who has to live with it.

**True first.** Look up every distance, period and tilt, and write them at the top of the scene (`YEAR`, `FAR`, `TURN`). Everything moves from one number, the day. Distances from the Sun are true to each other, sizes are not: say so if it matters. Seen from the north, planets go round against the clock. Venus turns the other way. Say which day you mean: one turn of Venus takes 243 days, sunrise to sunrise 117.

**The page.** A paper edge of 34 px, `#f3e4c4`, round corners. Inside it the Sun is a flat disc, `#fff0c4`, and its light is five rings: `#ffd06a #f9a545 #ee7735 #d14b31 #96303a`. Outside them `#54202f` with a few printed stars. No blue, no violet, no black, no glow.

**Ink.** `#3a1626` for lettering and shadows, teal `#1d6a68` for the person and for what is counted, pale `#f8e2b0` for lines. Nothing else.

**Planets.** `ball()` draws a disc, two or three flat patches and one shadow of sprayed dots, always on the side away from the Sun. Marks on the ground turn with the planet. A thin sprinkle of grain lies over the whole page.

**The Sun is the counter.** The one big number stands in it: Reel Poster, 330 px close, its unit in Reel Text 700 below.

**The traveller.** `traveller()` at the top of the example: hat, coat, scarf, suitcase, about 300 px tall. Lifts the hat, waits, looks, celebrates too early. One prop per scene. Smile and frown are small.

**Camera.** Close: the planet fills the lower half, the Sun the upper. Far: all orbits, the Sun in the middle. Go from one to the other in 1.2 seconds. Sizes change by their logarithm.

**What is counted is drawn.** A way that has been travelled is a thick pale line, a way still to go is dotted. A turn is a teal band inside the rim. The gap that is left is the point of the scene.

**Lettering.** One number in the Sun, one label at a mark. Nothing on the planet: the captions lie there.

**Movement.** Even and mechanical for the sky, quick and springy for the person.

**Joins.** The Sun grows until it fills the page, or a cut on a round disc in the same place.

**Mistakes.** Planets like marbles with highlights. Shadows that point anywhere. Labels on everything. A joke that bends the fact.
