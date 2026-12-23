/*
 * Frame Studio world: a small cartoon set with real depth.
 * Ground, sky, buildings and trees are solid shapes seen through a moving camera and drawn with an
 * ink line. People, animals and props are flat cut-outs that stand in it. No graphics card needed,
 * and any frame can be drawn on its own.
 *
 * size-exception: one closure. Every part of the set shares its camera, light and draw list, and scenes load this as a
 * plain script without modules, so splitting it would mean passing that state between files.
 */
;(function () {
  'use strict'
  const RM = window.RM
  const { svg } = RM
  const { lerp, clamp, smooth, jit, mulberry, hash } = RM.util
  const { rgb, mix, css, INK } = RM.toon
  const DATA = window.RM_DATA
  const RAD = Math.PI / 180
  const INK3 = rgb(INK)

  // ---- light ---------------------------------------------------------------
  // tint multiplies every colour, shade is what unlit sides lean toward, shadow falls on the ground.
  const TIMES = {
    day: { sky: ['#3c8fe8', '#7dbbf5', '#d8ebfd'], tint: [1, 1, 1], shade: '#27407e', deep: 0.4, shadow: '#1f3f6e', dim: 0.5, haze: '#cfe4f8', cloud: ['#ffffff', '#c9d2ef'], sun: [0.95, 0.42], ground: 1, disc: null },
    morning: { sky: ['#7db7ea', '#c4def2', '#fdeec9'], tint: [1, 0.985, 0.93], shade: '#4a4a8e', deep: 0.36, shadow: '#3c4c8e', dim: 0.42, haze: '#f4ecd6', cloud: ['#fffaf0', '#d9d3ea'], sun: [1.7, 0.6], ground: 1, disc: { x: -0.24, y: 0.1, r: 0.05, color: '#fff3c4', glow: '#ffe9a8' } },
    sunset: { sky: ['#9d5f86', '#e07f82', '#f9a56c', '#ffd98a'], tint: [1, 0.86, 0.72], shade: '#43307e', deep: 0.5, shadow: '#1d2f86', dim: 0.6, haze: '#fbb878', cloud: ['#ffe2ae', '#c887a6'], sun: [2.6, -0.7], ground: 0.62, disc: { x: 0.1, y: 0.02, r: 0.075, color: '#fff0bd', glow: '#ffcf6e' } },
    golden: { sky: ['#f7a94c', '#fdc873', '#ffe5ae'], tint: [1, 0.88, 0.68], shade: '#3d3a94', deep: 0.52, shadow: '#2c3bb0', dim: 0.58, haze: '#ffd896', cloud: ['#fff0cc', '#e6ac86'], sun: [1.5, 0.75], ground: 0.95, disc: null },
    grey: { sky: ['#8794a3', '#aeb8c2', '#d5dade'], tint: [0.88, 0.92, 0.95], shade: '#3a4660', deep: 0.38, shadow: '#2b3a4c', dim: 0.32, haze: '#c5ced6', cloud: ['#dfe4e8', '#a3aebb'], sun: [0.5, 0.3], ground: 0.8, disc: null, grade: 'saturate(.82) brightness(.95)' },
    night: { sky: ['#0b1236', '#1c2f6d', '#4b62ad'], tint: [0.46, 0.55, 0.9], shade: '#0a1036', deep: 0.5, shadow: '#070b28', dim: 0.55, haze: '#3a4f96', cloud: ['#5c70b6', '#2c3b7c'], sun: [1.3, 0.5], ground: 0.72, disc: { x: 0.26, y: 0.66, r: 0.052, color: '#fdf6d8', glow: '#8fa4ea' }, stars: true, lit: true, grade: 'brightness(.74) saturate(.82)' }
  }
  const GROUND = {
    grass: { base: '#5fb013', near: '#4f9d0c', far: '#7fbf4a', marks: ['#3f860a', '#74c51f', '#d8d94a'] },
    meadow: { base: '#7cb53a', near: '#68a42c', far: '#a5cb74', marks: ['#4f8a1e', '#a4d05c', '#f3e36a'] },
    dry: { base: '#c8a951', near: '#b7963c', far: '#dcc583', marks: ['#a08028', '#dcc06a', '#8c9a3c'] },
    sand: { base: '#e6d3a1', near: '#d9c288', far: '#f0e3c2', marks: ['#c2a868', '#f3e7c6', '#b0935a'] },
    dirt: { base: '#a87b4d', near: '#96693d', far: '#bf9a70', marks: ['#83582f', '#bf9566', '#6e4826'] },
    snow: { base: '#eef4fb', near: '#dfe9f6', far: '#f8fbff', marks: ['#c5d5ea', '#ffffff', '#b4c6e0'] },
    concrete: { base: '#ddd6c4', near: '#cec6b2', far: '#e6e1d4', marks: ['#b9b09a', '#e9e4d6', '#a79e88'] },
    cobble: { base: '#8c5a2a', near: '#7d4d20', far: '#d19a52', stone: ['#e0a04a', '#d8933c', '#eab15e'] },
    stone: { base: '#8f8b86', near: '#7d7974', far: '#b9b5ad', stone: ['#c4bfb5', '#b6b1a7', '#d0cbc0'] },
    tile: { base: '#9aa3ad', near: '#8a949f', far: '#c7ced4', stone: ['#e6e9ea', '#dbe0e3', '#eef0f0'] },
    wood: { base: '#b9793f', near: '#a86a34', far: '#cb925c', marks: ['#7d4a20', '#d39a62', '#8f5727'] },
    carpet: { base: '#7a3b52', near: '#6b3046', far: '#8f5068', marks: ['#5b2539', '#96566f', '#5b2539'] },
    road: { base: '#5c5f69', near: '#4f525c', far: '#7b7e88', marks: ['#474a53', '#6d707a', '#41444d'] },
    water: { base: '#1d7fd0', near: '#1796d4', far: '#2f6fd2', marks: ['#bfe8ff', '#7cc6f2', '#0f63b4'] },
    ice: { base: '#cfe8f4', near: '#bfdff0', far: '#e2f2f9', marks: ['#ffffff', '#9cc7de', '#ffffff'] },
    lava: { base: '#e0461c', near: '#c93512', far: '#f07a2c', marks: ['#ffd84a', '#ffab3a', '#8c1c0c'] },
    space: { base: '#8d8796', near: '#7b7585', far: '#a49fae', marks: ['#665f72', '#b5b0be', '#665f72'] }
  }

  // ---- camera --------------------------------------------------------------
  const NEAR = 0.12
  class View {
    constructor(W, H) { this.W = W; this.H = H }
    aim(c, sx, sy) {
      const { W, H } = this
      this.p = [c.x, Math.max(0.03, c.y), c.z]
      let d = [c.lx - c.x, c.ly - this.p[1], c.lz - c.z]
      const l = Math.hypot(...d) || 1
      d = d.map((v) => v / l)
      d = [d[0] + sx, d[1] + sy, d[2]]
      const m = Math.hypot(...d)
      this.f = d.map((v) => v / m)
      this.reach = l
      const [fx, fy, fz] = this.f
      const h = Math.hypot(fx, fz) || 1e-4
      this.r = [fz / h, 0, -fx / h]
      this.u = [fy * -fx / h, h, fy * -fz / h]
      this.k = H / 2 / Math.tan((c.fov * RAD) / 2)
      // Where the ground meets the sky.
      this.horizon = H / 2 + (this.k * fy) / h
      this.cx = W / 2
      this.cy = H / 2
    }
    /** World point to camera space: right, up, depth. */
    cam(x, y, z) {
      const a = x - this.p[0]
      const b = y - this.p[1]
      const c = z - this.p[2]
      return [a * this.r[0] + c * this.r[2], a * this.u[0] + b * this.u[1] + c * this.u[2], a * this.f[0] + b * this.f[1] + c * this.f[2]]
    }
    at(q) { return [this.cx + (this.k * q[0]) / q[2], this.cy - (this.k * q[1]) / q[2]] }
    /** World point to the frame: x, y, and how many px one metre takes there. */
    see(x, y, z) { const q = this.cam(x, y, z); if (q[2] < NEAR) return null; const s = this.at(q); return [s[0], s[1], this.k / q[2], q[2]] }
    /** Adds a flat shape to the path, cut to what the camera can see plus a margin. */
    trace(g, pts, open) {
      let q = pts.map((p) => this.cam(p[0], p[1], p[2]))
      const mx = (this.W / this.k) * 0.9
      const my = (this.H / this.k) * 0.9
      const planes = [(p) => p[2] - NEAR, (p) => p[0] + mx * p[2], (p) => mx * p[2] - p[0], (p) => p[1] + my * p[2], (p) => my * p[2] - p[1]]
      const cut = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
      if (open) {
        let any = false
        for (let i = 0; i + 1 < q.length; i++) {
          let [a, b] = [q[i], q[i + 1]]
          let whole = true
          for (const f of planes) {
            const [u, v] = [f(a), f(b)]
            if (u < 0 && v < 0) { whole = null; break }
            if (u < 0) { a = cut(a, b, u / (u - v)); whole = false } else if (v < 0) { b = cut(a, b, u / (u - v)); whole = false }
          }
          if (whole === null) { any = any && false; continue }
          const [m, n] = [this.at(a), this.at(b)]
          if (!any || !whole) g.moveTo(m[0], m[1])
          g.lineTo(n[0], n[1])
          any = whole
        }
        return true
      }
      for (const f of planes) {
        if (q.every((p) => f(p) >= 0)) continue
        const out = []
        for (let i = 0; i < q.length; i++) {
          const [a, b] = [q[i], q[(i + 1) % q.length]]
          const [u, v] = [f(a), f(b)]
          if (u >= 0) out.push(a)
          if (u >= 0 !== v >= 0) out.push(cut(a, b, u / (u - v)))
        }
        q = out
        if (q.length < 3) return false
      }
      q.forEach((p, i) => { const s = this.at(p); if (i) g.lineTo(s[0], s[1]); else g.moveTo(s[0], s[1]) })
      g.closePath()
      return true
    }
    /** Ink width for something this far away. */
    ink(depth, heavy = 1) { return clamp((this.k / Math.max(0.3, depth)) * 0.0085 * heavy, 0.9, 7 * heavy) }
  }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

  function makeWorld(ctx, opt) {
    const { W, H, tl } = ctx
    const o = Object.assign({ time: 'day', ground: 'grass', clouds: null, hills: null, blur: 0.35, vignette: 0.42, drift: 1, seed: ctx.id, sunFrom: 'left' }, opt)
    const L = Object.assign({}, TIMES[o.time] || bad('time', o.time, TIMES), o.light || {})
    const G = o.ground === 'none' ? null : GROUND[o.ground] || (/^#|rgb/.test(o.ground) ? { base: o.ground, near: css(mix(o.ground, '#000000', 0.1)), far: css(mix(o.ground, L.haze, 0.3)) } : bad('ground', o.ground, GROUND))
    const seed = hash(o.seed)
    const cam0 = o.camera || {}
    const from = cam0.from || [0, 1.5, -6]
    const look = cam0.look || [0, 1.1, 0]
    const cam = { x: from[0], y: from[1], z: from[2], lx: look[0], ly: look[1], lz: look[2], fov: cam0.fov || 40, focus: cam0.focus || 0, shake: 0 }
    const sx = L.sun[0] * (o.sunFrom === 'right' ? -1 : 1)
    const sz = L.sun[1]
    const sunL = Math.hypot(sx, 1, sz)
    const toSun = [-sx / sunL, 1 / sunL, -sz / sunL]
    const V = new View(W, H)
    // While you watch, the set is drawn for the size of the window. Exports are drawn in full.
    const sc = (DATA.quality || 1) * (/[?&]export\b/.test(location.search) ? 1 : 0.7)
    const frameEl = ctx.$('.frame') || ctx.host.firstElementChild
    const stage = document.createElement('div')
    stage.style.cssText = 'position:absolute;inset:0;overflow:hidden;isolation:isolate'
    frameEl.insertBefore(stage, frameEl.firstChild)
    const layer = (z) => {
      const c = document.createElement('canvas')
      c.width = Math.round(W * sc)
      c.height = Math.round(H * sc)
      c.style.cssText = `position:absolute;inset:0;width:100%;height:100%;z-index:${z}`
      return c
    }
    // The graphics card does the drawing where there is one, in the preview and in an export.
    const brush = (c) => c.getContext('2d')
    const back = layer(0)
    back.setAttribute('data-el', 'world')
    stage.appendChild(back)
    RM.wrap(back).style.zIndex = 0
    const G0 = brush(back)
    const fronts = []
    const front = (i) => {
      if (!fronts[i]) { const c = layer(1); c.setAttribute('data-with', 'world'); stage.appendChild(c); fronts[i] = { c, g: brush(c), used: false } }
      return fronts[i]
    }
    const small = (k) => { const c = document.createElement('canvas'); c.width = Math.round(W / k); c.height = Math.round(H / k); return { c, g: brush(c), k } }
    const soft = small(3)
    const soft2 = small(4)
    const dusk = small(2)
    let spare = null
    if (o.vignette) { const v = document.createElement('div'); v.style.cssText = `position:absolute;inset:0;z-index:9000;pointer-events:none;background:radial-gradient(118% 78% at 50% 46%,transparent 52%,rgba(16,8,36,${o.vignette}) 100%)`; stage.appendChild(v) }

    const things = []
    const flats = []
    const actors = []
    const skyThings = []

    // ---- colour under this light -------------------------------------------
    const memo = new Map()
    const lit = (c) => { let v = memo.get(c); if (!v) { const a = rgb(c); v = [a[0] * L.tint[0], a[1] * L.tint[1], a[2] * L.tint[2]]; memo.set(c, v) } return v }
    const shadeC = rgb(L.shade)
    /** k runs from 0, away from the light, to 1, facing it. */
    const tone = (c, k) => mix(mix(lit(c), shadeC, L.deep), lit(c), clamp(k))
    const groundC = (c) => { const a = lit(c); return L.ground === 1 ? a : mix([a[0] * L.ground, a[1] * L.ground, a[2] * L.ground], shadeC, (1 - L.ground) * 0.12) }
    const facing = (n) => smooth(clamp((dot(n, toSun) + 0.14) / 0.46))

    // ---- shapes ------------------------------------------------------------
    /** A filled flat shape with an ink edge. fill is a CSS colour or a gradient. */
    const poly = (g, pts, fill, ink, depth) => {
      g.beginPath()
      if (!V.trace(g, pts)) return false
      if (fill) { g.fillStyle = Array.isArray(fill) ? css(fill) : fill; g.fill() }
      if (ink) { g.lineWidth = V.ink(depth, ink); g.strokeStyle = INK; g.stroke() }
      return true
    }
    const line = (g, pts, colour, width) => { g.beginPath(); if (!V.trace(g, pts, true)) return; g.lineWidth = width; g.strokeStyle = colour; g.stroke() }
    const turned = (t) => { const c = Math.cos(t * RAD); const s = Math.sin(t * RAD); return (x, z) => [x * c + z * s, -x * s + z * c] }
    /** A wall: origin at its lower left as seen from outside, u along it, v up it. */
    const wallOf = (O, U, n, w, h) => ({ O, U, n, w, h, p: (u, v, out = 0) => [O[0] + U[0] * u + n[0] * out, O[1] + v, O[2] + U[2] * u + n[2] * out] })
    const rect = (a, u0, v0, u1, v1, out) => [a.p(u0, v0, out), a.p(u1, v0, out), a.p(u1, v1, out), a.p(u0, v1, out)]
    const seen = (a) => dot(a.n, [V.p[0] - a.O[0], V.p[1] - a.O[1], V.p[2] - a.O[2]]) > 0
    const up = (g, a, c, k, depth) => {
      // Walls are a touch darker at the foot.
      const p = V.see(...a.p(a.w / 2, 0))
      const q = V.see(...a.p(a.w / 2, a.h))
      if (!p || !q || Math.abs(p[1] - q[1]) < 12) return css(tone(c, k))
      const gr = g.createLinearGradient(0, p[1], 0, q[1])
      gr.addColorStop(0, css(mix(tone(c, k), shadeC, 0.16)))
      gr.addColorStop(0.5, css(tone(c, k)))
      return gr
    }
    function walls(b) {
      const r = turned(b.turn || 0)
      const y = b.y || 0
      const [w, h, d] = [b.w, b.h, b.d]
      const P3 = (x, z) => { const [a, c] = r(x, z); return [b.x + a, y, b.z + c] }
      const D3 = (x, z) => { const [a, c] = r(x, z); return [a, 0, c] }
      return {
        front: wallOf(P3(-w / 2, -d / 2), D3(1, 0), D3(0, -1), w, h),
        back: wallOf(P3(w / 2, d / 2), D3(-1, 0), D3(0, 1), w, h),
        right: wallOf(P3(w / 2, -d / 2), D3(0, 1), D3(1, 0), d, h),
        left: wallOf(P3(-w / 2, d / 2), D3(0, -1), D3(-1, 0), d, h),
        P3, D3
      }
    }
    const far = (b) => V.cam(b.x, (b.y || 0) + (b.h || 1) / 2, b.z)[2]
    function texture(g, a, kind, colour, k, s) {
      const p = V.see(...a.p(a.w / 2, a.h / 2))
      if (!p || !kind || kind === 'plaster') return
      const base = tone(colour, k)
      const dk = css(mix(base, INK3, 0.3))
      const lw = Math.max(0.7, V.ink(p[3]) * 0.55)
      if (kind === 'planks' || kind === 'siding') {
        g.beginPath()
        const step = kind === 'siding' ? 0.26 : 0.42
        if (kind === 'siding') for (let v = step; v < a.h; v += step) V.trace(g, [a.p(0, v), a.p(a.w, v)], true)
        else for (let u = step; u < a.w; u += step) V.trace(g, [a.p(u, 0), a.p(u, a.h)], true)
        g.lineWidth = lw
        g.strokeStyle = dk
        g.globalAlpha = 0.6
        g.stroke()
        g.globalAlpha = 1
        return
      }
      const [bw, bh] = kind === 'stone' ? [0.72, 0.36] : [0.42, 0.17]
      const rows = Math.min(60, Math.ceil(a.h / bh))
      const cols = Math.min(60, Math.ceil(a.w / bw) + 1)
      const keep = kind === 'stone' ? 1 : 0.16
      const sets = [[], [], []]
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
        const q = jit(s + i * 131 + j, 7)
        if ((q + 1) / 2 > keep) continue
        const u0 = Math.max(0, j * bw - (i % 2) * bw * 0.5)
        const u1 = Math.min(a.w, (j + 1) * bw - (i % 2) * bw * 0.5)
        if (u1 - u0 < 0.06) continue
        sets[Math.abs(Math.round(jit(s + j * 17, i) * 10)) % 3].push(rect(a, u0, i * bh, u1, Math.min(a.h, (i + 1) * bh)))
      }
      sets.forEach((list, i) => {
        g.beginPath()
        for (const q of list) V.trace(g, q)
        if (kind === 'stone') { g.fillStyle = css(mix(base, i === 0 ? INK3 : i === 1 ? [255, 255, 255] : base, i === 2 ? 0 : 0.1)); g.fill() }
        g.lineWidth = lw
        g.strokeStyle = dk
        g.globalAlpha = kind === 'stone' ? 0.7 : 0.55
        g.stroke()
        g.globalAlpha = 1
      })
    }
    function windowOn(g, a, u, v, w, h, b, k, depth) {
      const trim = tone(b.trim || '#f6f1e4', k)
      const glow = L.lit && b.lit !== false
      poly(g, rect(a, u - 0.09, v - 0.09, u + w + 0.09, v + h + 0.09, 0.03), trim, 0.8, depth)
      const p0 = V.see(...a.p(u, v + h, 0.04))
      const p1 = V.see(...a.p(u + w, v, 0.04))
      if (!p0 || !p1) return
      const gr = g.createLinearGradient(p0[0], p0[1], p1[0], p1[1])
      const c = glow ? ['#fff0b0', '#ffb53e'] : [css(mix(lit('#8fb4ee'), rgb(L.haze), 0.2)), css(mix(lit('#3f5fbe'), shadeC, 0.2))]
      gr.addColorStop(0, c[0])
      gr.addColorStop(1, c[1])
      poly(g, rect(a, u, v, u + w, v + h, 0.04), gr, 0.6, depth)
      if (!glow) { g.globalAlpha = 0.3; poly(g, [a.p(u + w * 0.18, v, 0.05), a.p(u + w * 0.42, v, 0.05), a.p(u + w * 0.86, v + h, 0.05), a.p(u + w * 0.62, v + h, 0.05)], '#ffffff', 0, depth); g.globalAlpha = 1 }
      const t = 0.03
      poly(g, rect(a, u + w / 2 - t, v, u + w / 2 + t, v + h, 0.06), trim, 0.35, depth)
      poly(g, rect(a, u, v + h * 0.52 - t, u + w, v + h * 0.52 + t, 0.06), trim, 0.35, depth)
      poly(g, rect(a, u - 0.16, v - 0.17, u + w + 0.16, v - 0.08, 0.1), trim, 0.7, depth)
      if (b.shutters) for (const s of [u - 0.12 - w * 0.42, u + w + 0.12]) {
        poly(g, rect(a, s, v - 0.05, s + w * 0.42, v + h + 0.05, 0.05), tone(b.shutters, k), 0.7, depth)
        g.beginPath()
        for (let y = 0.12; y < h; y += 0.13) V.trace(g, [a.p(s + 0.05, v + y, 0.06), a.p(s + w * 0.42 - 0.05, v + y, 0.06)], true)
        g.lineWidth = Math.max(0.6, V.ink(depth) * 0.5)
        g.strokeStyle = css(mix(tone(b.shutters, k), INK3, 0.45))
        g.stroke()
      }
    }
    const DRAW = {
      box(g, b, t) {
        const a = walls(b)
        const depth = Math.max(0.4, far(b) - b.d / 2)
        const s = hash(b.id)
        for (const name of ['back', 'left', 'right', 'front']) {
          const q = a[name]
          if (!seen(q)) continue
          const k = facing(q.n)
          poly(g, rect(q, 0, 0, q.w, q.h), up(g, q, b[name + 'Color'] || b.color, k, depth), 0, depth)
          texture(g, q, b.texture, b.color, k, s)
          poly(g, rect(q, 0, 0, q.w, q.h), null, b.ink == null ? 1 : b.ink, depth)
          for (const m of b.marks || []) if ((m.on || 'front') === name) {
            const u = q.w / 2 + (m.x || 0)
            const c = m.glow ? m.color : tone(m.color || '#000000', m.flat ? 1 : k)
            if (m.round) { const pts = Array.from({ length: 22 }, (_, i) => { const e = (i / 22) * Math.PI * 2; return q.p(u + Math.cos(e) * m.w / 2, m.y + m.h / 2 + Math.sin(e) * m.h / 2, 0.02) }); poly(g, pts, c, m.ink == null ? 0.8 : m.ink, depth) }
            else if (m.arch) { const pts = [q.p(u - m.w / 2, m.y, 0.02), q.p(u + m.w / 2, m.y, 0.02)]; for (let i = 0; i <= 12; i++) { const e = (i / 12) * Math.PI; pts.push(q.p(u + Math.cos(e) * m.w / 2, m.y + m.h - m.w / 2 + Math.sin(e) * m.w / 2, 0.02)) } poly(g, pts, c, m.ink == null ? 0.8 : m.ink, depth) }
            else if (m.window) windowOn(g, q, u - m.w / 2, m.y, m.w, m.h, b, k, depth)
            else poly(g, rect(q, u - m.w / 2, m.y, u + m.w / 2, m.y + m.h, 0.02), c, m.ink == null ? 0.8 : m.ink, depth)
            if (m.text) label(g, q, u, m, k)
          }
        }
        if (V.p[1] > (b.y || 0) + b.h && !b.open) { const y = (b.y || 0) + b.h; poly(g, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => { const p = a.P3(x * b.w / 2, z * b.d / 2); return [p[0], y, p[2]] }), tone(b.topColor || b.color, 1.0), b.ink == null ? 1 : b.ink, depth) }
      },
      house(g, b, t) {
        const a = walls(b)
        const depth = Math.max(0.4, far(b) - b.d / 2)
        const s = hash(b.id)
        const flat = b.roofKind === 'flat'
        const rh = flat ? 0.3 : b.roofH
        const alongX = b.ridge !== 'z'
        const y = (b.y || 0) + b.h
        const over = 0.34
        const Pt = (x, h, z) => { const p = a.P3(x, z); return [p[0], h, p[2]] }
        const hw = b.w / 2
        const hd = b.d / 2
        for (const name of ['back', 'left', 'right', 'front']) {
          const q = a[name]
          if (!seen(q)) continue
          const k = facing(q.n)
          const gable = !flat && (alongX ? name === 'left' || name === 'right' : name === 'front' || name === 'back')
          const shape = gable ? [q.p(0, 0), q.p(q.w, 0), q.p(q.w, q.h), q.p(q.w / 2, q.h + rh), q.p(0, q.h)] : rect(q, 0, 0, q.w, q.h)
          poly(g, shape, up(g, q, b.color, k, depth), 0, depth)
          texture(g, q, b.texture, b.color, k, s)
          poly(g, shape, null, 1, depth)
          if (b.base) { poly(g, rect(q, 0, 0, q.w, 0.42, 0.04), tone(b.base, k), 0.8, depth) }
          const per = name === 'front' || name === 'back' ? b.windows : Math.max(1, Math.round(b.windows * (b.d / b.w)))
          if (b.windows) for (let fl = 0; fl < b.floors; fl++) {
            const fh = b.h / b.floors
            const n = per + (name === 'front' && b.door && fl === 0 ? 1 : 0)
            const doorAt = b.door === 'left' ? 0 : b.door === 'right' ? n - 1 : Math.floor(n / 2)
            for (let i = 0; i < n; i++) {
              const u = (q.w * (i + 0.5)) / n
              if (name === 'front' && b.door && fl === 0 && i === doorAt) { doorOn(g, q, u, b, k, depth); continue }
              const ww = Math.min(1.05, (q.w / n) * (b.shutters ? 0.4 : 0.5))
              windowOn(g, q, u - ww / 2, fl * fh + fh * 0.34, ww, fh * 0.44, b, k, depth)
            }
          } else if (name === 'front' && b.door) doorOn(g, q, b.door === 'left' ? q.w * 0.25 : b.door === 'right' ? q.w * 0.75 : q.w / 2, b, k, depth)
          for (const m of b.marks || []) if ((m.on || 'front') === name) { poly(g, rect(q, q.w / 2 + (m.x || 0) - m.w / 2, m.y, q.w / 2 + (m.x || 0) + m.w / 2, m.y + m.h, 0.08), tone(m.color || '#000000', k), 0.8, depth); if (m.text) label(g, q, q.w / 2 + (m.x || 0), m, k) }
        }
        if (b.chimney) DRAW.box(g, { id: b.id + 'c', x: Pt(hw * 0.5, 0, hd * 0.15)[0], z: Pt(hw * 0.5, 0, hd * 0.15)[2], y: y + rh * 0.3, w: 0.62, d: 0.62, h: rh * 0.95 + 0.4, turn: b.turn, color: '#b0563e', texture: 'brick' }, t)
        if (flat) { DRAW.box(g, { id: b.id + 'r', x: b.x, z: b.z, y, w: b.w + 0.3, d: b.d + 0.3, h: rh, turn: b.turn, color: b.roof }, t); return }
        const eave = y - (over / (alongX ? hd : hw)) * rh
        const ridge = y + rh
        const slopes = alongX
          ? [[[-hw - over, eave, hd + over], [hw + over, eave, hd + over], [hw + over, ridge, 0], [-hw - over, ridge, 0], [0, hd, rh]], [[-hw - over, eave, -hd - over], [hw + over, eave, -hd - over], [hw + over, ridge, 0], [-hw - over, ridge, 0], [0, hd, -rh]]]
          : [[[-hw - over, eave, -hd - over], [-hw - over, eave, hd + over], [0, ridge, hd + over], [0, ridge, -hd - over], [-rh, hw, 0]], [[hw + over, eave, -hd - over], [hw + over, eave, hd + over], [0, ridge, hd + over], [0, ridge, -hd - over], [rh, hw, 0]]]
        const list = slopes.map((q) => {
          const nn = q[4]
          const [nx, nz] = turned(b.turn || 0)(nn[0], alongX ? nn[2] : 0)
          const l = Math.hypot(nx, nn[1], nz)
          const n = [nx / l, nn[1] / l, nz / l]
          const pts = q.slice(0, 4).map((p) => Pt(p[0], p[1], p[2]))
          const c = [0, 1, 2].map((i) => (pts[0][i] + pts[1][i] + pts[2][i] + pts[3][i]) / 4)
          return { pts, n, d: V.cam(...c)[2], show: dot(n, [V.p[0] - pts[2][0], V.p[1] - pts[2][1], V.p[2] - pts[2][2]]) > 0 }
        }).sort((p, q) => q.d - p.d)
        for (const q of list) {
          if (!q.show) {
            // From below, only the thickness of the eaves shows.
            continue
          }
          const k = facing(q.n)
          poly(g, q.pts, tone(b.roof, k), 1, depth)
          const rows = 6
          g.beginPath()
          for (let i = 1; i < rows; i++) { const f = i / rows; V.trace(g, [[0, 3], [1, 2]].map(([m, n]) => [0, 1, 2].map((c) => lerp(q.pts[m][c], q.pts[n][c], f))), true) }
          g.lineWidth = V.ink(depth) * 0.6
          g.strokeStyle = css(mix(tone(b.roof, k), INK3, 0.4))
          g.stroke()
          // The board under the edge of the roof.
          const drop = 0.13
          poly(g, [q.pts[0], q.pts[1], [q.pts[1][0], q.pts[1][1] - drop, q.pts[1][2]], [q.pts[0][0], q.pts[0][1] - drop, q.pts[0][2]]], tone(b.trim || '#f6f1e4', k * 0.8), 0.8, depth)
        }
      },
      drum(g, b) {
        const n = 26
        const ring = (r, y) => Array.from({ length: n }, (_, i) => [b.x + Math.cos((i / n) * Math.PI * 2) * r, y, b.z + Math.sin((i / n) * Math.PI * 2) * r])
        const y0 = b.y || 0
        const top = b.top == null ? b.r : b.top
        const lo = ring(b.r, y0).map((p) => V.see(...p))
        const hi = ring(Math.max(0.001, top), y0 + b.h).map((p) => V.see(...p))
        if (lo.some((p) => !p) || hi.some((p) => !p)) return
        const depth = lo[0][3]
        const path = hull([...lo, ...hi])
        g.beginPath()
        path.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])))
        g.closePath()
        const xs = path.map((p) => p[0])
        const [x0, x1] = [Math.min(...xs), Math.max(...xs)]
        const gr = g.createLinearGradient(x0, 0, x1, 0)
        const flip = toSun[0] > 0
        const st = [[0, 1], [0.45, 0.9], [0.72, 0.25], [1, 0]]
        for (const [p, k] of st) gr.addColorStop(flip ? 1 - p : p, css(tone(b.color, k)))
        g.fillStyle = gr
        g.fill()
        g.save()
        g.clip()
        for (const s of b.bands || []) {
          const r0 = lerp(b.r, top, s.y / b.h)
          const pts = [...ring(r0, y0 + s.y), ...ring(lerp(b.r, top, (s.y + s.h) / b.h), y0 + s.y + s.h)].map((p) => V.see(...p))
          if (pts.some((p) => !p)) continue
          const h2 = hull(pts)
          g.beginPath()
          h2.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])))
          g.closePath()
          const g2 = g.createLinearGradient(x0, 0, x1, 0)
          for (const [p, k] of st) g2.addColorStop(flip ? 1 - p : p, css(tone(s.color, k)))
          g.fillStyle = g2
          g.fill()
          g.lineWidth = V.ink(depth, 0.5)
          g.strokeStyle = INK
          g.stroke()
        }
        g.restore()
        g.beginPath()
        path.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])))
        g.closePath()
        g.lineWidth = V.ink(depth)
        g.strokeStyle = INK
        g.stroke()
        if (V.p[1] > y0 + b.h && top > 0.01) { g.beginPath(); hi.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fillStyle = css(tone(b.topColor || b.color, 1)); g.fill(); g.stroke() }
      },
      ball(g, b) {
        const p = V.see(b.x, (b.y || 0) + b.r, b.z)
        if (!p) return
        blobs(g, [[p[0], p[1], b.r * p[2]]], b.color, p[3])
      },
      tree(g, b, t) {
        const s = b.size
        const sd = hash(b.id)
        const sway = Math.sin(t * 0.9 + sd) * 0.03 * s
        const foot = V.see(b.x, b.y || 0, b.z)
        if (!foot) return
        const px = foot[2]
        const depth = foot[3]
        const cx = (x, y) => V.see(b.x, (b.y || 0) + y, b.z)
        const trunk = (h, w0, w1, c) => {
          const q = cx(0, h)
          if (!q) return
          g.beginPath()
          g.moveTo(foot[0] - w0 * px * 1.5, foot[1])
          g.quadraticCurveTo(foot[0] - w0 * px * 0.8, foot[1] - 0.12 * s * px, q[0] - w1 * px, q[1])
          g.lineTo(q[0] + w1 * px, q[1])
          g.quadraticCurveTo(foot[0] + w0 * px * 0.8, foot[1] - 0.12 * s * px, foot[0] + w0 * px * 1.5, foot[1])
          g.closePath()
          const gr = g.createLinearGradient(foot[0] - w0 * px, 0, foot[0] + w0 * px, 0)
          gr.addColorStop(0, css(tone(c, toSun[0] < 0 ? 1 : 0)))
          gr.addColorStop(1, css(tone(c, toSun[0] < 0 ? 0 : 1)))
          g.fillStyle = gr
          g.fill()
          g.lineWidth = V.ink(depth)
          g.strokeStyle = INK
          g.stroke()
        }
        if (b.kind === 'pine') {
          trunk(0.5 * s, 0.07 * s, 0.06 * s, b.trunk || '#6b4326')
          for (let i = 0; i < 3; i++) {
            const y0 = (0.34 + i * 0.6) * s
            const hh = (1.15 - i * 0.18) * s
            const r = (0.78 - i * 0.18) * s
            const a = cx(0, y0)
            const e = cx(0, y0 + hh)
            if (!a || !e) return
            const k = a[2]
            const ox = sway * k * (i + 1) * 0.5
            g.beginPath()
            g.moveTo(e[0] + ox, e[1])
            g.lineTo(a[0] + r * k + ox * 0.6, a[1])
            for (let j = 4; j >= -4; j--) g.quadraticCurveTo(a[0] + ((j + 0.5) / 4.5) * r * k + ox * 0.6, a[1] + (j % 2 ? 0.1 : 0.03) * s * k, a[0] + (j / 4.5) * r * k + ox * 0.6, a[1] - 0.02 * s * k)
            g.closePath()
            const gr = g.createLinearGradient(a[0] - r * k, 0, a[0] + r * k, 0)
            const c = b.color || '#2f8a4a'
            gr.addColorStop(toSun[0] < 0 ? 0 : 1, css(tone(c, 1)))
            gr.addColorStop(0.5, css(tone(c, 0.7)))
            gr.addColorStop(toSun[0] < 0 ? 1 : 0, css(tone(c, 0)))
            g.fillStyle = gr
            g.fill()
            g.lineWidth = V.ink(depth)
            g.strokeStyle = INK
            g.stroke()
          }
          return
        }
        if (b.kind === 'palm') {
          const q = cx(0, 2.6 * s)
          if (!q) return
          const k = q[2]
          const tipX = q[0] + (0.35 * s + sway * 3) * k
          for (const [w, c] of [[0.17, INK], [0.17, css(tone(b.trunk || '#a9763f', 0.8))]]) { g.beginPath(); g.moveTo(foot[0], foot[1]); g.quadraticCurveTo(foot[0] - 0.1 * s * k, (foot[1] + q[1]) / 2, tipX, q[1]); g.lineWidth = w * s * k + (c === INK ? V.ink(depth) * 2 : 0); g.strokeStyle = c; g.lineCap = 'round'; g.stroke() }
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2 + 0.3
            const lx = Math.cos(a) * 1.25 * s * k
            const ly = (Math.sin(a) * 0.35 + 0.42) * s * k + Math.sin(t * 1.4 + i + sd) * 0.03 * s * k
            g.beginPath()
            g.moveTo(tipX, q[1])
            g.quadraticCurveTo(tipX + lx * 0.5, q[1] - 0.5 * s * k, tipX + lx, q[1] + ly)
            g.quadraticCurveTo(tipX + lx * 0.45, q[1] - 0.12 * s * k, tipX, q[1])
            g.closePath()
            g.fillStyle = css(tone(b.color || '#3f9a3c', i % 2 ? 0.9 : 0.45))
            g.fill()
            g.lineWidth = V.ink(depth, 0.8)
            g.strokeStyle = INK
            g.stroke()
          }
          g.lineCap = 'butt'
          return
        }
        if (b.kind === 'bare') {
          const branch = (x, y, a, l, w, n) => {
            const x1 = x + Math.sin(a) * l
            const y1 = y - Math.cos(a) * l
            g.lineWidth = w
            g.beginPath()
            g.moveTo(x, y)
            g.lineTo(x1, y1)
            g.stroke()
            if (n) for (const q of [-0.5, 0.42]) branch(x1, y1, a + q + jit(sd + n, q * 10) * 0.2 + sway * 0.2, l * 0.7, w * 0.62, n - 1)
          }
          g.lineCap = 'round'
          g.strokeStyle = css(tone(b.trunk || '#4a3428', 0.4))
          branch(foot[0], foot[1], 0.04, 0.9 * s * px, 0.16 * s * px, 4)
          g.lineCap = 'butt'
          return
        }
        trunk(1.15 * s, 0.1 * s, 0.075 * s, b.trunk || '#7a4a26')
        const set = [[-0.5, 1.35, 0.5], [0.5, 1.32, 0.48], [0, 1.2, 0.48], [-0.32, 1.86, 0.48], [0.34, 1.84, 0.46], [0, 2.18, 0.42], [0.02, 1.62, 0.56]]
        const e = cx(0, 1.6 * s)
        if (!e) return
        blobs(g, set.map(([x, y, r], i) => { const q = cx(0, y * s); return q ? [q[0] + (x * s * (1 + jit(sd, i) * 0.14) + sway * (y - 0.8)) * q[2], q[1], r * s * q[2] * (1 + jit(sd + 5, i) * 0.1)] : [e[0], e[1], 1] }), b.color || '#4f9f2c', depth)
      },
      bush(g, b, t) {
        const sd = hash(b.id)
        const q = V.see(b.x, (b.y || 0), b.z)
        if (!q) return
        const k = q[2] * b.size
        const sway = Math.sin(t * 1.1 + sd) * 0.012
        blobs(g, [[-0.5, 0.26, 0.32], [0.48, 0.25, 0.32], [-0.16, 0.44, 0.38], [0.22, 0.42, 0.36], [0, 0.22, 0.36]].map(([x, y, r], i) => [q[0] + (x + sway * y) * k, q[1] - (y + 0.04) * k, r * k * (1 + jit(sd, i) * 0.12)]), b.color || '#4a9a2a', q[3])
        if (b.flowers) for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(q[0] + jit(sd, i) * 0.62 * k, q[1] - (0.3 + jit(sd + 9, i) * 0.26) * k, 0.045 * k, 0, 6.3); g.fillStyle = css(tone(b.flowers, 0.95)); g.fill(); g.lineWidth = V.ink(q[3], 0.4); g.strokeStyle = INK; g.stroke() }
      },
      rock(g, b) {
        const sd = hash(b.id)
        const q = V.see(b.x, b.y || 0, b.z)
        if (!q) return
        const k = q[2] * b.size
        const pts = [[-0.6, 0], [-0.52, 0.3], [-0.2, 0.54], [0.2, 0.5], [0.52, 0.26], [0.62, 0]].map(([x, y], i) => [q[0] + (x + jit(sd, i) * 0.08) * k, q[1] - (y * (1 + jit(sd + 3, i) * 0.2)) * k])
        const run = (list, c, ink) => { g.beginPath(); list.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fillStyle = css(c); g.fill(); if (ink) { g.lineWidth = V.ink(q[3]); g.strokeStyle = INK; g.lineJoin = 'round'; g.stroke() } }
        run(pts, tone(b.color || '#9a9aa4', 0.15), false)
        const mid = [q[0] + 0.06 * k, q[1] - 0.2 * k]
        run(toSun[0] < 0 ? [pts[0], pts[1], pts[2], pts[3], mid] : [pts[5], pts[4], pts[3], pts[2], mid], tone(b.color || '#9a9aa4', 0.95), false)
        g.beginPath()
        pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])))
        g.closePath()
        g.lineWidth = V.ink(q[3])
        g.strokeStyle = INK
        g.stroke()
      },
      post(g, b) { DRAW.box(g, b) },
      lamp(g, b) {
        DRAW.drum(g, { x: b.x, z: b.z, y: 0, r: 0.13, h: 0.3, color: b.color })
        DRAW.drum(g, { x: b.x, z: b.z, y: 0.3, r: 0.05, h: b.h - 0.9, color: b.color })
        const q = V.see(b.x, b.h - 0.3, b.z)
        if (!q) return
        if (L.lit || b.on) glow(g, q[0], q[1], 1.5 * q[2], '#ffd27a', 0.55)
        const k = q[2]
        const S = (pts, c) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(q[0] + p[0] * k, q[1] - p[1] * k) : g.moveTo(q[0] + p[0] * k, q[1] - p[1] * k))); g.closePath(); g.fillStyle = c; g.fill(); g.lineWidth = V.ink(q[3]); g.strokeStyle = INK; g.stroke() }
        S([[-0.13, -0.3], [0.13, -0.3], [0.2, 0.16], [-0.2, 0.16]], L.lit || b.on ? '#fff0b4' : css(tone('#dfe9f2', 0.9)))
        S([[-0.26, 0.16], [0.26, 0.16], [0.05, 0.36], [-0.05, 0.36]], css(tone(b.color, 0.6)))
      },
      reeds(g, b, t) {
        const sd = hash(b.id)
        const q = V.see(b.x, b.y || 0, b.z)
        if (!q) return
        const k = q[2]
        g.lineCap = 'round'
        for (let i = 0; i < b.count; i++) {
          const x = jit(sd, i) * b.w * 0.5
          const h = b.h * (0.7 + (jit(sd + 2, i) + 1) * 0.2)
          const bend = (jit(sd + 4, i) * 0.12 + Math.sin(t * 1.3 + i) * 0.03) * b.h
          const y = q[1] + jit(sd + 8, i) * 0.05 * k
          g.beginPath()
          g.moveTo(q[0] + x * k, y)
          g.quadraticCurveTo(q[0] + x * k, y - h * 0.6 * k, q[0] + (x + bend) * k, y - h * k)
          g.lineWidth = Math.max(1.2, 0.035 * k)
          g.strokeStyle = css(tone(i % 3 ? '#58a52a' : '#3d8420', 0.9))
          g.stroke()
          if (i % 3 === 0) { g.beginPath(); g.moveTo(q[0] + (x + bend * 0.86) * k, y - h * 0.8 * k); g.lineTo(q[0] + (x + bend) * k, y - h * 0.98 * k); g.lineWidth = Math.max(2.5, 0.1 * k); g.strokeStyle = css(tone('#8a4a1c', 0.9)); g.stroke() }
        }
        g.lineCap = 'butt'
      },
      tent(g, b) {
        const a = walls(Object.assign({}, b, { h: 0.01 }))
        const P3 = (x, y, z) => { const p = a.P3(x, z); return [p[0], (b.y || 0) + y, p[2]] }
        const depth = far(b)
        const hw = b.w / 2
        const hd = b.d / 2
        for (const s of [-1, 1]) { const n = a.D3(s, 0); const v = [V.p[0] - b.x, 0, V.p[2] - b.z]; if (dot(n, v) + (V.p[1] - b.h) * (hw / b.h) > -hw) poly(g, [P3(s * hw, 0, -hd), P3(s * hw, 0, hd), P3(0, b.h, hd), P3(0, b.h, -hd)], tone(b.color, facing(n) * 0.8 + 0.15), 1, depth) }
        poly(g, [P3(-hw, 0, -hd), P3(hw, 0, -hd), P3(0, b.h, -hd)], tone(b.color, facing(a.front.n)), 1, depth)
        poly(g, [P3(-hw * 0.36, 0, -hd - 0.01), P3(hw * 0.36, 0, -hd - 0.01), P3(0, b.h * 0.72, -hd - 0.01)], mix(lit('#2c1c30'), shadeC, 0.2), 0.8, depth)
      },
      cutout(g, b) {
        const pts = b.points.map(([x, y]) => [b.x + x, (b.y || 0) + y, b.z])
        const depth = Math.max(0.5, V.cam(b.x, b.y || 0, b.z)[2])
        const ys = pts.map((p) => V.see(...p)).filter(Boolean).map((p) => p[1])
        if (!ys.length) return
        const gr = g.createLinearGradient(0, Math.min(...ys), 0, Math.max(...ys))
        gr.addColorStop(0, css(tone(b.color, 1)))
        gr.addColorStop(1, css(tone(b.color, b.flat ? 1 : 0.45)))
        poly(g, pts, gr, b.ink == null ? 1 : b.ink, depth)
      },
      hills(g, b) {
        const span = b.z * 0.9 + 30
        const sd = hash(b.id)
        const n = 46
        const x0 = V.p[0] + (V.f[0] / Math.max(0.2, V.f[2])) * b.z - span
        const step = (span * 2) / n
        const i0 = Math.floor(x0 / step)
        const pts = []
        for (let i = 0; i <= n; i++) {
          const x = (i0 + i) * step
          const u = x / (b.z * 0.42)
          let y = 0.5 + 0.5 * Math.sin(u * 1.7 + sd % 9) * 0.6 + 0.3 * Math.sin(u * 3.9 + (sd % 13))
          if (b.rough) y += jit(sd, i0 + i) * 0.32 * b.rough + Math.abs(Math.sin(u * 5)) * 0.3 * b.rough
          const p = V.see(x, Math.max(0.05, y) * b.height, b.z)
          if (p) pts.push(p)
        }
        const base = V.see(V.p[0], 0, b.z)
        if (pts.length < 2 || !base) return
        g.beginPath()
        g.moveTo(pts[0][0], base[1] + 4)
        g.lineTo(pts[0][0], pts[0][1])
        for (let i = 1; i < pts.length; i++) { if (b.rough) g.lineTo(pts[i][0], pts[i][1]); else { const p = pts[i - 1]; const q = pts[i]; g.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2) } }
        const e = pts[pts.length - 1]
        g.lineTo(e[0], e[1])
        g.lineTo(e[0], base[1] + 4)
        const air = b.haze == null ? clamp((b.z - 20) / 130, 0, 0.72) : b.haze
        const topY = Math.min(...pts.map((p) => p[1]))
        const gr = g.createLinearGradient(0, topY, 0, base[1])
        gr.addColorStop(0, css(mix(tone(b.color, 0.95), rgb(L.haze), air)))
        gr.addColorStop(1, css(mix(tone(b.color, 0.45), rgb(L.haze), Math.min(0.9, air + 0.1))))
        g.fillStyle = gr
        g.fill()
        if (b.ink !== 0) { g.lineWidth = 1.6; g.strokeStyle = css(mix(INK3, rgb(L.haze), clamp(air + 0.1))); g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) { if (b.rough) g.lineTo(pts[i][0], pts[i][1]); else { const p = pts[i - 1]; const q = pts[i]; g.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2) } } g.stroke() }
      },
      skyline(g, b) {
        const sd = hash(b.id)
        const air = clamp((b.z - 10) / 110, 0, 0.7)
        for (let i = 0; i < b.count; i++) {
          const w = b.width / b.count * (0.9 + (jit(sd, i) + 1) * 0.3)
          const h = b.height * (0.45 + (jit(sd + 3, i) + 1) * 0.36)
          const x = b.x - b.width / 2 + (b.width * (i + 0.5)) / b.count
          const z = b.z + (jit(sd + 6, i) + 1) * 3
          const p = V.see(x - w / 2, h, z)
          const q = V.see(x + w / 2, 0, z)
          if (!p || !q) continue
          g.fillStyle = css(mix(tone(b.color, 0.5 + jit(sd + 9, i) * 0.4), rgb(L.haze), air))
          g.fillRect(p[0], p[1], q[0] - p[0], q[1] - p[1])
          g.lineWidth = 1.5
          g.strokeStyle = css(mix(INK3, rgb(L.haze), air))
          g.strokeRect(p[0], p[1], q[0] - p[0], q[1] - p[1])
          const cols = 3
          const rows = Math.max(2, Math.floor(h / 2.6))
          g.fillStyle = L.lit ? '#ffd77c' : css(mix(tone(b.color, 0.05), rgb(L.haze), air + 0.05))
          for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (!L.lit || jit(sd + r * 7, c + i) > -0.1) g.fillRect(lerp(p[0], q[0], (c + 0.32) / cols), lerp(p[1], q[1], (r + 0.3) / rows), ((q[0] - p[0]) / cols) * 0.36, ((q[1] - p[1]) / rows) * 0.36)
        }
      },
      flag(g, b, t) {
        DRAW.drum(g, { x: b.x, z: b.z, y: b.y || 0, r: 0.045, h: b.h, color: '#c9c3b4' })
        const n = 12
        const wave = (i) => Math.sin(t * 4.2 - i * 0.62) * 0.09 * (i / n) * b.w
        const y1 = (b.y || 0) + b.h - 0.08
        const row = (v) => Array.from({ length: n + 1 }, (_, i) => V.see(b.x + 0.05 + (i / n) * b.w, y1 - v * b.w * 0.62 + wave(i) - (i / n) * 0.05 * b.w, b.z))
        const colours = b.colors || ['#d8433a']
        const m = colours.length
        for (let c = 0; c < m; c++) {
          const a = b.vertical ? null : [row(c / m), row((c + 1) / m)]
          g.beginPath()
          if (a) { if (a[0].some((p) => !p) || a[1].some((p) => !p)) return; a[0].forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); a[1].slice().reverse().forEach((p) => g.lineTo(p[0], p[1])) } else {
            const [i0, i1] = [Math.round((c / m) * n), Math.round(((c + 1) / m) * n)]
            const [T, Bm] = [row(0), row(1)]
            if (T.some((p) => !p) || Bm.some((p) => !p)) return
            for (let i = i0; i <= i1; i++) (i === i0 ? g.moveTo(T[i][0], T[i][1]) : g.lineTo(T[i][0], T[i][1]))
            for (let i = i1; i >= i0; i--) g.lineTo(Bm[i][0], Bm[i][1])
          }
          g.closePath()
          g.fillStyle = css(tone(colours[c], 0.92))
          g.fill()
        }
        const [T, Bm] = [row(0), row(1)]
        g.beginPath()
        T.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])))
        Bm.slice().reverse().forEach((p) => g.lineTo(p[0], p[1]))
        g.closePath()
        g.lineWidth = V.ink(T[0][3])
        g.strokeStyle = INK
        g.stroke()
      },
      smoke(g, b, t) {
        const sd = hash(b.id)
        const list = []
        for (let i = 0; i < b.count; i++) {
          const life = (((t * b.speed + i / b.count + (jit(sd, i) + 1) * 0.04) % 1) + 1) % 1
          const p = V.see(b.x + (jit(sd + 1, i) * 0.16 + life * b.wind) * b.size, (b.y || 0) + life * b.rise, b.z)
          if (p) list.push([p[0], p[1], b.size * (0.16 + life * 0.42) * p[2], Math.min(1, life * 8, (1 - life) * 2.4), p[3]])
        }
        list.sort((a, c) => a[1] - c[1])
        for (const [x, y, r, a, d] of list) { g.globalAlpha = a * b.alpha; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fillStyle = css(tone(b.color, 0.75)); g.fill(); g.lineWidth = V.ink(d, 0.9); g.strokeStyle = INK; g.stroke() }
        g.globalAlpha = 1
      },
      custom(g, b, t) { g.save(); b.draw(g, t, (x, y, z) => V.see(b.x + x, (b.y || 0) + y, b.z + (z || 0)), { ink: (h) => V.ink(far(b), h), color: (c, k) => css(tone(c, k == null ? 1 : k)), INK }); g.restore() }
    }
    function doorOn(g, q, u, b, k, depth) {
      const w = Math.min(1.1, q.w * 0.24)
      const h = Math.min(2.15, (b.h / b.floors) * 0.78)
      poly(g, rect(q, u - w / 2 - 0.12, 0, u + w / 2 + 0.12, h + 0.12, 0.04), tone(b.trim || '#f6f1e4', k), 0.8, depth)
      poly(g, rect(q, u - w / 2, 0, u + w / 2, h, 0.05), tone(b.doorColor || '#7a3b22', k), 0.8, depth)
      for (const v of [0.14, 0.56]) poly(g, rect(q, u - w * 0.32, h * v, u + w * 0.32, h * (v + 0.32), 0.06), mix(tone(b.doorColor || '#7a3b22', k), INK3, 0.14), 0.5, depth)
      const p = V.see(...q.p(u + w * 0.38, h * 0.5, 0.08))
      if (p) { g.beginPath(); g.arc(p[0], p[1], Math.max(1, 0.05 * p[2]), 0, 6.3); g.fillStyle = '#f2c230'; g.fill(); g.lineWidth = V.ink(depth, 0.5); g.strokeStyle = INK; g.stroke() }
      poly(g, [q.p(u - w / 2 - 0.25, 0.02, 0.5), q.p(u + w / 2 + 0.25, 0.02, 0.5), q.p(u + w / 2 + 0.25, 0.14, 0.5), q.p(u - w / 2 - 0.25, 0.14, 0.5)], tone('#cfc6b4', k), 0.8, depth)
      poly(g, [q.p(u - w / 2 - 0.25, 0.14, 0.5), q.p(u + w / 2 + 0.25, 0.14, 0.5), q.p(u + w / 2 + 0.25, 0.14, 0), q.p(u - w / 2 - 0.25, 0.14, 0)], tone('#dcd4c2', 1), 0.8, depth)
    }
    function label(g, q, u, m, k) {
      const c = V.see(...q.p(u, m.y + m.h / 2, 0.03))
      const r = V.see(...q.p(u + 0.5, m.y + m.h / 2, 0.03))
      if (!c || !r) return
      g.save()
      g.transform((r[0] - c[0]) / 0.5 / 100, (r[1] - c[1]) / 0.5 / 100, 0, c[2] / 100, c[0], c[1])
      const size = m.h * 62
      g.font = `800 ${size}px "Reel Text"`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      const wide = g.measureText(m.text).width
      if (wide > m.w * 88) g.scale((m.w * 88) / wide, (m.w * 88) / wide)
      g.fillStyle = css(tone(m.ink2 || m.textColor || '#fff6dd', k))
      g.fillText(m.text, 0, size * 0.04)
      g.restore()
    }
    function glow(g, x, y, r, c, a) {
      const gr = g.createRadialGradient(x, y, 0, x, y, r)
      gr.addColorStop(0, css(c, a))
      gr.addColorStop(1, css(c, 0))
      g.fillStyle = gr
      g.fillRect(x - r, y - r, r * 2, r * 2)
    }
    /** Round leafy masses: one outline around all of them, light on the sunny side of each. */
    function blobs(g, list, colour, depth) {
      const lw = V.ink(depth)
      g.beginPath()
      for (const [x, y, r] of list) { g.moveTo(x + r + lw, y); g.arc(x, y, r + lw * 0.8, 0, 6.2832) }
      g.fillStyle = INK
      g.fill()
      const [a, b, c] = [css(tone(colour, 1.0)), css(tone(colour, 0.62)), css(tone(colour, 0.02))]
      const hi = css(mix(tone(colour, 1), [255, 250, 190], 0.22))
      for (const [x, y, r] of list) {
        const ox = toSun[0] * r * 0.5
        const oy = -toSun[1] * r * 0.45
        const gr = g.createRadialGradient(x + ox, y + oy, r * 0.05, x + ox * 0.3, y + oy * 0.3, r * 1.12)
        gr.addColorStop(0, hi)
        gr.addColorStop(0.34, a)
        gr.addColorStop(0.68, b)
        gr.addColorStop(1, c)
        g.beginPath()
        g.arc(x, y, r, 0, 6.2832)
        g.fillStyle = gr
        g.fill()
      }
    }
    const hull = (pts) => {
      const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1])
      const cr = (o2, a, b) => (a[0] - o2[0]) * (b[1] - o2[1]) - (a[1] - o2[1]) * (b[0] - o2[0])
      const half = (list) => { const h = []; for (const q of list) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q) } h.pop(); return h }
      return [...half(p), ...half(p.reverse())]
    }

    // ---- ground --------------------------------------------------------------
    /** Ground cells on screen, near to far: calls back with the cell and its place in the frame. */
    function cells(step, reach, area, fn) {
      const a = Math.atan2(V.f[0], V.f[2])
      const half = Math.atan((V.W / 2 / V.k) * 1.25) + 0.05
      const pts = [[0, 0]]
      for (const q of [-half, -half / 2, 0, half / 2, half]) pts.push([Math.sin(a + q) * reach, Math.cos(a + q) * reach])
      const xs = pts.map((p) => p[0] + V.p[0])
      const zs = pts.map((p) => p[1] + V.p[2])
      const [x0, x1, z0, z1] = [Math.max(area.x0, Math.min(...xs) - 1), Math.min(area.x1, Math.max(...xs) + 1), Math.max(area.z0, Math.min(...zs) - 1), Math.min(area.z1, Math.max(...zs) + 1)]
      const [sx0, sz0] = Array.isArray(step) ? step : [step, step]
      for (let j = Math.ceil(z1 / sz0); j >= Math.floor(z0 / sz0); j--) for (let i = Math.floor(x0 / sx0); i <= Math.ceil(x1 / sx0); i++) {
        const p = V.see(i * sx0, area.y, j * sz0)
        if (!p || p[3] > reach || p[1] < V.horizon - 2 || p[1] > V.H + 160 || p[0] < -140 || p[0] > V.W + 140) continue
        fn(i, j, p)
      }
    }
    const OPEN = { x0: -1e4, x1: 1e4, z0: -1e4, z1: 1e4, y: 0 }
    const colourOf = (m) => css(groundC(m))
    function grain(g, kind, m, area, t) {
      const s = seed % 9973
      if (kind === 'grass' || kind === 'meadow' || kind === 'dry' || kind === 'snow' || kind === 'sand' || kind === 'dirt' || kind === 'concrete' || kind === 'carpet' || kind === 'space' || kind === 'road') {
        const leafy = kind === 'grass' || kind === 'meadow' || kind === 'dry'
        const paths = m.marks.map(() => new Path2D())
        cells(leafy ? 0.34 : 0.5, leafy ? 15 : 13, area, (i, j, p) => {
          const a = jit(i * 7 + s, j)
          const b = jit(i, j * 5 + s)
          const q = V.see((i + a * 0.45) * (leafy ? 0.34 : 0.5), area.y, (j + b * 0.45) * (leafy ? 0.34 : 0.5))
          if (!q) return
          const k = q[2] * (0.75 + (jit(i + 3, j + s) + 1) * 0.3)
          const c = Math.abs(jit(i + s, j * 3)) > 0.93 ? 2 : a > 0.1 ? 1 : 0
          if (Math.abs(b) > 0.72) return
          const path = paths[c]
          if (c === 2 || !leafy) { const r = Math.max(0.7, (c === 2 && leafy ? 0.018 : 0.014) * k); path.moveTo(q[0] + r * 1.8, q[1]); path.ellipse(q[0], q[1], r * 1.8, r, 0, 0, 6.3) } else {
            const h = 0.055 * k
            const lean = Math.sin(t * 1.2 + i * 0.7 + j) * 0.2
            path.moveTo(q[0] - h * 0.6, q[1])
            path.quadraticCurveTo(q[0] - h * 0.5, q[1] - h * 0.6, q[0] + (lean - 0.7) * h, q[1] - h)
            path.moveTo(q[0], q[1])
            path.quadraticCurveTo(q[0] + h * 0.1, q[1] - h * 0.7, q[0] + (lean + 0.5) * h, q[1] - h * 1.15)
          }
        })
        paths.forEach((p, i) => {
          g.globalAlpha = i === 1 ? 0.55 : 0.6
          if (leafy && i < 2) { g.lineWidth = clamp(V.k * 0.0016, 1.4, 3.4); g.lineCap = 'round'; g.strokeStyle = colourOf(m.marks[i]); g.stroke(p); g.lineCap = 'butt' } else { g.fillStyle = colourOf(m.marks[i]); g.fill(p) }
        })
        g.globalAlpha = 1
      } else if (kind === 'cobble' || kind === 'stone' || kind === 'tile') {
        const [bw, bd] = kind === 'cobble' ? [0.46, 0.27] : kind === 'stone' ? [0.95, 0.62] : [0.8, 0.8]
        const paths = m.stone.map(() => new Path2D())
        const reach = kind === 'cobble' ? 13 : 20
        cells([bw, bd], reach, area, (i, j) => {
          const off = kind === 'tile' ? 0 : (((j % 2) + 2) % 2) * 0.5 * bw
          const x = i * bw + off + (kind === 'tile' ? 0 : jit(i + s, j) * bw * 0.08)
          const z = j * bd
          const w = bw * (kind === 'cobble' ? 0.43 : 0.475) * (1 + (kind === 'tile' ? 0 : jit(i, j + s) * 0.08))
          const d = bd * (kind === 'cobble' ? 0.4 : 0.47)
          const r = kind === 'cobble' ? 0.62 : kind === 'stone' ? 0.22 : 0
          const c = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([a, b]) => V.see(x + a, area.y, z + b))
          if (c.some((q) => !q)) return
          const path = paths[kind === 'tile' ? (((i + j) % 2) + 2) % 2 : Math.floor(((jit(i * 3 + s, j * 7) + 1) / 2) * 2.99)]
          for (let n = 0; n < 4; n++) {
            const [a, b, e] = [c[(n + 3) % 4], c[n], c[(n + 1) % 4]]
            const p0 = [lerp(b[0], a[0], r / 2), lerp(b[1], a[1], r / 2)]
            const p1 = [lerp(b[0], e[0], r / 2), lerp(b[1], e[1], r / 2)]
            if (n) path.lineTo(p0[0], p0[1])
            else path.moveTo(p0[0], p0[1])
            if (r) path.quadraticCurveTo(b[0], b[1], p1[0], p1[1])
          }
          path.closePath()
        })
        paths.forEach((p, i) => { g.fillStyle = colourOf(m.stone[i]); g.fill(p); if (kind !== 'tile') { g.lineWidth = 1.2; g.strokeStyle = css(mix(groundC(m.base), INK3, 0.3)); g.globalAlpha = 0.5; g.stroke(p); g.globalAlpha = 1 } })
        fade(g, m, reach * 0.42, reach * 0.95, area)
      } else if (kind === 'wood') {
        const step = 0.24
        g.beginPath()
        const z0 = Math.max(area.z0, V.p[2] - 1)
        const z1 = Math.min(area.z1, V.p[2] + 24)
        for (let x = Math.ceil(Math.max(area.x0, V.p[0] - 9) / step) * step; x < Math.min(area.x1, V.p[0] + 9); x += step) V.trace(g, [[x, area.y, z0], [x, area.y, z1]], true)
        g.lineWidth = 1.8
        g.strokeStyle = colourOf(m.marks[0])
        g.globalAlpha = 0.75
        g.stroke()
        const ends = new Path2D()
        cells([step, 1.5], 12, area, (i, j, p) => { const z = (j + jit(i + s, 3) * 0.5) * 1.5; const a = V.see(i * step, area.y, z); const b = V.see((i + 1) * step, area.y, z); if (a && b) { ends.moveTo(a[0], a[1]); ends.lineTo(b[0], b[1]) } })
        g.stroke(ends)
        g.globalAlpha = 1
      } else if (kind === 'water' || kind === 'ice' || kind === 'lava') {
        const slow = kind === 'water' ? 1 : kind === 'lava' ? 0.4 : 0
        const paths = m.marks.map(() => new Path2D())
        cells([0.9, 0.6], 60, area, (i, j) => {
          const a = jit(i * 5 + s, j)
          if (Math.abs(a) > 0.62) return
          const w = (0.12 + (jit(i, j + s) + 1) * 0.22) * (0.6 + 0.4 * Math.sin(t * 1.6 * slow + a * 20))
          const x = i * 0.9 + a * 0.6 + Math.sin(t * 0.5 * slow + j) * 0.18
          const z = j * 0.6 + jit(i + 2, j + s) * 0.3
          const [p, q] = [V.see(x - w, area.y, z), V.see(x + w, area.y, z)]
          if (!p || !q || q[0] - p[0] < 2) return
          const path = paths[Math.floor(((jit(i + 9, j) + 1) / 2) * 2.99)]
          const sag = (q[0] - p[0]) * (a > 0 ? 0.12 : 0)
          path.moveTo(p[0], p[1])
          path.quadraticCurveTo((p[0] + q[0]) / 2, p[1] + sag, q[0], q[1])
        })
        g.lineCap = 'round'
        paths.forEach((p, i) => { g.lineWidth = [2.6, 2, 2.4][i]; g.strokeStyle = colourOf(m.marks[i]); g.globalAlpha = [0.9, 0.7, 0.6][i]; g.stroke(p) })
        g.lineCap = 'butt'
        g.globalAlpha = 1
      }
    }
    /** Screen height of the ground at a distance straight ahead. */
    const rowAt = (d, y = 0) => { const h = Math.hypot(V.f[0], V.f[2]) || 1; const p = V.see(V.p[0] + (V.f[0] / h) * d, y, V.p[2] + (V.f[2] / h) * d); return p ? p[1] : V.H }
    function fade(g, m, d0, d1, area) {
      const y1 = rowAt(d0, area.y)
      const y0 = rowAt(d1, area.y)
      if (y1 - y0 < 1) return
      const gr = g.createLinearGradient(0, y0, 0, y1)
      const c = groundC(m.far)
      gr.addColorStop(0, css(c, 1))
      gr.addColorStop(1, css(c, 0))
      g.fillStyle = gr
      g.fillRect(0, Math.min(V.horizon, y0) - 1, V.W, y1 - Math.min(V.horizon, y0) + 1)
      if (y0 > V.horizon) { g.fillStyle = css(c); g.fillRect(0, V.horizon - 1, V.W, y0 - V.horizon + 1) }
    }
    function groundFill(g, m, y = 0) {
      const top = V.horizon
      const gr = g.createLinearGradient(0, top, 0, Math.max(top + 1, V.H))
      const span = Math.max(1, V.H - top)
      const put = (d, c) => gr.addColorStop(clamp((rowAt(d, y) - top) / span), c)
      gr.addColorStop(0, css(mix(groundC(m.far), rgb(L.haze), m === GROUND.water ? 0.16 : 0.3)))
      put(30, css(groundC(m.far)))
      put(9, css(groundC(m.base)))
      gr.addColorStop(1, css(groundC(m.near)))
      return gr
    }
    function drawGround(g, t) {
      const top = V.horizon
      if (!G || top >= V.H) return
      g.fillStyle = groundFill(g, G)
      g.fillRect(0, Math.max(0, top), V.W, V.H - Math.max(0, top))
      if (G.marks || G.stone) grain(g, o.ground, G, OPEN, t)
      for (const f of flats) {
        if (f.draw) { f.draw(g, t); continue }
        const m = GROUND[f.kind] || { base: f.kind, near: css(mix(f.kind, '#000000', 0.1)), far: css(mix(f.kind, L.haze, 0.25)) }
        const y = f.y || 0
        const pts = f.points ? f.points.map(([x, z]) => [f.x + x, y, f.z + z]) : (() => { const r = turned(f.turn || 0); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const [x, z] = r((a * f.w) / 2, (b * f.d) / 2); return [f.x + x, y, f.z + z] }) })()
        const xs = pts.map((p) => p[0])
        const zs = pts.map((p) => p[2])
        const area = { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), y }
        g.save()
        g.beginPath()
        if (f.round) { const seg = 44; const ring = Array.from({ length: seg }, (_, i) => [f.x + (Math.cos((i / seg) * 6.2832) * f.w) / 2, y, f.z + (Math.sin((i / seg) * 6.2832) * f.d) / 2]); if (!V.trace(g, ring)) { g.restore(); continue } pts.length = 0; pts.push(...ring) } else if (!V.trace(g, pts)) { g.restore(); continue }
        g.fillStyle = groundFill(g, m, y)
        g.fill()
        g.clip()
        if (m.marks || m.stone) grain(g, f.kind, m, area, t)
        g.restore()
        if (f.edge !== false) { const near = Math.max(1, Math.min(...pts.map((p) => V.cam(...p)[2]).filter((d) => d > NEAR), 40)); g.beginPath(); V.trace(g, pts); g.lineWidth = Math.min(4, V.ink(near)); g.strokeStyle = INK; g.stroke() }
      }
    }

    // ---- shadows -------------------------------------------------------------
    const fall = (x, y, z) => [x + sx * y, 0.005, z + sz * y]
    function shadows(g, t) {
      const s = dusk.g
      s.setTransform(1 / dusk.k, 0, 0, 1 / dusk.k, 0, 0)
      s.clearRect(0, 0, V.W, V.H)
      s.fillStyle = L.shadow
      s.strokeStyle = L.shadow
      const patch = (pts) => {
        const flat3 = pts.map((p) => fall(p[0], Math.max(0, p[1]), p[2]))
        const h2 = hull(flat3.map((p) => [p[0], p[2]]))
        s.beginPath()
        if (V.trace(s, h2.map((p) => [p[0], 0.005, p[1]]))) s.fill()
      }
      const disc = (x, y, z, r) => patch(Array.from({ length: 16 }, (_, i) => [x + Math.cos((i / 16) * 6.2832) * r, y + Math.sin((i / 16) * 6.2832) * r, z]))
      const stick = (a, b, w) => {
        const p = fall(...a)
        const q = fall(...b)
        const dx = q[0] - p[0]
        const dz = q[2] - p[2]
        const l = Math.hypot(dx, dz) || 1
        const [nx, nz] = [(-dz / l) * w, (dx / l) * w]
        s.beginPath()
        if (V.trace(s, [[p[0] + nx, 0.005, p[2] + nz], [q[0] + nx, 0.005, q[2] + nz], [q[0] - nx, 0.005, q[2] - nz], [p[0] - nx, 0.005, p[2] - nz]])) s.fill()
        // A flat side-on limb still leaves a mark under itself.
        s.beginPath()
        if (V.trace(s, [[p[0] - w, 0.005, p[2] - w * 0.5], [p[0] + w, 0.005, p[2] - w * 0.5], [q[0] + w, 0.005, q[2] + w * 0.5], [q[0] - w, 0.005, q[2] + w * 0.5]])) s.fill()
      }
      for (const b of things) {
        if (b.shadow === false || b.hidden) continue
        const y = b.y || 0
        if (b.type === 'box' || b.type === 'house' || b.type === 'post') {
          const a = walls(b)
          const pts = []
          for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = a.P3((i * b.w) / 2, (j * b.d) / 2); pts.push([p[0], y, p[2]], [p[0], y + b.h, p[2]]) }
          if (b.type === 'house' && b.roofKind !== 'flat') for (const i of [-1, 1]) { const p = b.ridge === 'z' ? a.P3(0, (i * b.d) / 2) : a.P3((i * b.w) / 2, 0); pts.push([p[0], y + b.h + b.roofH, p[2]]) }
          patch(pts)
        } else if (b.type === 'drum') { const pts = []; for (let i = 0; i < 14; i++) { const e = (i / 14) * 6.2832; pts.push([b.x + Math.cos(e) * b.r, y, b.z + Math.sin(e) * b.r], [b.x + Math.cos(e) * (b.top == null ? b.r : b.top), y + b.h, b.z + Math.sin(e) * (b.top == null ? b.r : b.top)]) } patch(pts) } else if (b.type === 'tent') { patch([[b.x - b.w / 2, y, b.z - b.d / 2], [b.x + b.w / 2, y, b.z - b.d / 2], [b.x + b.w / 2, y, b.z + b.d / 2], [b.x - b.w / 2, y, b.z + b.d / 2], [b.x, y + b.h, b.z - b.d / 2], [b.x, y + b.h, b.z + b.d / 2]]) } else if (b.type === 'tree') {
          const k = b.size
          if (b.kind === 'bare') { stick([b.x, y, b.z], [b.x, y + 1.6 * k, b.z], 0.07 * k); for (const [i, h] of [[-0.6, 2.3], [0.55, 2.4], [0, 2.6]]) stick([b.x, y + 1 * k, b.z], [b.x + i * k, y + h * k, b.z], 0.035 * k); continue }
          stick([b.x, y, b.z], [b.x, y + 1.2 * k, b.z], 0.09 * k)
          if (b.kind === 'pine') patch([[b.x - 0.7 * k, y + 0.35 * k, b.z], [b.x + 0.7 * k, y + 0.35 * k, b.z], [b.x, y + 2.5 * k, b.z]])
          else if (b.kind === 'palm') { stick([b.x, y, b.z], [b.x + 0.3 * k, y + 2.6 * k, b.z], 0.08 * k); disc(b.x + 0.35 * k, y + 2.6 * k, b.z, 0.8 * k) } else for (const [i, h, r] of [[-0.5, 1.35, 0.5], [0.5, 1.32, 0.48], [0, 1.9, 0.62]]) disc(b.x + i * k, y + h * k, b.z, r * k)
        } else if (b.type === 'bush') { for (const [i, h, r] of [[-0.45, 0.26, 0.32], [0.45, 0.26, 0.32], [0, 0.42, 0.4]]) disc(b.x + i * b.size, y + h * b.size, b.z, r * b.size) } else if (b.type === 'rock') disc(b.x, y + 0.2 * b.size, b.z, 0.5 * b.size)
        else if (b.type === 'ball') disc(b.x, y + b.r, b.z, b.r)
        else if (b.type === 'lamp' || b.type === 'flag') { stick([b.x, y, b.z], [b.x, y + b.h, b.z], 0.06); if (b.type === 'flag') patch([[b.x, y + b.h, b.z], [b.x + b.w, y + b.h, b.z], [b.x + b.w, y + b.h - b.w * 0.6, b.z], [b.x, y + b.h - b.w * 0.6, b.z]]) } else if (b.type === 'cutout' && b.shadow) patch(b.points.map(([x, h]) => [b.x + x, y + h, b.z]))
      }
      for (const a of actors) {
        const p = a.pos
        if (a.shadow === false || p.alpha < 0.05) continue
        const m = p.size / a.unit
        const W3 = (j) => [p.x + j[0] * m, p.y - j[1] * m, p.z]
        const f = a.fig
        if (f && f.blobs) { for (const [c, r] of f.blobs) disc(...W3(c), r * m); for (const [q, r, w] of f.sticks) stick(W3(q), W3(r), w * m) } else if (f) {
          const j = f.joints
          if (!j.hip) continue
          const w = a.unit * 0.026 * m
          for (const [q, r] of [[j.hip, j.kneeL], [j.kneeL, j.footL], [j.hip, j.kneeR], [j.kneeR, j.footR]]) stick(W3(q), W3(r), w)
          for (const [q, r] of [[j.neck, j.elbowL], [j.elbowL, j.handL], [j.neck, j.elbowR], [j.elbowR, j.handR]]) stick(W3(q), W3(r), w * 0.7)
          const bw = a.unit * 0.066 * m
          const [h, n] = [W3(j.hip), W3(j.neck)]
          patch([[h[0] - bw, h[1] - bw * 0.4, h[2]], [h[0] + bw, h[1] - bw * 0.4, h[2]], [n[0] + bw * 0.8, n[1], n[2]], [n[0] - bw * 0.8, n[1], n[2]]])
          disc(...W3(j.head), j.headR * m)
        } else for (const shape of a.outline) { const pts = shape.map((q) => W3([q[0] * (p.face < 0 ? -1 : 1), q[1]])); s.beginPath(); if (V.trace(s, pts.map((q) => fall(q[0], Math.max(0, q[1]), q[2])))) s.fill() }
        // The dark touch where something meets the ground.
        const c = V.see(p.x, 0.004, p.z)
        if (c && p.y < 0.6 && !a.flat) { const r = (a.foot || 0.2) * p.size * (1 - p.y); s.beginPath(); const ring = Array.from({ length: 18 }, (_, i) => [p.x + Math.cos((i / 18) * 6.2832) * r, 0.004, p.z + Math.sin((i / 18) * 6.2832) * r * 0.5]); if (V.trace(s, ring)) s.fill() }
      }
      g.save()
      if (G && V.horizon > 0) { g.beginPath(); g.rect(0, V.horizon, V.W, V.H); g.clip() }
      g.globalAlpha = L.dim * (o.shadow == null ? 1 : o.shadow)
      const top = clamp(V.horizon, 0, V.H - 4)
      g.drawImage(dusk.c, 0, top / dusk.k, dusk.c.width, (V.H - top) / dusk.k, 0, top, V.W, V.H - top)
      g.restore()
    }

    // ---- sky -----------------------------------------------------------------
    function sky(g, t) {
      const end = clamp(V.horizon, 40, V.H * 1.6)
      const gr = g.createLinearGradient(0, Math.min(0, end - V.H * 0.72), 0, end)
      const c = o.sky || L.sky
      c.forEach((x, i) => gr.addColorStop(i / (c.length - 1), x))
      g.fillStyle = gr
      g.fillRect(0, 0, V.W, V.H)
      const yaw = Math.atan2(V.f[0], V.f[2])
      if (L.stars) { const r = mulberry(seed); for (let i = 0; i < 90; i++) { const x = (((r() * 2.4 - 1.2 - yaw) * V.k + V.W / 2)); const y = V.horizon - r() * V.H * 0.95; const s = 1 + r() * 2.4; g.globalAlpha = (0.45 + 0.55 * Math.sin(t * (1 + r()) + i) ** 2) * clamp((V.horizon - y) / 260); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x, y, s, 0, 6.3); g.fill() } g.globalAlpha = 1 }
      const d = o.disc === undefined ? L.disc : o.disc
      if (d) {
        const x = V.W / 2 + (d.x - yaw * 1.6) * V.W
        const y = V.horizon - d.y * V.H * 0.75
        const r = d.r * V.W
        glow(g, x, y, r * 6.5, d.glow, 0.7)
        g.beginPath()
        g.arc(x, y, r, 0, 6.3)
        g.fillStyle = d.color
        g.fill()
      }
      for (const c2 of skyThings) cloud(g, c2, t)
    }
    function cloud(g, b, t) {
      const p = V.see(b.x + t * b.speed, b.y, b.z)
      if (!p) return
      const k = p[2] * b.size
      const parts = [[-0.9, 0.3, 0.42], [-0.36, 0.62, 0.58], [0.26, 0.78, 0.62], [0.82, 0.42, 0.46], [0, 0.32, 0.5]]
      const draw = (ox, oy, c) => {
        g.beginPath()
        for (const [x, y, r] of parts) { g.moveTo(p[0] + (x + r) * k + ox, p[1] - y * k + oy); g.arc(p[0] + x * k + ox, p[1] - y * k + oy, r * k, 0, 6.2832) }
        g.fillStyle = c
        g.fill()
      }
      g.save()
      g.beginPath()
      g.rect(-10, -200, V.W + 20, p[1] - 0.02 * k + 200)
      g.clip()
      draw(0, 0, css(L.cloud[1]))
      draw(toSun[0] * 0.09 * k, -0.08 * k, css(L.cloud[0]))
      g.restore()
    }

    // ---- actors --------------------------------------------------------------
    function actor(node, spec, el) {
      const holder = svg('svg', { class: 'wx', viewBox: `0 0 ${W} ${H}` })
      holder.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;overflow:visible'
      stage.appendChild(holder)
      const pos = Object.assign({ x: 0, y: 0, z: 0, size: 1, tilt: 0, squash: 0, alpha: 1, face: 1 }, spec.pos)
      const a = { holder, pos, unit: 1, shadow: spec.shadow, foot: spec.foot, spot: null, flat: spec.flat }
      actors.push(a)
      return a
    }
    const PLACE = ['x', 'y', 'z', 'size', 'tilt', 'squash', 'alpha']
    const moves = (a, api) => Object.assign(api, {
      pos: a.pos,
      /** Slide to a place in the set without stepping. */
      move(to, { at = 0, dur = 1, ease = 'power2.inOut' } = {}) { const v = {}; for (const k of PLACE) if (to[k] !== undefined) v[k] = to[k]; tl.to(a.pos, Object.assign(v, { duration: Math.max(0.01, dur), ease }), at); if (to.x !== undefined) api._x = to.x; return api },
      hop({ at = 0, h = 0.35, dur = 0.42, times = 1 } = {}) { for (let i = 0; i < times; i++) { tl.to(a.pos, { y: spec0(a).y + h, duration: dur / 2, ease: 'power2.out' }, at + i * dur); tl.to(a.pos, { y: spec0(a).y, duration: dur / 2, ease: 'power2.in' }, at + i * dur + dur / 2) } return api }
    })
    const spec0 = (a) => a.home || { y: 0 }
    function person(who, opt2, make) {
      const p = Object.assign({ x: 0, y: 0, z: 0, height: 1.7, facing: 1 }, opt2)
      const cast = DATA.cast[who] || {}
      const size = opt2 && opt2.height ? opt2.height : cast.size || (cast.build === 'child' ? 1.15 : p.height)
      const a = actor(null, { pos: { x: p.x, y: p.y, z: p.z, size: 1 }, shadow: p.shadow, foot: p.foot || 0.2 })
      a.home = { y: p.y }
      a.unit = 1000 / size
      const spot = svg('g', {})
      a.spot = spot
      const place = { pos: a.pos, unit: a.unit, into: (ov) => { ov.appendChild(spot); return spot } }
      const rest = Object.assign({}, opt2)
      for (const k of ['x', 'y', 'z', 'height', 'shadow', 'foot']) delete rest[k]
      a.fig = make(a.holder, Object.assign(rest, { x: 0, y: 0, height: 1000, place }))
      return moves(a, a.fig)
    }
    /** Puts drawn artwork in the set. Its ground point is 0,0 in its own drawing. */
    function stand(q, opt2) {
      const node = typeof q === 'string' ? ctx.$(q) : q
      if (!node) throw new Error(`Nothing to stand in the world for ${q}`)
      const p = Object.assign({ x: 0, y: 0, z: 0, height: 1, facing: 1 }, opt2)
      const ov = node.parentNode && node.parentNode.hasAttribute && node.parentNode.hasAttribute('data-ov') ? node.parentNode : null
      const box = node.getBBox()
      const tall = Math.max(1, -box.y)
      const a = actor(null, { pos: { x: p.x, y: p.y, z: p.z, size: 1, face: p.facing }, shadow: p.shadow, foot: p.foot || (box.width / tall) * p.height * 0.42 })
      a.home = { y: p.y }
      a.unit = tall / p.height
      a.outline = p.shadow === false ? [] : outlineOf(node)
      const spot = svg('g', {})
      a.spot = spot
      if (ov) { a.holder.appendChild(ov); ov.insertBefore(spot, node); spot.appendChild(node) } else { a.holder.appendChild(spot); spot.appendChild(node) }
      const api = moves(a, { node, face(dir, { at = 0, dur = 0.25 } = {}) { tl.to(a.pos, { face: dir, duration: dur, ease: 'sine.inOut' }, at); return api } })
      return api
    }
    function outlineOf(node) {
      const out = []
      const list = [node, ...node.querySelectorAll('*')].filter((e) => typeof e.getPointAtLength === 'function').slice(0, 60)
      const inv = node.getCTM && node.getCTM() ? node.getCTM().inverse() : null
      for (const e of list) {
        const st = getComputedStyle(e)
        if (e.closest('defs,clipPath,mask') || (st.fill === 'none' && st.stroke === 'none') || +st.opacity < 0.5 || e.hasAttribute('data-noshadow')) continue
        let len = 0
        try { len = e.getTotalLength() } catch { continue }
        if (len < 4) continue
        const m = inv && e.getCTM() ? inv.multiply(e.getCTM()) : null
        const pts = []
        const n = Math.round(clamp(len / 24, 8, 40))
        for (let i = 0; i < n; i++) { let q = e.getPointAtLength((i / n) * len); if (m) q = q.matrixTransform(m); pts.push([q.x, q.y]) }
        if (st.fill === 'none') { const w = parseFloat(st.strokeWidth) / 2 || 2; out.push([...pts.map((q) => [q[0] - w, q[1] - w * 0.4]), ...pts.slice().reverse().map((q) => [q[0] + w, q[1] + w * 0.4])]) } else out.push(pts)
      }
      return out
    }

    // ---- one frame -------------------------------------------------------------
    const add = (type, defaults) => (spec) => {
      const b = Object.assign({ type, x: 0, z: 0, y: 0, id: `${o.seed}-${type}-${things.length}` }, defaults, spec)
      things.push(b)
      return b
    }
    function paint(t) {
      const jx = (o.drift ? Math.sin(t * 0.7 + seed) * 0.0016 * o.drift : 0) + (cam.shake ? jit(Math.floor(t * 24), 3) * cam.shake * 0.002 : 0)
      const jy = (o.drift ? Math.sin(t * 0.53 + seed * 2) * 0.0012 * o.drift : 0) + (cam.shake ? jit(Math.floor(t * 24), 9) * cam.shake * 0.002 : 0)
      V.aim(cam, jx, jy)
      const focus = cam.focus || V.reach
      const g = G0
      g.setTransform(sc, 0, 0, sc, 0, 0)
      g.lineJoin = 'round'
      sky(g, t)
      const list = []
      for (const b of things) { if (b.hidden) continue; const c = V.cam(b.x, (b.y || 0) + (b.h || b.size || b.r || 1) / 2, b.z); const d = b.type === 'hills' || b.type === 'skyline' || b.type === 'shell' ? b.z - V.p[2] : c[2]; if (d + (b.w || b.size || 1) + (b.d || 0) < NEAR) continue; list.push({ b, d: d - (b.front || 0) }) }
      list.sort((p, q) => q.d - p.d)
      const edge = focus * 1.55 + 1.2
      const room = list.filter((x) => x.b.type === 'shell')
      drawGround(g, t)
      for (const x of room) shell(g, x.b, t)
      shadows(g, t)
      const solid = list.filter((x) => x.b.type !== 'shell')
      let i = 0
      const cast = actors.map((a) => ({ a, d: V.cam(a.pos.x, a.pos.y + 0.5, a.pos.z)[2] })).sort((p, q) => q.d - p.d)
      const deepest = cast.length ? cast[0].d : 0
      while (i < solid.length && solid[i].d > edge) { DRAW[solid[i].b.type](g, solid[i].b, t); i++ }
      if (o.blur > 0.02) for (let j = i; j < solid.length && solid[j].d > edge * 0.8; j++) if (solid[j].d > deepest) DRAW[solid[j].b.type](g, solid[j].b, t)
      const amount = clamp(o.blur) * 30
      if (amount > 0.5) haze(g, focus, edge, amount)
      const near = Math.max(0.3, focus * 0.45)
      const mixed = [...solid.slice(i).map((x) => ({ d: x.d, b: x.b })), ...cast.map((x) => ({ d: x.d, a: x.a }))].sort((p, q) => q.d - p.d)
      let cur = g
      let slot = 0
      let z = 1
      for (const f of fronts) f.used = false
      for (const it of mixed) {
        if (it.a) { place(it.a, z++, focus, amount); cur = null; continue }
        if (!cur) {
          const f = front(slot++)
          f.used = true
          f.c.style.zIndex = z++
          cur = f.g
          cur.setTransform(sc, 0, 0, sc, 0, 0)
          cur.clearRect(0, 0, W, H)
          cur.lineJoin = 'round'
        }
        if (it.d < near && amount > 1 && it.d > NEAR) blurOne(cur, it.b, t, clamp((focus / it.d - 1) * amount * 0.35, 0, 26))
        else {
          // Things crossing the edge of the focus fade between their sharp and soft versions.
          const sharp = it.d > edge * 0.8 && it.d > deepest && o.blur > 0.02 ? clamp((edge - it.d) / (edge * 0.2)) : 1
          if (sharp > 0.98) DRAW[it.b.type](cur, it.b, t)
          else if (sharp > 0.02) {
            if (!spare) spare = brush(layer(0))
            spare.setTransform(sc, 0, 0, sc, 0, 0)
            spare.clearRect(0, 0, W, H)
            spare.lineJoin = 'round'
            DRAW[it.b.type](spare, it.b, t)
            cur.globalAlpha = sharp
            cur.drawImage(spare.canvas, 0, 0, W, H)
            cur.globalAlpha = 1
          }
        }
      }
      for (const f of fronts) f.c.style.display = f.used ? 'block' : 'none'
    }
    /**
     * Blurs a small canvas in place. Not every system offers this, so it is built from many faint copies laid side by side,
     * first across and then down. A full picture is averaged copy by copy, which keeps its colours exact.
     */
    const scratch = new Map()
    function blur(s, r, full) {
      const { width: w, height: h } = s.c
      const key = `${w}x${h}`
      if (!scratch.has(key)) scratch.set(key, small(s.k))
      const t = scratch.get(key)
      const n = clamp(Math.ceil((r * 4.8) / 1.25), 2, 24) | 1
      const taps = Array.from({ length: n }, (_, i) => (i / (n - 1) - 0.5) * 4.8 * r).sort((a, b) => Math.abs(a) - Math.abs(b))
      const weight = taps.map((d) => Math.exp((-d * d) / (2 * r * r)))
      const all = weight.reduce((a, b) => a + b, 0)
      const run = (from, to, x, y) => {
        to.save()
        to.setTransform(1, 0, 0, 1, 0, 0)
        let sum = 0
        taps.forEach((d, i) => {
          sum += weight[i]
          to.globalCompositeOperation = i === 0 ? 'copy' : full ? 'source-over' : 'lighter'
          to.globalAlpha = weight[i] / (full ? sum : all)
          to.drawImage(from, d * x, d * y)
        })
        to.restore()
      }
      run(s.c, t.g, 1, 0)
      run(t.c, s.g, 0, 1)
    }
    /** Softens everything beyond the focus, more with distance. */
    function haze(g, focus, edge, amount) {
      const s = soft.g
      s.setTransform(1, 0, 0, 1, 0, 0)
      s.globalCompositeOperation = 'copy'
      s.imageSmoothingQuality = 'medium'
      s.drawImage(back, 0, 0, soft.c.width, soft.c.height)
      blur(soft, Math.max(1.5, (amount * 0.5) / soft.k), true)
      s.globalCompositeOperation = 'destination-in'
      const y1 = G ? rowAt(focus * 1.15 + 0.4) / soft.k : soft.c.height
      const y0 = G ? rowAt(edge) / soft.k : soft.c.height
      const gr = s.createLinearGradient(0, Math.min(y0, y1 - 1), 0, y1)
      gr.addColorStop(0, 'rgba(0,0,0,1)')
      gr.addColorStop(1, 'rgba(0,0,0,0)')
      s.fillStyle = gr
      s.fillRect(0, 0, soft.c.width, soft.c.height)
      s.globalCompositeOperation = 'source-over'
      const rows = clamp(Math.ceil(y1) + 1, 1, soft.c.height)
      g.drawImage(soft.c, 0, 0, soft.c.width, rows, 0, 0, W, rows * soft.k)
    }
    function blurOne(g, b, t, r) {
      const s = soft2.g
      s.setTransform(1, 0, 0, 1, 0, 0)
      s.clearRect(0, 0, soft2.c.width, soft2.c.height)
      s.setTransform(1 / soft2.k, 0, 0, 1 / soft2.k, 0, 0)
      s.lineJoin = 'round'
      DRAW[b.type](s, b, t)
      if (r > 1) blur(soft2, r / soft2.k, false)
      g.drawImage(soft2.c, 0, 0, W, H)
    }
    function place(a, z, focus, amount) {
      const p = a.pos
      const q = V.see(p.x, p.y, p.z)
      const st = a.holder.style
      if (!q || p.alpha <= 0.002) { st.display = 'none'; return }
      st.display = 'block'
      st.zIndex = z
      const k = (q[2] / a.unit) * p.size
      const f = a.fig ? 1 : p.face
      const w = Math.sign(f || 1) * Math.max(0.1, Math.abs(f))
      a.spot.setAttribute('transform', `translate(${q[0].toFixed(2)} ${q[1].toFixed(2)}) rotate(${(p.tilt || 0).toFixed(3)}) scale(${(k * w * (1 + p.squash * 0.6)).toFixed(5)} ${(k * (1 - p.squash)).toFixed(5)})`)
      st.opacity = p.alpha
      const c = q[3] > focus ? clamp(1 - focus / q[3]) * amount * 0.5 : clamp(focus / q[3] - 1, 0, 1.2) * amount * 0.4
      const soften = Math.max(0, c - amount * 0.13)
      st.filter = [soften > 0.7 ? `blur(${soften.toFixed(1)}px)` : '', L.grade || ''].join(' ').trim()
    }
    function shell(g, b, t) {
      // Inside of a room: back wall and two sides, seen from within.
      const [hw, hd] = [b.w / 2, b.d / 2]
      const mk = (O, U, n, w) => wallOf(O, U, n, w, b.h)
      const list = [
        ['back', mk([b.x - hw, 0, b.z + hd], [1, 0, 0], [0, 0, -1], b.w), 0.92],
        ['left', mk([b.x - hw, 0, b.z - hd], [0, 0, 1], [1, 0, 0], b.d), 0.62],
        ['right', mk([b.x + hw, 0, b.z + hd], [0, 0, -1], [-1, 0, 0], b.d), 0.4]
      ]
      for (const [name, q, k] of list) {
        const depth = Math.max(1, V.cam(...q.p(q.w / 2, 1))[2])
        poly(g, rect(q, 0, 0, q.w, q.h), css(tone(b.color, k)), 0, depth)
        texture(g, q, b.texture, b.color, k, hash(b.id))
        if (b.panel) poly(g, rect(q, 0, 0, q.w, 1.05, 0.01), css(tone(b.panel, k)), 0.7, depth)
        poly(g, rect(q, 0, 0, q.w, 0.16, 0.03), css(tone(b.trim, k)), 0.8, depth)
        poly(g, rect(q, 0, 0, q.w, q.h), null, 1, depth)
        for (const m of b.marks) if ((m.on || 'back') === name) {
          const u = q.w / 2 + (m.x || 0)
          if (m.window) windowOn(g, q, u - m.w / 2, m.y, m.w, m.h, b, k, depth)
          else if (m.door) doorOn(g, q, u, { h: 2.6, floors: 1, doorColor: m.color, trim: b.trim }, k, depth)
          else { poly(g, rect(q, u - m.w / 2, m.y, u + m.w / 2, m.y + m.h, 0.03), css(tone(m.color || '#fff', k)), 0.9, depth); if (m.text) label(g, q, u, m, k) }
        }
      }
    }

    const w = {
      cam, view: V, light: L,
      box: add('box', { w: 1, h: 1, d: 1, turn: 0, color: '#c98a4a', texture: null, marks: [] }),
      house: add('house', { w: 5, h: 3, d: 4, turn: 0, color: '#efe6d2', roof: '#b4553c', roofKind: 'gable', roofH: 1.7, ridge: 'x', floors: 1, windows: 2, door: 'middle', doorColor: '#7a3b22', shutters: null, trim: '#f6f1e4', base: null, chimney: false, texture: 'brick', marks: [] }),
      drum: add('drum', { r: 0.5, h: 1, color: '#b98a55', bands: [] }),
      cone: (spec) => add('drum', { r: 0.8, h: 1.4, top: 0, color: '#c94f3a', bands: [] })(spec),
      ball: add('ball', { r: 0.4, color: '#d9433a' }),
      tree: add('tree', { size: 1.4, kind: 'round' }),
      bush: add('bush', { size: 1 }),
      rock: add('rock', { size: 0.8 }),
      lamp: add('lamp', { h: 3.2, color: '#2f3b46' }),
      reeds: add('reeds', { count: 14, w: 1.2, h: 1.1, shadow: false }),
      tent: add('tent', { w: 2.6, d: 2.6, h: 2, color: '#e2d3ab' }),
      cutout: add('cutout', { points: [], color: '#8fbf5a', shadow: false }),
      hills: add('hills', { z: 60, height: 8, color: '#7fb24a', rough: 0, shadow: false }),
      skyline: add('skyline', { z: 45, width: 60, count: 12, height: 14, color: '#8d93a8', shadow: false }),
      flag: add('flag', { h: 3.4, w: 1.3 }),
      smoke: add('smoke', { size: 1, rise: 2.4, wind: 0.5, count: 7, speed: 0.32, color: '#e9e4e4', alpha: 0.95, shadow: false }),
      draw: (spec, fn) => add('custom', { w: 1, h: 1, shadow: false })(Object.assign({}, spec, { draw: fn })),
      room: (spec) => add('shell', { w: 7, d: 7, h: 9, color: '#e8d9b8', trim: '#fbf5e6', panel: null, texture: null, marks: [], shadow: false })(spec),
      cloud: (spec) => { const b = Object.assign({ x: 0, y: 26, z: 90, size: 6, speed: 0.35 }, spec); skyThings.push(b); return b },
      patch: (spec) => { const b = Object.assign({ x: 0, z: 0, w: 3, d: 3, turn: 0, kind: 'dirt' }, spec); if (!GROUND[b.kind] && !/^#|rgb/.test(b.kind)) bad('ground', b.kind, GROUND); flats.push(b); return b },
      /** Open water from z out to the horizon. */
      sea: ({ z = 4, kind = 'water' } = {}) => w.patch({ kind, x: 0, z: z + 1500, w: 6000, d: 3000 }),
      road: ({ x = 0, w: wide = 4, z0 = -20, z1 = 80, dashes = true } = {}) => {
        const b = { x, z: (z0 + z1) / 2, w: wide, d: z1 - z0, turn: 0, kind: 'road' }
        flats.push(b)
        if (dashes) flats.push({ draw: (g) => { for (let z = Math.ceil(Math.max(z0, V.p[2]) / 2) * 2; z < Math.min(z1, V.p[2] + 60); z += 2) poly(g, [[b.x - 0.07, 0.003, z], [b.x + 0.07, 0.003, z], [b.x + 0.07, 0.003, z + 1.1], [b.x - 0.07, 0.003, z + 1.1]], groundC('#f3ecd2'), 0, 5) } })
        return b
      },
      rails: ({ x = 0, z0 = -10, z1 = 50, gauge = 1.4 } = {}) => {
        const b = { x }
        flats.push({ draw: (g) => {
          const end = Math.min(z1, V.p[2] + 46)
          for (let z = end; z > Math.max(z0, V.p[2] - 1); z -= 0.7) { const d = V.cam(b.x, 0, z)[2]; if (d < 0.2) continue; const hw = gauge * 0.72; poly(g, [[b.x - hw, 0.06, z], [b.x + hw, 0.06, z], [b.x + hw, 0.06, z + 0.24], [b.x - hw, 0.06, z + 0.24]], groundC('#b58a52'), 0.8, d); poly(g, [[b.x - hw, 0, z], [b.x + hw, 0, z], [b.x + hw, 0.06, z], [b.x - hw, 0.06, z]], groundC('#7d5a30'), 0.8, d) }
          for (const s of [-1, 1]) { const u = b.x + (s * gauge) / 2; const a = Math.max(z0, V.p[2] + 0.2); poly(g, [[u - 0.05, 0.16, a], [u + 0.05, 0.16, a], [u + 0.05, 0.16, end], [u - 0.05, 0.16, end]], groundC('#5b6470'), 1, 5); poly(g, [[u - 0.05 * s, 0.06, a], [u - 0.05 * s, 0.16, a], [u - 0.05 * s, 0.16, end], [u - 0.05 * s, 0.06, end]], groundC('#2b3138'), 0.6, 5) }
        } })
        return b
      },
      fence: ({ from: a, to: b, h = 0.95, color = '#f2ead8', gap = 1.2, pickets = false }) => {
        const l = Math.hypot(b[0] - a[0], b[1] - a[1])
        const n = Math.max(1, Math.round(l / gap))
        const turn = -Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD
        const out = []
        for (let i = 0; i <= n; i++) out.push(w.box({ x: lerp(a[0], b[0], i / n), z: lerp(a[1], b[1], i / n), w: 0.12, d: 0.12, h, color, turn }))
        for (let i = 0; i < n; i++) for (const y of [0.34, 0.72]) out.push(w.box({ x: lerp(a[0], b[0], (i + 0.5) / n), z: lerp(a[1], b[1], (i + 0.5) / n), y: h * y, w: l / n, d: 0.05, h: 0.1, color, turn, front: -0.01 }))
        if (pickets) { const m = Math.round(l / 0.24); for (let i = 0; i <= m; i++) out.push(w.box({ x: lerp(a[0], b[0], i / m), z: lerp(a[1], b[1], i / m), w: 0.12, d: 0.03, h: h * 1.05, color, turn, front: 0.02 })) }
        return out
      },
      table: ({ x = 0, z = 0, w: wide = 1.6, d = 0.8, h = 0.78, color = '#a86b38' } = {}) => {
        for (const i of [-1, 1]) for (const j of [-1, 1]) w.box({ x: x + i * (wide / 2 - 0.08), z: z + j * (d / 2 - 0.08), w: 0.09, d: 0.09, h: h - 0.07, color })
        return w.box({ x, z, y: h - 0.07, w: wide, d, h: 0.08, color, front: 0.02 })
      },
      /** Move the camera: from and look are [x, y, z] in metres. */
      camera: (to, { at = 0, dur = 2, ease = 'sine.inOut' } = {}) => {
        const v = { duration: Math.max(0.01, dur), ease }
        if (to.from) [v.x, v.y, v.z] = to.from
        if (to.look) [v.lx, v.ly, v.lz] = to.look
        for (const k of ['fov', 'focus', 'shake']) if (to[k] !== undefined) v[k] = to[k]
        tl.to(cam, v, at)
        return w
      },
      figure: (who, opt2) => person(who, opt2, (host, p) => ctx.figure(host, who, Object.assign({ look: 'toon' }, p))),
      animal: (kind, opt2) => person((opt2 && opt2.name) || kind, Object.assign({ height: ANIMAL[kind] || 0.6 }, opt2), (host, p) => RM.toon.makeAnimal(ctx, host, kind, p)),
      stand,
      /** Where a point in the set is in the frame right now: x, y and px per metre. */
      project: (x, y, z) => V.see(x, y, z)
    }
    const c0 = o.clouds == null ? (o.time === 'night' ? 1 : 3) : o.clouds
    for (let i = 0; i < c0; i++) w.cloud({ x: (jit(seed, i) * 0.5 + (i - (c0 - 1) / 2)) * 19, y: 17 + (jit(seed + 7, i) + 1) * 8, z: 84 + i * 6, size: 3.6 + (jit(seed + 3, i) + 1) * 1.3 })
    const hills = o.hills == null ? 'soft' : o.hills
    const green = { snow: ['#dfe9f4', '#c9d8ea'], sand: ['#d9b878', '#c79c5a'], dry: ['#c9a24c', '#b98f3e'], space: ['#77717f', '#8b8594'] }[o.ground] || ['#6fa93e', '#8cc06a']
    if (hills === 'soft') { w.hills({ z: 110, height: 13, color: green[1], id: `${o.seed}h1` }); w.hills({ z: 62, height: 5.5, color: green[0], id: `${o.seed}h2` }) } else if (hills === 'mountains') { w.hills({ z: 130, height: 34, color: '#8593b8', rough: 1, id: `${o.seed}h1` }); w.hills({ z: 64, height: 6, color: green[0], id: `${o.seed}h2` }) }
    ctx.onLate(paint)
    return w
  }
  const ANIMAL = { dog: 0.85, cat: 0.42, fox: 0.6, wolf: 0.95, horse: 2.2, cow: 1.7, pig: 0.85, sheep: 1, bear: 1.5, lion: 1.25, elephant: 3, bird: 0.32 }
  function bad(what, got, from) { throw new Error(`Unknown ${what} "${got}". Known: ${Object.keys(from).join(', ')}`) }
  RM.world = { times: Object.keys(TIMES), grounds: Object.keys(GROUND) }
  RM.extras.push((ctx) => { ctx.world = (opt) => makeWorld(ctx, opt || {}) })
})()
