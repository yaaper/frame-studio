---
name: style-horizon
description: The Horizon look. One painted landscape that stays where it is while mornings, storms, winters and a hundred years pass over it, with something tiny on the ridge. Load for any project whose style is horizon.
---
# Horizon

**What it is.** One place and a lot of time. The picture never changes its frame. The light, the weather and the small things on the ridge do.

**One place for the whole film.** The ridge lies at about 65% of the height, the sky takes everything above. Decide in the first scene what stands on it, and keep the same numbers in all scenes. Two things are enough, such as a house and a tree. The story is what comes and goes between them.

**Paint.** The sky is 5,600 strokes on a canvas. They never move: only their colour does, worked out from the height, the light and a cloud noise that lies on a ceiling running away to the horizon. Short thin strokes far away, long wide ones above. The land has three layers, with haze in front of each. Take `slow()` from the example: it paints fifteen times a second.

**Times of day** are plain lists of colours: three for the sky, two for the clouds, four for the ground, one for leaves, one for the sun. `MORNING SUMMER STORM WINTER NIGHT GOLD` are ready. Make new ones the same way. Hold each for half a second to a second and take 0.5 between two. Slower films need fewer.

**Light.** One sun, and everything obeys it: the bright side of clouds, walls and leaves, and long shadows towards us. It sets on the right and comes back on the left. At night the stars draw arcs.

**Tiny things.** People are 65 to 95 px tall, painted with `soul()`: a coat in one clear colour, a head, two legs. No faces. Somebody who matters keeps the colour of the coat for life. Things age: the tree has an age from 0 to 1, the house can fall.

**Camera.** None, or 3% in over a whole scene. Never pan.

**Lettering.** Reel Serif, white, 92 px, centred high in the sky: a year, nothing more. Captions lie on the grass, so keep it calm there.

**Movement.** Weather is fast, people are slow. Let one thing rest while everything else hurries.

**Story shape.** It begins, it is full, it empties, the last light goes out, morning. The turn is who is still there.

**Joins.** Cuts from sky to sky at the same horizon, `crossfade` for a jump of years.

**Mistakes.** Flat empty skies. Things that grow too large. Every weather in one scene without a story. A second place. Dramatic people.
