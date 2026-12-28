/**
 * Frame Studio heads: invented people from close up, out of pieces that melt into one skin. They blink, look, speak and grow old.
 * Only loaded for films that ask for one.
 *
 * size-exception: one person is one function, the pieces of a face depend on each other.
 */
;(function () {
  'use strict'
  const RM = window.RM
  const DATA = window.RM_DATA
  const { mulberry } = RM.util
  const HAIR = ['none', 'short', 'back', 'crop', 'ring', 'bob', 'long', 'bun', 'curly']
  const BEARD = ['none', 'stubble', 'moustache', 'walrus', 'handlebar', 'full']
  const HAT = ['none', 'bowler', 'fedora', 'flatcap', 'tophat', 'scarf']
  const COLLAR = ['none', 'shirt', 'suit', 'coat', 'roll', 'dress', 'scarf']
  /**
   * A human head out of melting pieces, with eyes that look and blink and a mouth that speaks. One unit is ten centimetres (use
   * `grow: 0.1` in a set of metres), 0 0 0 lies between the eyes, the face looks to +z.
   *
   * Options, 0 to 1 unless something else is said: `id` (the same id shares its shapes), `age` in years, `soft` (0 broad bones, 1
   * fine ones), `width` 0.9 to 1.1, `jaw chin nose hook cheeks lips brows`, `ears eyes neck` as sizes around 1, `bend` how
   * crooked, `hair` none short back crop ring bob long bun curly, `part` `recede` `fringe` `grey`, `beard` none stubble moustache walrus
   * handlebar full, `hat` none bowler fedora flatcap tophat scarf, `glasses`, `collar` none shirt suit coat roll dress scarf, colours
   * `skin hairColor browColor lipColor eyeColor hatColor bandColor coat lapel shirt tie scarf`, `fabric` and `stuff`, `cell` 0.02 for a
   * portrait to 0.035 for a small figure, `mouths` [[open, smile], …]: each one is a shape of its own, about 0.2 seconds of work.
   *
   * It gives back `node` (the head: turn tip lean, around the top of the neck), `base` (all of it: x y z turn grow show in), `bust`
   * (shoulders), `state` with numbers for the timeline: lookX lookY -1 to 1, lids 0 shut 1 normal 1.2 wide, squint, brow -1 stern 1
   * startled, sad, open and smile (the nearest of `mouths` is shown), and `to(numbers, { at, dur })`, `blink(at)`, `say([[at, open, smile]])`.
   */
  function humanHead(s, m, given = {}) {
    const o = { id: 'head', age: 40, soft: 0, width: 1, jaw: 0.5, chin: 0.5, nose: 0.5, hook: 0, cheeks: 0.5, lips: 0.5, ears: 1, brows: 0.5, eyes: 1, bend: 0.35, neck: 1, cell: 0.024, mouths: [[0, 0]], hair: 'short', beard: 'none', hat: 'none', glasses: false, collar: 'suit', stuff: 'skin', fabric: 'cloth', skin: '#d9a884', hairColor: '#3a2a20', browColor: null, lipColor: null, eyeColor: '#5b4a36', hatColor: '#33302e', bandColor: '#151312', coat: '#3b3d45', shirt: '#f1ebdd', tie: '#7a2a22', seed: 3, x: 0, y: 0, z: 0, turn: 0, tip: 0, lean: 0, grow: 1, ...given }
    const { skin, body, limb } = m; const mix = (a, b, k) => a + (b - a) * k;
    const old = Math.max(0, Math.min(1, (o.age - 35) / 45)); const w = o.width; const S = o.soft
    // One sum for all pieces, written out for speed: eggs, limbs and freely shaped ones. A piece that cuts is taken away softly.
    const E = (c, r, k = 0.12, cut = false) => ({ kind: 0, a: c[0], b: c[1], c: c[2], d: 1 / r[0], e: 1 / r[1], f: 1 / r[2], g: 0, h: Math.min(...r), i: 0, fn: null, k, cut, mid: false })
    const L = (p, q, r, r2 = r, k = 0.12, cut = false) => { const d = q.map((v, i) => v - p[i]); return { kind: 1, a: p[0], b: p[1], c: p[2], d: d[0], e: d[1], f: d[2], g: 1 / (d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1e-9), h: r, i: r2 - r, fn: null, k, cut, mid: false } }
    const F = (fn, k = 0.12, cut = false, mid = false) => ({ kind: 2, a: 0, b: 0, c: 0, d: 0, e: 0, f: 0, g: 0, h: 0, i: 0, fn, k, cut, mid })
    const far = (p, x, y, z) => {
      if (p.kind === 0) { const u = (x - p.a) * p.d; const v = (y - p.b) * p.e; const w0 = (z - p.c) * p.f; const q = Math.sqrt(u * u + v * v + w0 * w0); const n = Math.sqrt(u * u * p.d * p.d + v * v * p.e * p.e + w0 * w0 * p.f * p.f); return n > 1e-6 ? (q * (q - 1)) / n : -p.h }
      if (p.kind === 1) { const u = x - p.a; const v = y - p.b; const w0 = z - p.c; let n = (u * p.d + v * p.e + w0 * p.f) * p.g; n = n < 0 ? 0 : n > 1 ? 1 : n; const a = u - p.d * n; const b = v - p.e * n; const c = w0 - p.f * n; return Math.sqrt(a * a + b * b + c * c) - p.h - p.i * n }
      return p.fn(x, y, z)
    }
    // Space is asked in small cubes: each one only knows the pieces that can matter in it.
    const all = (list, warp = true) => {
      const cubes = new Array(64000); const Q = 0.25; const R = Q * 0.87 * 1.3; const bent = warp ? o.bend * 0.045 : 0
      const cube = (key, i, j, k) => {
        const x = (i + 0.5) * Q; const y = (j + 0.5) * Q; const z = (k + 0.5) * Q; const v = list.map((p) => far(p, p.mid ? x : Math.abs(x), y, z)); let least = 9; list.forEach((p, n) => { if (!p.cut) least = Math.min(least, v[n]) })
        const l = list.filter((p, n) => (p.cut ? v[n] - R < p.k + 0.06 : v[n] - R < least + R + p.k)); cubes[key] = l; return l
      }
      return (x0, y, z) => {
        const X = bent ? x0 - bent * Math.sin(y * 1.9 + 0.5) : x0; const ax = X < 0 ? -X : X; const i = Math.floor(X / Q); const j = Math.floor(y / Q); const k = Math.floor(z / Q); const key = (i + 20) * 1600 + (j + 20) * 40 + k + 20
        const l = cubes[key] || cube(key, i, j, k); let v = 9
        for (let n = 0; n < l.length; n++) { const p = l[n]; const q = far(p, p.mid ? X : ax, y, z); if (p.cut) { const h = p.k - Math.abs(v + q); v = (v > -q ? v : -q) + (h > 0 ? (h * h) / p.k * 0.25 : 0) } else { const h = p.k - Math.abs(v - q); v = (v < q ? v : q) - (h > 0 ? (h * h) / p.k * 0.25 : 0) } }
        return v
      }
    }
    const mid = (p) => Object.assign(p, { mid: true })
    // Grey hair is light hair. On the way there some strands are ahead of others.
    const greyed = (c, k) => '#' + [1, 3, 5].map((i, j) => Math.round(mix(parseInt(c.slice(i, i + 2), 16), [214, 210, 203][j], Math.min(1, k))).toString(16).padStart(2, '0')).join('')
    const strands = o.grey ? (x, y, z) => { const a = 1 - 0.75 * Math.sqrt(o.grey * (1.12 - o.grey)) * (0.5 + 0.5 * Math.sin(x * 40 + z * 23 + y * 5)); return [a, a, a] } : undefined
    const base = m.group({ x: o.x, y: o.y, z: o.z, turn: o.turn, grow: o.grow, in: o.in }); const node = m.group({ name: o.name, in: base, tip: o.tip, lean: o.lean, pivot: [0, -1.1, -0.28] }); const bust = m.group({ in: base })
    const tuck = m.group({ in: node })

    // ---- the skull, the face, the ears ----
    const ex = 0.318 * mix(1, w, 0.6); const ey = 0; const ez = 0.675; const er = 0.146 * o.eyes
    const jw = mix(0.4, 0.54, o.jaw) * w * mix(1, 0.9, S); const nl = mix(0.86, 1.2, o.nose) * mix(1, 0.88, S); const cz = mix(0.7, 0.86, o.chin)
    const skull = [
      E([0, 0.36, -0.12], [0.74 * w, 0.79, 0.9]), E([0, 0.38, mix(0.26, 0.31, S)], [0.63 * w, 0.54, 0.57], 0.24), E([0, -0.22, 0.28], [0.54 * w, 0.66, 0.53], 0.2),
      L([0.55 * w, -0.18, 0.02], [jw, -0.72, 0.04], 0.13, 0.14, 0.2), L([jw, -0.72, 0.04], [0.14, -1.0, 0.63], 0.14, 0.12, 0.2), E([0, -0.78, 0.28], [0.44 * w, 0.27, 0.46], 0.2),
      E([0, -0.62, 0.6], [0.3, 0.27, 0.3], 0.2), E([0, -1.0, cz], [mix(0.21, 0.15, S), 0.15, 0.17], 0.16),
      // The neck, with the two cords that make it a neck.
      L([0, -0.7, -0.2], [0, -2.2, -0.42], 0.46 * o.neck * mix(1, 0.86, S), 0.52 * o.neck * mix(1, 0.84, S), 0.16), L([0.52 * w, -0.52, -0.24], [0.13, -2.1, mix(0.1, -0.02, S)], 0.09, 0.07, 0.18)
    ]
    if (S < 0.5) skull.push(E([0, -1.45, 0.19], [0.06, 0.13, 0.08], 0.16))
    const brow = [L([0.1, 0.15, 0.8], [0.45 * w, 0.17, 0.6], mix(0.08, 0.045, S), 0.055, 0.12)]
    const nose = [
      L([0, 0.1, 0.81], [0, -0.16 + o.hook * 0.04, 0.8 + 0.13 * nl + o.hook * 0.05], 0.05, 0.055, 0.1), L([0, -0.16 + o.hook * 0.04, 0.8 + 0.13 * nl + o.hook * 0.05], [0, -0.35 - o.hook * 0.05, 0.8 + 0.25 * nl], 0.055, 0.075, 0.08),
      E([0, -0.36 - o.hook * 0.05, 0.8 + 0.26 * nl], [0.085, 0.075, 0.085], 0.06), E([0.115 * mix(1, 0.9, S), -0.4, 0.92], [0.062, 0.062, 0.1], 0.06), L([0, -0.42, 1.0], [0, -0.47, 0.88], 0.035, 0.04, 0.05)
    ]
    const ear = (() => {
      const [c, st] = [Math.cos(0.5), Math.sin(0.5)]; const k = o.ears
      const rim = [[0.03, 0.02, 0.1], [0.03, 0.14, 0.13], [0.035, 0.26, 0.07], [0.04, 0.29, -0.04], [0.04, 0.2, -0.14], [0.04, 0.02, -0.165], [0.03, -0.16, -0.11], [0.02, -0.25, 0]].map((p) => [p[0], p[1] * k, p[2] * k])
      const parts = [E([0, 0, 0], [0.035, 0.3 * k, 0.17 * k], 0.05), E([0, -0.25 * k, 0.05 * k], [0.035, 0.09 * k, 0.07 * k], 0.05), E([0.05, -0.04 * k, 0.03 * k], [0.055, 0.14 * k, 0.085 * k], 0.03, true), ...rim.slice(1).map((p, i) => L(rim[i], p, 0.032, 0.03, 0.022)), L([0.04, 0.15 * k, -0.03], [0.045, -0.06 * k, -0.09 * k], 0.026, 0.026, 0.02), L([0.04, -0.1 * k, 0.09 * k], [0.04, -0.05 * k, 0.1 * k], 0.035, 0.035, 0.02), E([-0.05, -0.02, 0.02], [0.08, 0.2, 0.11], 0.05)].map((p) => mid(p)); const sum = all(parts, false)
      return (x, y, z) => { const a = x - 0.715 * w; const b0 = y + 0.2; const d0 = z + 0.06; const b = b0 * 0.985 + d0 * 0.17; const d1 = d0 * 0.985 - b0 * 0.17; return sum(a * c + d1 * st, b, d1 * c - a * st) }
    })()
    const ears = o.ears ? [F((x, y, z) => { const a = x - 0.76 * w; const b = y + 0.2; const c = z + 0.06; const d = Math.sqrt(a * a + b * b + c * c) - 0.42 * o.ears; return d > 0.1 ? d : ear(x, y, z) }, 0.06)] : []
    const sockets = [E([ex, 0.012, 0.99], [0.22, 0.168, 0.295], 0.12, true)]
    const nostril = E([0.06, -0.455, 0.985], [0.034, 0.026, 0.055], 0.03, true)
    // Years: hollows under the cheekbones, bags, the fold from nose to mouth, a softer jaw.
    const years = S < 0.5 ? [E([0.62 * w, -0.52, 0.62], [0.14, 0.26, 0.2], 0.24, true)] : []
    if (old > 0) years.push(E([ex + 0.01, -0.165, 0.735], [0.15, 0.045 + 0.02 * old, 0.05 + 0.025 * old], 0.07), L([0.38, -0.86, 0.5], [0.3, -1.0, 0.46], 0.05 + 0.07 * old, 0.06, 0.2), ...(old > 0.3 ? [L([0, 0.4, 0.875], [0.3, 0.42, 0.79], 0.008 + 0.008 * old, 0.008, 0.035, true), L([0, 0.53, 0.875], [0.32, 0.55, 0.76], 0.008 + 0.008 * old, 0.008, 0.035, true), L([0.05, 0.1, 0.92], [0.07, 0.25, 0.92], 0.01, 0.012, 0.035, true), L([ex + 0.2, 0.0, 0.66], [ex + 0.32, 0.06, 0.52], 0.012, 0.006, 0.03, true), L([ex + 0.19, -0.05, 0.66], [ex + 0.31, -0.1, 0.54], 0.012, 0.006, 0.03, true)] : []))

    const face = (open, smile) => {
      const cx = 0.235 * mix(1, 0.92, S) + smile * 0.05 - open * 0.03; const cy = -0.7 + smile * 0.055 - open * 0.05; const full = mix(0.7, 1.3, o.lips) * mix(0.84, 1.08, S); const up = smile * 0.06; const wide = Math.max(0, smile)
      const cheek = [L([0.4 * w, -0.2 + up * 0.5, 0.56], [0.63 * w, -0.1, 0.02], mix(0.1, 0.14, o.cheeks), 0.12, 0.24), E([0.3 * w, -0.44 + up, 0.56 + 0.03 * wide], [0.24, 0.26 + 0.02 * wide, 0.24], 0.2)]
      const fold = [L([0.17, -0.42, 0.93], [cx + 0.075, cy + 0.02, 0.8], 0.014 + 0.012 * old + 0.01 * wide, 0.012, 0.05, true)]
      const gap = [L([0, -0.7 - open * 0.02, 1.02], [cx * 0.6, cy + 0.008, 0.97], 0.012, 0.012, 0.025, true), L([cx * 0.6, cy + 0.008, 0.97], [cx + 0.02, cy, 0.84], 0.012, 0.016, 0.03, true)]
      const lips = [
        L([0, -0.652, 0.945], [0.075, -0.642, 0.94], 0.03 * full, 0.034 * full, 0.045), L([0.075, -0.642, 0.94], [cx, cy + 0.01, 0.815], 0.034 * full, 0.014, 0.045),
        L([0, -0.768 - open * 0.27, 0.93 - open * 0.07], [0.1, -0.758 - open * 0.25, 0.915 - open * 0.07], 0.045 * full, 0.04 * full, 0.045), L([0.1, -0.758 - open * 0.25, 0.915 - open * 0.07], [cx, cy - 0.005, 0.81], 0.04 * full, 0.014, 0.045)
      ]
      const drop = skull.map((p) => p); drop[7] = E([0, -1.0 - open * 0.2, cz - open * 0.06], [mix(0.21, 0.15, S), 0.15, 0.17], 0.16); drop[4] = L([jw, -0.72, 0.04], [0.14, -1.0 - open * 0.17, 0.63 - open * 0.05], 0.14, 0.12, 0.2)
      const hollow = open > 0.03 ? [E([0, -0.71 - open * 0.125, 0.92], [cx * 0.86, 0.03 + 0.115 * open, 0.34], 0.03, true)] : gap
      return { f: all([...drop, ...brow, ...cheek, ...ears, ...sockets, ...nose, ...years, nostril, ...(o.beard === 'full' ? [] : fold), ...lips, ...hollow]), cx, cy }
    }
    const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255); const [sr, lr] = [rgb(o.skin), rgb(o.lipColor || (S > 0.4 ? '#b0594d' : '#b5735f'))]; const lipMul = lr.map((v, i) => Math.min(1.4, (v / sr[i]) ** 2.2))
    // What stays dark whatever the light does: the bowl and the groove of the ear, and the lines that the years have drawn.
    const lines = old > 0 ? [
      [[-0.32, 0.41, 0.8], [0.0, 0.385, 0.89]], [[0.0, 0.385, 0.89], [0.36, 0.42, 0.78]], [[-0.3, 0.55, 0.76], [0.06, 0.53, 0.85]], [[0.06, 0.53, 0.85], [0.33, 0.56, 0.75]], ...(old > 0.6 ? [[[-0.2, 0.68, 0.72], [0.24, 0.69, 0.71]]] : []), [[0.055, 0.09, 0.9], [0.075, 0.24, 0.9]], ...(old > 0.45 ? [[[-0.06, 0.1, 0.9], [-0.07, 0.2, 0.9]]] : []),
      ...[-1, 1].flatMap((i) => [[[i * (ex + 0.21), 0.02, 0.63], [i * (ex + 0.32), 0.08, 0.5]], [[i * (ex + 0.21), -0.04, 0.63], [i * (ex + 0.33), -0.06, 0.48]], [[i * (ex - 0.06), -0.2, 0.8], [i * (ex + 0.13), -0.2, 0.74]]])
    ].map(([p, q]) => limb(p, q, 0.012 + 0.008 * old)) : []
    const worn = (x, y, z, list) => { let v = 1; for (const f of list) { const d = f(x, y, z); if (d < 0.02) v = Math.min(v, 1 - 0.75 * Math.min(1, old * 1.4 + 0.2) * Math.min(1, (0.02 - d) / 0.02)) } return v }
    const plumb = (x, y) => x - o.bend * 0.045 * Math.sin(y * 1.9 + 0.5)
    const shade = (x0, y, z) => {
      const x = plumb(x0, y); const ax = Math.abs(x)
      if (ax > 0.64 * w && z < 0.22 && y < 0.2) { const k = o.ears || 1; const b = (y + 0.2) * 0.985 + (z + 0.06) * 0.17; const d1 = (z + 0.06) * 0.985 - (y + 0.2) * 0.17; const u = (ax - 0.715 * w) * 0.8776 + d1 * 0.4794; const d = d1 * 0.8776 - (ax - 0.715 * w) * 0.4794; if (u > -0.045) { const bowl = Math.hypot((b + 0.05 * k) / (0.13 * k), (d - 0.025 * k) / (0.075 * k)); if (bowl < 1.06) { const v = (b + 0.05 * k) / (0.13 * k) - ((d - 0.025 * k) / (0.075 * k)) * 0.6 > 0.05 ? 0.08 : 0.5; return [v, v * 0.8, v * 0.78] } const e0 = Math.hypot((b - 0.03 * k) / (0.235 * k), (d + 0.02 * k) / (0.13 * k)); if (e0 > 0.72 && e0 < 1.0 && (b > 0.02 || d < -0.04) && b > -0.17 * k) return [0.2, 0.15, 0.14]; const e1 = Math.hypot((b + 0.08 * k) / (0.2 * k), (d - 0.05 * k) / (0.1 * k)); if (e1 > 0.86 && e1 < 1.06 && d > 0.09 * k) return [0.2, 0.15, 0.14] } }
      if (z > 0.3 && lines.length) { const v = worn(x, y, z, lines); return [v, v * (0.92 + 0.08 * v), v * (0.9 + 0.1 * v)] }
      return [1, 1, 1]
    }
    // Only the part between the nose and the throat is made again for each mouth. It meets the rest along the same cells.
    const e = o.cell; const [Y0, Y1] = [Math.round(-0.34 / e) * e, Math.round(-1.5 / e) * e]; const rest = face(0, 0); const [xs, zs] = [1.0, [-1.1, 1.35]]; const bottom = Y1 - Math.round(0.55 / e) * e
    body(skin(`${o.id} head`, rest.f, [-xs, Y0, zs[0]], [xs, 1.25, zs[1]], e, shade), { in: node, color: o.skin, stuff: o.stuff })
    body(skin(`${o.id} throat`, rest.f, [-xs, bottom, zs[0]], [xs, Y1 + e * 0.99, zs[1]], e), { in: node, color: o.skin, stuff: o.stuff })
    const states = o.mouths.map(([open, smile = 0], i) => {
      const mine = face(open, smile); const { cx, cy } = mine; const g = m.group({ in: node })
      const f = (x, y, z) => { const k = Math.min(1, Math.max(0, Math.min((Y0 - y) / 0.1, (y - Y1) / 0.1))); return k >= 1 ? mine.f(x, y, z) : k <= 0 ? rest.f(x, y, z) : mix(rest.f(x, y, z), mine.f(x, y, z), k) }
      const upper = (x) => mix(-0.615, cy + 0.02, (x / cx) ** 2); const lower = (x) => mix(-0.815 - open * 0.28, cy - 0.02, (x / cx) ** 2)
      const stubble = o.beard === 'stubble' ? 0.34 : 0; const folds = old > 0 ? [-1, 1].flatMap((i) => [limb([i * 0.19, -0.42, 0.88], [i * (cx + 0.085), cy + 0.06, 0.8], 0.011 + 0.008 * old), limb([i * (cx + 0.05), cy - 0.05, 0.8], [i * (cx + 0.07), cy - 0.2, 0.74], 0.008 + 0.008 * old)]) : []
      const tint = (x0, y, z) => {
        const x = plumb(x0, y); const ax = Math.abs(x); let c = z < 0.22 ? shade(x0, y, z) : [1, 1, 1]
        if (z > 0.7 && ax < cx) { const a = Math.min((upper(ax) - y) / 0.02, (y - lower(ax)) / 0.02, 1); if (a > 0) c = c.map((v, k) => mix(v, lipMul[k], a)) }
        if (stubble && y < -0.42 && y > -1.3 && z > -0.1) { const mouth = z > 0.7 && ax < cx && y < upper(ax) && y > lower(ax); const a = mouth ? 0 : stubble * Math.min(1, (-0.42 - y) / 0.16) * Math.min(1, (z + 0.1) / 0.3); c = c.map((v) => v * (1 - a)) }
        if (folds.length && z > 0.5) { const v = worn(x, y, z, folds); if (v < 1) c = c.map((q) => q * v) }
        return c
      }
      body(skin(`${o.id} face ${open} ${smile}`, f, [-xs, Y1, zs[0]], [xs, Y0 + e * 0.99, zs[1]], e, tint), { in: g, color: o.skin, stuff: o.stuff })
      if (open > 0.03) { m.ball({ in: g, r: 0.2, y: -0.72 - open * 0.12, z: 0.62, sx: 1.1, sy: 0.9, color: '#1c0b0a', rough: 1 }); const arch = (y, h, r) => m.slab({ in: g, points: Array.from({ length: 17 }, (_, k) => { const a = -0.62 + (k / 16) * 1.24; return [Math.sin(a) * r, Math.cos(a) * r] }).concat(Array.from({ length: 17 }, (_, k) => { const a = 0.62 - (k / 16) * 1.24; return [Math.sin(a) * (r - 0.05), Math.cos(a) * (r - 0.05)] })), d: h, tip: 90, y, z: 0.6, round: 0.02, color: '#f3ecdc', stuff: 'plastic' }); arch(-0.7, 0.075, 0.29); if (open > 0.55) arch(-0.86 - open * 0.14, 0.05, 0.25) }
      return { open, smile, g, i }
    })

    // ---- eyes ----
    const sight = [-1, 1].map((i) => {
      const at = m.group({ in: node, x: i * ex, y: ey, z: ez })
      const ball = m.ball({ in: at, r: er, sharp: 0.7, stuff: 'plastic', rough: 0.35, paint: (g, W, H) => { g.fillStyle = '#f4efe4'; g.fillRect(0, 0, W, H); const r = H * 0.168; for (const x of [0, W]) { g.save(); g.translate(x, H / 2); const f = g.createRadialGradient(0, 0, r * 0.3, 0, 0, r); f.addColorStop(0, o.eyeColor); f.addColorStop(0.75, o.eyeColor); f.addColorStop(1, '#14100d'); g.fillStyle = f; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.fillStyle = '#0a0807'; g.beginPath(); g.arc(0, 0, r * 0.48, 0, 7); g.fill(); g.restore() } } })
      const shine = m.ball({ in: at, r: er * 0.13, x: -er * 0.3, y: er * 0.42, z: er * 0.9, color: '#ffffff', glow: 1.4, shadow: false, sides: 12 })
      return { i, at, ball, shine }
    })
    // A lid is half a bowl around the ball. It turns around the line through both corners of the eye.
    const lidShape = (up) => skin(`${o.id} lid ${up}`, (x, y, z) => { const d = Math.sqrt(x * x + y * y + z * z); const shell = d - er * 1.12; const rim = Math.hypot(Math.hypot(x, z) - er * 1.1, y - 0.004) - er * (up ? 0.085 : 0.06); return m.melt(Math.max(shell, -y), rim, 0.02) }, [-er * 1.35, -0.04, -er * 1.35], [er * 1.35, er * 1.35, er * 1.35], er / 11, up ? (x, y, z) => (y < er * 0.12 && z > -er * 0.2 ? [0.1, 0.08, 0.08] : [0.93, 0.9, 0.9]) : (x, y) => (y < er * 0.03 ? [0.62, 0.5, 0.48] : [1, 0.97, 0.96]))
    const [upLid, lowLid] = [lidShape(true), lidShape(false)]
    for (const e of sight) { e.up = body(upLid, { in: e.at, color: o.skin, stuff: o.stuff }); e.low = body(lowLid, { in: e.at, color: o.skin, stuff: o.stuff, sy: -1 }) }
    // Brows: a row of short hairs that lies on the bone.
    const thick = mix(0.6, 1.5, o.brows) * mix(1, 0.72, S)
    const browShape = skin(`${o.id} brow`, (() => { const a = limb([-0.17, -0.02, 0.045], [-0.03, 0.03, 0.03], 0.036 * thick, 0.04 * thick); const b = limb([-0.03, 0.03, 0.03], [0.17, -0.005, -0.055], 0.036 * thick, 0.014); return (x, y, z) => m.melt(a(x, y, z), b(x, y, z), 0.03) + 0.003 * Math.sin((x * 1.0 - y * 0.8) * 150) })(), [-0.26, -0.12, -0.13], [0.24, 0.13, 0.13], 0.011)
    for (const e of sight) e.brow = body(browShape, { in: node, x: e.i * (ex + 0.005), y: 0.19, z: 0.78, sx: e.i, color: o.browColor || greyed(o.hairColor, (o.grey || 0) * 0.6), stuff: 'cloth' })
    hair(); beard(); hat(); clothes()
    if (o.glasses) { for (const e of sight) m.tube({ in: node, points: Array.from({ length: 16 }, (_, q) => [e.i * (ex + 0.01) + Math.cos((q / 16) * 6.2832) * 0.2, -0.03 + Math.sin((q / 16) * 6.2832) * 0.17, 0.9]), closed: true, r: 0.017, color: '#1a1614', stuff: 'metal' }); m.tube({ in: node, points: [[-0.12, 0.01, 0.9], [0, 0.05, 0.93], [0.12, 0.01, 0.9]], r: 0.015, color: '#1a1614' }); for (const i of [-1, 1]) m.tube({ in: node, points: [[i * (ex + 0.21), 0, 0.89], [i * 0.72 * w, 0, 0.5], [i * 0.77 * w, 0, 0]], r: 0.014, color: '#1a1614' }) }

    // ---- hair ----
    // Hair is a thin cap and many locks on it, each combed along the skull and thinner towards its tip.
    function hair() {
      const k = o.hair; if (k === 'none' || k === 'bald') return
      const capped = o.hat !== 'none'; const r = s.util.mulberry(o.seed * 13 + 40); const HUB = [0, 0.3, -0.1]
      const bone = all([E([0, 0.36, -0.12], [0.74 * w, 0.79, 0.9]), E([0, 0.38, mix(0.26, 0.31, S)], [0.63 * w, 0.54, 0.57], 0.24), E([0, -0.2, -0.3], [0.5 * w, 0.62, 0.6], 0.2)], false)
      const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l) }
      /** The point on the skull in this direction, lifted by so much. */
      const on = (d, lift) => { let [a, b] = [0.3, 1.6]; for (let i = 0; i < 12; i++) { const q = (a + b) / 2; if (bone(HUB[0] + d[0] * q, HUB[1] + d[1] * q, HUB[2] + d[2] * q) < 0) a = q; else b = q } return HUB.map((v, i) => v + d[i] * (a + lift)) }
      const way = (az, el) => { const [p, q] = [az * Math.PI / 180, el * Math.PI / 180]; return [Math.sin(p) * Math.cos(q), Math.sin(q), Math.cos(p) * Math.cos(q)] }
      const LINE = { curly: [[0, 30], [32, 28], [54, 14], [66, 0], [80, -10], [92, 6], [106, 0], [120, -28], [180, -40]], bun: [[0, 31], [35, 28], [58, 14], [74, 0], [92, 6], [104, 0], [120, -32], [180, -44]] }[k] || [[0, 32 + (o.recede || 0) * 14], [28, 31 + (o.recede || 0) * 22], [50, 20 + (o.recede || 0) * 14], [63, 13], [71, -16], [83, -19], [92, 7], [104, 1], [118, -32], [180, -42]]
      const edge = (az) => { const a = Math.abs(((az + 540) % 360) - 180); let i = 1; while (i < LINE.length - 1 && LINE[i][0] < a) i++; const [p, q] = [LINE[i - 1], LINE[i]]; return mix(p[1], q[1], Math.min(1, (a - p[0]) / (q[0] - p[0]))) }
      const angles = (d) => [Math.atan2(d[0], d[2]) * 180 / Math.PI, Math.asin(Math.max(-1, Math.min(1, d[1]))) * 180 / Math.PI]
      const part = o.part ?? -0.36
      const FLOW = {
        short: (d) => (d[1] > 0.62 || (d[2] > 0.3 && d[1] > 0.5) ? (d[0] < part ? [-0.5, -0.7, -0.3] : [1, 0.1, d[2] > 0.45 ? 0.1 : -0.35]) : d[2] > -0.2 ? [0, -0.8, -0.55] : [0, -1, -0.1]),
        curly: () => [0, 0, 0], back: () => [0, 0.1, -1], crop: () => [0, -0.5, 0.6], ring: (d) => (d[2] > -0.2 ? [0, -0.6, -0.7] : [0, -1, 0]), bun: (d) => { const b = [0, 0.62, -0.78]; return b.map((v, i) => v - d[i]) },
      }
      const flow = FLOW[k]
      const N = { short: 330, back: 320, crop: 330, ring: 150, bob: 210, long: 210, bun: 230, curly: 190 }[k]; if (!N) throw new Error(`Hair "${k}" is not known`)
      const falls = k === 'bob' || k === 'long'; const [size, lift, step] = { short: [0.047, 0.045, 0.17], back: [0.048, 0.06, 0.19], crop: [0.034, 0.015, 0.07], ring: [0.06, 0.05, 0.13], bob: [0.075, 0.09, 0.2], long: [0.085, 0.1, 0.2], bun: [0.05, 0.035, 0.19], curly: [0.13, 0.04, 0] }[k]
      const list = []; const cape = falls ? all([E([0, 0.36, -0.12], [0.74 * w + 0.1, 0.89, 1.0]), E([0, 0.4, 0.22], [0.6 * w + 0.1, 0.64, 0.61], 0.2), ...(k === 'bob' ? [L([0.68 * w, 0.2, -0.08], [0.66 * w, -0.78, 0.08], 0.2, 0.17, 0.2), E([0, -0.3, -0.62], [0.68 * w, 0.62, 0.42], 0.2)] : [L([0.68 * w, 0.2, -0.1], [0.8 * w, -1.7, -0.05], 0.22, 0.24, 0.2), L([0.3, -0.2, -0.75], [0.42, -1.9, -0.7], 0.36, 0.3, 0.2), E([0, -1.5, 0.62], [0.5, 1.0, 0.8], 0.08, true)]), E([0, -0.32, 0.86], [0.53 * w, 0.92, 0.78], 0.06, true)]) : null
      for (let i = 0; i < N && !falls; i++) {
        // Spread evenly over the head, from the crown down.
        const az = (i * 137.508) % 360 - 180; const el = Math.asin(1 - (i + 0.5) / N * 1.72) * 180 / Math.PI; const low0 = edge(az); if (el < low0 + (falls ? 4 : 1) || (capped && el > 38)) continue
        if (k === 'ring' && el > 34 - (Math.abs(az) < 70 ? 40 : 0)) continue
        if (k === 'curly') { const p = on(way(az, el), lift + 0.03 * r()); list.push(mid(E(p, [size * (0.8 + 0.6 * r()), size * (0.8 + 0.5 * r()), size * (0.8 + 0.5 * r())], 0.03))); continue }
        let d = way(az + 8 * (r() - 0.5), el); const rise = lift * (0.7 + 0.7 * r()) * (k === 'short' && d[1] > 0.55 && d[2] > 0.2 ? 1.9 : 1); let p = on(d, rise * 0.4); const fat = size * (0.75 + 0.5 * r())
        for (let n = 0; n < 3; n++) {
          const f = flow(d); const inn = f[0] * d[0] + f[1] * d[1] + f[2] * d[2]; const go = unit(f.map((v, j) => v - d[j] * inn + 0.16 * (r() - 0.5))); d = unit(d.map((v, j) => v + go[j] * step)); const [a, e0] = angles(d)
          if (e0 < edge(a) - 5) { if (n) break; d = way(a, edge(a) - 3) }
          const q = on(d, rise * (n === 1 ? 1 : 0.75)); const [r1, r2] = [[1, 1.05], [1.05, 0.85], [0.85, 0.25]][n]; list.push(mid(L(p, q, fat * r1, fat * r2, 0.028))); p = q
        }
      }
      if (o.fringe) for (let i = 0; i < 17; i++) { const x = -0.5 + (i / 16) * 1.0; const p = on(unit([x * 0.9 * w, 0.75, 0.62]), 0.07); const q = on(unit([x * 1.15 * w, 0.42, 0.98 - Math.abs(x) * 0.4]), 0.1); const u = on(unit([x * 1.2 * w + 0.03 * (r() - 0.5), 0.06 + 0.05 * r(), 1.0 - Math.abs(x) * 0.5]), 0.085); list.push(mid(L(p, q, 0.08, 0.075, 0.03)), mid(L(q, u, 0.07, 0.025, 0.028))) }
      if (k === 'bun' && !capped) for (let i = 0; i < 26; i++) { const a = i * 0.55; const b = i * 0.24; const c = [0, 0.92, -1.0]; const at = (q) => [c[0] + Math.sin(a + q) * 0.24 * Math.sin(b * 0.5 + 0.5), c[1] + Math.cos(b * 0.5 + 0.5) * 0.24, c[2] + Math.cos(a + q) * 0.24 * Math.sin(b * 0.5 + 0.5)]; list.push(mid(L(at(0), at(0.6), 0.09, 0.07, 0.025))) }
      // The cap below, so that no skin shows between the locks. Long hair is one mass with fine furrows instead.
      const under = all([E([0, 0.36, -0.12], [0.74 * w + 0.03, 0.82, 0.93]), E([0, 0.38, mix(0.26, 0.31, S)], [0.63 * w + 0.03, 0.57, 0.6], 0.24), E([0, -0.2, -0.3], [0.5 * w + 0.03, 0.62, 0.63], 0.2)], false)
      const locks = list.length ? all(list, false) : () => 9; const comb = (x, z) => { const u = Math.atan2(x, z + 0.1) * 27; return 0.016 * (Math.sin(u) + 0.5 * Math.sin(u * 2.3 + 1.7 + z * 3) + 0.4 * Math.sin(u * 0.43 + 0.8)) }
      const f = (x, y, z) => {
        if (cape) return m.melt(cape(x, y, z) + comb(x, z), locks(x, y, z), 0.02)
        const [a, b, c] = [x - HUB[0], y - HUB[1], z - HUB[2]]; const l = Math.sqrt(a * a + b * b + c * c) || 1; let v = under(x, y, z)
        if (v < 0.2) { const el = Math.asin(b / l) * 57.3; const az = Math.atan2(a, c) * 57.3; let cut = (edge(az) + 1.5 - el) * 0.0175 * l; if (k === 'ring') cut = Math.max(cut, (el - 32 + (Math.abs(az) < 70 ? 40 : 0)) * 0.0175 * l); if (capped) cut = Math.max(cut, (el - 46) * 0.0175 * l); v = Math.max(v, cut) }
        return m.melt(v, locks(x, y, z), 0.02)
      }
      const box = k === 'long' ? [[-1.3, -2.1, -1.4], [1.3, 1.45, 1.15]] : [[-1.1, k === 'bob' ? -1.05 : -0.62, -1.4], [1.1, 1.45, 1.15]]
      body(skin(`${o.id} hair ${k}`, f, ...box, k === 'crop' ? 0.022 : 0.026, strands), { in: node, color: greyed(o.hairColor, o.grey || 0), stuff: 'cloth' })
    }
    function beard() {
      const k = o.beard; if (k === 'none' || k === 'stubble') return
      const c = { in: node, color: o.beardColor || greyed(o.hairColor, o.grey || 0), stuff: 'cloth' }
      if (k === 'full') { const f = all([L([0.6 * w, -0.2, 0.06], [jw + 0.03, -0.72, 0.14], 0.12, 0.2, 0.16), L([jw, -0.74, 0.14], [0.16, -1.06, 0.62], 0.2, 0.24, 0.2), E([0, -1.12, 0.66], [0.32, 0.34, 0.3], 0.2), L([0.05, -0.56, 0.93], [0.27, -0.66, 0.84], 0.05, 0.06, 0.06), L([0.27, -0.66, 0.84], [0.33, -0.95, 0.66], 0.08, 0.12, 0.12), E([0, -0.72, 0.98], [0.2, 0.09, 0.2], 0.04, true)]); body(skin(`${o.id} beard`, (x, y, z) => f(x, y, z) + 0.016 * (Math.sin(x * 44 + y * 9) + 0.5 * Math.sin(x * 97 - y * 13)), [-1, -1.7, -0.3], [1, 0, 1.25], 0.026), c) }
      if (['moustache', 'walrus', 'handlebar'].includes(k)) { const e = { moustache: [[0.24, -0.63, 0.87], 0.035, [0.24, -0.63, 0.87], 0.03], walrus: [[0.27, -0.68, 0.87], 0.075, [0.33, -0.86, 0.78], 0.04], handlebar: [[0.27, -0.64, 0.86], 0.05, [0.43, -0.52, 0.78], 0.014] }[k]; const f = all([L([0.035, -0.555, 0.97], e[0], k === 'moustache' ? 0.05 : 0.075, e[1], 0.04), L(e[0], e[2], e[1], e[3], 0.05)], false); body(skin(`${o.id} ${k}`, (x, y, z) => f(x, y, z) + 0.009 * Math.sin(Math.abs(x) * 60 + y * 80), [-0.6, -1.05, 0.55], [0.6, -0.36, 1.2], 0.016), c) }
    }
    function hat() {
      const k = o.hat; if (k === 'none') return
      const g = m.group({ in: tuck, y: 0.56, z: -0.06, tip: o.hat === 'flatcap' ? 3 : -5 }); const c = { in: g, color: o.hatColor, stuff: 'cloth', crease: 60 }
      if (k === 'bowler') { m.turned({ ...c, profile: [[0.79, 0.02], [0.8, 0.26], ...Array.from({ length: 12 }, (_, i) => { const a = (i / 11) * Math.PI / 2; return [Math.max(0, 0.8 * Math.cos(a) ** 0.72), 0.27 + 0.58 * Math.sin(a) ** 0.9] })], sx: 0.97 * w, sz: 1.18 }); m.turned({ ...c, profile: [[0.78, 0], [0.96, -0.02], [1.05, 0.03], [1.08, 0.1], [1.05, 0.11], [1.02, 0.06], [0.95, 0.025], [0.78, 0.05]], sx: 1.0 * w, sz: 1.2 }); m.turned({ ...c, color: o.bandColor, profile: [[0.81, 0.04], [0.815, 0.05], [0.81, 0.2], [0.8, 0.21]], sx: 0.975 * w, sz: 1.185 }) }
      if (k === 'fedora') { body(skin(`${o.id} fedora`, all([E([0, 0.3, 0], [0.78 * w, 0.62, 0.95], 0.1), mid(E([0, 1.02, -0.05], [0.13, 0.26, 0.8], 0.16, true)), E([0.42, 0.62, 0.85], [0.3, 0.32, 0.3], 0.18, true), F((x, y) => y - 0.02, 0.02, true)], false), [-0.95, -0.05, -1.1], [0.95, 1.0, 1.1], 0.03), { ...c }); body(skin(`${o.id} brim`, (x, y, z) => { const r = Math.hypot(x / 1.18, z / 1.36); const yy = y + 0.12 * Math.max(0, z / 1.36) ** 2 * r - 0.16 * Math.max(0, Math.abs(x) - 0.5) * r - 0.1 * Math.max(0, -z - 0.7); return Math.max(Math.abs(yy) - 0.022, (r - 1) * 1.1, (0.66 - r) * 0.8) }, [-1.35, -0.3, -1.5], [1.35, 0.35, 1.5], 0.028), c); m.turned({ ...c, color: o.bandColor, profile: [[0.79, 0.02], [0.8, 0.03], [0.785, 0.2], [0.77, 0.21]], sx: 0.98 * w, sz: 1.2 }) }
      if (k === 'flatcap') { body(skin(`${o.id} flatcap`, all([E([0, 0.26, -0.14], [0.88 * w, 0.44, 1.04], 0.1), E([0, 0.2, 0.52], [0.68 * w, 0.26, 0.52], 0.2), F((x, y, z) => y + 0.02 - Math.max(0, z) * 0.04, 0.03, true)], false), [-1.05, -0.1, -1.3], [1.05, 0.8, 1.2], 0.03), c); m.turned({ ...c, profile: [[0.4, 0], [0.92, -0.03], [0.93, 0.0], [0.4, 0.05]], y: 0.07, z: 0.28, tip: 13, sx: 0.74 * w, sz: 1.02 }) }
      if (k === 'tophat') { m.turned({ ...c, profile: [[0.78, 0.02], [0.75, 0.5], [0.8, 1.32], [0.77, 1.35], [0, 1.35]], sx: 0.97 * w, sz: 1.18 }); m.turned({ ...c, profile: [[0.76, 0], [1.05, -0.02], [1.16, 0.05], [1.05, 0.03], [0.76, 0.05]], sx: 0.97 * w, sz: 1.14 }); m.turned({ ...c, color: o.bandColor, profile: [[0.79, 0.04], [0.795, 0.05], [0.775, 0.25], [0.76, 0.26]], sx: 0.98 * w, sz: 1.19 }) }
      if (k === 'scarf') body(skin(`${o.id} kerchief`, (() => { const f = all([E([0, 0.36, -0.14], [0.74 * w + 0.1, 0.79 + 0.09, 1.0], 0.1), E([0, 0.4, 0.22], [0.66 * w, 0.62, 0.62], 0.2), L([0.72 * w, 0, 0.1], [0.36, -1.05, 0.44], 0.16, 0.16, 0.2), E([0, -0.45, -0.5], [0.72 * w, 0.8, 0.6], 0.2), E([0, -1.2, 0.5], [0.16, 0.12, 0.14], 0.1), E([0, -0.3, 0.92], [0.55 * w, 0.93, 0.8], 0.05, true)]); return (x, y, z) => f(x, y, z) + 0.012 * Math.sin((Math.abs(x) * 1.2 - y + z * 0.4) * 17) })(), [-1.15, -1.6, -1.35], [1.15, 1.45, 1.1], 0.03), { in: node, color: o.hatColor, stuff: 'cloth' })
      tuck.brim = g
    }
    function clothes() {
      const k = o.collar; if (k === 'none') return
      const f0 = [L([0.3, -1.95, -0.4], [1.75 * mix(1, 0.88, S), -2.35, -0.42], 0.34, 0.42, 0.3), E([0, -3.1, -0.25], [1.75 * mix(1, 0.86, S), 1.25, 0.85], 0.4), L([1.9 * mix(1, 0.86, S), -2.45, -0.4], [2.15 * mix(1, 0.86, S), -4.2, -0.2], 0.44, 0.4, 0.3)]
      const grown = (g) => { const f = all(f0, false); return (x, y, z) => f(x, y, z) - g }
      const lo = [-2.8, -4.1, -1.35]; const hi = [2.8, -1.4, 1.05]; const cell = 0.05
      const c = { in: bust, stuff: o.fabric }
      // A collar is a strip around the neck that stands open in front.
      const ring = (y0, y1, r, thick, gap, more = 0) => (x, y, z) => { const q = z + 0.33 + (y + 1.8) * -0.12; const d = Math.hypot(x, q * 0.96); const v = (y - y0) / (y1 - y0); const a = Math.abs(Math.atan2(x, q)); const drop = Math.max(0, 1 - a / 1.6) * more; return Math.max(Math.abs(d - (r + (1 - v) * 0.12)) - thick, y - y1 + drop, y0 - drop * 1.2 - y, (gap * (1.25 - v * 0.6) - a) * d) }
      if (k === 'suit' || k === 'coat' || k === 'shirt') {
        body(skin(`${o.id} shirt ${S}`, grown(-0.03), lo, hi, cell), { ...c, color: o.shirt })
        body(skin(`${o.id} collar`, ring(-1.84, -1.42, 0.56 * o.neck * mix(1, 0.86, S), 0.035, k === 'shirt' ? 0.34 : 0.16, 0.22), [-1, -2.35, -1.2], [1, -1.3, 0.6], 0.03), { ...c, color: o.shirt })
        if (k !== 'shirt') { const f = grown(0.05); const vee = (x, y) => Math.abs(x) - 0.52 * Math.max(0, Math.min(1, (y + 3.6) / 1.9)); body(skin(`${o.id} jacket ${S}`, (x, y, z) => Math.max(f(x, y, z), z > -0.35 ? -vee(x, y) * 0.8 : -9), lo, hi, cell), { ...c, color: o.coat })
          // Lapels: a second layer beside the opening, with a notch.
          const f2 = grown(0.11); const lapel = (x, y) => { const v = (y + 3.6) / 1.9; const e = 0.52 * Math.max(0, v); const a = Math.abs(x) - e; const wide = 0.42 * Math.min(1, Math.max(0, v * 1.4)) - (Math.abs(y + 2.34) < 0.05 ? (0.1 - Math.abs(y + 2.34) * 2) * 2.4 : 0); return Math.max(-a, a - wide) }
          body(skin(`${o.id} lapels ${S}`, (x, y, z) => Math.max(f2(x, y, z), lapel(x, y) * 0.8, -0.1 - z), [-1.3, -3.7, -0.2], [1.3, -1.6, 1.2], 0.035), { ...c, color: o.lapel || o.coat })
          if (k === 'coat') body(skin(`${o.id} coat collar`, ring(-1.95, -1.2, 0.86, 0.06, 0.75, 0.1), [-1.4, -2.3, -1.5], [1.4, -1.0, 0.9], 0.036), { ...c, color: o.lapel || o.coat })
          m.slab({ ...c, points: [[-0.1, 0], [0.1, 0], [0.13, -0.16], [0.09, -0.24], [0.2, -1.6], [0, -1.85], [-0.2, -1.6], [-0.09, -0.24], [-0.13, -0.16]], d: 0.09, round: 0.04, y: -1.78, z: 0.4, tip: -14, color: o.tie }) }
      }
      if (k === 'roll' || k === 'dress' || k === 'scarf') {
        const cutNeck = k === 'dress' ? (x, y, z) => -(Math.hypot(x / 1.05, (z + 0.35) / 1.25) - 1 + (y + 2.0) * -0.5) * 0.6 : null; const f = grown(0.02)
        if (k === 'dress') body(skin(`${o.id} skinbust`, all([...f0.slice(0, 1).map((p) => ({ ...p, h: p.h - 0.03 })), ...f0.slice(1).map((p, i) => (i ? { ...p, h: p.h - 0.03 } : E([0, -3.1, -0.25], [1.75 * mix(1, 0.86, S) - 0.03, 1.22, 0.82], 0.4))), mid(L([0, -1.5, -0.3], [0, -2.4, -0.4], 0.49 * o.neck * mix(1, 0.86, S), 0.55 * o.neck * mix(1, 0.86, S), 0.3))], false), lo, hi, 0.042), { ...c, color: o.skin, stuff: o.stuff })
        body(skin(`${o.id} jumper ${k}`, cutNeck ? (x, y, z) => -m.melt(-f(x, y, z), -cutNeck(x, y, z), 0.05) : f, lo, hi, k === 'dress' ? 0.038 : cell), { ...c, color: o.coat })
        if (k === 'roll') body(skin(`${o.id} roll`, (x, y, z) => ring(-1.9, -1.28, 0.66 * o.neck * mix(1, 0.86, S), 0.09, -1)(x, y, z) + 0.014 * Math.sin(Math.atan2(x, z + 0.33) * 44), [-1.1, -2.1, -1.3], [1.1, -1.15, 0.7], 0.03), { ...c, color: o.coat })
        if (k === 'scarf') body(skin(`${o.id} scarf`, (() => { const p = Array.from({ length: 15 }, (_, i) => { const a = i * 0.62; const r = 0.74 * o.neck * mix(1, 0.88, S) + 0.06 * Math.sin(i * 2.1); return [Math.sin(a) * r, -1.72 + 0.1 * Math.sin(a * 0.5 + 0.6) - (Math.cos(a) > 0 ? 0.16 * Math.cos(a) : 0), -0.33 + Math.cos(a) * r * 1.02] }); const l = p.slice(1).map((q, i) => mid(L(p[i], q, 0.2, 0.2, 0.05))); l.push(mid(L([0.3, -1.9, 0.42], [0.52, -3.3, 0.66], 0.2, 0.26, 0.06)), mid(E([0.24, -1.86, 0.46], [0.24, 0.22, 0.2], 0.05))); const q = all(l, false); return (x, y, z) => q(x, y, z) + 0.016 * Math.sin(y * 24 + Math.atan2(x, z + 0.33) * 2.2) })(), [-1.25, -3.6, -1.5], [1.25, -1.2, 1.1], 0.036), { ...c, color: o.scarf || o.tie })
      }
    }

    const st = { lookX: 0, lookY: 0, lids: 1, squint: 0, brow: 0, sad: 0, open: o.mouths[0][0], smile: o.mouths[0][1] || 0, blink: 0 }
    const tired = 0.12 * old
    const pose = () => {
      const near = states.reduce((a, b) => (Math.hypot(b.open - st.open, (b.smile - st.smile) * 0.7) < Math.hypot(a.open - st.open, (a.smile - st.smile) * 0.7) ? b : a)); for (const x of states) x.g.show = x === near ? 1 : 0
      const shut = Math.max(0, Math.min(1, 1 - st.lids + st.blink))
      for (const e of sight) {
        e.ball.turn = st.lookX * 30; e.ball.tip = -st.lookY * 22
        const wide = Math.max(0, st.lids - 1) * 60
        e.up.tip = mix(-17 - wide + tired * 50 + Math.max(0, -st.brow) * 8 - st.lookY * 11 + st.squint * 12, 34, shut); e.low.tip = mix(26 - st.squint * 12 - st.smile * 7 - Math.max(0, st.lookY) * -4, 16, shut)
        e.up.lean = e.i * -(4 + 5 * st.sad + 5 * old - 4 * Math.max(0, -st.brow)); e.shine.show = shut > 0.75 ? 0 : 1; e.shine.x = -er * 0.3 + st.lookX * er * 0.3; e.shine.y = er * 0.36 + st.lookY * er * 0.2
        e.brow.y = 0.195 + 0.075 * st.brow + 0.02 * st.sad - 0.02 * old - (e.i > 0 ? 0.012 * o.bend : 0); e.brow.z = 0.775 + 0.02 * S - 0.02 * Math.max(0, st.brow); e.brow.lean = e.i * (6 + 12 * Math.min(0, st.brow) * -1 - 20 * st.sad)
      }
    }
    m.each(pose)
    return {
      base, node, bust, hat: tuck, state: st, eyes: sight, states,
      to: (v, { at = 0, dur = 0.3, ease = 'power2.out' } = {}) => s.tl.to(st, { ...v, duration: Math.max(0.001, dur), ease }, at),
      blink: (at, long = 0.09) => { s.tl.to(st, { blink: 1, duration: 0.07, ease: 'power2.in' }, at); s.tl.to(st, { blink: 0, duration: 0.1, ease: 'power2.out' }, at + long + 0.05) },
      /** Moves the mouth from one opening to the next: [[second, open, smile], …] */
      say: (list, each = 0.06) => { for (const [at, open, smile = 0] of list) s.tl.to(st, { open, smile, duration: each, ease: 'none' }, at) }
    }
  }

  RM.modelKit = RM.modelKit || []
  RM.modelKit.push((m, ctx, kit) => {
    /** m.head('anna', { x, y, z, grow }) takes the face of somebody in the cast, from their `head`. m.head({ … }) makes one here. */
    m.head = (who, more) => {
      const named = typeof who === 'string'; const c = named ? (DATA.cast || {})[who] : null
      if (named && !c && !more) throw new Error(`Nobody called "${who}" in the cast`)
      const own = c ? Object.assign({}, c.skin ? { skin: c.skin } : {}, c.hairColor ? { hairColor: c.hairColor } : {}, c.head) : {}
      const o = Object.assign({ id: named ? who : 'head' }, own, named ? more : who)
      for (const [k, l] of [['hair', HAIR], ['beard', BEARD], ['hat', HAT], ['collar', COLLAR]]) if (o[k] !== undefined) kit.known(k, o[k], Object.fromEntries(l.map((x) => [x, 1])))
      return humanHead(ctx, m, o)
    }
  })
})()
