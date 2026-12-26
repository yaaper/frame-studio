---
name: motion-design
description: Timing, weight, acting and camera for animated scenes. Load before animating or when a scene feels stiff, busy, floaty or slow.
---
# Motion

**Every move has a cause.** Write down why something moves. "To look alive" is not a reason. Idle breathing and blinking on figures is built in, so do not add more.

**Order the moves.** One lead at a time. Eyes, then head, then body, then hands. Start the next move when the last is about two thirds done. All at once is noise, strictly one after another is a robot.

**Hands arrive.** Whoever touches, takes, gives or knocks uses `fig.reach` to the exact point. The hand gets there, stops for a tenth of a second, and only then does the thing move. When something changes hands, both hold it for a moment.

**Anticipate and settle.** A reach starts with a small lean back (0.15 s). A landing overshoots a little and settles. Big moves need both, small moves need neither.

**Arrivals are slow, exits are quick.** Exits take about half as long as entrances.

**Contrast in speed** is what reads as craft: a fast 0.25 s action after a held second beats four medium moves.

**Camera.** At most one camera move per scene, and many scenes need none. It moves for a reason: toward a feeling, with a walk, or back to show scale. Total zoom between 1.0 and 1.25. Slow means 3 to 6 seconds. Never drift at random.

**With a voice, the picture follows the words.** The task lists when each word is said. What is named appears, moves or is looked at on its word, at most 0.1 s before it. Ask for the moment in code, `s.said('ticket')`, never as a number. One or two such hits in a scene. If every word gets one, none of them counts.

**Text lands and then stays still.** Time on screen: 0.5 s plus 0.3 s for each word.

**Mouths follow the voice.** When the one who is drawn is the one who speaks, `fig.talk({ at, dur })` for as long as they are seen speaking. The mouth takes its shape from the loudness of the recording. When a narrator speaks about somebody, that mouth stays shut.

**Nothing stands still for more than two seconds.** The app measures it. Breathing does not count, a glance, a hand or a change of light does.

**Keep the last third alive.** Most weak scenes finish their animation in the first second and then sit there. Put the scene's main action between 35% and 75% of its length.

**Carry the state over.** The first frame of a scene shows the state the last scene ended in: same side, same hand, same open door. Only then does something new happen.

**Match cuts.** End one scene and start the next with the same shape, direction or position where the story allows: a falling coin to a setting sun, a walk leaving right to a walk entering left.

Fixes: "stiff" means missing overlap, so offset the parts. "Floaty" means eases too long, so shorten them and plant the feet. "Busy" means two leads, so remove one. "Slow" means shorten the scene, not the eases.
