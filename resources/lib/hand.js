/*
 * Frame Studio drawing tools: pencil, chalk, marker and pen.
 * Any plain shape in a scene can be redrawn by hand: lines wander, overshoot and are gone over twice,
 * shading is hatched, and the drawing is redone a few times a second. Every wobble comes from the
 * clock and a seed, so the same frame always looks the same.
 */
;(function () {
  'use strict'
  const RM = window.RM
  const { svg } = RM
  const { lerp, clamp, jit, mulberry, hash } = RM.util
  const { css, mix } = RM.toon
  const RAD = Math.PI / 180
  const N = (v) => +v.toFixed(1)
  const P = (x, y) => `${N(x)} ${N(y)}`

  // passes: how often a line is gone over. wander: how far it strays, in px. redraw: drawings a second.
  const TOOLS = {
    pencil: { color: '#37332f', width: 5, passes: 2, wander: 2.6, over: 9, redraw: 6, opacity: 0.86, paper: '#f3efe5', gap: 13 },
    chalk: { color: '#f4f0e2', width: 8, passes: 2, wander: 2.4, over: 6, redraw: 4, opacity: 0.94, paper: '#24433b', gap: 17 },
    marker: { color: '#141414', width: 15, passes: 1, wander: 1.6, over: 0, redraw: 0, opacity: 1, paper: '#ffffff', gap: 26 },
    pen: { color: '#2743a6', width: 5, passes: 1, wander: 1.9, over: 4, redraw: 5, opacity: 0.95, paper: '#fbfaf4', gap: 12 }
  }
  const toolOf = (name) => { const t = TOOLS[name]; if (!t) throw new Error(`Unknown tool "${name}". Known: ${Object.keys(TOOLS).join(', ')}`); return t }

  /** Smooth noise along a line. */
  const wave = (u, seed) => { const i = Math.floor(u); const f = u - i; const k = f * f * (3 - 2 * f); return lerp(jit(i, seed), jit(i + 1, seed), k) }
  /** Points to one hand-made line. */
  function trail(pts, { wander, seed, over = 0, closed = false, step = 34 }) {
    const n = pts.length
    if (n < 2) return ''
    let run = 0
    const out = pts.map((p, i) => {
      if (i) run += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1])
      return [p[0] + wave(run / step, seed) * wander, p[1] + wave(run / step, seed + 999) * wander]
    })
    if (closed) {
      // The end runs past the start instead of meeting it exactly.
      const k = Math.max(1, Math.round(n * 0.06))
      for (let i = 0; i <= k; i++) out.push([pts[i % n][0] + wave(run / step + i * 0.3, seed + 5) * wander * 1.3, pts[i % n][1] + wave(run / step + i * 0.3, seed + 77) * wander * 1.3])
    } else if (over) {
      const ext = (a, b, l) => { const d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; return [a[0] + ((a[0] - b[0]) / d) * l, a[1] + ((a[1] - b[1]) / d) * l] }
      out[0] = ext(out[0], out[1], over * (0.5 + jit(seed, 3) * 0.5))
      out[n - 1] = ext(out[n - 1], out[n - 2], over * (0.5 + jit(seed, 4) * 0.5))
    }
    let d = `M${P(...out[0])}`
    if (out.length === 2) return `${d}L${P(...out[1])}`
    for (let i = 1; i < out.length - 1; i++) d += `Q${P(...out[i])} ${P((out[i][0] + out[i + 1][0]) / 2, (out[i][1] + out[i + 1][1]) / 2)}`
    return `${d}L${P(...out[out.length - 1])}`
  }
  const goOver = (pts, T, seed, closed) => Array.from({ length: T.passes }, (_, i) => trail(pts, { wander: T.wander * (1 + i * 0.35), seed: seed + i * 311, over: T.over, closed })).join('')
  /** Parallel strokes that fill a shape. */
  function hatch(shapes, angle, gap, seed, wander = 2) {
    const a = -angle * RAD
    const [c, s] = [Math.cos(a), Math.sin(a)]
    const turned = shapes.map((pts) => pts.map(([x, y]) => [x * c - y * s, x * s + y * c]))
    const ys = turned.flatMap((p) => p.map((q) => q[1]))
    const [y0, y1] = [Math.min(...ys), Math.max(...ys)]
    let d = ''
    let k = 0
    for (let y = y0 + gap * 0.6; y < y1 && k < 400; y += gap * (1 + jit(seed, k) * 0.22), k++) {
      const xs = []
      for (const pts of turned) for (let i = 0; i < pts.length; i++) {
        const [p, q] = [pts[i], pts[(i + 1) % pts.length]]
        if (p[1] <= y !== q[1] <= y) xs.push(p[0] + ((y - p[1]) / (q[1] - p[1])) * (q[0] - p[0]))
      }
      xs.sort((m, n) => m - n)
      for (let i = 0; i + 1 < xs.length; i += 2) {
        if (xs[i + 1] - xs[i] < gap * 0.35) continue
        const back = (x, z) => [x * c + z * s, -x * s + z * c]
        const [p, q] = [back(xs[i] + jit(seed + k, 1) * wander + 1, y + jit(seed + k, 2) * wander), back(xs[i + 1] + jit(seed + k, 3) * wander - 1, y + jit(seed + k, 4) * wander)]
        const bow = jit(seed + k, 5) * wander * 1.5
        d += `M${P(...p)}Q${P((p[0] + q[0]) / 2 + bow, (p[1] + q[1]) / 2 + bow)} ${P(...q)}`
      }
    }
    return d
  }
  /** Outline of an SVG shape as separate runs of points. */
  function outline(node, step = 13) {
    const len = node.getTotalLength()
    const n = Math.max(3, Math.min(900, Math.round(len / step)))
    const gap = (len / n) * 2.4
    const runs = [[]]
    let last = null
    for (let i = 0; i <= n; i++) {
      const q = node.getPointAtLength((i / n) * len)
      const p = [q.x, q.y]
      if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) > gap) runs.push([])
      runs[runs.length - 1].push(p)
      last = p
    }
    // A dot is shorter than a step: keep it as the smallest line there is.
    return runs.map((r) => (r.length === 1 ? [r[0], [r[0][0] + 1, r[0][1] + 1]] : r)).map((r) => {
      const [a, b] = [r[0], r[r.length - 1]]
      const closed = r.length > 5 && Math.hypot(a[0] - b[0], a[1] - b[1]) < step * 1.1
      return { pts: closed ? r.slice(0, -1) : r, closed }
    })
  }

  /** Redraws plain SVG shapes with a tool. Options: tool, color, width, hatch, at, dur, each, tip. */
  function sketch(ctx, q, opt = {}) {
    const T = Object.assign({}, toolOf(opt.tool || 'pencil'))
    for (const k of ['color', 'width', 'passes', 'wander', 'redraw', 'opacity', 'paper', 'gap']) if (opt[k] != null) T[k] = opt[k]
    const roots = typeof q === 'string' ? ctx.$$(q) : [].concat(q)
    if (!roots.length) throw new Error(`Nothing to draw for ${q}`)
    const shapes = roots.flatMap((r) => (typeof r.getTotalLength === 'function' ? [r] : Array.from(r.querySelectorAll('path,rect,circle,ellipse,line,polyline,polygon')))).filter((e) => !e.closest('defs,clipPath,mask,[data-ready]'))
    const drawn = shapes.map((node, i) => {
      const st = getComputedStyle(node)
      const at = (k) => node.getAttribute(k)
      const paint = at('fill') || (st.fill !== 'rgb(0, 0, 0)' ? st.fill : null)
      const fill = paint && paint !== 'none' ? (paint === 'paper' ? T.paper : paint) : null
      const runs = outline(node)
      const seed = hash(`${ctx.id}${i}${at('d') || at('x') || at('cx') || at('points') || ''}`) % 100000
      const g = svg('g', { 'data-ready': 1 })
      for (const k of ['class', 'id', 'data-el', 'data-depth', 'transform', 'opacity', 'style']) if (at(k) != null) g.setAttribute(k, at(k))
      const colour = at('stroke') && at('stroke') !== 'none' ? at('stroke') : T.color
      const width = parseFloat(at('stroke-width')) || T.width
      const under = fill ? svg('path', { fill, d: runs.map((r) => trail(r.pts, { wander: T.wander, seed, closed: false }) + 'Z').join('') }, g) : null
      const hs = at('data-hatch') != null ? at('data-hatch') : opt.hatch
      const lines = hs != null && hs !== false ? svg('path', { fill: 'none', stroke: at('data-hatch-color') || opt.hatchColor || colour, 'stroke-width': N(width * 0.72), 'stroke-linecap': 'round', opacity: at('data-hatch-opacity') || 0.62 }, g) : null
      const ink = at('stroke') === 'none' ? null : svg('path', { fill: 'none', stroke: colour, 'stroke-width': N(width), 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: T.opacity }, g)
      const [ha, hg] = hs === true || hs === '' ? [52, T.gap] : String(hs || '').split(/[ ,]+/).map(Number)
      const makes = Array.from({ length: T.redraw ? 3 : 1 }, (_, k) => ({ ink: runs.map((r, m) => goOver(r.pts, T, seed + m * 17 + k * 4001, r.closed)).join(''), lines: lines ? hatch(runs.map((r) => r.pts), ha, hg || T.gap, seed + k * 13, T.wander) : '' }))
      node.replaceWith(g)
      // No stroke of the shading is longer than the shape is wide from corner to corner.
      const [xs, ys] = [0, 1].map((k) => runs.flatMap((r) => r.pts.map((p) => p[k]))); const reach = (l) => l.reduce((m, v) => Math.max(m, v), -Infinity) - l.reduce((m, v) => Math.min(m, v), Infinity)
      const across = lines ? Math.ceil(Math.hypot(reach(xs), reach(ys)) * 1.05) : 0
      const longest = Math.max(...runs.map((r) => r.pts.reduce((l, p, j) => l + (j ? Math.hypot(p[0] - r.pts[j - 1][0], p[1] - r.pts[j - 1][1]) : 0), 0))) * 1.16 + 30
      return { g, under, lines, ink, makes, seed, runs, longest, across, now: -1 }
    })
    const show = (e, k) => { if (e.now === k) return; e.now = k; if (e.ink) e.ink.setAttribute('d', e.makes[k].ink); if (e.lines) e.lines.setAttribute('d', e.makes[k].lines) }
    drawn.forEach((e) => show(e, 0))
    if (T.redraw) ctx.onFrame((t) => { const n = Math.floor(t * T.redraw + 1e-4); for (const e of drawn) show(e, Math.abs(n + e.seed) % 3) })
    if (opt.at != null && opt.one) return byHand(ctx, drawn, T, opt)
    if (opt.at != null) {
      const each = opt.each == null ? 0.07 : opt.each
      const dur = opt.dur == null ? 0.7 : opt.dur
      const tl = ctx.tl
      drawn.forEach((e, i) => {
        const t0 = opt.at + i * each
        if (e.ink) { e.ink.style.strokeDasharray = `${e.longest} ${e.longest}`; tl.fromTo(e.ink, { strokeDashoffset: e.longest }, { strokeDashoffset: 0, duration: dur, ease: 'power1.inOut' }, t0); tl.fromTo(e.ink, { opacity: 0 }, { opacity: T.opacity, duration: 0.01 }, t0) }
        if (e.lines) { const l = Math.max(1400, e.across); e.lines.style.strokeDasharray = `${l} ${l}`; tl.fromTo(e.lines, { strokeDashoffset: l, opacity: 0 }, { strokeDashoffset: 0, opacity: 0.62, duration: dur * 0.9, ease: 'power1.in' }, t0 + dur * 0.55) }
        if (e.under) tl.fromTo(e.under, { opacity: 0 }, { opacity: 1, duration: dur * 0.4, ease: 'none' }, t0 + dur * 0.35)
      })
      if (opt.tip) tipOver(ctx, drawn, opt, each, dur)
    }
    return drawn.map((e) => e.g)
  }
  // How many px a hand draws in a second, and how long it needs to lift and set down again.
  const PACE = { chalk: 1300, pencil: 1600, marker: 1900, pen: 1600 }
  const LIFT = 0.07
  /**
   * One line after another, the way a hand does it: finish a line, lift, go to where the next one begins. Long lines take longer,
   * the hand slows down in bends, a surface is filled once its outline is closed, and shading comes stroke by stroke.
   */
  function byHand(ctx, drawn, T, opt) {
    const kind = opt.tool || 'pencil'
    const long = (pts) => pts.reduce((l, p, j) => l + (j ? Math.hypot(p[0] - pts[j - 1][0], p[1] - pts[j - 1][1]) : 0), 0)
    const jobs = []
    for (const e of drawn) {
      if (e.ink) {
        // Every run of the outline gets a line of its own, so that it can be drawn on its own.
        const lines = e.runs.map(() => { const p = e.ink.cloneNode(false); p.removeAttribute('d'); e.ink.before(p); return p })
        e.ink.remove()
        const makes = e.makes
        // The passes that go over a line belong to it.
        const per = e.runs.map((r, m) => makes.map((_, k) => goOver(r.pts, T, e.seed + m * 17 + k * 4001, r.closed)))
        e.redo = (k) => lines.forEach((p, m) => p.setAttribute('d', per[m][k]))
        e.runs.forEach((r, m) => {
          const pts = r.closed ? r.pts.concat([r.pts[0]]) : r.pts
          // Where a line bends, the hand is slower. The way along it is measured in this effort, not in px.
          const effort = [0]
          for (let i = 1; i < pts.length; i++) { const [a, b, c] = [pts[Math.max(0, i - 2)], pts[i - 1], pts[i]]; const l = Math.hypot(c[0] - b[0], c[1] - b[1]); const turn = i > 1 ? Math.abs(Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]))) : 0; effort.push(effort[i - 1] + l * (1 + Math.min(2.2, turn * 2.4))) }
          jobs.push({ e, kind: 'line', p: lines[m], pts, effort, l: long(pts) })
        })
        e.ink = null
      }
      if (e.under) { e.under.setAttribute('opacity', 0); jobs.push({ e, kind: 'fill', p: e.under }) }
      if (e.lines) { const cut = e.makes.map((m) => m.lines.split(/(?=M)/)); if (cut[0].length && cut[0][0]) jobs.push({ e, kind: 'shade', p: e.lines, cut, l: cut[0].length * 26 }) }
      const plain = e.lines; e.lines = null; e.shade = plain
    }
    let at = 0
    for (const j of jobs) { j.at = at; j.dur = j.kind === 'fill' ? 0.16 : 0.05 + j.l / (PACE[kind] || 1500); at += j.kind === 'fill' ? 0.04 : j.dur + LIFT }
    const whole = Math.max(0.1, at - LIFT)
    // `dur` is the time for the whole drawing. Without it, the hand takes the time it needs.
    const k = opt.dur ? opt.dur / whole : 1
    for (const j of jobs) { j.at = opt.at + j.at * k; j.dur *= k }
    const [first] = drawn
    const hold = opt.tip && first ? tool(first.g.ownerSVGElement, kind) : null
    const real = jobs.filter((j) => j.kind === 'line')
    const ends = new Map()
    const place = (j, i) => { const root = first.g.ownerSVGElement; if (!ends.has(j)) { const m = root.getScreenCTM().inverse().multiply(j.e.g.getScreenCTM()); ends.set(j, j.pts.map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f])) } const l = ends.get(j); const a = l[Math.floor(i)]; const b = l[Math.min(l.length - 1, Math.floor(i) + 1)]; return [lerp(a[0], b[0], i % 1), lerp(a[1], b[1], i % 1)] }
    /** How far along its line a hand is: slow to start, quick, slow to end. Gives a place in the list of points. */
    const along = (j, u) => { const e = (0.72 * u + 0.28 * u * u * (3 - 2 * u)) * j.effort[j.effort.length - 1]; let i = 1; while (i < j.effort.length - 1 && j.effort[i] < e) i++; return i - 1 + clamp((e - j.effort[i - 1]) / (j.effort[i] - j.effort[i - 1] || 1)) }
    ctx.onFrame((t) => {
      const now = T.redraw ? Math.floor(t * T.redraw + 1e-4) : 0
      for (const e of drawn) if (e.redo) { const n = T.redraw ? Math.abs(now + e.seed) % 3 : 0; if (e.was !== n) { e.was = n; e.redo(n) } }
      for (const j of jobs) {
        const u = clamp((t - j.at) / j.dur)
        if (j.kind === 'fill') { j.p.setAttribute('opacity', u); continue }
        if (j.kind === 'shade') { const n = T.redraw ? Math.abs(now + j.e.seed) % 3 : 0; const l = j.cut[n]; const show = Math.round(u * l.length); if (j.was !== `${n}/${show}`) { j.was = `${n}/${show}`; j.p.setAttribute('d', l.slice(0, show).join('')) } continue }
        if (u <= 0) { j.p.style.opacity = 0; continue }
        j.p.style.opacity = T.opacity
        if (u >= 1) { j.p.style.strokeDasharray = 'none'; continue }
        const i = along(j, u); let l = 0
        for (let q = 1; q <= Math.ceil(i) && q < j.pts.length; q++) l += Math.hypot(j.pts[q][0] - j.pts[q - 1][0], j.pts[q][1] - j.pts[q - 1][1]) * (q > i ? i % 1 : 1)
        j.p.style.strokeDasharray = `${N(l * 1.02 + 1)} 99999`
      }
      if (!hold || !real.length) return
      const last = real[real.length - 1]
      const on = t >= opt.at - 0.15 && t <= last.at + last.dur + 0.2
      hold.setAttribute('opacity', on ? 1 : 0)
      if (!on) return
      let n = real.findIndex((j) => t < j.at + j.dur); if (n < 0) n = real.length - 1
      const j = real[n]
      let p = place(j, along(j, clamp((t - j.at) / j.dur)))
      // Between two lines the tool is in the air.
      if (t < j.at && n > 0) { const b = real[n - 1]; const from = place(b, b.pts.length - 1); const w = clamp((t - b.at - b.dur) / Math.max(0.01, j.at - b.at - b.dur)); const s = w * w * (3 - 2 * w); p = [lerp(from[0], p[0], s) + Math.sin(w * Math.PI) * 9, lerp(from[1], p[1], s) - Math.sin(w * Math.PI) * 16] }
      hold.setAttribute('transform', `translate(${P(...p)})`)
    })
    const out = drawn.map((e) => e.g)
    /** When the last line is finished. */
    out.end = opt.at + whole * k
    return out
  }
  function tool(root, kind) {
    const g = svg('g', { 'data-ready': 1 }, root)
    if (kind === 'chalk') svg('path', { d: 'M-8 -6L10 -22L92 -118L74 -134L-10 -34Z', fill: '#fbf8ee', stroke: '#c9c6ba', 'stroke-width': 4, 'stroke-linejoin': 'round' }, g)
    else {
      const body = { pencil: '#e8b33a', pen: '#2743a6', marker: '#e23c33' }[kind]
      svg('path', { d: 'M0 0L18 -46L46 -26Z', fill: kind === 'pencil' ? '#f0d9b0' : '#e8e6df', stroke: '#2a2622', 'stroke-width': 4, 'stroke-linejoin': 'round' }, g)
      svg('path', { d: 'M0 0L7 -18L17 -11Z', fill: '#2a2622' }, g)
      svg('path', { d: 'M18 -46L46 -26L206 -254L178 -274Z', fill: body, stroke: '#2a2622', 'stroke-width': 4, 'stroke-linejoin': 'round' }, g)
    }
    return g
  }
  /** The tool itself, moving along the line it is drawing. */
  function tipOver(ctx, drawn, opt, each, dur) {
    const first = drawn.find((e) => e.g.isConnected)
    if (!first) return
    const root = first.g.ownerSVGElement
    const g = tool(root, opt.tool || 'pencil')
    const to = root.getScreenCTM().inverse()
    const paths = drawn.map((e) => { const m = to.multiply(e.g.getScreenCTM()); return e.runs[0].pts.map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]) })
    const end = opt.at + (drawn.length - 1) * each + dur
    ctx.onFrame((t) => {
      const on = t >= opt.at - 0.12 && t <= end + 0.12
      g.setAttribute('opacity', on ? 1 : 0)
      if (!on) return
      const i = clamp(Math.floor((t - opt.at) / Math.max(each, dur / 2)), 0, drawn.length - 1)
      const k = clamp((t - opt.at - i * each) / dur)
      const e = k * k * (3 - 2 * k) * (paths[i].length - 1)
      const [a, b] = [paths[i][Math.floor(e)], paths[i][Math.min(paths[i].length - 1, Math.floor(e) + 1)]]
      g.setAttribute('transform', `translate(${P(lerp(a[0], b[0], e % 1), lerp(a[1], b[1], e % 1))})`)
    })
  }

  // ---- small drawings ----------------------------------------------------------
  // Each fits a 200 px box around 0,0. f marks the shape that takes the colour, p is filled with paper.
  const DOODLES = {
    arrow: [['M-90 0H84M40 -44L86 0L40 44']],
    curve: [['M-86 52C-60 -50 30 -76 78 -14M80 -66L80 -12L28 -20']],
    cross: [['M-62 -62L62 62M62 -62L-62 62']],
    check: [['M-74 6L-22 58L78 -62']],
    ring: [['M-92 4C-96 -58 -30 -84 24 -80C88 -74 104 -22 90 22C74 74 0 88 -46 72C-92 56 -108 0 -70 -48']],
    underline: [['M-96 -8C-40 -20 40 -20 96 -10M-70 18C-20 8 40 8 74 16']],
    question: [['M-40 -40C-44 -96 46 -96 44 -40C42 0 0 -4 0 40M0 78V80']],
    bang: [['M0 -88V30M0 74V76']],
    bulb: [['M0 -88C58 -88 70 -24 34 12C24 22 24 34 24 44H-24C-24 34 -24 22 -34 12C-70 -24 -58 -88 0 -88Z', 'f'], ['M-22 60H22M-14 78H14M-12 40L-16 -8L0 8L16 -8L12 40'], ['M-94 -40H-78M94 -40H78M-70 -88L-60 -76M70 -88L60 -76']],
    heart: [['M0 78C-116 -6 -78 -92 -34 -84C-10 -80 0 -58 0 -46C0 -58 10 -80 34 -84C78 -92 116 -6 0 78Z', 'f']],
    broken: [['M0 78C-116 -6 -78 -92 -34 -84C-10 -80 0 -58 0 -46C0 -58 10 -80 34 -84C78 -92 116 -6 0 78Z', 'f'], ['M0 -46L-18 -14L14 6L-10 34L0 76']],
    star: [['M0 -90L26 -30L90 -26L40 16L58 80L0 44L-58 80L-40 16L-90 -26L-26 -30Z', 'f']],
    bolt: [['M22 -92L-52 14H-4L-24 92L56 -20H8Z', 'f']],
    fire: [['M0 92C-70 92 -84 26 -44 -18C-36 4 -24 6 -20 -8C-26 -46 0 -76 18 -92C16 -58 76 -30 66 30C60 70 34 92 0 92Z', 'f'], ['M0 88C-30 86 -32 52 -8 26C0 50 28 50 22 70C18 84 8 88 0 88Z', 'p']],
    clock: [['M88 0A88 88 0 1 1 -88 0A88 88 0 1 1 88 0Z', 'p'], ['M0 -52V0L36 24M0 -78V-70M78 0H70M0 78V70M-78 0H-70']],
    coin: [['M74 0A74 74 0 1 1 -74 0A74 74 0 1 1 74 0Z', 'f'], ['M26 -26C10 -46 -30 -40 -26 -16C-22 8 28 -6 28 20C28 46 -14 46 -30 26M0 -54V54']],
    cash: [['M-94 -44H94V44H-94Z', 'f'], ['M26 0A26 26 0 1 1 -26 0A26 26 0 1 1 26 0ZM-72 -24V24M72 -24V24']],
    phone: [['M-48 -92H48Q58 -92 58 -82V82Q58 92 48 92H-48Q-58 92 -58 82V-82Q-58 -92 -48 -92Z', 'p'], ['M-42 -66H42V58H-42Z', 'f'], ['M-8 76H8']],
    laptop: [['M-68 -60H68V34H-68Z', 'p'], ['M-54 -46H54V20H-54Z', 'f'], ['M-68 34L-94 66H94L68 34Z', 'p']],
    book: [['M0 -50C-30 -72 -70 -70 -92 -58V56C-70 44 -30 44 0 64C30 44 70 44 92 56V-58C70 -70 30 -72 0 -50Z', 'p'], ['M0 -50V64M-72 -34C-50 -40 -34 -36 -20 -28M-72 -6C-50 -12 -34 -8 -20 0M72 -34C50 -40 34 -36 20 -28M72 -6C50 -12 34 -8 20 0']],
    door: [['M-52 -92H52V92H-52Z', 'f'], ['M-34 -72H34V-10H-34ZM-34 14H34V72H-34ZM36 2V4']],
    window: [['M-72 -80H72V80H-72Z', 'f'], ['M0 -80V80M-72 0H72M-84 92H84']],
    house: [['M-70 -10V84H70V-10', 'p'], ['M-94 -4L0 -88L94 -4Z', 'f'], ['M-18 84V30H18V84M34 8H54V30H34Z']],
    tree: [['M-12 92L-8 20H8L12 92Z', 'p'], ['M-10 26C-70 34 -92 -10 -62 -36C-72 -76 -20 -100 4 -80C40 -104 80 -66 64 -34C96 -6 66 34 10 26Z', 'f']],
    cloud: [['M-70 40C-104 38 -104 -10 -66 -12C-66 -56 -6 -66 12 -34C44 -56 82 -24 70 2C100 8 96 42 66 40Z', 'p']],
    rain: [['M-70 10C-104 8 -104 -40 -66 -42C-66 -86 -6 -96 12 -64C44 -86 82 -54 70 -28C100 -22 96 12 66 10Z', 'p'], ['M-50 36L-60 66M-12 36L-22 66M28 36L18 66M62 36L52 66']],
    sun: [['M44 0A44 44 0 1 1 -44 0A44 44 0 1 1 44 0Z', 'f'], ['M0 -62V-90M0 62V90M62 0H90M-62 0H-90M44 -44L64 -64M-44 44L-64 64M44 44L64 64M-44 -44L-64 -64']],
    moon: [['M28 -82C-60 -80 -92 30 -20 72C14 92 58 80 74 52C10 60 -20 -10 28 -82Z', 'f']],
    sign: [['M-6 -60V92M6 -60V92'], ['M-10 -84H70L92 -62L70 -40H-10Z', 'p'], ['M10 -26H-70L-92 -4L-70 18H10Z', 'f']],
    bubble: [['M-84 -70H84Q96 -70 96 -56V24Q96 38 84 38H-20L-54 78L-50 38H-84Q-96 38 -96 24V-56Q-96 -70 -84 -70Z', 'p']],
    thought: [['M-66 20C-104 14 -98 -40 -62 -42C-52 -86 14 -92 30 -56C74 -72 104 -20 72 8C68 38 14 44 -4 24C-24 42 -58 38 -66 20Z', 'p'], ['M-40 58A12 10 0 1 1 -64 58A12 10 0 1 1 -40 58ZM-66 82A7 6 0 1 1 -80 82A7 6 0 1 1 -66 82Z', 'p']],
    brain: [['M-4 -70C-30 -96 -76 -74 -72 -42C-104 -30 -98 18 -70 24C-70 62 -24 76 -4 54ZM4 -70C30 -96 76 -74 72 -42C104 -30 98 18 70 24C70 62 24 76 4 54Z', 'f'], ['M-4 -70V54M-50 -40C-34 -44 -26 -34 -30 -22M-70 4C-54 -4 -40 2 -38 16M50 -40C34 -44 26 -34 30 -22M70 4C54 -4 40 2 38 16']],
    up: [['M-88 -84V80H88'], ['M-70 56L-30 14L6 34L72 -56M34 -58H74V-18', 'c']],
    down: [['M-88 -84V80H88'], ['M-70 -56L-30 -14L6 -30L72 44M34 48H74V8', 'c']],
    bars: [['M-88 80H92'], ['M-70 80V30H-36V80ZM-16 80V-14H18V80ZM38 80V-70H72V80Z', 'f']],
    lock: [['M-60 -10H60V84H-60Z', 'f'], ['M-38 -10V-40C-38 -92 38 -92 38 -40V-10M0 24V50']],
    key: [['M-34 0A30 30 0 1 1 -94 0A30 30 0 1 1 -34 0Z', 'f'], ['M-34 0H88V30M58 0V24']],
    lens: [['M30 -18A52 52 0 1 1 -74 -18A52 52 0 1 1 30 -18Z', 'p'], ['M18 20L84 86']],
    cup: [['M-60 -48H44V30Q44 62 12 62H-28Q-60 62 -60 30Z', 'f'], ['M44 -30C88 -36 88 34 42 26M-30 -66C-38 -80 -22 -84 -30 -98M6 -66C-2 -80 14 -84 6 -98']],
    bed: [['M-92 -52V72M-92 40H92V72M92 40V8Q92 -8 74 -8H-30V40'], ['M-84 34V6H-36V34Z', 'p']],
    desk: [['M-94 -14H94V6H-94Z', 'f'], ['M-80 6V86M80 6V86']],
    chair: [['M-44 -88V88M-44 10H48V88'], ['M-44 -80H-32V4H-44Z', 'f']],
    grave: [['M-58 84V-30C-58 -96 58 -96 58 -30V84Z', 'p'], ['M-26 -34H26M0 -56V6M-88 86H88']],
    skull: [['M-34 40C-84 26 -84 -86 0 -86C84 -86 84 26 34 40V74H-34Z', 'p'], ['M-22 -14A15 17 0 1 1 -52 -14A15 17 0 1 1 -22 -14ZM52 -14A15 17 0 1 1 22 -14A15 17 0 1 1 52 -14ZM0 12L-8 28H8ZM-12 54V74M12 54V74']],
    crown: [['M-80 60L-92 -50L-42 -6L0 -76L42 -6L92 -50L80 60Z', 'f'], ['M-78 38H78']],
    gift: [['M-74 -22H74V84H-74Z', 'f'], ['M-86 -48H86V-22H-86Z', 'p'], ['M0 -48V84M0 -48C-60 -50 -52 -102 0 -48C52 -102 60 -50 0 -48']],
    car: [['M-94 40V8Q-92 -8 -70 -10L-44 -48H36L66 -10Q92 -8 94 10V40Z', 'f'], ['M-34 -38H-6V-10H-52ZM6 -38H30L50 -10H6Z', 'p'], ['M-34 42A20 20 0 1 1 -74 42A20 20 0 1 1 -34 42ZM74 42A20 20 0 1 1 34 42A20 20 0 1 1 74 42Z', 'p']],
    globe: [['M88 0A88 88 0 1 1 -88 0A88 88 0 1 1 88 0Z', 'f'], ['M0 -88C-54 -40 -54 40 0 88C54 40 54 -40 0 -88M-86 -20H86M-80 34H80']],
    flag: [['M-60 -90V92'], ['M-58 -84C-20 -104 20 -60 78 -82V-10C20 10 -20 -34 -58 -12Z', 'f']],
    crowd: [['M-40 -30A20 20 0 1 1 -80 -30A20 20 0 1 1 -40 -30ZM20 -46A20 20 0 1 1 -20 -46A20 20 0 1 1 20 -46ZM80 -30A20 20 0 1 1 40 -30A20 20 0 1 1 80 -30Z', 'p'], ['M-60 -10V40M-60 40L-74 78M-60 40L-46 78M-80 14L-60 2L-42 14M0 -26V30M0 30L-14 74M0 30L14 74M-20 0L0 -12L20 0M60 -10V40M60 40L46 78M60 40L74 78M42 14L60 2L80 14']]
  }
  function doodle(ctx, parent, name, opt = {}) {
    const def = DOODLES[name]
    if (!def) throw new Error(`Unknown doodle "${name}". Known: ${Object.keys(DOODLES).join(', ')}`)
    const o = Object.assign({ x: 540, y: 800, size: 220, tool: 'marker', fill: null, turn: 0 }, opt)
    const T = toolOf(o.tool)
    const host = typeof parent === 'string' ? ctx.$(parent) : parent
    if (!host) throw new Error(`Doodle "${name}": no element for ${parent}`)
    const k = o.size / 200
    const id = o.name || null
    const ov = id ? svg('g', { 'data-ov': id }, host) : host
    if (id) { ov.style.transformBox = 'fill-box'; ov.style.transformOrigin = 'center' }
    const spot = svg('g', { transform: `translate(${o.x} ${o.y}) rotate(${o.turn}) scale(${k})` }, ov)
    const g = svg('g', id ? { 'data-el': id } : {}, spot)
    const width = (o.width || T.width) / k
    for (const [d, kind] of def) svg('path', { d, fill: kind === 'f' ? o.fill || (o.tool === 'marker' ? '#ffd23f' : 'paper') : kind === 'p' ? 'paper' : 'none', stroke: kind === 'c' && o.fill ? o.fill : o.color || T.color, 'stroke-width': N(width), ...(kind === 'f' && o.hatch ? { 'data-hatch': o.hatch === true ? `52 ${N(T.gap / k)}` : o.hatch, 'data-hatch-color': o.hatchColor || o.color || T.color } : {}) }, g)
    sketch(ctx, g, { tool: o.tool, wander: T.wander / k, paper: o.paper, at: o.at, dur: o.dur, each: o.each, redraw: o.redraw, tip: o.tip, one: o.one, gap: T.gap / k })
    return g
  }

  // ---- people drawn with a tool -----------------------------------------------
  const cache = new Map()
  /** Hat and hair outlines as points, in head radii. */
  function headShape(d) {
    if (!cache.has(d)) { const p = svg('path', { d: d.replace(/-?\d*\.?\d+/g, (v) => N(parseFloat(v) * 100)) }); cache.set(d, outline(p, 11).map((r) => r.pts.map(([x, y]) => [x / 100, y / 100]))) }
    return cache.get(d)
  }
  function drawnSkin(o, g, H, seed) {
    const { HAIR, HATS } = RM.toonShapes
    const T = toolOf(o.look)
    const ink = o.ink || T.color
    const paper = o.paper && o.paper !== '#f3efe4' ? o.paper : T.paper
    const w = (o.stroke = o.stroke || H * (o.look === 'chalk' ? 0.0125 : 0.0085))
    const amp = (H / 700) * T.wander * 0.8
    const line = (c, width, a) => ({ fill: 'none', stroke: c, 'stroke-width': N(width), 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: a == null ? T.opacity : a })
    const root = svg('g', {}, g)
    const n = { farBack: svg('g', {}, root) }
    const guide = o.guides === false || o.look === 'chalk' ? null : svg('path', line(ink, w * 0.5, 0.2), root)
    const ground = svg('path', line(ink, w * 0.8, 0.42), root)
    const armL = svg('path', line(ink, w * 1.1), root)
    const legs = svg('path', line(ink, w * 1.25), root)
    const cloth = svg('path', { fill: paper }, root)
    const clothHatch = svg('path', line(o.shirt || ink, w * 0.95, 0.72), root)
    const clothInk = svg('path', line(ink, w * 1.1), root)
    const headG = svg('g', {}, root)
    const hats = HATS[o.hat]
    const hair = HAIR[o.hair]
    if (!hats) throw new Error(`Unknown hat "${o.hat}". Known: ${Object.keys(HATS).join(', ')}`)
    if (!hair) throw new Error(`Unknown hair "${o.hair}". Known: ${Object.keys(HAIR).join(', ')}`)
    const covered = o.hat !== 'none' && o.hat !== 'crown'
    const pieces = [...hair.map((x) => ['hair', ...x]), ...hats.map((x) => ['hat', ...x])].filter((x) => !(covered && x[0] === 'hair' && x[1] === 'h' && !['tophat', 'fedora', 'flatcap'].includes(o.hat)))
    const part = ([kind, tag, d], into) => {
      const colour = kind === 'hair' ? o.hairColor || ink : tag === 'b' ? o.accent || ink : tag === 'm' ? o.accent || ink : o.hatColor || ink
      return { pts: headShape(d), fill: svg('path', { fill: paper }, into), hatch: svg('path', line(colour, w * (kind === 'hair' ? 0.85 : 0.9), kind === 'hair' ? 0.85 : 0.7), into), ink: svg('path', line(ink, w * 0.95), into), gap: kind === 'hair' ? 0.115 : 0.17, angle: kind === 'hair' ? 66 : tag === 'b' ? 0 : 48 }
    }
    const behind = pieces.filter((p) => p[1] === 'H' || p[1] === 'C').map((p) => part(p, headG))
    const skull = svg('path', { fill: paper }, headG)
    const cheek = o.look === 'pencil' ? svg('path', line(ink, w * 0.55, 0.3), headG) : null
    const skullInk = svg('path', line(ink, w * 1.15), headG)
    const front = pieces.filter((p) => p[1] !== 'H' && p[1] !== 'C').map((p) => part(p, headG))
    const face = svg('g', {}, headG)
    const eyes = [0, 1].map(() => svg('path', line(ink, w * 1.35, 1), face))
    const rest = svg('path', line(ink, w * 0.95), face)
    const mouth = svg('path', line(ink, w * 1.05), face)
    const beard = o.extras.includes('beard') ? svg('path', line(o.hairColor || ink, w * 0.85, 0.8), face) : null
    const scarf = o.extras.includes('scarf') ? svg('path', line(o.accent || ink, w * 3, 0.85), root) : null
    n.front = svg('g', {}, root)
    const armR = svg('path', line(ink, w * 1.15), root)
    n.over = svg('g', {}, root)

    function draw(j) {
      const { t, s, f, hip, neck, up } = j
      const R = j.R
      const b = Math.floor(t * T.redraw + 1e-4) * 53 + seed % 1000
      const T2 = { passes: T.passes, wander: amp, over: T.over * (H / 700) * 0.5 }
      const bend = (a, m, c) => { const q = [2 * m[0] - (a[0] + c[0]) / 2, 2 * m[1] - (a[1] + c[1]) / 2]; const z = [lerp(m[0], q[0], 0.45), lerp(m[1], q[1], 0.45)]; return Array.from({ length: 7 }, (_, i) => { const u = i / 6; const v = 1 - u; return [v * v * a[0] + 2 * v * u * z[0] + u * u * c[0], v * v * a[1] + 2 * v * u * z[1] + u * u * c[1]] }) }
      const sh = [j.sh[0], j.sh[1] + H * 0.03]
      const foot = (p, k) => { const d = clamp(1 - k / 120, 0.35, 1); return [p, [p[0] + f * H * 0.026, p[1] + (1 - d) * H * 0.012], [p[0] + f * H * 0.052 * d, p[1] + (1 - d) * H * 0.03]] }
      legs.setAttribute('d', goOver(bend(j.hipL, j.kneeL, j.footL), T2, b + 1) + goOver(foot(j.footL, j.bendL), T2, b + 2) + goOver(bend(j.hipR, j.kneeR, j.footR), T2, b + 3) + goOver(foot(j.footR, j.bendR), T2, b + 4))
      armL.setAttribute('d', goOver(bend(sh, j.eL, j.hL), T2, b + 5))
      armR.setAttribute('d', goOver(bend(sh, j.eR, j.hR), T2, b + 6))
      const nx = [-up[1], up[0]]
      const at = (u, v) => [hip[0] + up[0] * j.T * u + nx[0] * v, hip[1] + up[1] * j.T * u + nx[1] * v]
      const sq = lerp(0.72, 1, j.sq)
      if (o.outfit === 'none') {
        clothInk.setAttribute('d', goOver([hip, at(0.5, -f * H * 0.004), [neck[0], neck[1] + R * 0.12]], T2, b + 7))
      } else {
        const long = { coat: 0.52, labcoat: 0.54, dress: 0.6, robe: 0.92 }[o.outfit]
        const [a, c] = [H * 0.05 * sq, H * (o.outfit === 'dress' ? 0.12 : long ? 0.088 : 0.058) * sq]
        const sway = (Math.sin(t * 1.7 + seed) * 0.004 + j.w * Math.sin(s.phase * 2) * 0.012) * H
        const low = long || 0.1
        const drop = [hip[0] - f * j.w * H * 0.02, hip[1] + j.T * low]
        const shape = [at(0.99, -a * 0.8), at(1.01, 0), at(0.99, a * 0.8), at(0.86, a * 1.04), at(0.4, lerp(a, c, 0.3)), [drop[0] + c + sway * 0.5, drop[1]], [drop[0], drop[1] + H * 0.008], [drop[0] - c - sway, drop[1]], at(0.4, -lerp(a, c, 0.3)), at(0.86, -a * 1.04)]
        const d = trail(shape, { wander: amp * 0.5, seed: b, closed: false })
        cloth.setAttribute('d', `${d}Z`)
        clothHatch.setAttribute('d', hatch([shape], o.outfit === 'stripes' ? 0 : 58, H * (o.outfit === 'stripes' ? 0.045 : o.look === 'chalk' ? 0.024 : 0.0165), b, amp))
        clothInk.setAttribute('d', goOver(shape, T2, b + 7, true))
      }
      const feet = [Math.min(j.footL[0], j.footR[0]), Math.max(j.footL[0], j.footR[0])]
      const gy = j.s.y
      let gd = ''
      if (s.lift < H * 0.02 && o.look === 'pencil') for (let i = 0; i < 7; i++) { const x = lerp(feet[0] - H * 0.03, feet[1] + H * 0.11, i / 6) + jit(b, i) * 4; gd += `M${P(x, gy + H * 0.004)}L${P(x - H * 0.03, gy + H * 0.02)}` }
      ground.setAttribute('d', gd)

      headG.setAttribute('transform', `translate(${P(...j.hc)}) rotate(${N((j.ha / RAD) * f)}) scale(${f} 1)`)
      const loop = (r, k, turns = 1.12) => { const a0 = jit(b, k) * 0.5 - 1.9; const m = 22; return Array.from({ length: m }, (_, i) => { const a = a0 + (i / (m - 1)) * Math.PI * 2 * turns; const q = r * (1 + wave(i * 0.5, b + k) * 0.022 + (i / m) * 0.016 * k); return [Math.cos(a) * q, Math.sin(a) * q * 0.98] }) }
      const ring = loop(R * 0.985, 0, 1)
      skull.setAttribute('d', trail(ring, { wander: 0, seed: 1 }) + 'Z')
      skullInk.setAttribute('d', trail(loop(R, 1), { wander: amp * 0.4, seed: b }) + (T.passes > 1 ? trail(loop(R * 1.012, 2, 1.05), { wander: amp * 0.6, seed: b + 9 }) : ''))
      if (cheek) cheek.setAttribute('d', hatch([Array.from({ length: 12 }, (_, i) => { const a = lerp(1.75, 3.7, i / 11); return [Math.cos(a) * R * 0.95, Math.sin(a) * R * 0.95] }).concat(Array.from({ length: 8 }, (_, i) => { const a = lerp(3.5, 1.95, i / 7); return [Math.cos(a) * R * 0.95 + R * 0.34, Math.sin(a) * R * 0.8] }))], 50, R * 0.13, b, amp * 0.6))
      if (guide) guide.setAttribute('d', trail([[hip[0], hip[1] + H * 0.05], hip, neck, [j.hc[0], j.hc[1] - R * 1.5]], { wander: amp, seed: 3 }) + trail([[sh[0] - H * 0.09, sh[1] + 2], [sh[0], sh[1]], [sh[0] + H * 0.09, sh[1] - 2]], { wander: amp, seed: 4 }) + trail(Array.from({ length: 16 }, (_, i) => [j.hc[0] + Math.cos(i * 0.42) * R * 1.13, j.hc[1] + Math.sin(i * 0.42) * R * 1.1]), { wander: amp, seed: 6 }))
      for (const [i, p] of [...behind, ...front].entries()) {
        const pts = p.pts.map((r) => r.map(([x, y]) => [x * R, y * R]))
        p.fill.setAttribute('d', pts.map((r) => `${trail(r, { wander: 0, seed: 1 })}Z`).join(''))
        p.hatch.setAttribute('d', hatch(pts, p.angle, R * p.gap, b + i * 7, amp))
        p.ink.setAttribute('d', pts.map((r, m) => goOver(r, T2, b + i * 31 + m, true)).join(''))
      }
      const blink = (t * 0.27 + (seed % 97) / 97) % 1 > 0.972
      const cx = R * (0.3 * clamp(j.sq * 1.2) + s.lookX * 0.18)
      const cy = R * (0.02 + s.lookY * 0.16)
      eyes.forEach((e, i) => { const x = cx + (i ? 0.26 : -0.28) * R; e.setAttribute('d', blink ? `M${P(x - R * 0.06, cy)}L${P(x + R * 0.06, cy)}` : `M${P(x, cy - R * 0.075)}L${P(x + jit(b, i) * 2, cy + R * 0.075)}`) })
      const worry = clamp(-s.mood)
      const cross = clamp(-s.brow)
      const raise = clamp(s.brow)
      const inner = R * (0.1 * cross - 0.11 * worry * (1 - cross))
      rest.setAttribute('d', [-0.28, 0.26].map((x, i) => { const bx = cx + x * R; const by = cy - R * (0.3 + raise * 0.14); return `M${P(bx - R * 0.15, by + (i ? inner : -inner))}L${P(bx + R * 0.15, by + (i ? -inner : inner))}` }).join('') + `M${P(cx + R * 0.02, cy + R * 0.12)}l${P(R * 0.07, R * 0.1)}l${P(-R * 0.08, R * 0.03)}` + (o.extras.includes('glasses') ? [-0.28, 0.26].map((x) => `M${P(cx + (x - 0.19) * R, cy)}a${P(R * 0.19, R * 0.19)} 0 1 0 ${P(R * 0.38, 0)}a${P(R * 0.19, R * 0.19)} 0 1 0 ${P(-R * 0.38, 0)}`).join('') : '') + (o.extras.includes('moustache') ? `M${P(cx - R * 0.3, cy + R * 0.42)}Q${P(cx - R * 0.1, cy + R * 0.22)} ${P(cx, cy + R * 0.34)}Q${P(cx + R * 0.1, cy + R * 0.22)} ${P(cx + R * 0.3, cy + R * 0.42)}` : ''))
      const open = RM.open(s, t, seed)
      const my = cy + R * (o.extras.includes('moustache') ? 0.52 : 0.46)
      const mw = R * lerp(0.22, 0.15, open)
      mouth.setAttribute('d', open > 0.08 ? trail(Array.from({ length: 12 }, (_, i) => [cx + Math.cos(i * 0.571) * mw, my + Math.sin(i * 0.571) * R * 0.17 * open + R * 0.04]), { wander: amp * 0.4, seed: b }) + 'Z' : `M${P(cx - mw, my - s.mood * R * 0.07)}Q${P(cx, my + s.mood * R * 0.25)} ${P(cx + mw, my - s.mood * R * 0.07)}`)
      if (beard) beard.setAttribute('d', hatch([[[-0.7, 0.3], [-0.5, 0.9], [0.1, 1.2], [0.75, 0.85], [0.92, 0.3], [0.4, 0.56], [0, 0.5]].map(([x, y]) => [x * R, y * R])], 78, R * 0.12, b, amp))
      if (scarf) scarf.setAttribute('d', `M${P(neck[0] - H * 0.045, neck[1])}Q${P(neck[0], neck[1] + H * 0.03)} ${P(neck[0] + H * 0.045, neck[1])}M${P(neck[0] - f * H * 0.03, neck[1] + H * 0.01)}q${P(-f * H * 0.05, H * 0.03)} ${P(-f * (H * 0.05 + j.w * H * 0.06), H * (0.12 - j.w * 0.07))}`)
    }
    return { front: n.front, farBack: n.farBack, over: n.over, draw, recolor: (c) => { for (const e of [clothHatch]) e.setAttribute('stroke', c || o.shirt || ink); if (o.outfit === 'none') for (const e of [armL, armR, legs, clothInk, skullInk]) e.setAttribute('stroke', c || ink) } }
  }
  const { LOOK, extend } = RM.toonShapes
  const drawn = (extra) => ({
    build: {
      adult: { head: 0.112, neck: 0.004, torso: 0.31, arm: [0.158, 0.152], leg: [0.215, 0.215], stoop: 0 },
      child: { head: 0.158, neck: 0, torso: 0.27, arm: [0.135, 0.13], leg: [0.172, 0.172], stoop: 0 },
      elder: { head: 0.114, neck: 0.004, torso: 0.3, arm: [0.158, 0.152], leg: [0.205, 0.205], stoop: 17 }
    },
    poses: Object.assign({}, LOOK.poses, { cheer: undefined, wave: undefined }),
    hips: 0.026, bareHips: 0.006, sole: 0.008, skin: drawnSkin, extend,
    defaults: Object.assign({ height: 700, stroke: null, hat: 'none', hair: 'none', outfit: 'none', hairColor: null, hatColor: null, accent: null, shirt: null, ink: null }, extra)
  })
  RM.looks.pencil = drawn({})
  RM.looks.chalk = drawn({})

  // ---- what it is drawn on ------------------------------------------------------
  const SHEETS = {
    white: { base: '#ffffff' },
    paper: { base: '#f3efe5', tooth: 0.56, fibres: 1, smudge: '#8d857a' },
    notebook: { base: '#fbfaf4', tooth: 0.34, rule: '#a9c4e6', margin: '#e58a86', holes: true },
    grid: { base: '#f8f8f2', tooth: 0.36, grid: '#c5d6e4' },
    kraft: { base: '#c99f6c', tooth: 0.5, fibres: 2, smudge: '#8a6236' },
    board: { base: '#24433b', tooth: 0.5, dust: '#dfe8dc', frame: '#8b5a34' },
    slate: { base: '#2b2e33', tooth: 0.5, dust: '#dfe2e6', frame: null }
  }
  function sheet(ctx, kind = 'paper', opt = {}) {
    const S = SHEETS[kind]
    if (!S) throw new Error(`Unknown sheet "${kind}". Known: ${Object.keys(SHEETS).join(', ')}`)
    const o = Object.assign({}, S, opt)
    const base = opt.color || o.base
    const { W, H } = ctx
    const frame = ctx.$('.frame') || ctx.host.firstElementChild
    const r = mulberry(hash(ctx.id + kind))
    const under = document.createElement('canvas')
    under.className = 'wx'
    under.width = W
    under.height = H
    under.setAttribute('data-el', 'background')
    frame.insertBefore(under, frame.firstChild)
    RM.wrap(under)
    const g = under.getContext('2d')
    g.fillStyle = base
    g.fillRect(0, 0, W, H)
    if (o.fibres) for (let i = 0; i < 900 * o.fibres; i++) { const x = r() * W; const y = r() * H; const a = r() * 6.28; const l = 4 + r() * 16; g.strokeStyle = r() > 0.5 ? `rgba(255,255,255,${0.1 + r() * 0.2})` : css(mix(base, '#4a3a28', 0.5), 0.05 + r() * 0.08); g.lineWidth = 0.8 + r(); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l, y + Math.sin(a) * l, x + Math.cos(a + 0.6) * l * 1.6, y + Math.sin(a + 0.6) * l * 1.6); g.stroke() }
    if (o.smudge) for (let i = 0; i < 5; i++) { const x = r() * W; const y = r() * H; const q = 120 + r() * 240; const gr = g.createRadialGradient(x, y, 0, x, y, q); gr.addColorStop(0, css(o.smudge, 0.07)); gr.addColorStop(1, css(o.smudge, 0)); g.fillStyle = gr; g.fillRect(x - q, y - q, q * 2, q * 2) }
    if (o.dust) {
      // Old lessons, half wiped away.
      for (let i = 0; i < 26; i++) { const x = r() * W * 1.2 - W * 0.1; const y = r() * H; const l = 260 + r() * 620; const a = -0.32 + r() * 0.5; g.save(); g.translate(x, y); g.rotate(a); const gr = g.createLinearGradient(-l / 2, 0, l / 2, 0); gr.addColorStop(0, css(o.dust, 0)); gr.addColorStop(0.5, css(o.dust, 0.035 + r() * 0.045)); gr.addColorStop(1, css(o.dust, 0)); g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, l / 2, 40 + r() * 70, 0, 0, 6.3); g.fill(); g.restore() }
      for (let i = 0; i < 700; i++) { g.fillStyle = css(o.dust, 0.05 + r() * 0.14); g.fillRect(r() * W, r() * H, 1 + r() * 2.4, 1 + r() * 2.4) }
    }
    if (o.rule) { g.strokeStyle = o.rule; g.lineWidth = 2.4; for (let y = 236; y < H; y += 76) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + 1); g.stroke() } g.strokeStyle = o.margin; g.lineWidth = 3; g.beginPath(); g.moveTo(132, 0); g.lineTo(130, H); g.stroke() }
    if (o.grid) { g.strokeStyle = o.grid; for (let i = 0; i * 45 < Math.max(W, H); i++) { g.lineWidth = i % 5 ? 1.2 : 2.6; g.beginPath(); g.moveTo(i * 45, 0); g.lineTo(i * 45, H); g.moveTo(0, i * 45); g.lineTo(W, i * 45); g.stroke() } }
    if (o.holes) for (const y of [0.14, 0.5, 0.86]) { g.beginPath(); g.arc(58, y * H, 24, 0, 6.3); g.fillStyle = '#d9d5c8'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#bdb8a8'; g.stroke() }
    if (o.frame && opt.frame !== null) { const e = 26; g.fillStyle = o.frame; for (const q of [[0, 0, W, e], [0, H - e, W, e], [0, 0, e, H], [W - e, 0, e, H]]) g.fillRect(...q); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 5; g.strokeRect(e, e, W - e * 2, H - e * 2) }
    if (kind !== 'white') { const v = g.createRadialGradient(W / 2, H * 0.46, H * 0.3, W / 2, H / 2, H * 0.72); v.addColorStop(0, 'rgba(40,28,14,0)'); v.addColorStop(1, `rgba(20,14,8,${o.dust ? 0.42 : 0.13})`); g.fillStyle = v; g.fillRect(0, 0, W, H) }
    if (o.tooth) {
      // The sheet's own grain, laid over the drawing: lines break where the tool skips the hollows.
      const over = document.createElement('canvas')
      over.width = Math.round(W / 1.5)
      over.height = Math.round(H / 1.5)
      over.className = 'wx'
      over.style.cssText = 'z-index:50;pointer-events:none'
      const k = over.getContext('2d')
      const im = k.createImageData(over.width, over.height)
      const [cr, cg, cb] = RM.toon.rgb(base)
      const soft = new Float32Array(97 * 97).map(() => r())
      for (let i = 0; i < over.width * over.height; i++) {
        const x = i % over.width
        const y = (i / over.width) | 0
        if (o.frame && (x < 21 || y < 21 || x > over.width - 21 || y > over.height - 21)) { r(); continue }
        const n = r() * 0.62 + soft[(((y / 2) | 0) % 97) * 97 + (((x / 2) | 0) % 97)] * 0.38
        const a = clamp((n - (1 - o.tooth)) * 3.1)
        im.data[i * 4] = cr
        im.data[i * 4 + 1] = cg
        im.data[i * 4 + 2] = cb
        im.data[i * 4 + 3] = a * 205
      }
      k.putImageData(im, 0, 0)
      frame.appendChild(over)
    }
    return ctx
  }
  RM.hand = { wave, outline, tools: Object.keys(TOOLS), doodles: Object.keys(DOODLES), sheets: Object.keys(SHEETS) }
  RM.extras.push((ctx) => {
    ctx.sheet = (kind, opt) => sheet(ctx, kind, opt)
    ctx.sketch = (q, opt) => sketch(ctx, q, opt)
    ctx.doodle = (parent, name, opt) => doodle(ctx, parent, name, opt)
  })
})()
