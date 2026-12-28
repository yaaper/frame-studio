---
name: style-cutaway
description: The Cutaway look. One object cut open on a bare table, with parts that move and thin lines that name them. Load for any project whose style is cutaway.
---
# Cutaway

**What it is.** One thing lies on a table, sawn in half, and still works. We finally see why it does what it does. Read `reference/model.md` before the first scene.

**One object.** The whole film is about it. Build it once, exactly, as a function that every scene uses. Look up how it really works and which part moves first. If you are not sure, leave the part out: a wrong part is worse than a missing one.

**The cut.** `world: { cut: [1, 0, 0, 0] }` takes away everything with `cut: true` on the side of x > 0. Cut surfaces have one colour (`cutColor`, a warm red), a second material has `cut: 2` and `cutColor2`. Things that should stay whole, such as a key, a pin or a spring, are not cut. Only closed shapes can be cut. A hole goes into the outline of a `slab`, joined to its edge with a hair-thin slit on the side away from the camera.

**Table and light.** `light: 'studio'`, a ground and a `back` in the same pale colour. No room, no props. The object fills two thirds of the width.

**Movement is the explanation.** Slowly, one thing after the other: the key goes in, a pin rises, the next. Then hold still for the moment that counts. Use `ease: 'power2.inOut'`. No `s.step`.

**Labels.** `m.pin` with `line: true`, in Reel Text 700, 42 to 50 px, above or below the object and never on it. One or two words. At most two at a time, each on the word that says it, and gone when the next thing happens.

**Camera.** Nearly from the side of the cut, 7 to 17 degrees up. Close for the decisive part, back out for the whole. Three moves in a scene at most.

**Explain.** Question, the obvious wrong answer, the part nobody knows, the moment when everything lines up, what follows from it.

**Joins.** Cuts on the same view, or none.

**Mistakes.** Everything moving at once. Labels on small things nobody asked about. Dark metal on a dark ground. A cut that shows no inside.
