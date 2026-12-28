---
name: style-paper-city
description: The Paper city look. An architect's model of white card in daylight, where houses fold up out of the sheet and down again, and one single colour means something. Load for any project whose style is paper-city.
---
# Paper city

**What it is.** A plan that has been built in card before anybody was asked. Everything is white. One thing has a colour, and that is what the story is about. Read `reference/model.md` before the first scene.

**White.** Card `#f3efe6`, windows and doors printed in light grey-brown. Fine edges: `world.line` 0.9 with a pale grey `ink`. No second white, no wood, no green. Trees are two round cards pushed into each other.

**One colour.** Choose it for the film and say what it stands for: the road, the water, the money, the one family. In the example it is red and it is the road. It is in the first frame, and it only grows or stops.

**Light.** `light: 'day'`, a low sun from the left (`from: [-7, 5.6, 1.5]`), soft shadows of about one house in length. Fronts lie in half shade, roofs and people in the sun. That is how white stands out from white.

**Folding.** The `house` function in the example is one piece of card: four walls hinged on the ground, two roofs hinged on the walls. `fold` 0 is flat, 1 stands. Up in 0.5 seconds with a small overshoot, down in 0.4. Houses go one after another, never all at once. What is folded down stays on the sheet as its own outline: the place remembers.

**People.** Flat white card figures with arms on hinges, no faces. They fold up too. One gesture each. Turn them 20 degrees to the sun so that they are the brightest white. Leave `cast` empty.

**Camera.** It starts like somebody bent over the plan, 45 to 60 degrees down, and ends low beside the person, 20 to 25 degrees. `fov` 30, `blur` 0.35. One travel per scene.

**Hold.** `s.step(12)`.

**Numbers and places.** A real place needs its real plan: draw streets only from a source, otherwise say "a town". Years and names stand as small print on the sheet or in the caption.

**Lettering.** Captions are a paper label. Nothing else.

**Joins.** Cuts, or the sheet folds flat and the next one rises.

**Mistakes.** A second colour. Sun from the front, which makes everything one white. Houses in front of the camera. An empty sheet behind the last house: build two rows more than you think.
