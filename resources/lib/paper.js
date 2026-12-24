/*
 * Frame Studio paper theatre: everything is cut from coloured paper with scissors. Cuts are a little uneven and show the pale core of
 * the sheet, every layer throws its shadow on the one below, light is a sheet of tracing paper, and people are puppets with brass
 * pins at their joints. A piece is cut once and then only moved, the way paper is.
 */
;(function () {
  'use strict'
  const RM = window.RM
  const { svg } = RM
  const { lerp, clamp, hash, mulberry } = RM.util
  const { css, mix } = RM.toon
  const N = (v) => +v.toFixed(1)
  const P = (x, y) => `${N(x)} ${N(y)}`
  const NIGHT = '#0c1420'
  const CORE = '#f6ecd6'
  const pale = (c, t) => css(mix(c, CORE, t))
  const deep = (c, t) => css(mix(c, NIGHT, t))
  let serial = 0
  /** The cut edge: the pale core of the sheet, dimmer on dark paper, so it never looks like a drawn line. */
  const edge = (c) => { const [r, g, b] = RM.toon.rgb(css(c)); return pale(c, 0.16 + 0.3 * ((r * 0.3 + g * 0.59 + b * 0.11) / 255)) }

  // ---- the paper itself ------------------------------------------------------------------
  let tile = null
  /** Fibres and flecks, drawn once and laid over every piece. */
  function grain() {
    if (tile) return tile
    const c = document.createElement('canvas'); c.width = c.height = 320
    const g = c.getContext('2d'); const r = mulberry(41)
    for (let i = 0; i < 5200; i++) { g.fillStyle = r() < 0.5 ? `rgba(255,250,235,${0.05 + r() * 0.1})` : `rgba(8,12,24,${0.04 + r() * 0.1})`; g.fillRect(r() * 320, r() * 320, 1 + r() * 1.6, 1 + r() * 1.6) }
    for (let i = 0; i < 90; i++) { const [x, y, a, l] = [r() * 320, r() * 320, r() * 6.28, 8 + r() * 22]; g.strokeStyle = r() < 0.6 ? 'rgba(255,248,228,.13)' : 'rgba(10,14,26,.12)'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 3, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke() }
    return (tile = c.toDataURL('image/png'))
  }
  /** The pattern has to be in the same drawing as the pieces that use it. */
  function sheet(node) {
    let top = node; while (top.ownerSVGElement) top = top.ownerSVGElement
    let p = top.querySelector('pattern[data-paper]')
    if (!p) { p = svg('pattern', { id: `paper-${++serial}`, 'data-paper': 1, width: 320, height: 320, patternUnits: 'userSpaceOnUse' }, svg('defs', {}, top)); svg('image', { href: grain(), width: 320, height: 320 }, p) }
    return `url(#${p.id})`
  }
  /** Scissors: a smooth outline becomes short straight cuts that wander a little. */
  function snip(points, seed, size) {
    const r = mulberry(seed); const out = []
    const amp = clamp(size * 0.006, 0.5, 2.6)
    points.forEach(([x, y, corner], i) => { if (corner) return void out.push([x, y]); if (i % 2 && r() < 0.35) return; out.push([x + (r() - 0.5) * 2 * amp, y + (r() - 0.5) * 2 * amp]) })
    return `M${out.map((p) => P(...p)).join('L')}Z`
  }
  const probe = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  /** Points along a path, closer together where it bends. */
  function trace(d, step) {
    probe.setAttribute('d', d)
    const l = probe.getTotalLength(); const n = Math.max(6, Math.round(l / step)); const out = []
    for (let i = 0; i < n; i++) { const p = probe.getPointAtLength((i / n) * l); out.push([p.x, p.y]) }
    return out
  }
  const parts = (d) => d.split(/(?=M)/).filter((x) => x.trim())
  function cutPath(d, seed, step) {
    return parts(d).map((x, i) => { const pts = trace(x, step); const w = Math.max(...pts.map((p) => p[0])) - Math.min(...pts.map((p) => p[0])); const h = Math.max(...pts.map((p) => p[1])) - Math.min(...pts.map((p) => p[1])); return snip(pts, seed + i, Math.min(w, h)) }).join('')
  }
  /** One piece of paper. It is moved with `at(transform)`, and its shadow always falls the same way. */
  function piece(root, d, colour, { lift = 7, seed = 1, step = 12, raw = false, core = 1.8 } = {}) {
    const shape = raw ? d : cutPath(d, seed, step)
    const far = svg('path', { d: shape, fill: NIGHT, opacity: 0.13 }, root)
    const near = svg('path', { d: shape, fill: NIGHT, opacity: 0.26 }, root)
    const g = svg('g', {}, root)
    const face = svg('path', { d: shape, fill: css(colour), stroke: edge(colour), 'stroke-width': core, 'stroke-linejoin': 'round' }, g)
    svg('path', { d: shape, fill: sheet(root) }, g)
    const one = {
      g, face,
      at(t) { g.setAttribute('transform', t); near.setAttribute('transform', `translate(${N(lift * 0.5)} ${N(lift * 0.8)}) ${t}`); far.setAttribute('transform', `translate(${N(lift * 1.1)} ${N(lift * 1.9)}) ${t}`); return one },
      shape(d2) { for (const n of [far, near, face, g.lastChild]) n.setAttribute('d', d2); return one },
      paint(c) { face.setAttribute('fill', css(c)); face.setAttribute('stroke', edge(c)); return one },
      show(on) { for (const n of [far, near, g]) n.setAttribute('display', on ? 'inline' : 'none'); return one }
    }
    return one.at('')
  }
  function pin(root, r) {
    const g = svg('g', {}, root)
    svg('circle', { cx: r * 0.25, cy: r * 0.45, r, fill: NIGHT, opacity: 0.35 }, g)
    svg('circle', { r, fill: '#c9973a', stroke: '#8a6120', 'stroke-width': r * 0.18 }, g)
    svg('circle', { cx: -r * 0.3, cy: -r * 0.32, r: r * 0.32, fill: '#ffeab0' }, g)
    return g
  }

  // ---- anything drawn as plain shapes -------------------------------------------------------
  /** Turns plain SVG shapes into cut paper. On a shape: data-lift, how far it stands off the layer below. */
  function cut(ctx, q, opt = {}) {
    const roots = typeof q === 'string' ? ctx.$$(q) : [].concat(q)
    if (!roots.length) throw new Error(`Nothing to cut for ${q}`)
    const shapes = roots.flatMap((r) => (typeof r.getTotalLength === 'function' ? [r] : Array.from(r.querySelectorAll('path,rect,circle,ellipse,polygon')))).filter((e) => !e.closest('defs,clipPath,mask,[data-ready],[data-plain]'))
    shapes.forEach((node, i) => {
      const from = (k) => { for (let e = node; e && e.tagName !== 'svg'; e = e.parentNode) if (e.getAttribute && e.getAttribute(k) != null) return e.getAttribute(k); return null }
      const fill = from('fill')
      if (!fill || fill === 'none' || fill.startsWith('url')) return
      let l = 0
      try { l = node.getTotalLength() } catch { return }
      if (!l) return
      const step = clamp(l / 70, 7, 26)
      const n = Math.max(6, Math.round(l / step)); const pts = []
      const d0 = node.getAttribute('d')
      const g = svg('g', { 'data-ready': 1 })
      for (const k of ['class', 'id', 'data-el', 'data-ov', 'data-depth', 'transform', 'opacity', 'style', 'clip-path']) if (node.getAttribute(k) != null) g.setAttribute(k, node.getAttribute(k))
      node.parentNode.insertBefore(g, node)
      let d
      if (d0 && parts(d0).length > 1) d = cutPath(d0, hash(d0) % 99991, step)
      else {
        // Corners stay corners: points are taken along the line, and every corner is one of them.
        for (let k = 0; k < n; k++) { const p = node.getPointAtLength((k / n) * l); pts.push([p.x, p.y]) }
        if (node.tagName === 'rect') { const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((a) => parseFloat(node.getAttribute(a) || 0)); if (!node.getAttribute('rx')) for (const c of [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]) { let b = 0; pts.forEach((p, j) => { if (Math.hypot(p[0] - c[0], p[1] - c[1]) < Math.hypot(pts[b][0] - c[0], pts[b][1] - c[1])) b = j }); pts[b] = [...c, true] } }
        d = snip(pts, (hash(`${i}${d0 || node.outerHTML.slice(0, 80)}`) % 99991) + 1, Math.sqrt(l) * 6)
      }
      piece(g, d, fill, { lift: Number(from('data-lift') || opt.lift || 9), raw: true, core: opt.core || 2 })
      node.remove()
    })
    return ctx
  }

  // ---- people ---------------------------------------------------------------------------------
  const HAIR = {
    short: ['M-.8 -.1C-1 -1 -.4 -1.28 .1 -1.24C.6 -1.2 .72 -.9 .62 -.72C.2 -.86 -.2 -.8 -.42 -.52L-.5 .06Z'], side: ['M-.86 .3C-1 -.3 -.94 -.66 -.7 -.8L-.44 -.56L-.5 .28Z'],
    long: ['M-.7 1.5C-1.3 .4 -1.2 -1.2 .02 -1.26C.66 -1.24 .76 -.86 .62 -.68C.2 -.8 -.2 -.7 -.36 -.4L-.3 1.3Z'], bob: ['M-.82 .66C-1.2 -.3 -1 -1.22 .02 -1.26C.68 -1.24 .78 -.86 .62 -.62C.2 -.76 -.2 -.66 -.34 -.3L-.34 .62Z'],
    bun: ['M-.96 -.86C-1.5 -1.1 -1.2 -1.7 -.76 -1.5C-.4 -1.3 -.5 -.9 -.7 -.76Z', 'M-.78 0C-1 -1 -.4 -1.28 .1 -1.24C.6 -1.2 .72 -.9 .62 -.7C.2 -.86 -.2 -.76 -.4 -.44Z'], curly: ['M-.84 .2C-1.2 0 -1.2 -.4 -.98 -.56C-1.16 -.9 -.8 -1.2 -.56 -1.1C-.4 -1.44 .1 -1.4 .2 -1.2C.5 -1.4 .86 -1 .66 -.66C.3 -.8 0 -.72 -.3 -.5L-.44 .16Z'], tuft: ['M-.3 -.96C-.5 -1.4 -.1 -1.6 0 -1.34C.1 -1.66 .44 -1.4 .24 -.98Z']
  }
  HAIR.ponytail = ['M-.8 -.7C-1.6 -.8 -1.7 .4 -1.4 1.1L-1.1 .5C-1.2 0 -1 -.3 -.7 -.4Z', ...HAIR.short]
  const HATS = {
    cap: [['c', 'M-.86 -.62C-1 -1.3 -.5 -1.62 .06 -1.6C.62 -1.58 .86 -1.2 .74 -.72Z'], ['b', 'M-.88 -.56L-.86 -.8L.76 -.92L.8 -.66Z'], ['d', 'M.3 -.76C.8 -.86 1.2 -.7 1.3 -.5C1 -.52 .6 -.56 .3 -.58Z']],
    fedora: [['c', 'M-.7 -.7C-.8 -1.5 -.5 -1.76 -.16 -1.62C.1 -1.78 .7 -1.7 .66 -.8Z'], ['b', 'M-.74 -.66L-.74 -.92L.7 -1.02L.7 -.78Z'], ['c', 'M-1.36 -.44C-.9 -.8 .6 -1 1.36 -.62C1 -.44 -.8 -.36 -1.36 -.44Z']],
    tophat: [['c', 'M-.66 -.7L-.74 -2.2L.74 -2.3L.66 -.8Z'], ['b', 'M-.68 -.72L-.7 -1.02L.68 -1.12L.67 -.82Z'], ['c', 'M-1.16 -.52C-.8 -.78 .6 -.9 1.16 -.66C.8 -.5 -.7 -.42 -1.16 -.52Z']],
    flatcap: [['c', 'M-.94 -.5C-1.1 -1.2 -.4 -1.44 .2 -1.36C.8 -1.28 1.2 -.94 1.2 -.62C.7 -.74 -.3 -.6 -.94 -.5Z']], beanie: [['c', 'M-.84 -.6C-.96 -1.4 -.4 -1.6 0 -1.58C.5 -1.56 .84 -1.2 .72 -.74Z'], ['b', 'M-.92 -.42L-.9 -.74L.76 -.9L.8 -.58Z']],
    helmet: [['c', 'M-1.06 -.46C-1.1 -1.4 -.5 -1.6 0 -1.6C.6 -1.6 1 -1.2 .96 -.56Z']], straw: [['c', 'M-.66 -.7L-.62 -1.3L.6 -1.38L.66 -.8Z'], ['b', 'M-.68 -.68L-.67 -.9L.66 -1L.67 -.78Z'], ['c', 'M-1.6 -.46C-.9 -.84 .7 -.96 1.56 -.6C1 -.46 -.9 -.36 -1.6 -.46Z']],
    crown: [['m', 'M-.7 -.66L-.84 -1.5L-.4 -1.1L-.1 -1.66L.2 -1.12L.6 -1.6L.66 -.78Z']], hood: [['c', 'M-1 1.1C-1.4 -.6 -.8 -1.5 0 -1.46C.8 -1.44 .96 -.9 .74 -.6C.3 -.9 -.3 -.8 -.42 -.2C-.5 .3 -.4 .8 -.3 1.1Z']]
  }
  for (const [k, v] of Object.entries({ bonnet: 'hood', hardhat: 'helmet', pilot: 'helmet', chef: 'beanie' })) HATS[k] = HATS[v]
  const scale = (d, r) => d.replace(/-?\d*\.?\d+/g, (v) => N(parseFloat(v) * r))

  function skin(o, g, H, seed) {
    const B = LOOK.build[o.build] || LOOK.build.adult
    const root = svg('g', {}, g)
    let k = seed % 9973
    const make = (d, c, lift = 7, step = 10) => piece(root, d, c, { lift: (lift * H) / 1000, seed: (k += 17), step: (step * H) / 1000, core: Math.max(1.2, (1.9 * H) / 1000) })
    /** A tapered strip from joint to joint, a little longer than it, so that two of them overlap under the pin. */
    const strip = (l, a, b, c, lift) => make(`M${P(-a, 0)}C${P(-a, -a * 1.3)} ${P(a, -a * 1.3)} ${P(a, 0)}L${P(b, l)}C${P(b, l + b * 1.3)} ${P(-b, l + b * 1.3)} ${P(-b, l)}Z`, c, lift)
    const [ua, fa] = B.arm.map((v) => v * H); const [th, sh] = B.leg.map((v) => v * H)
    const sleeve = o.sleeve || o.shirt; const far = (c) => deep(c, 0.3)
    const palm = (c, lift) => make(scale('M-.52 -.3C-.7 .5 -.66 1.5 -.3 1.9L.3 1.86C.52 1.5 .5 1.2 .48 .96L.9 1.2C1.16 1.06 1.1 .8 .94 .6L.5 -.3Z', H * 0.027), c, lift)
    const shoe = (c) => make(scale('M-.5 -.7C-.7 0 -.7 .5 -.6 .6L1.9 .6C2 .2 1.4 -.1 .7 -.3L.5 -.8Z', H * 0.036), c, 5)
    const n = { farBack: svg('g', {}, root) }
    const armL = [strip(ua, H * 0.034, H * 0.027, far(sleeve), 4), strip(fa, H * 0.027, H * 0.021, far(sleeve), 4)]; const palmL = palm(far(o.gloves || o.skin), 3)
    const legL = [strip(th, H * 0.042, H * 0.032, far(o.trousers), 4), strip(sh, H * 0.032, H * 0.024, far(o.trousers), 4)]; const shoeL = shoe(far(o.shoes))
    const legR = [strip(th, H * 0.044, H * 0.034, o.trousers, 6), strip(sh, H * 0.034, H * 0.025, o.trousers, 6)]; const shoeR = shoe(o.shoes)
    const pins = [svg('g', {}, root)]
    const T = B.torso * H; const w = H * 0.074 * o.girth
    const outfit = o.outfit === 'none' ? 'shirt' : o.outfit
    const [drop, flare] = { shirt: [0.02, 1], stripes: [0.02, 1], suit: [0.07, 1.1], uniform: [0.08, 1.12], apron: [0.02, 1], overalls: [0.02, 1], coat: [0.24, 1.5], labcoat: [0.22, 1.4], dress: [0.22, 1.9], robe: [0.34, 1.6] }[outfit] || [0.02, 1]
    const bottom = H * drop; const wb = w * 0.92 * flare
    const torsoAt = `M${P(-w * 0.62, -T * 1.02)}C${P(-w * 1.2, -T)} ${P(-w * 1.3, -T * 0.7)} ${P(-w * 1.02, -T * 0.3)}L${P(-wb * 1.05, bottom)}L${P(wb, bottom + H * 0.006)}L${P(w * 0.94, -T * 0.3)}C${P(w * 1.12, -T * 0.7)} ${P(w * 0.98, -T)} ${P(w * 0.5, -T * 1.03)}Z`
    // Everything on the body is one stack of paper that leans as a whole.
    const stack = []
    const lay = (d, c, lift, step) => { const x = make(d, c, lift, step); stack.push(x); return x }
    const cloth = lay(torsoAt, o.shirt, 9)
    if (outfit === 'stripes') for (let i = 1; i < 6; i++) lay(`M${P(-w * 1.02, -T * (0.95 - i * 0.16))}L${P(w * 0.98, -T * (0.97 - i * 0.16))}L${P(w * 0.98, -T * (0.91 - i * 0.16))}L${P(-w * 1.02, -T * (0.89 - i * 0.16))}Z`, o.accent, 2)
    if (['suit', 'coat', 'uniform', 'labcoat', 'robe'].includes(outfit)) {
      lay(`M${P(w * 0.02, -T * 1.03)}L${P(w * 0.52, -T * 1.03)}L${P(w * 0.38, -T * 0.52)}Z`, CORE, 2)
      if (outfit !== 'robe') lay(`M${P(w * 0.22, -T * 0.99)}L${P(w * 0.42, -T * 0.99)}L${P(w * 0.46, -T * 0.66)}L${P(w * 0.36, -T * 0.56)}L${P(w * 0.24, -T * 0.66)}Z`, o.accent, 2)
      lay(`M${P(-w * 0.16, -T * 1.04)}L${P(w * 0.06, -T * 1.04)}L${P(w * 0.42, -T * 0.5)}L${P(w * 0.1, -T * 0.66)}L${P(-w * 0.02, -T * 0.76)}Z`, pale(o.shirt, 0.1), 4)
      lay(`M${P(w * 0.52, -T * 1.04)}L${P(w * 0.72, -T * 1)}L${P(w * 0.76, -T * 0.72)}L${P(w * 0.44, -T * 0.5)}Z`, pale(o.shirt, 0.06), 4)
      for (let i = 0; i < 3; i++) lay(scale('M-1 0C-1 -.56 -.56 -1 0 -1C.56 -1 1 -.56 1 0C1 .56 .56 1 0 1C-.56 1 -1 .56 -1 0Z', H * 0.0095), '#d3a548', 2, 6).off = [w * 0.4, -T * (0.4 - i * 0.2)]
    }
    if (outfit === 'uniform' || outfit === 'suit') lay(`M${P(-w * 0.74, -T * 0.7)}L${P(-w * 0.2, -T * 0.7)}L${P(-w * 0.22, -T * 0.6)}L${P(-w * 0.72, -T * 0.6)}Z`, pale(o.shirt, 0.12), 3)
    if (outfit === 'apron' || outfit === 'overalls') lay(`M${P(-w * 0.5, -T * 0.78)}L${P(w * 0.74, -T * 0.78)}L${P(w * 1.02, bottom + H * (outfit === 'apron' ? 0.12 : 0.02))}L${P(-w * 0.86, bottom + H * (outfit === 'apron' ? 0.12 : 0.02))}Z`, o.accent, 4)
    // ---- the head: a long face from a few cuts, turned a little to the side
    const R = H * B.head; const head = []
    const top = (d, c, lift, step = 7) => { const x = make(scale(d, R), c, lift, step); head.push(x); return x }
    if (o.hair !== 'none' && !HAIR[o.hair]) throw new Error(`Unknown hair "${o.hair}". Known: none, ${Object.keys(HAIR).join(', ')}`)
    if (o.hat !== 'none' && !HATS[o.hat]) throw new Error(`Unknown hat "${o.hat}". Known: none, ${Object.keys(HATS).join(', ')}`)
    const neck = make(`M${P(-H * 0.02, 0)}L${P(H * 0.024, 0)}L${P(H * 0.028, H * 0.07)}L${P(-H * 0.028, H * 0.07)}Z`, deep(o.skin, 0.12), 3)
    if (o.extras.includes('scarf')) lay(`M${P(-w * 0.8, -T * 1.12)}L${P(w * 0.7, -T * 1.14)}L${P(w * 0.76, -T * 0.94)}L${P(w * 0.3, -T * 0.92)}L${P(w * 0.34, -T * 0.44)}L${P(-w * 0.02, -T * 0.42)}L${P(-w * 0.1, -T * 0.92)}L${P(-w * 0.84, -T * 0.94)}Z`, o.accent, 5)
    top('M-.62 -.86C-.2 -1.1 .36 -1.06 .56 -.74L.64 -.1L.56 .46C.5 .86 .3 1.12 0 1.12C-.36 1.1 -.66 .7 -.74 .1Z', o.skin, 7)
    top('M-.62 -.24C-.92 -.3 -.94 .2 -.6 .22Z', deep(o.skin, 0.1), 2)
    if (o.extras.includes('blush') || o.build === 'child') top('M-.1 .3C.1 .22 .24 .34 .2 .46C.06 .54 -.1 .46 -.1 .3Z', mix(o.skin, '#d8543a', 0.4), 0.5)
    const eye = (x, y, r) => { const white = top(`M${x - r} ${y}C${x - r * 0.6} ${y - r * 0.9} ${x + r * 0.6} ${y - r * 0.9} ${x + r} ${y}C${x + r * 0.6} ${y + r * 0.8} ${x - r * 0.6} ${y + r * 0.8} ${x - r} ${y}Z`, '#f7f0e0', 1.5, 4); const ball = svg('circle', { r: R * r * 0.42, fill: NIGHT }, white.g); const lid = svg('path', { fill: css(deep(o.skin, 0.06)) }, white.g); return { x: x * R, y: y * R, r: r * R, ball, lid } }
    const eyes = [eye(0.4, -0.2, 0.15), eye(-0.02, -0.16, 0.19)]
    const mouth = svg('path', { fill: 'none', stroke: deep(o.skin, 0.72), 'stroke-width': N(R * 0.07), 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, head[0].g)
    const nose = top('M.24 -.24L.92 .26L.78 .4L.2 .36Z', pale(o.skin, 0.12), 5)
    const hairy = o.hairColor
    if (o.extras.includes('beard')) top('M-.66 .2C-.5 .4 -.1 .44 .2 .5L.6 .4C.66 .9 .3 1.5 -.1 1.42C-.5 1.3 -.7 .8 -.66 .2Z', hairy, 4)
    if (o.extras.includes('moustache')) top('M.34 .36C.6 .36 .86 .5 .84 .72C.66 .64 .5 .66 .36 .6C.2 .74 -.04 .76 -.14 .66C0 .5 .16 .36 .34 .36Z', hairy, 4)
    const brows = [top('M-.16 .05L.16 -.04L.17 .05L-.15 .13Z', deep(hairy, 0.15), 2, 4), top('M-.22 .06L.22 -.04L.23 .06L-.2 .15Z', deep(hairy, 0.15), 2, 4)]
    if (o.extras.includes('glasses')) for (const e of eyes) svg('circle', { cx: N(e.x), cy: N(e.y), r: N(e.r * 1.3), fill: 'none', stroke: '#efe6d0', 'stroke-width': N(R * 0.06) }, head[0].g.parentNode === root ? nose.g : root)
    const covered = o.hat !== 'none' && o.hat !== 'crown'
    if (o.hair !== 'none') for (const d of covered && !['long', 'ponytail', 'bob'].includes(o.hair) ? HAIR.side : HAIR[o.hair]) top(d, hairy, 5)
    const tint = { c: o.hatColor, b: o.accent, d: deep(o.hatColor, 0.35), m: '#d3a548' }
    if (o.hat !== 'none') for (const [c, d] of HATS[o.hat]) top(d, tint[c], 6)
    n.front = svg('g', {}, root)
    const armR = [strip(ua, H * 0.036, H * 0.029, sleeve, 10), strip(fa, H * 0.029, H * 0.022, sleeve, 10)]; const palmR = palm(o.gloves || o.skin, 8)
    pins.push(svg('g', {}, root))
    const joint = { shoulder: pin(pins[1], H * 0.0095), elbow: pin(pins[1], H * 0.0085), knee: pin(pins[0], H * 0.0085), kneeL: pin(pins[0], H * 0.0075) }
    n.over = svg('g', {}, root)

    const move = (p, a, r = 0, f = 1) => p.at(`translate(${P(...a)}) rotate(${N(r)}) scale(${f} 1)`)
    const angle = (a, b) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI - 90
    function draw(j) {
      const { t, s, f, hip, sh: shoulder, lean } = j
      const legs = (l, a, b, c, shoeOf, bend) => { move(l[0], a, angle(a, b)); move(l[1], b, angle(b, c)); move(shoeOf, c, clamp(bend * 0.25, 0, 24) * f, f) }
      legs(legL, j.hipL, j.kneeL, j.footL, shoeL, j.bendL)
      legs(legR, j.hipR, j.kneeR, j.footR, shoeR, j.bendR)
      const sq = lerp(0.6, 1, j.sq)
      const body = `translate(${P(...hip)}) rotate(${N(lean * f)}) scale(${N(f * 100 * sq) / 100} 1)`
      for (const x of stack) x.at(x.off ? `${body} translate(${P(...x.off)})` : body)
      move(neck, [j.neck[0], j.neck[1] - H * 0.02], (lean + s.head * 0.4) * f, f)
      const face = `translate(${P(...j.hc)}) rotate(${N((j.ha * 180) / Math.PI * f)}) scale(${N(f * 100 * sq) / 100} 1)`
      const worry = clamp(-s.mood); const glad = clamp(s.mood); const cross = clamp(-(s.brow || 0)); const wide = clamp(s.brow || 0)
      head.forEach((x) => x.at(face))
      brows.forEach((x, i) => { const e = eyes[i]; x.at(`${face} translate(${P(e.x + R * 0.01, e.y - e.r * (1.25 + wide * 0.6 - cross * 0.25))}) rotate(${N((i ? 1 : -1) * (cross * 16 - worry * 18) - 2)})`) })
      const blink = (t * 0.23 + (seed % 97) / 97) % 1 > 0.975 ? 1 : 0
      const lids = clamp(0.34 + cross * 0.2 + worry * 0.1 - wide * 0.34 + blink)
      for (const e of eyes) {
        e.ball.setAttribute('cx', N(e.x + e.r * (0.18 + 0.42 * clamp(s.lookX, -1, 1)))); e.ball.setAttribute('cy', N(e.y + e.r * (0.06 + 0.3 * clamp(s.lookY, -1, 1))))
        const y = e.y - e.r * 0.86 + e.r * 1.66 * lids
        e.lid.setAttribute('d', `M${P(e.x - e.r * 1.08, e.y - e.r * 0.9)}H${N(e.x + e.r * 1.08)}V${N(y - e.r * 0.1)}Q${P(e.x, y + e.r * 0.16)} ${P(e.x - e.r * 1.08, y - e.r * 0.1)}Z`)
      }
      const open = clamp(s.jaw + s.talk * Math.abs(Math.sin(t * 9.4 + seed) * 0.6 + Math.sin(t * 15.1) * 0.4))
      const [mx, my, mw, bow] = [R * 0.3, R * 0.72, R * 0.2, R * 0.16 * s.mood]
      mouth.setAttribute('fill', open > 0.08 ? '#4a1620' : 'none')
      mouth.setAttribute('d', open > 0.08 ? `M${P(mx - mw, my)}Q${P(mx, my - R * 0.05)} ${P(mx + mw, my)}Q${P(mx, my + open * R * 0.42)} ${P(mx - mw, my)}Z` : `M${P(mx - mw, my - bow * 0.5)}Q${P(mx, my + bow)} ${P(mx + mw, my - bow * 0.5)}`)
      const from = (q) => [shoulder[0] + f * q * w * sq, shoulder[1] + H * 0.022]
      const arm = (l, a, b, c, hand) => { move(l[0], a, angle(a, b)); move(l[1], b, angle(b, c)); move(hand, c, angle(b, c), f) }
      const [aL, aR] = [from(0.62), from(-0.42)]
      arm(armL, aL, j.eL, j.hL, palmL)
      arm(armR, aR, j.eR, j.hR, palmR)
      const stick = (p, a) => p.setAttribute('transform', `translate(${P(...a)})`)
      stick(joint.shoulder, aR); stick(joint.elbow, j.eR); stick(joint.knee, j.kneeR); stick(joint.kneeL, j.kneeL)
      const cover = ['coat', 'labcoat', 'dress', 'robe'].includes(outfit)
      joint.knee.setAttribute('display', cover && drop > 0.3 ? 'none' : 'inline')
      void glad
    }
    return { front: n.front, farBack: n.farBack, over: n.over, draw, recolor: (c) => cloth.paint(c || o.shirt) }
  }
  const TOON = RM.looks.toon
  const LOOK = {
    build: {
      adult: { head: 0.083, neck: 0.022, torso: 0.3, arm: [0.165, 0.15], leg: [0.215, 0.215], stoop: 0 },
      child: { head: 0.105, neck: 0.018, torso: 0.28, arm: [0.145, 0.13], leg: [0.185, 0.185], stoop: 0 },
      elder: { head: 0.084, neck: 0.02, torso: 0.29, arm: [0.16, 0.148], leg: [0.205, 0.205], stoop: 12 }
    },
    poses: Object.assign({}, TOON.poses), dress: TOON.dress, hips: 0.026, sole: 0.02,
    defaults: Object.assign({}, TOON.defaults, { skin: '#d9a67c', shirt: '#2f5a4a', trousers: '#26344a', shoes: '#241a1c', accent: '#b8482e', hairColor: '#8f8a80', hatColor: '#23463a' }),
    skin, extend: TOON.extend
  }
  RM.looks.paper = LOOK

  // ---- the stage --------------------------------------------------------------------------------
  RM.extras.push((ctx) => {
    ctx.cut = (q, opt) => cut(ctx, q, opt)
    /** A lamp's light: a sheet of tracing paper in folds, from a point down to a width. */
    ctx.glow = (parent, { x, y, to = 900, top = 90, width = 760, color = '#f0b63c', strength = 0.34, folds = 5, name } = {}) => {
      const host = typeof parent === 'string' ? ctx.$(parent) : parent
      const g = svg('g', name ? { 'data-el': name } : {}, host)
      for (let i = 0; i < folds; i++) { const [a, b] = [i / folds, (i + 1) / folds]; const at = (u, w) => x + (u - 0.5) * w; svg('path', { d: `M${P(at(a, top), y)}L${P(at(b, top), y)}L${P(at(b, width), y + to)}L${P(at(a, width), y + to)}Z`, fill: css(color), opacity: N((strength * (i % 2 ? 0.72 : 1)) * 100) / 100 }, g) }
      return g
    }
    /** Rain as strips of pale paper that fall in steps. */
    ctx.strips = (q, { count = 70, color = '#a9c0cf', angle = 9, speed = 1500, length = 74, width = 5, alpha = 0.55 } = {}) => {
      const r = mulberry(hash(`${ctx.id}${q}`)); const l = Array.from({ length: count }, () => [r(), r(), 0.6 + r() * 0.6]); const k = Math.tan((angle * Math.PI) / 180)
      return ctx.canvas(q, (g, t, w, h) => { const at = Math.floor(t * 12 + 1e-4) / 12; g.lineCap = 'butt'; for (const [x, y, z] of l) { const f = (y * (h + 200) + speed * z * at) % (h + 200) - 100; const px = ((x * (w + 300) - f * k) % (w + 300) + w + 300) % (w + 300) - 150; g.strokeStyle = css(color, alpha * z); g.lineWidth = width * z; g.beginPath(); g.moveTo(px, f); g.lineTo(px - length * z * k, f + length * z); g.stroke() } })
    }
    /** A character drawn in parts becomes a puppet: each part turns around its pin. pins: { head: '410 300', 'arm-right': [560, 380] } */
    ctx.puppet = (q, { pins = {}, brass = true, size = 9 } = {}) => {
      const host = typeof q === 'string' ? ctx.$(q) : q
      if (!host) throw new Error(`No puppet at ${q}`)
      const find = (id) => { const e = host.querySelector(`[id="${id}"],[data-part="${id}"]`); if (!e) throw new Error(`The puppet has no part called ${id}`); return e }
      for (const [id, at] of Object.entries(pins)) { const [x, y] = Array.isArray(at) ? at : String(at).trim().split(/[\s,]+/).map(Number); const e = find(id); e.setAttribute('data-pin', `${x} ${y}`); e.style.filter = 'drop-shadow(3px 6px 0 rgba(12,20,32,.28))'; if (brass) pin(svg('g', { transform: `translate(${x} ${y})` }, e), size) }
      return { part: find, turn(id, deg, { at = 0, dur = 0.4, ease = 'power2.inOut' } = {}) { const e = find(id); const o = e.getAttribute('data-pin'); if (!o) throw new Error(`Give ${id} a pin first`); ctx.tl.to(e, { rotation: deg, origin: o, duration: dur, ease }, at); return this } }
    }
  })
  RM.paper = { hair: Object.keys(HAIR), hats: Object.keys(HATS) }
})()
