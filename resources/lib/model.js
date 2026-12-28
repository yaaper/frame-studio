/*
 * Frame Studio models: small sets with real light. Shapes stand in a room measured in metres, a sun and lamps throw soft
 * shadows, a camera with a real lens looks at them. Every frame is worked out from the time alone, like everything else here.
 *
 * A film has many scenes and a page may only keep a few drawing contexts, so all scenes share one and copy their picture out of it.
 * Only loaded for films that have such a set. The things that stand in it are in things.js.
 *
 * size-exception: one closure. The renderer, its programs and the shapes share one context, and scenes load this as a plain script.
 */
;(function () {
  'use strict'
  const RM = window.RM
  const { lerp, clamp, jit, hash } = RM.util
  const DATA = window.RM_DATA
  const RAD = Math.PI / 180
  const EXPORT = new URLSearchParams(location.search).has('export')

  // ---- small sums ------------------------------------------------------------------------------
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
  /** 4 by 4, column after column. */
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o }
  const lookAt = (e, t, up = [0, 1, 0]) => { const z = unit(sub(e, t)); const x = unit(cross(Math.abs(dot(z, up)) > 0.999 ? [0, 0, 1] : up, z)); const y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]) }
  const lens = (fov, aspect, n, f) => { const k = 1 / Math.tan((fov * RAD) / 2); return new Float32Array([k / aspect, 0, 0, 0, 0, k, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]) }
  const flat = (s, n, f) => new Float32Array([1 / s, 0, 0, 0, 0, 1 / s, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1])
  const FLIP = new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
  const tints = {}
  const brush = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  /** Any CSS colour as linear light. */
  function light(c) {
    if (Array.isArray(c)) return c
    if (tints[c]) return tints[c]
    let v = /^#([0-9a-f]{6})$/i.exec(c)
    if (v) v = [0, 2, 4].map((i) => parseInt(v[1].slice(i, i + 2), 16))
    else if ((v = /^rgba?\(([^)]+)\)$/.exec(c))) v = v[1].split(',').slice(0, 3).map(Number)
    else { brush.canvas.width = 1; brush.fillStyle = '#000'; brush.fillStyle = c; brush.fillRect(0, 0, 1, 1); v = Array.from(brush.getImageData(0, 0, 1, 1).data).slice(0, 3) }
    return (tints[c] = v.map((x) => { const s = x / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }))
  }

  const srgb = (c) => light(c).map((x) => (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055))

  // ---- shapes ----------------------------------------------------------------------------------
  // Each corner is a place, a direction, a spot on a picture and a colour: eleven numbers.
  const STRIDE = 11
  const shapes = new Map()
  let serial = 0
  function shape(key, build) {
    let s = shapes.get(key)
    if (!s) { const v = []; build((p, n, u = 0, w = 0, c) => v.push(p[0], p[1], p[2], n[0], n[1], n[2], u, w, c ? c[0] : 1, c ? c[1] : 1, c ? c[2] : 1)); s = { id: ++serial, data: new Float32Array(v), count: v.length / STRIDE }; let r = 0; const lo = [1e9, 1e9, 1e9]; const hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < v.length; i += STRIDE) { r = Math.max(r, Math.hypot(v[i], v[i + 1], v[i + 2])); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], v[i + k]); hi[k] = Math.max(hi[k], v[i + k]) } } s.reach = r; s.ends = [lo, hi]; shapes.set(key, s) }
    return s
  }
  const quad = (put, a, b, c, d) => { for (const v of [a, b, c, a, c, d]) put(...v) }
  const SIDES = [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]]
  /** A box with soft edges, standing on y = 0. */
  const boxShape = (w, h, d, round) => shape(`box ${w} ${h} ${d} ${round}`, (put) => {
    const half = [w / 2, h / 2, d / 2]
    const r = Math.min(round, half[0] * 0.98, half[1] * 0.98, half[2] * 0.98)
    const steps = r <= 0 ? 0 : r > 0.12 * Math.min(w, h, d) ? 4 : 2
    for (const [n, u, v] of SIDES) {
      const [hu, hv, hn] = [u, v, n].map((q) => Math.abs(q[0]) * half[0] + Math.abs(q[1]) * half[1] + Math.abs(q[2]) * half[2])
      const cuts = (e) => { const l = []; for (let i = 0; i <= steps; i++) l.push(-e + r * (1 - Math.cos((i / Math.max(1, steps)) * Math.PI / 4) * 1) - (steps ? 0 : 0)); return steps ? [...l.map((_, i) => -e + r * (1 - Math.tan(((steps - i) / steps) * Math.PI / 4))), ...l.map((_, i) => e - r * (1 - Math.tan((i / steps) * Math.PI / 4)))] : [-e, e] }
      const [cu, cv] = [cuts(hu), cuts(hv)]
      const at = (a, b) => {
        const q = [0, 1, 2].map((k) => u[k] * a + v[k] * b + n[k] * hn)
        const inner = q.map((x, k) => clamp(x, -(half[k] - r), half[k] - r))
        const m = r > 0 ? unit(sub(q, inner)) : n
        return [[inner[0] + m[0] * r, inner[1] + m[1] * r + half[1], inner[2] + m[2] * r], m, (a + hu) / (2 * hu), (b + hv) / (2 * hv)]
      }
      for (let i = 0; i + 1 < cu.length; i++) for (let j = 0; j + 1 < cv.length; j++) quad(put, at(cu[i], cv[j]), at(cu[i + 1], cv[j]), at(cu[i + 1], cv[j + 1]), at(cu[i], cv[j + 1]))
    }
  })
  /** A profile [[radius, height], …] from the bottom to the top, turned around the upright axis. Shallow bends are smooth, sharp ones stay edges. */
  const turned = (profile, seg = 40, crease = 42) => shape(`turn ${JSON.stringify(profile)} ${seg} ${crease}`, (put) => {
    const parts = []
    for (let i = 0; i + 1 < profile.length; i++) { const [a, b] = [profile[i], profile[i + 1]]; const n = unit([b[1] - a[1], a[0] - b[0], 0]); parts.push([a, b, n]) }
    const near = Math.cos(crease * RAD)
    parts.forEach(([a, b, n], i) => {
      const join = (o) => (o && dot(o[2], n) > near ? unit([o[2][0] + n[0], o[2][1] + n[1], 0]) : n)
      const [na, nb] = [join(parts[i - 1]), join(parts[i + 1])]
      for (let k = 0; k < seg; k++) {
        const p = (q, m, j) => { const t = (j / seg) * Math.PI * 2; const [c, s] = [Math.cos(t), Math.sin(t)]; return [[q[0] * c, q[1], -q[0] * s], [m[0] * c, m[1], -m[0] * s], j / seg, q[1]] }
        quad(put, p(a, na, k), p(a, na, k + 1), p(b, nb, k + 1), p(b, nb, k))
      }
    })
  })
  const ballShape = (r, seg = 32) => turned(Array.from({ length: Math.ceil(seg / 2) + 1 }, (_, i) => { const a = -Math.PI / 2 + (i / Math.ceil(seg / 2)) * Math.PI; return [Math.max(0, +(Math.cos(a) * r).toFixed(5)), +(Math.sin(a) * r).toFixed(5)] }), seg, 90)
  /** A ball whose picture is a map: longitude across, latitude up. */
  const globeShape = (r, a = 96, b = 48) => shape(`globe ${r} ${a} ${b}`, (put) => { const p = (i, j) => { const [u, v] = [i / a, j / b]; const [t, e] = [u * Math.PI * 2, (v - 0.5) * Math.PI]; const n = [Math.cos(e) * Math.sin(t), Math.sin(e), Math.cos(e) * Math.cos(t)]; return [n.map((x) => x * r), n, u, v] }; for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) quad(put, p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)) })
  /** A round bar with rounded ends, from y = 0 to y = h, thicker or thinner at the top. */
  const barShape = (r, r2, h, seg = 20) => { const l = []; for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + (i / 6) * (Math.PI / 2); l.push([Math.cos(a) * r, Math.sin(a) * r]) } for (let i = 0; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2); l.push([Math.cos(a) * r2, h + Math.sin(a) * r2]) } return turned(l.map((p) => p.map((v) => +v.toFixed(5))), seg, 90) }
  /** A bar along points in space. */
  const tubeShape = (points, r, closed, seg = 14) => shape(`tube ${JSON.stringify(points)} ${r} ${closed} ${seg}`, (put) => {
    const n = points.length
    const dir = points.map((p, i) => unit(sub(points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], points[closed ? (i + n - 1) % n : Math.max(0, i - 1)])))
    let side = unit(cross(Math.abs(dir[0][1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], dir[0]))
    const rings = points.map((p, i) => {
      side = unit(sub(side, dir[i].map((v) => v * dot(side, dir[i]))))
      const other = cross(dir[i], side)
      return Array.from({ length: seg + 1 }, (_, k) => { const a = (k / seg) * Math.PI * 2; const m = [0, 1, 2].map((j) => side[j] * Math.cos(a) + other[j] * Math.sin(a)); return [p.map((v, j) => v + m[j] * r), m, k / seg, i / (closed ? n : n - 1)] })
    })
    for (let i = 0; i + (closed ? 0 : 1) < n; i++) for (let k = 0; k < seg; k++) { const [a, b] = [rings[i], rings[(i + 1) % n]]; quad(put, a[k], a[k + 1], b[k + 1], b[k]) }
    if (!closed) for (const [ring, d, p] of [[rings[0], dir[0].map((v) => -v), points[0]], [rings[n - 1], dir[n - 1], points[n - 1]]]) for (let k = 0; k < seg; k++) { const [a, b] = d === dir[n - 1] ? [ring[k], ring[k + 1]] : [ring[k + 1], ring[k]]; const w = d === dir[n - 1] ? 1 : 0; put(p, d, 0, w); put(a[0], d, 0, w); put(b[0], d, 0, w) }
  })
  const area = (l) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1] }, 0) / 2
  /** Cuts an outline into triangles, ear by ear. */
  function ears(list) {
    const l = list.map((p, i) => i); const out = []
    const c = (a, b, d) => (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0])
    for (let guard = 0; l.length > 3 && guard < 9999; guard++) {
      let cut = false
      for (let i = 0; i < l.length; i++) {
        const [i0, i1, i2] = [l[(i + l.length - 1) % l.length], l[i], l[(i + 1) % l.length]]; const [a, b, d] = [list[i0], list[i1], list[i2]]
        if (c(a, b, d) <= 1e-12 || l.some((k) => k !== i0 && k !== i1 && k !== i2 && c(a, b, list[k]) >= 0 && c(b, d, list[k]) >= 0 && c(d, a, list[k]) >= 0)) continue
        out.push([i0, i1, i2]); l.splice(i, 1); cut = true; break
      }
      if (!cut) l.splice(0, 1)
    }
    if (l.length === 3) out.push(l)
    return out
  }
  /** An outline in x and y with a thickness, its middle at z = 0. */
  const slabShape = (points, d, edge = 0) => shape(`slab ${JSON.stringify(points)} ${d} ${edge}`, (put) => {
    const l = area(points) < 0 ? points.slice().reverse() : points
    const xs = l.map((p) => p[0]); const ys = l.map((p) => p[1]); const [x0, y0, w, h] = [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs) || 1, Math.max(...ys) - Math.min(...ys) || 1]
    const n = l.length; const side = l.map((p, i) => { const q = l[(i + 1) % n]; return unit([q[1] - p[1], p[0] - q[0], 0]) })
    const pull = l.map((p, i) => { const [a, b] = [side[(i + n - 1) % n], side[i]]; const m = unit([a[0] + b[0], a[1] + b[1], 0]); return m.map((v) => v / Math.max(0.35, dot(m, b))) })
    const inner = edge ? l.map((p, i) => [p[0] - pull[i][0] * edge, p[1] - pull[i][1] * edge]) : l
    const z = d / 2
    for (const [i, j, k] of ears(inner)) { const v = (q, s) => [[inner[q][0], inner[q][1], s * z], [0, 0, s], s > 0 ? (inner[q][0] - x0) / w : 1 - (inner[q][0] - x0) / w, (inner[q][1] - y0) / h]; put(...v(i, 1)); put(...v(j, 1)); put(...v(k, 1)); put(...v(i, -1)); put(...v(k, -1)); put(...v(j, -1)) }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n; const s = side[i]
      const smooth = (a, b) => (dot(a, b) > 0.8 ? unit([a[0] + b[0], a[1] + b[1], 0]) : null)
      const [na, nb] = [smooth(side[(i + n - 1) % n], s) || s, smooth(s, side[j]) || s]
      const e = z - edge
      quad(put, [[l[i][0], l[i][1], e], na], [[l[i][0], l[i][1], -e], na], [[l[j][0], l[j][1], -e], nb], [[l[j][0], l[j][1], e], nb])
      if (edge) for (const q of [1, -1]) { const t = (m) => unit([m[0], m[1], q]); const [a, b, c, f] = [[[l[i][0], l[i][1], q * e], t(na)], [[l[j][0], l[j][1], q * e], t(nb)], [[inner[j][0], inner[j][1], q * z], t(nb)], [[inner[i][0], inner[i][1], q * z], t(na)]]; if (q > 0) quad(put, a, b, c, f); else quad(put, b, a, f, c) }
    }
  })
  /** An upright wall with openings: x from the middle, y from the floor. */
  const wallShape = (w, h, d, holes) => shape(`wall ${w} ${h} ${d} ${JSON.stringify(holes)}`, (put) => {
    const cut = (a, b) => [...new Set([...a, ...b].map((v) => +v.toFixed(4)))].sort((p, q) => p - q)
    const xs = cut([-w / 2, w / 2], holes.flatMap((o) => [clamp(o.x - o.w / 2, -w / 2, w / 2), clamp(o.x + o.w / 2, -w / 2, w / 2)])); const ys = cut([0, h], holes.flatMap((o) => [clamp(o.y, 0, h), clamp(o.y + o.h, 0, h)]))
    const open = (i, j) => { if (i < 0 || j < 0 || i + 1 >= xs.length || j + 1 >= ys.length) return true; const [x, y] = [(xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2]; return holes.some((o) => Math.abs(x - o.x) < o.w / 2 && y > o.y && y < o.y + o.h) }
    const z = d / 2
    for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) {
      if (open(i, j)) continue
      const [a, b, c, e] = [xs[i], xs[i + 1], ys[j], ys[j + 1]]; const u = (x) => (x + w / 2) / w
      quad(put, [[a, c, z], [0, 0, 1], u(a), c / h], [[b, c, z], [0, 0, 1], u(b), c / h], [[b, e, z], [0, 0, 1], u(b), e / h], [[a, e, z], [0, 0, 1], u(a), e / h])
      quad(put, [[b, c, -z], [0, 0, -1], 1 - u(b), c / h], [[a, c, -z], [0, 0, -1], 1 - u(a), c / h], [[a, e, -z], [0, 0, -1], 1 - u(a), e / h], [[b, e, -z], [0, 0, -1], 1 - u(b), e / h])
      if (open(i - 1, j)) quad(put, [[a, c, -z], [-1, 0, 0]], [[a, c, z], [-1, 0, 0]], [[a, e, z], [-1, 0, 0]], [[a, e, -z], [-1, 0, 0]])
      if (open(i + 1, j)) quad(put, [[b, c, z], [1, 0, 0]], [[b, c, -z], [1, 0, 0]], [[b, e, -z], [1, 0, 0]], [[b, e, z], [1, 0, 0]])
      if (open(i, j - 1)) quad(put, [[a, c, -z], [0, -1, 0]], [[b, c, -z], [0, -1, 0]], [[b, c, z], [0, -1, 0]], [[a, c, z], [0, -1, 0]])
      if (open(i, j + 1)) quad(put, [[a, e, z], [0, 1, 0]], [[b, e, z], [0, 1, 0]], [[b, e, -z], [0, 1, 0]], [[a, e, -z], [0, 1, 0]])
    }
  })
  /** Ground with hills: height(x, z) and colour(x, z, height) for every point of a grid. */
  const landShape = (key, w, d, n, height, colour) => shape(`land ${key}`, (put) => {
    const nz = Math.max(1, Math.round((n * d) / w)); const g = []
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= n; i++) { const [x, z] = [(i / n - 0.5) * w, (j / nz - 0.5) * d]; g.push([x, height(x, z), z]) }
    const at = (i, j) => g[clamp(j, 0, nz) * (n + 1) + clamp(i, 0, n)]
    const point = (i, j) => { const p = at(i, j); const m = unit(cross(sub(at(i, j + 1), at(i, j - 1)), sub(at(i + 1, j), at(i - 1, j)))); return [p, m, i / n, 1 - j / nz, light(colour(p[0], p[2], p[1]))] }
    for (let j = 0; j < nz; j++) for (let i = 0; i < n; i++) quad(put, point(i, j + 1), point(i + 1, j + 1), point(i + 1, j), point(i, j))
  })

  // ---- the programs ----------------------------------------------------------------------------
  // Without a word about them, pictures are read coarsely. Some graphics chips take that literally, and depth then comes in steps.
  const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DShadow;\n'
  const PLACE = `layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec2 u;layout(location=3)in vec3 c;
layout(location=4)in vec4 r0;layout(location=5)in vec4 r1;layout(location=6)in vec4 r2;layout(location=7)in vec4 k;layout(location=8)in vec4 m;layout(location=9)in vec4 x;layout(location=10)in vec4 y;`
  const CLIP = 'uniform vec4 uCut;'
  const VERT = `${PLACE}uniform mat4 uSee;uniform vec2 uSnap;out vec3 W0,N,L,LN;out vec2 U;out vec4 K,M;flat out vec4 X,Y;
void main(){vec4 q=vec4(p,1.);vec3 W=vec3(dot(r0,q),dot(r1,q),dot(r2,q));W0=W;vec3 a=vec3(r0.x,r1.x,r2.x),b=vec3(r0.y,r1.y,r2.y),d=vec3(r0.z,r1.z,r2.z);
N=cross(b,d)*n.x+cross(d,a)*n.y+cross(a,b)*n.z;L=p;LN=n;U=u;K=vec4(k.rgb*c,k.a);M=m;X=x;Y=y;gl_Position=uSee*vec4(W,1.);
if(uSnap.x>0.){vec2 s=gl_Position.xy/gl_Position.w;gl_Position.xy=(floor(s*uSnap*.5+.5)/(uSnap*.5))*gl_Position.w;}}`
  const NOISE = `float h1(float a){return fract(sin(a*91.17)*43758.5453);}float h2(vec2 a){return fract(sin(dot(a,vec2(127.1,311.7)))*43758.5453);}float h3(vec3 a){return fract(sin(dot(a,vec3(127.1,311.7,74.7)))*43758.5453);}
float n3(vec3 a){vec3 i=floor(a),f=fract(a);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 a){return n3(a)*.55+n3(a*2.1+7.)*.3+n3(a*4.3+3.)*.15;}
float ign(vec2 a){return fract(52.9829189*fract(dot(a,vec2(.06711056,.00583715))));}`
  const GROUND = 'uniform vec3 uTop,uLow;uniform vec4 uBack;vec3 back(vec2 s){float a=smoothstep(uBack.x,uBack.y,s.y);vec3 b=mix(uLow,uTop,a);float d=length((s-vec2(.5,uBack.w))*vec2(.8,1.));return b*(1.+uBack.z*(1.-smoothstep(.0,.75,d)));}'
  const FRAG = `in vec3 W0,N,L,LN;in vec2 U;in vec4 K,M;flat in vec4 X,Y;out vec4 O;
uniform vec3 uEye,uSunD,uSunC,uSky,uSoil;uniform mat4 uSunM,uSpotM;uniform sampler2DShadow uSunS,uSpotS;uniform vec4 uSoft;uniform vec2 uSize;uniform int uTaps;
uniform int uLamps;uniform vec4 uLP[8],uLC[8],uLA[8];uniform vec4 uFog;uniform sampler2D uPic;uniform float uHasPic,uFacets,uGloss,uToon;uniform vec3 uCutC,uCutC2,uCutN;uniform int uSpotOn;uniform float uGraze;
${CLIP}${NOISE}${GROUND}
float shade(sampler2DShadow s,mat4 m,vec3 w,vec3 n,float soft,float bias){vec4 q=m*vec4(w+n*bias,1.);vec3 c=q.xyz/q.w*.5+.5;if(any(lessThan(c,vec3(0)))||any(greaterThan(c,vec3(1))))return 1.;
float a=ign(gl_FragCoord.xy)*6.2832,o=0.;c.z-=uGraze*(q.w>1.0001?1./(q.w*q.w):1.);for(int i=0;i<uTaps;i++){float f=(float(i)+.5)/float(uTaps),b=float(i)*2.39996+a;o+=texture(s,vec3(c.xy+vec2(cos(b),sin(b))*sqrt(f)*soft,c.z));}return o/float(uTaps);}
vec3 room(vec3 r,float ro){float y=r.y;vec3 c=mix(uSoil,uSky,smoothstep(-.35-ro,.35+ro,y));
float a=smoothstep(.55-ro*.4,.62+ro*.5,1.-abs(r.x*.8+r.z*.35-.45)*1.6)*smoothstep(-.1,.35,y)*(1.-smoothstep(.75,1.,y));float b=smoothstep(.72-ro*.4,.8+ro*.4,1.-abs(r.x+.75)*1.9)*smoothstep(-.3,.1,y);
return c*1.1+(uSunC*.55+uSky*1.4)*(a*1.1+b*.5)*(1.-ro*.72)*uGloss;}
void main(){vec3 col=K.rgb;float ro=M.x,me=M.y,gl=M.z;int kind=int(M.w+.5);bool cap=false;if(U.y>Y.x-1e-4||U.y<Y.z)discard;vec3 W=W0;
#ifdef CUT
if(dot(uCut.xyz,W)>uCut.w)discard;cap=!gl_FrontFacing;
if(cap){vec3 e=W-uEye;W=uEye+e*(uCut.w-dot(uCut.xyz,uEye))/dot(uCut.xyz,e);}
#endif
vec3 g=normalize(cross(dFdx(W0),dFdy(W0)));if(cap)g=uCutN;vec3 n=uFacets>.5?g:normalize(N);vec3 v=normalize(uEye-W);if(!cap&&dot(g,v)<0.)g=-g;if(dot(n,g)<0.)n=-n;
vec3 al=abs(LN);vec2 f=al.y>al.x&&al.y>al.z?L.xz:al.x>al.z?L.zy:L.xy;float s=X.y;
float pa=1.;float bump=0.;float px=length(fwidth(L))*1.;
if(kind==1){float a=fb(L*26.+s);bump=a*.0035;col*=.94+.12*fb(L*3.+s);}
else if(kind==2){vec3 q=X.z>.5?L.yxz:L;if(X.z>1.5)q=L.zyx;float a=fb(vec3(q.x*2.2+s,q.y*34.,q.z*34.)),b=n3(vec3(q.x*.9+s*3.,q.yz*7.));col*=mix(.62,1.12,smoothstep(.2,.75,a*.6+b*.5));bump=a*.0012;ro=clamp(ro+(a-.5)*.2,.05,1.);}
else if(kind==3){vec2 q=f*260.;float w=sin(q.x)*sin(q.y);float fade=clamp(1.-px*160.,0.,1.);bump=w*.0006*fade+fb(L*9.+s)*.004;col*=.93+.07*w*fade+.08*(fb(L*40.+s)-.5);}
else if(kind==4){float a=n3(vec3(f.x*3.,f.y*260.,s));ro=clamp(ro+(a-.5)*.18,.05,1.);col*=.95+.1*a;}
else if(kind==5){float a=fb(L*60.+s);bump=a*.0009;col*=.95+.09*fb(L*12.+s);}
else if(kind==6){float a=fb(L*14.+s),b=n3(L*70.+s);bump=a*.003+step(.93,b)*-.003;col*=.84+.26*fb(L*2.3+s)+.05*b;}
else if(kind==7){float a=fb(L*11.+s);bump=a*.011+n3(L*3.7+s)*.012;col*=.97+.06*a;}
else if(kind==8){vec2 q=f/vec2(.225,.075);q.x+=.5*mod(floor(q.y),2.);vec2 e=fract(q),i=floor(q);vec2 z=smoothstep(vec2(.0),vec2(.05,.13),e)*smoothstep(vec2(.0),vec2(.05,.13),1.-e);float k2=z.x*z.y;col=mix(col*.55+.12,col*(.72+.5*h2(i+s)),k2);bump=k2*.006+fb(L*40.)*.002;}
else if(kind==9){vec2 q=f/max(.05,X.w);vec2 e=fract(q),i=floor(q);float z=smoothstep(0.,.025,min(min(e.x,1.-e.x),min(e.y,1.-e.y)));col*=mix(.45,.9+.18*h2(i+s),z);bump=z*.003;ro=mix(.9,ro,z);}
else if(kind==10){float w=max(.06,X.w);float i=floor(f.y/w);float o=h1(i+s)*3.;float j=floor((f.x+o)/1.7);float e=min(fract(f.y/w),1.-fract(f.y/w))*w,e2=min(fract((f.x+o)/1.7),1.-fract((f.x+o)/1.7))*1.7;float z=smoothstep(0.,.006,min(e,e2));float r=h2(vec2(i,j)+s);float a=fb(vec3(f.x*2.+r*9.,f.y*40.,r*7.));col*=mix(.3,1.,z)*(.7+.42*r)*mix(.74,1.1,a);bump=z*.002+a*.0008;}
else if(kind==11){float a=n3(L*90.+s),b=fb(L*5.+s);bump=a*.012;col*=.62+.5*b+.3*(a-.5);}
if(bump!=0.){vec3 dx=dFdx(W0),dy=dFdy(W0);float bx=dFdx(bump),by=dFdy(bump);vec3 r1=cross(dy,n),r2=cross(n,dx);float de=dot(dx,r1);vec3 nb=abs(de)*n-sign(de)*(bx*r1+by*r2);if(dot(nb,nb)>1e-20)n=normalize(nb);}
if(uHasPic>.5){vec4 t=texture(uPic,U);col*=t.rgb;if(t.a<.5&&K.a>.99)discard;gl*=dot(t.rgb,vec3(.33));if(K.a<=.99)pa=t.a;}
if(kind==14){float w=U.y*Y.w-Y.y,b=fract(w);float e=smoothstep(.0,.18,b)*(1.-smoothstep(.42,.6,b));col*=mix(.42,1.25,e);gl*=mix(.35,1.3,e);}
if(kind==13){float nv=min(abs(dot(n,v)),1.),e=pow(1.-nv,1.7);vec3 q=col*(gl*e+.10+.35*max(dot(n,uSunD),0.)*e)+uSunC*pow(max(dot(reflect(-v,n),uSunD),0.),60.)*.35;float mx=max(q.r,max(q.g,q.b)),al=clamp(K.a*(.25+1.9*e),0.,1.);O=vec4(q/(1.+mx),al);return;}
if(kind==12){float nv=min(abs(dot(n,v)),1.),s=smoothstep(-.25,.5,dot(n,uSunD));float e=pow(1.-nv,2.2)*smoothstep(0.,.42,nv)*s*2.4;vec3 q=col*gl*e;float mx=max(q.r,max(q.g,q.b));O=vec4(q/(1.+mx)/max(.001,min(e,1.)),clamp(e,0.,1.));return;}
if(cap){n=uCutN;col=(X.x>1.5?uCutC2:uCutC)*(.97+.05*fb(W*30.));ro=.85;me=0.;gl=0.;}
float a=max(.03,ro*ro),nv=clamp(dot(n,v),.02,1.);vec3 f0=mix(vec3(.04),col,me),dc=col*(1.-me);vec3 o=vec3(0.);
{vec3 l=uSunD;float nl=dot(n,l);if(uToon>0.)nl=smoothstep(0.,.12,nl)*.75+smoothstep(.45,.6,nl)*.25;if(nl>0.){float sh=shade(uSunS,uSunM,W,g,uSoft.x,uSoft.y*(1.7-nl));vec3 h=normalize(l+v);float nh=max(dot(n,h),0.),d=nh*nh*(a*a-1.)+1.;float sp=a*a/(3.1416*d*d)*.25/mix(nv,1.,.4);vec3 fr=f0+(1.-f0)*pow(1.-clamp(dot(h,v),0.,1.),5.);o+=uSunC*nl*sh*(dc+fr*min(sp,14.)*uGloss);}}
for(int i=0;i<uLamps;i++){vec3 q=uLP[i].xyz-W;float d=length(q);vec3 l=q/d;float nl=dot(n,l);float w=uLA[i].w<-1.5?1.:smoothstep(uLA[i].w,mix(uLA[i].w,1.,.35),dot(-l,uLA[i].xyz));if(nl<=0.||w<=0.)continue;float fa=pow(clamp(1.-pow(d/uLP[i].w,4.),0.,1.),2.)/(d*d+.06);
float sh=1.;if(i==0&&uSpotOn==1)sh=shade(uSpotS,uSpotM,W,g,uSoft.z/max(d,.3),uSoft.w*(1.+d)*(1.6-nl));vec3 h=normalize(l+v);float nh=max(dot(n,h),0.),e=nh*nh*(a*a-1.)+1.;float sp=a*a/(3.1416*e*e)*.25/mix(nv,1.,.4);vec3 fr=f0+(1.-f0)*pow(1.-clamp(dot(h,v),0.,1.),5.);o+=uLC[i].rgb*fa*w*nl*sh*(dc+fr*min(sp,10.)*uGloss);}
float up=n.y*.5+.5;vec3 am=mix(uSoil,uSky,up);o+=dc*am;vec3 fr=f0+(max(vec3(1.-ro),f0)-f0)*pow(1.-nv,5.);o+=fr*room(reflect(-v,n),ro)*mix(1.,.35,ro)*(K.a<.99?1.6:1.);
o+=col*gl;float al2=K.a;if(al2<.99){float e=dot(fr,vec3(.33));al2=clamp(al2+e*1.4+dot(o,vec3(.05))*0.,0.,1.);}
float d=length(uEye-W);float fo=uFog.x>0.?(1.-exp(-pow(max(0.,d-uFog.y)*uFog.x,1.5)))*clamp(1.-(W.y-uFog.z)*uFog.w,0.,1.):0.;vec2 sc=gl_FragCoord.xy/uSize;o=mix(o,back(sc),fo);
float mx=max(o.r,max(o.g,o.b));O=vec4(o/(1.+mx),cap?.4:al2*pa);}`
  const FULL = 'out vec2 S;void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));S=p;gl_Position=vec4(p*2.-1.,1.,1.);}'
  const DEEP = 'uniform sampler2D uD;uniform vec2 uNF;float far(vec2 s){float z=texture(uD,s).r*2.-1.;return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x));}'
  const PROGRAMS = {
    set: [VERT, FRAG], cut: [VERT, `#define CUT\n${FRAG}`],
    shadow: [`${PLACE}uniform mat4 uSee;out vec3 W;out float T;flat out float C;flat out vec2 Z;void main(){vec4 q=vec4(p,1.);W=vec3(dot(r0,q),dot(r1,q),dot(r2,q));C=x.x;T=u.y;Z=y.xz;gl_Position=uSee*vec4(W,1.);}`, `in vec3 W;in float T;flat in float C;flat in vec2 Z;${CLIP}void main(){if(T>Z.x-1e-4||T<Z.y)discard;if(C>.5&&dot(uCut.xyz,W)>uCut.w)discard;}`],
    back: [FULL, `in vec2 S;out vec4 O;${GROUND}void main(){vec3 o=back(S);O=vec4(o/(1.+max(o.r,max(o.g,o.b))),1.);}`],
    // How much of the sky a point can see, from the depth alone. That is what makes small things sit on the ground.
    corner: [FULL, `in vec2 S;out vec4 O;${DEEP}${NOISE}uniform vec2 uPx,uView;uniform float uReach;
vec3 at(vec2 s){vec2 z=vec2(textureSize(uD,0));s=(floor(s*z)+.5)/z;float d=far(s);return vec3((s*2.-1.)*uView*d,-d);}
void main(){vec2 S0=S+uPx*.25;vec3 p=at(S0);if(-p.z>uNF.y*.9){O=vec4(1.);return;}vec3 a=at(S0+vec2(uPx.x,0.))-p,b=p-at(S0-vec2(uPx.x,0.)),c=at(S0+vec2(0.,uPx.y))-p,d=p-at(S0-vec2(0.,uPx.y));vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
float r=uReach/(-p.z*uView.y)*.5,o=0.,g=ign(gl_FragCoord.xy)*6.2832;for(int i=0;i<14;i++){float f=(float(i)+.5)/14.,e=float(i)*2.39996+g;vec2 s=S0+vec2(cos(e)*uPx.x/uPx.y,sin(e))*f*r;vec3 q=at(s)-p;float l=length(q);o+=max(0.,dot(n,q/l)-.12)*(1.-smoothstep(uReach*.5,uReach*1.6,l));}
O=vec4(clamp(1.-o/14.*2.1,0.,1.),-p.z/uNF.y,0.,1.);}`],
    calm: [FULL, `in vec2 S;out vec4 O;uniform sampler2D uA;uniform vec2 uPx;void main(){vec2 c=texture(uA,S).rg;float o=0.,w=0.;for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){vec2 q=texture(uA,S+vec2(i,j)*uPx).rg;float k=1./(1.+abs(q.g-c.g)/max(c.g,.0001)*60.);o+=q.r*k;w+=k;}O=vec4(o/w,c.g,0.,1.);}`],
    // Everything out of focus becomes a disc. What lies in front may spread over what is behind, never the other way round.
    lens: [FULL, `in vec2 S;out vec4 O;${DEEP}uniform sampler2D uC;uniform vec2 uPx;uniform vec3 uFocus;float coc(float d){return clamp(abs(d-uFocus.x)/d*uFocus.y,0.,uFocus.z);}
void main(){float d=far(S),c=coc(d);vec3 q=texture(uC,S).rgb;q/=max(.02,1.-max(q.r,max(q.g,q.b)));vec3 o=q;float t=1.,r=1.,a=0.;for(int i=0;i<70;i++){a+=2.39996;r+=1./r;if(r>uFocus.z)break;vec2 s=S+vec2(cos(a),sin(a))*uPx*r;vec3 e=texture(uC,s).rgb;e/=max(.02,1.-max(e.r,max(e.g,e.b)));float z=far(s),k=coc(z);if(z>d)k=min(k,c*2.);float m=smoothstep(r-.7,r+.7,k);o+=mix(o/t,min(e,vec3(9.)),m);t+=1.;}
o/=t;O=vec4(o/(1.+max(o.r,max(o.g,o.b))),c/uFocus.z);}`],
    glow: [FULL, 'in vec2 S;out vec4 O;uniform sampler2D uC;uniform vec2 uPx;uniform float uFrom;void main(){vec3 o=vec3(0.);for(int i=-1;i<=1;i+=2)for(int j=-1;j<=1;j+=2){vec3 q=texture(uC,S+vec2(i,j)*uPx).rgb;if(uFrom>0.){q/=max(.02,1.-max(q.r,max(q.g,q.b)));q*=smoothstep(uFrom,uFrom*2.2,max(q.r,max(q.g,q.b)));q=min(q,vec3(12.));}o+=q*.25;}O=vec4(o,1.);}'],
    spread: [FULL, 'in vec2 S;out vec4 O;uniform sampler2D uC;uniform vec2 uPx;void main(){vec3 o=texture(uC,S).rgb*.196;for(int i=1;i<5;i++){float w=i==1?.175:i==2?.121:i==3?.065:.041;o+=(texture(uC,S+uPx*float(i)*1.5).rgb+texture(uC,S-uPx*float(i)*1.5).rgb)*w;}O=vec4(o,1.);}'],
    show: [FULL, `in vec2 S;out vec4 O;${DEEP}${NOISE}uniform sampler2D uC,uA,uB,uG,uG2;uniform vec4 uOn;uniform vec4 uLook;uniform vec3 uTint,uInk;uniform vec4 uLine,uOld;uniform vec2 uPx;uniform float uTime;uniform vec4 uPrint,uEtch,uFlat;uniform vec3 uPaper,uDark,uRamp[6];
vec3 film(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec2 s=S;if(uOld.x>0.)s=(floor(S*uOld.xy)+.5)/uOld.xy;vec3 c=texture(uC,s).rgb;c/=max(.004,1.-max(c.r,max(c.g,c.b)));float ao=mix(1.,texture(uA,s).r,uOn.x*smoothstep(.5,.9,texture(uC,s).a));
if(uOn.y>0.){vec4 b=texture(uB,s);float m=smoothstep(.06,.2,b.a);vec3 q=b.rgb/max(.02,1.-max(b.r,max(b.g,b.b)));c=mix(c,q,m);}
c*=mix(vec3(ao),vec3(1.),clamp(dot(c,vec3(.12)),0.,.6));c+=(texture(uG,s).rgb*.6+texture(uG2,s).rgb*.7)*uOn.z;
if(uLine.x>0.){vec2 e=uPx*uLine.x;float d=far(s),a=far(s+vec2(e.x,0.)),b=far(s-vec2(e.x,0.)),g=far(s+vec2(0.,e.y)),h=far(s-vec2(0.,e.y));float k=(abs(a+b-2.*d)+abs(g+h-2.*d))/d;c=mix(c,uInk,smoothstep(uLine.y,uLine.y*2.5,k)*uLine.z);}
c*=uLook.x*uTint;{float y=dot(c,vec3(.27,.6,.13));float hi=max(c.r,max(c.g,c.b));c=mix(c,vec3(y),.06+.34*smoothstep(.7,5.,hi));}c=film(c*.92);c=pow(c,vec3(1./2.2));float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,uLook.y);c=mix(c,c*c*(3.-2.*c),uLook.z);
vec2 v=(S-.5)*vec2(.92,1.);c*=1.-uLook.w*smoothstep(.25,.85,length(v));c+=(h2(gl_FragCoord.xy+floor(uTime*24.)*17.3)-.5)*uOn.w;
if(uOld.z>0.){vec2 q=mod(floor(S*uOld.xy),4.);float b=mod(q.x*2.+q.y*3.+floor(q.y*.5)*2.,4.)*.25+mod(q.x+q.y*2.,4.)*.0625;c=floor(c*uOld.z+b)/uOld.z;}
if(uPrint.x>0.||uEtch.x>0.||uFlat.x>0.){float in0=step(far(S),uNF.y*.8),e=in0;if(uFlat.y>.5){in0=e=1.;}else if(uPrint.y<=0.){for(int i=0;i<8;i++){float a=float(i)*.7854;e+=step(far(S+vec2(cos(a),sin(a))*uPx*.8),uNF.y*.8);}e/=9.;in0=1.;}else for(int i=0;i<36;i++){float a=float(i)*.5236,w=(i<12?.4:i<24?.75:1.)*uPrint.y*(1.+.22*sin(a*3.+floor(S.y*9.)*2.1)*sin(floor(S.x*7.)*1.7));e=max(e,step(far(S+vec2(cos(a),sin(a))*uPx*w),uNF.y*.8));}
float y=dot(c,vec3(.3,.59,.11));y=clamp((y-.5)*uPrint.z+.5,0.,1.);
if(uFlat.x>0.){float v=clamp(y,0.,.9999)*uFlat.x,i=floor(v),g=fract(v),w=clamp(fwidth(v)*1.2,.015,.4);int a=int(i),b=min(a+1,int(uFlat.x)-1);vec3 p=mix(uRamp[a],uRamp[b],smoothstep(1.-w,1.,g));p=mix(uPaper,p,in0);p=mix(p,c,uPrint.w*in0);O=vec4(p*e,e);return;}
if(uEtch.x>0.){float z=far(S),a=uEtch.y;vec2 g=S/uPx;float w0=(n3(vec3(g*.012,1.))-.5)*1.1,k=1.-y;float v=(g.x*sin(a)+g.y*cos(a))/uEtch.x+(in0>.5&&z<uNF.y*.8?z*uEtch.z:0.)+w0,l=abs(fract(v)-.5)*2.;float aa=clamp(1.6/uEtch.x,.05,.6),t=smoothstep(.1,.95,k)*.92;float d=t<.04?0.:1.-smoothstep(t-aa*.5,t+aa*.5,l);
float a2=a+1.05,v2=(g.x*sin(a2)+g.y*cos(a2))/uEtch.x*.94+(z<uNF.y*.8?z*uEtch.z*.6:0.)-w0,l2=abs(fract(v2)-.5)*2.,t2=clamp((k-.52)/.48,0.,1.)*.85*uEtch.w;d=max(d,t2<.03?0.:1.-smoothstep(t2-aa*.5,t2+aa*.5,l2));d=max(d,smoothstep(.9,1.,k));vec3 p=mix(uPaper,uDark,d*in0);p=mix(p,mix(c,uPaper,.25)*mix(1.,.35,d),uPrint.w*in0);O=vec4(p*e,e);return;}
vec2 q=mat2(.7071,.7071,-.7071,.7071)*(S/uPx)/uPrint.x;vec2 f0=fract(q)-.5;float k=length(f0)*1.35,t=sqrt(clamp(1.-y,0.,1.))*1.02;float d=1.-smoothstep(t-.12,t+.12,k);d=mix(d,1.-y,.22);
vec3 p=mix(uPaper,uDark,d*in0);p=mix(p,c,uPrint.w*in0);p*=.985+.03*h2(floor(gl_FragCoord.xy*.5));O=vec4(p*e,e);return;}
O=vec4(c,1.);}`]
  }

  // ---- the one context ---------------------------------------------------------------------------
  let G = null
  /** How finely the preview is drawn. A computer without a graphics card steps down by itself. An export never does. */
  const LEVELS = [{ scale: 1, taps: 20, soft: true }, { scale: 0.62, taps: 10, soft: true }, { scale: 0.42, taps: 5, soft: false, plain: true }, { scale: 0.26, taps: 2, soft: false, plain: true }]
  let level = 0
  function open() {
    if (G) return G
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(DATA.width * (DATA.quality || 1)); canvas.height = Math.round(DATA.height * (DATA.quality || 1))
    const g = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
    if (!g) throw new Error('This computer cannot draw sets with real light. Choose a drawn look for this film')
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (G && G.g === g) G = null })
    const half = g.getExtension('EXT_color_buffer_float') || g.getExtension('EXT_color_buffer_half_float')
    g.getExtension('OES_texture_float_linear')
    const one = (type, text) => { const s = g.createShader(type); g.shaderSource(s, HEAD + text); g.compileShader(s); return s }
    const programs = {}
    for (const [name, [v, f]] of Object.entries(PROGRAMS)) { const p = g.createProgram(); const [a, b] = [one(g.VERTEX_SHADER, v), one(g.FRAGMENT_SHADER, f)]; g.attachShader(p, a); g.attachShader(p, b); g.linkProgram(p); programs[name] = { p, a, b, at: {} } }
    for (const [name, x] of Object.entries(programs)) if (!g.getProgramParameter(x.p, g.LINK_STATUS)) throw new Error(`The renderer did not start (${name}): ${(g.getShaderInfoLog(x.a) || g.getShaderInfoLog(x.b) || g.getProgramInfoLog(x.p) || '').slice(0, 300)}`)
    const empty = g.createVertexArray()
    const white = g.createTexture(); g.bindTexture(g.TEXTURE_2D, white); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]))
    const feed = g.createBuffer()
    G = { g, canvas, programs, empty, white, feed, half: !!half, shapes: new Map(), pictures: new Map(), sets: new Map(), times: [] }
    G.shadow = [depthMap(2048), depthMap(1024)]
    G.small = null
    return G
  }
  function depthMap(n) {
    const g = G.g; const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, g.DEPTH_COMPONENT24, n, n)
    for (const [k, v] of [[g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v)
    const b = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, b); g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, t, 0); g.drawBuffers([g.NONE]); g.readBuffer(g.NONE)
    return { t, b, n }
  }
  /** The canvases between the set and the finished frame, for one size. */
  function targets(w, h) {
    const key = `${w} ${h}`
    if (G.sets.has(key)) { const t = G.sets.get(key); G.sets.delete(key); G.sets.set(key, t); return t }
    const g = G.g
    if (G.sets.size > 2) { const [old, l] = G.sets.entries().next().value; G.sets.delete(old); for (const x of Object.values(l)) { g.deleteFramebuffer(x.b); if (x.t) g.deleteTexture(x.t); if (x.d) g.deleteTexture(x.d); for (const r of x.r || []) g.deleteRenderbuffer(r) } }
    const [inner, outer, type] = G.half ? [g.RGBA16F, g.RGBA, g.HALF_FLOAT] : [g.RGBA8, g.RGBA, g.UNSIGNED_BYTE]
    const tex = (a, b, c, d, e, near) => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, c, a, b, 0, d, e, null); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, near ? g.NEAREST : g.LINEAR], [g.TEXTURE_MAG_FILTER, near ? g.NEAREST : g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); return t }
    const plain = (a, b) => { const o = { w: Math.max(1, Math.round(a)), h: Math.max(1, Math.round(b)) }; o.t = tex(o.w, o.h, inner, outer, type); o.b = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, o.b); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, o.t, 0); return o }
    const many = Math.min(4, g.getParameter(g.MAX_SAMPLES))
    const set = { w, h, b: g.createFramebuffer(), r: [g.createRenderbuffer(), g.createRenderbuffer()] }
    g.bindFramebuffer(g.FRAMEBUFFER, set.b)
    for (const [i, f, a] of [[0, inner, g.COLOR_ATTACHMENT0], [1, g.DEPTH_COMPONENT24, g.DEPTH_ATTACHMENT]]) { g.bindRenderbuffer(g.RENDERBUFFER, set.r[i]); g.renderbufferStorageMultisample(g.RENDERBUFFER, many, f, w, h); g.framebufferRenderbuffer(g.FRAMEBUFFER, a, g.RENDERBUFFER, set.r[i]) }
    const done = plain(w, h)
    done.d = tex(w, h, g.DEPTH_COMPONENT24, g.DEPTH_COMPONENT, g.UNSIGNED_INT, true)
    g.bindFramebuffer(g.FRAMEBUFFER, done.b); g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, done.d, 0)
    if (g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE) throw new Error('The renderer has no room for a picture of this size')
    const t = { set, done, a1: plain(w / 2, h / 2), a2: plain(w / 2, h / 2), blur: plain(w / 2, h / 2), g1: plain(w / 4, h / 4), g2: plain(w / 4, h / 4), g3: plain(w / 12, h / 12), g4: plain(w / 12, h / 12) }
    G.sets.set(key, t)
    return t
  }
  const spot = (x, name) => (name in x.at ? x.at[name] : (x.at[name] = G.g.getUniformLocation(x.p, name)))
  function use(name, values) {
    const g = G.g; const x = G.programs[name]
    g.useProgram(x.p)
    let unit0 = 0
    for (const [k, v] of Object.entries(values)) {
      const at = spot(x, k)
      if (at === null) continue
      if (v && v.tex) { g.activeTexture(g.TEXTURE0 + unit0); g.bindTexture(g.TEXTURE_2D, v.tex); g.uniform1i(at, unit0++) }
      else if (v && v.int !== undefined) g.uniform1i(at, v.int)
      else if (v && v.many) g.uniform4fv(at, v.many)
      else if (v && v.colours) { const o = new Float32Array(18); v.colours.forEach((c, i) => o.set(srgb(c), i * 3)); g.uniform3fv(at, o) }
      else if (typeof v === 'number') g.uniform1f(at, v)
      else if (v.length === 16) g.uniformMatrix4fv(at, false, v)
      else g[`uniform${v.length}fv`](at, v)
    }
    x.next = unit0
    return x
  }
  function pass(name, to, values) { const g = G.g; g.bindFramebuffer(g.FRAMEBUFFER, to ? to.b : null); g.viewport(0, 0, to ? to.w : G.out[0], to ? to.h : G.out[1]); use(name, values); g.bindVertexArray(G.empty); g.drawArrays(g.TRIANGLES, 0, 3) }
  function gpu(s) {
    let x = G.shapes.get(s.id)
    if (x) return x
    const g = G.g; x = { v: g.createVertexArray(), count: s.count }
    g.bindVertexArray(x.v); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, s.data, g.STATIC_DRAW)
    let o = 0
    for (const [i, n] of [[0, 3], [1, 3], [2, 2], [3, 3]]) { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, n, g.FLOAT, false, STRIDE * 4, o * 4); o += n }
    for (let i = 4; i < 11; i++) { g.enableVertexAttribArray(i); g.vertexAttribDivisor(i, 1) }
    G.shapes.set(s.id, x)
    return x
  }
  function picture(p) {
    let x = G.pictures.get(p.id)
    if (x && x.mark === p.mark) return x.t
    const g = G.g; const t = x ? x.t : g.createTexture()
    g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true); g.texImage2D(g.TEXTURE_2D, 0, g.SRGB8_ALPHA8, g.RGBA, g.UNSIGNED_BYTE, p.canvas); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false)
    g.generateMipmap(g.TEXTURE_2D)
    for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v)
    G.pictures.set(p.id, { t, mark: p.mark })
    return t
  }

  // ---- what things are made of ---------------------------------------------------------------------
  /** Roughness, metal, grain. `grain` picks a pattern in the program. */
  const STUFF = {
    plain: [0.6, 0, 0], paint: [0.42, 0, 0], plaster: [0.92, 0, 1], wood: [0.55, 0, 2], cloth: [0.95, 0, 3], metal: [0.32, 1, 4], chrome: [0.08, 1, 0], card: [0.9, 0, 5], concrete: [0.9, 0, 6], clay: [0.62, 0, 7], brick: [0.9, 0, 8], tiles: [0.35, 0, 9], planks: [0.55, 0, 10], grass: [1, 0, 11], plastic: [0.28, 0, 0], rubber: [0.8, 0, 0], glass: [0.05, 0, 0], gold: [0.22, 1, 0], skin: [0.6, 0, 0], leather: [0.45, 0, 5], air: [1, 0, 12], shell: [0.2, 0, 13], stream: [0.35, 0, 14]
  }
  /** Sets of light that work. A scene picks one and changes what it needs. */
  const LIGHT = {
    day: { sun: { from: [5, 8, 6], color: '#fff1da', power: 2.5, soft: 0.05 }, sky: '#b9d2f0', soil: '#8d7a66', fill: 0.54, back: ['#c4d6e2', '#e9e4d8'] },
    evening: { sun: { from: [8, 3.4, 3], color: '#ffb46b', power: 3.4, soft: 0.09 }, sky: '#8e8fc4', soil: '#6d4a42', fill: 0.42, back: ['#5a5480', '#e8a275'] },
    night: { sun: { from: [-5, 8, 4], color: '#8fb0ff', power: 0.75, soft: 0.1 }, sky: '#33477e', soil: '#1b1a2c', fill: 0.42, back: ['#070b18', '#121a30'] },
    lamp: { sun: { from: [-4, 9, 5], color: '#a9bcf5', power: 0.95, soft: 0.2 }, sky: '#7c8ab5', soil: '#6a5348', fill: 0.56, back: ['#0d0f18', '#1b1d29'] },
    studio: { sun: { from: [4, 9, 7], color: '#fff6ea', power: 1.75, soft: 0.22 }, sky: '#ffffff', soil: '#c9beb0', fill: 0.5, back: ['#e9e4da', '#d9d2c6'] },
    dark: { sun: { from: [5, 8, 4], color: '#ffffff', power: 2.3, soft: 0.12 }, sky: '#7f8ca8', soil: '#23242c', fill: 0.34, back: ['#0b0d13', '#1a1e29'] }
  }
  const known = (what, got, from) => { if (!(got in from)) throw new Error(`Unknown ${what} "${got}". Known: ${Object.keys(from).join(', ')}`); return from[got] }

  // ---- a set -----------------------------------------------------------------------------------------
  let count = 0
  function makeModel(ctx, q, opt = {}) {
    open()
    const { tl } = ctx
    const face = typeof q === 'string' ? ctx.$(q) : q
    if (!face) throw new Error(`No canvas for ${q}. Put <canvas class="wx set"></canvas> into the frame`)
    const paper = face.getContext('2d')
    const [FW, FH] = [face.clientWidth || DATA.width, face.clientHeight || DATA.height]
    const fine = Math.min(1, G.canvas.width / FW, G.canvas.height / FH, DATA.quality || 1)
    face.width = Math.round(FW * fine); face.height = Math.round(FH * fine)
    const base = known('light', opt.light || 'day', LIGHT)
    const seed = hash(ctx.id) % 997
    const nodes = []
    const lamps = []
    const pins = []
    const before = []; const lives = []
    // Numbers of all of these can be moved on the timeline.
    const sun = Object.assign({}, base.sun, opt.sun)
    const world = { fill: base.fill, back: base.back, sky: base.sky, soil: base.soil, halo: 0, haloAt: 0.5, horizon: [0.1, 0.9], fog: 0, fogFrom: 0, fogTop: 0, fogThin: 0, glow: 0.5, corners: 1, reach: 0.35, bright: 1, colour: 1.04, contrast: 0.25, edges: 0.32, grain: 0.035, tint: '#ffffff', gloss: 1, line: 0, lineFrom: 0.02, wet: 0, ink: '#1a1512', cut: null, cutColor: '#c9563c', cutColor2: '#e0a93a', pixels: 0, shades: 0, snap: 0, facets: false, toon: 0, print: 0, etch: 0, etchTurn: 20, etchBend: 6, etchCross: 1, flat: null, whole: false, margin: 14, hard: 1.35, keep: 0, paper: '#f6f1e4', dark: '#181614', ...opt.world }
    const cam = { lx: 0, ly: 0.8, lz: 0, far: 9, turn: 24, up: 24, fov: 28, roll: 0, focus: 0, blur: opt.blur == null ? 0.35 : opt.blur, shake: 0 }
    const polar = (to, was) => {
      const v = {}
      if (to.look) [v.lx, v.ly, v.lz] = to.look
      if (to.from) {
        const d = sub(to.from, to.look || [was.lx, was.ly, was.lz]); v.far = Math.hypot(...d); v.up = Math.asin(clamp(d[1] / v.far, -1, 1)) / RAD
        let a = Math.atan2(d[0], d[2]) / RAD; while (a - was.turn > 180) a -= 360; while (a - was.turn < -180) a += 360; v.turn = a
      }
      for (const k of ['far', 'turn', 'up', 'fov', 'roll', 'focus', 'blur', 'shake']) if (to[k] !== undefined) v[k] = to[k]
      return v
    }
    Object.assign(cam, polar(opt.camera || {}, cam))
    const last = Object.assign({}, cam)
    ctx.glide.push(cam)

    const place = (n) => {
      const [t, p, l] = [n.turn * RAD, n.tip * RAD, n.lean * RAD]; const [ct, st, cp, sp, cl, sl] = [Math.cos(t), Math.sin(t), Math.cos(p), Math.sin(p), Math.cos(l), Math.sin(l)]
      const [sx, sy, sz] = [n.grow * n.sx, n.grow * n.sy, n.grow * n.sz]
      // First lean, then tip, then turn.
      const m = new Float32Array([(ct * cl + st * sp * sl) * sx, cp * sl * sx, (-st * cl + ct * sp * sl) * sx, 0, (-ct * sl + st * sp * cl) * sy, cp * cl * sy, (st * sl + ct * sp * cl) * sy, 0, st * cp * sz, -sp * sz, ct * cp * sz, 0, n.x, n.y, n.z, 1])
      if (n.pivot) { const [a, b, c] = n.pivot; for (let k = 0; k < 3; k++) m[12 + k] += [a, b, c][k] - (m[k] * a + m[4 + k] * b + m[8 + k] * c) }
      return n.in ? mul(place(n.in), m) : m
    }
    const add = (s, given, more) => {
      const o = Object.fromEntries(Object.entries(given).filter(([, v]) => v !== undefined))
      const stuff = o.stuff ? known('stuff', o.stuff, STUFF) : STUFF.plain
      const n = Object.assign({ x: 0, y: 0, z: 0, turn: 0, tip: 0, lean: 0, grow: 1, sx: 1, sy: 1, sz: 1, color: '#d8d2c4', glow: 0, upto: 1, from: 0, flow: 0, beats: 8, clear: o.stuff === 'glass' ? 0.12 : o.stuff === 'shell' ? 0.4 : 1, rough: stuff[0], metal: stuff[1], show: 1, shadow: !['glass', 'shell'].includes(o.stuff), cut: false }, more, o, { shape: s, kind: stuff[2], seed: (nodes.length * 7.13 + seed) % 61, along: 0, size: o.size || 0.3 })
      if (o.stuff === 'shell' && o.glow === undefined) n.glow = 1.2
      if (o.along === 'y') n.along = 1; else if (o.along === 'z') n.along = 2
      if (n.in && !n.in.isNode && n.in.node) n.in = n.in.node
      if (n.in && n.in.cut) n.cut = n.in.cut
      n.isNode = true
      nodes.push(n)
      if (o.name) handle(n, o.name)
      return n
    }
    /**
     * A thing with a name can be clicked, moved and coloured by hand like everything else in a film. An empty frame on the page lies
     * where it is in the picture, and what is changed on that frame is done to the thing.
     */
    const handles = []
    function handle(n, name) {
      if (ctx.$(`[data-el="${name}"]`)) return
      const el = document.createElement('div'); el.setAttribute('data-el', name); el.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none'
      face.parentNode.insertBefore(el, face.nextSibling); RM.wrap(el)
      el.__set = (ov) => { n.by = ov && Object.keys(ov).length ? ov : null }
      n.byHand = true; handles.push({ n, el })
    }
    const under = (n, top) => { for (let u = n; u; u = u.in) if (u === top) return true; return false }
    /** Where a thing with a name is in the picture before anybody moved it: left, top, right, bottom. */
    const around = (list, top) => {
      const b = [1e9, 1e9, -1e9, -1e9]
      for (const { n, a } of list) { if (!under(n, top)) continue; const e = n.shape.ends; for (let i = 0; i < 8; i++) { const p = [0, 1, 2].map((k) => e[(i >> k) & 1][k]); const q = through([0, 1, 2].map((k) => a[k] * p[0] + a[4 + k] * p[1] + a[8 + k] * p[2] + a[12 + k])); if (q[3] < 0.01) continue; const [x, y] = [(q[0] / q[3] * 0.5 + 0.5) * FW, (0.5 - q[1] / q[3] * 0.5) * FH]; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y) } }
      return b[2] > b[0] ? b : null
    }
    /** Does by numbers what a person did by hand to a thing: move, turn, size, colour, how solid it is. */
    function byHand(list, V) {
      for (const { n: top, el } of handles) {
        const b = !EXPORT || top.by ? around(list, top) : null
        if (b && !EXPORT) { el.style.width = `${(b[2] - b[0]).toFixed(0)}px`; el.style.height = `${(b[3] - b[1]).toFixed(0)}px`; el.style.translate = `${(face.offsetLeft + b[0]).toFixed(1)}px ${(face.offsetTop + b[1]).toFixed(1)}px`; el.parentNode.style.transformOrigin = `${face.offsetLeft + (b[0] + b[2]) / 2}px ${face.offsetTop + (b[1] + b[3]) / 2}px` }
        const o = top.by
        if (!o || !b) continue
        const mine = list.filter(({ n }) => under(n, top)); const first = top.tone || mine[0].n.color
        const [cx, cy] = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; const size = o.scale == null ? 1 : o.scale; const a = (o.rotation || 0) * RAD
        const [mx, my] = [o.x || 0, o.y || 0]
        const at = m.where(top, [0, 0, 0]); const w = through(at)[3]; const per = FH / 2 / Math.tan((cam.fov * RAD) / 2) / w
        const [right, up, back] = [0, 1, 2].map((k) => [V.v[k], V.v[4 + k], V.v[8 + k]])
        const hub = V.eye.map((v, k) => v - back[k] * w + right[k] * ((cx - FW / 2) / per) - up[k] * ((cy - FH / 2) / per))
        const to = hub.map((v, k) => v + right[k] * (mx / per) - up[k] * (my / per)); const [c, s] = [Math.cos(-a), Math.sin(-a)]
        // Turned around the line of sight.
        const col = (e) => { const [x, y, z] = [dot(e, right), dot(e, up), dot(e, back)]; const [p, q] = [x * c - y * s, x * s + y * c]; return [0, 1, 2].map((k) => (right[k] * p + up[k] * q + back[k] * z) * size) }
        const [e1, e2, e3] = [col([1, 0, 0]), col([0, 1, 0]), col([0, 0, 1])]; const shift = [0, 1, 2].map((k) => to[k] - (e1[k] * hub[0] + e2[k] * hub[1] + e3[k] * hub[2]))
        const M = new Float32Array([...e1, 0, ...e2, 0, ...e3, 0, ...shift, 1])
        for (const x of mine) { x.a = mul(M, x.a); if (o.color && x.n.color === first) x.color = o.color; if (o.tint) x.tint = [o.tint, o.tintAmount == null ? 0.5 : o.tintAmount]; if (o.brightness != null) x.bright = o.brightness; if (o.opacity != null) x.clear = x.n.clear * o.opacity; if (o.hidden) x.gone = true }
      }
      return handles.some((h) => h.n.by) ? list.filter((x) => !x.gone && !(x.clear <= 0.004)) : list
    }
    const paint = (px, w, h, draw) => {
      const canvas = document.createElement('canvas'); canvas.width = Math.max(2, Math.round(w)); canvas.height = Math.max(2, Math.round(h))
      const p = { id: `p${++count}`, canvas, mark: 0, again(...a) { const g = canvas.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); draw(g, canvas.width, canvas.height, ...a); p.mark++ } }
      p.again(0)
      return p
    }
    /** Paints on one face. `live` paints again for every frame, for clocks and screens. */
    const withPaint = (o, w, h) => { if (!o.paint) return {}; const k = (o.sharp || 1) * Math.min(420, 1400 / Math.max(w, h)); const p = paint(0, w * k, h * k, o.paint); if (o.live) lives.push((t) => p.again(t)); return { picture: p, color: o.color || '#ffffff' } }
    const m = {
      cam, sun, world, tl,
      group: (o = {}) => add(null, Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined))),
      box: (o = {}) => { const [w, h, d] = [o.w ?? 1, o.h ?? 1, o.d ?? 1]; const long = o.along || (h > w && h > d ? 'y' : d > w ? 'z' : 'x'); return add(boxShape(w, h, d, o.round ?? Math.min(0.012, Math.min(w, h, d) * 0.12)), Object.assign({}, o, { along: long })) },
      cyl: (o = {}) => { const { r = 0.5, h = 1 } = o; const r2 = o.r2 ?? r; const e = Math.min(o.round ?? 0.01, h * 0.3, Math.max(r, r2) * 0.5); return add(turned([[0, 0], [Math.max(0, r - e), 0], [r, Math.min(e, h / 2)], [r2, h - Math.min(e, h / 2)], ...(o.open ? [[r2, h]] : [[Math.max(0, r2 - e), h], [0, h]])], o.sides || 40, o.sides && o.sides < 9 ? 1 : 50), Object.assign({ along: 'y' }, o)) },
      ball: (o = {}) => (o.paint ? add(globeShape(o.r ?? 0.5, 48, 24), Object.assign({}, o, withPaint(o, 2, 1))) : add(ballShape(o.r ?? 0.5, o.sides || 32), o)),
      bar: (o = {}) => add(barShape(o.r ?? 0.05, o.r2 ?? o.r ?? 0.05, o.h ?? 1, o.sides || 20), Object.assign({ along: 'y' }, o)),
      /** A thing turned on a lathe: vases, lamps, bottles, bells. */
      turned: (o) => add(turned(o.profile, o.sides || 48, o.crease ?? 42), Object.assign({ along: 'y' }, o)),
      tube: (o) => {
        let l = o.points
        if (o.bend !== false && l.length > 2) { const p = []; const n = l.length; const at = (i) => (o.closed ? l[(i + n) % n] : l[clamp(i, 0, n - 1)]); for (let i = 0; i < (o.closed ? n : n - 1); i++) for (let k = 0; k < 8; k++) { const t = k / 8; const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; p.push([0, 1, 2].map((j) => +(0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)).toFixed(4))) } if (!o.closed) p.push(l[n - 1]); l = p }
        return add(tubeShape(l, o.r ?? 0.02, !!o.closed, o.sides || 14), o)
      },
      slab: (o) => add(slabShape(o.points, o.d ?? 0.1, Math.min(o.round ?? 0, (o.d ?? 0.1) * 0.45)), Object.assign(withPaint(o, 1, 1), o)),
      wall: (o) => add(wallShape(o.w, o.h, o.d ?? 0.14, (o.holes || []).map(({ x = 0, y = 0, w, h }) => ({ x, y, w, h }))), Object.assign({ stuff: 'plaster' }, o)),
      /** A thin card that shows a picture on its front: signs, photographs, screens, letters. */
      card: (o) => { const [w, h] = [o.w ?? 1, o.h ?? 1]; return add(shape(`card ${w} ${h}`, (put) => quad(put, [[-w / 2, 0, 0], [0, 0, 1], 0, 0], [[w / 2, 0, 0], [0, 0, 1], 1, 0], [[w / 2, h, 0], [0, 0, 1], 1, 1], [[-w / 2, h, 0], [0, 0, 1], 0, 1])), Object.assign({ stuff: 'card' }, o, withPaint(o, w, h))) },
      ground: (o = {}) => add(boxShape(o.w ?? 60, 0.1, o.d ?? 60, 0), Object.assign({ y: -0.1, wide: true, stuff: 'plain', shadow: false }, o)),
      land: (o) => add(landShape(`${ctx.id} ${nodes.length}`, o.w ?? 20, o.d ?? 20, o.points ?? 60, o.height, o.paintBy || (() => '#ffffff')), Object.assign({ wide: true, color: '#ffffff', stuff: 'plaster' }, o, withPaint(o, o.w ?? 20, o.d ?? 20))),
      /** A world: paint(g, w, h) draws its map, longitude across and latitude up. `air` is the colour of its glowing edge. */
      globe: (o) => { const n = m.group({ name: o.name, x: o.x, y: o.y, z: o.z, turn: o.turn, tip: o.tip, lean: o.lean, in: o.in, grow: o.grow }); const r = o.r ?? 1; const p = paint(0, o.sharp || 1536, (o.sharp || 1536) / 2, o.paint); n.ball = add(globeShape(r), Object.assign({ color: '#ffffff', rough: 0.95, glow: o.glow || 0, shadow: o.shadow, in: n }, { picture: p })); if (o.air) add(globeShape(r * 1.035), { color: o.air, stuff: 'air', glow: o.airPower || 1, clear: 0.5, shadow: false, in: n }); return n },
      /** Light that comes from a place. With `aim` it is a cone. The first one with `shadow` throws a soft shadow. */
      lamp: (o) => { const l = Object.assign({ x: 0, y: 2, z: 0, color: '#ffc37a', power: 3, reach: 7, aim: null, angle: 40, shadow: false }, o); if (l.in && l.in.node) l.in = l.in.node; lamps.push(l); return l },
      camera: (to, { at = 0, dur = 2, ease = 'sine.inOut' } = {}) => { const v = polar(to, last); Object.assign(last, v); tl.to(cam, Object.assign({ duration: Math.max(0.001, dur), ease }, v), at); return m },
      paint,
      /** Something to work out before every frame, from the time alone. */
      each: (fn) => { before.push(fn); return m },
      /** The place of a thing in the set right now, or of a point on it. */
      where: (n, p = [0, 0, 0]) => { fresh(); const a = place(n.node || n); return [0, 1, 2].map((k) => a[k] * p[0] + a[4 + k] * p[1] + a[8 + k] * p[2] + a[12 + k]) },
      /** Where a point of the set is in the picture: x, y, px per metre. */
      project: (p) => { fresh(); const [x, y, , w] = through(p); return [((x / w) * 0.5 + 0.5) * FW, (0.5 - (y / w) * 0.5) * FH, (FH / 2 / Math.tan((cam.fov * RAD) / 2)) / w] },
      /** Text or a drawing of the page that stays on a point of the set, with a thin line to it if wanted. */
      pin: (sel, on, o = {}) => {
        const el = typeof sel === 'string' ? ctx.$(sel) : sel
        if (!el) throw new Error(`Nothing matches "${sel}" to pin`)
        const s = Object.assign({ dx: 0, dy: 0, p: o.at > 0 ? 0 : 1, color: '#ffffff', width: 3, dot: 7 }, o)
        el.style.position = 'absolute'; el.style.left = '0'; el.style.top = '0'
        if (o.at > 0) { tl.fromTo(s, { p: 0 }, { p: 1, duration: o.dur || 0.5, ease: 'power2.out' }, o.at); tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.25 }, o.at + (o.dur || 0.5) * 0.7) }
        if (o.out != null) { tl.to(s, { p: 0, duration: 0.25 }, o.out); tl.to(el, { opacity: 0, duration: 0.2 }, o.out) }
        pins.push({ el, on, s })
        return s
      }
    }
    for (const more of RM.modelKit || []) more(m, ctx, { place, add, known })

    let see = null; let busy = false; let stale = null; let moment = 0
    // A canvas of the page is painted before the set. If it asks where something is, what moves is worked out first.
    ctx.onFrame((t) => { stale = t })
    function fresh() { if (stale === null || busy) return; moment = stale; stale = null; busy = true; for (const fn of before) fn(moment); busy = false; see = view(moment).both }
    // While things are being moved the camera is asked anew, never remembered from the picture before.
    const through = (p) => { const a = busy || !see ? view(moment).both : see; return [0, 1, 2, 3].map((k) => a[k] * p[0] + a[4 + k] * p[1] + a[8 + k] * p[2] + a[12 + k]) }
    function view(now) {
      const k = cam.shake ? cam.shake * 0.01 : 0; const f = Math.floor(now * 24)
      const t = [cam.lx + jit(f, 3) * k, cam.ly + jit(f, 9) * k, cam.lz + jit(f, 5) * k]; const [a, b] = [cam.turn * RAD, cam.up * RAD]
      const eye = [t[0] + Math.sin(a) * Math.cos(b) * cam.far, t[1] + Math.sin(b) * cam.far, t[2] + Math.cos(a) * Math.cos(b) * cam.far]
      const up = cam.roll ? (() => { const z = unit(sub(eye, t)); const x = unit(cross([0, 1, 0], z)); const y = cross(z, x); const r = cam.roll * RAD; return y.map((v, i) => v * Math.cos(r) + x[i] * Math.sin(r)) })() : [0, 1, 0]
      const near = Math.max(0.03, cam.far * 0.03); const far = Math.max(80, cam.far * 12); const aspect = FW / FH
      const v = lookAt(eye, t, up)
      return { eye, near, far, aspect, v, both: mul(lens(cam.fov, aspect, near, far), v) }
    }
    let bounds = null
    /** How much room the shadow of the sun has to cover. */
    function reach(list) {
      if (sun.reach) return { c: sun.around || [cam.lx, cam.ly, cam.lz], r: sun.reach }
      if (bounds) return bounds
      const lo = [1e9, 1e9, 1e9]; const hi = [-1e9, -1e9, -1e9]
      for (const { n, a } of list) { if (n.wide || !n.shadow) continue; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], a[12 + k] - n.shape.reach); hi[k] = Math.max(hi[k], a[12 + k] + n.shape.reach) } }
      if (hi[0] < lo[0]) return (bounds = { c: [0, 0, 0], r: 5 })
      const c = lo.map((v, k) => (v + hi[k]) / 2)
      return (bounds = { c, r: Math.min(26, Math.hypot(...sub(hi, lo)) / 2 + 0.3) })
    }

    function draw(t, now) {
      open()
      const g = G.g; const L = EXPORT ? LEVELS[0] : LEVELS[level]; const began = performance.now()
      busy = true; moment = now; for (const fn of before) fn(t); for (const fn of lives) fn(t); busy = false
      let list = []
      for (const n of nodes) { if (!n.shape || n.show < 0.5) continue; let up = n.in; let on = true; while (up) { if (up.show < 0.5) { on = false; break } up = up.in } if (on && n.clear > 0.004) list.push({ n, a: place(n) }) }
      const V = view(now); see = V.both; stale = null
      if (handles.length) list = byHand(list, V)
      // A wet street: everything once more, upside down under a ground that can be seen through a little.
      if (world.wet) list = list.concat(list.filter(({ n, a }) => !n.wide && a[13] > -0.05).map((x) => ({ ...x, a: mul(FLIP, x.a), flip: true })))
      // Alike things are drawn together. What can be seen through comes last, from far to near.
      const groups = new Map(); const glass = []
      for (const x of list) { const { n } = x; if (x.clear === undefined) x.clear = n.clear; if (x.clear < 0.995) { glass.push(x); continue } const key = `${n.shape.id}|${n.picture ? n.picture.id : ''}|${n.cut ? 1 : 0}|${x.flip ? 1 : 0}`; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(x) }
      const deep = (x) => { const a = x.a; return Math.hypot(a[12] - V.eye[0], a[13] - V.eye[1], a[14] - V.eye[2]) }
      glass.sort((a, b) => (a.n.layer || 0) - (b.n.layer || 0) || deep(b) - deep(a))
      const runs = [...groups.values(), ...glass.map((x) => [x])]
      const data = new Float32Array(list.length * 28); let at = 0
      const batches = runs.map((l) => {
        const first = at
        for (const { n, a, color, tint, bright, clear } of l) {
          let c = light(color || n.color); if (tint) { const t0 = light(tint[0]); c = c.map((v, k) => lerp(v, t0[k], tint[1])) } if (bright != null) c = c.map((v) => v * bright)
          const o = at * 28
          data.set([a[0], a[4], a[8], a[12], a[1], a[5], a[9], a[13], a[2], a[6], a[10], a[14], c[0], c[1], c[2], clear, n.rough, n.metal, n.glow, n.kind, n.cut ? (n.cut === 2 ? 2 : 1) : 0, n.seed, n.along, n.size, n.upto >= 1 ? 9e9 : n.upto, n.flow, n.from <= 0 ? -9e9 : n.from, n.beats], o)
          at++
        }
        const n = l[0].n
        return { x: gpu(n.shape), first, count: l.length, cut: !!n.cut && !!world.cut, pic: n.picture, clear: l[0].clear < 0.995, some: !l[0].flip && l.some((q) => q.n.shadow !== false) }
      })
      g.bindBuffer(g.ARRAY_BUFFER, G.feed); g.bufferData(g.ARRAY_BUFFER, data, g.DYNAMIC_DRAW)
      const run = (b) => { g.bindVertexArray(b.x.v); g.bindBuffer(g.ARRAY_BUFFER, G.feed); for (let i = 0; i < 7; i++) g.vertexAttribPointer(4 + i, 4, g.FLOAT, false, 112, b.first * 112 + i * 16); g.drawArraysInstanced(g.TRIANGLES, 0, b.x.count, b.count) }
      const cut = world.cut ? [...unit(world.cut.slice(0, 3)), world.cut[3]] : [0, 1, 0, 1e6]
      const [W, H] = world.pixels ? [world.pixels, Math.round((world.pixels * FH) / FW)] : [Math.round(face.width * L.scale), Math.round(face.height * L.scale)]
      G.out = L.plain && !world.pixels ? [W, H] : [face.width, face.height]
      const T = targets(W, H)
      // The lightest levels do without contact shading, glow and fine shadows. That is most of the work.
      if (L.plain && !G.small) G.small = [depthMap(640), depthMap(384)]
      const maps = L.plain ? G.small : G.shadow; const [corners, glow] = L.plain ? [0, 0] : [world.corners, world.glow]

      // The sun first, then the one lamp that throws a shadow.
      g.enable(g.DEPTH_TEST); g.disable(g.BLEND); g.disable(g.CULL_FACE); g.depthMask(true)
      const R = reach(list); const d = unit(sun.from)
      const sunM = mul(flat(R.r, 0.1, R.r * 4 + 2), lookAt(R.c.map((v, k) => v + d[k] * (R.r * 2 + 1)), R.c))
      const lit = lamps.map((l) => { const p = l.in ? m.where(l.in, [l.x, l.y, l.z]) : [l.x, l.y, l.z]; let a = l.aim; if (a) a = unit(sub(l.in && l.aimIn !== false ? m.where(l.in, l.aim) : l.aim, p)); return { l, p, a } }).filter(({ l }) => l.power > 0.001).sort((a, b) => (b.l.shadow ? 1 : 0) - (a.l.shadow ? 1 : 0)).slice(0, 8)
      const cast = lit[0] && lit[0].l.shadow ? lit[0] : null
      const spotM = cast ? mul(lens(cast.a ? Math.min(150, cast.l.angle * 2 + 8) : 150, 1, 0.05, cast.l.reach * 1.2), lookAt(cast.p, cast.a ? cast.p.map((v, k) => v + cast.a[k]) : [cast.p[0] + 0.001, cast.p[1] - 1, cast.p[2]])) : sunM
      g.enable(g.POLYGON_OFFSET_FILL); g.polygonOffset(1.5, 3)
      for (const [map, M, on] of [[maps[0], sunM, sun.power > 0.001], [maps[1], spotM, !!cast]]) {
        g.bindFramebuffer(g.FRAMEBUFFER, map.b); g.viewport(0, 0, map.n, map.n); g.clear(g.DEPTH_BUFFER_BIT)
        if (!on) continue
        use('shadow', { uSee: M, uCut: cut })
        for (const b of batches) if (!b.clear && b.some) run(b)
      }
      g.disable(g.POLYGON_OFFSET_FILL)

      const [top, low] = (Array.isArray(world.back) ? world.back : [world.back, world.back]).map(light)
      const ground = { uTop: top, uLow: low, uBack: [world.horizon[0], world.horizon[1], world.halo, world.haloAt] }
      g.disable(g.DEPTH_TEST)
      pass('back', T.set, ground)
      g.clear(g.DEPTH_BUFFER_BIT); g.enable(g.DEPTH_TEST)
      const scaled = (c, k) => light(c).map((v) => v * k)
      const pad = (l) => { const o = new Float32Array(32); l.forEach((v, i) => o.set(v, i * 4)); return { many: o } }
      const all = {
        uSee: V.both, uSnap: world.snap ? [world.snap, world.snap * FH / FW] : [0, 0], uEye: V.eye, uSunD: d, uSunC: scaled(sun.color, sun.power), uSky: scaled(world.sky, world.fill), uSoil: scaled(world.soil, world.fill * 0.8),
        uSunM: sunM, uSpotM: spotM, uSunS: { tex: maps[0].t }, uSpotS: { tex: maps[1].t }, uSoft: [(sun.soft || 0.05) / R.r / 2 * 2, 0.004 + R.r * 0.0022, cast ? (cast.l.soft ?? 0.05) / (2 * Math.tan((Math.min(150, cast.a ? cast.l.angle * 2 + 8 : 150) / 2) * RAD)) : 0, 0.014], uGraze: 0.0004, uSize: [W, H], uTaps: { int: L.taps },
        uLamps: { int: lit.length }, uLP: pad(lit.map(({ l, p }) => [...p, l.reach])), uLC: pad(lit.map(({ l }) => [...scaled(l.color, l.power), 1])), uLA: pad(lit.map(({ l, a }) => (a ? [...a, Math.cos(l.angle * RAD)] : [0, -1, 0, -2]))), uSpotOn: { int: cast ? 1 : 0 },
        uFog: [world.fog, world.fogFrom, world.fogTop, world.fogThin], uFacets: world.facets ? 1 : 0, uGloss: world.gloss, uToon: world.toon, uCut: cut, uCutC: light(world.cutColor), uCutC2: light(world.cutColor2), uCutN: cut.slice(0, 3), ...ground
      }
      let x = null; let has = null; let on = ''
      for (const b of batches) {
        const want = b.cut ? 'cut' : 'set'
        if (want !== on) { on = want; x = use(on, all); g.uniform1i(spot(x, 'uPic'), x.next); has = spot(x, 'uHasPic') }
        if (b.clear) { g.enable(g.BLEND); g.blendFuncSeparate(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA, g.ONE, g.ONE); g.depthMask(false) }
        g.uniform1f(has, b.pic ? 1 : 0)
        const t0 = b.pic ? (g.activeTexture(g.TEXTURE0 + x.next), picture(b.pic)) : G.white
        g.activeTexture(g.TEXTURE0 + x.next); g.bindTexture(g.TEXTURE_2D, t0)
        run(b)
      }
      g.disable(g.BLEND); g.depthMask(true)
      g.bindFramebuffer(g.READ_FRAMEBUFFER, T.set.b); g.bindFramebuffer(g.DRAW_FRAMEBUFFER, T.done.b)
      g.blitFramebuffer(0, 0, W, H, 0, 0, W, H, g.COLOR_BUFFER_BIT, g.NEAREST); g.blitFramebuffer(0, 0, W, H, 0, 0, W, H, g.DEPTH_BUFFER_BIT, g.NEAREST)

      // The lens.
      g.disable(g.DEPTH_TEST)
      const depth = { uD: { tex: T.done.d }, uNF: [V.near, V.far] }
      const tall = Math.tan((cam.fov * RAD) / 2)
      if (corners > 0) { pass('corner', T.a1, { ...depth, uPx: [1 / T.a1.w, 1 / T.a1.h], uView: [tall * V.aspect, tall], uReach: world.reach }); pass('calm', T.a2, { uA: { tex: T.a1.t }, uPx: [1 / T.a1.w, 1 / T.a1.h] }) }
      const blurs = cam.blur > 0.01 && L.soft && !world.pixels
      const most = Math.min(15, 13 * (W / FW) + 1)
      if (blurs) pass('lens', T.blur, { ...depth, uC: { tex: T.done.t }, uPx: [1 / T.blur.w, 1 / T.blur.h], uFocus: [cam.focus || cam.far, cam.blur * 60 * (W / FW), most] })
      if (glow > 0) {
        pass('glow', T.g1, { uC: { tex: T.done.t }, uPx: [1 / W, 1 / H], uFrom: 1.1 })
        for (let i = 0; i < 2; i++) { pass('spread', T.g2, { uC: { tex: T.g1.t }, uPx: [1 / T.g1.w, 0] }); pass('spread', T.g1, { uC: { tex: T.g2.t }, uPx: [0, 1 / T.g1.h] }) }
        pass('glow', T.g3, { uC: { tex: T.g1.t }, uPx: [1 / T.g1.w, 1 / T.g1.h], uFrom: 0 })
        for (let i = 0; i < 2; i++) { pass('spread', T.g4, { uC: { tex: T.g3.t }, uPx: [1 / T.g3.w, 0] }); pass('spread', T.g3, { uC: { tex: T.g4.t }, uPx: [0, 1 / T.g3.h] }) }
      }
      pass('show', null, { ...depth, uC: { tex: T.done.t }, uA: { tex: corners > 0 ? T.a2.t : G.white }, uB: { tex: T.blur.t }, uG: { tex: T.g1.t }, uG2: { tex: T.g3.t }, uOn: [corners > 0 ? corners : 0, blurs ? 1 : 0, glow, world.grain], uLook: [world.bright, world.colour, world.contrast, world.edges], uTint: light(world.tint), uInk: light(world.ink), uLine: [world.line * (W / FW), world.lineFrom, 1, 0], uOld: [world.pixels || 0, world.pixels ? H : 0, world.shades, 0], uPx: [1 / W, 1 / H], uTime: t, uPrint: [world.print * (W / FW), world.margin * (W / FW), world.hard, world.keep], uPaper: srgb(world.paper), uDark: srgb(world.dark), uEtch: [world.etch * (W / FW), world.etchTurn * RAD, world.etchBend, world.etchCross], uFlat: [world.flat ? Math.min(6, world.flat.length) : 0, world.whole ? 1 : 0, 0, 0], 'uRamp[0]': { colours: (world.flat || ['#000000']).slice(0, 6) } })
      g.bindVertexArray(null)
      paper.imageSmoothingEnabled = !world.pixels
      paper.clearRect(0, 0, face.width, face.height); paper.drawImage(G.canvas, 0, G.canvas.height - G.out[1], G.out[0], G.out[1], 0, 0, face.width, face.height)

      for (const p of pins) {
        const spot3 = Array.isArray(p.on) ? p.on : typeof p.on === 'function' ? p.on(t) : m.where(p.on, p.s.on)
        const [px, py] = m.project(spot3); const { s, el } = p
        const [tx, ty] = [s.x != null ? s.x : px + s.dx, s.y != null ? s.y : py + s.dy]
        el.style.translate = `${tx.toFixed(1)}px ${ty.toFixed(1)}px`
        if (s.line && s.p > 0.01) {
          const w = el.offsetWidth; const h = el.offsetHeight; const ex = s.to === 'right' ? tx + w + 14 : s.to === 'left' || tx > px ? tx - 14 : tx + w + 14; const ey = ty + h / 2
          const k = face.width / FW; paper.save(); paper.scale(k, k); paper.strokeStyle = paper.fillStyle = s.color; paper.lineWidth = s.width; paper.lineCap = 'round'; paper.lineJoin = 'round'
          const bend = [ex + (px - ex) * 0.28, ey]; const [l1, l2] = [Math.hypot(bend[0] - px, bend[1] - py), Math.abs(ex - bend[0])]; const go = (l1 + l2) * s.p
          paper.beginPath(); paper.arc(px, py, s.dot * Math.min(1, s.p * 3), 0, 7); paper.fill(); paper.beginPath(); paper.moveTo(px, py)
          const a = Math.min(1, go / l1); paper.lineTo(lerp(px, bend[0], a), lerp(py, bend[1], a)); if (go > l1) paper.lineTo(lerp(bend[0], ex, (go - l1) / Math.max(1, l2)), ey); paper.stroke(); paper.restore()
        }
      }
      if (EXPORT || level >= LEVELS.length - 1) return
      // A few frames are waited for, to see how long this computer really takes.
      if (G.times.length < 40) { const one = new Uint8Array(4); g.bindFramebuffer(g.FRAMEBUFFER, null); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, one); G.times.push(performance.now() - began); if (G.times.length >= 4) { const l = G.times.slice(-4).sort((a, b) => a - b); if (l[1] > 60) { level += l[1] > 240 && level < 2 ? 2 : 1; G.times = [] } } }
    }
    ctx.onLate((t, now) => draw(t, now === undefined ? t : now))
    return m
  }
  RM.extras.push((ctx) => { ctx.model = (q, opt) => makeModel(ctx, q, opt || {}) })
  RM.model = Object.assign(RM.model || {}, { stuff: Object.keys(STUFF), lights: Object.keys(LIGHT), level: () => level })
})()
