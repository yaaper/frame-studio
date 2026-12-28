---
name: style-metro-map
description: The Metro map look. A life or a decision as a printed network of thick coloured lines, with a small train and one stop where everything changes. Load for any project whose style is metro-map.
---
# Metro map

**What it is.** A folded paper map of something that is not a city: a life, a choice, a process. Lines are people or plans, stops are moments. One stop is the change that everything after it depends on.

**Lines.** Only 90 and 45 degrees, 56 units wide, every corner with the same bend (radius 100). Lines that belong together run side by side, 60 units apart. One line for each person or plan, four to six in all. The map is drawn on 2160 x 3840 units, so that at zoom 0.5 all of it fits the picture.

**Stops.** A white dot in the line for a moment on the way. A white bar with a dark edge where lines meet. The one that matters gets an enamel sign in its line's colour. A plan that did not happen turns into thin grey dashes and its names go grey.

**Never a real network.** Do not copy a city, its signs, its symbols or its typeface.

**Paper and colour.** Off-white `#f2ead8` with `s.sheet('paper', { base, tooth: 0.3 })`, three folds, small chips where the colour came off. Enamel colours: cobalt, signal red, amber, bottle green, plum, black for words.

**The train** carries the story: three cream cars with windows in the colour of their line, `getPointAtLength` puts them there. The new line prints itself just ahead of it. A black dot is the person who changes trains.

**People.** None. The dot and the names are enough.

**Lettering.** Reel Text 700, 88 units, beside the stop and always level. One to three words: a place, a name, a day. The title of the map in Reel Wide 800. 

**Camera.** An SVG group, zoom 0.9 to 1.1 while it goes with the train, then one pull back to 0.5. The whole map is the turn of the film: we see how much hangs on one stop.

**Rhythm.** Roll, stop, doors, a breath, off again. Mark the joints of the rails, the doors and a bell.

**Joins.** Cuts on a line that runs on at the same height, or the same map further along.

**Mistakes.** Lines that lead nowhere. Names on top of lines. Curves by eye. More than fifteen stops. A map that is finished before the voice gets there.
