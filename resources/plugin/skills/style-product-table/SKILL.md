---
name: style-product-table
description: The Product table look. An app or product on a bright studio table, simple solid things, a live screen and very few words. Load for any project whose style is product-table.
---
# Product table

**What it is.** The problem lies on the table as a pile of things. The product takes them, one by one, and there is order. Read `reference/model.md` before the first scene.

**Ask what is real.** Use the name, the colours and the features from the story and nothing else. Never invent numbers, reviews, awards or customers. If the person gave a colour, it is the colour of the plinth.

**The table.** `light: 'studio'`, ground and `back` in one pale tone, a round plinth in the main colour. Air around it. `blur: 0.3`.

**The phone** is a `slab` with a `card` on its front, painted with `live: true`, so that the screen reacts while things happen. See `reference/example.html`. Draw a simple, honest version of the real screen: one title, one list or grid, one button. Text at least 5% of the width of the screen. For other products build the thing itself from a few solid shapes.

**Things stand for data.** Blocks for appointments, envelopes for messages, coins for money, boxes for orders. Five colours at most, each with a meaning. They fall, bounce once, line up, go in.

**Movement.** Exact and light: `power3.out` to arrive, `back.out(1.6)` for small things, a stagger of 0.06 to 0.15 s. No `s.step`. The camera comes closer in one slow move.

**Words.** Reel Text 800, 100 to 130 px, top left, two to four words, twice in a scene at most. A claim before, the result after. No voice is needed. Leave the captions to the app if there is one.

**Structure of a launch film.** The mess, the product arrives, one thing it does, the result, name and where to get it. 15 to 30 seconds.

**Joins.** Cuts on movement, `push`.

**Mistakes.** A phone that only turns. Unreadable screens. Glass, glow and purple. Five features. Words like “seamless”.
