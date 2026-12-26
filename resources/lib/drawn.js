/*
 * Frame Studio shared drawings: a person, a thing or a room is drawn once for the film, and every scene asks for it by name.
 * A person drawn in parts gets a skeleton. Arms and legs bend smoothly, because every point of their outline follows the bones
 * next to it, so the drawing keeps its line and its details in every pose.
 */
;(function () {
  'use strict'
  const RM = window.RM
  const { svg } = RM
  const { lerp, clamp, smooth } = RM.util
  const { css, mix } = RM.toon
  const DATA = window.RM_DATA
  const RAD = Math.PI / 180
  const N = (v) => +v.toFixed(1)
  const P = (x, y) => `${N(x)} ${N(y)}`
  const SHAPES = 'path,rect,circle,ellipse,polygon,polyline,line'
  const known = () => Object.keys(DATA.parts || {})
  let serial = 0

  // ---- reading a drawing ---------------------------------------------------------------------
  const read = new Map()
  function source(id) {
    if (read.has(id)) return read.get(id)
    const text = (DATA.parts || {})[id]
    if (!text) throw new Error(`There is no shared drawing "${id}". Known: ${known().join(', ') || 'none'}`)
    const root = new DOMParser().parseFromString(/<svg[^>]*\sxmlns=/.test(text) ? text : text.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'), 'image/svg+xml').documentElement
    if (root.tagName !== 'svg') throw new Error(`The shared drawing "${id}" cannot be read`)
    const box = (root.getAttribute('viewBox') || '0 0 100 100').trim().split(/[\s,]+/).map(Number)
    const one = { root, box }
    read.set(id, one)
    return one
  }
  /** A fresh copy of a drawing. Names become data-part, so that a scene can hold the same drawing twice. */
  function copy(id, into) {
    const { root, box } = source(id)
    const g = svg('g', {}, into)
    for (const k of ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'opacity']) if (root.getAttribute(k) != null) g.setAttribute(k, root.getAttribute(k))
    for (const n of root.childNodes) if (n.nodeType === 1) g.appendChild(document.importNode(n, true))
    const mark = `d${++serial}-`
    const inside = /(url\(\s*["']?#)([^"')]+)/g
    for (const e of g.querySelectorAll('*')) {
      if (e.id) { e.setAttribute('data-part', e.id); e.id = mark + e.id }
      for (const a of Array.from(e.attributes)) {
        if (a.name === 'href' || a.name === 'xlink:href') e.setAttribute(a.name, a.value.replace(/^#/, `#${mark}`))
        else if (a.value.includes('url(')) e.setAttribute(a.name, a.value.replace(inside, `$1${mark}$2`))
      }
    }
    return { g, box }
  }
  const part = (g, id, of) => { const e = g.querySelector(`[data-part="${id}"]`); if (!e) throw new Error(`The drawing "${of}" has no part "${id}". Known: ${Array.from(g.querySelectorAll('[data-part]')).map((x) => x.getAttribute('data-part')).join(', ')}`); return e }

  // ---- outlines as points --------------------------------------------------------------------
  /** Any shape as a list of curves: ['M', x, y], ['C', …six numbers], ['Z']. */
  function curves(node) {
    const num = (a, d = 0) => { const v = parseFloat(node.getAttribute(a)); return Number.isFinite(v) ? v : d }
    const round = (cx, cy, rx, ry) => { const k = 0.5523; return [['M', cx - rx, cy], ['C', cx - rx, cy - ry * k, cx - rx * k, cy - ry, cx, cy - ry], ['C', cx + rx * k, cy - ry, cx + rx, cy - ry * k, cx + rx, cy], ['C', cx + rx, cy + ry * k, cx + rx * k, cy + ry, cx, cy + ry], ['C', cx - rx * k, cy + ry, cx - rx, cy + ry * k, cx - rx, cy], ['Z']] }
    const tag = node.tagName.toLowerCase()
    if (tag === 'circle') return round(num('cx'), num('cy'), num('r'), num('r'))
    if (tag === 'ellipse') return round(num('cx'), num('cy'), num('rx'), num('ry'))
    let d = node.getAttribute('d') || ''
    if (tag === 'rect') { const [x, y, w, h] = [num('x'), num('y'), num('width'), num('height')]; d = `M${x} ${y}h${w}v${h}h${-w}Z` }
    if (tag === 'line') d = `M${num('x1')} ${num('y1')}L${num('x2')} ${num('y2')}`
    if (tag === 'polygon' || tag === 'polyline') d = `M${node.getAttribute('points') || ''}${tag === 'polygon' ? 'Z' : ''}`
    const out = []
    let [x, y, sx, sy, qx, qy, last] = [0, 0, 0, 0, 0, 0, '']
    const line = (a, b) => { out.push(['C', lerp(x, a, 1 / 3), lerp(y, b, 1 / 3), lerp(x, a, 2 / 3), lerp(y, b, 2 / 3), a, b]); x = a; y = b }
    const cube = (a, b, c, e, f, g) => { out.push(['C', a, b, c, e, f, g]); qx = c; qy = e; x = f; y = g }
    const quad = (a, b, c, e) => { const [x0, y0] = [x, y]; cube(x0 + (a - x0) * (2 / 3), y0 + (b - y0) * (2 / 3), c + (a - c) * (2 / 3), e + (b - e) * (2 / 3), c, e); qx = a; qy = b }
    for (const [, letter, rest] of d.matchAll(/([MLHVCSQTAZ])([^MLHVCSQTAZ]*)/gi)) {
      const rel = letter === letter.toLowerCase()
      let cmd = letter.toUpperCase()
      // The two flags of an arc may be written without a gap.
      const v = cmd === 'A' ? Array.from(rest.matchAll(/([-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?)[\s,]*([-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?)[\s,]*([-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?)[\s,]*([01])[\s,]*([01])[\s,]*([-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?)[\s,]*([-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?)/gi)).flatMap((m) => m.slice(1).map(Number)) : (rest.match(/[-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/gi) || []).map(Number)
      if (cmd === 'Z') { out.push(['Z']); x = sx; y = sy; last = 'Z'; continue }
      const size = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7 }[cmd]
      for (let i = 0; i + size <= v.length; i += size) {
        const a = v.slice(i, i + size)
        if (rel) { if (cmd === 'H') a[0] += x; else if (cmd === 'V') a[0] += y; else if (cmd === 'A') { a[5] += x; a[6] += y } else for (let k = 0; k < size; k += 2) { a[k] += x; a[k + 1] += y } }
        if (cmd === 'M') { out.push(['M', a[0], a[1]]); [x, y] = a; [sx, sy] = a; cmd = 'L'; last = 'M'; continue }
        if (cmd === 'L') line(a[0], a[1])
        else if (cmd === 'H') line(a[0], y)
        else if (cmd === 'V') line(x, a[0])
        else if (cmd === 'C') cube(...a)
        else if (cmd === 'S') { const m = last === 'C' || last === 'S' ? [2 * x - qx, 2 * y - qy] : [x, y]; cube(m[0], m[1], ...a) }
        else if (cmd === 'Q') quad(...a)
        else if (cmd === 'T') { const m = last === 'Q' || last === 'T' ? [2 * x - qx, 2 * y - qy] : [x, y]; quad(m[0], m[1], a[0], a[1]) }
        else if (cmd === 'A') arc(a)
        last = cmd
      }
    }
    /** An arc as a few curves. */
    function arc([rx, ry, turn, big, sweep, ex, ey]) {
      rx = Math.abs(rx); ry = Math.abs(ry)
      if (!rx || !ry || (ex === x && ey === y)) return line(ex, ey)
      const [c, s] = [Math.cos(turn * RAD), Math.sin(turn * RAD)]
      const [mx, my] = [(c * (x - ex) + s * (y - ey)) / 2, (-s * (x - ex) + c * (y - ey)) / 2]
      const grow = Math.sqrt(Math.max(1, (mx / rx) ** 2 + (my / ry) ** 2)); rx *= grow; ry *= grow
      const k = (big === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * my * my - ry * ry * mx * mx) / (rx * rx * my * my + ry * ry * mx * mx)))
      const [ux, uy] = [(k * rx * my) / ry, (-k * ry * mx) / rx]
      const [cx, cy] = [c * ux - s * uy + (x + ex) / 2, s * ux + c * uy + (y + ey) / 2]
      const from = Math.atan2((my - uy) / ry, (mx - ux) / rx)
      let span = Math.atan2((-my - uy) / ry, (-mx - ux) / rx) - from
      if (sweep && span < 0) span += 2 * Math.PI
      if (!sweep && span > 0) span -= 2 * Math.PI
      const n = Math.ceil(Math.abs(span) / 1.2); const h = (4 / 3) * Math.tan(span / n / 4)
      const at = (px, py) => [cx + c * px * rx - s * py * ry, cy + s * px * rx + c * py * ry]
      for (let i = 0; i < n; i++) {
        const [a, b] = [from + (span * i) / n, from + (span * (i + 1)) / n]
        cube(...at(Math.cos(a) - h * Math.sin(a), Math.sin(a) + h * Math.cos(a)), ...at(Math.cos(b) + h * Math.sin(b), Math.sin(b) - h * Math.cos(b)), ...at(Math.cos(b), Math.sin(b)))
      }
    }
    return out
  }
  /** Long curves are cut into short ones, so that they can bend. */
  function finer(list, longest) {
    const out = []
    let [x, y] = [0, 0]
    for (const c of list) {
      if (c[0] !== 'C') { out.push(c); if (c[0] === 'M') [, x, y] = c; continue }
      const n = Math.min(12, Math.ceil((Math.hypot(c[1] - x, c[2] - y) + Math.hypot(c[3] - c[1], c[4] - c[2]) + Math.hypot(c[5] - c[3], c[6] - c[4])) / longest))
      let p = [[x, y], [c[1], c[2]], [c[3], c[4]], [c[5], c[6]]]
      const m = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]
      for (let i = n; i > 1; i--) {
        const t = 1 / i
        const [a, b, d] = [m(p[0], p[1], t), m(p[1], p[2], t), m(p[2], p[3], t)]; const [e, f] = [m(a, b, t), m(b, d, t)]; const q = m(e, f, t)
        out.push(['C', ...a, ...e, ...q]); p = [q, f, d, p[3]]
      }
      out.push(['C', ...p[1], ...p[2], ...p[3]])
      ;[x, y] = p[3]
    }
    return out
  }
  const through = (list, f) => list.map((c) => { const o = [c[0]]; for (let i = 1; i < c.length; i += 2) o.push(...f(c[i], c[i + 1])); return o })
  const write = (list) => list.map((c) => (c[0] === 'Z' ? 'Z' : `${c[0]}${c.slice(1).map(N).join(' ')}`)).join('')
  /** Points along the outline, close together. */
  function dots(list) {
    const out = []
    let [x, y] = [0, 0]
    for (const c of list) {
      if (c[0] === 'M') { [, x, y] = c; out.push([x, y]) }
      if (c[0] !== 'C') continue
      for (let i = 1; i <= 8; i++) { const t = i / 8; const u = 1 - t; const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; out.push([w[0] * x + w[1] * c[1] + w[2] * c[3] + w[3] * c[5], w[0] * y + w[1] * c[2] + w[2] * c[4] + w[3] * c[6]]) }
      ;[x, y] = [c[5], c[6]]
    }
    return out
  }
  const spread = (l) => { const [x, y] = [l.map((p) => p[0]), l.map((p) => p[1])]; const b = { x0: Math.min(...x), x1: Math.max(...x), y0: Math.min(...y), y1: Math.max(...y) }; return Object.assign(b, { w: b.x1 - b.x0, h: b.y1 - b.y0, cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2 }) }
  /** What the groups around a shape do to it. */
  function placed(node, root) {
    let m = new DOMMatrix()
    for (let e = node; e && e !== root; e = e.parentNode) { const t = e.transform && e.transform.baseVal.consolidate(); if (t) m = new DOMMatrix([t.matrix.a, t.matrix.b, t.matrix.c, t.matrix.d, t.matrix.e, t.matrix.f]).multiply(m) }
    return m
  }
  const outline = (node, root) => { const m = placed(node, root); return through(curves(node), (x, y) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]) }

  // ---- finding the bones -----------------------------------------------------------------------
  const SCENERY = /^(puddle|ground|floor|shadow|background|falling|rain|water|smoke|reflection)/
  /** Which bone a part hangs on, from its name. */
  function boneOf(id) {
    const side = /(^|-)(left|l)($|-)/.test(id) ? 'left' : /(^|-)(right|r)($|-)/.test(id) ? 'right' : null
    if (/^joints?(-|$)/.test(id)) return 'joints'
    if (SCENERY.test(id)) return 'scenery'
    if (side && /(^|-)(shoe|boot|foot|sock|sole)/.test(id)) return `foot-${side}`
    if (side && /(^|-)(leg|thigh|shin|knee|trouser)/.test(id)) return `leg-${side}`
    if (side && /(^|-)(arm|sleeve|hand|glove|cuff|elbow|forearm|wrist|fingers)/.test(id)) return `arm-${side}`
    if (/^(held|holding|carried)/.test(id)) return 'held'
    if (/^(head|hair|face|hat|cap|beard|moustache|ear|glasses|helmet|crown|hood|neck$|eye|nose|mouth|brow)/.test(id)) return 'head'
    if (/^(body|torso|coat|jacket|dress|shirt|tie|scarf|belt|apron|cape|backpack|vest|skirt|chest|collar)/.test(id)) return 'body'
    return null
  }
  const plans = new Map()
  /** Reads the skeleton out of a drawing of a person: where the joints are, how long the bones, which way it looks. */
  function plan(id) {
    if (plans.has(id)) return plans.get(id)
    const host = svg('svg', {}); const { g, box } = copy(id, host)
    const all = []
    let nth = 0
    for (const e of g.querySelectorAll(SHAPES)) {
      const n = nth++
      if (e.closest('defs,clipPath,mask,symbol')) continue
      let bone = null
      for (let x = e; x && x !== g && !bone; x = x.parentNode) bone = boneOf(x.getAttribute('data-part') || '')
      all.push({ n, bone: bone || 'body', list: outline(e, g), part: (e.closest('[data-part]') || e).getAttribute('data-part') || '' })
    }
    const of = (b) => all.filter((x) => x.bone === b).flatMap((x) => dots(x.list))
    const need = ['head', 'body', 'arm-left', 'arm-right', 'leg-left', 'leg-right'].filter((b) => !of(b).length)
    if (need.length) throw new Error(`The drawing "${id}" cannot act as a figure: it has no ${need.join(', ')}. Use s.place for it`)
    const given = {}
    for (const e of g.querySelectorAll('[data-part="joints"] [data-part]')) { const p = dots(outline(e, g)); if (p.length) { const b = spread(p); given[e.getAttribute('data-part').replace(/^joint-/, '')] = [b.cx, b.cy] } }
    const [head, body] = [spread(of('head')), spread(of('body'))]
    // Two joints and an end, found by slicing the limb across.
    const limb = (kind, side) => {
      const pts = of(`${kind}-${side}`)
      const feet = of(`foot-${side}`)
      const top = kind === 'arm' ? [body.cx, body.y0] : [spread(pts).cx, -1e4]
      const near = (p) => Math.hypot(p[0] - top[0], p[1] - top[1])
      const some = (l, k) => { const n = Math.max(3, Math.round(l.length * k)); const m = l.slice(0, n); return [m.reduce((s, p) => s + p[0], 0) / n, m.reduce((s, p) => s + p[1], 0) / n] }
      const start = some(pts.slice().sort((a, b) => near(a) - near(b)), 0.08)
      const away = (p) => Math.hypot(p[0] - start[0], p[1] - start[1])
      const end = some(pts.slice().sort((a, b) => away(b) - away(a)), 0.05)
      const len = Math.hypot(end[0] - start[0], end[1] - start[1]) || 1
      const [u, v] = [[(end[0] - start[0]) / len, (end[1] - start[1]) / len], [-(end[1] - start[1]) / len, (end[0] - start[0]) / len]]
      const cut = (t) => {
        const l = pts.map((p) => [(p[0] - start[0]) * u[0] + (p[1] - start[1]) * u[1], (p[0] - start[0]) * v[0] + (p[1] - start[1]) * v[1]]).filter((p) => Math.abs(p[0] / len - t) < 0.05).map((p) => p[1])
        const mid = l.length ? (Math.min(...l) + Math.max(...l)) / 2 : 0
        return { at: [start[0] + u[0] * len * t + v[0] * mid, start[1] + u[1] * len * t + v[1] * mid], wide: l.length ? Math.max(...l) - Math.min(...l) : len * 0.2 }
      }
      const names = kind === 'arm' ? ['shoulder', 'elbow', 'wrist'] : ['hip', 'knee', 'ankle']
      const at = kind === 'arm' ? [0.08, 0.46, 0.9] : [0.04, 0.5, feet.length ? 0.97 : 0.9]
      const [a, b, c] = at.map((t, i) => given[`${names[i]}-${side}`] || cut(t).at)
      return { a, b, c, wide: cut(0.46).wide, cap: Math.min(cut(0.46).wide * 0.52, cut(0.2).wide * 0.5, dist(a, b) * 0.36), bone: `${kind}-${side}` }
    }
    const pair = (kind) => ['left', 'right'].map((s) => limb(kind, s)).sort((p, q) => p.a[0] - q.a[0])
    const [arms, legs] = [pair('arm'), pair('leg')]
    const skin = all.filter((x) => x.bone === 'head').map((x) => spread(dots(x.list))).sort((a, b) => b.w * b.h - a.w * a.h)[0]
    const neck = given.neck || [lerp(head.cx, body.cx, 0.5), lerp(Math.min(head.y1, body.y0 + body.h * 0.12), body.y0, 0.4)]
    const eyes = all.filter((x) => /^(eyes?|pupils?|nose)/.test(x.part)).flatMap((x) => dots(x.list))
    const looks = eyes.length ? spread(eyes).cx - skin.cx : 0
    const ground = Math.max(...['leg-left', 'leg-right', 'foot-left', 'foot-right'].flatMap((b) => of(b)).map((p) => p[1]))
    const high = Math.min(head.y0, body.y0)
    const one = { id, box, all, arms, legs, neck, head, body, face: looks < -skin.w * 0.03 ? -1 : 1, ground, tall: ground - high, hip: [(legs[0].a[0] + legs[1].a[0]) / 2, (legs[0].a[1] + legs[1].a[1]) / 2] }
    plans.set(id, one)
    return one
  }
  const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1])
  /** The angle of a bone as poses count it: 0 hangs down, forward is positive. */
  const hang = (a, b, f) => Math.atan2((b[0] - a[0]) * f, b[1] - a[1]) / RAD

  // ---- the figure --------------------------------------------------------------------------------
  const TOON = RM.looks.toon
  /** A drawing as a look of its own: its bones become the build, its pose the way it stands. */
  function look(o) {
    const id = o.drawing || o.who
    const p = plan(id)
    const f = p.face
    const share = (v) => v / p.tall
    // The arm on the side the person turns away from is the far one.
    const [near, far] = f > 0 ? [p.arms[0], p.arms[1]] : [p.arms[1], p.arms[0]]
    const [back, front] = f > 0 ? [p.legs[0], p.legs[1]] : [p.legs[1], p.legs[0]]
    const both = (l, m) => (l + m) / 2
    const arm = (l) => { const u = hang(l.a, l.b, f); return [u, hang(l.b, l.c, f) - u] }
    const leg = (l) => { const u = hang(l.a, l.b, f); return [u, u - hang(l.b, l.c, f)] }
    const rest = { lean: 0, head: 0, armL: arm(far), armR: arm(near), legL: leg(back), legR: leg(front) }
    const build = { head: share(p.head.h / 2), neck: 0, torso: share(Math.max(1, p.hip[1] - p.neck[1])), arm: [share(both(dist(near.a, near.b), dist(far.a, far.b))), share(both(dist(near.b, near.c), dist(far.b, far.c)))], leg: [share(both(dist(back.a, back.b), dist(front.a, front.b))), share(both(dist(back.b, back.c), dist(front.b, front.c)))], stoop: 0 }
    const hips = share(Math.abs(p.legs[1].a[0] - p.legs[0].a[0]) / 2)
    return {
      build: { adult: build, child: build, elder: build }, hips, bareHips: hips, narrow: 0.25, swing: 0.55, sole: share(p.ground - Math.max(p.legs[0].c[1], p.legs[1].c[1])),
      // These people are seen almost from the front: one arm on each side of the body, so raised arms go out to their own side.
      poses: Object.assign({}, TOON.poses, {
        stand: rest, relaxed: Object.assign({}, rest, { lean: -1.5, head: 2 }),
        wave: { lean: -2, head: -3, armL: rest.armL, armR: [-112, -38], legL: rest.legL, legR: rest.legR, mood: 0.8 },
        cheer: { lean: -2, head: -5, armL: [126, 22], armR: [-126, -22], legL: rest.legL, legR: rest.legR, mood: 1 },
        shrug: { lean: 0, head: 6, armL: [26, 78], armR: [-26, -78], legL: rest.legL, legR: rest.legR, brow: 0.8 },
        hips: { lean: -1, head: 2, armL: [48, -98], armR: [-48, 98], legL: rest.legL, legR: rest.legR },
        point: { lean: 3, head: 0, armL: [86, 4], armR: rest.armR, legL: rest.legL, legR: rest.legR },
        reach: { lean: 7, head: -2, armL: [70, 14], armR: rest.armR, legL: rest.legL, legR: rest.legR },
        offer: { lean: 5, head: 3, armL: [46, 38], armR: rest.armR, legL: rest.legL, legR: rest.legR },
        think: { lean: 1, head: 7, armL: rest.armL, armR: [22, 106], legL: rest.legL, legR: rest.legR, mood: -0.1 },
        scared: { lean: -7, head: -4, armL: [34, 104], armR: [-34, -104], legL: rest.legL, legR: rest.legR, mood: -1, brow: 1, jaw: 0.6 },
        slump: { lean: 9, head: 18, armL: [6, 4], armR: [-4, 6], legL: rest.legL, legR: rest.legR, mood: -0.7 },
        lookUp: { lean: -4, head: -14, armL: rest.armL, armR: rest.armR, legL: rest.legL, legR: rest.legR },
        lookBack: { lean: -2, head: -6, armL: rest.armL, armR: rest.armR, legL: rest.legL, legR: rest.legR, lookX: -1 }
      }),
      dress: null, defaults: { height: 1000, hat: 'none', extras: [], girth: 1, look: 'drawn' }, extend: TOON.extend,
      skin: (spec, g, H, seed) => skin(p, { near, far, back, front, rest }, spec, g, H, seed)
    }
  }
  function skin(p, side, o, g, H, seed) {
    const k = H / p.tall
    const f = p.face
    const n = { farBack: svg('g', {}, g) }
    const flip = svg('g', {}, g)
    const { g: art } = copy(p.id, flip)
    const nodes = Array.from(art.querySelectorAll(SHAPES))
    for (const e of art.querySelectorAll('[data-part]')) { const id = e.getAttribute('data-part'); if (/^joints?(-|$)/.test(id) || (SCENERY.test(id) && !(o.with || []).includes(id)) || (o.without || []).includes(id)) e.setAttribute('display', 'none') }
    // Everything is worked out as if the person looks to the right and hips are at zero. Drawing units, mirrored if needed.
    const base = (x, y) => [(x - p.hip[0]) * f, y - p.hip[1]]
    const rest = (l) => ({ a: base(...l.a), b: base(...l.b), c: base(...l.c), wide: l.wide, cap: l.cap, bone: l.bone })
    const limbs = { armL: rest(side.far), armR: rest(side.near), legL: rest(side.back), legR: rest(side.front) }
    const neck = base(...p.neck)
    const which = (bone) => Object.keys(limbs).find((x) => limbs[x].bone === bone)
    const paper = Math.max(1, p.tall / 60)
    // Limbs are redrawn point by point. Head, body, shoes and what is held only move as a whole.
    const bent = []; const whole = []
    const straight = new DOMMatrix()
    const stiff = (e, bone) => { const m = placed(e, art); whole.push({ e, bone, own: m }) }
    const holder = (x) => { const c = spread(dots(x.list)); const [px, py] = base(c.cx, c.cy); return dist([px, py], limbs.armR.c) < dist([px, py], limbs.armL.c) ? 'handR' : 'handL' }
    const held = {}
    for (const x of p.all) {
      const e = nodes[x.n]
      if (x.bone === 'joints' || x.bone === 'scenery') continue
      if (x.bone.startsWith('arm') || x.bone.startsWith('leg')) bent.push({ e, limb: which(x.bone), list: finer(through(x.list, base), paper * 5) })
      else if (x.bone.startsWith('foot')) stiff(e, which(x.bone.replace('foot', 'leg')) === 'legL' ? 'footL' : 'footR')
      else if (x.bone === 'held') { held[x.part] = held[x.part] || holder(x); stiff(e, held[x.part]) }
      else stiff(e, x.bone)
    }
    for (const b of bent) { b.e.removeAttribute('transform'); for (let q = b.e.parentNode; q && q !== art; q = q.parentNode) q.removeAttribute('transform') }
    for (const w of whole) for (let q = w.e.parentNode; q && q !== art; q = q.parentNode) q.removeAttribute('transform')
    // Circles and boxes in a limb become paths, since they have to bend with it.
    for (const b of bent) if (b.e.tagName !== 'path') { const q = svg('path', {}); for (const a of Array.from(b.e.attributes)) if (!/^(cx|cy|r|rx|ry|x|y|width|height|points|x1|x2|y1|y2)$/.test(a.name)) q.setAttribute(a.name, a.value); b.e.replaceWith(q); b.e = q }
    /** The near arm once more, over everything. It fades in while the arm comes across the body, so nobody sees it change places. */
    const over = svg('g', { opacity: 0 }, flip)
    for (const a of ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin']) if (art.getAttribute(a) != null) over.setAttribute(a, art.getAttribute(a))
    const inherited = (e, a) => { for (let q = e; q && q !== flip; q = q.parentNode) if (q.getAttribute && q.getAttribute(a) != null) return q.getAttribute(a); return null }
    const twin = { armR: svg('g', {}, over), armL: svg('g', { opacity: 0 }, flip) }
    for (const a of ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin']) if (art.getAttribute(a) != null) twin.armL.setAttribute(a, art.getAttribute(a))
    /**
     * The top of a limb was hidden under the clothes, so it may end in a point or a corner. Once the limb moves, that end shows.
     * Then it becomes round: what sticks out comes in, and the outline of the limb itself is filled up to a full circle.
     */
    const rounded = (l, list, solid) => {
      const long = dist(l.a, l.b) || 1; const u = [(l.b[0] - l.a[0]) / long, (l.b[1] - l.a[1]) / long]; const most = l.cap
      const flat = (x, y) => { const [dx, dy] = [x - l.a[0], y - l.a[1]]; return [dx * u[0] + dy * u[1], -dx * u[1] + dy * u[0]] }
      const low = Math.min(...dots(list).map(([x, y]) => flat(x, y)[0]))
      return through(list, (x, y) => {
        let [a, w] = flat(x, y)
        if (a >= most) return [x, y]
        if (solid && low < most * 0.4) { a = lerp(-most, most, clamp((a - low) / (most - low))); const edge = Math.sqrt(Math.max(0, most * most - a * a)); const side = w < 0 ? -1 : 1; w = side * lerp(edge, Math.abs(w), clamp((a / most) ** 3)) } else { const far = Math.hypot(a, w); if (far > most) { const pull = lerp(most / far, 1, clamp(a / most)); a *= pull; w *= pull } }
        return [l.a[0] + u[0] * a - u[1] * w, l.a[1] + u[1] * a + u[0] * w]
      })
    }
    for (const b of bent) b.round = rounded(limbs[b.limb], b.list, (inherited(b.e, 'fill') || 'none') !== 'none' && (inherited(b.e, 'stroke') || 'none') !== 'none')
    for (const b of bent.slice()) if (b.limb === 'armR' || b.limb === 'armL') { const q = b.e.cloneNode(false); for (const a of ['fill', 'stroke', 'stroke-width', 'opacity']) if (inherited(b.e, a) != null) q.setAttribute(a, inherited(b.e, a)); q.removeAttribute('id'); twin[b.limb].appendChild(q); b.twin = q }
    n.front = svg('g', {}, g)
    n.over = svg('g', {}, g)
    const chest = (() => { const b = spread([base(p.body.x0, p.body.y0), base(p.body.x1, p.body.y1)]); return b })()

    // ---- the face
    const group = (re) => Array.from(art.querySelectorAll('[data-part]')).filter((e) => re.test(e.getAttribute('data-part')) && !e.parentNode.closest?.('[data-face]')).map((e) => { e.setAttribute('data-face', 1); const l = Array.from(e.matches(SHAPES) ? [e] : e.querySelectorAll(SHAPES)).flatMap((s) => { const x = p.all.find((q) => nodes[q.n] === s); return x ? dots(x.list) : [] }); return l.length ? { e, b: spread(l) } : null }).filter(Boolean)
    const mouth = group(/^(mouth|lips)$/)[0]
    const pupils = group(/^pupils?(-|$)/)
    const eyes = group(/^eyes?(-(left|right))?$/).concat(pupils)
    const brows = group(/^(eye)?brows?(-(left|right))?$/)
    /** A layer around a part of the face, inside its group, so that the head can carry it. */
    const layer = (x) => { const s = svg('g', {}); while (x.e.firstChild) s.appendChild(x.e.firstChild); if (x.e.matches(SHAPES)) { x.e.replaceWith(s); s.appendChild(x.e) } else x.e.appendChild(s); return s }
    let lips = null
    if (mouth) {
      const at = layer(mouth)
      const big = Math.max(mouth.b.w, p.head.w * 0.14)
      const talk = svg('g', { display: 'none' }); at.parentNode.appendChild(talk)
      const ink = inherited(at, 'stroke') && inherited(at, 'stroke') !== 'none' ? inherited(at, 'stroke') : '#2a1820'
      lips = { at, talk, x: mouth.b.cx, y: mouth.b.cy, w: big, path: svg('path', { fill: '#5a1a20', stroke: ink, 'stroke-width': N(Math.max(2, big * 0.07)) }, talk), curve: svg('path', { fill: 'none', stroke: ink, 'stroke-width': N(Math.max(3, big * 0.09)), 'stroke-linecap': 'round' }, talk), own: { e: talk, bone: 'head', own: straight } }
      whole.push(lips.own)
    }
    const blinks = eyes.map((x) => ({ s: layer(x), b: x.b, moves: pupils.length ? pupils.includes(x) : x.b.w < p.head.w * 0.5 }))
    const frown = brows.map((x) => ({ s: layer(x), b: x.b }))

    // ---- colours
    const paint = (from, to) => { for (const e of flip.querySelectorAll('[fill],[stroke]')) for (const a of ['fill', 'stroke']) if ((e.getAttribute(a) || '').toLowerCase() === from.toLowerCase()) e.setAttribute(a, to) }
    for (const [a, b] of Object.entries(o.colors || {})) paint(a, b)
    const cloth = p.all.filter((x) => x.bone === 'body' && (inherited(nodes[x.n], 'fill') || 'none') !== 'none').map((x) => { const b = spread(dots(x.list)); return { c: inherited(nodes[x.n], 'fill'), size: b.w * b.h } }).sort((a, b) => b.size - a.size)
    let main = cloth[0] && cloth[0].c; let shade = cloth.find((x) => x.c !== main)?.c
    const first = [main, shade]

    const add = (a, b) => [a[0] + b[0], a[1] + b[1]]
    const turn = (v, d) => { const [c, s] = [Math.cos(d * RAD), Math.sin(d * RAD)]; return [v[0] * c - v[1] * s, v[0] * s + v[1] * c] }
    /** Moves one bone onto another. Along the bone it stretches to fit, across it keeps its width. */
    const carry = (a, b, a2, b2) => {
      const [l, m] = [dist(a, b) || 1, dist(a2, b2) || 1]
      const [ux, uy] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; const [vx, vy] = [(b2[0] - a2[0]) / m, (b2[1] - a2[1]) / m]
      return (x, y) => { const [dx, dy] = [x - a[0], y - a[1]]; let s = dx * ux + dy * uy; const w = -dx * uy + dy * ux; s = s < 0 ? s : s > l ? m + (s - l) : (s * m) / l; return [a2[0] + vx * s - vy * w, a2[1] + vy * s + vx * w] }
    }
    const bend = (l, to) => {
      const [one, two] = [carry(l.a, l.b, to.a, to.b), carry(l.b, l.c, to.b, to.c)]
      const [p1, p2] = [dist(l.a, l.b) || 1, dist(l.b, l.c) || 1]
      const u = [(l.b[0] - l.a[0]) / p1 + (l.c[0] - l.b[0]) / p2, (l.b[1] - l.a[1]) / p1 + (l.c[1] - l.b[1]) / p2]
      const long = Math.hypot(...u) || 1
      const soft = Math.max(l.wide * 0.55, p1 * 0.12)
      return (x, y) => { const d = ((x - l.b[0]) * u[0] + (y - l.b[1]) * u[1]) / long; const w = smooth(clamp((d + soft) / (2 * soft))); if (w <= 0) return one(x, y); if (w >= 1) return two(x, y); const [a, b] = [one(x, y), two(x, y)]; return [lerp(a[0], b[0], w), lerp(a[1], b[1], w)] }
    }
    /** Where the elbow goes when the hand has to be on a point. */
    const elbow = (from, to, l) => {
      const [a, b] = [dist(l.a, l.b), dist(l.b, l.c)]; const far = dist(from, to) || 1
      const d = clamp(far, Math.abs(a - b) + 1, a + b - 0.5); const along = (a * a - b * b + d * d) / (2 * d); const up = Math.sqrt(Math.max(0, a * a - along * along))
      const [ux, uy] = [(to[0] - from[0]) / far, (to[1] - from[1]) / far]
      // Elbows point back and down.
      return [from[0] + ux * along * (far / d) - uy * up, from[1] + uy * along * (far / d) + ux * up]
    }
    function draw(j) {
      const { t, s, f: way, hip } = j
      const mirror = way * f
      flip.setAttribute('transform', `translate(${P(...hip)}) scale(${N(k * mirror * 1000) / 1000} ${N(k * 1000) / 1000}) translate(${P(-p.hip[0], -p.hip[1])})`)
      // From the picture into the drawing's own units, looking right.
      const local = (q) => [((q[0] - hip[0]) * way) / k, (q[1] - hip[1]) / k]
      const back = (q) => [hip[0] + q[0] * way * k, hip[1] + q[1] * k]
      const lean = j.lean
      const body = (x, y) => turn([x, y], lean)
      const top = body(...neck)
      const nod = lean * 0.55 + s.head
      const sh = local(j.sh)
      const hands = {}
      const pose = {}
      for (const [name, e, h, grip] of [['armL', j.eL, j.hL, s.gripL], ['armR', j.eR, j.hR, s.gripR]]) {
        const l = limbs[name]
        const a = body(...l.a)
        const off = [a[0] - sh[0], a[1] - sh[1]]
        let hand = add(local(h), [off[0] * (1 - grip), off[1] * (1 - grip)])
        // Nobody's arm gets longer. A point that is too far away is only pointed at.
        const reach = (dist(l.a, l.b) + dist(l.b, l.c)) * 1.03; const far = dist(a, hand)
        if (far > reach) hand = [a[0] + ((hand[0] - a[0]) * reach) / far, a[1] + ((hand[1] - a[1]) * reach) / far]
        const free = add(local(e), off)
        const el = grip > 0 ? elbow(a, hand, l) : free
        pose[name] = { a, b: grip > 0 ? [lerp(free[0], el[0], grip), lerp(free[1], el[1], grip)] : free, c: hand }
        hands[name] = pose[name]
      }
      for (const [name, a, b, c] of [['legL', j.hipL, j.kneeL, j.footL], ['legR', j.hipR, j.kneeR, j.footR]]) { const l = limbs[name]; const lift = l.a[1]; const [x, y, z] = [local(a), local(b), local(c)]; pose[name] = { a: [x[0], x[1] + lift], b: y, c: z } }
      const file = {}
      for (const name of Object.keys(limbs)) file[name] = bend(limbs[name], pose[name])
      const out = (q) => [q[0] * f + p.hip[0], q[1] + p.hip[1]]
      // As drawn while it hangs as drawn, and with a round end the further it moves away from that.
      const away = {}
      for (const name of Object.keys(limbs)) { const [l, q] = [limbs[name], pose[name]]; let d = (Math.atan2(l.b[1] - l.a[1], l.b[0] - l.a[0]) - Math.atan2(q.b[1] - q.a[1], q.b[0] - q.a[0])) / RAD + lean; d = Math.abs(((d + 540) % 360) - 180); away[name] = smooth(clamp((d - 4) / 22)) }
      for (const b of bent) { const w = away[b.limb]; const list = w <= 0 ? b.list : w >= 1 ? b.round : b.list.map((c, i) => c.map((v, q) => (q ? lerp(v, b.round[i][q], w) : v))); const d = write(through(list, (x, y) => out(file[b.limb](x, y)))); b.e.setAttribute('d', d); if (b.twin) b.twin.setAttribute('d', d) }
      // Bones that only move as a whole, as a matrix in the drawing's units.
      const stiffly = (deg, from, to) => { const m = new DOMMatrix(); const [ox, oy] = out(to); const [ix, iy] = [from[0] * f + p.hip[0], from[1] + p.hip[1]]; m.translateSelf(ox, oy); m.rotateSelf(deg * f); m.translateSelf(-ix, -iy); return m }
      const tip = (l, q) => { const [r, now] = [Math.atan2(l.c[1] - l.b[1], l.c[0] - l.b[0]), Math.atan2(q.c[1] - q.b[1], q.c[0] - q.b[0])]; return (now - r) / RAD }
      const m = {
        body: stiffly(lean, [0, 0], [0, 0]), head: stiffly(nod, neck, top),
        footL: stiffly(clamp(j.bendL * 0.25, 0, 24), limbs.legL.c, pose.legL.c), footR: stiffly(clamp(j.bendR * 0.25, 0, 24), limbs.legR.c, pose.legR.c),
        handL: stiffly(tip(limbs.armL, pose.armL), limbs.armL.c, pose.armL.c), handR: stiffly(tip(limbs.armR, pose.armR), limbs.armR.c, pose.armR.c)
      }
      for (const w of whole) { const q = m[w.bone].multiply(w.own); w.e.setAttribute('transform', `matrix(${[q.a, q.b, q.c, q.d].map((v) => +v.toFixed(4)).join(' ')} ${P(q.e, q.f)})`) }
      // An arm comes to the front as its hand moves in over the chest or up to the face.
      const across = (q) => { const [x, y] = turn(q.c, -lean); const [mx, my] = turn(q.b, -lean); const inside = (a, b) => clamp(Math.min(a - chest.x0, chest.x1 - a) / (chest.w * 0.16)) * (b < chest.y1 ? 1 : 0); return smooth(clamp((Math.max(inside(x, y), inside(mx, my) * 0.999) - 0.4) / 0.25)) }
      // The far arm stays behind the body, unless its hand has something to do in front of it.
      const busy = clamp(Math.max(s.gripL, (s.aL1 - 45) / 25)) * (1 - j.w)
      const [fr, fl] = [across(pose.armR), across(pose.armL) * busy]
      over.setAttribute('opacity', N(fr * 100) / 100); over.setAttribute('display', fr > 0 ? 'inline' : 'none')
      twin.armL.setAttribute('opacity', N(fl * 100) / 100); twin.armL.setAttribute('display', fl > 0 ? 'inline' : 'none')
      face(t, s)
      const R = (p.head.h / 2) * k
      const crown = add(top, turn([(p.head.cx - p.neck[0]) * f, p.head.cy - p.neck[1]], nod))
      return { hL: back(pose.armL.c), eL: back(pose.armL.b), hR: back(pose.armR.c), eR: back(pose.armR.b), hc: back(crown), R }
    }
    function face(t, s) {
      const blink = (t * 0.27 + (seed % 97) / 97) % 1 > 0.972 ? 0.1 : 1
      for (const x of blinks) { const go = x.moves ? [clamp(s.lookX, -1, 1) * p.head.w * 0.018, clamp(s.lookY, -1, 1) * p.head.w * 0.014] : [0, 0]; const wide = 1 + clamp(s.brow || 0) * 0.16; x.s.setAttribute('transform', `translate(${P(x.b.cx + go[0], x.b.cy + go[1])}) scale(1 ${N(blink * wide * 100) / 100}) translate(${P(-x.b.cx, -x.b.cy)})`) }
      frown.forEach((x) => { const up = (s.brow || 0) * -p.head.h * 0.022; const wrinkle = clamp(-(s.brow || 0)) * 13 - clamp(-s.mood - 0.2) * 12; const inner = x.b.cx < spread(brows.flatMap((q) => [[q.b.cx, q.b.cy]])).cx ? 1 : -1; x.s.setAttribute('transform', `translate(0 ${N(up)}) rotate(${N(frown.length > 1 ? wrinkle * inner : 0)} ${P(x.b.cx, x.b.cy)})`) })
      if (!lips) return
      const open = RM.open(s, t, seed)
      // The mouth stays as it was drawn until it speaks or the mood changes clearly.
      const own = open < 0.07 && Math.abs(s.mood - 0.2) < 0.25
      lips.at.setAttribute('display', own ? 'inline' : 'none'); lips.talk.setAttribute('display', own ? 'none' : 'inline')
      if (own) return
      const { x, y, w } = lips; const bow = clamp(s.mood, -1, 1) * w * 0.2
      lips.path.setAttribute('display', open >= 0.07 ? 'inline' : 'none'); lips.curve.setAttribute('display', open >= 0.07 ? 'none' : 'inline')
      const half = w * (0.42 - open * 0.08)
      lips.path.setAttribute('d', `M${P(x - half, y - bow * 0.3)}Q${P(x, y - w * 0.08 + bow * 0.2)} ${P(x + half, y - bow * 0.3)}Q${P(x + half * 0.7, y + w * 0.48 * open + bow * 0.3)} ${P(x, y + w * 0.48 * open + bow * 0.4)}Q${P(x - half * 0.7, y + w * 0.48 * open + bow * 0.3)} ${P(x - half, y - bow * 0.3)}Z`)
      lips.curve.setAttribute('d', `M${P(x - half, y - bow * 0.5)}Q${P(x, y + bow)} ${P(x + half, y - bow * 0.5)}`)
    }
    return Object.assign(n, {
      draw,
      recolor(c) { const to = c || first[0]; const dim = c ? css(mix(c, '#0c1018', 0.3)) : first[1]; if (main) paint(main, to); if (shade) paint(shade, dim); main = to; shade = dim }
    })
  }
  // The kit asks for a look by name. This one depends on who is asked for.
  RM.looks.drawn = { of: look }

  // ---- things and rooms -----------------------------------------------------------------------------
  RM.extras.push((ctx) => {
    /** Puts a shared drawing into the scene. x and y are where its foot stands, unless `from` says otherwise. */
    ctx.place = (parent, id, { x = ctx.W / 2, y = ctx.H, width, height, from = 'foot', name = id, facing = 1, turn = 0, without = [], only, on, colors } = {}) => {
      const host = typeof parent === 'string' ? ctx.$(parent) : parent
      if (!host) throw new Error(`No element at ${parent} for the drawing "${id}"`)
      const wrap = svg('g', { 'data-ov': name }, host)
      wrap.style.transformBox = 'fill-box'; wrap.style.transformOrigin = 'center'
      const el = svg('g', { 'data-el': name }, wrap)
      const inner = svg('g', {}, el)
      const { g, box } = copy(id, inner)
      const [bx, by, bw, bh] = box
      const k = width ? width / bw : height ? height / bh : 1
      const anchor = { foot: [bx + bw / 2, by + bh], middle: [bx + bw / 2, by + bh / 2], corner: [bx, by], top: [bx + bw / 2, by] }[from]
      if (!anchor) throw new Error(`from is foot, middle, top or corner, not "${from}"`)
      inner.setAttribute('transform', `translate(${P(x, y)}) rotate(${turn}) scale(${+(k * facing).toFixed(4)} ${+k.toFixed(4)}) translate(${P(-anchor[0], -anchor[1])})`)
      for (const e of g.querySelectorAll('[data-part="joints"]')) e.remove()
      for (const q of without) if (!/^joints?(-|$)/.test(q)) part(g, q, id).setAttribute('display', 'none')
      for (const [a, b] of Object.entries(colors || {})) for (const e of [g, ...g.querySelectorAll('[fill],[stroke]')]) for (const at of ['fill', 'stroke']) if ((e.getAttribute(at) || '').toLowerCase() === a.toLowerCase()) e.setAttribute(at, b)
      if (only) { const keep = only.map((q) => part(g, q, id)); for (const e of g.querySelectorAll(SHAPES)) if (!e.closest('defs') && !keep.some((k) => k.contains(e))) e.setAttribute('display', 'none') }
      // The layers of a room move with the camera like any other.
      for (const e of g.querySelectorAll('[data-depth]')) { const shell = svg('g', { 'data-depth': e.getAttribute('data-depth') }); e.removeAttribute('data-depth'); e.replaceWith(shell); shell.appendChild(e); ctx.layers.push({ node: shell, inside: () => { const m = getMatrix(inner); return new DOMMatrix([m.a, m.b, m.c, m.d, m.e, m.f]) } }) }
      const box2 = (e) => { const l = Array.from(e.matches(SHAPES) ? [e] : e.querySelectorAll(SHAPES)).flatMap((q) => dots(outline(q, g))); return l.length ? spread(l) : null }
      // Parts of the drawing that have to lie on points of the picture: one moves it, two also turn and size it.
      if (on) {
        const l = Object.entries(on).slice(0, 2).map(([q, to]) => { const b = box2(part(g, q, id)); if (!b) throw new Error(`The part "${q}" of "${id}" is empty`); return [[b.cx * facing, b.cy], to] })
        let [c, z] = [k, turn * RAD]
        if (l.length > 1) { const [[a, A], [b, B]] = l; const far = dist(a, b); if (far > 1) { c = dist(A, B) / far; z = Math.atan2(B[1] - A[1], B[0] - A[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]) } }
        const [[a, A]] = l; const [u, v] = [Math.cos(z) * c, Math.sin(z) * c]
        inner.setAttribute('transform', `matrix(${[u * facing, v * facing, -v, u].map((q) => +q.toFixed(5)).join(' ')} ${P(A[0] - (a[0] * u - a[1] * v), A[1] - (a[0] * v + a[1] * u))})`)
      }
      const out = (px, py) => { const m = getMatrix(inner); return [m.a * px + m.c * py + m.e, m.b * px + m.d * py + m.f] }
      const api = {
        node: el, part: (q) => part(g, q, id),
        /** Where a part is in the picture, for a hand that reaches for it or an eye that looks at it. */
        at: (q, dx = 0.5, dy = 0.5) => { const b = q ? box2(part(g, q, id)) : spread([[bx, by], [bx + bw, by + bh]]); if (!b) throw new Error(`The part "${q}" of "${id}" is empty`); return out(lerp(b.x0, b.x1, dx), lerp(b.y0, b.y1, dy)).map(N) },
        /** Turns a part around its pin: a point of the drawing, or a place in the part such as 'left', 'bottom', 'top right'. */
        turn: (q, deg, { pin = 'middle', at = 0, dur = 0.4, ease = 'power2.inOut' } = {}) => { const e = part(g, q, id); const o = pinned(e, pin, box2(e)); ctx.tl.to(e, { rotation: deg, origin: o, duration: dur, ease }, at); return api },
        shift: (q, to, { at = 0, dur = 0.4, ease = 'power2.inOut' } = {}) => { ctx.tl.to(part(g, q, id), Object.assign({ duration: dur, ease }, to), at); return api },
        show: (q, on, { at = 0, dur = 0.01 } = {}) => { ctx.tl.to(part(g, q, id), { opacity: on ? 1 : 0, duration: dur, ease: 'none' }, at); return api }
      }
      return api
    }
  })
  const getMatrix = (e) => { const t = e.transform.baseVal.consolidate(); return t ? t.matrix : new DOMMatrix() }
  const pinned = (e, pin, b) => {
    if (Array.isArray(pin)) return pin.join(' ')
    if (/^[-\d.]+[\s,]+[-\d.]+$/.test(pin)) return pin
    if (!b) return '0 0'
    return `${N(/left/.test(pin) ? b.x0 : /right/.test(pin) ? b.x1 : b.cx)} ${N(/top/.test(pin) ? b.y0 : /bottom/.test(pin) ? b.y1 : b.cy)}`
  }
  RM.drawn = { plan, known }
})()
