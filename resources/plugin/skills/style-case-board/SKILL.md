---
name: style-case-board
description: The Case board look. An investigator's cork wall at night in 3D, one lamp, black and white photographs, and a red string the camera follows from pin to pin. Load for any project whose style is case-board.
---
# Case board

**What it is.** One wall for the whole film. Every scene adds a paper and a string, and the last one pulls back far enough to see what they draw. Read `reference/model.md` before the first scene, and `reference/example.html` for the wall itself.

**The wall.** Cork is one painted tile of 0.4 m, laid as often as needed, dark brown `#6e4c31` and never orange. Papers stand 4 mm off it, so that they throw a shadow. Keep the same places in every scene. Seven to nine things in all, and four kinds at most: photograph, map, receipt, note, a small object in a bag.

**Photographs are ours.** Take them with a second `s.model` on a small canvas under the wall, `colour: 0`, some grain, and paint that canvas onto a card with a white border. Colour one thing in them by hand, always the same thing. `bust()` in the example is a person from the shoulders up who looks right from every side.

**One clue in one colour.** Yellow in the example. It lies in the first picture, comes back in a photograph, and stands in the last picture where nobody looked for it. Nothing else on the wall has that colour. The string is red, 4 to 5 mm thick, and hangs through by 1 to 3 cm.

**Light.** `light: 'lamp'`, the sun at 0.2, and one lamp with `shadow: true`, which goes where the camera goes: power 0.75 at half a metre, 4 for the whole wall. The corners stay dark. White paper burns out first, so look at it before anything else.

**Camera.** 0.8 to 1 m from the wall, `fov: 30`, blur 0.3. It glides along the string for 0.8 to 1 s, rests on a paper for 0.6 s, and goes back to 4 m once, in 1.1 s.

**People.** A hand, a back, a shadow. Whoever stands in front of the wall stands in its lower middle, dark, with the captions on the coat.

**Lettering.** On papers only. Reel Hand 600 for thoughts, two or three words each. Reel Type for receipts.

**Truth.** A real case needs real sources, and nobody real is shown as guilty. Mark a guess with a question mark on the paper.

**Joins.** Cuts from pin to pin. `dip` when years pass.

**Mistakes.** Forty papers. A string over a face that matters. Lettering under a pin. Coloured comic pictures or a dotted trail: that is Living scrapbook. Halftone dots and scissor edges: that is Collage desk.
