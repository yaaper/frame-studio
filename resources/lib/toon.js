/*
 * Frame Studio cartoon look: outlined people and animals for the Cartoon world style.
 * People use the same skeleton, poses and walk as every other figure. Only the drawing differs.
 */
;(function () {
  'use strict'
  const RM = window.RM
  const { svg } = RM
  const { lerp, clamp, jit, hash } = RM.util
  const INK = '#1a0a1c'
  const RAD = Math.PI / 180
  const N = (v) => +v.toFixed(1)
  const P = (x, y) => `${N(x)} ${N(y)}`
  const set = (n, a) => { for (const k in a) n.setAttribute(k, a[k]) }

  // ---- colour --------------------------------------------------------------
  const pen = document.createElement('canvas').getContext('2d')
  const known = new Map()
  /** Any CSS colour as [r, g, b]. */
  const rgb = (c) => {
    if (Array.isArray(c)) return c
    let v = known.get(c)
    if (!v) {
      pen.fillStyle = '#888888'
      pen.fillStyle = c
      const s = pen.fillStyle
      v = s[0] === '#' ? [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) : s.match(/[\d.]+/g).slice(0, 3).map(Number)
      known.set(c, v)
    }
    return v
  }
  const mix = (a, b, t) => { const p = rgb(a); const q = rgb(b); return [0, 1, 2].map((i) => p[i] + (q[i] - p[i]) * t) }
  const css = (c, a) => { const v = rgb(c).map((x) => Math.round(clamp(x, 0, 255))); return a == null ? `rgb(${v})` : `rgba(${v},${a})` }
  const dark = (c, t) => css(mix(c, '#2a1240', t))
  const pale = (c, t) => css(mix(c, '#fff6e0', t))

  let serial = 0
  /** A soft shade across a shape: darker on the side away from the light. */
  function shadeIn(defs, colour, { round = false, deep = 0.3 } = {}) {
    const id = `tn${++serial}`
    const g = svg(round ? 'radialGradient' : 'linearGradient', round ? { id, cx: 0.62, cy: 0.38, r: 0.72 } : { id, x1: 0, y1: 0.1, x2: 1, y2: 0 }, defs)
    const stops = round ? [[0, pale, 0.14], [0.55, null, 0], [1, dark, deep * 0.72]] : [[0, dark, deep], [0.46, null, 0], [1, pale, 0.1]]
    const nodes = stops.map(([at]) => svg('stop', { offset: at }, g))
    const paint = (c) => nodes.forEach((n, i) => n.setAttribute('stop-color', stops[i][1] ? stops[i][1](c, stops[i][2]) : css(c)))
    paint(colour)
    return { url: `url(#${id})`, paint }
  }

  // ---- hats and hair, drawn facing right around a head of radius 1 ------------
  const D = (s, r) => s.replace(/-?\d*\.?\d+/g, (v) => N(parseFloat(v) * r))
  // Each entry: shapes drawn behind the head, then in front. `h` takes the hair colour, `c` the hat
  // colour, `b` the band colour, `k` is ink, `m` is metal.
  const HAIR = {
    none: [],
    short: [['h', 'M-1.03 -.02C-1.2 -.9 -.6 -1.24 0 -1.22C.62 -1.24 1.08 -.88 1 -.34C.7 -.36 .5 -.6 .34 -.78C.1 -.5 -.5 -.42 -.78 -.44C-.86 -.3 -.86 -.1 -.88 .06Z']],
    side: [['h', 'M-1.04 .18C-1.16 -.5 -.96 -.86 -.62 -.96C-.74 -.6 -.78 -.2 -.8 .2Z']],
    tuft: [['h', 'M-.24 -.94C-.5 -1.3 -.3 -1.5 -.12 -1.6C-.14 -1.36 0 -1.3 .06 -1.62C.3 -1.5 .3 -1.2 .24 -.96Z']],
    bob: [['h', 'M-1.16 .78C-1.42 -.9 -.76 -1.3 0 -1.28C.8 -1.3 1.3 -.8 1.12 .1L.98 -.2C.6 -.3 .4 -.6 .3 -.82C0 -.4 -.5 -.3 -.72 -.32C-.7 .1 -.66 .5 -.6 .82Z'], ['H', 'M-1.16 .78C-1.42 -.9 -.76 -1.3 0 -1.28C.8 -1.3 1.36 -.6 1.12 .7Z']],
    long: [['h', 'M-1.06 .5C-1.36 -.9 -.76 -1.3 0 -1.28C.8 -1.3 1.26 -.8 1.08 -.06C.8 -.3 .5 -.6 .36 -.86C.1 -.4 -.5 -.26 -.74 -.26C-.76 0 -.78 .2 -.8 .5Z'], ['H', 'M-1.22 2.0C-1.7 .2 -1.3 -1.3 0 -1.28C1.1 -1.3 1.3 -.2 1.02 .8L-.2 1.9Z']],
    bun: [['h', 'M-1.03 .1C-1.2 -.9 -.6 -1.26 0 -1.24C.7 -1.26 1.1 -.8 1 -.3C.6 -.5 .3 -.66 .1 -.84C-.2 -.5 -.6 -.36 -.84 -.3Z'], ['H', 'M-.95 -.62C-1.62 -.5 -1.8 -1.2 -1.36 -1.44C-.86 -1.66 -.42 -1.24 -.6 -.86Z']],
    ponytail: [['h', 'M-1.03 .1C-1.2 -.9 -.6 -1.26 0 -1.24C.7 -1.26 1.1 -.8 1 -.3C.6 -.5 .3 -.66 .1 -.84C-.2 -.5 -.6 -.36 -.84 -.3Z'], ['H', 'M-.8 -.7C-1.6 -1.1 -2.1 -.3 -1.8 1.1C-1.5 .9 -1.3 .5 -1.36 .1C-1.3 -.2 -1.1 -.3 -.84 -.26Z']],
    curly: [['h', 'M-1.06 .1C-1.4 -.06 -1.42 -.5 -1.16 -.66C-1.26 -1.06 -.9 -1.3 -.62 -1.2C-.46 -1.52 0 -1.54 .16 -1.3C.5 -1.5 .94 -1.24 .88 -.96C1.2 -.86 1.24 -.44 1 -.32C.8 -.5 .6 -.5 .46 -.72C.2 -.5 -.1 -.6 -.24 -.46C-.5 -.5 -.7 -.4 -.8 -.2Z']]
  }
  const HATS = {
    none: [],
    tophat: [['c', 'M-.8 -.74L-.92 -2.4C-.3 -2.52 .4 -2.52 .94 -2.4L.8 -.74Z'], ['b', 'M-.83 -.86L-.87 -1.22L.86 -1.22L.82 -.86Z'], ['c', 'M-1.34 -.62C-1.3 -.86 -.9 -.8 0 -.8C.9 -.8 1.3 -.86 1.34 -.62C1.1 -.46 .7 -.52 0 -.52C-.7 -.52 -1.1 -.46 -1.34 -.62Z']],
    fedora: [['c', 'M-.92 -.7C-.98 -1.4 -.7 -1.78 -.4 -1.72C-.1 -1.56 .1 -1.56 .34 -1.72C.74 -1.76 .96 -1.4 .94 -.7Z'], ['b', 'M-.94 -.72L-.94 -1L.95 -1L.94 -.72Z'], ['c', 'M-1.56 -.5C-1.3 -.86 -.9 -.76 0 -.76C.9 -.76 1.4 -.82 1.66 -.44C1.1 -.5 .7 -.5 0 -.5C-.7 -.5 -1.1 -.4 -1.56 -.5Z']],
    cap: [['c', 'M-1.04 -.36C-1.06 -1.1 -.62 -1.34 0 -1.34C.66 -1.34 1 -1.02 1.02 -.42Z'], ['c', 'M.5 -.5C1 -.62 1.6 -.5 1.78 -.26C1.4 -.22 1 -.3 .5 -.32Z'], ['b', 'M-.1 -1.34h.2v.14h-.2Z']],
    flatcap: [['c', 'M-1.12 -.4C-1.34 -1.06 -.7 -1.36 .1 -1.34C.9 -1.32 1.5 -.9 1.5 -.4C1 -.56 .4 -.5 0 -.5C-.4 -.5 -.8 -.44 -1.12 -.4Z'], ['b', 'M.7 -.56C1.1 -.62 1.5 -.52 1.62 -.3C1.3 -.3 1 -.34 .7 -.38Z']],
    bonnet: [['C', 'M-.36 1.06C-1.5 .9 -1.66 -.6 -1.02 -1.2C-.5 -1.66 .3 -1.56 .7 -1.1L.2 .9Z'], ['c', 'M-.86 .4C-1.26 -.6 -.6 -1.36 .1 -1.36C.8 -1.4 1.24 -1 1.36 -.6C.9 -.92 .3 -.96 -.1 -.78C-.56 -.56 -.66 0 -.6 .56Z'], ['b', 'M-.62 .8C-.3 1.12 .2 1.2 .46 1.06L.3 1.3C0 1.36 -.4 1.2 -.7 1Z']],
    helmet: [['c', 'M-1.2 -.34C-1.24 -1.1 -.7 -1.5 0 -1.5C.7 -1.5 1.22 -1.1 1.2 -.34C.8 -.46 .4 -.44 0 -.44C-.4 -.44 -.8 -.46 -1.2 -.34Z'], ['c', 'M-1.36 -.3C-1 -.5 -.5 -.48 0 -.48C.6 -.48 1.1 -.5 1.44 -.28C1 -.2 .5 -.28 0 -.28C-.5 -.28 -1 -.2 -1.36 -.3Z']],
    hardhat: [['c', 'M-1.08 -.42C-1.1 -1.12 -.6 -1.42 0 -1.42C.62 -1.42 1.08 -1.1 1.08 -.42Z'], ['b', 'M-.16 -1.5L.2 -1.5L.24 -.46L-.2 -.46Z'], ['c', 'M-1.2 -.44L1.3 -.5C1.6 -.46 1.7 -.34 1.62 -.26L-1.2 -.28Z']],
    crown: [['m', 'M-.86 -.62L-1 -1.6L-.5 -1.12L-.26 -1.76L.04 -1.14L.4 -1.76L.6 -1.12L1.04 -1.56L.88 -.62C.4 -.5 -.4 -.5 -.86 -.62Z'], ['b', 'M-.1 -.86a.12 .12 0 1 0 .24 0a.12 .12 0 1 0 -.24 0Z']],
    beanie: [['c', 'M-1.04 -.4C-1.12 -1.1 -.6 -1.44 0 -1.44C.62 -1.44 1.1 -1.1 1.04 -.4Z'], ['b', 'M-1.12 -.34C-1.16 -.62 -.8 -.68 0 -.68C.8 -.68 1.16 -.62 1.12 -.34C.7 -.26 -.7 -.26 -1.12 -.34Z'], ['b', 'M-.2 -1.42C-.3 -1.74 .3 -1.76 .22 -1.42Z']],
    chef: [['c', 'M-.8 -.6L-.84 -1.1C-1.4 -1.2 -1.36 -1.9 -.8 -1.88C-.66 -2.36 .4 -2.4 .6 -1.94C1.2 -2.06 1.42 -1.36 .86 -1.1L.82 -.6Z'], ['b', 'M-.84 -.62L-.84 -.88L.84 -.88L.84 -.62Z']],
    pilot: [['c', 'M-1.06 .5C-1.3 -.9 -.7 -1.24 0 -1.22C.8 -1.24 1.2 -.8 1 -.3C.6 -.56 .3 -.62 0 -.6C-.5 -.56 -.66 -.2 -.62 .62Z'], ['b', 'M-1 -.86L.98 -.86L1.04 -.68L-1.08 -.66Z'], ['m', 'M.02 -.76a.26 .24 0 1 0 .52 0a.26 .24 0 1 0 -.52 0ZM.6 -.76a.24 .22 0 1 0 .46 0a.24 .22 0 1 0 -.46 0Z']],
    straw: [['c', 'M-.84 -.68C-.86 -1.3 -.5 -1.5 0 -1.5C.5 -1.5 .88 -1.3 .86 -.68Z'], ['b', 'M-.86 -.7L-.87 -.96L.88 -.96L.87 -.7Z'], ['c', 'M-1.9 -.4C-1.4 -.84 -.8 -.74 0 -.74C.8 -.74 1.5 -.84 1.92 -.4C1.2 -.54 .7 -.48 0 -.48C-.7 -.48 -1.2 -.54 -1.9 -.4Z']],
    hood: [['C', 'M-1.2 1.2C-1.7 -.4 -1.2 -1.6 0 -1.56C1.2 -1.6 1.6 -.4 1.16 1.2Z'], ['c', 'M-1.06 .9C-1.5 -.7 -.9 -1.5 0 -1.46C.9 -1.5 1.44 -.7 1.1 .8C1.02 0 1 -.9 .1 -.94C-.8 -.9 -.86 .2 -.7 .96Z']]
  }

  // ---- people --------------------------------------------------------------
  function skin(o, g, H, seed) {
    const w = (o.stroke = o.stroke || H * (o.look === 'stick' ? 0.0205 : 0.015))
    const stick = o.look === 'stick'
    const defs = svg('defs', {}, g)
    const ink = o.ink || INK
    // Bold stick people are flat: no shading, one ink.
    const shade = (d, c, opt) => (stick ? { url: css(c), paint: () => {} } : shadeIn(d, c, opt))
    const line = (c, width) => ({ fill: 'none', stroke: c, 'stroke-width': N(width), 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })
    const solid = (fill, width = w) => ({ fill, stroke: ink, 'stroke-width': N(width), 'stroke-linejoin': 'round', 'stroke-linecap': 'round' })
    const face = shade(defs, o.skin, { round: true, deep: 0.24 })
    const cloth = shade(defs, o.shirt)
    const bare = stick && o.outfit === 'none'
    const armW = stick ? w * 1.15 : H * 0.026
    const legW = stick ? w * 1.2 : H * 0.027
    const far = (c) => (stick ? css(c) : dark(c, 0.26))
    const tube = (root, c, width) => (stick ? [svg('path', line(ink, width), root)] : [svg('path', line(ink, width + w * 1.25), root), svg('path', line(c, width), root)])

    const root = svg('g', {}, g)
    const n = { farBack: svg('g', {}, root) }
    const armL = tube(root, far(o.sleeve || o.shirt), armW)
    const palmL = svg('circle', stick ? { fill: ink } : solid(far(o.gloves || o.skin), w * 0.8), root)
    const legL = tube(root, far(o.trousers), legW)
    const shoeL = svg('path', stick ? line(ink, legW) : solid(far(o.shoes), w * 0.8), root)
    const legR = tube(root, css(o.trousers), legW)
    const shoeR = svg('path', stick ? line(ink, legW) : solid(css(o.shoes), w * 0.8), root)
    const back = svg('g', {}, root)
    const pack = o.extras.includes('backpack') ? svg('path', solid(css(o.accent)), back) : null
    const cape = o.extras.includes('cape') ? svg('path', solid(css(o.accent)), back) : null
    const body = svg('g', {}, root)
    const spine = bare ? svg('path', line(ink, legW), root) : null
    const torso = svg('path', solid(cloth.url), bare ? svg('g', { display: 'none' }, root) : body)
    const trim = svg('g', {}, body)
    const headG = svg('g', {}, root)
    const headIn = svg('g', {}, headG)
    const R = (skin.R = H * (o.build === 'child' ? LOOK.build.child.head : LOOK.build.adult.head))
    const parts = [...(HAIR[o.hair] || HAIR.none), ...(HATS[o.hat] || HATS.none).map((x) => (o.hat === 'hood' || o.hat === 'bonnet' ? x : x))]
    if (o.hair !== 'none' && !HAIR[o.hair]) throw new Error(`Unknown hair "${o.hair}". Known: ${Object.keys(HAIR).join(', ')}`)
    if (o.hat !== 'none' && !HATS[o.hat]) throw new Error(`Unknown hat "${o.hat}". Known: ${Object.keys(HATS).join(', ')}`)
    const tint = { h: o.hairColor, H: dark(o.hairColor, 0.18), c: o.hatColor, C: dark(o.hatColor, 0.3), b: o.accent, k: ink, m: '#f2c230' }
    const piece = ([kind, d], into) => { const s = shade(defs, tint[kind], { deep: 0.22 }); return svg('path', { d: D(d, R), ...solid(s.url, w * 0.85) }, into) }
    const covered = o.hat !== 'none' && o.hat !== 'crown'
    for (const p of parts) if (p[0] === 'H' || p[0] === 'C') piece(p, headIn)
    svg('ellipse', { cx: 0, cy: 0, rx: N(R), ry: N(R * 0.985), ...solid(face.url, w * 1.1) }, headIn)
    const looks = svg('g', {}, headIn)
    const blush = o.build === 'child' || o.extras.includes('blush') ? [-0.18, 0.72].map((x) => svg('ellipse', { cx: N(x * R), cy: N(R * 0.34), rx: N(R * 0.15), ry: N(R * 0.09), fill: '#f0705f', opacity: 0.45 }, looks)) : []
    const eyes = [0, 1].map(() => svg('ellipse', { fill: ink }, looks))
    const brows = [0, 1].map(() => svg('path', line(o.brows || ink, w * 0.66), looks))
    const nose = svg('path', line(ink, w * 0.42), looks)
    const mouth = svg('path', { ...solid('#6e1520', w * 0.55) }, looks)
    const mo = o.extras.includes('moustache') ? svg('path', solid(css(o.hairColor), w * 0.5), looks) : null
    const beard = o.extras.includes('beard') ? svg('path', { d: D('M-.8 .16C-.86 .7 -.4 1.3 .18 1.28C.76 1.24 1.02 .7 .96 .2C.8 .42 .6 .4 .3 .38C-.06 .4 -.4 .5 -.8 .16Z', R), ...solid(css(o.hairColor), w * 0.8) }) : null
    if (beard) looks.insertBefore(beard, eyes[0])
    const specs = o.extras.includes('glasses') ? svg('path', line(ink, w * 0.5), looks) : null
    for (const p of parts) if (p[0] !== 'H' && p[0] !== 'C' && !(covered && p[0] === 'h' && o.hat !== 'tophat' && o.hat !== 'fedora' && o.hat !== 'flatcap')) piece(p, headIn)
    if (covered && o.hair !== 'none' && !['hood', 'bonnet', 'pilot', 'tophat', 'fedora', 'flatcap'].includes(o.hat)) {
      const s = piece(['h', 'M-1.02 .24C-1.08 -.2 -1.06 -.4 -1 -.5L-.72 -.5C-.78 -.2 -.8 0 -.82 .26Z'], headIn)
      headIn.insertBefore(s, looks)
    }
    const scarf = o.extras.includes('scarf') ? [svg('path', solid(css(o.accent)), root), svg('path', solid(css(o.accent)), root)] : null
    if (scarf) { root.insertBefore(scarf[0], headG); root.insertBefore(scarf[1], headG) }
    n.front = svg('g', {}, root)
    const armR = tube(root, css(o.sleeve || o.shirt), armW)
    const palmR = svg('circle', stick ? { fill: ink } : solid(css(o.gloves || o.skin), w * 0.8), root)
    n.over = svg('g', {}, root)

    // Torso shapes are drawn upright from the hip and then leaned as one piece.
    const wT = H * (o.build === 'child' ? 0.05 : 0.054) * o.girth
    const wB = H * (o.build === 'child' ? 0.062 : 0.064) * o.girth
    const outfit = o.outfit === 'none' ? 'shirt' : o.outfit
    if (bare) trim.setAttribute('display', 'none')
    const T0 = LOOK.build[o.build] ? LOOK.build[o.build].torso * H : LOOK.build.adult.torso * H
    const bottom = { shirt: H * 0.03, stripes: H * 0.03, suit: H * 0.036, uniform: H * 0.045, apron: H * 0.03, overalls: H * 0.05, coat: H * 0.15, labcoat: H * 0.16, dress: H * 0.17, robe: H * 0.27 }[outfit]
    if (bottom === undefined) throw new Error(`Unknown outfit "${o.outfit}". Known: shirt, stripes, suit, uniform, apron, overalls, coat, labcoat, dress, robe`)
    const flare = { coat: 1.42, labcoat: 1.34, dress: 2.05, robe: 1.55 }[outfit] || 1
    const L = (d, c, width = w * 0.5) => svg('path', { d, ...line(c, width) }, trim)
    const F = (d, c, width = w * 0.55) => svg('path', { d, ...solid(c, width) }, trim)
    const dot = (x, y, r, c) => svg('circle', { cx: N(x), cy: N(y), r: N(r), ...solid(c, w * 0.32) }, trim)
    const top = -T0 * 0.98
    if (outfit === 'stripes') for (let i = 1; i < 6; i++) { const y = top + (i / 6) * (T0 + bottom); L(`M${P(-lerp(wT, wB, i / 6) * 0.9, y)}Q${P(0, y + H * 0.012)} ${P(lerp(wT, wB, i / 6) * 0.9, y)}`, css(o.accent), H * 0.017) }
    if (outfit === 'suit' || outfit === 'labcoat') {
      F(`M${P(wT * 0.1, top + H * 0.004)}L${P(wT * 0.94, top + H * 0.03)}L${P(wT * 0.52, top + T0 * 0.52)}Z`, '#fbf6ea', w * 0.4)
      F(`M${P(wT * 0.44, top + H * 0.022)}L${P(wT * 0.66, top + H * 0.024)}L${P(wT * 0.68, top + T0 * 0.36)}L${P(wT * 0.52, top + T0 * 0.46)}L${P(wT * 0.4, top + T0 * 0.36)}Z`, css(o.accent), w * 0.35)
    }
    if (outfit === 'coat' || outfit === 'suit' || outfit === 'labcoat' || outfit === 'uniform') {
      L(`M${P(wT * 0.52, top + T0 * (outfit === 'uniform' ? 0.02 : 0.5))}L${P(wB * 0.5, bottom * 0.86)}`, ink, w * 0.45)
      for (let i = 0; i < 3; i++) dot(wT * (outfit === 'uniform' ? 0.72 : 0.78), top + T0 * (0.34 + i * 0.22), H * 0.0062, outfit === 'labcoat' ? '#d8d4cc' : '#f2c230')
    }
    if (outfit === 'uniform') F(`M${P(-wB, -T0 * 0.12)}L${P(wB, -T0 * 0.12)}L${P(wB, -T0 * 0.02)}L${P(-wB, -T0 * 0.02)}Z`, '#3a2418', w * 0.45)
    if (outfit === 'apron') F(`M${P(-wT * 0.3, top + T0 * 0.24)}L${P(wT * 0.94, top + T0 * 0.24)}L${P(wB * 1.02, bottom * 1.5)}Q${P(wB * 0.3, bottom * 2)} ${P(-wB * 0.46, bottom * 1.5)}Z`, css(o.accent))
    if (outfit === 'overalls') { F(`M${P(-wB, -T0 * 0.36)}L${P(wB, -T0 * 0.36)}L${P(wB * 1.02, bottom)}Q0 ${N(bottom * 1.5)} ${P(-wB * 1.02, bottom)}Z`, css(o.accent)); F(`M${P(-wT * 0.2, top + T0 * 0.3)}L${P(wT * 0.86, top + T0 * 0.3)}L${P(wB * 0.94, -T0 * 0.34)}L${P(-wB * 0.2, -T0 * 0.34)}Z`, css(o.accent)) }
    if (outfit === 'dress' || outfit === 'robe') L(`M${P(-wB * 0.98, -T0 * 0.14)}Q${P(0, -T0 * 0.08)} ${P(wB * 0.98, -T0 * 0.14)}`, css(o.accent), H * 0.016)

    function draw(j) {
      const { t, s, f, w: moving, hip, sh, lean } = j
      const limb = (n2, a, b, c) => {
        const m = [2 * b[0] - (a[0] + c[0]) / 2, 2 * b[1] - (a[1] + c[1]) / 2]
        const q = [lerp(b[0], m[0], 0.5), lerp(b[1], m[1], 0.5)]
        const d = `M${P(...a)}Q${P(...q)} ${P(...c)}`
        n2[0].setAttribute('d', d)
        if (n2[1]) n2[1].setAttribute('d', d)
      }
      const shoe = (node, p, bend) => {
        if (stick) { const dir = clamp(1 - bend / 120, 0.35, 1); return node.setAttribute('d', `M${P(...p)}L${P(p[0] + f * H * 0.052 * dir, p[1] + (1 - dir) * H * 0.03)}`) }
        const up = clamp(bend / 110, 0, 0.8)
        const l = H * 0.062 * (1 - up * 0.4)
        const h = H * 0.03
        const drop = up * H * 0.03
        node.setAttribute('d', `M${P(p[0] - f * l * 0.32, p[1] - h * 0.35)}C${P(p[0] - f * l * 0.2, p[1] - h)} ${P(p[0] + f * l * 0.2, p[1] - h * 0.95)} ${P(p[0] + f * l * 0.42, p[1] - h * 0.62 + drop * 0.5)}C${P(p[0] + f * l * 0.9, p[1] - h * 0.5 + drop)} ${P(p[0] + f * l, p[1] + h * 0.1 + drop)} ${P(p[0] + f * l * 0.94, p[1] + h * 0.42 + drop)}L${P(p[0] - f * l * 0.34, p[1] + h * 0.42)}Z`)
      }
      limb(legL, j.hipL, j.kneeL, j.footL)
      limb(legR, j.hipR, j.kneeR, j.footR)
      shoe(shoeL, j.footL, j.bendL)
      shoe(shoeR, j.footR, j.bendR)
      const sq = lerp(0.72, 1, j.sq)
      if (spine) spine.setAttribute('d', `M${P(hip[0], hip[1])}Q${P((hip[0] + j.neck[0]) / 2 - f * H * 0.004, (hip[1] + j.neck[1]) / 2)} ${P(j.neck[0], j.neck[1] + R * 0.1)}`)
      body.setAttribute('transform', `translate(${P(...hip)}) rotate(${N(lean * f)}) scale(${f} 1)`)
      const sway = Math.sin(t * 1.7 + seed) * H * 0.004 + moving * Math.sin(s.phase * 2) * H * 0.012
      const puff = 1 + Math.sin(t * 2.1 + (seed % 7)) * 0.012
      const a = wT * sq * puff
      const b = wB * sq * flare
      const y0 = -j.T * 1.02
      const y1 = bottom
      const trail = -moving * H * 0.03 * (flare > 1 ? 1 : 0)
      if (flare > 1) torso.setAttribute('d', `M${P(-a, y0 + a * 0.7)}C${P(-a, y0 - a * 0.2)} ${P(a, y0 - a * 0.2)} ${P(a, y0 + a * 0.7)}C${P(a * 1.02, -j.T * 0.4)} ${P(wB * sq, -j.T * 0.2)} ${P(b + trail * 0.3 + sway * 0.4, y1)}Q${P(sway, y1 + H * 0.014)} ${P(-b + trail - sway, y1)}C${P(-wB * sq, -j.T * 0.2)} ${P(-a * 1.02, -j.T * 0.4)} ${P(-a, y0 + a * 0.7)}Z`)
      else torso.setAttribute('d', `M${P(-a, y0 + a)}C${P(-a, y0 - a * 0.22)} ${P(a, y0 - a * 0.22)} ${P(a, y0 + a)}C${P(a * 1.1, -j.T * 0.5)} ${P(b * 1.04, -j.T * 0.3)} ${P(b, y1 - b * 0.62)}C${P(b * 0.96, y1 + b * 0.3)} ${P(-b * 0.96, y1 + b * 0.3)} ${P(-b, y1 - b * 0.62)}C${P(-b * 1.04, -j.T * 0.3)} ${P(-a * 1.1, -j.T * 0.5)} ${P(-a, y0 + a)}Z`)
      if (pack) pack.setAttribute('d', `M${P(sh[0] - f * a * 0.5, sh[1] + H * 0.01)}q${P(-f * H * 0.1, -H * 0.01)} ${P(-f * H * 0.1, H * 0.09)}q${P(0, H * 0.08)} ${P(f * H * 0.09, H * 0.08)}Z`)
      if (cape) cape.setAttribute('d', `M${P(sh[0] + f * a * 0.6, sh[1])}L${P(sh[0] - f * a * 1.1, sh[1])}Q${P(hip[0] - f * (b * 1.6 + moving * H * 0.05), hip[1])} ${P(hip[0] - f * (b * 2 + moving * H * 0.1) - sway * 3, hip[1] + H * 0.12)}L${P(hip[0] + f * b * 0.4, hip[1] + H * 0.1)}Z`)
      const blink = (t * 0.27 + (seed % 97) / 97) % 1 > 0.972 ? 0.1 : 1
      headG.setAttribute('transform', `translate(${P(...j.hc)}) rotate(${N((j.ha / RAD) * f)}) scale(${f} 1)`)
      // The face slides across the head when it turns, so a turn reads before the body follows.
      const cx = R * (0.3 * clamp(j.sq * 1.2) + s.lookX * 0.18)
      const cy = R * (0.02 + s.lookY * 0.16)
      eyes.forEach((e, i) => set(e, { cx: N(cx + (i ? 0.25 : -0.27) * R), cy: N(cy), rx: N(R * 0.082), ry: N(R * 0.125 * blink * (1 - clamp(s.brow * -0.4))) }))
      const worry = clamp(-s.mood)
      const glad = clamp(s.mood)
      const cross = clamp(-s.brow)
      const lift = clamp(s.brow)
      brows.forEach((e, i) => {
        const x = cx + (i ? 0.27 : -0.29) * R
        const y = cy - R * (0.3 + lift * 0.14 + glad * 0.03)
        const inner = R * (0.09 * cross - 0.1 * worry * (1 - cross))
        const l = R * 0.16
        const [y0b, y1b] = i ? [inner, -inner] : [-inner, inner]
        e.setAttribute('d', `M${P(x - l, y + y0b)}Q${P(x, y - R * (0.05 * (1 - cross) + 0.02))} ${P(x + l, y + y1b)}`)
      })
      nose.setAttribute('d', `M${P(cx + R * 0.02, cy + R * 0.1)}q${P(R * 0.1, R * 0.07)} ${P(-R * 0.02, R * 0.12)}`)
      const open = clamp(s.jaw + s.talk * Math.abs(Math.sin(t * 9.4 + seed) * 0.6 + Math.sin(t * 15.1) * 0.4))
      const my = cy + R * (o.extras.includes('moustache') ? 0.5 : 0.44)
      const mw = R * lerp(0.2, 0.15, open)
      const bow = R * s.mood * 0.2
      if (open > 0.06) set(mouth, { fill: '#6e1520', d: `M${P(cx - mw, my - bow * 0.3)}Q${P(cx, my + bow * 0.2 - open * R * 0.06)} ${P(cx + mw, my - bow * 0.3)}Q${P(cx + mw * 0.9, my + open * R * 0.3)} ${P(cx, my + open * R * 0.32)}Q${P(cx - mw * 0.9, my + open * R * 0.3)} ${P(cx - mw, my - bow * 0.3)}Z` })
      else set(mouth, { fill: 'none', d: `M${P(cx - mw, my - bow * 0.4)}Q${P(cx, my + bow * 1.3)} ${P(cx + mw, my - bow * 0.4)}` })
      if (mo) mo.setAttribute('d', `M${P(cx, cy + R * 0.28)}C${P(cx + R * 0.2, cy + R * 0.2)} ${P(cx + R * 0.36, cy + R * 0.3)} ${P(cx + R * 0.44, cy + R * 0.44)}C${P(cx + R * 0.26, cy + R * 0.44)} ${P(cx + R * 0.12, cy + R * 0.42)} ${P(cx, cy + R * 0.38)}C${P(cx - R * 0.12, cy + R * 0.42)} ${P(cx - R * 0.26, cy + R * 0.44)} ${P(cx - R * 0.44, cy + R * 0.44)}C${P(cx - R * 0.36, cy + R * 0.3)} ${P(cx - R * 0.2, cy + R * 0.2)} ${P(cx, cy + R * 0.28)}Z`)
      if (specs) specs.setAttribute('d', [-0.27, 0.25].map((x) => `M${P(cx + (x - 0.2) * R, cy)}a${P(R * 0.2, R * 0.2)} 0 1 0 ${P(R * 0.4, 0)}a${P(R * 0.2, R * 0.2)} 0 1 0 ${P(-R * 0.4, 0)}`).join('') + `M${P(cx - R * 0.47, cy)}L${P(-R * 0.92, cy - R * 0.06)}`)
      if (scarf) {
        const q = [j.neck[0], j.neck[1] + H * 0.012]
        scarf[0].setAttribute('d', `M${P(q[0] - f * H * 0.03, q[1])}q${P(-f * H * 0.05, H * 0.02)} ${P(-f * (H * 0.06 + moving * H * 0.07), H * (0.14 - moving * 0.09))}l${P(-f * H * 0.034, -H * 0.006)}q${P(f * H * 0.01, -H * 0.08)} ${P(f * H * 0.05, -H * 0.13)}Z`)
        scarf[1].setAttribute('d', `M${P(q[0] - H * 0.056, q[1] - H * 0.01)}Q${P(q[0], q[1] + H * 0.014)} ${P(q[0] + H * 0.056, q[1] - H * 0.01)}L${P(q[0] + H * 0.056, q[1] + H * 0.016)}Q${P(q[0], q[1] + H * 0.04)} ${P(q[0] - H * 0.056, q[1] + H * 0.016)}Z`)
      }
      const side = (p, k) => (bare ? [p[0], p[1] + H * 0.05] : [p[0] + f * k * wT * 0.55 * sq, p[1] + H * 0.016])
      limb(armL, side(sh, 1), j.eL, j.hL)
      limb(armR, side(sh, -0.42), j.eR, j.hR)
      set(palmL, { cx: N(j.hL[0]), cy: N(j.hL[1]), r: N(stick ? w * 0.78 : H * 0.0165) })
      set(palmR, { cx: N(j.hR[0]), cy: N(j.hR[1]), r: N(stick ? w * 0.78 : H * 0.0175) })
    }
    return { front: n.front, farBack: n.farBack, over: n.over, draw, recolor: (c) => (stick ? torso.setAttribute('fill', c || o.shirt) : cloth.paint(c || o.shirt)) }
  }

  const MARKS = {
    '?': ['M-26 -30C-26 -70 34 -72 34 -32C34 -4 2 -6 2 22M2 52v2', null, 18],
    '!': ['M0 -66L0 14M0 50v2', null, 22],
    sweat: ['M0 -44C22 -10 26 4 26 18A26 26 0 0 1 -26 18C-26 4 -22 -10 0 -44Z', '#8fd0ff', 7],
    heart: ['M0 40C-62 -4 -44 -50 -18 -46C-6 -44 0 -34 0 -26C0 -34 6 -44 18 -46C44 -50 62 -4 0 40Z', '#f0433c', 8],
    spark: ['M0 -54Q8 -8 50 0Q8 8 0 54Q-8 8 -50 0Q-8 -8 0 -54Z', '#ffd84a', 7],
    anger: ['M-34 -12Q-8 -8 -12 -36M12 -36Q8 -8 34 -12M34 12Q8 8 12 36M-12 36Q-8 8 -34 12', null, 13],
    idea: ['M0 -52C40 -52 46 -8 20 14C14 22 16 30 16 34L-16 34C-16 30 -14 22 -20 14C-46 -8 -40 -52 0 -52ZM-14 48L14 48', '#ffe27a', 8],
    zzz: ['M-40 40L-6 40L-40 4L-6 4M4 -4L30 -4L4 -36L30 -36', null, 11],
    x: ['M-44 -44L44 44M44 -44L-44 44', null, 26]
  }
  /** A symbol that pops up beside a head and leaves again. */
  function mark(kind, into, H, o) {
    const m = MARKS[kind]
    if (!m) throw new Error(`Unknown emote "${kind}". Known: ${Object.keys(MARKS).join(', ')}`)
    const g = svg('g', {}, into)
    const k = svg('g', { transform: `scale(${N((H / 1000) * 10) / 10})` }, g)
    const line = o.look === 'pencil' ? o.ink || '#37332f' : o.look === 'chalk' ? o.ink || '#f4f0e2' : null
    if (line) for (const [x, y] of [[0, 0], [4, 3]]) svg('path', { d: m[0], fill: 'none', stroke: kind === 'heart' || kind === 'x' || kind === 'anger' ? o.accent || line : line, 'stroke-width': o.look === 'chalk' ? 13 : 9, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', transform: `translate(${x} ${y})`, opacity: 0.8 }, k)
    else if (m[1]) svg('path', { d: m[0], fill: m[1], stroke: INK, 'stroke-width': m[2], 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, k)
    else {
      svg('path', { d: m[0], fill: 'none', stroke: INK, 'stroke-width': m[2] + 13, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, k)
      svg('path', { d: m[0], fill: 'none', stroke: kind === 'x' || kind === 'anger' ? '#e8322c' : '#ffd84a', 'stroke-width': m[2], 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, k)
    }
    return g
  }
  /** Things a cartoon figure can do that other figures cannot. */
  function extend(api, ctx, o, n, H) {
    const tl = ctx.tl
    const s = api.state
    // Reactions end with the scene, never after it.
    const within = (at, dur) => Math.max(0.35, Math.min(dur, ctx.D - at))
    api.talk = ({ at = 0, dur = 1.5 } = {}) => { dur = within(at, dur); tl.to(s, { talk: 1, duration: 0.12, ease: 'none' }, at); tl.to(s, { talk: 0, duration: 0.12, ease: 'none' }, Math.max(at + 0.13, at + dur - 0.12)); return api }
    api.brow = (v, { at = 0, dur = 0.25 } = {}) => { tl.to(s, { brow: v, duration: dur, ease: 'power2.out' }, at); return api }
    api.emote = (kind, { at = 0, dur = 1.6, side = 1 } = {}) => {
      dur = within(at, dur + 0.17) - 0.17
      const g = mark(kind, n.over, H, o)
      const m = { k: 0, up: 0 }
      tl.fromTo(m, { k: 0 }, { k: 1, duration: Math.min(0.34, dur), ease: 'back.out(2.2)' }, at)
      tl.to(m, { k: 0, duration: 0.16, ease: 'power2.in' }, at + dur)
      ctx.onLate((t) => {
        const j = api.joints
        const r = j.headR
        const drift = kind === 'zzz' ? ((t * 0.5) % 1) * -0.4 : Math.sin(t * 5) * 0.03
        const [dx, dy] = kind === 'sweat' ? [-0.86, -0.62] : kind === 'x' ? [0, 0] : [side * 1.15, -1.5]
        g.setAttribute('transform', `translate(${P(j.head[0] + dx * r, j.head[1] + (dy + drift) * r * (o.hat === 'tophat' ? 1.3 : 1))}) scale(${N(m.k * 100) / 100 || 0.001})`)
      })
      return api
    }
  }
  const LOOK = {
    build: {
      adult: { head: 0.138, neck: -0.012, torso: 0.3, arm: [0.13, 0.125], leg: [0.178, 0.178], stoop: 0 },
      child: { head: 0.182, neck: -0.014, torso: 0.27, arm: [0.115, 0.11], leg: [0.146, 0.146], stoop: 0 },
      elder: { head: 0.138, neck: -0.01, torso: 0.29, arm: [0.13, 0.125], leg: [0.17, 0.17], stoop: 13 }
    },
    // Big heads and short arms: raised arms go out to the side, never across the face.
    poses: {
      wave: { lean: -3, head: -4, armL: [-8, 14], armR: [118, 34], legL: [-6, 2], legR: [6, 2], mood: 0.7 },
      cheer: { lean: -4, head: -8, armL: [-122, -24], armR: [118, 26], legL: [-12, 4], legR: [12, 4], mood: 1 },
      think: { lean: 3, head: 8, armL: [16, 62], armR: [38, 104], legL: [-6, 2], legR: [7, 4], mood: -0.1 },
      shrug: { lean: -2, head: 8, armL: [-34, -74], armR: [34, 74], legL: [-7, 2], legR: [7, 2], brow: 0.8 },
      hips: { lean: -3, head: 2, armL: [-42, 86], armR: [-40, 88], legL: [-9, 2], legR: [9, 2] },
      scared: { lean: -12, head: -4, armL: [54, 96], armR: [66, 92], legL: [-14, 12], legR: [6, 18], mood: -1, brow: 1, jaw: 0.6 },
      salute: { lean: -2, head: 0, armL: [-6, 6], armR: [98, 118], legL: [-3, 1], legR: [3, 1] },
      dig: { lean: 30, head: 4, armL: [48, 24], armR: [30, 34], legL: [-18, 10], legR: [24, 26] },
      push: { lean: 22, head: -10, armL: [70, 8], armR: [76, 6], legL: [-30, 8], legR: [14, 26] }
    },
    // What an outfit looks like when nobody chose its colours.
    dress: { suit: { shirt: '#3d4568', accent: '#c8423a', trousers: '#333a58' }, labcoat: { shirt: '#f4f1e8', accent: '#3f6fb5' }, apron: { shirt: '#e9e2d2', accent: '#f7f3e8' }, stripes: { shirt: '#f4efe2', accent: '#c8423a' }, uniform: { shirt: '#6b6f52' }, overalls: { shirt: '#c8574a', accent: '#3f5f94' }, coat: { shirt: '#7a5236' }, robe: { shirt: '#e8dcc0' } },
    hips: 0.02,
    sole: 0.02,
    defaults: { height: 1000, stroke: null, skin: '#fbe3cd', shirt: '#3f7d3a', trousers: '#4a3324', shoes: '#1a0a1c', accent: '#d8b23a', hairColor: '#4a2c1a', hatColor: '#2b1b33', hat: 'none', hair: 'short', outfit: 'shirt', girth: 1, sleeve: null, gloves: null, brows: null },
    skin, extend
  }
  RM.looks.toon = LOOK
  /** Bold stick people: one thick ink line, a white head, colour only where it is asked for. */
  RM.looks.stick = Object.assign({}, LOOK, {
    hips: 0.03,
    bareHips: 0.004,
    sole: 0.012,
    build: {
      adult: { head: 0.142, neck: -0.012, torso: 0.3, arm: [0.145, 0.14], leg: [0.185, 0.185], stoop: 0 },
      child: { head: 0.188, neck: -0.014, torso: 0.27, arm: [0.125, 0.12], leg: [0.15, 0.15], stoop: 0 },
      elder: { head: 0.142, neck: -0.01, torso: 0.29, arm: [0.145, 0.14], leg: [0.178, 0.178], stoop: 15 }
    },
    defaults: Object.assign({}, LOOK.defaults, { height: 700, stroke: null, ink: '#141414', skin: '#ffffff', shirt: '#ffffff', hair: 'none', hairColor: '#141414', hatColor: '#2f6fe0', accent: '#ff4a3d', outfit: 'none' })
  })
  RM.toonShapes = { HAIR, HATS, D, extend, LOOK }

  // ---- animals -------------------------------------------------------------
  // One four-legged rig. Lengths are shares of the body length; angles are degrees above level.
  const KIND = {
    dog: { body: 0.17, chest: 0.2, leg: 0.42, neck: [0.2, 52, 0.1], head: 0.17, snout: [0.2, 0.09], ear: 'flop', tail: ['curve', 0.36, 48], color: '#eab53a', belly: '#f6e2b0', nose: INK, thick: 0.058 },
    cat: { body: 0.14, chest: 0.145, leg: 0.32, neck: [0.13, 40, 0.09], head: 0.16, snout: [0.07, 0.065], ear: 'point', tail: ['curl', 0.62, 70], color: '#8d8a94', belly: '#d8d4dc', nose: '#d8707a', thick: 0.046 },
    fox: { body: 0.14, chest: 0.155, leg: 0.36, neck: [0.15, 42, 0.085], head: 0.145, snout: [0.2, 0.06], ear: 'point', tail: ['brush', 0.52, 14], color: '#e2742b', belly: '#fbeede', nose: INK, thick: 0.044 },
    wolf: { body: 0.18, chest: 0.21, leg: 0.46, neck: [0.2, 38, 0.12], head: 0.165, snout: [0.21, 0.08], ear: 'point', tail: ['brush', 0.42, -24], color: '#7a7f8c', belly: '#c9ccd4', nose: INK, thick: 0.056 },
    horse: { body: 0.2, chest: 0.21, leg: 0.68, neck: [0.44, 54, 0.12], head: 0.115, snout: [0.3, 0.085], ear: 'point', tail: ['hair', 0.5, -40], color: '#9a5a2c', belly: '#b97a45', nose: '#3a2018', thick: 0.05, mane: '#2e1a14', hoof: true },
    cow: { body: 0.25, chest: 0.24, leg: 0.4, neck: [0.18, 22, 0.13], head: 0.13, snout: [0.2, 0.105], ear: 'side', tail: ['rope', 0.42, -70], color: '#f4efe4', belly: '#e8d3c0', nose: '#d99a92', thick: 0.06, patch: '#3b2a2a', horn: true, hoof: true },
    pig: { body: 0.25, chest: 0.24, leg: 0.24, neck: [0.1, 14, 0.18], head: 0.17, snout: [0.13, 0.085], ear: 'flop', tail: ['spring', 0.12, 30], color: '#f2a7a4', belly: '#f9cbc6', nose: '#d9777a', thick: 0.06, hoof: true },
    sheep: { body: 0.27, chest: 0.25, leg: 0.3, neck: [0.14, 30, 0.12], head: 0.125, snout: [0.13, 0.08], ear: 'side', tail: ['stub', 0.08, 10], color: '#f7f1e2', belly: '#e6dcc6', nose: INK, thick: 0.045, wool: true, face: '#3a2f33', legs: '#3a2f33' },
    bear: { body: 0.27, chest: 0.27, leg: 0.34, neck: [0.12, 24, 0.19], head: 0.185, snout: [0.14, 0.09], ear: 'round', tail: ['stub', 0.05, 10], color: '#7a4a2a', belly: '#a06a40', nose: INK, thick: 0.094 },
    lion: { body: 0.18, chest: 0.21, leg: 0.42, neck: [0.18, 40, 0.13], head: 0.165, snout: [0.13, 0.085], ear: 'round', tail: ['tuft', 0.52, 40], color: '#e0a23c', belly: '#f1cf8d', nose: '#6b2c22', thick: 0.066, mane: '#a4541c', ruff: true },
    elephant: { body: 0.32, chest: 0.31, leg: 0.42, neck: [0.1, 26, 0.24], head: 0.22, snout: [0, 0], ear: 'sail', tail: ['rope', 0.28, -60], color: '#9298a6', belly: '#a9afbc', nose: INK, thick: 0.12, trunk: true, hoof: false }
  }
  function makeAnimal(ctx, parent, kind, opt) {
    const K = KIND[kind]
    if (!K) throw new Error(`Unknown animal "${kind}". Known: ${Object.keys(KIND).join(', ')}, bird`)
    const o = Object.assign({ x: 540, y: 1500, facing: 1, name: kind, height: 500, stroke: null, collar: null, saddle: null, pose: 'stand' }, K, opt)
    const host = typeof parent === 'string' ? ctx.$(parent) : parent
    if (!host) throw new Error(`Animal "${o.name}": no element for ${parent}`)
    const place = o.place || null
    const ov = svg('g', { 'data-ov': o.name }, host)
    ov.style.transformBox = 'fill-box'
    ov.style.transformOrigin = 'center'
    const g = svg('g', { 'data-el': o.name }, place ? place.into(ov) : ov)
    const tall = K.leg + K.body + Math.max(0, Math.sin(K.neck[1] * RAD) * K.neck[0] + K.head * 1.15 + K.body * 0.2)
    const B = o.height / tall
    const w = o.stroke || clamp(o.height * 0.017, 5, 17)
    const seed = hash(o.name)
    const defs = svg('defs', {}, g)
    const root = svg('g', {}, g)
    const coat = shadeIn(defs, o.color)
    const headC = shadeIn(defs, o.face || o.color, { round: true, deep: 0.2 })
    const legC = o.legs || o.color
    const S = Object.assign({ x: o.x, y: o.y, face: o.facing, sit: 0, lie: 0, head: 0, neck: 0, wag: 0.4, jaw: 0, walk: 0, run: 0, phase: 0, lift: 0, alpha: 1, blink: 0, brow: 0 }, POSE[o.pose] || {})
    const st = (d, c, width) => svg('path', { d: '', fill: 'none', stroke: c, 'stroke-width': N(width), 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, d)
    const fl = (d, c, width = w) => svg('path', { d: '', fill: c, stroke: INK, 'stroke-width': N(width), 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, d)
    const T = K.thick * B
    const legSet = (c) => { const q = svg('g', {}, root); return { ink: st(q, INK, T * 2 + w * 1.9), fill: st(q, c, T * 2), foot: fl(q, o.hoof ? '#2c1c22' : c, w * 0.8) } }
    const tailN = [st(root, INK, 1), st(root, css(o.color), 1), fl(root, css(o.color))]
    const farH = legSet(dark(legC, 0.26))
    const farF = legSet(dark(legC, 0.26))
    const under = svg('g', {}, root)
    const maneB = K.ruff || (K.mane && !K.ruff) ? fl(root, css(o.mane)) : null
    const over = svg('g', {}, root)
    // Outline first, colour second, so the body, neck and head join without a seam.
    const bodyInk = svg('path', { fill: INK, stroke: INK, 'stroke-width': N(w * 2), 'stroke-linejoin': 'round' }, under)
    const bodyFill = svg('path', { fill: coat.url }, over)
    const patches = o.patch ? [0, 1, 2].map(() => svg('path', { fill: css(o.patch) }, over)) : []
    const belly = svg('path', { fill: css(o.belly), opacity: 0.85 }, over)
    const nearH = legSet(css(legC))
    const thigh = svg('path', { fill: css(legC) }, root)
    const thighLine = st(root, INK, w * 0.9)
    const nearF = legSet(css(legC))
    const shoulder = svg('path', { fill: css(legC) }, root)
    const saddle = o.saddle ? fl(root, css(o.saddle)) : null
    const neckG = svg('g', {}, root)
    const collar = o.collar ? st(neckG, css(o.collar), B * 0.05) : null
    const headG = svg('g', {}, root)
    const h = K.head * B
    const headIn = {}
    if (K.ruff) headIn.ruff = svg('path', { d: Array.from({ length: 15 }, (_, i) => { const a = (i / 14) * Math.PI * 2; const r = h * (i % 2 ? 1.75 : 1.5); return `${i ? 'L' : 'M'}${P(Math.cos(a) * r - h * 0.3, Math.sin(a) * r)}` }).join('') + 'Z', fill: css(o.mane), stroke: INK, 'stroke-width': N(w), 'stroke-linejoin': 'round' }, headG)
    if (K.horn) svg('path', { d: `M${P(h * 0.1, -h * 0.86)}Q${P(h * 0.5, -h * 1.5)} ${P(h * 0.9, -h * 1.4)}Q${P(h * 0.7, -h)} ${P(h * 0.46, -h * 0.7)}Z`, fill: '#efe2c2', stroke: INK, 'stroke-width': N(w * 0.8), 'stroke-linejoin': 'round' }, headG)
    const ears = { point: 'M-.62 -.62L-.5 -1.62L.12 -.86Z', flop: '', round: 'M-.86 -.52A.4 .4 0 1 1 -.1 -.98Z', side: 'M-.7 -.5C-1.4 -.9 -1.7 -.4 -1.6 -.1C-1.2 0 -.9 -.1 -.66 -.2Z', sail: '' }
    const earBack = ears[K.ear] ? svg('path', { d: D(ears[K.ear], h), transform: `translate(${P(h * 0.5, h * 0.02)})`, fill: dark(o.face || o.color, 0.26), stroke: INK, 'stroke-width': N(w * 0.9), 'stroke-linejoin': 'round' }, headG) : null
    const jaw = K.trunk ? null : fl(headG, dark(o.face || o.color, 0.12), w * 0.9)
    const tongue = svg('path', { fill: '#e2525c', stroke: INK, 'stroke-width': N(w * 0.6), 'stroke-linejoin': 'round' }, headG)
    svg('ellipse', { cx: 0, cy: 0, rx: N(h), ry: N(h * 0.96), fill: headC.url, stroke: INK, 'stroke-width': N(w) }, headG)
    const [sl, sr] = [K.snout[0] * B, K.snout[1] * B]
    if (!K.trunk) {
      svg('path', { d: `M${P(h * 0.3, -sr * 0.5)}C${P(h * 0.9, -sr * 1.15)} ${P(h * 0.7 + sl, -sr * 0.9)} ${P(h * 0.72 + sl, 0)}C${P(h * 0.72 + sl, sr * 0.95)} ${P(h * 0.9, sr * 1.2)} ${P(h * 0.28, sr * 1.15)}Z`, transform: `translate(0 ${N(h * 0.24)})`, fill: css(o.face ? o.face : o.belly), stroke: INK, 'stroke-width': N(w * 0.95), 'stroke-linejoin': 'round' }, headG)
      svg('ellipse', { cx: N(h * 0.7 + sl), cy: N(h * 0.24 - sr * 0.45), rx: N(sr * 0.42), ry: N(sr * 0.36), fill: css(o.nose), stroke: INK, 'stroke-width': N(w * 0.5) }, headG)
    }
    const trunk = K.trunk ? [st(headG, INK, h * 0.62 + w * 2), st(headG, css(o.color), h * 0.62)] : null
    if (K.trunk) svg('path', { d: D('M.5 .3Q1.2 .6 1.4 1.1Q.9 .96 .4 .7Z', h), fill: '#fbf3e0', stroke: INK, 'stroke-width': N(w * 0.8), 'stroke-linejoin': 'round' }, headG)
    const eye = svg('ellipse', { fill: INK }, headG)
    const lid = st(headG, INK, w * 0.7)
    const earN = K.ear === 'flop' || K.ear === 'sail' ? fl(headG, dark(o.face || o.color, 0.16)) : svg('path', { d: D(ears[K.ear], h), transform: `translate(${P(-h * 0.08, h * 0.06)})`, fill: css(o.face || o.color), stroke: INK, 'stroke-width': N(w * 0.9), 'stroke-linejoin': 'round' }, headG)
    const front = svg('g', {}, headG)
    const blob = (pts) => {
      // A smooth closed curve through points.
      const m = pts.length
      let d = `M${P(...pts[0])}`
      for (let i = 0; i < m; i++) { const [a, b, c, e] = [pts[(i + m - 1) % m], pts[i], pts[(i + 1) % m], pts[(i + 2) % m]]; d += `C${P(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6)} ${P(c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6)} ${P(...c)}` }
      return d + 'Z'
    }
    function draw(t) {
      const mv = clamp(S.walk + S.run)
      const run = S.run / Math.max(0.001, S.walk + S.run)
      const f = S.face < 0 ? -1 : 1
      const sq = Math.max(0.12, Math.abs(S.face))
      const L = K.leg * B
      const breathe = Math.sin(t * 2.3 + seed) * B * 0.004
      const bob = mv * Math.abs(Math.sin(S.phase)) * B * lerp(0.012, 0.06, run)
      const y0 = -L - K.body * B * 0.55
      const sit = S.sit
      const lie = S.lie
      const hipP = [-0.36 * B + sit * 0.1 * B, y0 + sit * (L * 0.72) + lie * (L * 0.86) - bob]
      const shP = [0.34 * B - sit * 0.12 * B, y0 + lie * (L * 0.86) - sit * B * 0.05 - bob * 0.7]
      const rb = K.body * B
      const rc = K.chest * B + breathe
      const ax = shP[0] - hipP[0]
      const ay = shP[1] - hipP[1]
      const al = Math.hypot(ax, ay)
      const u = [ax / al, ay / al]
      const v = [-u[1], u[0]]
      const at = (p, a, b) => [p[0] + u[0] * a + v[0] * b, p[1] + u[1] * a + v[1] * b]
      const nA = (K.neck[1] + S.neck - lie * 6) * RAD
      const nk = [shP[0] + Math.cos(nA) * K.neck[0] * B + rc * 0.34, shP[1] - Math.sin(nA) * K.neck[0] * B - rc * 0.2]
      const nd = [Math.cos(nA), -Math.sin(nA)]
      const nn = [-nd[1], nd[0]]
      const nr = K.neck[2] * B
      const nq = (a, b) => [nk[0] + nd[0] * a + nn[0] * b, nk[1] + nd[1] * a + nn[1] * b]
      const pts = [at(hipP, -rb * 0.98, 0), at(hipP, -rb * 0.35, -rb * 0.95), at(hipP, al * 0.5, -rb * 0.86), at(shP, -rc * 0.1, -rc * 0.9), nq(-nr * 0.3, -nr), nq(nr * 0.5, 0), nq(-nr * 0.2, nr), at(shP, rc * 0.86, rc * 0.22), at(shP, rc * 0.1, rc * 0.92), at(hipP, al * 0.46, rb * 0.8), at(hipP, rb * 0.1, rb * 0.94)]
      const d = o.wool ? woolly(pts, B) : blob(pts)
      bodyInk.setAttribute('d', d)
      bodyFill.setAttribute('d', d)
      belly.setAttribute('d', o.wool ? '' : blob([at(shP, rc * 0.72, rc * 0.24), at(shP, rc * 0.08, rc * 0.4), at(hipP, al * 0.5, rb * 0.46), at(hipP, rb * 0.3, rb * 0.66), at(hipP, al * 0.46, rb * 0.76), at(shP, rc * 0.1, rc * 0.86)]))
      patches.forEach((p, i) => { const c = at(hipP, al * [0.06, 0.52, 0.94][i], rb * [-0.36, -0.1, -0.42][i]); const r = rb * [0.4, 0.34, 0.3][i]; p.setAttribute('d', blob(Array.from({ length: 6 }, (_, k) => [c[0] + Math.cos(k * 1.05) * r * (1 + jit(seed + k, i) * 0.3), c[1] + Math.sin(k * 1.05) * r * 0.8]))) })
      const leg = (nodes, from, base, phase, hind, fold) => {
        const sw = Math.sin(S.phase + phase)
        const lift = Math.max(0, Math.cos(S.phase + phase))
        const A = lerp(0.3, 0.62, run) * L
        let foot = [base + sw * A * mv, -lift * L * lerp(0.16, 0.34, run) * mv - bob * 0.2]
        let knee = [lerp(from[0], foot[0], 0.5) + (hind ? -1 : 1) * B * (0.03 + mv * lift * 0.07), lerp(from[1], foot[1], 0.52)]
        if (hind && sit) { foot = [lerp(foot[0], hipP[0] + B * 0.24, sit), lerp(foot[1], 0, sit)]; knee = [lerp(knee[0], hipP[0] - B * 0.03, sit), lerp(knee[1], -T * 0.9, sit)] }
        if (lie) { foot = [lerp(foot[0], from[0] + (hind ? 0.26 : 0.34) * B, lie), lerp(foot[1], 0, lie)]; knee = [lerp(knee[0], from[0] + (hind ? -0.02 : 0.08) * B, lie), lerp(knee[1], -T * 0.8, lie)] }
        const e = [foot[0], foot[1] - T * 0.9]
        const line = `M${P(...from)}Q${P(...knee)} ${P(...e)}`
        nodes.ink.setAttribute('d', line)
        nodes.fill.setAttribute('d', line)
        nodes.foot.setAttribute('d', o.hoof ? `M${P(e[0] - T * 1.02, foot[1] - T * 0.9)}L${P(e[0] + T * 1.02, foot[1] - T * 0.9)}L${P(e[0] + T * 1.3, foot[1])}L${P(e[0] - T * 1.1, foot[1])}Z` : `M${P(e[0] - T * 1.05, foot[1])}C${P(e[0] - T * 1.3, foot[1] - T * 1.5)} ${P(e[0] + T * 1.7, foot[1] - T * 1.7)} ${P(e[0] + T * 2.05, foot[1])}Z`)
        return knee
      }
      const hb = [hipP[0] + rb * 0.05, hipP[1] + rb * 0.25]
      const fb = [shP[0] + rc * 0.05, shP[1] + rc * 0.3]
      leg(farH, [hb[0] + B * 0.05, hb[1]], hb[0] + B * 0.07, 0, true)
      leg(farF, [fb[0] + B * 0.05, fb[1]], fb[0] + B * 0.07, Math.PI, false)
      const kn = leg(nearH, hb, hb[0], Math.PI, true)
      leg(nearF, fb, fb[0], 0, false)
      const th = lerp(rb * 0.62, rb * 1.02, Math.max(sit, lie * 0.8))
      const tc = [lerp(hb[0], hipP[0] + B * 0.03, sit), lerp(hb[1] - rb * 0.1, Math.min(hipP[1] + rb * 0.32, -th * 0.9), Math.max(sit, lie))]
      thigh.setAttribute('d', `M${P(tc[0] - th, tc[1])}a${P(th, th)} 0 1 0 ${P(th * 2, 0)}a${P(th, th)} 0 1 0 ${P(-th * 2, 0)}Z`)
      thighLine.setAttribute('d', sit > 0.3 || lie > 0.3 ? `M${P(tc[0] - th * 0.5, tc[1] - th * 0.8)}A${P(th, th)} 0 0 1 ${P(tc[0] + th * 0.92, tc[1] + th * 0.36)}` : '')
      thigh.setAttribute('opacity', 1)
      shoulder.setAttribute('d', `M${P(fb[0] - T * 1.02, fb[1] + T * 0.5)}a${P(T * 1.02, T * 1.02)} 0 0 1 ${P(T * 2.04, 0)}Z`)
      if (saddle) { const a = at(hipP, al * 0.34, -rb * 0.98); const b = at(hipP, al * 0.74, -rb * 0.98); saddle.setAttribute('d', `M${P(...a)}Q${P((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + rb * 0.2)} ${P(...b)}L${P(b[0] - B * 0.02, b[1] + rb * 0.95)}L${P(a[0] + B * 0.03, a[1] + rb * 0.95)}Z`) }

      const hd = [nk[0] + nd[0] * nr * 0.4 + h * 0.2, nk[1] + nd[1] * nr * 0.4 - h * 0.35]
      const ha = S.head + S.neck * -0.2 + Math.sin(t * 1.1 + seed) * 1.2
      if (collar) collar.setAttribute('d', `M${P(...nq(-nr * 0.6, -nr * 0.95))}Q${P(...nq(-nr * 1.0, 0))} ${P(...nq(-nr * 0.7, nr * 0.98))}`)
      if (maneB && !K.ruff) maneB.setAttribute('d', blob([[hd[0] - h * 0.1, hd[1] - h * 1.1], [hd[0] + h * 0.3, hd[1] - h * 0.8], nq(-nr * 0.4, -nr * 0.5), at(shP, 0, -rc * 0.8), at(shP, -rc * 0.7, -rc * 1.02), nq(-nr * 1.6, -nr * 1.7), nq(0, -nr * 1.7)]))
      headG.setAttribute('transform', `translate(${P(...hd)}) rotate(${N(ha)})`)
      const op = clamp(S.jaw + (mv * run) * 0.4)
      if (jaw) jaw.setAttribute('d', `M${P(h * 0.1, h * 0.5)}L${P(h * 0.6 + sl * 0.82, h * 0.3 + sr * 0.7 + op * sr * 1.3)}Q${P(h * 0.5 + sl * 0.5, h * 0.5 + sr * 1.3 + op * sr * 1.5)} ${P(h * 0.1, h * 0.92)}Z`)
      const tg = clamp(op * 1.3 - 0.2)
      tongue.setAttribute('d', tg > 0.02 && !K.trunk ? `M${P(h * 0.5 + sl * 0.3, h * 0.3 + sr * 0.9)}q${P(sr * 0.1, sr * 2.2 * tg)} ${P(sr * 0.6, sr * 2.2 * tg)}q${P(sr * 0.7, -sr * 0.2)} ${P(sr * 0.3, -sr * 2.1 * tg)}Z` : '')
      const bl = (t * 0.23 + (seed % 89) / 89) % 1 > 0.97 ? 0.12 : 1 - S.blink * 0.9
      set(eye, { cx: N(h * 0.36), cy: N(-h * 0.18), rx: N(h * 0.1), ry: N(h * 0.14 * bl) })
      lid.setAttribute('d', `M${P(h * 0.18, -h * 0.46 - S.brow * h * 0.08)}Q${P(h * 0.36, -h * (0.58 + S.brow * 0.1))} ${P(h * 0.56, -h * 0.48 + S.brow * h * 0.04)}`)
      if (K.ear === 'flop') { const q = mv * Math.sin(S.phase * 2) * h * 0.14 + Math.sin(t * 2 + seed) * h * 0.02; earN.setAttribute('d', `M${P(-h * 0.5, -h * 0.74)}C${P(-h * 0.9, -h * 0.5)} ${P(-h * 0.98 - q, h * 0.4)} ${P(-h * 0.66 - q, h * 0.72)}C${P(-h * 0.36, h * 0.8)} ${P(-h * 0.04, h * 0.3)} ${P(-h * 0.02, -h * 0.5)}Z`) }
      if (K.ear === 'sail') { const q = Math.sin(t * 1.6 + seed) * h * 0.08; earN.setAttribute('d', `M${P(-h * 0.1, -h * 0.8)}C${P(-h * 1.2 - q, -h * 1.3)} ${P(-h * 1.7 - q, h * 0.2)} ${P(-h * 0.9 - q, h * 0.9)}C${P(-h * 0.5, h * 1.1)} ${P(-h * 0.1, h * 0.6)} ${P(h * 0.02, h * 0.2)}Z`) }
      if (trunk) { const q = Math.sin(t * 1.3 + seed) * h * 0.14 + S.jaw * h * 1.2; const dd = `M${P(h * 0.66, h * 0.04)}C${P(h * 1.5, h * 0.3)} ${P(h * 1.3, h * 1.5 - q * 0.4)} ${P(h * 1.26 + q * 0.6, h * 1.96 - q)}`; trunk.forEach((n) => n.setAttribute('d', dd)) }
      if (earBack) earBack.setAttribute('opacity', 1)

      const [tk, tl0, ta] = K.tail
      const wag = Math.sin(t * (4 + S.wag * 12)) * S.wag * 12 + Math.sin(t * 1.4 + seed) * 3
      const tA = (ta + wag + sit * 8 + mv * 10) * RAD
      const base = at(hipP, -rb * 0.82, -rb * 0.35)
      const tl = tl0 * B
      const tip = [base[0] - Math.cos(tA) * tl, base[1] - Math.sin(tA) * tl]
      let path = `M${P(...base)}Q${P(base[0] - Math.cos(tA * 0.3) * tl * 0.6, base[1] - Math.sin(tA * 0.3) * tl * 0.6)} ${P(...tip)}`
      let tw = { curve: 0.05, curl: 0.045, brush: 0.05, hair: 0.05, rope: 0.026, tuft: 0.03, stub: 0.09, spring: 0.03 }[tk] * B
      if (tk === 'curl') path = `M${P(...base)}C${P(base[0] - tl * 0.5, base[1] + tl * 0.02)} ${P(tip[0] - tl * 0.24, tip[1] + tl * 0.2)} ${P(...tip)}`
      if (tk === 'spring') path = `M${P(...base)}q${P(-tl * 0.8, -tl * 0.2)} ${P(-tl * 0.5, -tl * 0.8)}q${P(tl * 0.5, 0)} ${P(0, tl * 0.4)}`
      const brush = tk === 'brush' || tk === 'hair'
      tailN[0].setAttribute('stroke-width', N(tw + w * 2))
      tailN[1].setAttribute('stroke-width', N(tw))
      tailN[0].setAttribute('d', brush ? '' : path)
      tailN[1].setAttribute('d', brush ? '' : path)
      if (brush) {
        const s1 = Math.sin(tA)
        const c1 = Math.cos(tA)
        const q = (a, b) => [base[0] - c1 * a - s1 * b, base[1] - s1 * a + c1 * b]
        tailN[2].setAttribute('d', blob([q(0, -tw * 0.8), q(tl * 0.5, -tl * 0.2), q(tl, 0), q(tl * 0.5, tl * 0.2), q(0, tw * 0.8)]))
        tailN[2].setAttribute('fill', tk === 'hair' ? css(o.mane) : css(o.color))
      } else if (tk === 'tuft' || tk === 'rope') { tailN[2].setAttribute('d', `M${P(tip[0] - B * 0.04, tip[1])}a${P(B * 0.04, B * 0.05)} 0 1 0 ${P(B * 0.08, 0)}a${P(B * 0.04, B * 0.05)} 0 1 0 ${P(-B * 0.08, 0)}Z`); tailN[2].setAttribute('fill', o.mane ? css(o.mane) : INK) }

      const X = place ? 0 : S.x
      const Y = place ? 0 : S.y
      root.setAttribute('transform', `translate(${P(X, Y - S.lift)}) scale(${(f * sq).toFixed(3)} 1)`)
      root.setAttribute('opacity', S.alpha.toFixed(3))
      const J = (p) => [X + p[0] * f * sq, Y - S.lift + p[1]]
      api.joints = { hip: J(hipP), neck: J(nk), chest: J(shP), head: J(hd), headR: h, handL: J(fb), handR: J(fb), footL: J([hb[0], 0]), footR: J([fb[0], 0]), back: J(at(hipP, al * 0.54, -rb)), mouth: J([hd[0] + h * 0.7 + sl, hd[1] + h * 0.3]) }
      api.blobs = [[J(hipP), rb], [J(shP), rc], [J([(hipP[0] + shP[0]) / 2, (hipP[1] + shP[1]) / 2]), (rb + rc) / 2], [J(hd), h], [J(nk), nr]]
      api.sticks = [[J(hb), J([hb[0], 0]), T], [J(fb), J([fb[0], 0]), T]]
    }
    const api = {
      state: S, node: g, joints: {}, spec: o,
      pose(p, { at = 0, dur = 0.6, ease = 'power2.inOut' } = {}) {
        const v = typeof p === 'string' ? Object.assign({ sit: 0, lie: 0, head: 0, neck: 0 }, POSE[p]) : p
        if (typeof p === 'string' && !POSE[p]) throw new Error(`Unknown animal pose "${p}". Known: ${Object.keys(POSE).join(', ')}`)
        ctx.tl.to(S, Object.assign({ duration: Math.max(0.01, dur), ease }, v), at)
        return api
      },
      walk({ to, at = 0, dur = 2, run = false, ease = 'sine.inOut' } = {}) {
        const pos = place ? place.pos : S
        const from = api._x == null ? pos.x : api._x
        const dist = Math.abs(to - from) * (place ? place.unit : 1)
        const cyc = dist / (4 * K.leg * B * (run ? 0.62 * 1.4 : 0.3))
        const key = run ? 'run' : 'walk'
        const base = api._ph || 0
        ctx.tl.set(S, { face: to >= from ? 1 : -1 }, at)
        ctx.tl.fromTo(pos, { x: from }, { x: to, duration: dur, ease, immediateRender: false }, at)
        ctx.tl.fromTo(S, { phase: base }, { phase: base + cyc * Math.PI * 2, duration: dur, ease, immediateRender: false }, at)
        ctx.tl.to(S, { [key]: 1, duration: Math.min(0.2, dur / 4), ease: 'sine.out' }, at)
        ctx.tl.to(S, { [key]: 0, duration: Math.min(0.26, dur / 4), ease: 'sine.in' }, at + dur - Math.min(0.26, dur / 4))
        api._x = to
        api._ph = base + cyc * Math.PI * 2
        return api
      },
      face(dir, { at = 0, dur = 0.25 } = {}) { ctx.tl.to(S, { face: dir, duration: dur, ease: 'sine.inOut' }, at); return api },
      /** Something carried in the mouth, drawn around 0,0. */
      hold(node) { const q = svg('g', { transform: `translate(${P(h * 0.62 + sl * 0.7, h * 0.3 + sr * 0.8)})` }, front); q.appendChild(node); return api },
      recolor(c) { coat.paint(c || o.color); headC.paint(c || o.face || o.color) }
    }
    extend(api, ctx, o, { over: svg('g', {}, g) }, o.height > 700 ? 1000 : Math.max(420, o.height))
    g.__fig = api
    ctx.onFrame(draw)
    return api
  }
  const POSE = { stand: {}, sit: { sit: 1, neck: 12 }, lie: { lie: 1 }, sniff: { neck: -64, head: 26 }, lookUp: { neck: 12, head: -24 }, lookDown: { neck: -20, head: 20 }, proud: { neck: 14, head: -8, wag: 0.9 }, sad: { neck: -26, head: 22, wag: 0 }, bark: { neck: 8, head: -14, jaw: 1 } }
  function woolly(pts, B) {
    let d = ''
    const m = pts.length
    pts.forEach((p, i) => { const q = pts[(i + 1) % m]; const dx = q[0] - p[0]; const dy = q[1] - p[1]; const l = Math.hypot(dx, dy); const k = Math.max(1, Math.round(l / (B * 0.11))); if (!i) d = `M${P(...p)}`; for (let j = 1; j <= k; j++) { const r = l / k * 0.56; d += `a${P(r, r)} 0 0 1 ${P(dx / k, dy / k)}` } })
    return d + 'Z'
  }

  function makeBird(ctx, parent, opt) {
    const o = Object.assign({ x: 540, y: 1500, facing: 1, name: 'bird', height: 260, color: '#4b8fd6', belly: '#f6ead0', beak: '#f29a2e', wing: null, legs: 1, long: 1, fly: 0 }, opt)
    const host = typeof parent === 'string' ? ctx.$(parent) : parent
    const place = o.place || null
    const ov = svg('g', { 'data-ov': o.name }, host)
    ov.style.transformBox = 'fill-box'
    ov.style.transformOrigin = 'center'
    const g = svg('g', { 'data-el': o.name }, place ? place.into(ov) : ov)
    const defs = svg('defs', {}, g)
    const root = svg('g', {}, g)
    const B = o.height / (1.05 + 0.32 * o.legs)
    const w = o.stroke || clamp(o.height * 0.022, 4, 15)
    const seed = hash(o.name)
    const coat = shadeIn(defs, o.color)
    const ink = { stroke: INK, 'stroke-width': N(w), 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }
    const wingC = o.wing || dark(o.color, 0.22)
    const legs = [0, 1].map(() => svg('path', { fill: 'none', ...ink, stroke: INK, 'stroke-width': N(w * 1.1) }, root))
    const farW = svg('path', { fill: dark(wingC, 0.2), ...ink }, root)
    svg('path', { d: `M${P(-B * 0.34, -B * 0.06)}L${P(-B * (0.6 + 0.24 * o.long), -B * 0.16)}L${P(-B * (0.62 + 0.2 * o.long), B * 0.04)}L${P(-B * 0.3, B * 0.1)}Z`, fill: css(wingC), ...ink }, root)
    svg('path', { d: `M${P(B * 0.5, -B * 0.4)}L${P(B * 0.8, -B * 0.32)}L${P(B * 0.5, -B * 0.22)}Z`, fill: css(o.beak), ...ink }, root)
    svg('path', { d: `M${P(-B * 0.42, 0)}C${P(-B * 0.3, B * 0.38)} ${P(B * 0.3, B * 0.34)} ${P(B * 0.4, -B * 0.04)}C${P(B * 0.62, -B * 0.14)} ${P(B * 0.62, -B * 0.6)} ${P(B * 0.3, -B * 0.62)}C${P(B * 0.02, -B * 0.62)} ${P(-B * 0.02, -B * 0.34)} ${P(-B * 0.12, -B * 0.26)}C${P(-B * 0.3, -B * 0.2)} ${P(-B * 0.44, -B * 0.14)} ${P(-B * 0.42, 0)}Z`, fill: coat.url, ...ink }, root)
    svg('path', { d: `M${P(-B * 0.12, B * 0.22)}C${P(B * 0.2, B * 0.26)} ${P(B * 0.36, B * 0.08)} ${P(B * 0.38, -B * 0.12)}C${P(B * 0.2, 0)} ${P(0, B * 0.04)} ${P(-B * 0.12, B * 0.22)}Z`, fill: css(o.belly) }, root)
    const eye = svg('ellipse', { cx: N(B * 0.36), cy: N(-B * 0.42), rx: N(B * 0.04), ry: N(B * 0.055), fill: INK }, root)
    const nearW = svg('path', { fill: css(wingC), ...ink }, root)
    const S = { x: o.x, y: o.y, face: o.facing, fly: o.fly, lift: 0, tilt: 0, alpha: 1, peck: 0 }
    const api = { state: S, node: g, joints: {}, spec: o, face(dir, { at = 0, dur = 0.2 } = {}) { ctx.tl.to(S, { face: dir, duration: dur }, at); return api }, fly(on, { at = 0, dur = 0.3 } = {}) { ctx.tl.to(S, { fly: on === false ? 0 : 1, duration: dur }, at); return api }, recolor: (c) => coat.paint(c || o.color) }
    ctx.onFrame((t) => {
      const f = S.face < 0 ? -1 : 1
      const a = lerp(12, Math.sin(t * 15 + seed) * 62 - 8, S.fly) * RAD
      const wing = (n, k) => { const l = B * lerp(0.44, 0.82 * o.long, S.fly); const c = Math.cos(a) * l; const s = Math.sin(a) * l; n.setAttribute('d', `M${P(B * 0.12 + k, -B * 0.16)}Q${P(-c * 0.5 + k, -B * 0.24 + s * 0.4 - B * 0.12)} ${P(-c * 0.9 + k, -B * 0.1 + s)}Q${P(-c * 0.4 + k, B * 0.1 + s * 0.4)} ${P(B * 0.02 + k, B * 0.1)}Z`) }
      wing(nearW, 0)
      wing(farW, S.fly * B * 0.1)
      farW.setAttribute('opacity', S.fly > 0.05 ? 1 : 0)
      const L = o.legs * B * 0.34 * (1 - S.fly * 0.7)
      legs.forEach((n, i) => { const x = B * (i ? 0.08 : -0.04) - S.fly * B * 0.1; n.setAttribute('d', L > 1 ? `M${P(x, B * 0.2)}L${P(x - S.fly * B * 0.12, B * 0.2 + L)}l${P(B * 0.1, 0)}` : '') })
      eye.setAttribute('ry', N(B * 0.055 * ((t * 0.3 + (seed % 71) / 71) % 1 > 0.96 ? 0.1 : 1)))
      const X = place ? 0 : S.x
      const Y = place ? 0 : S.y
      const up = B * 0.2 + o.legs * B * 0.34
      root.setAttribute('transform', `translate(${P(X, Y - up - S.lift)}) rotate(${N(S.tilt * f + S.peck * 50 * f)}) scale(${f} 1)`)
      root.setAttribute('opacity', S.alpha)
      api.joints = { hip: [X, Y - up], neck: [X + f * B * 0.2, Y - up - B * 0.3], head: [X + f * B * 0.3, Y - up - B * 0.4], headR: B * 0.24, handL: [X, Y - up], handR: [X, Y - up], footL: [X, Y], footR: [X, Y] }
      api.blobs = [[[X, Y - up - S.lift], B * 0.3], [[X + f * B * 0.3, Y - up - S.lift - B * 0.38], B * 0.24]]
      api.sticks = []
    })
    g.__fig = api
    return api
  }
  RM.toon = { rgb, mix, css, dark, pale, INK, makeAnimal: (ctx, parent, kind, opt) => (kind === 'bird' ? makeBird(ctx, parent, opt || {}) : makeAnimal(ctx, parent, kind, opt || {})), kinds: [...Object.keys(KIND), 'bird'] }
  RM.extras.push((ctx) => { ctx.animal = (parent, kind, opt) => RM.toon.makeAnimal(ctx, parent, kind, opt) })
})()
