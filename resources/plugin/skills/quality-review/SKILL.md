---
name: quality-review
description: Reviewing rendered frames and fixing what is actually wrong. Load when asked to review a film or repair a scene.
---
# Review

Look at every sheet in `review/`. Each shows one scene at five moments, left to right. Judge what is in the picture, not what the code intends.

First the opening. Look at the first picture of the first sheet as someone who is scrolling past: does it show something odd, large and clear, that makes them want to know more? If not, fix that before anything else.

Ask of each scene:
1. Covered with a hand for text, is it clear what is happening?
2. Is anything cut off, overlapping by accident, floating off the ground, or outside the frame?
3. Is lettering readable at phone size, and clear of the caption band?
4. Do the five frames differ? If three look the same, the scene is dead.
5. Is each person the same person as in the last scene?
6. Is there one subject, large enough, with quiet space around it?
7. Is every face clear? A shaft, arm or prop must pass beside a face, never across it.
8. Does the accent colour sit only on the thing that matters?

Fix the worst three problems in the film, not twenty small ones. Edit the scene file in place, keep element ids and `duration`, and leave good scenes untouched.

Common causes:
- A figure floats: its `y` does not match the ground line.
- A prop is behind a body: use `behind: false`, or draw it later.
- An empty first frame: elements start at opacity 0 with a late entrance. Start them visible.
- A blank scene: an exception during build. Check selectors and ids.
