/*
 * Frame Studio scrapbook: a grey evidence page, prints pinned to it, a dotted route between them and one
 * camera that travels the route and goes into a print while ink colour spreads through it.
 * The page is shared by the whole film. Each scene owns one stop on it, so a scene can end halfway along
 * the route and the next one starts at exactly that spot.
 * Also here: brush ink, halftone and hatching for plain SVG shapes, and people drawn for a printed comic.
 */
;(function () {
  'use strict'
  const RM = window.RM
  const DATA = window.RM_DATA
  const { svg } = RM
  const { lerp, clamp, smooth, jit, hash, mulberry } = RM.util
  const { wave, outline } = RM.hand
  const { css, mix } = RM.toon
  const INK = '#171514'
  const RAD = Math.PI / 180
  const N = (v) => +v.toFixed(1)
  const P = (x, y) => `${N(x)} ${N(y)}`
  const set = (n, a) => { for (const k in a) n.setAttribute(k, a[k]); return n }

  // ---- brush ink -------------------------------------------------------------
  /** One brush line as a filled shape: it swells on the side away from the light and thins out where light falls. */
  function brush(pts, closed, width, seed, light) {
    const n = pts.length
    if (n < 2) return ''
    const at = (i) => pts[closed ? (i + n) % n : clamp(i, 0, n - 1)]
    let area = 0
    if (closed) for (let i = 0; i < n; i++) { const [a, b] = [pts[i], pts[(i + 1) % n]]; area += a[0] * b[1] - b[0] * a[1] }
    const turn = area < 0 ? -1 : 1
    let run = 0
    const [L, R] = [[], []]
    for (let i = 0; i < n; i++) {
      const [a, b] = [at(i - 1), at(i + 1)]
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      const [nx, ny] = [((b[1] - a[1]) / d) * turn, (-(b[0] - a[0]) / d) * turn]
      if (i) run += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
      const grain = 1 + wave(run / 70, seed) * 0.2
      const dark = nx * light[0] + ny * light[1]
      const u = i / (n - 1)
      const w = width * grain * (closed ? clamp(0.62 + dark * 0.62, 0.14, 1.2) : 0.14 + 0.86 * Math.pow(Math.sin(Math.PI * clamp(u * 0.92 + 0.04)), 0.62))
      const [x, y] = [pts[i][0] + wave(run / 46, seed + 9) * 0.9, pts[i][1] + wave(run / 46, seed + 31) * 0.9]
      L.push([x + (nx * w) / 2, y + (ny * w) / 2])
      R.push([x - (nx * w) / 2, y - (ny * w) / 2])
    }
    const poly = (p) => `M${p.map((q) => P(q[0], q[1])).join('L')}Z`
    return closed ? poly(L) + poly(R.reverse()) : poly(L.concat(R.reverse()))
  }
  const inside = (runs, x, y) => {
    let on = false
    for (const { pts } of runs) for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [a, b] = [pts[i], pts[j]]
      if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) on = !on
    }
    return on
  }
  /** Strokes across a shape, each thick in the middle. `rag` leaves their far ends uneven, so shade fades out. */
  function hatching(runs, angle, gap, seed, width, rag) {
    const a = -angle * RAD
    const [c, s] = [Math.cos(a), Math.sin(a)]
    const turned = runs.map(({ pts }) => pts.map(([x, y]) => [x * c - y * s, x * s + y * c]))
    const ys = turned.flatMap((p) => p.map((q) => q[1]))
    const [y0, y1] = [Math.min(...ys), Math.max(...ys)]
    let d = ''
    let k = 0
    for (let y = y0 + gap * 0.5; y < y1 && k < 500; y += gap * (1 + jit(seed, k) * 0.2), k++) {
      const xs = []
      for (const p of turned) for (let i = 0; i < p.length; i++) { const [m, q] = [p[i], p[(i + 1) % p.length]]; if (m[1] <= y !== q[1] <= y) xs.push(m[0] + ((y - m[1]) / (q[1] - m[1])) * (q[0] - m[0])) }
      xs.sort((m, q) => m - q)
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const full = xs[i + 1] - xs[i]
        if (full < gap * 0.5) continue
        const end = xs[i + 1] - full * rag * (0.5 + jit(seed + k, 7) * 0.5)
        const back = (x, z) => [x * c + z * s, -x * s + z * c]
        const w = width * (0.8 + jit(seed + k, 3) * 0.25)
        const m = (xs[i] + end) / 2
        const [p, q, u, v] = [back(xs[i] - 2, y), back(end, y + jit(seed + k, 4) * 2), back(m, y - w), back(m, y + w)]
        d += `M${P(...p)}Q${P(...u)} ${P(...q)}Q${P(...v)} ${P(...p)}Z`
      }
    }
    return d
  }
  /** Printed dots that grow toward `angle` (0 right, 90 down). */
  function halftone(runs, gap, angle, from, to) {
    const all = runs.flatMap((r) => r.pts)
    const [dx, dy] = [Math.cos(angle * RAD), Math.sin(angle * RAD)]
    const along = all.map((p) => p[0] * dx + p[1] * dy)
    const [m0, m1] = [Math.min(...along), Math.max(...along)]
    const xs = all.map((p) => p[0])
    const ys = all.map((p) => p[1])
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    let d = ''
    let k = 0
    const half = gap / 2
    for (let row = Math.floor(y0 / half); row * half < y1 && k < 5200; row++) for (let x = Math.floor(x0 / gap) * gap + (row & 1 ? half : 0); x < x1; x += gap) {
      const y = row * half
      const r = gap * lerp(from, to, clamp((x * dx + y * dy - m0) / (m1 - m0 || 1)))
      if (r < 0.8 || !inside(runs, x, y)) continue
      d += `M${P(x - r, y)}a${N(r)} ${N(r)} 0 1 0 ${N(r * 2)} 0a${N(r)} ${N(r)} 0 1 0 ${N(-r * 2)} 0`
      k++
    }
    return d
  }
  let serial = 0
  const nums = (s) => String(s).trim().split(/[ ,]+/)
  /** Turns plain SVG shapes into brush drawings: contour, light and shadow planes, hatching, printed dots. */
  function ink(ctx, q, opt = {}) {
    const light = opt.light || [0.62, 0.78]
    const roots = typeof q === 'string' ? ctx.$$(q) : [].concat(q)
    if (!roots.length) throw new Error(`Nothing to ink for ${q}`)
    const shapes = roots.flatMap((r) => (typeof r.getTotalLength === 'function' ? [r] : Array.from(r.querySelectorAll('path,rect,circle,ellipse,line,polyline,polygon')))).filter((e) => !e.closest('defs,clipPath,mask,[data-ready],[data-plain]'))
    shapes.forEach((node, i) => {
      const at = (k) => node.getAttribute(k)
      // Colour and line set on a group count for everything in it.
      const from = (k) => { for (let e = node; e && e.tagName !== 'svg'; e = e.parentNode) if (e.getAttribute && e.getAttribute(k) != null) return e.getAttribute(k); return null }
      let len = 0
      try { len = node.getTotalLength() } catch { return }
      if (!len) return
      const runs = outline(node, clamp(len / 90, 4, 11))
      const d = at('d') || runs.map((r) => `M${r.pts.map((p) => P(p[0], p[1])).join('L')}Z`).join('')
      const seed = hash(`${i}${d.slice(0, 60)}`) % 100000
      const g = svg('g', { 'data-ready': 1 })
      for (const k of ['class', 'id', 'data-el', 'data-ov', 'data-depth', 'transform', 'opacity', 'style', 'clip-path']) if (at(k) != null) g.setAttribute(k, at(k))
      const fill = from('fill') && from('fill') !== 'none' ? from('fill') : null
      if (fill) svg('path', { d, fill, 'fill-rule': at('fill-rule') || 'nonzero' }, g)
      const extra = ['data-shade', 'data-lit'].filter((k) => at(k))
      if (extra.length) {
        const id = `sc${++serial}`
        svg('path', { d }, svg('clipPath', { id }, g))
        const c = svg('g', { 'clip-path': `url(#${id})` }, g)
        for (const k of extra) {
          const [colour, x, y, alpha] = nums(at(k))
          const s = k === 'data-shade' ? -1 : 1
          svg('path', { d: `M-9000 -9000H9000V9000H-9000Z${d}`, 'fill-rule': 'evenodd', fill: colour, opacity: alpha || 1, transform: `translate(${s * x} ${s * y})` }, c)
        }
      }
      if (at('data-dots')) { const [gap, a, to] = nums(at('data-dots')).map(Number); svg('path', { d: halftone(runs, gap || 15, a == null ? 90 : a, 0.02, to || 0.36), fill: at('data-dots-color') || INK, opacity: at('data-dots-opacity') || 0.5 }, g) }
      if (at('data-hatch')) { const [a, gap, rag] = nums(at('data-hatch')).map(Number); svg('path', { d: hatching(runs, a, gap || 14, seed, parseFloat(at('data-hatch-width')) || 2.6, rag == null ? 0.35 : rag), fill: at('data-hatch-color') || INK, opacity: at('data-hatch-opacity') || 0.9 }, g) }
      const width = from('stroke-width') != null ? parseFloat(from('stroke-width')) : opt.width == null ? 7 : opt.width
      if (from('stroke') !== 'none' && width > 0) svg('path', { d: runs.map((r, m) => brush(r.pts, r.closed && !!fill, width, seed + m * 17, light)).join(''), fill: from('stroke') || INK, 'fill-rule': 'evenodd' }, g)
      node.replaceWith(g)
    })
    return ctx
  }

  // ---- the page --------------------------------------------------------------
  let tile = null
  const TILE = 1536
  /** Newsprint that repeats without a seam: fibres, specks and faint contour lines. */
  function paper() {
    if (tile) return tile
    tile = document.createElement('canvas')
    tile.width = tile.height = TILE
    const g = tile.getContext('2d')
    const rand = mulberry(71)
    g.fillStyle = '#ebebeb'
    g.fillRect(0, 0, TILE, TILE)
    const wrap = (x, y, r, paint) => { for (const ox of [-TILE, 0, TILE]) for (const oy of [-TILE, 0, TILE]) if (x + ox > -r && x + ox < TILE + r && y + oy > -r && y + oy < TILE + r) paint(x + ox, y + oy) }
    for (let i = 0; i < 26; i++) {
      const [x, y, r, k] = [rand() * TILE, rand() * TILE, 150 + rand() * 260, rand() < 0.5 ? 255 : 120]
      wrap(x, y, r, (px, py) => { const s = g.createRadialGradient(px, py, 0, px, py, r); s.addColorStop(0, `rgba(${k},${k},${k},.09)`); s.addColorStop(1, `rgba(${k},${k},${k},0)`); g.fillStyle = s; g.fillRect(px - r, py - r, r * 2, r * 2) })
    }
    // Height lines of a landscape made from a few waves that fit the tile exactly.
    const waves = Array.from({ length: 7 }, () => [Math.round((rand() - 0.5) * 6), Math.round((rand() - 0.5) * 6), rand() * 6.283, 0.5 + rand()])
    const high = (x, y) => waves.reduce((s, [a, b, p, k]) => s + Math.sin(((a * x + b * y) / TILE) * Math.PI * 2 + p) * k, 0)
    const C = 16
    g.lineWidth = 1.5
    g.lineCap = 'round'
    for (let l = -3; l <= 3; l += 0.6) {
      g.strokeStyle = Math.abs(l) < 0.1 ? 'rgba(120,120,120,.42)' : 'rgba(140,140,140,.26)'
      g.beginPath()
      for (let x = 0; x < TILE; x += C) for (let y = 0; y < TILE; y += C) {
        const v = [high(x, y) - l, high(x + C, y) - l, high(x + C, y + C) - l, high(x, y + C) - l]
        const e = []
        const cut = (a, b, p, q) => { if (v[a] > 0 !== v[b] > 0) { const t = v[a] / (v[a] - v[b]); e.push([lerp(p[0], q[0], t), lerp(p[1], q[1], t)]) } }
        cut(0, 1, [x, y], [x + C, y]); cut(1, 2, [x + C, y], [x + C, y + C]); cut(2, 3, [x + C, y + C], [x, y + C]); cut(3, 0, [x, y + C], [x, y])
        for (let i = 0; i + 1 < e.length; i += 2) { g.moveTo(...e[i]); g.lineTo(...e[i + 1]) }
      }
      g.stroke()
    }
    for (let i = 0; i < 520; i++) {
      const [x, y, a, l, k] = [rand() * TILE, rand() * TILE, rand() * 6.283, 10 + rand() * 46, rand() < 0.6 ? 90 : 255]
      g.strokeStyle = `rgba(${k},${k},${k},${(0.07 + rand() * 0.13).toFixed(2)})`
      g.lineWidth = 0.8 + rand()
      wrap(x, y, 60, (px, py) => { g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px + Math.cos(a) * l * 0.5 + jit(i, 1) * 9, py + Math.sin(a) * l * 0.5 + jit(i, 2) * 9, px + Math.cos(a) * l, py + Math.sin(a) * l); g.stroke() })
    }
    for (let i = 0; i < 1500; i++) { const k = rand() < 0.7 ? 60 : 255; g.fillStyle = `rgba(${k},${k},${k},${(rand() * 0.2).toFixed(2)})`; const r = 0.6 + rand() * 1.5; g.fillRect(rand() * TILE, rand() * TILE, r, r) }
    return tile
  }

  // Where the scenes of a film sit on the page. Time runs to the right, and the route climbs and falls in turn.
  const STEPS = [[1.6, -0.52], [1.58, -0.44], [1.6, 0.5], [1.62, 0.42]]
  const stopAt = (k) => { let [x, y] = [0, 0]; for (let i = 0; i < k; i++) { x += STEPS[i % 4][0] * DATA.width; y += STEPS[i % 4][1] * DATA.height } return [x, y] }
  /** A gently bowed line through two points, measured so that dots sit at even distances. */
  function route(a, b, bow = 0.12) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    const [nx, ny] = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]
    const c = [(a[0] + b[0]) / 2 + nx * l * bow, (a[1] + b[1]) / 2 + ny * l * bow]
    const on = (t) => [(1 - t) ** 2 * a[0] + 2 * t * (1 - t) * c[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * c[1] + t * t * b[1]]
    const M = 240
    const cum = [0]
    let p = a
    for (let i = 1; i <= M; i++) { const n = on(i / M); cum.push(cum[i - 1] + Math.hypot(n[0] - p[0], n[1] - p[1])); p = n }
    const total = cum[M]
    const point = (u) => { const s = clamp(u) * total; let i = 1; while (i < M && cum[i] < s) i++; const f = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1); return on((i - 1 + f) / M) }
    const gap = 25
    return { point, total, dots: Array.from({ length: Math.floor(total / gap) }, (_, i) => { const u = ((i + 0.5) * gap) / total; return [u, ...point(u)] }) }
  }

  const LEG = 0.7
  /**
   * The scrapbook of a scene. Every `.photo` in the scene becomes a print on the page. The first one sits on
   * the scene's own stop. Page positions are in px from that stop, as seen when the camera is at zoom 1.
   */
  function scrapbook(ctx, opt = {}) {
    const { tl, D, W, H } = ctx
    const order = (DATA.order || []).map((s) => s.id)
    const alone = order.length < 2
    const k = alone ? Math.max(0, (parseInt(/\d+/.exec(ctx.id), 10) || 1) - 1) : order.indexOf(ctx.id)
    const enter = opt.enter || (k === 0 ? 'open' : 'arrive')
    const exit = opt.exit || (!alone && k === order.length - 1 ? 'stay' : 'leave')
    const home = stopAt(k)
    const frame = ctx.$('.frame')
    const mk = (cls, css, parent = frame) => { const e = document.createElement(cls === 'canvas' ? 'canvas' : 'div'); e.style.cssText = css; parent.appendChild(e); return e }
    const full = 'position:absolute;inset:0;width:100%;height:100%;'
    frame.style.background = '#1b1b1b'
    const sc = DATA.quality || 1
    const canvases = [0, 1].map(() => { const c = mk('canvas', full); c.width = Math.round(W * sc); c.height = Math.round(H * sc); return c })
    const page = mk('div', 'position:absolute;left:0;top:0;width:0;height:0;transform-origin:0 0')
    frame.append(canvases[0], page, canvases[1])
    const [under, over] = canvases.map((c) => c.getContext('2d'))
    const pages = ctx.$$('.page')
    const fit = 0.4
    const [aw, ah] = [W * fit, H * fit]
    const pad = Math.round(aw * 0.042)
    const foot = Math.round(aw * 0.155)

    const photos = ctx.$$('.photo').map((el, i) => {
      const [x, y] = i || el.dataset.at ? nums(el.dataset.at || '0 0').map(Number) : [0, 0]
      const tilt = el.dataset.tilt != null ? parseFloat(el.dataset.tilt) : [-3.2, 2.6, -2.2, 3.4][(k + i) % 4]
      const inner = document.createElement('div')
      inner.style.cssText = `position:absolute;left:${pad}px;top:${pad}px;width:${aw}px;height:${ah}px;overflow:hidden;isolation:isolate;background:#ddd`
      while (el.firstChild) inner.appendChild(el.firstChild)
      const art = inner.querySelector('svg')
      if (art) art.style.cssText += ';position:absolute;inset:0;width:100%;height:100%;display:block'
      const [mw, mh] = [Math.round(W / 10), Math.round(H / 10)]
      const veil = document.createElement('canvas')
      veil.width = mw
      veil.height = mh
      veil.style.cssText = 'position:absolute;left:-1%;top:-1%;width:102%;height:102%;mix-blend-mode:saturation'
      inner.appendChild(veil)
      el.appendChild(inner)
      if (el.dataset.label) { const l = document.createElement('div'); l.textContent = el.dataset.label; l.style.cssText = `position:absolute;left:0;right:0;bottom:${Math.round(foot * 0.2)}px;text-align:center;font:400 ${Math.round(aw * 0.062)}px/1 "Reel Type";color:#262626;white-space:nowrap`; el.appendChild(l) }
      el.style.cssText += `;position:absolute;width:${aw + pad * 2}px;height:${ah + pad + foot}px;left:${x - aw / 2 - pad}px;top:${y - ah / 2 - pad}px;transform-origin:${pad + aw / 2}px ${pad + ah / 2}px;rotate:${tilt}deg;background:#fafafa;box-shadow:5px 6px 9px rgba(0,0,0,.24),0 0 1px rgba(0,0,0,.4)`
      page.appendChild(el)
      const id = el.dataset.photo || `photo-${i + 1}`
      const pin = { x: (jit(k, i) * aw) / 14, y: -ah / 2 - pad * 0.1 }
      // data-in: the print is pinned to the page at that moment, instead of being there already.
      const on = { v: 1 }
      if (el.dataset.in != null) tl.fromTo(on, { v: 0 }, { v: 1, duration: 0.34, ease: 'power3.out' }, parseFloat(el.dataset.in))
      return { id, el, on, x, y, tilt, veil, g: veil.getContext('2d'), mw, mh, c: { v: 0 }, from: nums(el.dataset.entry || '0.5 0.55').map(Number), last: -1, map: null, pin }
    })
    if (!photos.length) throw new Error('A scrapbook scene needs at least one <div class="photo"> with an <svg> in it')
    for (const p of pages) { p.style.cssText += `;position:absolute;left:${-W / 2}px;top:${-H / 2}px;width:${W}px;height:${H}px;overflow:visible`; p.hasAttribute('data-over') ? page.appendChild(p) : page.prepend(p) }
    const find = (q) => { const p = q == null ? photos[0] : typeof q === 'number' ? photos[q] : photos.find((x) => x.id === q); if (!p) throw new Error(`There is no photo "${q}" in this scene`); return p }

    // The spread of colour: distance from the entry point, made uneven like ink running through paper.
    const field = (p) => {
      const seed = hash(ctx.id + p.id) % 9999
      const soft = (x, y, s) => { const [i, j] = [Math.floor(x), Math.floor(y)]; const [f, h] = [smooth(x - i), smooth(y - j)]; const v = (a, b) => jit(a * 57 + b, seed + s) * 0.5 + 0.5; return lerp(lerp(v(i, j), v(i + 1, j), f), lerp(v(i, j + 1), v(i + 1, j + 1), f), h) }
      const [ex, ey] = [p.from[0] * p.mw, p.from[1] * p.mh]
      const far = Math.max(...[[0, 0], [p.mw, 0], [0, p.mh], [p.mw, p.mh]].map(([x, y]) => Math.hypot(x - ex, y - ey)))
      const m = new Float32Array(p.mw * p.mh)
      for (let y = 0; y < p.mh; y++) for (let x = 0; x < p.mw; x++) m[y * p.mw + x] = Math.hypot(x - ex, y - ey) / far + 0.2 * (soft(x / 15, y / 15, 0) - 0.5) + 0.07 * (soft(x / 4.5, y / 4.5, 5) - 0.5)
      return m
    }
    const veil = (p) => {
      const v = p.c.v
      if (v === p.last) return
      p.last = v
      p.veil.style.display = v >= 1 ? 'none' : 'block'
      if (v >= 1) return
      p.map = p.map || field(p)
      const img = p.g.createImageData(p.mw, p.mh)
      const front = lerp(-0.2, 1.2, v)
      for (let i = 0; i < p.map.length; i++) { const e = clamp((p.map[i] - front + 0.04) / 0.08); img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = 128; img.data[i * 4 + 3] = v <= 0 ? 255 : 255 * smooth(e) }
      p.g.putImageData(img, 0, 0)
    }

    // ---- camera
    const zoomIn = Math.max(W / aw, H / ah) * 1.006
    const c = { x: 0, y: 0, z: 0, r: 0 }
    const u = { in: 0.5, out: 0 }
    const legs = { before: k > 0 ? route(stopAt(k - 1), home, k % 2 ? 0.1 : -0.1) : null, after: alone || k < order.length - 1 ? route(home, stopAt(k + 1), (k + 1) % 2 ? 0.1 : -0.1) : null }
    const old = []
    for (let i = 0; i < k - 1; i++) old.push(route(stopAt(i), stopAt(i + 1), (i + 1) % 2 ? 0.1 : -0.1))
    const lines = []
    const move = (to, { at = 0, dur = 0.8, ease = 'power2.inOut' } = {}) => {
      const v = {}
      if (to.x != null) v.x = to.x
      if (to.y != null) v.y = to.y
      if (to.zoom != null) v.z = Math.log(to.zoom)
      if (to.turn != null) v.r = to.turn
      tl.to(c, Object.assign(v, { duration: Math.max(0.01, dur), ease }), at)
      return book
    }
    const book = {
      photos, home,
      /** Moves over the page. x, y in px from this scene's stop, zoom 1 shows about two prints. */
      move,
      /** Goes into a print until it fills the picture. */
      into: (q, { at = 0, dur = 0.65, ease = 'power2.inOut' } = {}) => { const p = find(q); return move({ x: p.x, y: p.y, zoom: zoomIn, turn: p.tilt }, { at, dur, ease }) },
      /** Pulls back until the print and the page around it are in view. */
      out: ({ at = 0, dur = 0.8, x, y, zoom = 1, ease = 'power2.inOut' } = {}) => move({ x, y, zoom, turn: 0 }, { at, dur, ease }),
      /** Lets colour run into a print, or drains it with 0. from: [0 to 1, 0 to 1] is where it starts. */
      color: (q, v, { at = 0, dur = 0.6, from, ease = 'sine.inOut' } = {}) => { const p = find(q); if (from) p.from = from; tl.to(p.c, { v, duration: Math.max(0.01, dur), ease }, at); return book },
      /** Draws a dotted line over the page, from a print or a point to another. */
      route: (a, b, { at = 0, dur = 0.7, bow = 0.12 } = {}) => {
        const to = (q) => (Array.isArray(q) ? q : [find(q).x, find(q).y])
        const line = { r: route(to(a).map((v, i) => v + home[i]), to(b).map((v, i) => v + home[i]), bow), h: { v: 0 }, b: to(b), pinned: !Array.isArray(b) }
        lines.push(line)
        tl.to(line.h, { v: 1, duration: Math.max(0.01, dur), ease: 'sine.inOut' }, at)
        return book
      },
      /** From one print to another in the same scene: drain, pull back, follow the dots, go in. */
      visit: (a, b, { at = 0, dur = 2, from } = {}) => {
        const [p, q] = [find(a), find(b)]
        book.color(a, 0, { at, dur: dur * 0.3 }).out({ at, dur: dur * 0.36, x: p.x, y: p.y }).route(a, b, { at: at + dur * 0.24, dur: dur * 0.42 })
        move({ x: q.x, y: q.y }, { at: at + dur * 0.3, dur: dur * 0.42, ease: 'sine.inOut' })
        move({ zoom: zoomIn, turn: q.tilt }, { at: at + dur * 0.6, dur: dur * 0.34 })
        return book.color(b, 1, { at: at + dur * 0.76, dur: dur * 0.28, from })
      }
    }
    const first = photos[0]
    if (enter === 'arrive') {
      tl.fromTo(u, { in: 0.5 }, { in: 1, duration: LEG, ease: 'sine.out' }, 0)
      if (opt.auto !== false) book.into(0, { at: 0.42, dur: 0.66 }).color(0, 1, { at: 0.8, dur: 0.62 })
    } else if (enter === 'inside') { Object.assign(c, { x: first.x, y: first.y, z: Math.log(zoomIn), r: first.tilt }); first.c.v = 1 }
    else if (opt.start) Object.assign(c, { x: opt.start.x || 0, y: opt.start.y || 0, z: Math.log(opt.start.zoom || 1), r: opt.start.turn || 0 })
    if (enter === 'open' && opt.auto !== false) { const at = opt.at == null ? 1.6 : opt.at; book.into(0, { at, dur: 0.9 }).color(0, 1, { at: at + 0.5, dur: 0.7 }) }
    if (exit === 'leave') {
      const last = opt.last == null ? 0 : opt.last
      book.color(last, 0, { at: D - 1.3, dur: 0.55 }).out({ at: D - 1.3, dur: 0.8, x: 0, y: 0 })
      tl.fromTo(u, { out: 0 }, { out: 0.5, duration: LEG, ease: 'sine.in' }, D - LEG)
    }

    const deck = (() => {
      // The sheet has a torn edge. Films only see it at their very beginning and end.
      const n = alone ? k + 3 : order.length
      const all = Array.from({ length: n }, (_, i) => stopAt(i))
      const [x0, x1] = [-W * 0.98, all[n - 1][0] + W * 0.98]
      const ys = all.map((s) => s[1])
      const [y0, y1] = [Math.min(...ys) - H * 0.82, Math.max(...ys) + H * 0.82]
      const path = new Path2D()
      const side = (ax, ay, bx, by, s) => { const m = Math.round(Math.hypot(bx - ax, by - ay) / 13); const [nx, ny] = [Math.sign(by - ay), Math.sign(ax - bx)]; for (let i = 0; i < m; i++) { const f = i / m; const o = wave(i / 9, s) * 11 + jit(i, s) * 4; path.lineTo(ax + (bx - ax) * f + nx * o, ay + (by - ay) * f + ny * o) } }
      path.moveTo(x0, y0)
      side(x0, y0, x1, y0, 11); side(x1, y0, x1, y1, 12); side(x1, y1, x0, y1, 13); side(x0, y1, x0, y0, 14)
      path.closePath()
      return { path, x0, x1, y0, y1 }
    })()
    const inPrint = (x, y, grow) => photos.some((p) => { const a = -p.tilt * RAD; const [dx, dy] = [x - home[0] - p.x, y - home[1] - p.y]; const [px, py] = [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)]; return Math.abs(px) < aw / 2 + pad + grow && py > -ah / 2 - pad - grow && py < ah / 2 + foot + grow })
    // Prints of other scenes are not here, but their place is known, so their dots stop at the same edge.
    const near = (x, y, s, grow) => Math.abs(x - s[0]) < aw / 2 + pad + grow && y > s[1] - ah / 2 - pad - grow && y < s[1] + ah / 2 + foot + grow
    const dots = (g, r, upTo, a, b) => {
      let [first, last] = [null, null]
      for (const [v, x, y] of r.dots) {
        if (v > upTo) break
        if ((a && near(x, y, a, 20)) || (b && near(x, y, b, 20)) || inPrint(x, y, 16)) continue
        first = first || (v === r.dots[0][0] ? r.point(0) : [x, y])
        last = [x, y]
        g.beginPath(); g.arc(x, y, 5.2, 0, 6.284); g.fill()
      }
      const stop = (p, s) => { g.save(); g.fillStyle = '#f8f8f8'; g.beginPath(); g.arc(p[0], p[1], s + 4.5, 0, 6.284); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.arc(p[0], p[1], s, 0, 6.284); g.fill(); g.restore() }
      if (first) stop(first, 13)
      if (last && upTo < 1) stop(last, 8)
      else if (last) stop(last[0] === r.dots[r.dots.length - 1][1] ? r.point(1) : last, 13)
    }
    const draw = (t) => {
      let [x, y] = [c.x + home[0], c.y + home[1]]
      if (enter === 'arrive' && t < LEG) [x, y] = legs.before.point(u.in)
      if (exit === 'leave' && legs.after && t > D - LEG) [x, y] = legs.after.point(u.out)
      const z = Math.exp(c.z)
      const a = -c.r * RAD
      const covered = photos.find((p) => z >= zoomIn * 0.998 && Math.abs(p.x - c.x) < 1 && Math.abs(p.y - c.y) < 1 && Math.abs(p.tilt - c.r) < 0.05)
      page.style.transform = `translate(${W / 2}px,${H / 2}px) scale(${z.toFixed(5)}) rotate(${(-c.r).toFixed(4)}deg) translate(${(home[0] - x).toFixed(3)}px,${(home[1] - y).toFixed(3)}px)`
      photos.forEach((p) => {
        veil(p)
        p.el.style.display = (covered && covered !== p) || p.on.v <= 0 ? 'none' : 'block'
        p.el.style.opacity = p.on.v < 1 ? clamp(p.on.v * 2.5) : ''
        p.el.style.scale = p.on.v < 1 ? (1.22 - 0.22 * p.on.v).toFixed(4) : ''
      })
      for (const p of pages) p.style.display = covered ? 'none' : 'block'
      canvases.forEach((e) => (e.style.display = covered ? 'none' : 'block'))
      if (covered) return
      for (const g of [under, over]) {
        g.setTransform(sc, 0, 0, sc, 0, 0)
        g.clearRect(0, 0, W, H)
        g.translate(W / 2, H / 2); g.scale(z, z); g.rotate(a); g.translate(-x, -y)
      }
      const g = under
      g.fillStyle = '#1b1b1b'
      const half = Math.hypot(W, H) / 2 / z + 40
      g.fillRect(x - half, y - half, half * 2, half * 2)
      g.save()
      g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 26; g.shadowOffsetX = 8; g.shadowOffsetY = 10
      const edge = x - half < deck.x0 + 60 || x + half > deck.x1 - 60 || y - half < deck.y0 + 60 || y + half > deck.y1 - 60
      const pattern = g.createPattern(paper(), 'repeat')
      if (edge) { g.fillStyle = '#ebebeb'; g.fill(deck.path); g.shadowColor = 'transparent'; g.clip(deck.path) } else g.shadowColor = 'transparent'
      g.fillStyle = pattern
      g.fillRect(x - half, y - half, half * 2, half * 2)
      // Where the sheet was folded.
      for (let i = Math.floor((x - half) / 1930); i * 1930 < x + half; i++) { const fx = i * 1930 - 420; g.fillStyle = 'rgba(0,0,0,.09)'; g.fillRect(fx, y - half, 2.4, half * 2); g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(fx + 2.6, y - half, 3, half * 2) }
      for (let i = Math.floor((y - half) / 2210); i * 2210 < y + half; i++) { const fy = i * 2210 - 830; g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(x - half, fy, half * 2, 2.4); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x - half, fy + 2.6, half * 2, 3) }
      g.fillStyle = '#2b2b2b'
      old.forEach((r, i) => dots(g, r, 1, stopAt(i), stopAt(i + 1)))
      if (legs.before) dots(g, legs.before, enter === 'arrive' ? u.in + 0.012 : 1, stopAt(k - 1), null)
      if (legs.after && u.out > 0) dots(g, legs.after, u.out + 0.012, null, stopAt(k + 1))
      for (const l of lines) if (l.h.v > 0) dots(g, l.r, l.h.v, null, null)
      g.restore()
      for (const p of photos) {
        if (p.on.v < 0.9) continue
        const q = -p.tilt * RAD
        const [px, py] = [home[0] + p.x + p.pin.x * Math.cos(q) + p.pin.y * Math.sin(q), home[1] + p.y - p.pin.x * Math.sin(q) + p.pin.y * Math.cos(q)]
        over.fillStyle = 'rgba(0,0,0,.26)'; over.beginPath(); over.arc(px + 7, py + 9, 13, 0, 6.284); over.fill()
        over.fillStyle = '#161616'; over.beginPath(); over.arc(px, py, 13, 0, 6.284); over.fill()
        over.fillStyle = 'rgba(255,255,255,.5)'; over.beginPath(); over.arc(px - 4, py - 5, 3.6, 0, 6.284); over.fill()
      }
    }
    ctx.onLate(draw)
    return book
  }

  // ---- portraits -------------------------------------------------------------
  // Drawn turned to the right, about 480 px from chin to crown at size 1, with 0,0 in the middle of the head.
  const HAIRS = {
    none: { back: '', front: '' },
    slick: { front: 'M-134 34C-166 -70 -158 -206 -48 -248C44 -276 142 -244 152 -164C154 -132 148 -106 140 -88C132 -128 106 -152 66 -158C16 -162 -44 -150 -74 -108C-90 -84 -90 -44 -94 -14L-106 40C-116 46 -128 44 -134 34Z', shine: 'M-96 -150C-60 -196 0 -218 62 -212M-104 -112C-76 -160 -30 -184 10 -188M20 -232C60 -236 100 -222 122 -196' },
    short: { front: 'M-130 20C-176 -100 -140 -250 -4 -266C122 -276 178 -196 150 -84C140 -120 126 -136 104 -150C92 -128 60 -122 34 -140C20 -112 -30 -104 -58 -122C-72 -100 -88 -70 -90 -30L-102 34Z', shine: 'M-90 -168C-50 -212 10 -228 60 -224M-20 -250C30 -258 90 -244 118 -214' },
    bob: { back: 'M-150 206C-220 60 -206 -254 0 -274C152 -276 204 -140 172 20C168 80 158 130 142 168L60 210L-90 236Z', front: 'M-156 196C-214 40 -200 -248 0 -274C146 -276 190 -172 154 -58C126 -108 92 -146 58 -174C22 -122 -40 -92 -84 -80C-94 0 -88 92 -72 190C-98 218 -138 216 -156 196Z', shine: 'M-130 -20C-146 -120 -96 -216 0 -240M-104 -30C-112 -110 -70 -180 0 -206M40 -250C96 -244 138 -206 148 -150' },
    long: { back: 'M-180 460C-250 210 -226 -256 0 -276C166 -278 210 -120 176 70C184 180 196 280 176 380L40 340L-70 470Z', front: 'M-176 450C-226 170 -206 -246 0 -276C146 -278 190 -172 154 -58C126 -108 92 -146 58 -174C22 -122 -40 -92 -84 -80C-98 50 -90 220 -62 440C-106 476 -156 474 -176 450Z', shine: 'M-140 0C-150 -120 -96 -216 0 -240M-120 260C-134 160 -132 60 -124 -20M40 -250C96 -244 138 -206 148 -150' },
    bun: { back: 'M-104 -196C-150 -330 -250 -312 -246 -226C-240 -160 -170 -140 -110 -160Z', front: 'M-130 20C-172 -90 -146 -246 -4 -264C120 -272 172 -190 150 -84C124 -128 96 -156 60 -172C16 -130 -44 -108 -84 -92C-92 -60 -90 -20 -96 30C-108 40 -122 36 -130 20Z', shine: 'M-104 -110C-90 -180 -40 -220 20 -234M-70 -110C-50 -160 -10 -190 30 -200' },
    curly: { back: '', front: 'M-128 50C-186 40 -194 -30 -160 -60C-200 -110 -170 -180 -124 -182C-126 -244 -56 -282 -8 -254C34 -292 112 -276 120 -224C170 -214 188 -150 156 -114C166 -90 158 -76 146 -70C130 -96 118 -130 88 -138C70 -112 30 -116 14 -138C-14 -112 -50 -110 -70 -126C-84 -100 -94 -70 -92 -40C-88 0 -98 40 -128 50Z', shine: 'M-120 -140C-110 -170 -90 -180 -70 -176M-20 -226C10 -240 40 -236 56 -220M90 -190C110 -186 124 -170 124 -152' }
  }
  const TOPS = {
    none: null,
    fedora: { crown: 'M-150 -128C-166 -262 -124 -346 -62 -340C-22 -310 32 -312 72 -342C142 -340 178 -254 166 -134C90 -150 -70 -150 -150 -128Z', band: 'M-152 -130C-156 -156 -156 -170 -154 -184C-70 -204 90 -204 170 -184C172 -166 170 -150 167 -134C90 -152 -70 -152 -152 -130Z', brim: 'M-244 -84C-180 -156 -60 -156 20 -156C130 -156 226 -128 286 -52C204 -84 120 -98 20 -98C-76 -98 -170 -96 -244 -84Z' },
    cap: { crown: 'M-148 -112C-176 -236 -130 -318 10 -326C136 -330 200 -258 178 -150C90 -170 -60 -160 -148 -112Z', band: 'M-150 -106C-154 -126 -152 -140 -150 -150C-60 -196 90 -204 176 -178C180 -160 180 -146 176 -134C96 -154 -60 -146 -150 -106Z', brim: 'M20 -140C90 -156 190 -140 232 -84C176 -98 90 -98 30 -98Z' },
    beanie: { crown: 'M-146 -90C-176 -250 -96 -344 10 -342C126 -340 186 -240 160 -96C70 -120 -60 -118 -146 -90Z', band: 'M-152 -72C-158 -106 -156 -130 -150 -146C-60 -182 80 -184 164 -150C170 -124 168 -100 162 -80C70 -112 -60 -108 -152 -72Z', brim: '' }
  }
  const FACE = 'M-118 -120C-128 -40 -122 40 -104 92C-88 140 -40 186 22 206C60 216 94 200 106 170C113 148 118 128 123 104C134 70 138 42 134 8C130 -14 134 -30 139 -52C142 -112 120 -190 30 -206C-50 -214 -110 -180 -118 -120Z'
  const SOFT = 'M-112 -120C-122 -40 -118 34 -100 80C-80 130 -30 178 32 198C62 206 86 190 98 162C108 140 114 124 119 102C130 70 134 42 131 8C128 -14 132 -30 136 -52C140 -112 118 -190 30 -206C-50 -214 -106 -180 -112 -120Z'
  /** A person close up. The cast gives hair, clothes and colours. Everything that moves is a number you can tween. */
  function bust(ctx, parent, who, opt = {}) {
    const cast = DATA.cast[who] || {}
    const o = Object.assign({ x: 540, y: 760, size: 1.4, facing: 1, skin: '#e9b98c', hair: 'short', hairColor: '#1d1a1c', hat: 'none', hatColor: '#3b2a2a', outfit: 'suit', shirt: '#1f4a50', under: '#ffeac2', accent: '#171514', extras: [], soft: false, light: '#ffeac2', name: who, boil: 1 }, cast, opt)
    if (!HAIRS[o.hair]) throw new Error(`Unknown hair "${o.hair}". Known: ${Object.keys(HAIRS).join(', ')}`)
    if (TOPS[o.hat] === undefined) throw new Error(`Unknown hat "${o.hat}". Known: ${Object.keys(TOPS).join(', ')}`)
    const host = typeof parent === 'string' ? ctx.$(parent) : parent
    if (!host) throw new Error(`Portrait "${who}": no element for ${parent}`)
    const ov = svg('g', { 'data-ov': o.name }, host)
    ov.style.transformBox = 'fill-box'
    ov.style.transformOrigin = 'center'
    const root = svg('g', { 'data-el': o.name, transform: `translate(${o.x} ${o.y}) scale(${o.size * o.facing} ${o.size})` }, ov)
    const s = { lookX: 0, lookY: 0, lids: 0.86, brow: 0, mood: 0, jaw: 0, talk: 0, tilt: 0, turn: 0, lean: 0, rise: 0 }
    const seed = hash(o.name)
    const dark = (c, t) => css(mix(c, '#2a1230', t))
    const pale = (c, t) => css(mix(c, o.light, t))
    const g = (p = root) => svg('g', {}, p)
    const shape = (p, d, fill, more = {}) => svg('path', Object.assign({ d, fill: fill || 'none' }, more), p)
    const body = g()
    const behind = g()
    const neck = g()
    const head = g()
    const skinD = dark(o.skin, 0.36)
    const front = o.hair !== 'none' ? HAIRS[o.hair] : null

    // shoulders
    const cut = { suit: 1, coat: 1, uniform: 1, shirt: 0, dress: 0 }[o.outfit]
    if (cut === undefined) throw new Error(`Unknown outfit "${o.outfit}". Known: suit, coat, uniform, shirt, dress`)
    const w = o.soft ? 0.86 : 1
    const J = (d) => d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => P(10 + (x - 10) * w, +y))
    shape(body, J('M-86 236C-170 262 -286 272 -346 344C-398 420 -426 760 -434 1200L384 1200C372 860 354 560 322 416C300 322 206 284 92 256Z'), o.shirt, { 'stroke-width': 9, 'data-lit': `${pale(o.shirt, 0.3)} 16 12`, 'data-dots': '17 180 0.3' })
    shape(body, J('M-346 344C-300 420 -276 640 -284 1200L-440 1200C-424 760 -398 440 -346 344Z'), INK, { stroke: 'none' })
    shape(body, J('M-284 520C-250 560 -230 700 -232 900L-286 1000Z'), null, { stroke: 'none', 'data-hatch': '14 15 0.5' })
    shape(body, J('M176 430C240 520 262 700 256 900L330 960C330 760 310 560 286 460Z'), null, { stroke: 'none', 'data-hatch': '166 17 0.6' })
    if (cut) {
      shape(body, J('M-44 230L46 640L100 262C62 292 0 292 -44 230Z'), o.under, { 'stroke-width': 5, 'data-shade': `${dark(o.under, 0.3)} -12 0` })
      if (o.outfit !== 'uniform') { shape(body, J('M40 336L66 330L98 640L62 716L24 620Z'), o.accent, { 'stroke-width': 4 }); shape(body, J('M28 288L64 288L70 330L42 348L22 328Z'), o.accent, { 'stroke-width': 4 }) } else shape(body, J('M-30 262C10 300 60 310 104 280L132 372L60 344L-6 380Z'), o.accent, { 'stroke-width': 5, 'data-hatch': '60 14 0.4' })
      shape(body, J('M-76 236L-152 332L-104 374L-130 406L48 770L40 566C-10 474 -50 362 -60 262Z'), o.shirt, { 'stroke-width': 6, 'data-shade': `${dark(o.shirt, 0.45)} 10 14` })
      shape(body, J('M94 256L180 324L150 362L176 394L70 770L66 606C100 504 114 384 98 286Z'), o.shirt, { 'stroke-width': 6, 'data-lit': `${pale(o.shirt, 0.36)} -9 10` })
      shape(body, 'M-74 208C-62 262 -10 304 36 322L42 284C2 262 -40 238 -54 192Z', o.under, { 'stroke-width': 5 })
      shape(body, 'M94 232C98 268 82 302 60 322L42 284C64 272 78 252 80 222Z', o.under, { 'stroke-width': 5 })
    } else shape(body, J('M-96 236C-60 320 60 340 112 262L98 300C60 372 -70 356 -112 262Z'), dark(o.shirt, 0.3), { 'stroke-width': 5 })

    if (front && front.back) shape(behind, front.back, o.hairColor, { 'stroke-width': 7, 'data-shade': `${dark(o.hairColor, 0.3)} 20 20` })
    // neck, always under the jaw's own shadow
    shape(neck, 'M-84 90C-76 160 -78 206 -90 246C-40 318 56 318 90 244C76 216 72 180 72 140Z', o.skin, { 'stroke-width': 6 })
    shape(neck, 'M-80 120C-40 190 24 214 72 180C74 208 80 228 88 242C48 258 -6 248 -58 212Z', skinD, { stroke: 'none', 'data-hatch': '28 13 0.3' })

    const f = o.soft ? SOFT : FACE
    shape(head, 'M-104 -26C-140 -46 -154 8 -134 44C-124 64 -104 60 -96 46Z', o.skin, { 'stroke-width': 6, 'data-shade': `${skinD} -9 0` })
    shape(head, 'M-122 -10C-132 -8 -130 22 -116 34', null, { 'stroke-width': 4 })
    shape(head, f, o.skin, { 'stroke-width': 7.5, 'data-shade': `${skinD} -18 7`, 'data-lit': `${pale(o.skin, 0.55)} -13 5` })
    shape(head, 'M-120 -120C-70 -100 -58 -40 -72 8C-80 48 -48 88 -40 130C-30 162 -4 188 24 206C-38 188 -88 140 -106 92C-124 40 -130 -40 -120 -120Z', skinD, { stroke: 'none' })
    shape(head, 'M-74 -20C-52 30 -40 88 -24 150L-46 150C-66 100 -84 40 -90 -10Z', null, { stroke: 'none', 'data-hatch': '24 12 0.55' })
    if (!o.soft) shape(head, 'M-42 96C-28 104 -16 122 -14 146', null, { 'stroke-width': 3.6 })
    const feats = g(head)
    const nose = g(feats)
    shape(nose, 'M56 -26C60 20 58 52 54 78L88 86C78 52 68 12 62 -28Z', skinD, { stroke: 'none' })
    shape(nose, 'M66 -30C74 8 90 38 104 60C112 76 96 86 78 83', null, { 'stroke-width': o.soft ? 5 : 6.5 })
    shape(nose, 'M66 80C56 74 58 60 70 60', null, { 'stroke-width': 4.4 })
    if (!o.soft) shape(nose, 'M46 92C34 104 30 118 32 132', null, { 'stroke-width': 3.6 })
    if (o.soft) { shape(feats, 'M-4 72C10 62 30 64 38 76C28 90 8 90 -4 72Z', '#db6a4c', { stroke: 'none', opacity: 0.3, 'data-plain': 1 }) }
    // eyes, brows and mouth are redrawn all the time, so they are kept as plain paths
    const eyes = [[6, 30, 1], [98, 21, 0.8]].map(([cx, hw, k]) => {
      const e = svg('g', { 'data-plain': 1 }, feats)
      const id = `eye${++serial}`
      const clip = svg('path', {}, svg('clipPath', { id }, e))
      return { cx, hw, k, socket: svg('path', { fill: skinD, opacity: 0.7 }, e), white: svg('path', { fill: '#fff3da' }, e), iris: svg('circle', { fill: o.eyes || '#3a2a22', r: 13 * k, 'clip-path': `url(#${id})` }, e), pupil: svg('circle', { fill: INK, r: 6.4 * k, 'clip-path': `url(#${id})` }, e), glint: svg('circle', { fill: '#fff', r: 3.2 * k }, e), lid: svg('path', { fill: INK }, e), low: svg('path', { fill: 'none', stroke: INK, 'stroke-width': 2.6, 'stroke-linecap': 'round' }, e), brow: svg('path', { fill: o.brows || (o.hairColor === '#ffffff' ? '#aaa' : dark(o.hairColor, 0.2)) }, e), clip }
    })
    const lips = svg('g', { 'data-plain': 1 }, feats)
    const mouth = { open: svg('path', { fill: '#4a1216' }, lips), teeth: svg('path', { fill: '#fff3da' }, lips), lip: svg('path', { fill: o.soft ? '#c1432f' : dark(o.skin, 0.3), opacity: o.soft ? 0.9 : 0.55 }, lips), line: svg('path', { fill: INK }, lips), chin: svg('path', { fill: INK }, lips) }
    if (o.extras.includes('moustache')) shape(feats, 'M22 112C36 92 62 90 76 96C90 90 108 94 116 110C100 114 88 112 76 108C60 116 38 120 22 112Z', o.hairColor, { 'stroke-width': 3 })
    if (o.extras.includes('beard')) feats.insertBefore(shape(g(feats), 'M-108 40C-112 110 -60 210 26 224C96 232 128 160 128 90C112 104 100 96 84 92C60 86 30 92 10 104C-30 112 -70 90 -84 40Z', o.hairColor, { 'stroke-width': 6, 'data-hatch': '70 15 0.4', 'data-hatch-color': '#55B7AD', 'data-hatch-opacity': 0.4 }).parentNode, feats.firstChild)
    if (o.extras.includes('sunglasses')) {
      const v = g(feats)
      shape(v, 'M-28 -22L-118 -34L-120 -20L-28 -4Z', INK, { stroke: 'none' })
      shape(v, 'M-38 -38C-10 -46 36 -44 56 -34C58 0 44 34 12 34C-22 34 -42 4 -38 -38Z', '#15191d', { 'stroke-width': 7, 'data-lit': '#12565B 8 7' })
      shape(v, 'M74 -36C94 -46 126 -44 142 -34C144 0 134 32 112 32C86 32 72 2 74 -36Z', '#15191d', { 'stroke-width': 7, 'data-lit': '#12565B 6 6' })
      shape(v, 'M54 -26C60 -32 70 -32 76 -26', null, { 'stroke-width': 8 })
      shape(v, 'M-20 -26L6 -30L-12 6L-26 2Z', '#F1AD43', { stroke: 'none' })
      shape(v, 'M88 -26L104 -30L92 2L82 -2Z', '#F1AD43', { stroke: 'none' })
    }
    if (o.extras.includes('glasses')) shape(feats, 'M-34 -14A40 40 0 1 0 46 -14A40 40 0 1 0 -34 -14ZM70 -14A33 38 0 1 0 136 -14A33 38 0 1 0 70 -14ZM46 -18C54 -26 62 -26 70 -18M-34 -18L-116 -30', null, { 'stroke-width': 5.5 })
    const cap = TOPS[o.hat]
    if (front && front.front) { shape(head, front.front, o.hairColor, { 'stroke-width': 6 }); shape(head, front.shine, null, { stroke: o.shine || '#55B7AD', 'stroke-width': 7 }) }
    if (cap) {
      shape(head, cap.crown, o.hatColor, { 'stroke-width': 8, 'data-shade': `${dark(o.hatColor, 0.5)} -26 10`, 'data-lit': `${pale(o.hatColor, 0.35)} -10 8` })
      shape(head, cap.band, o.accent, { 'stroke-width': 4 })
      if (cap.brim) { shape(head, cap.brim, o.hatColor, { 'stroke-width': 8, 'data-shade': `${INK} 0 -16` }); shape(head, 'M-96 -92C-20 -100 80 -100 136 -78L136 -44C70 -62 -40 -58 -104 -40Z', dark(o.skin, 0.52), { stroke: 'none', opacity: 0.75 }) }
    }
    ink(ctx, [body, behind, neck, head], { light: [-0.72, 0.66] })
    for (const e of eyes) for (const n of ['lid', 'low', 'brow']) e[n].parentNode.appendChild(e[n])

    const taper = (pts, wide) => { const m = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)]; const b = pts[Math.min(pts.length - 1, i + 1)]; const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const w = wide * Math.pow(Math.sin(Math.PI * clamp((i / (pts.length - 1)) * 0.9 + 0.06)), 0.7) * 0.5; return [p, [(-(b[1] - a[1]) / d) * w, ((b[0] - a[0]) / d) * w]] }); return `M${m.map(([p, v]) => P(p[0] + v[0], p[1] + v[1])).join('L')}L${m.reverse().map(([p, v]) => P(p[0] - v[0], p[1] - v[1])).join('L')}Z` }
    const curve = (a, b, c, n = 9) => Array.from({ length: n }, (_, i) => { const t = i / (n - 1); return [0, 1].map((k) => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * b[k] + t * t * c[k]) })
    ctx.onFrame((t) => {
      const breathe = Math.sin(t * 1.9 + (seed % 7))
      const blink = o.extras.includes('sunglasses') ? 1 : (t * 0.23 + (seed % 89) / 89) % 1 > 0.968 ? 0.08 : 1
      root.setAttribute('transform', `translate(${N(o.x + s.lean * 10)} ${N(o.y + s.rise + breathe * 1.6 * o.size)}) scale(${o.size * o.facing} ${o.size})`)
      const r = `translate(${N(s.turn * 10)} ${N(breathe * 0.8)}) rotate(${N(s.tilt + breathe * 0.25)} -10 190)`
      head.setAttribute('transform', r)
      behind.setAttribute('transform', r)
      feats.setAttribute('transform', `translate(${N(s.turn * 16)} ${N(s.lookY * 2)})`)
      eyes.forEach((e, i) => {
        const { cx, hw } = e
        const open = clamp(s.lids, 0.02, 1.2) * blink
        const h = 21 * open * e.k ** 0.4
        const cy = -14
        const d = `M${P(cx - hw, cy + 3)}C${P(cx - hw * 0.5, cy - h * 1.05)} ${P(cx + hw * 0.45, cy - h * 1.05)} ${P(cx + hw, cy + 1)}C${P(cx + hw * 0.4, cy + 12 * Math.min(1, open))} ${P(cx - hw * 0.5, cy + 13 * Math.min(1, open))} ${P(cx - hw, cy + 3)}Z`
        e.white.setAttribute('d', d)
        e.clip.setAttribute('d', d)
        const [ix, iy] = [cx + s.lookX * hw * 0.52 + 2, cy - 3 + s.lookY * 6]
        set(e.iris, { cx: N(ix), cy: N(iy) }); set(e.pupil, { cx: N(ix), cy: N(iy) }); set(e.glint, { cx: N(ix + 4.4), cy: N(iy - 4.6), opacity: open > 0.35 ? 1 : 0 })
        e.socket.setAttribute('d', `M${P(cx - hw - 4, cy - 4)}C${P(cx - hw * 0.4, cy - h - 22)} ${P(cx + hw * 0.5, cy - h - 20)} ${P(cx + hw + 4, cy - 6)}C${P(cx + hw * 0.4, cy - h - 4)} ${P(cx - hw * 0.4, cy - h - 4)} ${P(cx - hw - 4, cy - 4)}Z`)
        e.lid.setAttribute('d', taper(curve([cx - hw - 5, cy + 5], [cx - hw * 0.05, cy - h * 1.62], [cx + hw + 4, cy + 1]), (o.soft ? 10.5 : 8.5) * e.k))
        e.low.setAttribute('d', `M${P(cx - hw * 0.5, cy + 11 * Math.min(1, open) + 1)}Q${P(cx + hw * 0.2, cy + 13 * Math.min(1, open) + 2)} ${P(cx + hw * 0.8, cy + 7 * Math.min(1, open) + 1)}`)
        const worry = clamp(-s.mood) * 9
        const cross = clamp(-s.brow) * 13
        const up = clamp(s.brow) * 19 + (i ? 0 : clamp(s.brow) * 5)
        const y = cy - 38 - up + cross * 0.5
        const [a, b] = i ? [cross - worry, -cross * 0.2] : [-cross * 0.2, cross - worry]
        e.brow.setAttribute('d', taper(curve([cx - hw * 1.12, y + a + (i ? 0 : 9)], [cx, y - 13 + (a + b) / 2], [cx + hw * 1.12, y + b + (i ? 9 : 0)]), (o.soft ? 9 : 14) * e.k))
      })
      const say = s.talk * (ctx.loud ? ctx.loud(t) : 0.35 + 0.65 * Math.abs(Math.sin(t * 9.1 + seed) * 0.6 + Math.sin(t * 14.3) * 0.4))
      const j = clamp(s.jaw + say)
      const [mx, my, mw] = [70, 122, 36 * (1 - j * 0.18)]
      const bow = s.mood * 11
      const top = curve([mx - mw, my - bow * 0.7], [mx + 3, my + bow * 0.9 - j * 4], [mx + mw, my - bow * 0.6])
      mouth.line.setAttribute('d', taper(top, 7.5))
      const low = curve([mx - mw * 0.86, my - bow * 0.5], [mx + 2, my + bow * 0.7 + j * 62], [mx + mw * 0.86, my - bow * 0.45])
      mouth.open.setAttribute('d', j > 0.05 ? `M${top.map((p) => P(...p)).join('L')}L${low.slice().reverse().map((p) => P(...p)).join('L')}Z` : '')
      mouth.teeth.setAttribute('d', j > 0.16 ? `M${top.slice(2, 7).map((p) => P(p[0], p[1] + 1)).join('L')}L${top.slice(2, 7).reverse().map((p) => P(p[0], p[1] + 7 + j * 5)).join('L')}Z` : '')
      const base = my + j * 30 + bow * 0.2
      mouth.lip.setAttribute('d', o.soft ? `M${P(mx - mw, my - bow * 0.6)}Q${P(mx - 8, my - 15)} ${P(mx + 4, my - 9)}Q${P(mx + 16, my - 15)} ${P(mx + mw, my - bow * 0.5)}Q${P(mx + 3, base + 26)} ${P(mx - mw, my - bow * 0.6)}Z` : `M${P(mx - 20, base + 8)}Q${P(mx + 3, base + 24)} ${P(mx + 24, base + 7)}Q${P(mx + 3, base + 13)} ${P(mx - 20, base + 8)}Z`)
      mouth.chin.setAttribute('d', taper(curve([mx - 14, base + 27], [mx + 5, base + 32], [mx + 22, base + 25]), 5))
    })
    const api = {
      state: s, node: root,
      /** lookX, lookY -1 to 1 · lids 0 closed, 1.2 wide · brow -1 angry, 1 raised · mood -1 to 1 · jaw 0 to 1 · tilt degrees · turn -1 to 1 */
      to: (v, { at = 0, dur = 0.35, ease = 'power2.out' } = {}) => { for (const k in v) if (s[k] === undefined) throw new Error(`Unknown portrait value "${k}". Known: ${Object.keys(s).join(', ')}`); ctx.tl.to(s, Object.assign({}, v, { duration: Math.max(0.01, dur), ease }), at); return api },
      /** A suspicious look: the eyes go first, the head follows. */
      glance: (x, { at = 0, dur = 0.9, y = 0 } = {}) => { api.to({ lookX: x, lookY: y }, { at, dur: 0.16 }); return api.to({ turn: x * 0.7, tilt: x * 2.4 }, { at: at + 0.14, dur: Math.min(0.5, dur * 0.5), ease: 'power2.inOut' }) },
      talk: ({ at = 0, dur = 1.5 } = {}) => { api.to({ talk: 1 }, { at, dur: 0.1 }); return api.to({ talk: 0 }, { at: at + dur - 0.1, dur: 0.1 }) }
    }
    return api
  }

  // ---- hands -----------------------------------------------------------------
  // Each hand is drawn around its grip at 0,0. What it holds goes between the fingers and the thumb.
  const HANDS = {
    pinch: {
      back: ['M-24 44C-6 -8 36 -62 82 -88C108 -98 124 -74 108 -52C80 -20 62 22 52 64Z', 'M20 52C50 10 98 -22 132 -32C156 -34 158 -8 140 4C108 22 86 52 72 88Z', 'M52 92C86 56 122 40 152 40C172 44 168 66 152 74C120 84 98 106 82 134Z', 'M58 142C86 116 114 104 140 108C156 114 150 134 136 138C112 144 92 160 72 184Z'],
      palm: 'M-176 372C-182 240 -158 130 -92 70C-60 36 -20 22 22 28C62 36 86 72 82 124C78 200 46 290 20 384Z',
      lines: 'M-20 60C0 90 6 130 -2 170M40 84C46 110 44 140 34 170',
      front: ['M-98 134C-114 70 -92 6 -50 -40C-28 -62 4 -54 0 -22C-6 14 -30 52 -30 98C-34 136 -74 166 -98 134Z'], nail: 'M-36 -36C-24 -50 -8 -44 -10 -26C-16 -14 -32 -18 -36 -36Z',
      cuff: 'M-202 352L44 372L38 440L-212 418Z', sleeve: 'M-232 404L62 430L120 1100L-330 1100Z'
    },
    reach: {
      back: ['M-120 60C-70 90 -20 120 42 138C66 146 60 170 34 168C-30 160 -100 132 -150 92Z'],
      palm: 'M-300 -70C-190 -92 -80 -98 -20 -76C22 -60 38 -22 32 22C26 64 -20 90 -82 92C-160 94 -230 92 -306 84Z',
      lines: 'M-10 -58C0 -52 6 -44 8 -34M22 -22C28 -14 30 -4 28 6M20 14C24 24 22 34 14 42',
      front: ['M-4 -72C60 -88 130 -90 192 -70C218 -58 212 -34 186 -34C130 -38 70 -34 16 -26Z', 'M16 -34C90 -44 162 -42 226 -20C250 -8 242 16 216 14C150 8 90 10 22 12Z', 'M22 8C90 8 152 16 208 38C228 48 218 68 196 66C140 56 80 50 14 50Z', 'M6 46C60 46 112 56 154 76C170 86 160 102 142 100C96 92 50 86 -14 84Z'], nail: 'M196 -60C210 -56 210 -42 196 -40',
      cuff: 'M-372 -82L-288 -92L-290 92L-376 86Z', sleeve: 'M-900 -170L-356 -100L-362 104L-900 190Z'
    }
  }
  /** A hand close up. Returns `grip`, a group between fingers and thumb for the thing it holds. */
  function hand(ctx, parent, kind, opt = {}) {
    const h = HANDS[kind]
    if (!h) throw new Error(`Unknown hand "${kind}". Known: ${Object.keys(HANDS).join(', ')}`)
    const o = Object.assign({ x: 540, y: 1200, size: 1, turn: 0, facing: 1, skin: '#e9b98c', sleeve: '#1f4a50', cuff: '#ffeac2', name: null }, DATA.cast[opt.of] ? { skin: DATA.cast[opt.of].skin || '#e9b98c', sleeve: DATA.cast[opt.of].shirt || '#1f4a50', cuff: DATA.cast[opt.of].under || '#ffeac2' } : {}, opt)
    const host = typeof parent === 'string' ? ctx.$(parent) : parent
    const outer = svg('g', o.name ? { 'data-ov': o.name } : {}, host)
    const move = svg('g', o.name ? { 'data-el': o.name } : {}, outer)
    const root = svg('g', { transform: `translate(${o.x} ${o.y}) rotate(${o.turn}) scale(${o.size * o.facing} ${o.size})` }, move)
    const dark = (c, t) => css(mix(c, '#2a1230', t))
    const back = svg('g', {}, root)
    const grip = svg('g', {}, root)
    const front = svg('g', {}, root)
    const S = { 'stroke-width': 6.5, 'data-shade': `${dark(o.skin, 0.34)} 9 11`, 'data-lit': `${css(mix(o.skin, '#ffeac2', 0.55))} 7 6` }
    const p = (into, d, fill, more) => svg('path', Object.assign({ d, fill }, more), into)
    for (const d of h.back) p(back, d, o.skin, S)
    const under = kind === 'pinch' ? back : front
    if (o.sleeve !== 'none') p(under, h.sleeve, o.sleeve, { 'stroke-width': 9, 'data-shade': `${dark(o.sleeve, 0.55)} 34 0`, 'data-dots': '18 0 0.3' })
    if (o.sleeve !== 'none' && o.cuff !== 'none') p(under, h.cuff, o.cuff, { 'stroke-width': 6, 'data-shade': `${dark(o.cuff, 0.3)} 20 0` })
    if (kind === 'pinch') { p(back, h.palm, o.skin, { ...S, 'data-hatch': '64 17 0.7' }); p(back, h.lines, 'none', { 'stroke-width': 4 }) } else { p(front, h.palm, o.skin, S) }
    for (const d of h.front) p(front, d, o.skin, S)
    if (kind !== 'pinch') p(front, h.lines, 'none', { 'stroke-width': 4 })
    p(front, h.nail, css(mix(o.skin, '#ffeac2', 0.6)), { 'stroke-width': 3 })
    ink(ctx, [back, front])
    return { node: move, grip, front, back }
  }

  // ---- full figures ------------------------------------------------------------
  // The same skeleton, poses and walk as every other figure, with adult proportions and printed-comic drawing.
  const HEADS = {
    none: '', bald: '',
    short: 'M-1 .1C-1.24 -.8 -.8 -1.36 .02 -1.36C.8 -1.36 1.16 -.86 1 -.4C.84 -.66 .6 -.76 .3 -.78C.1 -.6 -.3 -.5 -.6 -.56C-.7 -.3 -.72 0 -.74 .26Z',
    slick: 'M-1 .2C-1.24 -.7 -.9 -1.3 0 -1.34C.7 -1.34 1.1 -.96 1 -.46C.8 -.76 .5 -.86 .2 -.84C-.2 -.8 -.5 -.6 -.62 -.4C-.7 -.2 -.7 .1 -.76 .3Z',
    bob: 'M-1.14 .9C-1.5 -.6 -1 -1.4 0 -1.4C.9 -1.4 1.2 -.8 1.02 -.3C.8 -.66 .5 -.86 .24 -.9C0 -.6 -.4 -.44 -.62 -.42C-.7 .1 -.6 .6 -.5 .96C-.7 1.1 -1 1.1 -1.14 .9Z',
    long: 'M-1.2 2.1C-1.66 .2 -1.3 -1.42 0 -1.42C.9 -1.4 1.2 -.8 1.02 -.3C.8 -.66 .5 -.86 .24 -.9C0 -.6 -.4 -.44 -.62 -.42C-.76 .5 -.6 1.4 -.4 2C-.7 2.3 -1 2.3 -1.2 2.1Z',
    bun: 'M-1 .1C-1.2 -.8 -.8 -1.32 0 -1.34C.8 -1.34 1.1 -.86 1 -.46C.7 -.76 .4 -.86 .1 -.86C-.2 -.7 -.6 -.5 -.7 -.3C-.72 -.1 -.72 .1 -.76 .24ZM-.86 -.9C-1.1 -1.7 -1.9 -1.5 -1.7 -.86C-1.5 -.4 -1 -.5 -.86 -.9Z',
    curly: 'M-1.04 .3C-1.5 .1 -1.5 -.5 -1.2 -.7C-1.4 -1.2 -.8 -1.6 -.5 -1.4C-.2 -1.76 .4 -1.7 .6 -1.36C1.1 -1.4 1.36 -.8 1.02 -.4C.8 -.6 .7 -.8 .4 -.8C.1 -.6 -.3 -.5 -.6 -.56C-.7 -.2 -.6 .2 -1.04 .3Z'
  }
  const CAPS = {
    none: '', fedora: 'M-1.7 -.5C-1.2 -.9 -1 -.86 -.96 -.9C-1.06 -1.7 -.8 -2.1 -.4 -2.06C-.1 -1.9 .2 -1.9 .44 -2.06C.9 -2.06 1.1 -1.6 1 -.9C1.3 -.86 1.7 -.7 2 -.34C1.3 -.6 .6 -.62 0 -.62C-.7 -.62 -1.2 -.6 -1.7 -.5Z',
    cap: 'M-1.04 -.5C-1.16 -1.4 -.6 -1.64 .1 -1.62C.9 -1.6 1.2 -1.1 1.06 -.66C1.4 -.6 1.6 -.46 1.66 -.3C1.3 -.36 .8 -.42 .3 -.46C-.2 -.5 -.6 -.5 -1.04 -.5Z',
    beanie: 'M-1.06 -.36C-1.2 -1.4 -.6 -1.66 .06 -1.64C.8 -1.62 1.2 -1.2 1.04 -.44C.4 -.6 -.5 -.56 -1.06 -.36Z'
  }
  const scaled = (s, r) => s.replace(/-?\d*\.?\d+/g, (v) => N(parseFloat(v) * r))
  function skin(o, g, H, seed) {
    const w = (o.stroke = o.stroke || Math.max(3.4, H * 0.0072))
    const R = H * (COMIC.build[o.build] || COMIC.build.adult).head
    const root = svg('g', {}, g)
    const line = { stroke: INK, 'stroke-width': N(w), 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }
    const dark = (c, t = 0.55) => css(mix(c, INK, t))
    const pale = (c, t = 0.3) => css(mix(c, '#ffeac2', t))
    const farBack = svg('g', {}, root)
    // A limb: contour, colour, and a solid black shadow along the side away from the light.
    const limb = (c, far) => ({ a: svg('path', { fill: far ? dark(c, 0.42) : css(c), ...line }, root), b: svg('path', { fill: far ? INK : dark(c, 0.72) }, root), c: far ? null : svg('path', { fill: 'none', stroke: pale(c), 'stroke-width': N(w * 1.1), 'stroke-linecap': 'round' }, root) })
    const bit = (fill, width = w) => svg('path', { fill, ...line, 'stroke-width': N(width) }, root)
    const armL = limb(o.sleeve || o.shirt, true)
    const palmL = bit(dark(o.skin, 0.36), w * 0.8)
    const legL = limb(o.trousers, true)
    const shoeL = bit(INK)
    const legR = limb(o.trousers)
    const shoeR = bit(css(o.shoes))
    const neck = bit(dark(o.skin, 0.3), w * 0.8)
    const torso = bit(css(o.shirt))
    const id = `cm${++serial}`
    const clip = svg('path', {}, svg('clipPath', { id }, root))
    const on = svg('g', { 'clip-path': `url(#${id})` }, root)
    const shade = svg('path', { fill: dark(o.shirt, 0.72) }, on)
    const rim = svg('path', { fill: 'none', stroke: pale(o.shirt), 'stroke-width': N(w * 2.6) }, on)
    const vee = svg('path', { fill: css(o.under), stroke: INK, 'stroke-width': N(w * 0.6) }, on)
    const tie = svg('path', { fill: css(o.accent) }, on)
    const seam = svg('path', { fill: 'none', stroke: INK, 'stroke-width': N(w * 0.7), 'stroke-linecap': 'round' }, on)
    const pack = o.extras.includes('backpack') ? bit(css(o.accent)) : null
    const headG = svg('g', {}, root)
    const h = (d, fill, extra) => svg('path', { d: scaled(d, R), fill, ...line, 'stroke-width': N(w * 0.9), ...extra }, headG)
    h('M-.78 -.9C-.84 -.2 -.82 .3 -.7 .66C-.5 1 -.1 1.26 .26 1.34C.56 1.36 .78 1.2 .84 .96C.9 .7 .92 .6 .94 .44L1.12 .3C1.06 .1 .96 -.1 .94 -.3C.96 -.8 .7 -1.2 .1 -1.24C-.4 -1.26 -.74 -1.1 -.78 -.9Z', css(o.skin))
    h('M-.78 -.9C-.4 -.7 -.4 -.2 -.44 .1C-.5 .4 -.26 .7 -.2 1C-.5 .9 -.66 .7 -.72 .5C-.82 .2 -.84 -.4 -.78 -.9Z', dark(o.skin, 0.4), { stroke: 'none' })
    let brows = null
    if (o.extras.includes('sunglasses')) h('M-.7 -.34L.12 -.3L.14 .02C.2 .12 .5 .12 .56 -.02L.62 -.18L.98 -.18L.98 -.34L.1 -.42L-.7 -.46Z', INK, { 'stroke-width': N(w * 0.4) })
    else { brows = h('', 'none', { 'stroke-width': N(w * 0.95) }); h(o.build === 'child' ? 'M.26 -.2v.22M.78 -.2v.2' : 'M.24 -.16v.14M.8 -.16v.12', 'none', { 'stroke-width': N(w * (o.build === 'child' ? 1.5 : 1.15)) }) }
    const mouth = h('M.3 .72C.5 .78 .66 .76 .8 .7', 'none', { 'stroke-width': N(w * 0.8) })
    if (o.extras.includes('moustache')) h('M.16 .56C.4 .34 .8 .36 .96 .56C.7 .56 .4 .6 .16 .56Z', css(o.hairColor), { stroke: 'none' })
    if (o.extras.includes('beard')) h('M-.7 .3C-.7 1 -.2 1.6 .3 1.6C.8 1.56 .96 1 .9 .6C.6 .5 .3 .6 0 .6C-.3 .6 -.5 .4 -.7 .3Z', css(o.hairColor))
    if (HEADS[o.hair] === undefined) throw new Error(`Unknown hair "${o.hair}". Known: ${Object.keys(HEADS).join(', ')}`)
    if (CAPS[o.hat] === undefined) throw new Error(`Unknown hat "${o.hat}". Known: ${Object.keys(CAPS).join(', ')}`)
    if (HEADS[o.hair]) h(HEADS[o.hair], css(o.hairColor))
    if (HEADS[o.hair] && o.hat === 'none') h('M-.6 -1C-.3 -1.2 .1 -1.24 .4 -1.16', 'none', { stroke: '#55B7AD', 'stroke-width': N(w * 0.9) })
    if (CAPS[o.hat]) h(CAPS[o.hat], css(o.hatColor))
    const scarf = o.extras.includes('scarf') ? bit(css(o.accent)) : null
    const front = svg('g', {}, root)
    const armR = limb(o.sleeve || o.shirt)
    const palmR = bit(css(o.skin), w * 0.8)
    const long = { coat: 0.2, dress: 0.2, suit: 0.055, uniform: 0.06, shirt: 0.02 }[o.outfit === 'none' ? 'shirt' : o.outfit]
    if (long === undefined) throw new Error(`Unknown outfit "${o.outfit}". Known: suit, coat, uniform, shirt, dress`)
    const formal = o.outfit === 'suit' || o.outfit === 'coat' || o.outfit === 'uniform'

    /** Outline of a bent limb with a width at each joint. Returns the whole and the strip in shadow. */
    const tube = (a, b, c, [wa, wb, wc]) => {
      const n = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [-(q[1] - p[1]) / l, (q[0] - p[0]) / l] }
      const [n1, n2] = [n(a, b), n(b, c)]
      const m = [(n1[0] + n2[0]) / 2, (n1[1] + n2[1]) / 2]
      const ml = Math.hypot(...m) || 1
      const nb = [m[0] / ml, m[1] / ml]
      const o_ = (p, v, k) => [p[0] + v[0] * k, p[1] + v[1] * k]
      const side = (k) => [o_(a, n1, wa * k), o_(b, nb, wb * k), o_(c, n2, wc * k)]
      const run = (s) => { const mid = [2 * s[1][0] - (s[0][0] + s[2][0]) / 2, 2 * s[1][1] - (s[0][1] + s[2][1]) / 2]; return [lerp(s[1][0], mid[0], 0.42), lerp(s[1][1], mid[1], 0.42)] }
      const [l, r] = [side(1), side(-1)]
      const sh = l[1][0] < r[1][0] ? 1 : -1
      const [e, i] = [side(sh), side(sh * 0.18)]
      const hi = side(-sh * 0.62)
      return { all: `M${P(...l[0])}Q${P(...run(l))} ${P(...l[2])}L${P(...r[2])}Q${P(...run(r))} ${P(...r[0])}Z`, dark: `M${P(...e[0])}Q${P(...run(e))} ${P(...e[2])}L${P(...i[2])}Q${P(...run(i))} ${P(...i[0])}Z`, light: `M${P(lerp(hi[0][0], hi[1][0], 0.2), lerp(hi[0][1], hi[1][1], 0.2))}Q${P(...run(hi))} ${P(lerp(hi[1][0], hi[2][0], 0.7), lerp(hi[1][1], hi[2][1], 0.7))}` }
    }
    const put = (n, t) => { n.a.setAttribute('d', t.all); n.b.setAttribute('d', t.dark); if (n.c) n.c.setAttribute('d', t.light) }
    function draw(j) {
      const { t, s, f, hip, sh, lean, sq, w: moving } = j
      const [LA, LB, LC] = [H * 0.043 * o.girth, H * 0.032 * o.girth, H * 0.026]
      const [AA, AB, AC] = [H * 0.032 * o.girth, H * 0.024 * o.girth, H * 0.019]
      put(legL, tube(j.hipL, j.kneeL, j.footL, [LA, LB, LC]))
      put(legR, tube(j.hipR, j.kneeR, j.footR, [LA, LB, LC]))
      const shoe = (n, p, bend) => { const u = clamp(bend / 110, 0, 0.8); const l = H * 0.07 * (1 - u * 0.4); const k = H * 0.026; const y = p[1] + u * k; n.setAttribute('d', `M${P(p[0] - f * l * 0.32, y - k)}C${P(p[0] + f * l * 0.1, y - k * 1.3)} ${P(p[0] + f * l * 0.4, y - k * 0.8)} ${P(p[0] + f * l * 0.7, y - k * 0.2 + u * k)}C${P(p[0] + f * l, y + u * k)} ${P(p[0] + f * l, y + k * 0.6 + u * k)} ${P(p[0] + f * l * 0.94, y + k * 0.62 + u * k)}L${P(p[0] - f * l * 0.36, y + k * 0.62)}Z`) }
      shoe(shoeL, j.footL, j.bendL); shoe(shoeR, j.footR, j.bendR)
      const at = (x, y) => { const a = lean * f * RAD; const [px, py] = [x * f * lerp(0.7, 1, sq), y]; return [hip[0] + px * Math.cos(a) - py * Math.sin(a), hip[1] + px * Math.sin(a) + py * Math.cos(a)] }
      const T = j.T
      const [sW, wW, hW] = [H * 0.094 * o.girth, H * 0.066 * o.girth, H * (0.07 + (long > 0.1 ? 0.03 : 0)) * o.girth]
      const y1 = H * long
      const sway = Math.sin(t * 1.7 + seed) * H * 0.003 - moving * H * 0.02 * (long > 0.1 ? 1 : 0.2)
      const Q = (...p) => P(...at(...p))
      const d = `M${Q(-H * 0.03, -T * 1.02)}C${Q(-sW * 0.7, -T)} ${Q(-sW, -T * 0.96)} ${Q(-sW * 1.02, -T * 0.8)}C${Q(-sW, -T * 0.5)} ${Q(-wW, -T * 0.4)} ${Q(-wW, -T * 0.28)}C${Q(-hW, 0)} ${Q(-hW + sway, y1 * 0.6)} ${Q(-hW + sway, y1)}L${Q(hW + sway * 0.4, y1)}C${Q(hW, y1 * 0.4)} ${Q(wW, 0)} ${Q(wW * 1.02, -T * 0.28)}C${Q(wW * 1.1, -T * 0.4)} ${Q(sW * 0.96, -T * 0.5)} ${Q(sW * 0.94, -T * 0.8)}C${Q(sW * 0.9, -T * 0.98)} ${Q(sW * 0.5, -T)} ${Q(H * 0.03, -T * 1.02)}Z`
      torso.setAttribute('d', d)
      clip.setAttribute('d', d)
      shade.setAttribute('d', `M${Q(-H * 0.2, -T * 1.1)}L${Q(-sW * 0.5, -T * 1.05)}C${Q(-sW * 0.1, -T * 0.6)} ${Q(-wW * 0.5, -T * 0.3)} ${Q(-hW * 0.2, y1 * 1.2)}L${Q(-H * 0.2, y1 * 1.2)}Z`)
      rim.setAttribute('d', `M${Q(sW * 0.86, -T * 0.84)}C${Q(sW * 0.86, -T * 0.5)} ${Q(wW * 0.94, -T * 0.34)} ${Q(wW * 0.92, -T * 0.2)}`)
      vee.setAttribute('d', formal ? `M${Q(H * 0.002, -T * 1.06)}L${Q(H * 0.036, -T * 0.5)}L${Q(H * 0.056, -T * 1.02)}Z` : '')
      tie.setAttribute('d', formal ? `M${Q(H * 0.022, -T)}L${Q(H * 0.036, -T)}L${Q(H * 0.042, -T * 0.6)}L${Q(H * 0.034, -T * 0.5)}L${Q(H * 0.024, -T * 0.62)}Z` : '')
      seam.setAttribute('d', formal ? `M${Q(H * 0.036, -T * 0.5)}L${Q(H * 0.03, y1)}M${Q(0, -T * 1.02)}L${Q(-H * 0.02, -T * 0.8)}L${Q(H * 0.036, -T * 0.5)}M${Q(H * 0.056, -T)}L${Q(H * 0.07, -T * 0.82)}L${Q(H * 0.036, -T * 0.5)}` : `M${Q(-wW * 0.2, -T * 0.3)}L${Q(wW * 0.2, -T * 0.24)}`)
      const hu = [f * Math.sin(j.ha), -Math.cos(j.ha)]
      const nn = [hu[1], -hu[0]]
      const [n0, n1] = [j.neck, [j.hc[0] - hu[0] * R * 0.4, j.hc[1] - hu[1] * R * 0.4]]
      neck.setAttribute('d', `M${P(n0[0] + nn[0] * R * 0.62, n0[1] + nn[1] * R * 0.62 + H * 0.012)}L${P(n1[0] + nn[0] * R * 0.5, n1[1] + nn[1] * R * 0.5)}L${P(n1[0] - nn[0] * R * 0.5, n1[1] - nn[1] * R * 0.5)}L${P(n0[0] - nn[0] * R * 0.62, n0[1] - nn[1] * R * 0.62 + H * 0.012)}Z`)
      headG.setAttribute('transform', `translate(${P(...j.hc)}) rotate(${N((j.ha / RAD) * f)}) scale(${f} 1)`)
      const m = s.mood * 0.12
      if (brows) { const u = 0.38 + clamp(s.mood) * 0.12 + s.brow * 0.12; const c = clamp(-s.mood) * 0.1 - clamp(-s.brow) * 0.14; brows.setAttribute('d', scaled(`M.06 ${(-u + 0.02).toFixed(2)}C.2 ${(-u - 0.13).toFixed(2)} .4 ${(-u - 0.13).toFixed(2)} .52 ${(-u - c).toFixed(2)}M.7 ${(-u - c * 0.6).toFixed(2)}C.8 ${(-u - 0.1).toFixed(2)} .9 ${(-u - 0.08).toFixed(2)} .96 ${(-u + 0.02).toFixed(2)}`, R)) }
      mouth.setAttribute('d', scaled(`M.3 ${(0.72 - m).toFixed(2)}C.5 ${(0.76 + m).toFixed(2)} .66 ${(0.76 + m).toFixed(2)} .8 ${(0.7 - m).toFixed(2)}`, R))
      if (pack) pack.setAttribute('d', `M${Q(-sW * 0.6, -T * 0.96)}C${Q(-sW * 2.1, -T * 0.98)} ${Q(-sW * 2.2, -T * 0.3)} ${Q(-wW * 0.9, -T * 0.14)}Z`)
      if (scarf) scarf.setAttribute('d', `M${Q(-H * 0.05, -T * 1.03)}C${Q(0, -T * 0.94)} ${Q(H * 0.05, -T * 0.96)} ${Q(H * 0.062, -T * 1.05)}L${Q(H * 0.056, -T * 1.13)}C${Q(0, -T * 1.06)} ${Q(-H * 0.03, -T * 1.08)} ${Q(-H * 0.05, -T * 1.12)}Z`)
      const from = (k) => { const p = at(k * sW * 0.66, -T * 0.86); return p }
      put(armL, tube(from(0.9), j.eL, j.hL, [AA, AB, AC]))
      put(armR, tube(from(-0.7), j.eR, j.hR, [AA * 1.08, AB, AC]))
      const palm = (n, p, e) => { const l = Math.hypot(p[0] - e[0], p[1] - e[1]) || 1; const [ux, uy] = [(p[0] - e[0]) / l, (p[1] - e[1]) / l]; const k = H * 0.021; n.setAttribute('d', `M${P(p[0] - uy * k, p[1] + ux * k)}C${P(p[0] - uy * k + ux * k * 2, p[1] + ux * k + uy * k * 2)} ${P(p[0] + uy * k * 0.6 + ux * k * 2.4, p[1] - ux * k * 0.6 + uy * k * 2.4)} ${P(p[0] + uy * k, p[1] - ux * k)}Z`) }
      palm(palmL, j.hL, j.eL); palm(palmR, j.hR, j.eR)
    }
    return { front, farBack, over: svg('g', {}, root), draw, recolor: (c) => torso.setAttribute('fill', css(c || o.shirt)) }
  }
  const COMIC = {
    build: {
      adult: { head: 0.066, neck: 0.012, torso: 0.3, arm: [0.158, 0.15], leg: [0.238, 0.238], stoop: 0 },
      child: { head: 0.092, neck: 0.006, torso: 0.28, arm: [0.14, 0.13], leg: [0.2, 0.2], stoop: 0 },
      elder: { head: 0.067, neck: 0.01, torso: 0.29, arm: [0.156, 0.148], leg: [0.225, 0.225], stoop: 12 }
    },
    poses: RM.looks.toon.poses, dress: {}, hips: 0.026, sole: 0.018,
    defaults: { height: 900, stroke: null, skin: '#e9b98c', shirt: '#1f4a50', trousers: '#23323c', shoes: '#241a1a', under: '#ffeac2', accent: '#171514', hairColor: '#1d1a1c', hatColor: '#3b2a2a', hat: 'none', hair: 'short', outfit: 'suit', girth: 1, sleeve: null },
    skin, extend: RM.looks.toon.extend
  }
  RM.looks.comic = COMIC
  RM.extras.push((ctx) => {
    ctx.scrapbook = (opt) => scrapbook(ctx, opt)
    ctx.ink = (q, opt) => ink(ctx, q, opt)
    ctx.portrait = (parent, who, opt) => bust(ctx, parent, who, opt)
    ctx.hand = (parent, kind, opt) => hand(ctx, parent, kind, opt)
  })
  RM.scrap = { hands: Object.keys(HANDS), hair: Object.keys(HAIRS), hats: Object.keys(TOPS), stopAt }
})()
