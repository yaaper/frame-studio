---
name: style-number-race
description: The Number race look. Quantities run against each other in the lanes of a red athletics track, every lane fills behind its runner, and the lead changes hands. Load for any project whose style is number-race.
---
# Number race

**What it is.** A comparison that is really run. Every quantity has a lane, a runner and a colour. The filled lane is the bar, the number at its head counts. Read `reference/model.md` before the first scene.

**True first.** Find out what is compared, in which unit, and when who is ahead. Time in the picture is true time, or one second is a fixed number of years: say which. Work the way out as a function of time, `at.man(t)`, from real values, and let runner, bar, number and camera all read from it. Values between two known ones are drawn smoothly, never invented as a peak.

**The set.** Red track `#b5341d`, five lanes of 1.3 m, white lines of 5 cm, a number every ten metres in the outer lanes. Two to four runners in the middle. Mown green on both sides, nothing else. One unit of the quantity is one length on the track, the same for all.

**Bars.** Boxes 1 cm high, 10 cm narrower than the lane, moved with `sz`. White `#d6d0c0`, blue `#1446c4`, yellow `#e59a00`: brighter ones burn out. The one the story is about is yellow.

**Runners.** People, animals or things on wheels, at true size, built from 30 to 60 shapes. Their steps follow the way they have gone. For growth over years a runner can carry a sign of what it stands for.

**Light.** Low sun from behind and the side, `power` 2, `fill` 0.42, hard shadows. Move `sun.around` along with the race.

**Lettering.** Two kinds. Numbers over the heads, Reel Wide 900, 66 to 112 px, white with a dark red edge, name below at half the size. And paint on the track, flat, stretched to 2.3 times its height so that it reads from the camera: rules at the start, results behind the line.

**Camera.** Raised 16 to 24 degrees, `fov` 31 to 33, nearly along the lanes, never square to them: lanes run up the tall picture. Behind the last one first, so that we see how far it has to go. One cut to the finish, looking back.

**Movement.** No `s.step`. The race never slows down. At the decisive moment it stands still, like a finish photograph, for about a second, while the camera goes on.

**Story shape.** Who has the lead and why. How the gap closes. The photograph. The result.

**Joins.** Cuts, from lane to lane.

**Mistakes.** A white page with bars. More than four lanes. Numbers that disagree with the way. A winner who is known from the first frame. Lettering under the captions.
