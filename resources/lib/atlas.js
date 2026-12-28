/*
 * Frame Studio maps: real coasts, lakes and rivers of any place on Earth, as plain shapes. The look of the film redraws them with its
 * own scissors, chalk or brush, so a map belongs to the film it is in. A route grows along the ground and can carry something.
 * The shapes come from earth.js. Both are only loaded for films that have a map.
 */
;(function () {
  'use strict'
  const RM = window.RM
  const { svg } = RM
  const { lerp, clamp } = RM.util
  const DATA = window.RM_DATA
  const RAD = Math.PI / 180
  const KM = 6371
  const N = (v) => +v.toFixed(1)
  const P = (p) => `${N(p[0])} ${N(p[1])}`
  const HAND = ['pencil', 'chalk', 'marker', 'pen']
  const WAYS = ['plain', 'paper', 'ink', ...HAND]
  let serial = 0

  // ---- the shapes, unpacked when they are first needed ------------------------------------------
  const E = RM.earth
  const digit = new Int16Array(128).fill(-1)
  Array.from(E.letters).forEach((c, i) => (digit[c.charCodeAt(0)] = i))
  const [B, ONE] = [E.letters.length, E.one]
  function numbers(text) {
    let i = 0
    const at = () => digit[text.charCodeAt(i++)]
    return { more: () => i < text.length, next() { const a = at(); let z = a; if (a >= ONE && a < B - 1) z = ONE + (a - ONE) * B + at(); else if (a === B - 1) z = ONE + (B - 1 - ONE) * B + at() * B * B + at() * B + at(); return z & 1 ? -(z + 1) / 2 : z / 2 } }
  }
  const spot = (lon, lat) => { const [a, b] = [lon * RAD, lat * RAD]; const c = Math.cos(b); return [c * Math.cos(a), c * Math.sin(a), Math.sin(b)] }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  /** Lines of points. Each knows where its middle is and how far it reaches, so that far ones are never worked out. */
  function lines(text, rank) {
    const r = numbers(text); const out = []
    while (r.more()) {
      const n = r.next(); let [x, y] = [0, 0]
      const l = { n, rank, lon: new Float64Array(n), lat: new Float64Array(n), v: new Float64Array(n * 3) }
      const m = [0, 0, 0]
      for (let i = 0; i < n; i++) { x += r.next(); y += r.next(); l.lon[i] = x * E.grid; l.lat[i] = y * E.grid; const v = spot(l.lon[i], l.lat[i]); l.v.set(v, i * 3); for (let k = 0; k < 3; k++) m[k] += v[k] }
      const s = Math.hypot(...m) || 1; l.mid = m.map((v) => v / s)
      let least = 1; for (let i = 0; i < n; i++) least = Math.min(least, l.v[i * 3] * l.mid[0] + l.v[i * 3 + 1] * l.mid[1] + l.v[i * 3 + 2] * l.mid[2])
      l.reach = Math.acos(clamp(least, -1, 1))
      // Land lies on the left of its outline. The other way round it is a hole. A coast that goes round the pole is never one.
      let a = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; a += l.lon[i] * l.lat[j] - l.lon[j] * l.lat[i] }
      l.round = Math.abs(l.lon[n - 1] - l.lon[0]) > 180
      l.hole = !l.round && a < 0
      out.push(l)
    }
    return out
  }
  const kept = {}
  const layer = (name) => (kept[name] = kept[name] || (name === 'rivers' ? E.rivers.flatMap((t, k) => lines(t, k)) : lines(E[name], 0)))

  // ---- places -----------------------------------------------------------------------------------
  const plain = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\bsaint\b/g, 'st').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  const SHORT = { usa: 'united states of america', us: 'united states of america', 'united states': 'united states of america', america: 'united states of america', uk: 'united kingdom', britain: 'united kingdom', 'great britain': 'united kingdom', england: 'united kingdom', scotland: 'united kingdom', wales: 'united kingdom', uae: 'united arab emirates' }
  let book = null
  function places() {
    if (book) return book
    book = new Map()
    const r = numbers(E.spots); const regions = E.regions.split(';').map((x) => x.split('|'))
    for (const names of E.names.split(';')) {
      const [lon, lat, k] = [r.next() * E.grid, r.next() * E.grid, r.next()]
      const one = { name: names.split('|')[0], lat, lon, region: regions[k] }
      for (const key of new Set(names.split('|').map(plain))) { if (!book.has(key)) book.set(key, []); book.get(key).push(one) }
    }
    return book
  }
  /** [latitude, longitude] of a place: given like that, or by name, "Portland" or "Portland, Oregon". */
  function find(what) {
    if (Array.isArray(what)) {
      const [lat, lon] = what.map(Number)
      if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 360)) throw new Error(`[${what}] is no place. Write [latitude, longitude], north and east are positive`)
      return [lat, lon]
    }
    const all = places(); const whole = all.get(plain(what))
    if (whole) return [whole[0].lat, whole[0].lon]
    const [name, ...rest] = String(what).split(',')
    const known = all.get(plain(name)) || []
    const want = rest.map(plain).filter(Boolean).map((w) => SHORT[w] || w)
    const hit = want.length && known.find((p) => want.every((w) => p.region.some((x) => plain(x) === w)))
    if (hit) return [hit.lat, hit.lon]
    throw new Error(known.length ? `The map knows “${name.trim()}” only in ${known.slice(0, 5).map((p) => p.region.slice(0, 2).filter(Boolean).join(', ')).join('; ')}` : `The map does not know “${what}”. Give the place as [latitude, longitude]`)
  }
  const km = (a, b) => { const [p, q] = [find(a), find(b)]; return Math.acos(clamp(dot(spot(p[1], p[0]), spot(q[1], q[0])), -1, 1)) * KM }

  // ---- from the globe to the picture ------------------------------------------------------------
  /** Seen from straight above a point. True in area, and close to true in shape for anything smaller than a continent. */
  function above(mid) {
    const [lat, lon] = [Math.asin(clamp(mid[2], -1, 1)), Math.atan2(mid[1], mid[0])]
    const east = [-Math.sin(lon), Math.cos(lon), 0]
    const north = [-Math.sin(lat) * Math.cos(lon), -Math.sin(lat) * Math.sin(lon), Math.cos(lat)]
    const at = (x, y, z) => { const c = mid[0] * x + mid[1] * y + mid[2] * z; const k = Math.sqrt(2 / Math.max(1e-9, 1 + c)); return [k * (east[0] * x + east[1] * y), -k * (north[0] * x + north[1] * y + north[2] * z), c] }
    return { mid, one: (lat, lon) => at(...spot(lon, lat)), line(l) {
      const out = []
      for (let i = 0; i < l.n; i++) {
        const p = at(l.v[i * 3], l.v[i * 3 + 1], l.v[i * 3 + 2]); const q = out[out.length - 1]
        // On the far side of the globe a short way is a wide arc around the picture, never a line across it.
        if (q && p[2] < -0.3 && q[2] < -0.3) { const [a, b] = [Math.atan2(q[1], q[0]), Math.atan2(p[1], p[0])]; let d = b - a; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; const n = Math.floor(Math.abs(d) / 0.35); const [r, s] = [Math.hypot(q[0], q[1]), Math.hypot(p[0], p[1])]; for (let k = 1; k <= n; k++) { const f = k / (n + 1); out.push([Math.cos(a + d * f) * lerp(r, s, f), Math.sin(a + d * f) * lerp(r, s, f), -1]) } }
        out.push(p)
      }
      return [out]
    } }
  }
  /** The whole world as one flat picture, true in area. `middle` is the longitude in the middle of it. */
  function world(middle) {
    const flat = (lat, lon) => { const a = Math.asin((Math.sqrt(3) / 2) * Math.sin(lat * RAD)); const [b, c] = [a * a, a ** 6]; return [(2 * Math.sqrt(3) * (lon - middle) * RAD * Math.cos(a)) / (3 * (1.340264 - 0.243318 * b + c * (0.006251 + 0.034164 * b))), -a * (1.340264 - 0.081106 * b + c * (0.000893 + 0.003796 * b)), 1] }
    const near = (lon) => middle + ((((lon - middle + 180) % 360) + 360) % 360) - 180
    return { flat: true, one: (lat, lon) => flat(lat, near(lon)), line(l, open) {
      const pts = Array.from(l.lon, (x, i) => [x, l.lat[i]])
      if (l.round && !open) pts.push([l.lon[l.n - 1], -90], [l.lon[0], -90])
      // A coast may lie across the edge of the picture. Then each side gets its part.
      return [-720, -360, 0, 360, 720].flatMap((by) => { const own = pts.map(([x, y]) => [x + by, y]); const edge = [middle - 180, -91, middle + 180, 91]; return open ? within(own, edge) : [trim(own, edge)] }).filter((p) => p.length > 1).map((p) => p.map(([x, y]) => flat(y, x)))
    } }
  }
  /** The part of a surface inside a rectangle. */
  function trim(pts, [x0, y0, x1, y1]) {
    for (const [k, v, s] of [[0, x0, 1], [0, x1, -1], [1, y0, 1], [1, y1, -1]]) {
      const out = []
      for (let i = 0; i < pts.length; i++) {
        const [p, q] = [pts[i], pts[(i + 1) % pts.length]]; const [a, b] = [(p[k] - v) * s, (q[k] - v) * s]
        if (a >= 0) out.push(p)
        if (a >= 0 !== b >= 0) { const f = a / (a - b); out.push([lerp(p[0], q[0], f), lerp(p[1], q[1], f)]) }
      }
      pts = out
      if (!pts.length) break
    }
    return pts
  }
  /** The parts of a line inside a rectangle. */
  function within(pts, [x0, y0, x1, y1]) {
    const out = []; let run = null
    for (let i = 0; i + 1 < pts.length; i++) {
      const p = pts[i]; const q = pts[i + 1]
      if ((p[0] < x0 && q[0] < x0) || (p[0] > x1 && q[0] > x1) || (p[1] < y0 && q[1] < y0) || (p[1] > y1 && q[1] > y1)) { run = null; continue }
      const dx = q[0] - p[0]; const dy = q[1] - p[1]
      let [a, b] = [0, 1]
      if (!(p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1 && q[0] >= x0 && q[0] <= x1 && q[1] >= y0 && q[1] <= y1)) for (const [d, e] of [[-dx, p[0] - x0], [dx, x1 - p[0]], [-dy, p[1] - y0], [dy, y1 - p[1]]]) { if (d === 0) { if (e < 0) b = -1 } else { const f = e / d; if (d < 0) a = Math.max(a, f); else b = Math.min(b, f) } }
      if (a > b) { run = null; continue }
      const on = (f) => [p[0] + dx * f, p[1] + dy * f]
      if (!run || a > 0) out.push((run = [on(a)]))
      run.push(on(b))
      if (b < 1) run = null
    }
    return out
  }
  /** Leaves out points that lie on top of each other. A wide map has a hundred of them in every px. */
  function sift(pts, off) {
    if (pts.length < 8) return pts
    let l = pts[0]; const out = [l]
    for (let i = 1; i < pts.length; i++) { const p = pts[i]; const x = p[0] - l[0]; const y = p[1] - l[1]; if (x * x + y * y >= off * off || i === pts.length - 1) out.push((l = p)) }
    return out
  }
  /** Leaves out points that nobody could see. */
  function thin(pts, off) {
    if (pts.length < 3) return pts
    const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1
    const open = [0, pts.length - 1]
    while (open.length) {
      const b = open.pop(); const a = open.pop(); const [px, py] = pts[a]; const dx = pts[b][0] - px; const dy = pts[b][1] - py; const l = Math.hypot(dx, dy)
      let most = l > 1e-9 ? off * l : off * off; let at = -1
      for (let i = a + 1; i < b; i++) { const x = pts[i][0] - px; const y = pts[i][1] - py; const d = l > 1e-9 ? Math.abs(x * dy - y * dx) : x * x + y * y; if (d > most) { most = d; at = i } }
      if (at > 0) { keep[at] = 1; open.push(a, at, at, b) }
    }
    return pts.filter((_, i) => keep[i])
  }
  const size = (pts) => pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1] }, 0) / 2
  /** How often a line goes round 0,0. */
  const round = (pts) => { let s = 0; for (let i = 0; i < pts.length; i++) { const [p, q] = [pts[i], pts[(i + 1) % pts.length]]; s += Math.atan2(p[0] * q[1] - p[1] * q[0], p[0] * q[0] + p[1] * q[1]) } return Math.round(s / (2 * Math.PI)) }
  const long = (pts) => pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0)
  const d = (pts, closed) => `M${pts.map(P).join('L')}${closed ? 'Z' : ''}`

  // ---- one map ----------------------------------------------------------------------------------
  function atlas(ctx, parent, opt = {}) {
    const host = typeof parent === 'string' ? ctx.$(parent) : parent
    if (!host) throw new Error(`Nothing matches "${parent}" for the map`)
    const as = opt.as || 'plain'
    if (!WAYS.includes(as)) throw new Error(`A map cannot be drawn as "${as}". Known: ${WAYS.join(', ')}`)
    const hand = HAND.includes(as)
    const [W, H] = [DATA.width, DATA.height]
    const frame = opt.frame || [-260, -260, W + 260, H + 260]
    const [fw, fh] = [frame[2] - frame[0], frame[3] - frame[1]]
    // The places shown keep clear of the edges, of the captions and of the buttons of a phone.
    const box = opt.box || (opt.frame ? [frame[0] + fw * 0.12, frame[1] + fh * 0.12, frame[2] - fw * 0.12, frame[3] - fh * 0.12] : [W * 0.14, H * 0.17, W * 0.84, H * 0.63])
    const wide = opt.frame ? fw : W
    const show = opt.show === 'world' ? [] : [].concat(opt.show && typeof opt.show[0] === 'number' ? [opt.show] : opt.show || []).map(find)
    if (opt.show !== 'world' && !show.length) throw new Error(`Say what the map shows: { show: ['Portland, Oregon', 'Seattle'] } or 'world'`)
    const sum = show.map(([lat, lon]) => spot(lon, lat)).reduce((a, v) => a.map((x, i) => x + v[i]), [0, 0, 0]); const len = Math.hypot(...sum)
    // From above, the picture must not reach the point opposite: everything there is torn apart. What needs more is shown flat.
    const corner = Math.max(...[[0, 0], [W, 0], [0, H], [W, H]].map(([x, y]) => (opt.frame ? Math.hypot(fw, fh) / 2 : Math.hypot(x - (box[0] + box[2]) / 2, y - (box[1] + box[3]) / 2))))
    const spread = (l) => (l.length ? [Math.min(...l), Math.max(...l)] : [0, 0])
    const fitted = (eye) => { const p = show.map(([lat, lon]) => eye.one(lat, lon)); const [x, y] = [0, 1].map((k) => spread(p.map((q) => q[k]))); return { mid: [(x[0] + x[1]) / 2, (y[0] + y[1]) / 2], k: Math.min((box[2] - box[0]) / (x[1] - x[0] || 1e-9), (box[3] - box[1]) / (y[1] - y[0] || 1e-9)) } }
    let all = opt.show === 'world' || len < 0.05 || show.some(([lat, lon]) => dot(spot(lon, lat), sum) / len < 0.05)
    let eye = all ? null : above(sum.map((v) => v / len))
    if (!all && show.length > 1 && !opt.across && fitted(eye).k < (corner / 1.9) * 0.98) all = true
    const lon = Math.atan2(sum[1], sum[0]) / RAD
    if (all) eye = world(opt.middle != null ? opt.middle : opt.show === 'world' || len < 0.05 ? 11 : lon)
    const own = opt.show === 'world' ? { mid: [0, 0], k: 0 } : fitted(eye)
    // Never closer than the coasts are exact, never further away than there is something to see.
    const near = (wide * KM) / (show.length > 1 ? 60 : 800)
    const k = Math.max(all ? (wide * 0.98) / 5.4133 : corner / 1.9, opt.across ? (wide * KM) / opt.across : Math.min(own.k, near))
    const [ox, oy] = [(box[0] + box[2]) / 2 - own.mid[0] * k, (box[1] + box[3]) / 2 - own.mid[1] * k]
    const put = (p) => [ox + p[0] * k, oy + p[1] * k]
    const at = (place) => { const [lat, lon] = find(place); return put(eye.one(lat, lon)) }
    const px = (km) => (km / KM) * k
    const across = (wide * KM) / k

    // How far the picture reaches on the globe. What lies wholly outside is not looked at.
    const far = [[0, 0], [2, 0], [0, 3], [2, 3]].reduce((m, [a, b]) => Math.max(m, Math.hypot(frame[a === 2 ? 2 : 0] - ox, frame[b === 3 ? 3 : 1] - oy) / k), 0)
    const seen = (l) => all || far >= 1.9 || Math.acos(clamp(dot(l.mid, eye.mid), -1, 1)) <= l.reach + 2 * Math.asin(far / 2) + 0.002
    // A thick line cannot follow what a thin one can.
    const off = ({ chalk: 3.4, marker: 5, pencil: 2, pen: 2 }[as] || 0.8) / (opt.detail || 1)
    const least = opt.least == null ? { plain: 6, paper: 60, ink: 60 }[as] || 90 : opt.least
    const edge = [frame[0] - 40, frame[1] - 40, frame[2] + 40, frame[3] + 40]
    const marks = show.map(([lat, lon]) => put(eye.one(lat, lon)))
    const wanted = (pts) => marks.some((m) => pts.some((p) => Math.hypot(p[0] - m[0], p[1] - m[1]) < 14))
    // Most islands of the world are smaller than a dot. They are left out before any work is done, unless the map is about one.
    const small = (l, name) => Math.PI * (l.reach * k) ** 2 < least && !(name === 'land' && show.some(([lat, lon]) => dot(l.mid, spot(lon, lat)) > Math.cos(Math.min(Math.PI, l.reach + 20 / k))))
    /** Surfaces and outlines of one layer, in px. */
    function shapes(name) {
      const [faces, coast] = [[], []]
      // The point opposite is everywhere around the picture. A coast that holds it goes round the wrong way, and then land is what surrounds it.
      let around = 0
      for (const l of layer(name)) {
        if (!seen(l) || small(l, name)) continue
        const behind = !all && dot(l.mid, eye.mid) < -Math.cos(Math.min(Math.PI, l.reach))
        for (const raw of eye.line(l)) {
          const pts = sift(raw.map(put), off / 2)
          const whole = size(pts)
          if (behind && round(raw) === (l.hole ? -1 : 1)) around += l.hole ? -1 : 1
          if (Math.abs(whole) < least && !(name === 'land' && wanted(pts))) continue
          const face = trim(pts, edge)
          if (face.length > 2) faces.push(thin(face.concat([face[0]]), off).slice(0, -1))
          if (!eye.flat) for (const c of within(pts.concat([pts[0]]), edge)) if (long(c) > 12) coast.push(thin(c, off))
        }
        if (eye.flat) for (const raw of eye.line(l, true)) for (const c of within(sift(raw.map(put), off / 2), edge)) if (long(c) > 12 && (long(c) ** 2 / 12 > least || wanted(c))) coast.push(thin(c, off))
      }
      if (around > 0) faces.unshift([[edge[0], edge[1]], [edge[0], edge[3]], [edge[2], edge[3]], [edge[2], edge[1]]])
      return { faces: faces.filter((f) => f.length > 2), coast: coast.sort((a, b) => long(b) - long(a)) }
    }

    // ---- the drawing ----
    const none = (c) => !c || c === 'none'
    const sea = opt.sea === undefined ? (hand ? 'none' : '#9dbfca') : opt.sea || 'none'
    const land = opt.land === undefined ? (hand ? 'none' : '#e8dcbd') : opt.land || 'none'
    const line = opt.coast === undefined ? (hand ? null : as === 'paper' ? 'none' : '#4a5a5c') : opt.coast || 'none'
    const water = typeof opt.rivers === 'string' ? opt.rivers : none(sea) ? line : sea
    const root = svg('g', { 'data-map': 1 }, host)
    if (opt.frame) { const id = `map-${ctx.id}-${++serial}`; svg('rect', { x: frame[0], y: frame[1], width: fw, height: fh }, svg('clipPath', { id }, root)); root.setAttribute('clip-path', `url(#${id})`) }
    const part = {}
    const group = (name) => (part[name] = svg('g', { 'data-part': name }, root))
    const width = opt.width || { chalk: 6, marker: 9, ink: 6 }[as] || (hand ? 4 : 3)
    // A hand draws one line at a time. Everything else can be one shape.
    const stroke = (name, l, colour, w) => { const g = group(name); const a = Object.assign({ fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, colour ? { stroke: colour } : {}, w ? { 'stroke-width': N(w) } : {}); if (hand || as === 'ink') for (const c of l) svg('path', Object.assign({ d: d(c) }, a), g); else if (l.length) svg('path', Object.assign({ d: l.map((c) => d(c)).join('') }, a), g) }
    const surface = (name, l, fill, more) => { if (none(fill) && !more['data-hatch']) return; const g = group(name); if (l.length) svg('path', Object.assign({ d: l.map((f) => d(f, true)).join(''), fill, stroke: 'none' }, more), g) }
    if (!none(sea)) svg('rect', { x: edge[0], y: edge[1], width: edge[2] - edge[0], height: edge[3] - edge[1], fill: sea, stroke: 'none', 'data-lift': 1 }, group('sea'))
    const ground = shapes('land')
    if (!ground.faces.length && none(sea)) throw new Error('There is no coast in this part of the world. Show more of it, or give the map colours')
    const hatch = opt.hatch ? { 'data-hatch': opt.hatch === true ? '52 22' : opt.hatch } : {}
    surface('land', ground.faces, land, Object.assign({ 'data-lift': opt.lift || 10, 'data-step': 12 }, hatch))
    const lakes = opt.lakes === false ? { faces: [], coast: [] } : shapes('lakes')
    surface('lakes', lakes.faces, sea, { 'data-lift': 2, 'data-step': 12 })
    if (opt.rivers !== false) {
      const most = across > 9000 ? 1 : across > 5000 ? 2 : across > 2500 ? 3 : across > 1200 ? 5 : across > 600 ? 6 : 7
      const l = layer('rivers').filter((r) => r.rank <= most && seen(r)).flatMap((r) => eye.line(r, true).flatMap((raw) => within(sift(raw.map(put), off / 2), edge)).map((c) => thin(c, off))).filter((c) => long(c) > 24)
      stroke('rivers', l, water, width * 0.9)
    }
    if (line !== 'none') stroke('coast', ground.coast.concat(lakes.coast), line, width)

    // ---- the tool of the look ----
    const nodes = (name) => Array.from(part[name] ? part[name].children : [])
    if (as === 'paper') ctx.cut(['sea', 'land', 'lakes'].flatMap(nodes))
    else if (as === 'ink') { const l = Object.keys(part).flatMap(nodes); if (l.length) ctx.ink(l) }
    else if (hand) {
      const how = { tool: as, tip: false }
      if (opt.wander != null) how.wander = opt.wander
      for (const name of Object.keys(part)) {
        const l = nodes(name)
        if (!l.length) continue
        // The first coast begins at once, the last one ends in time.
        const time = opt.at == null ? {} : { at: opt.at + (name === 'rivers' ? 0.3 : 0), dur: (opt.dur || 1.4) * 0.6, each: Math.min(0.07, ((opt.dur || 1.4) * 0.4) / l.length) }
        ctx.sketch(l, Object.assign(time, how))
      }
    }
    if (!hand && opt.at != null) {
      if (as === 'plain' && part.coast) ctx.draw(nodes('coast'), { at: opt.at, dur: opt.dur || 1.4, each: 0 })
      else ctx.tl.fromTo(root, { opacity: 0 }, { opacity: 1, duration: opt.dur || 0.5, ease: 'none' }, opt.at)
    }

    // ---- things on it ----
    const map = {
      node: root, across: Math.round(across), at, px,
      km: (a, b) => Math.round(km(a, b)),
      part: (name) => { if (!part[name]) throw new Error(`This map has no ${name}`); return part[name] },
      /** Puts an SVG group or a line of text at a place. */
      put(q, place, { dx = 0, dy = 0 } = {}) {
        const e = typeof q === 'string' ? ctx.$(q) : q
        if (!e) throw new Error(`Nothing matches "${q}"`)
        const [x, y] = at(place)
        if (e.namespaceURI === 'http://www.w3.org/2000/svg' && e.tagName !== 'svg') e.setAttribute('transform', `translate(${N(x + dx)} ${N(y + dy)})`)
        else { e.style.left = `${N(x + dx)}px`; e.style.top = `${N(y + dy)}px` }
        return map
      },
      route: (q, stops, o) => route(ctx, map, { put, eye, find, as, hand, all, k }, q, stops, o || {})
    }
    return map
  }

  // ---- a way across it --------------------------------------------------------------------------
  function route(ctx, map, on, parent, stops, opt) {
    const host = typeof parent === 'string' ? ctx.$(parent) : parent
    if (!host) throw new Error(`Nothing matches "${parent}" for the route`)
    if (!Array.isArray(stops) || stops.length < 2 || typeof stops[0] === 'number') throw new Error('A route needs at least two places')
    const kind = opt.kind || (on.as === 'paper' || on.as === 'ink' ? 'dashes' : 'line')
    if (!['line', 'dashes', 'dots'].includes(kind)) throw new Error(`A route cannot be "${kind}". Known: line, dashes, dots`)
    const ends = stops.map(on.find)
    // The shortest way over the globe, which is what planes and ships take. `bow` bends it for the eye.
    const pts = []; const reach = []
    const from = [0]
    ends.slice(1).forEach((b, i) => {
      const a = ends[i]; const [u, v] = [spot(a[1], a[0]), spot(b[1], b[0])]; const w = Math.acos(clamp(dot(u, v), -1, 1)); const n = 48
      const [p, q] = [on.put(on.eye.one(...a)), on.put(on.eye.one(...b))]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
      const over = on.all && Math.abs(q[0] - p[0]) > on.k * 2.7066
      const bow = over ? 0 : Array.isArray(opt.bow) ? opt.bow[i] || 0 : opt.bow || 0
      for (let s = i ? 1 : 0; s <= n; s++) {
        const f = s / n; const m = w < 1e-7 ? u : [0, 1, 2].map((c) => (Math.sin((1 - f) * w) * u[c] + Math.sin(f * w) * v[c]) / Math.sin(w))
        const g = on.put(on.eye.one(Math.asin(clamp(m[2], -1, 1)) / RAD, Math.atan2(m[1], m[0]) / RAD)); const h = 4 * f * (1 - f) * bow * l
        pts.push([g[0] + ((q[1] - p[1]) / l) * h, g[1] - ((q[0] - p[0]) / l) * h])
      }
      reach.push(pts.length - 1)
    })
    // On a map of the whole world a way may leave at one side and come back at the other.
    const jump = (i) => on.all && Math.abs(pts[i][0] - pts[i - 1][0]) > DATA.width * 0.4
    for (let i = 1; i < pts.length; i++) from.push(from[i - 1] + (jump(i) ? 0 : Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])))
    const total = from[from.length - 1]
    if (total < 2) throw new Error('The places of this route lie on the same point of the map')
    const point = (s) => { let i = 1; while (i < pts.length - 1 && from[i] < s) i++; const f = clamp((s - from[i - 1]) / (from[i] - from[i - 1] || 1)); const [a, b] = [pts[i - 1], jump(i) ? pts[i - 1] : pts[i]]; return { x: lerp(a[0], b[0], f), y: lerp(a[1], b[1], f), i, turn: Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]) / RAD } }

    // How far it has come, in px. With `times`, each stop is reached at its own second.
    const way = { s: 0 }
    const at = opt.at || 0
    const marks = reach.map((i) => from[i])
    let times = opt.times
    if (times) {
      if (times.length !== stops.length || times.some((t, i) => !Number.isFinite(t) || (i && t <= times[i - 1]))) throw new Error(`Give one time for each of the ${stops.length} places, each later than the last`)
      marks.forEach((s, i) => ctx.tl.fromTo(way, { s: i ? marks[i - 1] : 0 }, { s, duration: times[i + 1] - times[i], ease: opt.ease || 'sine.inOut' }, times[i]))
    } else { const dur = opt.dur || 2; ctx.tl.fromTo(way, { s: 0 }, { s: total, duration: dur, ease: opt.ease || 'sine.inOut' }, at); times = [at, at + dur] }

    const root = svg('g', { 'data-route': 1 }, host)
    const colour = opt.color || '#c8432f'
    const w = opt.width || (kind === 'line' ? 9 : 13)
    let draw
    if (kind === 'line') {
      const line = svg('path', { d: d(pts.filter((_, i) => !i || !jump(i))), fill: 'none', stroke: colour, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, root)
      if (on.hand) {
        ctx.sketch(line, { tool: on.as })
        const ink = root.querySelector('path[stroke]'); const span = ink.getTotalLength() / (ink.getAttribute('d').split('M').length - 1 || 1)
        draw = (s) => { ink.style.strokeDasharray = `${N((s / total) * span)} 99999` }
      } else draw = (s) => { const p = point(s); let t = `M${P(pts[0])}`; for (let i = 1; i < p.i; i++) t += `${jump(i) ? 'M' : 'L'}${P(pts[i])}`; line.setAttribute('d', `${t}L${P([p.x, p.y])}`) }
    } else {
      const gap = opt.gap || (kind === 'dots' ? w * 2.4 : w * 3.6); const n = Math.max(1, Math.round(total / gap)); const l = kind === 'dots' ? 0 : (gap * 0.58) / 2
      const bits = Array.from({ length: n }, (_, i) => {
        const s = ((i + 0.5) * total) / n; const p = point(s); const g = svg('g', {}, root)
        if (kind === 'dots') svg('circle', { cx: N(p.x), cy: N(p.y), r: N(w / 2), fill: colour, stroke: 'none', 'data-lift': 4 }, g)
        else { const [c, e] = [Math.cos(p.turn * RAD), Math.sin(p.turn * RAD)]; const q = (a, b) => [p.x + a * c - b * e, p.y + a * e + b * c]; svg('path', { d: d([q(-l, -w / 2), q(l, -w / 2), q(l, w / 2), q(-l, w / 2)], true), fill: colour, stroke: 'none', 'data-lift': 4 }, g) }
        return { g, s }
      })
      const each = bits.map((b) => b.g.firstChild)
      if (on.as === 'paper') ctx.cut(each); else if (on.hand) ctx.sketch(each, { tool: on.as, wander: 1 })
      draw = (s) => { for (const b of bits) b.g.setAttribute('opacity', s >= b.s - 0.01 ? 1 : 0) }
    }
    const riders = []
    ctx.onFrame((t) => {
      const s = clamp(way.s, 0, total)
      root.setAttribute('opacity', t < times[0] ? 0 : 1)
      if (draw) draw(s)
      for (const r of riders) { const p = point(s); const back = Math.abs(p.turn) > 90; r.e.setAttribute('transform', `translate(${N(p.x)} ${N(p.y)})${r.turn === true ? ` rotate(${N(p.turn)})` : r.turn === 'flip' && back ? ' scale(-1 1)' : ''}`) }
    })
    const out = {
      node: root, end: times[times.length - 1],
      /** Something that travels at the head of the route. It is drawn around 0,0 and points to the right. */
      carry(q, { turn = true } = {}) { const e = typeof q === 'string' ? ctx.$(q) : q; if (!e) throw new Error(`Nothing matches "${q}"`); riders.push({ e, turn }); return out }
    }
    return out
  }
  /** `shapes('land')` are the coasts themselves, for a globe. */
  RM.atlas = { find, km, ways: WAYS, shapes: layer }
  RM.extras.push((ctx) => { ctx.atlas = (parent, opt) => atlas(ctx, parent, opt) })
})()
