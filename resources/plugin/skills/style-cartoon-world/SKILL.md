---
name: style-cartoon-world
description: The Cartoon world look. Outlined cartoon people in small built sets with a moving camera, a date in the corner and spoken captions. Load for any project whose style is cartoon-world.
---
# Cartoon world

**What it is.** A voice tells a true story and every sentence gets its own small set. Each scene is built with `s.world` and seen by one camera that keeps moving. Read "World" and "Cartoon people" in reference/kit.md.

**Story shape.** Open today, with the odd fact, in under four seconds. Then jump back: each chapter is a year or a place, with a stamp `<p class="stamp" data-el="stamp">1868</p>` in its first scene. Facts arrive one per scene. End back in the present with what is still true. A 45 second film has 9 to 12 scenes of 2.5 to 5 seconds.

**Accuracy.** Use only facts you are sure of. Never invent a name, a quote or a number. If a date or number is uncertain, say it in general words ("in the 1700s") and do not stamp it.

**Set.** Ground, one main building or object, two or three small things, and something far away. Six to twelve builders are enough. Put something close to the lens at one edge, the people in the middle, the big thing behind. Real sizes, in metres: a person 1.7, a door 2, a house 5 to 8 wide.

**Things with a shape of their own** (a ship, a bicycle, an engine) are drawn in SVG and placed with `w.stand`. Outline `#1a0a1c`, 8 to 10 px when drawn about 600 px tall, flat colour with one soft gradient. Draw them well: this is what the scene is about.

**Camera.** Every scene has one move, from first frame to last, 1 to 4 metres long, `sine.inOut`. Push in for a detail or a feeling, rise or pull back for scale, slide sideways with a walk. Change the height between scenes: ground level, eye level, from above. Eye level is 1.3 to 1.6 with the look point at chest height. The subject ends large: a person fills half the frame height or more.

**Light.** One `time` per place: day for facts, golden or sunset for old days, night for danger, grey for loss, morning for the present. Neighbouring chapters differ.

**People.** `look: "toon"`. Tell them apart by hat, outfit and colour. Dress for the year and the job. Let them react with `brow`, `mood`, `emote` and `talk`. Two people face each other and do something with their hands. The person speaking is not the narrator, so keep `talk` short.

**Captions.** The app shows the spoken words, large and in capitals, near 71% of the height. Keep faces above 62%. Never write those words in the scene.

**Joins.** Cuts inside a chapter. `blur` when the year or place jumps, 0.4 s.

**Mistakes.** A still camera. A person alone on an empty field. The same framing twice in a row. Heads cut by the top edge after a push-in: check the last frame. Props floating because `y` is wrong. Labels on everything.
