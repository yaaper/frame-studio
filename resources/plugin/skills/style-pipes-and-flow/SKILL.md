---
name: style-pipes-and-flow
description: The Pipes and flow look. A system as glass tubes, tanks and taps on a tiled wall, with one bright liquid that runs, collects and leaks. Load for any project whose style is pipes-and-flow.
---
# Pipes and flow

**What it is.** Whatever comes in, is shared out and gets lost, shown as plumbing. Everybody understands a tap. Read `reference/model.md` before the first scene.

**Nothing is lost.** What leaves the tank arrives in the glasses, at the same time and in the same amount. Work out amounts, not levels: area times height. The example does it in one `m.each`. Liquid runs down, never up without a pump. A tube is full before something comes out at its end.

**One wall for the film.** Pale mint tiles above, a yellow edge, dark green tiles below, a light floor. Supply at the top, tank in the middle, one pipe across with three to six taps, glasses on a shelf, and room below for what nobody planned. Draw every connection: the eye follows the pipe.

**Glass.** `stuff: 'shell'` with `clear: 0.5` in dull teal, tanks as an open `turned` shape without a lid, one thin white light on each. Inside a tube of 0.088 lies one of 0.062 with `stuff: 'stream'`: `upto` lets it arrive, `flow` makes it run, `from` lets it run dry.

**One liquid.** Orange `#ff6a13` with a little `glow`, solid, never clear. Nothing else is orange. A second liquid only when two things really mix. Fittings are brass, handwheels red.

**Movement.** Something turns, then something runs, 0.1 to 0.3 seconds later. Jets fall faster and faster and end with a tail. Surfaces shake while something falls in and calm down afterwards. No `s.step`.

**Camera.** It goes with the liquid from top to bottom: near the tank, back for the whole system, then close to the one place that counts. `fov` 30, `turn` below 12, 7 to 14 units away.

**Lettering.** Enamel plates in Reel Text 700, one word each, fixed to the wall or the shelf. One paper tag in Reel Hand for what somebody wrote by hand. No numbers, unless they have a source.

**Story shape.** It comes in. It is shared out, and all of it is in order. Then the pipe goes on, and somebody has overlooked something.

**Joins.** Cuts, or down along a pipe into the next scene.

**Mistakes.** A glass that fills while no tap is open. Levels that do not add up. Pipes for decoration. More than six taps. A story told as if it were a statistic.
