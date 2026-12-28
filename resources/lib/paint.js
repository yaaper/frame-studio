/*
 * Frame Studio storybook paint: flat shapes without outlines, shaded with thousands of small dots, the way a printed picture book is
 * sprayed. People have big coats, small heads and soft limbs that bend like one stroke of a brush.
 */
;(function () {
  'use strict'
  const RM = window.RM
  const { svg } = RM
  const { lerp, clamp, mulberry } = RM.util
  const { css, mix } = RM.toon
  const N = (v) => +v.toFixed(1)
  const P = (x, y) => `${N(x)} ${N(y)}`
  const DUSK = '#2b1b3d'
  const deep = (c, t) => css(mix(c, DUSK, t))
  const warm = (c, t) => css(mix(c, '#ffe9c4', t))
  let serial = 0
  /** An oval of curves only, because numbers in arcs cannot simply be made larger. */
  const oval = (cx, cy, rx, ry) => `M${cx - rx} ${cy}C${cx - rx} ${cy - ry * 0.55} ${cx - rx * 0.55} ${cy - ry} ${cx} ${cy - ry}C${cx + rx * 0.55} ${cy - ry} ${cx + rx} ${cy - ry * 0.55} ${cx + rx} ${cy}C${cx + rx} ${cy + ry * 0.55} ${cx + rx * 0.55} ${cy + ry} ${cx} ${cy + ry}C${cx - rx * 0.55} ${cy + ry} ${cx - rx} ${cy + ry * 0.55} ${cx - rx} ${cy}Z`

  // ---- dots ----------------------------------------------------------------------------------
  const tiles = {}
  /** A tile of dots in one colour that get denser from left to right, as long as the shape it is for. Nothing in it repeats along the way. */
  function dots(colour, long, reach) {
    const key = `${colour} ${long} ${reach}`
    if (tiles[key]) return tiles[key]
    const c = document.createElement('canvas'); c.width = long; c.height = 260
    const g = c.getContext('2d'); const r = mulberry(long * 7 + 17); g.fillStyle = colour; const start = 1 - reach
    for (let i = 0; i < long * 260 * 0.085; i++) { const [x, y, q] = [r() * long, r() * 260, 0.7 + r() * 1.05]; const k = clamp((x / long - start) / reach); if (r() > k * k * (3 - 2 * k)) continue; for (const b of [0, 260]) if (y - b > -3) { g.beginPath(); g.arc(x, y - b, q, 0, 7); g.fill() } }
    return (tiles[key] = c.toDataURL('image/png'))
  }
  let brush = null
  /** Faint dry strokes that lie over every colour. */
  function strokes() {
    if (brush) return brush
    const c = document.createElement('canvas'); c.width = c.height = 420
    const g = c.getContext('2d'); const r = mulberry(3)
    for (let i = 0; i < 520; i++) { const [x, y, l] = [r() * 420, r() * 420, 40 + r() * 150]; g.strokeStyle = r() < 0.5 ? `rgba(255,244,220,${0.03 + r() * 0.05})` : `rgba(43,27,61,${0.02 + r() * 0.045})`; g.lineWidth = 1 + r() * 5; g.lineCap = 'round'; for (const a of [0, 420]) { g.beginPath(); g.moveTo(x - a, y); g.lineTo(x - a + l, y - l * 0.16); g.stroke() } }
    return (brush = c.toDataURL('image/png'))
  }
  const top = (node) => { let t = node; while (t.ownerSVGElement) t = t.ownerSVGElement; return t }
  function pattern(node, key, w, h, href, place) {
    const t = top(node); let p = t.querySelector(`pattern[data-dots="${key}"]`)
    if (!p) { p = svg('pattern', Object.assign({ id: `paint-${++serial}`, 'data-dots': key, width: w, height: h, patternUnits: 'userSpaceOnUse' }, place ? { patternTransform: place } : {}), svg('defs', {}, t)); svg('image', { href: href(), width: w, height: h }, p) }
    return `url(#${p.id})`
  }
  const grain = (node) => pattern(node, 'strokes', 420, 420, strokes)

  /** One painted piece: colour, strokes, and dots that thicken toward one side. `from` is the angle the shadow comes from. */
  function piece(root, d, colour, { shade = deep(colour, 0.5), from = 60, box, reach = 0.75 } = {}) {
    const g = svg('g', {}, root)
    let fill = css(colour)
    if (reach > 0 && box) {
      const [x, y, w, h] = box; const a = (from * Math.PI) / 180; const long = (Math.abs(Math.cos(a)) * w + Math.abs(Math.sin(a)) * h) / 2; const [mx, my] = [x + w / 2, y + h / 2]; const p = (u) => [mx + Math.cos(a) * u, my + Math.sin(a) * u]
      const [[x1, y1], [x2, y2]] = [p(long * (1 - 2 * reach)), p(long)]; const id = `tone-${++serial}`
      const l = svg('linearGradient', { id, gradientUnits: 'userSpaceOnUse', x1: N(x1), y1: N(y1), x2: N(x2), y2: N(y2) }, svg('defs', {}, g)); svg('stop', { offset: 0, 'stop-color': fill }, l); svg('stop', { offset: 1, 'stop-color': css(mix(colour, shade, 0.62)) }, l); fill = `url(#${id})`
    }
    const face = svg('path', { d, fill }, g)
    const over = svg('path', { d, fill: grain(root) }, g)
    const bands = []
    if (reach > 0 && box) {
      const [x, y, w, h] = box; const a = (from * Math.PI) / 180; const half = (Math.abs(Math.cos(a)) * w + Math.abs(Math.sin(a)) * h) / 2; const long = clamp(Math.ceil(half / 32) * 64, 64, 2600)
      const colours = css(mix(colour, shade, 0.8)); const at = `translate(${P(x + w / 2, y + h / 2)}) rotate(${N(from)}) translate(${N(half - long)} 0)`
      bands.push(svg('path', { d, fill: pattern(root, `${colours} ${at} ${long}`, long, 260, () => dots(colours, long, reach), at) }, g))
    }
    const one = { g, face, at(t) { g.setAttribute('transform', t); return one }, shape(d2) { for (const n of [face, over, ...bands]) n.setAttribute('d', d2); return one }, paint(c) { face.setAttribute('fill', css(c)); return one } }
    return one
  }
  /** Paints plain SVG shapes. On a shape or its group: data-shade (colour of the dots), data-from (angle the shadow comes from), data-reach (0 to 1). */
  function gouache(ctx, q, opt = {}) {
    const roots = typeof q === 'string' ? ctx.$$(q) : [].concat(q)
    if (!roots.length) throw new Error(`Nothing to paint for ${q}`)
    const shapes = roots.flatMap((r) => (typeof r.getTotalLength === 'function' ? [r] : Array.from(r.querySelectorAll('path,rect,circle,ellipse,polygon')))).filter((e) => !e.closest('defs,clipPath,mask,[data-ready],[data-plain]'))
    for (const node of shapes) {
      const from = (k) => { for (let e = node; e && e.tagName !== 'svg'; e = e.parentNode) if (e.getAttribute && e.getAttribute(k) != null) return e.getAttribute(k); return null }
      const fill = from('fill')
      if (!fill || fill === 'none' || fill.startsWith('url')) continue
      const b = node.getBBox(); let d = node.getAttribute('d'); const v = (k) => parseFloat(node.getAttribute(k) || 0)
      if (!d) {
        if (node.tagName === 'rect') { const [x, y, w, h, r] = [v('x'), v('y'), v('width'), v('height'), Math.min(v('rx'), v('width') / 2, v('height') / 2)]; d = r ? `M${P(x + r, y)}H${N(x + w - r)}Q${P(x + w, y)} ${P(x + w, y + r)}V${N(y + h - r)}Q${P(x + w, y + h)} ${P(x + w - r, y + h)}H${N(x + r)}Q${P(x, y + h)} ${P(x, y + h - r)}V${N(y + r)}Q${P(x, y)} ${P(x + r, y)}Z` : `M${P(x, y)}H${N(x + w)}V${N(y + h)}H${N(x)}Z` }
        else if (node.tagName === 'polygon') d = `M${node.getAttribute('points').trim()}Z`
        else { const [cx, cy, rx, ry] = [v('cx'), v('cy'), v('rx') || v('r'), v('ry') || v('r')]; d = `M${P(cx - rx, cy)}A${N(rx)} ${N(ry)} 0 1 1 ${P(cx + rx, cy)}A${N(rx)} ${N(ry)} 0 1 1 ${P(cx - rx, cy)}Z` }
      }
      const g = svg('g', { 'data-ready': 1 })
      for (const k of ['class', 'id', 'data-el', 'data-ov', 'data-depth', 'transform', 'opacity', 'style', 'clip-path']) if (node.getAttribute(k) != null) g.setAttribute(k, node.getAttribute(k))
      node.parentNode.insertBefore(g, node)
      piece(g, d, fill, { shade: from('data-shade') || opt.shade || deep(fill, 0.5), from: Number(from('data-from') ?? opt.from ?? 60), reach: Number(from('data-reach') ?? opt.reach ?? 0.7), box: [b.x, b.y, b.width, b.height] })
      node.remove()
    }
    return ctx
  }

  // ---- people --------------------------------------------------------------------------------------
  const HAIR = {
    short: 'M-1.02 .1C-1.2 -.9 -.6 -1.24 .1 -1.2C.8 -1.16 1.08 -.7 .92 -.3C.5 -.62 -.1 -.6 -.5 -.36C-.62 -.1 -.7 .2 -.74 .4Z', bob: 'M-1.06 .84C-1.4 -.6 -.8 -1.3 .1 -1.24C.9 -1.2 1.16 -.7 .96 -.24C.5 -.56 0 -.54 -.36 -.3C-.3 .2 -.34 .6 -.44 .9Z',
    long: 'M-.7 2C-1.7 1 -1.4 -1.3 .1 -1.24C.9 -1.2 1.16 -.7 .96 -.24C.5 -.56 0 -.54 -.36 -.3C-.2 .6 -.1 1.4 -.2 2.1Z', bun: 'M-1.02 .1C-1.2 -.6 -.9 -1 -.6 -1.14C-1.1 -1.7 -.3 -2.1 .06 -1.66C.2 -1.46 .14 -1.3 .02 -1.22C.8 -1.2 1.08 -.7 .92 -.3C.5 -.62 -.1 -.6 -.5 -.36C-.62 -.1 -.7 .2 -.74 .4Z',
    curly: 'M-.9 .5C-1.5 .4 -1.5 -.2 -1.2 -.36C-1.5 -.9 -1 -1.3 -.7 -1.1C-.6 -1.6 0 -1.6 .16 -1.3C.6 -1.6 1.1 -1.2 .98 -.9C1.3 -.7 1.2 -.3 .94 -.26C.5 -.6 -.1 -.56 -.44 -.3Z', tuft: 'M-.3 -.94C-.2 -1.5 .2 -1.5 .3 -1.3C.5 -1.4 .6 -1.1 .4 -.92Z'
  }
  HAIR.ponytail = `${HAIR.short}M-.9 -.5C-1.9 -.7 -2 .7 -1.7 1.3C-1.4 .9 -1.3 .2 -.8 .06Z`; HAIR.side = HAIR.short
  const HATS = {
    beanie: ['M-1.1 -.28C-1.2 -1.3 -.5 -1.66 .06 -1.62C.7 -1.6 1.14 -1.1 1.02 -.36C.4 -.6 -.4 -.56 -1.1 -.28Z', 'M-1.2 -.16C-.5 -.56 .5 -.6 1.12 -.24L1.08 -.58C.4 -.86 -.5 -.84 -1.18 -.5Z'], hood: ['M-1.2 1.2C-1.7 -.4 -1.1 -1.7 .16 -1.6C1.2 -1.5 1.24 -.7 1.04 -.36C.6 -.9 -.2 -.86 -.5 -.3C-.7 .2 -.5 .8 -.3 1.2Z'],
    fedora: ['M-.8 -.7C-.9 -1.5 -.5 -1.8 -.06 -1.64C.3 -1.82 .9 -1.6 .84 -.76Z', 'M-1.7 -.36C-1 -.86 .9 -1 1.7 -.5C1 -.32 -.9 -.24 -1.7 -.36Z'], cap: ['M-1.06 -.46C-1.1 -1.3 -.5 -1.56 .04 -1.52C.7 -1.5 1.1 -1 .98 -.56Z', 'M.5 -.72C1.1 -.86 1.6 -.66 1.7 -.44C1.3 -.46 .9 -.46 .5 -.44Z']
  }
  for (const [k, v] of Object.entries({ straw: 'fedora', tophat: 'fedora', flatcap: 'cap', helmet: 'beanie', hardhat: 'beanie', bonnet: 'hood', pilot: 'beanie', chef: 'beanie', crown: 'cap' })) HATS[k] = HATS[v]
  const scale = (d, r) => d.replace(/-?\d*\.?\d+(?:e-?\d+)?/g, (v) => N(parseFloat(v) * r))

  function skin(o, g, H, seed) {
    const root = svg('g', {}, g); const farBack = svg('g', {}, root); const R = H * LOOK.build[o.build in LOOK.build ? o.build : 'adult'].head
    const sleeve = o.sleeve || o.shirt; const W = H * 0.1 * o.girth; const T = LOOK.build[o.build in LOOK.build ? o.build : 'adult'].torso * H
    /** A limb is one soft stroke through its joint, thick at the start and thin at the end. */
    const limb = (a, b, c, r0, r1) => { const out = []; const back = []; const q = [2 * b[0] - (a[0] + c[0]) / 2, 2 * b[1] - (a[1] + c[1]) / 2].map((v, i) => lerp(b[i], v, 0.55)); for (let i = 0; i <= 10; i++) { const t = i / 10; const u = 1 - t; const x = u * u * a[0] + 2 * u * t * q[0] + t * t * c[0]; const y = u * u * a[1] + 2 * u * t * q[1] + t * t * c[1]; const dx = 2 * u * (q[0] - a[0]) + 2 * t * (c[0] - q[0]); const dy = 2 * u * (q[1] - a[1]) + 2 * t * (c[1] - q[1]); const l = Math.hypot(dx, dy) || 1; const r = lerp(r0, r1, t); out.push(P(x - (dy / l) * r, y + (dx / l) * r)); back.unshift(P(x + (dy / l) * r, y - (dx / l) * r)) } return `M${out.join('L')}A${N(r1)} ${N(r1)} 0 0 0 ${back[0]}L${back.join('L')}A${N(r0)} ${N(r0)} 0 0 0 ${out[0]}Z` }
    const soft = (c, r) => piece(root, 'M0 0Z', c, { reach: 0 , r })
    const hand = (c) => piece(root, scale(oval(0, 0.1, 0.72, 0.84), H * 0.024), c, { reach: 0 })
    const shoe = (c) => piece(root, scale('M-.7 -.9C-.9 0 -.9 .5 -.8 .6L1.6 .6C1.9 .1 1.2 -.3 .6 -.4L.4 -.9Z', H * 0.032), c, { reach: 0 })
    const [armL, handL, legL, shoeL, legR, shoeR] = [soft(deep(sleeve, 0.28)), hand(deep(o.gloves || o.skin, 0.2)), soft(deep(o.trousers, 0.25)), shoe(deep(o.shoes, 0.2)), soft(o.trousers), shoe(o.shoes)]
    const outfit = o.outfit === 'none' ? 'shirt' : o.outfit
    const [drop, wide] = { coat: [0.25, 1.75], robe: [0.34, 1.7], dress: [0.25, 2], labcoat: [0.22, 1.5], apron: [0.12, 1.3], suit: [0.05, 1.12], uniform: [0.06, 1.12] }[outfit] || [0.03, 1.05]
    const stack = []; const lay = (d, c, box, more) => { const x = piece(root, d, c, Object.assign({ box }, more)); stack.push(x); return x }
    const [b, q] = [H * drop, W * wide]
    const body = `M${P(-W * 0.3, -T * 1.06)}C${P(-W * 1.15, -T * 1.02)} ${P(-W * 1.25, -T * 0.5)} ${P(-q, b)}C${P(-q * 0.4, b + H * 0.022)} ${P(q * 0.5, b + H * 0.022)} ${P(q * 0.96, b)}C${P(W * 1.15, -T * 0.5)} ${P(W * 0.95, -T * 1.02)} ${P(W * 0.34, -T * 1.06)}Z`
    const cloth = lay(body, o.shirt, [-q, -T * 1.06, q * 2, T * 1.06 + b], { from: 155, reach: 0.72 })
    if (outfit === 'apron') lay(`M${P(-W * 0.2, -T * 0.7)}L${P(W * 0.8, -T * 0.7)}L${P(q * 0.86, b * 0.86)}L${P(-q * 0.5, b * 0.9)}Z`, o.accent, [-q, -T, q * 2, T + b], { from: 155, reach: 0.4 })
    if (['coat', 'uniform', 'suit'].includes(outfit)) for (let i = 0; i < 3; i++) { const x = lay(scale(oval(0, 0, 1, 1), H * 0.0075), warm(o.accent, 0.25), null, { reach: 0 }); x.off = [W * 0.42, -T * (0.62 - i * 0.24)] }
    if (o.extras.includes('scarf')) { lay(`M${P(-W * 0.62, -T * 1.12)}C${P(-W * 0.2, -T * 0.94)} ${P(W * 0.4, -T * 0.94)} ${P(W * 0.66, -T * 1.12)}L${P(W * 0.58, -T * 0.9)}C${P(W * 0.3, -T * 0.8)} ${P(-W * 0.3, -T * 0.8)} ${P(-W * 0.6, -T * 0.92)}Z`, o.accent, [-W, -T * 1.1, W * 2, T * 0.3], { from: 120, reach: 0.4 }); lay(`M${P(-W * 0.5, -T * 0.94)}L${P(-W * 0.1, -T * 0.9)}L${P(-W * 0.3, -T * 0.36)}L${P(-W * 0.72, -T * 0.4)}Z`, o.accent, [-W, -T, W, T * 0.6], { from: 90, reach: 0.4 }) }
    const neck = piece(root, `M${P(-H * 0.016, 0)}L${P(H * 0.018, 0)}L${P(H * 0.02, H * 0.05)}L${P(-H * 0.02, H * 0.05)}Z`, deep(o.skin, 0.16), { reach: 0 })
    const head = []; const add = (d, c, box, more) => { const x = piece(root, scale(d, R), c, Object.assign({ box: box && box.map((v) => v * R) }, more)); head.push(x); return x }
    if (o.hair === 'long' || o.hair === 'bob') add(o.hair === 'long' ? 'M-1.1 2.2C-1.6 .4 -1.4 -1.1 0 -1.2C1 -1.1 .9 .2 .5 1Z' : 'M-1.1 .9C-1.5 -.4 -1.2 -1.1 0 -1.2C1 -1.1 .8 .4 .3 .8Z', deep(o.hairColor, 0.2), null, { reach: 0 })
    add('M-.94 -.1C-.96 -.9 -.4 -1.1 .1 -1.08C.72 -1.04 1 -.6 .96 -.1C1.16 .1 1.14 .3 .92 .32C.86 .8 .5 1.1 .06 1.1C-.5 1.1 -.92 .7 -.94 -.1Z', o.skin, [-1, -1.1, 2, 2.2], { from: 155, reach: 0.4, shade: deep(o.skin, 0.32) })
    add(oval(0.5, 0.34, 0.24, 0.17), mix(o.skin, '#e0533a', 0.42), null, { reach: 0 })
    const eyes = [add(oval(0, 0, 0.09, 0.125), '#2a1a22', null, { reach: 0 }), add(oval(0, 0, 0.09, 0.125), '#2a1a22', null, { reach: 0 })]
    eyes[0].off = [0.2, -0.08]; eyes[1].off = [0.68, -0.08]
    const mouth = svg('path', { fill: 'none', stroke: deep(o.skin, 0.72), 'stroke-width': N(R * 0.08), 'stroke-linecap': 'round' }, root)
    if (o.extras.includes('beard')) add('M-.94 0C-.6 .3 -.2 .3 .2 .42C.5 .3 .8 .3 .96 .3C1 1 .6 1.8 0 1.7C-.7 1.6 -.96 .8 -.94 0Z', o.hairColor, [-1, 0, 2, 1.8], { from: 120, reach: 0.4 })
    if (o.extras.includes('glasses')) for (const e of [0.2, 0.68]) svg('circle', { cx: N(e * R), cy: N(-0.08 * R), r: N(R * 0.23), fill: 'none', stroke: deep(o.hairColor, 0.5), 'stroke-width': N(R * 0.055) }, eyes[0].g.parentNode === root ? head[head.length - 1].g : root)
    if (o.hair !== 'none') { if (!HAIR[o.hair]) throw new Error(`Unknown hair "${o.hair}". Known: none, ${Object.keys(HAIR).join(', ')}`); add(HAIR[o.hair], o.hairColor, [-1.2, -1.3, 2.4, 1.8], { from: 155, reach: 0.4 }) }
    if (o.hat !== 'none') { if (!HATS[o.hat]) throw new Error(`Unknown hat "${o.hat}". Known: none, ${Object.keys(HATS).join(', ')}`); HATS[o.hat].forEach((d, i) => add(d, i ? o.accent : o.hatColor, [-1.2, -1.6, 2.4, 1.4], { from: 155, reach: 0.4 })) }
    const front = svg('g', {}, root)
    const armR = piece(root, 'M0 0Z', warm(sleeve, 0.06), { reach: 0 }); const handR = hand(o.gloves || o.skin)
    const over = svg('g', {}, root)
    function draw(j) {
      const { t, s, f, hip, sh, lean } = j; const sq = lerp(0.6, 1, j.sq)
      const put = (x, a, r = 0) => x.at(`translate(${P(...a)}) rotate(${N(r)}) scale(${f} 1)`)
      legL.shape(limb(j.hipL, j.kneeL, j.footL, H * 0.034, H * 0.02)); legR.shape(limb(j.hipR, j.kneeR, j.footR, H * 0.036, H * 0.021)); put(shoeL, j.footL, clamp(j.bendL * 0.25, 0, 24) * f); put(shoeR, j.footR, clamp(j.bendR * 0.25, 0, 24) * f)
      const at = `translate(${P(...hip)}) rotate(${N(lean * f)}) scale(${N(f * 100 * sq) / 100} 1)`
      for (const x of stack) x.at(x.off ? `${at} translate(${P(...x.off)})` : at)
      put(neck, [j.neck[0], j.neck[1] - H * 0.016], (lean + s.head * 0.4) * f)
      const face = `translate(${P(...j.hc)}) rotate(${N(((j.ha * 180) / Math.PI) * f)}) scale(${N(f * 100 * sq) / 100} 1)`
      const blink = (t * 0.23 + (seed % 97) / 97) % 1 > 0.975 ? 0.12 : 1
      for (const x of head) x.at(x.off ? `${face} translate(${P((x.off[0] + 0.08 * clamp(s.lookX, -1, 1)) * R, (x.off[1] + 0.07 * clamp(s.lookY, -1, 1)) * R)}) scale(1 ${N(blink * 10) / 10})` : face)
      const open = RM.open(s, t, seed); const [mx, my, w, bow] = [R * 0.46, R * 0.5, R * 0.17, R * 0.14 * s.mood]
      mouth.setAttribute('transform', face); mouth.setAttribute('fill', open > 0.08 ? '#5a1c2a' : 'none')
      mouth.setAttribute('d', open > 0.08 ? `M${P(mx - w, my)}Q${P(mx, my - R * 0.03)} ${P(mx + w, my)}Q${P(mx, my + open * R * 0.4)} ${P(mx - w, my)}Z` : `M${P(mx - w, my - bow * 0.4)}Q${P(mx, my + bow)} ${P(mx + w, my - bow * 0.4)}`)
      const from = (k) => [sh[0] + f * k * W * sq, sh[1] + H * 0.03]
      armL.shape(limb(from(0.5), j.eL, j.hL, H * 0.03, H * 0.021)); armR.shape(limb(from(-0.35), j.eR, j.hR, H * 0.033, H * 0.022)); put(handL, j.hL); put(handR, j.hR)
    }
    return { front, farBack, over, draw, recolor: (c) => cloth.paint(c || o.shirt) }
  }
  const TOON = RM.looks.toon
  const LOOK = {
    build: { adult: { head: 0.066, neck: 0.024, torso: 0.33, arm: [0.17, 0.155], leg: [0.2, 0.2], stoop: 0 }, child: { head: 0.1, neck: 0.016, torso: 0.3, arm: [0.14, 0.13], leg: [0.17, 0.17], stoop: 0 }, elder: { head: 0.068, neck: 0.02, torso: 0.32, arm: [0.165, 0.15], leg: [0.19, 0.19], stoop: 14 } },
    poses: Object.assign({}, TOON.poses), dress: TOON.dress, hips: 0.022, sole: 0.02,
    defaults: Object.assign({}, TOON.defaults, { skin: '#e2a883', shirt: '#c65b3f', trousers: '#3a2c4e', shoes: '#2b1d33', accent: '#e9b44c', hairColor: '#4a2f3a', hatColor: '#2f6f73' }), skin, extend: TOON.extend
  }
  RM.looks.gouache = LOOK
  RM.extras.push((ctx) => { ctx.gouache = (q, opt) => gouache(ctx, q, opt) })
})()
