/*
 * Frame Studio scene kit.
 * Every scene is a function of time: one timeline per scene, plus figures, cameras and canvases
 * that redraw themselves from the clock. Any frame can be reached by seeking straight to it.
 */
;(function () {
  'use strict'
  const DATA = (window.RM_DATA = Object.assign({ scenes: {}, cast: {}, fonts: [], width: 1080, height: 1920, fps: 30, quality: 1 }, window.RM_DATA || {}))
  const NS = 'http://www.w3.org/2000/svg'
  const RAD = Math.PI / 180
  const errors = []
  const built = {}
  const pending = new Map()
  const live = new Map()
  const { Timeline } = window.RMEngine

  const note = (sceneId, message) => {
    errors.push({ sceneId, message: String(message).slice(0, 400) })
    window.dispatchEvent(new CustomEvent('rm-error', { detail: errors[errors.length - 1] }))
  }
  window.addEventListener('error', (e) => {
    const from = /scene-\d{3}/.exec(e.filename || '')
    note(from ? from[0] : null, e.message || `Could not load ${e.target && (e.target.src || e.target.href)}`)
  }, true)

  // ---- helpers -------------------------------------------------------------
  const hash = (s) => {
    let h = 2166136261
    for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
    return h >>> 0
  }
  const mulberry = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  /** Stable noise in [-1, 1] for a pair of integers. */
  const jit = (a, b) => {
    let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263)
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return (((h ^ (h >>> 16)) >>> 0) / 4294967296) * 2 - 1
  }
  const lerp = (a, b, t) => a + (b - a) * t
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
  const smooth = (t) => t * t * (3 - 2 * t)
  const svg = (tag, attrs, parent) => {
    const n = document.createElementNS(NS, tag)
    for (const k in attrs || {}) n.setAttribute(k, attrs[k])
    if (parent) parent.appendChild(n)
    return n
  }
  const P = (x, y) => `${x.toFixed(1)} ${y.toFixed(1)}`

  // ---- editable elements ---------------------------------------------------
  // Each [data-el] sits in its own wrapper. Manual edits touch only the wrapper, so they never
  // fight the scene's own tweens.
  function wrap(node) {
    if (node.parentNode && node.parentNode.hasAttribute && node.parentNode.hasAttribute('data-ov')) return node.parentNode
    const isSvg = node.namespaceURI === NS && node.tagName !== 'svg'
    const w = isSvg ? document.createElementNS(NS, 'g') : document.createElement('div')
    w.setAttribute('data-ov', node.getAttribute('data-el'))
    node.parentNode.insertBefore(w, node)
    if (isSvg) {
      w.style.transformBox = 'fill-box'
      w.style.transformOrigin = 'center'
    } else {
      const cs = getComputedStyle(node)
      if (cs.position === 'absolute' || cs.position === 'fixed') {
        w.style.cssText = 'position:absolute;inset:0;pointer-events:none;'
        if (cs.zIndex !== 'auto') w.style.zIndex = cs.zIndex
      } else {
        w.style.cssText = 'position:relative;'
      }
    }
    w.appendChild(node)
    if (!isSvg && w.style.position === 'absolute') {
      const x = node.offsetLeft + node.offsetWidth / 2
      const y = node.offsetTop + node.offsetHeight / 2
      w.style.transformOrigin = `${x}px ${y}px`
    }
    return w
  }
  /** Washes a colour over a drawing and keeps its outline. One small filter per tinted part. */
  function tintFilter(host, id, color, amount) {
    const fid = `tint-${id}`
    let f = host.querySelector(`#${fid}`)
    if (!f) {
      const s = svg('svg', { width: 0, height: 0, 'aria-hidden': 'true' }, host)
      s.style.position = 'absolute'
      f = svg('filter', { id: fid, x: '-10%', y: '-10%', width: '120%', height: '120%', 'color-interpolation-filters': 'sRGB' }, s)
      svg('feFlood', { result: 'c' }, f)
      svg('feComposite', { in: 'c', in2: 'SourceAlpha', operator: 'in', result: 'w' }, f)
      const m = svg('feMerge', {}, f)
      svg('feMergeNode', { in: 'SourceGraphic' }, m)
      svg('feMergeNode', { in: 'w' }, m)
    }
    f.firstChild.setAttribute('flood-color', color)
    f.firstChild.setAttribute('flood-opacity', amount)
    return fid
  }
  function applyOverride(host, id, ov) {
    const w = host.querySelector(`[data-ov="${id}"]`)
    if (!w) return false
    const el = w.querySelector(`[data-el="${id}"]`) || w.firstElementChild
    ov = ov || {}
    const moved = ov.x || ov.y || ov.rotation || (ov.scale != null && ov.scale !== 1)
    w.style.transform = moved ? `translate(${ov.x || 0}px, ${ov.y || 0}px) rotate(${ov.rotation || 0}deg) scale(${ov.scale == null ? 1 : ov.scale})` : ''
    w.style.visibility = ov.hidden ? 'hidden' : ''
    w.style.display = ov.hidden ? 'none' : ''
    const f = []
    if (ov.tint) f.push(`url(#${tintFilter(host, id, ov.tint, ov.tintAmount == null ? 0.5 : ov.tintAmount)})`)
    if (ov.brightness != null && ov.brightness !== 1) f.push(`brightness(${ov.brightness})`)
    if (ov.contrast != null && ov.contrast !== 1) f.push(`contrast(${ov.contrast})`)
    if (ov.saturation != null && ov.saturation !== 1) f.push(`saturate(${ov.saturation})`)
    if (ov.opacity != null && ov.opacity !== 1) f.push(`opacity(${ov.opacity})`)
    w.style.filter = f.join(' ')
    // A drawing made of several layers has one entry in the list. The other layers follow it.
    for (const mate of host.querySelectorAll(`[data-with="${id}"]`)) for (const k of ['transform', 'visibility', 'filter']) mate.style[k] = w.style[k]
    const set = (k, v) => (v == null || v === '' ? el.style.removeProperty(k) : el.style.setProperty(k, v, 'important'))
    if (ov.color !== undefined || el.dataset.rmColor) {
      const prop = el.dataset.color || (el.namespaceURI === NS ? 'fill' : 'color')
      set(prop, ov.color)
      if (ov.color) el.dataset.rmColor = '1'
      if (el.__fig) el.__fig.recolor(ov.color)
    }
    if (ov.stroke !== undefined || el.dataset.rmStroke) {
      set('stroke', ov.stroke)
      if (ov.stroke) el.dataset.rmStroke = '1'
    }
    if (ov.weight !== undefined || el.dataset.rmWeight) {
      set('font-weight', ov.weight)
      if (ov.weight) el.dataset.rmWeight = '1'
    }
    if (ov.fontSize !== undefined || el.dataset.rmSize) {
      set('font-size', ov.fontSize ? `${ov.fontSize}px` : null)
      if (ov.fontSize) el.dataset.rmSize = '1'
    }
    if (ov.font !== undefined || el.dataset.rmFont) {
      set('font-family', ov.font ? `"${ov.font}"` : null)
      if (ov.font) el.dataset.rmFont = '1'
    }
    // A thing in a set with real light is no element of the page. The frame around it passes the change on.
    if (el.__set) el.__set(ov)
    return true
  }
  const ENTRANCES = {
    // from is where the move starts: opacity for a fade, pixels below for a rise, size for a pop.
    fade: (w, p, from) => (w.style.opacity = lerp(from == null ? 0 : clamp(from), 1, clamp(p))),
    rise: (w, p, from) => ((w.style.opacity = clamp(p * 1.6)), (w.style.translate = `0 ${(1 - p) * (from == null ? 90 : from)}px`)),
    pop: (w, p, from) => {
      const s = p === 0 ? from || 0 : lerp(from || 0, 1, 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2)
      w.style.scale = Math.max(0.001, s)
      w.style.opacity = clamp(p * 4)
    },
    wipe: (w, p) => (w.style.clipPath = p >= 1 ? '' : `inset(-20% ${(1 - p) * 120 - 20}% -20% -20%)`)
  }

  // ---- figures -------------------------------------------------------------
  const BUILD = {
    adult: { head: 0.076, neck: 0.03, torso: 0.31, arm: [0.17, 0.165], leg: [0.235, 0.235], stoop: 0 },
    child: { head: 0.118, neck: 0.015, torso: 0.27, arm: [0.14, 0.135], leg: [0.185, 0.185], stoop: 0 },
    elder: { head: 0.078, neck: 0.025, torso: 0.3, arm: [0.17, 0.165], leg: [0.225, 0.225], stoop: 16 }
  }
  // Angles in degrees. Limbs: 0 hangs straight down, positive swings forward (the way the figure
  // faces). Elbows bend the forearm forward; knees bend the shin back.
  const POSES = {
    stand: { lean: 0, head: 0, armL: [-6, 8], armR: [8, 10], legL: [-5, 2], legR: [5, 2] },
    relaxed: { lean: -2, head: 2, armL: [-12, 18], armR: [14, 22], legL: [-9, 3], legR: [8, 5] },
    wave: { lean: -3, head: -4, armL: [-8, 10], armR: [150, 35], legL: [-6, 2], legR: [6, 2] },
    reach: { lean: 14, head: -4, armL: [30, 12], armR: [74, 10], legL: [-16, 4], legR: [16, 14] },
    offer: { lean: 9, head: 3, armL: [38, 40], armR: [58, 22], legL: [-9, 3], legR: [10, 8] },
    carry: { lean: -5, head: 0, armL: [26, 74], armR: [30, 70], legL: [-7, 4], legR: [8, 6] },
    slump: { lean: 20, head: 26, armL: [-4, 12], armR: [4, 14], legL: [-4, 6], legR: [6, 10] },
    lookUp: { lean: -6, head: -22, armL: [-10, 8], armR: [10, 8], legL: [-6, 2], legR: [6, 2] },
    lookBack: { lean: -4, head: -10, armL: [-22, 14], armR: [16, 18], legL: [-12, 4], legR: [12, 6] },
    think: { lean: 4, head: 10, armL: [18, 60], armR: [34, 128], legL: [-6, 2], legR: [7, 4] },
    cheer: { lean: -5, head: -12, armL: [160, 14], armR: [172, 10], legL: [-14, 4], legR: [14, 4] },
    point: { lean: 5, head: 0, armL: [-8, 14], armR: [88, 2], legL: [-10, 3], legR: [10, 4] },
    kneel: { lean: 12, head: 8, armL: [24, 30], armR: [44, 28], legL: [-14, 92], legR: [84, 88] },
    sit: { lean: 6, head: 4, armL: [22, 38], armR: [30, 40], legL: [82, 84], legR: [88, 88] },
    sitSlump: { lean: 26, head: 24, armL: [34, 26], armR: [44, 30], legL: [80, 80], legR: [88, 86] },
    fall: { lean: 34, head: -14, armL: [128, 20], armR: [104, 16], legL: [-36, 30], legR: [22, 40] },
    crouch: { lean: 34, head: -10, armL: [22, 30], armR: [36, 40], legL: [44, 104], legR: [62, 110] }
  }
  const FLAT = ['x', 'y', 'lift', 'lean', 'head', 'aL0', 'aL1', 'aR0', 'aR1', 'lL0', 'lL1', 'lR0', 'lR1', 'mood', 'lookX', 'lookY', 'face', 'walk', 'run', 'phase', 'alpha', 'turn', 'brow', 'talk', 'jaw']
  const flat = (pose, own) => {
    const p = typeof pose === 'string' ? (own && own[pose]) || POSES[pose] : pose
    if (!p) throw new Error(`Unknown pose "${pose}". Known: ${Object.keys(Object.assign({}, POSES, own)).join(', ')}`)
    const o = {}
    for (const k in p) {
      if (k === 'armL') [o.aL0, o.aL1] = p[k]
      else if (k === 'armR') [o.aR0, o.aR1] = p[k]
      else if (k === 'legL') [o.lL0, o.lL1] = p[k]
      else if (k === 'legR') [o.lR0, o.lR1] = p[k]
      else if (FLAT.includes(k)) o[k] = p[k]
    }
    return o
  }

  function makeFigure(ctx, parent, who, opt) {
    const cast = DATA.cast[who] || {}
    const o = Object.assign({ build: 'adult', height: 640, look: 'ink', color: '#1d1f1e', paper: '#f3efe4', accent: '#d9532c', hair: 'none', outfit: 'none', extras: [], stroke: 11, rim: null, face: true, facing: 1, x: 540, y: 1500, pose: 'stand', name: who, boil: 1 }, cast, opt)
    // A shared drawing brings a look of its own, made from its bones.
    const named = window.RM.looks[o.look]
    if (o.look === 'drawn' && !named) throw new Error(`There is no shared drawing for "${o.drawing || who}"`)
    const look = named && named.of ? named.of(Object.assign({ who }, o)) : named
    if (look) Object.assign(o, look.defaults, look.dress ? look.dress[cast.outfit || opt.outfit] : null, cast, opt)
    const B = look ? look.build[o.build] || look.build.adult : BUILD[o.build] || BUILD.adult
    const H = o.height
    const host = typeof parent === 'string' ? ctx.$(parent) : parent
    if (!host) throw new Error(`Figure "${who}": no element for ${parent}`)
    const ov = svg('g', { 'data-ov': o.name }, host)
    ov.style.transformBox = 'fill-box'
    ov.style.transformOrigin = 'center'
    const place = opt.place || null
    const g = svg('g', { 'data-el': o.name }, place ? place.into(ov) : ov)
    const seed = hash(o.name)
    const s = Object.assign({ x: o.x, y: o.y, lift: 0, lean: 0, head: 0, aL0: 0, aL1: 0, aR0: 0, aR1: 0, lL0: 0, lL1: 0, lR0: 0, lR1: 0, mood: 0.2, lookX: 0, lookY: 0, face: o.facing, walk: 0, run: 0, phase: 0, alpha: 1, turn: 0, brow: 0, talk: 0, jaw: 0, gripL: 0, gripLx: 0, gripLy: 0, gripR: 0, gripRx: 0, gripRy: 0, loud: ctx.loud }, flat(o.pose, look && look.poses))
    const solid = o.look === 'solid'
    const held = []

    const line = (w, extra) => Object.assign({ fill: 'none', stroke: o.color, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, extra)
    function layerSet(root, col) {
      const n = {}
      const w = o.stroke
      const U = H * 0.062
      const L = H * 0.05
      n.farBack = svg('g', {}, root)
      n.armL = [svg('path', line(solid ? U * 0.78 : w), root), svg('path', line(solid ? L * 0.72 : w), root)]
      n.legL = [svg('path', line(solid ? U * 1.1 : w), root), svg('path', line(solid ? L * 0.95 : w), root)]
      n.footL = svg('path', line(solid ? L * 0.8 : w), root)
      n.legR = [svg('path', line(solid ? U * 1.12 : w), root), svg('path', line(solid ? L * 0.98 : w), root)]
      n.footR = svg('path', line(solid ? L * 0.8 : w), root)
      n.body = svg('path', solid ? { fill: o.color, stroke: o.color, 'stroke-width': 4, 'stroke-linejoin': 'round' } : line(w), root)
      n.outfit = svg('path', solid ? { fill: o.color, stroke: o.color, 'stroke-width': 6, 'stroke-linejoin': 'round' } : line(w * 0.9, { fill: o.accent }), root)
      n.pack = svg('path', solid ? { fill: o.color } : line(w * 0.9, { fill: o.accent }), root)
      n.neck = svg('path', line(solid ? H * 0.045 : w), root)
      n.headG = svg('g', {}, root)
      n.hairBack = svg('path', solid ? { fill: o.color } : { fill: o.color, stroke: o.color, 'stroke-width': w * 0.6, 'stroke-linejoin': 'round' }, n.headG)
      n.head = svg('path', solid ? { fill: o.color } : line(w, { fill: o.paper }), n.headG)
      n.hair = svg('path', solid ? { fill: o.color, stroke: o.color, 'stroke-width': 5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' } : line(w * 0.9), n.headG)
      if (!solid && o.face) {
        n.eyeA = svg('ellipse', { fill: o.color }, n.headG)
        n.eyeB = svg('ellipse', { fill: o.color }, n.headG)
        n.mouth = svg('path', line(w * 0.72), n.headG)
        n.browA = svg('path', line(w * 0.6), n.headG)
        n.browB = svg('path', line(w * 0.6), n.headG)
      }
      n.extra = svg('path', line(w * 0.65), n.headG)
      n.scarf = svg('path', solid ? line(H * 0.03) : line(w * 1.9, { stroke: o.accent }), root)
      n.front = svg('g', {}, root)
      n.armR = [svg('path', line(solid ? U * 0.8 : w), root), svg('path', line(solid ? L * 0.74 : w), root)]
      if (col) root.querySelectorAll('path,ellipse').forEach((e) => { if (e.getAttribute('fill') !== 'none' && e.hasAttribute('fill')) e.setAttribute('fill', col); if (e.hasAttribute('stroke')) e.setAttribute('stroke', col) })
      return n
    }
    let rim = null
    if (solid && o.rim) {
      const rg = svg('g', { opacity: o.rim.opacity == null ? 0.9 : o.rim.opacity, transform: `translate(${o.rim.dx == null ? -5 : o.rim.dx} ${o.rim.dy == null ? -4 : o.rim.dy})` }, g)
      rim = layerSet(rg, o.rim.color || '#ffd9a0')
    }
    const skin = look ? look.skin(o, g, H, seed) : null
    const main = skin || layerSet(svg('g', {}, g), null)

    /** Where elbow and hand have to be for the hand to touch a point. Two bones of fixed length, so nothing ever stretches. */
    function grip(from, free, to, k) {
      const want = [lerp(free[0], to[0], k), lerp(free[1], to[1], k)]
      const [a, b] = [B.arm[0] * H, B.arm[1] * H]
      let [dx, dy] = [want[0] - from[0], want[1] - from[1]]
      const far = Math.hypot(dx, dy) || 1
      const l = clamp(far, Math.abs(a - b) + 1, a + b - 1)
      dx *= l / far; dy *= l / far
      const along = (a * a - b * b + l * l) / (2 * l)
      const up = Math.sqrt(Math.max(0, a * a - along * along))
      // Elbows point back and down.
      const side = s.face >= 0 ? 1 : -1
      return [[from[0] + (dx / l) * along - (dy / l) * up * side, from[1] + (dy / l) * along + (dx / l) * up * side], [from[0] + dx, from[1] + dy]]
    }
    function draw(t) {
      const boil = o.boil && !solid && !skin ? Math.floor(t * 8) : 0
      const amp = solid || skin ? 0 : o.boil * (H / 640) * 1.5
      let k = 0
      const J = (x, y) => [x + jit(seed + k++, boil) * amp, y + jit(seed + k++, boil + 71) * amp]
      const f = s.face < 0 ? -1 : 1
      const sq = Math.max(0.12, Math.abs(s.face))
      const breathe = Math.sin(t * 2.1 + (seed % 7)) * 0.9
      const w = clamp(s.walk + s.run)
      const run = s.run / Math.max(0.001, s.walk + s.run)
      const A = lerp(27, 40, run)
      const K = lerp(44, 78, run)
      const gait = (ph) => [A * Math.sin(ph) + run * 8, lerp(5, 22, run) + K * Math.max(0, Math.cos(ph)) ** 1.2]
      const [gl, gk] = gait(s.phase)
      const [gl2, gk2] = gait(s.phase + Math.PI)
      const lean = s.lean + B.stoop + w * lerp(3, 13, run) + breathe * 0.35
      const lL = [lerp(s.lL0, gl, w), lerp(s.lL1, gk, w)]
      const lR = [lerp(s.lR0, gl2, w), lerp(s.lR1, gk2, w)]
      const sw = Math.sin(s.phase)
      const free = o.armsFree === false ? 0 : w
      // Arms usually swing through straight down. A drawn person's swing beside the body, around the way they hang.
      const swing = look && look.swing
      const aL = swing ? [s.aL0 - sw * lerp(24, 46, run) * swing * free, s.aL1 + lerp(4, 50, run) * free] : [lerp(s.aL0, -sw * lerp(24, 46, run), free), lerp(s.aL1, lerp(16, 82, run), free)]
      const aR = swing ? [s.aR0 + sw * lerp(24, 46, run) * swing * free, s.aR1 + lerp(4, 50, run) * free * (s.aR0 < 0 ? 1 : 0.6)] : [lerp(s.aR0, sw * lerp(24, 46, run), free * (s.aR1 > 50 ? 0.15 : 1)), lerp(s.aR1, lerp(16, 82, run), free * (s.aR1 > 50 ? 0.15 : 1))]
      const d = (a) => [f * Math.sin(a * RAD), Math.cos(a * RAD)]
      const seg = (p, a, len) => { const v = d(a); return [p[0] + v[0] * len, p[1] + v[1] * len] }
      const L1 = B.leg[0] * H
      const L2 = B.leg[1] * H
      // Hips have width, so two straight legs never fall into one line.
      const hw = H * (skin ? (o.outfit === 'none' && look.bareHips != null ? look.bareHips : look.hips) : solid ? 0.012 : 0.026) * (1 - w * (look && look.narrow != null ? look.narrow : 0.7)) * lerp(0.6, 1, sq)
      const o0 = [-f * hw, 0]
      const o1 = [f * hw, 0]
      const kL = seg(o0, lL[0], L1)
      const fL = seg(kL, lL[0] - lL[1], L2)
      const kR = seg(o1, lR[0], L1)
      const fR = seg(kR, lR[0] - lR[1], L2)
      const hipY = s.y - Math.max(fL[1], fR[1]) - s.lift - (skin ? H * look.sole : solid ? H * 0.02 : o.stroke / 2)
      const hip = [s.x, hipY]
      const at = (p) => [p[0] + hip[0], p[1] + hip[1]]
      const up = [f * Math.sin(lean * RAD), -Math.cos(lean * RAD)]
      const T = B.torso * H
      const neck = [hip[0] + up[0] * T, hip[1] + up[1] * T]
      const spine = [hip[0] + up[0] * T * 0.5 - f * B.stoop * H * 0.0016, hip[1] + up[1] * T * 0.52]
      const sh = [hip[0] + up[0] * T * 0.92, hip[1] + up[1] * T * 0.92 + breathe * 0.6]
      const ha = (lean * 0.55 + s.head) * RAD
      const hu = [f * Math.sin(ha), -Math.cos(ha)]
      const R = B.head * H
      const hc = [neck[0] + hu[0] * (B.neck * H + R), neck[1] + hu[1] * (B.neck * H + R)]
      let eL = seg(sh, aL[0], B.arm[0] * H)
      let hL = seg(eL, aL[0] + aL[1], B.arm[1] * H)
      let eR = seg(sh, aR[0], B.arm[0] * H)
      let hR = seg(eR, aR[0] + aR[1], B.arm[1] * H)
      if (s.gripL > 0) [eL, hL] = grip(sh, hL, [s.gripLx, s.gripLy], s.gripL)
      if (s.gripR > 0) [eR, hR] = grip(sh, hR, [s.gripRx, s.gripRy], s.gripR)

      const limb = (n, a, b, c) => {
        if (solid) {
          n[0].setAttribute('d', `M${P(...a)}L${P(...b)}`)
          n[1].setAttribute('d', `M${P(...b)}L${P(...c)}`)
        } else {
          const [p, q, r] = [J(...a), J(...b), J(...c)]
          const m = [2 * q[0] - (p[0] + r[0]) / 2, 2 * q[1] - (p[1] + r[1]) / 2]
          const soft = [lerp(q[0], m[0], 0.62), lerp(q[1], m[1], 0.62)]
          n[0].setAttribute('d', `M${P(...p)}Q${P(...soft)} ${P(...r)}`)
          n[1].setAttribute('d', '')
        }
      }
      const drawSet = (n) => {
        k = 0
        limb(n.legL, at(o0), at(kL), at(fL))
        limb(n.legR, at(o1), at(kR), at(fR))
        const foot = (node, a, bend) => {
          const p = at(a)
          const dir = clamp(1 - bend / 120, 0.35, 1)
          node.setAttribute('d', `M${P(...p)}L${P(p[0] + f * H * 0.052 * dir, p[1] + (1 - dir) * H * 0.03)}`)
        }
        foot(n.footL, fL, lL[1])
        foot(n.footR, fR, lR[1])
        if (solid) {
          const wS = H * 0.062 * lerp(0.7, 1, sq)
          const wH = H * 0.048 * lerp(0.7, 1, sq)
          const nx = -up[1]
          const ny = up[0]
          n.body.setAttribute('d', `M${P(sh[0] - nx * wS, sh[1] - ny * wS)}Q${P(neck[0], neck[1] - H * 0.004)} ${P(sh[0] + nx * wS, sh[1] + ny * wS)}L${P(hip[0] + nx * wH, hip[1] + ny * wH + H * 0.02)}L${P(hip[0] - nx * wH, hip[1] - ny * wH + H * 0.02)}Z`)
        } else n.body.setAttribute('d', `M${P(...J(...neck))}Q${P(...J(...spine))} ${P(...J(...hip))}`)
        n.neck.setAttribute('d', `M${P(...neck)}L${P(hc[0] - hu[0] * R * 0.8, hc[1] - hu[1] * R * 0.8)}`)

        const sway = Math.sin(t * 1.7 + seed) * 5 + w * Math.sin(s.phase * 2) * 10
        const hem = (wTop, wBot, len, notch) => {
          const nx = -up[1]
          const ny = up[0]
          const base = [hip[0] - f * w * 8, hip[1] + len]
          const a = J(sh[0] - nx * wTop, sh[1] - ny * wTop)
          const b = J(sh[0] + nx * wTop, sh[1] + ny * wTop)
          const c = J(base[0] + wBot + sway * 0.4, base[1])
          const e = J(base[0] - wBot - sway, base[1] + (notch || 0))
          return `M${P(...a)}Q${P(neck[0], neck[1] - 4)} ${P(...b)}Q${P(hip[0] + wBot * 0.72, hip[1] - H * 0.04)} ${P(...c)}L${P(...e)}Q${P(hip[0] - wBot * 0.78, hip[1] - H * 0.04)} ${P(...a)}Z`
        }
        n.outfit.setAttribute('d', o.outfit === 'coat' ? hem(H * 0.066, H * 0.108, H * 0.2, 6) : o.outfit === 'dress' ? hem(H * 0.05, H * 0.13, H * 0.15) : o.outfit === 'shirt' ? hem(H * 0.06, H * 0.062, H * 0.015) : '')
        if (o.extras.includes('backpack')) {
          const bx = sh[0] - f * H * 0.045
          const by = sh[1] + H * 0.02
          n.pack.setAttribute('d', `M${P(...J(bx, by))}q${P(-f * H * 0.1, 0)} ${P(-f * H * 0.095, H * 0.09)}q${P(0, H * 0.09)} ${P(f * H * 0.09, H * 0.08)}Z`)
        }
        // Head is drawn in its own frame so hair and face follow the tilt.
        n.headG.setAttribute('transform', `translate(${P(...hc)}) rotate(${((ha / RAD) * f).toFixed(2)})`)
        const wob = (r, m) => { let str = ''; for (let i = 0; i <= m; i++) { const a = (i / m) * Math.PI * 2; const rr = r + (solid ? 0 : jit(seed + i % m, boil + 5) * amp * 0.8); str += `${i ? 'L' : 'M'}${P(Math.cos(a) * rr * (solid ? 0.88 : 1), Math.sin(a) * rr)}` } return str + 'Z' }
        n.head.setAttribute('d', wob(R, 28))
        const h = R
        const hairs = {
          none: ['', ''],
          tuft: [`M${P(-0.2 * h * f, -0.96 * h)}q${P(-0.1 * h * f, -0.34 * h)} ${P(0.12 * h * f, -0.42 * h)}M${P(0.08 * h * f, -0.98 * h)}q${P(0, -0.3 * h)} ${P(0.3 * h * f, -0.34 * h)}`, ''],
          bob: ['', `M${P(-1.12 * h, 0.5 * h)}Q${P(-1.3 * h, -1.25 * h)} ${P(0, -1.2 * h)}Q${P(1.3 * h, -1.25 * h)} ${P(1.12 * h, 0.5 * h)}L${P(0.8 * h, 0.55 * h)}L${P(-0.8 * h, 0.55 * h)}Z`],
          bun: [`M${P(-0.94 * h, -0.2 * h)}Q${P(-0.5 * h, -1.2 * h)} ${P(0.9 * h, -0.35 * h)}`, `M${P(-f * 1.35 * h, -0.62 * h)}a${P(0.42 * h, 0.42 * h)} 0 1 0 ${P(0.02, 0.01)}Z`],
          long: ['', `M${P(-1.1 * h, 1.7 * h)}Q${P(-1.45 * h, -1.25 * h)} ${P(0, -1.2 * h)}Q${P(1.35 * h, -1.2 * h)} ${P(1.02 * h, 0.7 * h)}L${P(0.4 * h, 0.6 * h)}L${P(-0.3 * h, 1.7 * h)}Z`],
          cap: [`M${P(-1.02 * h, -0.26 * h)}Q${P(-0.9 * h, -1.28 * h)} ${P(0, -1.2 * h)}Q${P(0.95 * h, -1.24 * h)} ${P(1.02 * h, -0.26 * h)}L${P(f * 1.62 * h, -0.2 * h)}`, ''],
          hat: [`M${P(-1.62 * h, -0.62 * h)}L${P(1.62 * h, -0.62 * h)}M${P(-0.92 * h, -0.64 * h)}L${P(-0.76 * h, -1.62 * h)}Q${P(0, -1.44 * h)} ${P(0.76 * h, -1.62 * h)}L${P(0.92 * h, -0.64 * h)}Z`, ''],
          beanie: [`M${P(-1.04 * h, -0.2 * h)}Q${P(-1 * h, -1.42 * h)} ${P(0, -1.36 * h)}Q${P(1 * h, -1.42 * h)} ${P(1.04 * h, -0.2 * h)}Z`, ''],
          hood: ['', `M${P(-1.3 * h, 1.1 * h)}Q${P(-1.6 * h, -1.45 * h)} ${P(0.1 * h * f, -1.42 * h)}Q${P(1.45 * h, -1.3 * h)} ${P(1.16 * h, 0.9 * h)}Z`]
        }[o.hair] || ['', '']
        n.hair.setAttribute('d', hairs[0])
        if (!solid && (o.hair === 'beanie' || o.hair === 'cap' || o.hair === 'hat')) n.hair.setAttribute('fill', o.accent)
        else if (solid && o.hair !== 'tuft') n.hair.setAttribute('fill', n === rim ? o.rim.color || '#ffd9a0' : o.color)
        n.hairBack.setAttribute('d', hairs[1])
        const ex = []
        if (o.extras.includes('beard')) ex.push(`M${P(-0.72 * h, 0.5 * h)}Q${P(-0.3 * h, 1.75 * h)} ${P(0.1 * h * f, 1.5 * h)}Q${P(0.6 * h, 1.4 * h)} ${P(0.78 * h, 0.42 * h)}`)
        if (o.extras.includes('glasses') && !solid) ex.push(`M${P(f * 0.02 * h, -0.02 * h)}a${P(0.25 * h, 0.25 * h)} 0 1 0 0.01 0M${P(f * 0.62 * h, -0.02 * h)}a${P(0.25 * h, 0.25 * h)} 0 1 0 0.01 0`)
        n.extra.setAttribute('d', ex.join(''))
        if (n.mouth) {
          const bl = (t * 0.31 + (seed % 97) / 97) % 1
          const blink = bl > 0.975 ? 0.12 : 1
          const cx = f * 0.3 * h * clamp(sq * 1.2) + s.lookX * h * 0.2
          const cy = -0.04 * h + s.lookY * h * 0.2
          for (const [e, dx] of [[n.eyeA, -0.27], [n.eyeB, 0.27]]) {
            e.setAttribute('cx', (cx + dx * h).toFixed(1))
            e.setAttribute('cy', cy.toFixed(1))
            e.setAttribute('rx', (0.088 * h).toFixed(1))
            e.setAttribute('ry', (0.115 * h * blink).toFixed(1))
          }
          const mw = 0.27 * h
          const my = cy + 0.42 * h
          n.mouth.setAttribute('d', `M${P(cx - mw, my - s.mood * 0.09 * h)}Q${P(cx, my + s.mood * 0.34 * h)} ${P(cx + mw, my - s.mood * 0.09 * h)}`)
          const b = s.mood < -0.25 ? clamp(-s.mood) : 0
          n.browA.setAttribute('d', b ? `M${P(cx - 0.42 * h, cy - 0.24 * h)}L${P(cx - 0.16 * h, cy - (0.24 + 0.14 * b) * h)}` : '')
          n.browB.setAttribute('d', b ? `M${P(cx + 0.16 * h, cy - (0.24 + 0.14 * b) * h)}L${P(cx + 0.42 * h, cy - 0.24 * h)}` : '')
        }
        if (o.extras.includes('scarf')) {
          const q = [neck[0] - hu[0] * 2, neck[1]]
          const tail = [q[0] - f * (H * 0.07 + w * H * 0.05), q[1] + H * (0.11 - w * 0.05) + sway * 0.6]
          n.scarf.setAttribute('d', `M${P(q[0] + f * H * 0.03, q[1] + 2)}L${P(q[0] - f * H * 0.03, q[1] + 3)}Q${P(q[0] - f * H * 0.07, q[1] + H * 0.02)} ${P(...tail)}`)
        }
        limb(n.armL, sh, eL, hL)
        limb(n.armR, sh, eR, hR)
      }
      const moved = skin && skin.draw({ t, s, f, sq, w, run, lean, hip, neck, sh, up, T, R, hc, ha, kneeL: at(kL), footL: at(fL), kneeR: at(kR), footR: at(fR), hipL: at(o0), hipR: at(o1), bendL: lL[1], bendR: lR[1], eL, hL, eR, hR })
      if (!skin) drawSet(main)
      // A drawn person has shoulders of their own, so hands and head can be a little elsewhere.
      if (moved) ({ hL, eL, hR, eR } = moved)
      if (rim) drawSet(rim)
      for (const hd of held) {
        // Seen from the hand, the lower arm hangs down at 0 degrees.
        const bent = (e, h) => (Math.atan2((h[0] - e[0]) * f, h[1] - e[1]) * 180) / Math.PI
        const [p, a] = hd.hand === 'L' ? [hL, s.gripL > 0 ? bent(eL, hL) : aL[0] + aL[1]] : [hR, s.gripR > 0 ? bent(eR, hR) : aR[0] + aR[1]]
        hd.g.setAttribute('transform', `translate(${P(p[0] + hd.dx * f, p[1] + hd.dy)}) rotate(${(hd.upright ? hd.angle * f : -(a - 0) * f + hd.angle * f).toFixed(2)}) scale(${f} 1)`)
      }
      g.setAttribute('opacity', s.alpha.toFixed(3))
      g.setAttribute('transform', sq < 1 ? `translate(${s.x} 0) scale(${sq.toFixed(3)} 1) translate(${-s.x} 0)` : '')
      api.joints = { hip, neck, head: moved ? moved.hc : hc, handL: hL, handR: hR, elbowL: eL, elbowR: eR, kneeL: at(kL), kneeR: at(kR), footL: at(fL), footR: at(fR), headR: moved ? moved.R : R }
    }
    const api = {
      state: s,
      node: g,
      joints: {},
      spec: o,
      /** Move to a pose (name or object of angles). Head leads, arms trail, so it never snaps as one. */
      pose(pose, { at = 0, dur = 0.6, ease = 'power2.inOut' } = {}) {
        const p = flat(pose, look && look.poses)
        const groups = [[['lean', 'mood', 'lookX', 'lookY', 'lift', 'x', 'y', 'alpha', 'turn'], 0.03], [['head'], 0], [['aR0', 'aL0'], 0.05], [['aR1', 'aL1'], 0.09], [['lL0', 'lL1', 'lR0', 'lR1'], 0.02]]
        for (const [keys, lag] of groups) {
          const v = {}
          for (const key of keys) if (p[key] !== undefined) v[key] = p[key]
          if (Object.keys(v).length) ctx.tl.to(s, Object.assign(v, { duration: Math.max(0.01, dur), ease }), at + lag * Math.min(1, dur))
        }
        return api
      },
      /** Walk or run to x. Steps are matched to distance, so feet do not slide. */
      walk({ to, at = 0, dur = 2, run = false, ease = 'sine.inOut' } = {}) {
        const pos = place ? place.pos : s
        const from = api._x == null ? pos.x : api._x
        const dist = Math.abs(to - from) * (place ? place.unit : 1)
        const leg = (B.leg[0] + B.leg[1]) * H
        const cyc = dist / (4 * leg * Math.sin((run ? 40 : 27) * RAD) * (run ? 1.25 : 1))
        const dir = to >= from ? 1 : -1
        const key = run ? 'run' : 'walk'
        const base = api._ph || 0
        const end = base + cyc * Math.PI * 2
        ctx.tl.set(s, { face: dir }, at)
        ctx.tl.fromTo(pos, { x: from }, { x: to, duration: dur, ease, immediateRender: false }, at)
        ctx.tl.fromTo(s, { phase: base }, { phase: end, duration: dur, ease, immediateRender: false }, at)
        ctx.tl.to(s, { [key]: 1, duration: Math.min(0.25, dur / 4), ease: 'sine.out' }, at)
        ctx.tl.to(s, { [key]: 0, duration: Math.min(0.3, dur / 4), ease: 'sine.in' }, at + dur - Math.min(0.3, dur / 4))
        api._x = to
        api._ph = end
        return api
      },
      /** A jump on the spot. h is in px. */
      hop({ at = 0, h = H * 0.1, dur = 0.4, times = 1 } = {}) {
        for (let i = 0; i < times; i++) {
          ctx.tl.to(s, { lift: h, duration: dur / 2, ease: 'power2.out' }, at + i * dur)
          ctx.tl.to(s, { lift: 0, duration: dur / 2, ease: 'power2.in' }, at + (i + 0.5) * dur)
        }
        return api
      },
      face(dir, { at = 0, dur = 0.25 } = {}) {
        ctx.tl.to(s, { face: dir, duration: dur, ease: 'sine.inOut' }, at)
        return api
      },
      mood(v, { at = 0, dur = 0.4 } = {}) {
        ctx.tl.to(s, { mood: v, duration: dur, ease: 'power2.out' }, at)
        return api
      },
      /** Put an SVG node in a hand. Draw it around 0,0 where the grip is, hanging down. */
      hold(hand, node, { angle = 0, dx = 0, dy = 0, upright = true, behind = false } = {}) {
        const hg = svg('g', {}, behind ? main.farBack : main.front)
        hg.appendChild(node)
        held.push({ hand, g: hg, angle, dx, dy, upright })
        return api
      },
      /** The hand goes to a point of the drawing and stays on it, whatever the body does. `letGo` gives the arm back to the pose. */
      reach(hand, x, y, { at = 0, dur = 0.45, ease = 'power2.inOut' } = {}) {
        const k = `grip${hand === 'L' ? 'L' : 'R'}`
        const held0 = api[`_${k}`]
        if (held0) ctx.tl.to(s, { [`${k}x`]: x, [`${k}y`]: y, duration: dur, ease }, at)
        else { ctx.tl.set(s, { [`${k}x`]: x, [`${k}y`]: y }, at); ctx.tl.to(s, { [k]: 1, duration: dur, ease }, at) }
        api[`_${k}`] = true
        return api
      },
      letGo(hand, { at = 0, dur = 0.4, ease = 'power2.inOut' } = {}) {
        const k = `grip${hand === 'L' ? 'L' : 'R'}`
        ctx.tl.to(s, { [k]: 0, duration: dur, ease }, at)
        api[`_${k}`] = false
        return api
      },
      recolor(c) {
        const next = c || cast.color || (opt && opt.color) || '#1d1f1e'
        const prev = o.color
        o.color = next
        if (skin) return skin.recolor(c)
        g.querySelectorAll(`[stroke="${prev}"]`).forEach((e) => e.setAttribute('stroke', next))
        g.querySelectorAll(`[fill="${prev}"]`).forEach((e) => e.setAttribute('fill', next))
      }
    }
    if (skin) look.extend(api, ctx, o, main, H)
    g.__fig = api
    ctx.onFrame(draw)
    return api
  }

  // ---- scenes --------------------------------------------------------------
  /** Scene files call this. The scene is built once its artwork is mounted and fonts are ready. */
  function scene(id, build) {
    pending.set(id, build)
  }
  /** Build one mounted scene. root is the shadow root that holds its artwork. */
  function mount(id, root) {
    const cfg = DATA.scenes[id] || { duration: 4, slot: 4 }
    try {
        const build = pending.get(id)
        if (!build) throw new Error(`scene.html never called RM.scene('${id}', …)`)
        const host = root
        const D = cfg.duration
        const slot = cfg.slot || D
        const tl = new Timeline(host)
        const frame = []
        const late = []
        const missing = []
        const hits = []
        const sights = []
        const rand = mulberry(hash(id))
        const texts = cfg.text || {}
        for (const el of host.querySelectorAll('[data-el]')) {
          const key = el.getAttribute('data-el')
          if (texts[key] != null) el.textContent = texts[key]
          wrap(el)
        }
        const cam = { x: 0, y: 0, zoom: 1, rot: 0, shake: 0 }
        const ctx = {
          id, D, W: DATA.width, H: DATA.height, tl, cam, rand, host,
          /** What moves on between two held drawings: the cameras. */
          glide: [cam],
          $: (q) => host.querySelector(q),
          $$: (q) => Array.from(host.querySelectorAll(q)),
          rnd: (a, b) => a + (b - a) * rand(),
          /** When the voice says a word. The film may be spoken again later, so a word that is gone never breaks the scene. */
          said: (words, { nth = 1, or } = {}) => {
            const plain = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
            const want = String(words).split(/\s+/).map(plain).filter(Boolean)
            const voice = (cfg.said || []).map(([w, t]) => [plain(w), t]).filter(([w]) => w)
            let left = nth
            for (let i = 0; want.length && i + want.length <= voice.length; i++) if (want.every((w, k) => voice[i + k][0] === w) && --left < 1) return voice[i][1]
            if (voice.length) missing.push(String(words))
            return or != null ? or : D / 2
          },
          /** Something can be heard here. The sound of the film is built for these moments. Gives the time back, so it can be used at once. */
          hit: (name, at) => { if (Number.isFinite(at) && hits.length < 80) hits.push({ text: String(name).slice(0, 80), at: +clamp(at, 0, D).toFixed(3) }); return at },
          /** Something has to be right at this moment. The review looks at the picture just then. Gives the time back. */
          check: (what, at) => { if (Number.isFinite(at) && sights.length < 5) sights.push({ text: String(what).slice(0, 120), at: +clamp(at, 0, D).toFixed(3) }); return at },
          /** How far a mouth is open while the voice speaks, from 0 to 1. Without a voice there is nothing to follow. */
          loud: cfg.loud ? (t) => { const x = clamp(t, 0, D) * 25; const at = (i) => parseInt(cfg.loud[Math.min(i, cfg.loud.length - 1)] || '0', 36) / 35; const i = Math.floor(x); return lerp(at(i), at(i + 1), x - i) } : null,
          onFrame: (fn) => frame.push(fn),
          /** Runs after every onFrame, so it sees where figures ended up. */
          onLate: (fn) => late.push(fn),
          /** Hold each drawing: 12 looks drawn by hand, 8 looks rough. The camera is no drawing and goes on moving in between. */
          step: (fps) => { ctx.held = fps; return ctx },
          figure: (parent, who, opt) => makeFigure(ctx, parent, who, opt || {}),
          svg,
          /** Move the camera. Layers carry data-depth: 0 stays put, 1 moves fully. */
          camera: (to, { at = 0, dur = 1, ease = 'power2.inOut' } = {}) => (tl.to(cam, Object.assign({ duration: dur, ease }, to), at), ctx),
          draw: (q, { at = 0, dur = 0.8, each = 0.08, ease = 'power2.inOut' } = {}) => {
            const els = (typeof q === 'string' ? ctx.$$(q) : [].concat(q)).filter((e) => e.getTotalLength)
            els.forEach((e, i) => {
              const len = e.getTotalLength() + 2
              e.style.strokeDasharray = `${len} ${len}`
              tl.fromTo(e, { strokeDashoffset: len }, { strokeDashoffset: 0, duration: dur, ease }, at + i * each)
              tl.fromTo(e, { opacity: 0 }, { opacity: 1, duration: 0.01 }, at + i * each)
            })
            return ctx
          },
          split: (q, by = 'words') => splitText(typeof q === 'string' ? ctx.$(q) : q, by),
          fit: (q, width, max = 640) => fitText(typeof q === 'string' ? ctx.$(q) : q, width, max),
          words: (q, opt) => animateText(ctx, q, opt),
          canvas: (q, paint) => {
            const c = typeof q === 'string' ? ctx.$(q) : q
            const sc = DATA.quality || 1
            const w = c.clientWidth || DATA.width
            const h = c.clientHeight || DATA.height
            c.width = Math.round(w * sc)
            c.height = Math.round(h * sc)
            const g = c.getContext('2d')
            frame.push((t) => {
              g.setTransform(sc, 0, 0, sc, 0, 0)
              g.clearRect(0, 0, w, h)
              paint(g, t, w, h)
            })
            return ctx
          },
          rain: (q, opt) => weather(ctx, q, 'rain', opt),
          snow: (q, opt) => weather(ctx, q, 'snow', opt),
          dust: (q, opt) => weather(ctx, q, 'dust', opt),
          flicker: (q, { at = 0, dur = 1, low = 0.25 } = {}) => {
            const n = Math.max(3, Math.round(dur * 11))
            for (const el of ctx.$$(q)) {
              for (let i = 0; i < n; i++) tl.set(el, { opacity: i === n - 1 ? 1 : lerp(low, 1, rand()) }, at + (i / n) * dur)
            }
            return ctx
          },
          /** Redraws a group's outline eight times a second, like hand-inked frames. */
          boil: (q, { scale = 4, freq = 0.018 } = {}) => {
            const el = typeof q === 'string' ? ctx.$(q) : q
            const root = el.ownerSVGElement || el
            const fid = `${id}-boil-${frame.length}`
            const f = svg('filter', { id: fid, x: '-5%', y: '-5%', width: '110%', height: '110%' }, root)
            const turb = svg('feTurbulence', { type: 'fractalNoise', baseFrequency: freq, numOctaves: 1, seed: 1, result: 'n' }, f)
            svg('feDisplacementMap', { in: 'SourceGraphic', in2: 'n', scale, xChannelSelector: 'R', yChannelSelector: 'G' }, f)
            el.setAttribute('filter', `url(#${fid})`)
            let last = -1
            frame.push((t) => { const s = Math.floor(t * 8 + 1e-6) % 4; if (s !== last) turb.setAttribute('seed', (last = s) + 1) })
            return ctx
          },
          util: { lerp, clamp, smooth, jit, mulberry }
        }
        for (const add of window.RM.extras) add(ctx)
        const layers = ctx.$$('[data-depth]')
        // Layers inside shared drawings. They come in while the scene is built.
        ctx.layers = []
        build(ctx)
        const natural = tl.told
        const presets = []
        for (const [key, ov] of Object.entries(cfg.overrides || {})) {
          if (!applyOverride(host, key, ov)) continue
          if (ov.enter && ENTRANCES[ov.enter]) presets.push([host.querySelector(`[data-ov="${key}"]`), ENTRANCES[ov.enter], ov.enterAt || 0, ov.enterDur || 0.6, window.RMEngine.ease({ soft: 'sine.inOut', even: 'none', spring: 'back.out(1.6)' }[ov.enterEase] || 'power3.out'), ov.enterFrom])
        }
        // A scene that was cut shows a stretch of its drawing. Without a cut it is all of it.
        const [first, last] = cfg.show || [0, D]
        const speed = cfg.fit === 'hold' ? 1 : (last - first) / slot
        /** t is seconds since the scene appeared on the timeline. */
        const seek = (t) => {
          const now = clamp(first + t * speed, first, last)
          // Entrances set by hand are timed from the start of the whole scene.
          const since = first ? t + first / speed : t
          // Drawn frames: the picture holds for a beat, like animation shot by hand. Only the camera takes no part in it.
          const local = ctx.held ? Math.floor(now * ctx.held + 1e-4) / ctx.held : now
          tl.seek(local)
          if (local !== now) for (const c of ctx.glide) tl.seek(now, c)
          for (const [w, fn, at, dur, ease, from] of presets) fn(w, ease(clamp((since - at) / dur)), from)
          for (const fn of frame) fn(local)
          for (const fn of late) fn(local, now)
          const sx = cam.shake ? jit(Math.floor(now * 24), 3) * cam.shake : 0
          const sy = cam.shake ? jit(Math.floor(now * 24), 9) * cam.shake : 0
          for (const l of layers) {
            const k = parseFloat(l.dataset.depth)
            const z = 1 + (cam.zoom - 1) * k
            const cx = DATA.width / 2
            const cy = DATA.height / 2
            const tx = cx - z * cx - (cam.x + sx) * k * z
            const ty = cy - z * cy - (cam.y + sy) * k * z
            const m = `matrix(${z},0,0,${z},${tx},${ty})`
            if (l.namespaceURI === NS && l.tagName !== 'svg') l.setAttribute('transform', `${m}${cam.rot ? ` rotate(${cam.rot * k} ${cx} ${cy})` : ''}`)
            else {
              l.style.transformOrigin = '0 0'
              l.style.transform = m
            }
          }
          for (const { node, inside } of ctx.layers) {
            const k = parseFloat(node.dataset.depth)
            const z = 1 + (cam.zoom - 1) * k
            const [cx, cy] = [DATA.width / 2, DATA.height / 2]
            const move = new DOMMatrix([z, 0, 0, z, cx - z * cx - (cam.x + sx) * k * z, cy - z * cy - (cam.y + sy) * k * z])
            const own = inside()
            const m = own.inverse().multiply(move).multiply(own)
            node.setAttribute('transform', `matrix(${[m.a, m.b, m.c, m.d, m.e, m.f].map((v) => +v.toFixed(4)).join(' ')})`)
          }
        }
        seek(0)
        built[id] = { natural: +natural.toFixed(3), authored: D, slot, missing, hits, sights }
        live.set(id, { host, seek })
    } catch (e) {
      // Some engines leave the message out of the stack. Claude needs both to find the mistake.
      const at = e && e.stack ? e.stack.split('\n').filter((l) => !l.includes(e.message)).slice(0, 2).join(' ') : ''
      note(id, e && e.message ? `${e.name}: ${e.message} ${at}`.trim() : e)
    }
  }

  // ---- type ----------------------------------------------------------------
  function splitText(el, by) {
    const words = el.textContent.trim().split(/\s+/)
    el.textContent = ''
    const out = []
    words.forEach((w, i) => {
      const mask = document.createElement('span')
      mask.style.cssText = 'display:inline-block;white-space:nowrap;vertical-align:top;'
      mask.className = 'rm-mask'
      if (by === 'chars') {
        for (const ch of w) {
          const c = document.createElement('span')
          c.style.display = 'inline-block'
          c.textContent = ch
          mask.appendChild(c)
          out.push(c)
        }
      } else {
        const c = document.createElement('span')
        c.style.display = 'inline-block'
        c.textContent = w
        mask.appendChild(c)
        out.push(c)
      }
      el.appendChild(mask)
      if (i < words.length - 1) el.appendChild(document.createTextNode(' '))
    })
    return out
  }
  function fitText(el, width, max) {
    const ws = el.style.whiteSpace
    el.style.whiteSpace = 'nowrap'
    el.style.fontSize = '100px'
    const r = document.createRange()
    r.selectNodeContents(el)
    const w = r.getBoundingClientRect().width || 1
    const size = Math.min(max, (100 * width) / w)
    el.style.fontSize = `${size.toFixed(1)}px`
    el.style.whiteSpace = ws || 'nowrap'
    return size
  }
  const TEXT_IN = {
    rise: [{ yPercent: 115 }, { yPercent: 0, ease: 'expo.out', duration: 0.7 }, true],
    drop: [{ yPercent: -115 }, { yPercent: 0, ease: 'expo.out', duration: 0.7 }, true],
    slam: [{ scale: 2.6, opacity: 0 }, { scale: 1, opacity: 1, ease: 'power4.in', duration: 0.26 }],
    blur: [{ opacity: 0, filter: 'blur(16px)' }, { opacity: 1, filter: 'blur(0px)', ease: 'power2.out', duration: 0.45 }],
    pop: [{ scale: 0.5, opacity: 0 }, { scale: 1, opacity: 1, ease: 'back.out(1.8)', duration: 0.42 }],
    type: [{ opacity: 0 }, { opacity: 1, ease: 'none', duration: 0.01 }],
    swing: [{ rotation: -14, yPercent: 60, opacity: 0 }, { rotation: 0, yPercent: 0, opacity: 1, ease: 'back.out(1.5)', duration: 0.55 }],
    squash: [{ scaleY: 0, transformOrigin: '50% 100%' }, { scaleY: 1, ease: 'elastic.out(1,0.6)', duration: 0.9 }]
  }
  function animateText(ctx, q, { at = 0, by = 'words', from = 'rise', each = 0.08, dur, out, outAt } = {}) {
    const el = typeof q === 'string' ? ctx.$(q) : q
    if (!el) throw new Error(`No text element for ${q}`)
    const def = TEXT_IN[from]
    if (!def) throw new Error(`Unknown text entrance "${from}". Known: ${Object.keys(TEXT_IN).join(', ')}`)
    const parts = splitText(el, by)
    if (def[2]) el.querySelectorAll('.rm-mask').forEach((m) => { m.style.overflow = 'hidden'; m.style.padding = '0.08em 0.04em 0.16em'; m.style.margin = '-0.08em -0.04em -0.16em' })
    parts.forEach((p, i) => ctx.tl.fromTo(p, def[0], Object.assign({}, def[1], dur ? { duration: dur } : {}), at + i * each))
    if (outAt != null) {
      const o = { up: { yPercent: -145 }, down: { yPercent: 115 }, fade: { opacity: 0 }, blur: { opacity: 0, filter: 'blur(14px)' } }[out || 'fade']
      if (out === 'up' || out === 'down') el.querySelectorAll('.rm-mask').forEach((m) => (m.style.overflow = 'hidden'))
      parts.forEach((p, i) => ctx.tl.to(p, Object.assign({ duration: 0.32, ease: 'power3.in' }, o), outAt + i * each * 0.4))
    }
    return parts
  }

  // ---- weather -------------------------------------------------------------
  function weather(ctx, q, kind, opt) {
    const o = Object.assign({ count: { rain: 220, snow: 140, dust: 60 }[kind], color: '255,255,255', alpha: { rain: 0.35, snow: 0.85, dust: 0.5 }[kind], wind: { rain: -120, snow: 40, dust: 14 }[kind], speed: 1, size: 1 }, opt)
    const r = mulberry(hash(ctx.id + kind + q))
    const ps = Array.from({ length: o.count }, () => ({ x: r(), y: r(), z: 0.35 + r() * 0.65, p: r() * 6.28 }))
    return ctx.canvas(q, (g, t, w, h) => {
      for (const p of ps) {
        const v = { rain: 1900, snow: 150, dust: -26 }[kind] * p.z * o.speed
        const span = h + 200
        const y = ((((p.y * span + v * t) % span) + span) % span) - 100
        const drift = kind === 'rain' ? (o.wind * (y / h)) * p.z : o.wind * t * p.z + Math.sin(t * 0.9 + p.p) * 26 * p.z
        const x = ((((p.x * (w + 200) + drift) % (w + 200)) + w + 200) % (w + 200)) - 100
        if (kind === 'rain') {
          g.strokeStyle = `rgba(${o.color},${o.alpha * p.z})`
          g.lineWidth = 2.2 * p.z * o.size
          g.beginPath()
          g.moveTo(x, y)
          g.lineTo(x + (o.wind / 1900) * 70 * p.z, y + 74 * p.z)
          g.stroke()
        } else {
          const tw = kind === 'dust' ? 0.45 + 0.55 * Math.sin(t * 1.3 + p.p * 3) ** 2 : 1
          g.fillStyle = `rgba(${o.color},${o.alpha * p.z * tw})`
          g.beginPath()
          g.arc(x, y, (kind === 'snow' ? 7 : 3.4) * p.z * o.size, 0, 6.283)
          g.fill()
        }
      }
    })
  }

  const hostOf = (id) => live.get(id) && live.get(id).host
  window.RM = {
    scene, mount, svg, errors, built, live, note, wrap, poses: Object.keys(POSES),
    /** Figure looks and scene helpers that live in their own files add themselves here. */
    looks: {}, extras: [], util: { lerp, clamp, smooth, jit, mulberry, hash },
    /** How far the mouth of a figure is open: it follows the voice, or moves by itself when there is none. */
    open: (s, t, seed) => clamp(s.jaw + s.talk * (s.loud ? s.loud(t) : Math.abs(Math.sin(t * 9.4 + seed) * 0.6 + Math.sin(t * 15.1) * 0.4))),
    /** Faces and words that can be seen right now, and where. For the checks. */
    seen: (sceneId) => {
      const h = hostOf(sceneId)
      if (!h) return []
      const shown = (e) => { let a = 1; for (let n = e; n && n.nodeType === 1; n = n.parentNode) { const c = getComputedStyle(n); if (c.display === 'none' || c.visibility === 'hidden') return 0; a *= parseFloat(c.opacity) } return a }
      const out = []
      for (const el of h.querySelectorAll('[data-el]')) {
        const id = el.getAttribute('data-el')
        const fig = el.__fig
        if (fig && fig.joints.head) {
          const m = el.parentNode.getScreenCTM && el.parentNode.getScreenCTM()
          if (!m || fig.state.alpha < 0.3 || shown(el) < 0.3) continue
          const [x, y] = fig.joints.head; const r = fig.joints.headR * Math.hypot(m.a, m.b)
          // Small people far away have no face to lose.
          if (r * 2 < DATA.height * 0.03) continue
          out.push({ id, face: true, text: '', x: m.a * x + m.c * y + m.e - r, y: m.b * x + m.d * y + m.f - r, w: r * 2, h: r * 2 })
          continue
        }
        const text = el.childElementCount === 0 || el.querySelector('.rm-mask') ? el.textContent.trim() : ''
        if (!text) continue
        const parts = el.querySelectorAll('.rm-mask > *')
        const first = parts.length ? Array.from(parts) : [el]
        // A word that has slid out of its mask cannot be read any more.
        const inside = (p) => { const k = p.parentNode; if (!parts.length || k.style.overflow !== 'hidden') return true; const [a, c] = [p.getBoundingClientRect(), k.getBoundingClientRect()]; return Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > a.height * 0.3 }
        if (Math.max(...first.map((p) => (inside(p) ? shown(p) : 0))) < 0.3) continue
        const range = document.createRange(); range.selectNodeContents(el)
        const b = el.namespaceURI === NS ? el.getBoundingClientRect() : range.getBoundingClientRect()
        out.push({ id, face: false, text: text.slice(0, 60), x: b.x, y: b.y, w: b.width, h: b.height })
      }
      return out
    },
    override: (sceneId, elId, ov) => { const h = hostOf(sceneId); return h ? applyOverride(h, elId, ov) : false },
    elements: (sceneId) => {
      const h = hostOf(sceneId)
      return h ? Array.from(h.querySelectorAll('[data-el]')).map((el) => {
        const r = el.getBoundingClientRect()
        return { id: el.getAttribute('data-el'), x: r.x, y: r.y, w: r.width, h: r.height, page: !!el.closest('.page'), text: el.childElementCount === 0 || el.querySelector('.rm-mask') ? el.textContent : null, line: el.namespaceURI === NS && el.childElementCount === 0 && getComputedStyle(el).stroke !== 'none' ? getComputedStyle(el).stroke : null }
      }) : []
    }
  }
})()
