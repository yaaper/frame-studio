---
name: style-glass
description: The Glass look. Thick polished glass on a pale coloured table in real light, bending and sorting what lies under it, with coloured light beside it. Load for any project whose style is glass.
---
# Glass

**What it is.** A solid piece of glass that changes what one sees through it. Outside it is the world as it was, inside it is what the product makes of it. Read `reference/model.md` before the first scene.

**Ask what is real.** Name, functions and colours come from the story. No invented numbers or reviews, and no interface that belongs to somebody else: round icons, a tick, simple marks, plain sheets.

**The table.** One pale warm colour, `#f2b49a`, for ground and `back`, `shadow: false`. `light: 'studio'` with `power` 1.25 and `fill` 0.4, or everything burns out. The sun stands behind on the left, so that shadows and light fall towards us.

**The glass is a trick in five parts.** All are in the example.
1. A `slab` of `stuff: 'glass'`, 0.23 thick, aqua, `clear` 0.42: this is the edge one sees.
2. On top of it a `card` with `live: true` that paints what lies behind, 4% larger, from the true place of the camera. It is not transparent. It has the colour of the table and a breath of aqua.
3. A rim 0.125 wide in which the same things are painted again, 22% larger. That is what bent light looks like.
4. A thin white tube around the upper edge and a teal one around the lower.
5. On the table a tinted shadow with a bright line in it, soft and shifted away from the sun.

The card has `live: true` and is painted after everything has moved, so the picture in the glass always fits its place.

**Two worlds.** Every thing has a messy and an orderly place. When the edge of the glass has passed it, it goes from one to the other, inside the glass only. What sticks out stays crooked. That broken edge is the picture people remember.

**Coloured light.** When the glass rises, the colours in it fall onto the table as soft stripes. Keep that for the end.

**Things.** Paper, buttons, one large icon or letter. Four strong colours, each with a meaning, never on the table itself.

**Movement.** Heavy and smooth: the glass takes 2.3 seconds and does not bounce. Small things follow with `back.out`, 0.07 apart.

**Camera.** From above, `up` 60, then down to 48 when the glass rises. `blur` 0.12.

**Lettering.** Reel Wide 500 at 112% width, 124 px, dark teal `#17444a`, two words, centred at the top. It comes and goes out of focus.

**Joins.** The glass slides over the next scene.

**Mistakes.** Frosted grey panels. Glow and violet. Glass with nothing behind it. A phone.
