---
name: style-living-scrapbook
description: The Living scrapbook look. A grey evidence page with pinned photographs, a dotted route between them, and a camera that enters a print while ink colour brings it to life. Load for any project whose style is living-scrapbook.
---
# Living scrapbook

**What it is.** The page is where the viewer connects events. A photograph is where they experience one. Every change of place answers: where did we come from, and what are we following? Read "Scrapbook" in reference/kit.md.

**Story shape.** One scene for each change of place, time or viewpoint, 6 to 12 seconds long. A 45 second film has 5 to 7. One clue carries the viewer across each change: a ticket becomes a seat number, a circled time becomes a clock. The first scene opens on the page with a striking clue already in view.

**The page is grey.** Newsprint, `#111` to `#777` for ink and pencil, nothing else, pins and notes included. Two or three things in view at a time. Reel Type for labels, Reel Wide 800 at `font-stretch: 62%` for a short headline, Reel Hand for a pencilled question. No invented headlines, coordinates or filler text. A real journey keeps its true order and directions.

**The print is colour.** A printed adventure comic from the middle of the last century. Ink `#171514`, paper `#FFEAC2`, petrol `#12565B`, turquoise `#55B7AD`, amber `#F1AD43`, vermilion `#DB502C`, indigo `#34304D`. In each print one family leads, one light opposes it, and vermilion marks one thing. Indoors and outdoors have different light.

**Drawing.** Plain SVG shapes, then `s.ink`. Contours 6 to 10, inner marks 3 to 5. Light, middle and shadow are separate shapes: `data-shade`, `data-lit`. `data-dots` for middle values, `data-hatch` for folds and ground, solid ink for the deepest shadow. Leave faces and clues clear. Three depths: a dark edge close by, the action, a softer background. No gradients, glows or glossy surfaces.

**People.** `look: "comic"` in the cast. Mostly close up with `s.portrait`, with a hand and the clue below: face in the upper half, clue in the lower. Full figures for places and movement. One intentional action for each line: `glance` moves the eyes first and the head after. Then hold.

**The journey.** `s.scrapbook()` does it: the scene arrives along the dots, enters its print, and leaves again. Keep the story's action between 1.4 s and `D - 1.3` s, and end on a readable pose, because that pose becomes the print. Inside a print, use `s.camera` for a slow push. Use `book.visit` for a second print only when both belong together.

**Joins.** Always `cut`. The route already joins the scenes.

**More than one explanation.** One last scene with equal prints side by side, `data-at="-262 0"` and `"262 0"`, both with the same `data-in`, one junction and a dotted line to each. Write THEORY 1 and THEORY 2 inside the prints. Same size, same strength of colour. Go back over the junction between them, never straight from one to the other. End with all of them in view and hold for the question. For psychology, show what happened apart from what it may mean.

**Captions.** A dark strip with mixed-case words near 81% of the height. Keep faces, hands and lettering above 76%.

**Accuracy.** Use only facts you are sure of. Say what is a reconstruction or a theory.

**Mistakes.** Colour on the page. A route through a face or a name. Pins on top of lettering. A full journey for every sentence. A print that opens on an empty pose. People who only stand there. Text smaller than 60 px inside a print.
