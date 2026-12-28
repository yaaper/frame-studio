/*
 * Frame Studio things: rooms, furniture, vehicles and people for the sets of model.js. Everything is built from its plain shapes,
 * measured in metres and standing on its y. People have joints, keep their feet on the ground and can put a hand on any point.
 *
 * size-exception: one list of builders, each a few lines, sharing the same small helpers.
 */
;(function () {
  'use strict'
  const RM = window.RM
  const { lerp, clamp, smooth, jit, mulberry, hash } = RM.util
  const DATA = window.RM_DATA
  const RAD = Math.PI / 180
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
  const mix3 = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k)
  const long = (a) => Math.hypot(a[0], a[1], a[2])

  // ---- people ------------------------------------------------------------------------------------
  // Angles in degrees. Limbs: 0 hangs down, positive swings forward. `out` lifts an arm to the side.
  const REST = { armL: [4, 10], armR: [4, 10], outL: 7, outR: 7, legL: [0, 0], legR: [0, 0], wideL: 3, wideR: 3, nod: 0, look: 0, tilt: 0, lean: 0, side: 0, twist: 0, lift: 0 }
  const POSES = {
    stand: {}, relaxed: { armL: [8, 28], armR: [-4, 16], legL: [6, 4], legR: [-4, 2], side: 2, tilt: 3 },
    sit: { legL: [84, 84], legR: [84, 84], armL: [28, 52], armR: [28, 52], lean: 2 }, sitSlump: { legL: [82, 78], legR: [86, 88], lean: 20, nod: 28, armL: [34, 40], armR: [30, 46] },
    think: { armR: [44, 118], outR: 2, armL: [26, 84], nod: 12 }, reach: { armR: [82, 8], lean: 6 }, offer: { armR: [62, 30], armL: [58, 34], lean: 4 }, point: { armR: [88, 2], outR: 6 }, wave: { armR: [150, 42], outR: 34, tilt: 4 }, cheer: { armL: [165, 14], armR: [165, 14], outL: 24, outR: 24, nod: -14 },
    carry: { armL: [46, 62], armR: [46, 62], outL: 4, outR: 4, lean: -5 }, slump: { lean: 16, nod: 34, armL: [12, 8], armR: [12, 8] }, lookUp: { nod: -34, lean: -5 }, lookBack: { look: 70, twist: 24 }, hips: { armL: [-14, 92], armR: [-14, 92], outL: 46, outR: 46 },
    kneel: { legL: [88, 92], legR: [2, 92], lean: 8 }, crouch: { legL: [98, 122], legR: [84, 118], lean: 26, armL: [48, 40], armR: [48, 40], nod: -14 }, scared: { armL: [66, 104], armR: [66, 104], lean: -11, nod: -5, legL: [10, 14], legR: [-14, 10] }, lie: { }, push: { armL: [80, 16], armR: [80, 16], lean: 24, legL: [32, 28], legR: [-24, 8] }, phone: { armR: [42, 132], outR: 26, nod: 6 }, write: { armR: [46, 58], armL: [40, 62], nod: 30, lean: 10, legL: [84, 84], legR: [84, 84] }, creep: { lean: 24, legL: [38, 48], legR: [-8, 34], armL: [36, 64], armR: [22, 70], nod: -12 }
  }
  const FLAT = ['armL', 'armR', 'legL', 'legR']
  const spread = (p) => { const o = {}; for (const [k, v] of Object.entries(p)) if (FLAT.includes(k)) { o[`${k}0`] = v[0]; o[`${k}1`] = v[1] } else o[k] = v; return o }

  function person(m, ctx, kit, who, opt = {}) {
    const { tl } = ctx
    const cast = Object.assign({}, (DATA.cast || {})[who], opt.cast)
    if (!(DATA.cast || {})[who] && !opt.cast) throw new Error(`Nobody called "${who}" in the cast`)
    const c = Object.assign({ skin: '#d9a37e', shirt: '#3f6f8f', trousers: '#2b3040', shoes: '#1d1a1a', hairColor: '#3a2a20', accent: '#b8402c', hair: 'short', hat: 'none', outfit: 'shirt', extras: [], girth: 1, tall: 1.72 }, cast)
    c.sleeve = c.sleeve || c.shirt; c.hatColor = c.hatColor || c.trousers
    const k = c.tall / 1.72 * (opt.size || 1); const seg = opt.sides || 20; const f = c.girth
    const st = Object.assign({ x: 0, y: 0, z: 0, turn: 0, gone: 0, going: 0, gripL: 0, gripR: 0, gLx: 0, gLy: 0, gLz: 0, gRx: 0, gRy: 0, gRz: 0, show: 1 }, spread(REST), spread(POSES[opt.pose] || {}), { x: opt.x || 0, y: opt.y || 0, z: opt.z || 0, turn: opt.turn || 0 })
    if (opt.pose && !POSES[opt.pose]) kit.known('pose', opt.pose, POSES)
    const root = m.group({ name: opt.name || who, in: opt.in, x: st.x, y: st.y, z: st.z, turn: st.turn, tone: c.shirt })
    const mat = opt.stuff || c.stuff || 'paint'; const cloth = opt.stuff || c.stuff || 'cloth'
    const part = (kind, o) => m[kind](Object.assign({ in: root, sides: seg }, o))
    // Sizes in metres for somebody of 1.72. Head, hands and feet are a little large, so that they can be read from far away.
    const S = { hip: 0.09 * f, thigh: 0.41, shin: 0.41, foot: 0.075, body: 0.5, wide: 0.185 * (0.6 + 0.4 * f), arm: 0.28, fore: 0.25, neck: 0.07, head: 0.135 }
    const limb = (r, r2, l, color, stuff = cloth) => part('bar', { r: r * k, r2: r2 * k, h: l * k, color, stuff })
    const legs = c.outfit === 'dress' ? c.skin : c.trousers
    const N = {
      thighL: limb(0.082 * f, 0.062, S.thigh, legs), thighR: limb(0.082 * f, 0.062, S.thigh, legs), shinL: limb(0.062, 0.052, S.shin, legs), shinR: limb(0.062, 0.052, S.shin, legs),
      footL: part('box', { w: 0.105 * k, h: 0.085 * k, d: 0.27 * k, round: 0.04 * k, color: c.shoes, stuff: mat }), footR: part('box', { w: 0.105 * k, h: 0.085 * k, d: 0.27 * k, round: 0.04 * k, color: c.shoes, stuff: mat }),
      armL: limb(0.06, 0.05, S.arm, c.sleeve), armR: limb(0.06, 0.05, S.arm, c.sleeve), foreL: limb(0.05, 0.042, S.fore, c.sleeve), foreR: limb(0.05, 0.042, S.fore, c.sleeve),
      handL: part('ball', { r: 0.056 * k, color: c.gloves || c.skin, stuff: 'skin' }), handR: part('ball', { r: 0.056 * k, color: c.gloves || c.skin, stuff: 'skin' })
    }
    // The body is turned on a lathe and pressed flat. Its own group bends at the hips.
    const chest = m.group({ in: root })
    const inChest = (kind, o) => m[kind](Object.assign({ in: chest, sides: seg + 8 }, o))
    const coat = ['coat', 'uniform', 'labcoat', 'robe'].includes(c.outfit); const dress = c.outfit === 'dress'
    inChest('turned', { profile: [[0, -0.09], [0.12 * f, -0.08], [0.158 * f, 0], [0.148 * f, 0.14], [0.172 * (0.5 + 0.5 * f), 0.36], [0.16, 0.45], [0.09, 0.515], [0.05, 0.54], [0, 0.545]].map((p) => p.map((v) => +(v * k).toFixed(4))), crease: 89, sz: 0.72, sx: 1.08, color: c.shirt, stuff: cloth })
    if (coat || dress) { const drop = c.outfit === 'uniform' ? 0.16 : dress || c.outfit === 'coat' ? 0.42 : 0.5; inChest('turned', { profile: [[0.17 * f + (dress ? 0.1 : 0.05), -drop], [0.166 * f, 0.02], [0.15 * f, 0.15]].map((p) => p.map((v) => +(v * k).toFixed(4))), crease: 89, sz: 0.84, sx: 1.04, color: c.shirt, stuff: cloth }) }
    if (c.outfit === 'suit' || coat) { inChest('slab', { points: [[-0.05, 0.5], [0.05, 0.5], [0, 0.27]].map((p) => p.map((v) => +(v * k).toFixed(4))), d: 0.02 * k, z: 0.115 * k, tip: 4, color: c.under || '#e9e2d2', stuff: cloth }); inChest('slab', { points: [[-0.016, 0.48], [0.016, 0.48], [0.022, 0.32], [0, 0.29], [-0.022, 0.32]].map((p) => p.map((v) => +(v * k).toFixed(4))), d: 0.016 * k, z: 0.124 * k, tip: 4, color: c.accent, stuff: cloth }) }
    if (coat || c.outfit === 'suit') for (const y of [0.05, 0.15, 0.25]) inChest('ball', { r: 0.013 * k, x: 0.012 * k, y: y * k, z: 0.118 * f * k, color: c.outfit === 'uniform' ? '#d9b25a' : '#1c1917', stuff: c.outfit === 'uniform' ? 'gold' : 'plastic', sides: 10 })
    if (c.outfit === 'apron') inChest('slab', { points: [[-0.12, -0.3], [0.12, -0.3], [0.12, 0.1], [0.07, 0.34], [-0.07, 0.34], [-0.12, 0.1]].map((p) => p.map((v) => +(v * k).toFixed(4))), d: 0.02 * k, z: 0.125 * k, color: c.accent, stuff: cloth })
    if (coat || c.belt) inChest('turned', { profile: [[0.166 * f, 0.02], [0.17 * f, 0.03], [0.168 * f, 0.075], [0.16 * f, 0.08]].map((p) => p.map((v) => +(v * k).toFixed(4))), sz: 0.8, sx: 1.06, color: '#2a1e17', stuff: 'leather' })
    if (c.extras.includes('scarf')) inChest('tube', { points: Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return [Math.cos(a) * 0.088 * k, (0.53 + Math.sin(a * 2) * 0.01) * k, Math.sin(a) * 0.08 * k] }), closed: true, r: 0.034 * k, color: c.accent, stuff: cloth })
    if (c.extras.includes('backpack')) inChest('box', { w: 0.28 * k, h: 0.38 * k, d: 0.16 * k, round: 0.05 * k, y: 0.08 * k, z: -0.2 * k, color: c.accent, stuff: cloth })
    const neck = inChest('bar', { r: 0.05 * k, r2: 0.05 * k, h: S.neck * k, y: 0.5 * k, color: c.skin, stuff: 'skin' })
    const head = m.group({ in: chest, y: (0.545 + S.neck * 0.5) * k })
    const inHead = (kind, o) => m[kind](Object.assign({ in: head, sides: seg + 8 }, o))
    const R = S.head * k
    inHead('ball', { r: R, y: R * 1.02, sx: 0.88, sy: 1.12, sz: 0.95, color: c.skin, stuff: 'skin' })
    inHead('ball', { r: R * 0.2, y: R * 0.95, z: R * 0.95, sy: 1.25, color: c.skin, stuff: 'skin', sides: 12 })
    for (const i of [-1, 1]) inHead('ball', { r: R * 0.2, x: i * R * 0.88, y: R * 0.98, sx: 0.5, sy: 1.2, color: c.skin, stuff: 'skin', sides: 12 })
    const eyes = opt.face === false ? [] : [-1, 1].map((i) => inHead('ball', { r: R * 0.1, x: i * R * 0.33, y: R * 1.16, z: R * 0.87, sz: 0.5, sy: 1.25, color: '#191414', stuff: 'plastic', sides: 12 }))
    if (opt.face !== false) for (const i of [-1, 1]) inHead('box', { w: R * 0.34, h: R * 0.08, d: R * 0.1, x: i * R * 0.34, y: R * 1.4, z: R * 0.82, lean: i * -6, color: c.hairColor, round: R * 0.03 })
    const covered = !['none', 'crown'].includes(c.hat)
    const cap = (deg, grow = 1.07, more = {}) => inHead('turned', Object.assign({ profile: Array.from({ length: 11 }, (_, i) => { const a = (deg + (i / 10) * (90 - deg)) * RAD; return [+(Math.max(0, Math.cos(a)) * R * grow).toFixed(4), +(Math.sin(a) * R * grow).toFixed(4)] }), crease: 89, y: R * 1.05, sx: 0.9, sy: 1.12, sz: 0.97, tip: -16, color: c.hairColor, stuff: 'cloth' }, more))
    if (c.hair !== 'none') cap(covered ? 4 : 8, covered ? 1.03 : 1.08)
    if (['bob', 'long', 'ponytail'].includes(c.hair)) inHead('turned', { profile: [[R * 0.98, c.hair === 'long' ? -R * 1.5 : -R * 0.35], [R * 1.08, R * 0.3], [R * 0.95, R * 1.1]].map((p) => p.map((v) => +v.toFixed(4))), crease: 89, z: -R * 0.34, y: R * 0.2, sx: 0.92, sz: 0.72, color: c.hairColor, stuff: 'cloth' })
    if (c.hair === 'bun') inHead('ball', { r: R * 0.42, y: R * 2, z: -R * 0.55, color: c.hairColor, stuff: 'cloth' })
    if (c.extras.includes('beard')) inHead('ball', { r: R * 0.78, y: R * 0.52, z: R * 0.3, sx: 0.94, sy: 0.9, sz: 0.86, color: c.hairColor, stuff: 'cloth' })
    if (c.extras.includes('moustache')) inHead('bar', { r: R * 0.1, h: R * 0.5, lean: 90, x: R * 0.25, y: R * 0.72, z: R * 0.94, color: c.hairColor, stuff: 'cloth' })
    if (c.extras.includes('glasses')) for (const i of [-1, 1]) inHead('tube', { points: Array.from({ length: 12 }, (_, q) => [i * R * 0.36 + Math.cos((q / 12) * 6.283) * R * 0.25, R * 1.16 + Math.sin((q / 12) * 6.283) * R * 0.25, R * 0.98]), closed: true, r: R * 0.035, sides: 8, color: '#1a1614', stuff: 'metal' })
    const brim = (r, y, h = 0.02) => inHead('cyl', { r: R * r, h: R * h * 5, y: R * y, color: c.hatColor, stuff: 'cloth', round: R * 0.03 })
    if (c.hat === 'fedora') { inHead('turned', { profile: [[0, 0], [R * 1.1, 0], [R * 1.5, R * 0.1], [R * 1.5, R * 0.14], [R * 1.05, R * 0.06], [0, R * 0.06]], crease: 80, y: R * 1.56, sz: 1.08, sx: 0.94, tip: 5, color: c.hatColor, stuff: 'cloth' }); inHead('turned', { profile: [[R * 0.98, 0], [R * 0.97, R * 0.2], [R * 0.84, R * 0.86], [R * 0.62, R * 0.98], [R * 0.3, R * 0.84], [0, R * 0.8]], crease: 60, y: R * 1.6, sz: 1.06, sx: 0.9, tip: 5, color: c.hatColor, stuff: 'cloth' }); inHead('cyl', { r: R * 1.0, h: R * 0.17, y: R * 1.63, sx: 0.92, sz: 1.07, tip: 5, color: c.accent, stuff: 'cloth' }) }
    if (c.hat === 'cap' || c.hat === 'police') { inHead('turned', { profile: [[R * 1.02, 0], [R * (c.hat === 'police' ? 1.28 : 1.06), R * 0.42], [R * 0.7, R * 0.66], [0, R * 0.7]], crease: 60, y: R * 1.52, color: c.hatColor, stuff: 'cloth' }); inHead('cyl', { r: R * 0.8, h: R * 0.07, y: R * 1.52, z: R * 0.72, tip: 10, sz: 0.8, color: '#15161c', stuff: 'plastic' }); if (c.hat === 'police') inHead('ball', { r: R * 0.17, y: R * 1.86, z: R * 1.08, sz: 0.4, color: '#e2bd62', stuff: 'gold' }) }
    if (c.hat === 'beanie') cap(6, 1.17, { color: c.hatColor, tip: -8 })
    if (c.hat === 'helmet' || c.hat === 'hardhat') { cap(4, 1.24, { color: c.hatColor, stuff: 'plastic', tip: -4 }); brim(1.42, 1.1, 0.014) }
    if (c.hat === 'tophat') { brim(1.45, 1.6); inHead('cyl', { r: R * 0.95, r2: R * 1.02, h: R * 1.5, y: R * 1.66, color: c.hatColor, stuff: 'cloth' }) }
    if (c.hat === 'crown') inHead('turned', { profile: [[R * 0.9, 0], [R * 1.0, R * 0.55], [R * 0.93, R * 0.55], [R * 0.84, 0]], sides: 9, y: R * 1.75, color: '#e2b24a', stuff: 'gold' })
    if (opt.stand) m.cyl({ in: root, r: 0.34 * k, h: 0.035 * k, y: -0.035 * k, color: opt.stand === true ? '#2b211b' : opt.stand, stuff: 'wood' })

    const held = []
    const grips = {}
    const aim = (n, a, b) => { const d = sub(b, a); const l = long(d) || 1; [n.x, n.y, n.z] = a; n.tip = Math.acos(clamp(d[1] / l, -1, 1)) / RAD; n.turn = Math.atan2(d[0], d[2]) / RAD }
    const bones = { }
    function draw() {
      Object.assign(root, { x: st.x, y: st.y, z: st.z, turn: st.turn, show: st.show })
      // A walk is worked out from the way that has been gone, so the feet do not slide.
      const go = st.going; const ph = (st.gone / (0.68 * k)) * Math.PI
      const swing = Math.sin(ph) * 24 * go; const bend = (p) => Math.max(0, Math.sin(p + 0.9)) * 46 * go
      const leg = (s, sw, b) => { const a = (st[`leg${s}0`] + sw) * RAD; const e = (st[`leg${s}1`] + b) * RAD; const w = st[`wide${s}`] * RAD * (s === 'L' ? 1 : -1); return [a, e, w] }
      const L = { L: leg('L', swing, bend(ph + Math.PI / 2)), R: leg('R', -swing, bend(ph + Math.PI * 1.5)) }
      const down = (a, w, l) => [Math.sin(w) * l * k, -Math.cos(a) * Math.cos(w) * l * k, Math.sin(a) * l * k]
      const feet = {}
      for (const s of ['L', 'R']) { const [a, e, w] = L[s]; const h = [(s === 'L' ? 1 : -1) * S.hip * k, 0, 0]; const kn = h.map((v, i) => v + down(a, w, S.thigh)[i]); const an = kn.map((v, i) => v + down(a - e, w, S.shin)[i]); feet[s] = { h, kn, an, a: a - e } }
      // The lower foot stands on the ground.
      const low = Math.min(feet.L.an[1], feet.R.an[1]) - S.foot * k * 0.55
      const up = -low + st.lift
      for (const s of ['L', 'R']) {
        const q = feet[s]; for (const v of [q.h, q.kn, q.an]) v[1] += up
        aim(N[`thigh${s}`], q.h, q.kn); aim(N[`shin${s}`], q.kn, q.an)
        const n = N[`foot${s}`]; const free = clamp((q.an[1] - S.foot * k * 0.55) / 0.12, 0, 1); n.x = q.an[0]; n.y = q.an[1] - 0.045 * k; n.z = q.an[2] + 0.055 * k; n.tip = clamp(-q.a / RAD, -30, 60) * free * -0.7; n.turn = s === 'L' ? 7 : -7; n.pivot = [0, 0.04 * k, -0.05 * k]
      }
      Object.assign(chest, { y: up, tip: st.lean, lean: -st.side, turn: st.twist + (go ? Math.sin(ph) * -5 * go : 0) })
      Object.assign(head, { tip: st.nod - st.lean * 0.5, turn: st.look, lean: -st.tilt })
      const T = kit.place(Object.assign({}, chest, { in: null })); const inBody = (p) => [0, 1, 2].map((j) => T[j] * p[0] + T[4 + j] * p[1] + T[8 + j] * p[2] + T[12 + j])
      const world = kit.place(root)
      const home = (p) => { const q = sub(p, [world[12], world[13], world[14]]); return [0, 1, 2].map((j) => world[j * 4] * q[0] + world[j * 4 + 1] * q[1] + world[j * 4 + 2] * q[2]) }
      for (const s of ['L', 'R']) {
        const i = s === 'L' ? 1 : -1; const sh = inBody([i * S.wide * k, 0.43 * k, 0]); const sw = (s === 'L' ? -swing : swing) * 0.9
        const a = (st[`arm${s}0`] + sw - st.lean * 0.15) * RAD; const b = a + (st[`arm${s}1`] + 14 * go) * RAD; const o = st[`out${s}`] * RAD * i
        const dir = (g, l) => { const v = [Math.sin(o) * l, -Math.cos(g) * Math.cos(o) * l, Math.sin(g) * l].map((q) => q * k); const [c0, s0] = [Math.cos((st.twist) * RAD), Math.sin((st.twist) * RAD)]; return [v[0] * c0 + v[2] * s0, v[1], v[2] * c0 - v[0] * s0] }
        let el = sh.map((v, j) => v + dir(a, S.arm)[j]); let ha = el.map((v, j) => v + dir(b, S.fore)[j])
        const g = st[`grip${s}`]
        if (g > 0.001) {
          let to = home([st[`g${s}x`], st[`g${s}y`], st[`g${s}z`]]); if (grips[s]) to = home(m.where(grips[s].n, grips[s].p))
          const d = sub(to, sh); const l = long(d); const [u, v] = [S.arm * k, S.fore * k]; const e = Math.min(l, (u + v) * 0.999); const n = d.map((q) => q / (l || 1)); const x = (u * u - v * v + e * e) / (2 * e); const y = Math.sqrt(Math.max(0, u * u - x * x))
          let pole = [i * 0.55, -1, -0.35]; const pd = pole[0] * n[0] + pole[1] * n[1] + pole[2] * n[2]; pole = pole.map((q, j) => q - n[j] * pd); const pl = long(pole) || 1
          const e2 = sh.map((q, j) => q + n[j] * x + (pole[j] / pl) * y); const h2 = sh.map((q, j) => q + n[j] * e)
          el = mix3(el, e2, g); ha = mix3(ha, h2, g)
          for (const [p, q, r] of [[sh, el, u], [el, ha, v]]) { const w = sub(q, p); const z = long(w) || 1; for (let j = 0; j < 3; j++) q[j] = p[j] + (w[j] / z) * r }
        }
        aim(N[`arm${s}`], sh, el); aim(N[`fore${s}`], el, ha); const n = N[`hand${s}`]; const w = sub(ha, el); const z = long(w) || 1; [n.x, n.y, n.z] = ha.map((v, j) => v + (w[j] / z) * 0.03 * k); bones[s] = [n.x, n.y, n.z]
      }
      for (const h of held) { const p = bones[h.s]; [h.g.x, h.g.y, h.g.z] = [p[0] + h.x, p[1] + h.y, p[2] + h.z] }
    }
    m.each(draw)
    const api = {
      node: root, state: st, head, chest,
      /** Where a hand is in the set right now. */
      hand: (s) => m.where(N[`hand${s}`]),
      pose(p, { at = 0, dur = 0.5, ease = 'power2.inOut' } = {}) { const v = typeof p === 'string' ? spread(Object.assign({}, REST, kit.known('pose', p, POSES))) : spread(p); tl.to(st, Object.assign({ duration: Math.max(0.001, dur), ease }, v), at); return api },
      move(to, { at = 0, dur = 1, ease = 'power2.inOut' } = {}) { tl.to(st, Object.assign({ duration: Math.max(0.001, dur), ease }, to), at); return api },
      /** Walks along points on the floor and turns into each new direction. A calm walk covers 1.2 m in a second. */
      walk({ to, at = 0, dur, run = false } = {}) {
        const l = Array.isArray(to[0]) ? to : [to]; let [x, z, a] = [api.x, api.z, api.a]; const ways = l.map(([p, q]) => { const d = Math.hypot(p - x, q - z); let t = Math.atan2(p - x, q - z) / RAD; while (t - a > 180) t -= 360; while (t - a < -180) t += 360; const w = { p, q, d, t }; x = p; z = q; a = t; return w })
        const all = ways.reduce((s, w) => s + w.d, 0); const long0 = dur ?? all / (run ? 2.8 : 1.2); let t = at
        tl.to(st, { going: run ? 1.35 : 1, duration: Math.min(0.25, long0 / 3), ease: 'sine.out' }, at)
        for (const w of ways) { const s = (w.d / all) * long0; api.g += w.d; tl.to(st, { x: w.p, z: w.q, gone: api.g, duration: s, ease: 'none' }, t); tl.to(st, { turn: w.t, duration: Math.min(0.3, s / 2), ease: 'sine.inOut' }, Math.max(0, t - 0.08)); t += s }
        tl.to(st, { going: 0, duration: 0.24, ease: 'sine.in' }, t - 0.14)
        Object.assign(api, { x, z, a }); return api
      },
      turn(a, { at = 0, dur = 0.5 } = {}) { api.a = a; tl.to(st, { turn: a, duration: dur, ease: 'power2.inOut' }, at); return api },
      /** The hand goes to a point of the set, or to a thing, and stays on it whatever the body does. */
      reach(s, on, { at = 0, dur = 0.5, p = [0, 0, 0] } = {}) {
        if (Array.isArray(on)) { const v = { [`g${s}x`]: on[0], [`g${s}y`]: on[1], [`g${s}z`]: on[2] }; if (api[`_${s}`]) tl.to(st, Object.assign({ duration: dur, ease: 'power2.inOut' }, v), at); else tl.set(st, v, at) } else grips[s] = { n: on.node || on, p }
        if (!api[`_${s}`]) tl.to(st, { [`grip${s}`]: 1, duration: dur, ease: 'power2.inOut' }, at)
        api[`_${s}`] = true; return api
      },
      letGo(s, { at = 0, dur = 0.4 } = {}) { tl.to(st, { [`grip${s}`]: 0, duration: dur, ease: 'power2.inOut' }, at); api[`_${s}`] = false; return api },
      /** Puts a thing into a hand. Build it in the group that comes back, around 0 0 0. */
      hold(s, { x = 0, y = 0, z = 0, turn = 0, tip = 0 } = {}) { const g = m.group({ in: root, turn, tip }); held.push({ s, g, x, y, z }); return g },
      say({ at = 0, dur = 1 } = {}) { const n = Math.max(2, Math.round(dur * 5)); for (let i = 0; i < n; i++) tl.to(st, { nod: (i % 2 ? 1 : -1) * (3 + jit(i, 4) * 3), duration: dur / n, ease: 'sine.inOut' }, at + (i * dur) / n); return api },
      x: st.x, z: st.z, a: st.turn, g: 0, eyes
    }
    return api
  }

  // ---- things --------------------------------------------------------------------------------------
  RM.modelKit = RM.modelKit || []
  RM.modelKit.push((m, ctx, kit) => {
    const { tl } = ctx
    const rand = mulberry(hash(`${ctx.id}things`))
    const some = (l) => l[Math.floor(rand() * l.length)]
    const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined))
    const grp = (o) => m.group(clean({ x: o.x, y: o.y, z: o.z, turn: o.turn, tip: o.tip, lean: o.lean, grow: o.grow, in: o.in, cut: o.cut, show: o.show, name: o.name }))
    m.person = (who, o) => person(m, ctx, kit, who, o || {})
    /** A room with some of its walls taken away, standing on a base like a model on a table. Walls: back, left, right, front. */
    m.room = (o = {}) => {
      const { w = 4, d = 4, h = 2.6, wall = '#8a9a8c', floor = '#8a5a36', stuff = 'planks', size = 0.16, open = ['front', 'right'], thick = 0.12, wallStuff = 'plaster', skirt = '#e8e0cf', base = '#1f1a17' } = o
      const n = grp(o); const out = { node: n, doors: {}, w, d, h, walls: {} }
      m.box({ w: w + thick * 2, h: 0.1, d: d + thick * 2, y: -0.1, color: floor, stuff, size, in: n, along: 'x', round: 0.004 })
      if (base) { m.box({ w: w + thick * 2 + 0.12, h: 0.16, d: d + thick * 2 + 0.12, y: -0.262, color: base, stuff: 'wood', in: n }) }
      const at = { back: { z: -d / 2 - thick / 2, turn: 0, l: w }, front: { z: d / 2 + thick / 2, turn: 180, l: w }, left: { x: -w / 2 - thick / 2, turn: 90, l: d }, right: { x: w / 2 + thick / 2, turn: -90, l: d } }
      for (const [side, p] of Object.entries(at)) {
        if (open.includes(side)) continue
        const colour = typeof wall === 'object' ? wall[side] || wall.back : wall
        const holes = [...(o.windows || []).filter((x) => x.on === side).map((x) => ({ x: x.x || 0, y: x.y ?? 0.9, w: x.w || 0.9, h: x.h || 1.1, win: x })), ...(o.doors || []).filter((x) => x.on === side).map((x) => ({ x: x.x || 0, y: 0, w: x.w || 0.85, h: x.h || 2.05, door: x }))]
        const s = m.group({ x: p.x || 0, z: p.z || 0, turn: p.turn, in: n }); out.walls[side] = s
        const ends = side === 'back' || side === 'front' ? thick * 2 : 0
        m.wall({ w: p.l + ends, h, d: thick, holes, color: colour, stuff: wallStuff, in: s, size: o.wallSize })
        m.box({ w: p.l + ends + 0.01, h: 0.03, d: thick + 0.02, y: h, color: o.top || '#2a2522', in: s })
        if (skirt) { let x0 = -p.l / 2; for (const q of [...holes.filter((q) => q.door).sort((a, b) => a.x - b.x), { x: p.l / 2 + 5, w: 10 }]) { const x1 = Math.min(p.l / 2, q.x - q.w / 2); if (x1 - x0 > 0.02) m.box({ w: x1 - x0, h: 0.11, d: 0.02, x: (x0 + x1) / 2, z: thick / 2 + 0.01, color: skirt, stuff: 'paint', in: s }); x0 = q.x + q.w / 2 } }
        for (const q of holes) {
          const trim = (q.win || q.door).trim || skirt || '#e8e0cf'; const z = thick / 2 + 0.012; const e = 0.07
          for (const i of [-1, 1]) m.box({ w: e, h: q.h + (q.win ? e * 2 : e), d: 0.035, x: q.x + i * (q.w / 2 + e / 2), y: q.y - (q.win ? e : 0), z, color: trim, stuff: 'paint', in: s })
          m.box({ w: q.w + e * 2, h: e, d: 0.04, x: q.x, y: q.y + q.h, z, color: trim, stuff: 'paint', in: s })
          if (q.win) {
            m.box({ w: q.w + 0.22, h: 0.045, d: 0.16, x: q.x, y: q.y - 0.045, z: z + 0.03, color: trim, stuff: 'paint', in: s })
            for (const b of [[0.035, q.h, 0, 0], [q.w, 0.035, 0, q.h * 0.5]]) m.box({ w: b[0], h: b[1], d: 0.04, x: q.x + b[2], y: q.y + b[3], color: trim, stuff: 'paint', in: s })
            m.box({ w: q.w, h: q.h, d: 0.012, x: q.x, y: q.y, color: q.win.glow || '#a9c4dc', stuff: 'glass', clear: q.win.glow ? 0.9 : 0.12, glow: q.win.glow ? q.win.power || 1.2 : 0, in: s })
            if (q.win.bars) for (let i = 1; i < 5; i++) m.cyl({ r: 0.016, h: q.h, x: q.x - q.w / 2 + (i * q.w) / 5, y: q.y, z: 0.03, color: '#3a3d42', stuff: 'metal', in: s, sides: 12 })
          } else {
            const hinge = m.group({ x: q.x - q.w / 2, z: 0, in: s }); const door = q.door
            m.box({ w: q.w - 0.02, h: q.h - 0.015, d: 0.045, x: q.w / 2, y: 0.008, color: door.color || '#6b4128', stuff: door.stuff || 'wood', along: 'y', in: hinge })
            for (const [y0, y1] of [[0.16, 0.44], [0.52, 0.93]]) for (const zz of [-1, 1]) m.box({ w: q.w * 0.66, h: (y1 - y0) * q.h, d: 0.012, x: q.w / 2, y: y0 * q.h, z: zz * 0.026, round: 0.006, color: door.panel || door.color || '#5c3722', stuff: door.stuff || 'wood', along: 'y', in: hinge })
            for (const zz of [-1, 1]) m.ball({ r: 0.035, x: q.w - 0.09, y: q.h * 0.48, z: zz * 0.06, color: '#d9b25a', stuff: 'gold', in: hinge })
            // turn 0 is shut. Move it with door.turn on the timeline.
            hinge.turn = door.turn || 0
            out.doors[door.name || side] = hinge
          }
        }
      }
      return out
    }
    const legs = (n, w, d, h, r, color, stuff = 'wood') => { for (const i of [-1, 1]) for (const j of [-1, 1]) m.box({ w: r, h, d: r, x: i * (w / 2 - r * 0.8), z: j * (d / 2 - r * 0.8), color, stuff, along: 'y', in: n }) }
    m.table = (o = {}) => { const { w = 1.4, d = 0.75, h = 0.75, color = '#8f5b34' } = o; const n = grp(o); m.box({ w, h: 0.05, d, y: h - 0.05, color, stuff: o.stuff || 'wood', in: n }); m.box({ w: w - 0.14, h: 0.08, d: d - 0.14, y: h - 0.13, color, stuff: o.stuff || 'wood', in: n }); legs(n, w, d, h - 0.05, 0.06, color, o.stuff || 'wood'); return n }
    m.desk = (o = {}) => { const { w = 1.5, d = 0.75, h = 0.76, color = '#6e4527' } = o; const n = grp(o); m.box({ w, h: 0.05, d, y: h - 0.05, color, stuff: 'wood', in: n }); const s = 0.4; for (const i of [-1, 1]) { const x = i * (w / 2 - s / 2 - 0.02); m.box({ w: s, h: h - 0.05, d: d - 0.08, x, color, stuff: 'wood', in: n }); for (let j = 0; j < 3; j++) { const y = 0.05 + j * 0.22; m.box({ w: s - 0.05, h: 0.19, d: 0.02, x, y, z: d / 2 - 0.035, color, stuff: 'wood', in: n }); m.ball({ r: 0.016, x, y: y + 0.095, z: d / 2 - 0.015, color: '#d9b25a', stuff: 'gold', sides: 12, in: n }) } } m.box({ w: w - s * 2, h: 0.32, d: 0.02, y: h - 0.38, z: -d / 2 + 0.06, color, stuff: 'wood', in: n }); return n }
    m.chair = (o = {}) => { const { color = '#7a4a2a', seat = '#8c3a2c', h = 0.45 } = o; const n = grp(o); m.box({ w: 0.42, h: 0.035, d: 0.42, y: h - 0.05, color, stuff: 'wood', in: n }); m.box({ w: 0.38, h: 0.045, d: 0.38, y: h - 0.02, round: 0.02, color: seat, stuff: 'cloth', in: n }); legs(n, 0.42, 0.42, h - 0.04, 0.04, color); for (const i of [-1, 1]) m.box({ w: 0.04, h: 0.5, d: 0.04, x: i * 0.18, y: h, z: -0.19, tip: -5, color, stuff: 'wood', along: 'y', in: n }); for (const y of [0.2, 0.34, 0.46]) m.box({ w: 0.34, h: 0.055, d: 0.02, y: h + y, z: -0.19 - y * 0.08, color, stuff: 'wood', in: n }); return n }
    m.armchair = (o = {}) => { const { color = '#6b2f2a' } = o; const n = grp(o); const b = (w, h, d, x, y, z, r = 0.06) => m.box({ w, h, d, x, y, z, round: r, color, stuff: 'leather', in: n }); b(0.86, 0.26, 0.8, 0, 0.12, 0); b(0.56, 0.16, 0.6, 0, 0.36, 0.06, 0.07); b(0.8, 0.72, 0.2, 0, 0.3, -0.32, 0.09); for (const i of [-1, 1]) b(0.17, 0.42, 0.78, i * 0.36, 0.2, 0.02, 0.08); legs(n, 0.78, 0.7, 0.13, 0.05, '#2a1b12'); return n }
    m.bed = (o = {}) => { const { w = 1, d = 2, color = '#5d3b24', cover = '#48667a' } = o; const n = grp(o); m.box({ w, h: 0.22, d, y: 0.18, color, stuff: 'wood', in: n }); m.box({ w: w - 0.06, h: 0.2, d: d - 0.06, y: 0.36, round: 0.07, color: '#e9e1cf', stuff: 'cloth', in: n }); m.box({ w: w - 0.01, h: 0.16, d: d * 0.68, y: 0.43, z: d * 0.14, round: 0.07, color: cover, stuff: 'cloth', in: n }); m.box({ w: w * 0.66, h: 0.13, d: 0.34, y: 0.53, z: -d / 2 + 0.26, round: 0.06, color: '#f3eddf', stuff: 'cloth', in: n }); m.box({ w: w + 0.06, h: 0.95, d: 0.06, z: -d / 2, color, stuff: 'wood', in: n }); m.box({ w: w + 0.06, h: 0.55, d: 0.05, z: d / 2, color, stuff: 'wood', in: n }); return n }
    m.books = (o = {}) => { const { w = 0.8, h = 0.26, colors = ['#7a2f26', '#2f4d5c', '#b58a3c', '#3d5a40', '#d9cdb0', '#4a3350'] } = o; const n = grp(o); let x = -w / 2; while (x < w / 2 - 0.03) { const t = 0.022 + rand() * 0.035; const q = h * (0.72 + rand() * 0.28); m.box({ w: t, h: q, d: 0.17 + rand() * 0.03, x: x + t / 2, lean: rand() < 0.08 ? 7 : 0, color: some(colors), stuff: 'cloth', round: 0.003, in: n }); x += t + 0.002 + (rand() < 0.05 ? 0.06 : 0) } return n }
    m.shelf = (o = {}) => { const { w = 1, h = 1.9, d = 0.28, rows = 5, color = '#5a3a24', full = 0.9 } = o; const n = grp(o); for (const i of [-1, 1]) m.box({ w: 0.035, h, d, x: i * (w / 2 - 0.017), color, stuff: 'wood', along: 'y', in: n }); m.box({ w, h, d: 0.02, z: -d / 2 + 0.01, color, stuff: 'wood', in: n }); for (let i = 0; i <= rows; i++) { const y = (i * (h - 0.03)) / rows; m.box({ w, h: 0.03, d, y, color, stuff: 'wood', in: n }); if (i < rows && rand() < full) m.books({ w: w - 0.1 - rand() * 0.25 * w, h: ((h - 0.03) / rows) * 0.82, y: y + 0.03, x: (rand() - 0.5) * 0.05, z: 0.01, in: n, colors: o.colors }) } return n }
    m.cabinet = (o = {}) => { const { w = 0.5, h = 1.3, d = 0.55, rows = 4, color = '#5f6b60' } = o; const n = grp(o); m.box({ w, h, d, color, stuff: 'metal', metal: 0.2, rough: 0.5, in: n }); const drawers = []; for (let i = 0; i < rows; i++) { const q = (h - 0.06) / rows; const s = m.group({ y: 0.03 + i * q, in: n }); m.box({ w: w - 0.03, h: q - 0.02, d: d - 0.03, y: 0.01, z: 0.028, color, metal: 0.2, rough: 0.45, in: s }); m.box({ w: 0.14, h: 0.025, d: 0.03, y: q * 0.6, z: d / 2 + 0.025, color: '#c9ccd0', stuff: 'chrome', in: s }); m.box({ w: 0.12, h: 0.05, d: 0.008, y: q * 0.32, z: d / 2 + 0.018, color: '#efe6cf', stuff: 'card', in: s }); drawers.push(s) } n.drawers = drawers; return n }
    m.rug = (o = {}) => { const { w = 1.8, d = 1.2, color = '#8a3a30', edge = '#e0c98f' } = o; const n = grp(o); m.box({ w, h: 0.014, d, color: edge, stuff: 'cloth', round: 0.005, in: n }); m.box({ w: w - 0.14, h: 0.018, d: d - 0.14, color, stuff: 'cloth', round: 0.005, in: n }); m.box({ w: w - 0.42, h: 0.021, d: d - 0.42, color: edge, stuff: 'cloth', round: 0.005, in: n }); m.box({ w: w - 0.48, h: 0.024, d: d - 0.48, color, stuff: 'cloth', round: 0.005, in: n }); return n }
    /** Lamps give a node and its light. Switch them with on(at) and off(at). */
    const lampOf = (n, light, shade, power, glow) => Object.assign(n, { light, shade, on: (at, dur = 0.08) => { tl.fromTo(light, { power: 0 }, { power, duration: dur }, at); if (shade) tl.fromTo(shade, { glow: 0.02 }, { glow, duration: dur }, at); return at }, off: (at, dur = 0.06) => { tl.to(light, { power: 0, duration: dur }, at); if (shade) tl.to(shade, { glow: 0.02, duration: dur }, at); return at } })
    m.deskLamp = (o = {}) => { const { color = '#2f5a48', light = '#ffc98a', power = 2.2 } = o; const n = grp(o); m.cyl({ r: 0.09, h: 0.02, color: '#c39a4a', stuff: 'gold', in: n }); m.cyl({ r: 0.011, h: 0.34, y: 0.02, color: '#c39a4a', stuff: 'gold', in: n, sides: 14 }); m.turned({ profile: [[0.15, 0], [0.155, 0.008], [0.075, 0.12], [0.02, 0.135], [0, 0.135]], y: 0.3, color, stuff: 'paint', in: n }); const s = m.ball({ r: 0.045, y: 0.32, color: '#fff0d0', glow: 6, shadow: false, in: n, sides: 14 }); return lampOf(n, m.lamp({ x: 0, y: 0.31, z: 0.02, in: n, color: light, power, reach: o.reach || 4.5, aim: [0, -1, 0.02], angle: 74, shadow: o.shadow ?? true, soft: 0.035 }), s, power, 6) }
    m.hangLamp = (o = {}) => { const { color = '#2c3b36', light = '#ffc27c', power = 5, drop = 0.8 } = o; const n = grp(o); m.cyl({ r: 0.006, h: drop, y: 0.16, color: '#14110f', in: n, sides: 8 }); m.turned({ profile: [[0.24, 0], [0.245, 0.01], [0.1, 0.13], [0.04, 0.17], [0, 0.18]], color, stuff: 'paint', in: n }); const s = m.ball({ r: 0.055, y: 0.02, color: '#fff0d0', glow: 7, shadow: false, in: n, sides: 14 }); return lampOf(n, m.lamp({ x: 0, y: 0, z: 0, in: n, color: light, power, reach: o.reach || 6, aim: [0, -1, 0], angle: o.angle || 62, shadow: o.shadow ?? true, soft: 0.045 }), s, power, 7) }
    m.streetLamp = (o = {}) => { const { h = 3.4, light = '#ffc27c', power = 9 } = o; const n = grp(o); m.turned({ profile: [[0.12, 0], [0.12, 0.1], [0.06, 0.24], [0.045, 0.5], [0.035, h - 0.1], [0.06, h], [0, h]], color: '#23282b', stuff: 'metal', rough: 0.5, in: n }); m.turned({ profile: [[0.1, 0], [0.17, 0.3], [0.19, 0.31], [0.05, 0.45], [0, 0.47]], y: h, sides: 6, crease: 1, color: '#23282b', stuff: 'metal', rough: 0.5, in: n }); const s = m.cyl({ r: 0.09, r2: 0.15, h: 0.27, y: h + 0.02, color: '#ffe2b0', glow: 5, shadow: false, in: n, sides: 6 }); return lampOf(n, m.lamp({ x: 0, y: h - 0.05, z: 0, in: n, color: light, power, reach: o.reach || 8, shadow: o.shadow ?? false, aim: [0, -1, 0], angle: 78, soft: 0.05 }), s, power, 5) }
    m.frame = (o = {}) => { const { w = 0.6, h = 0.45, color = '#8a6a34' } = o; const n = grp(o); m.box({ w: w + 0.09, h: h + 0.09, d: 0.035, y: -0.045, color, stuff: 'wood', in: n }); m.card({ w, h, z: 0.0185, paint: o.paint, live: o.live, sharp: o.sharp, in: n }); return n }
    m.clock = (o = {}) => { const { r = 0.22, from = 10.2, speed = 0 } = o; const n = grp(o); m.cyl({ r: r * 1.12, h: 0.05, tip: 90, color: o.color || '#3a2a1e', stuff: 'wood', in: n }); m.cyl({ r, h: 0.008, tip: 90, z: 0.047, color: '#f1ead6', stuff: 'card', in: n }); for (let i = 0; i < 12; i++) { const a = i * 30 * RAD; m.box({ w: r * 0.045, h: r * 0.15, d: 0.004, x: Math.sin(a) * r * 0.84, y: Math.cos(a) * r * 0.84 - r * 0.075, z: 0.058, lean: -i * 30, pivot: [0, r * 0.075, 0], color: '#231c18', in: n }) } const hand = (l, w) => m.box({ w: r * w, h: r * l, d: 0.005, z: 0.063, pivot: [0, 0, 0], color: '#231c18', in: n }); const [a, b] = [hand(0.52, 0.09), hand(0.78, 0.06)]; n.time = from; m.each(() => { const t = n.time; a.lean = -t * 30; b.lean = -(t % 1) * 360 }); if (speed) tl.fromTo(n, { time: from }, { time: from + (speed * ctx.D) / 3600, duration: ctx.D, ease: 'none' }, 0); return n }
    m.telephone = (o = {}) => { const { color = '#15151a' } = o; const n = grp(o); m.box({ w: 0.24, h: 0.09, d: 0.2, round: 0.03, color, stuff: 'plastic', in: n }); m.box({ w: 0.14, h: 0.07, d: 0.1, y: 0.07, z: -0.03, round: 0.03, color, stuff: 'plastic', in: n }); m.cyl({ r: 0.06, h: 0.014, y: 0.085, z: 0.05, tip: 24, color: '#e6ddc8', stuff: 'card', in: n }); const e = m.group({ y: 0.155, z: -0.03, in: n }); m.tube({ points: [[-0.12, 0.0, 0], [-0.07, 0.035, 0], [0.07, 0.035, 0], [0.12, 0.0, 0]], r: 0.018, color, stuff: 'plastic', in: e }); for (const i of [-1, 1]) m.cyl({ r: 0.034, r2: 0.028, h: 0.035, x: i * 0.12, y: -0.025, color, stuff: 'plastic', in: e }); n.receiver = e; return n }
    m.papers = (o = {}) => { const { n: many = 5, w = 0.21, d = 0.297 } = o; const n = grp(o); for (let i = 0; i < many; i++) m.box({ w, h: 0.003, d, y: i * 0.0032, x: (rand() - 0.5) * 0.03 * (o.loose || 1), z: (rand() - 0.5) * 0.03 * (o.loose || 1), turn: (rand() - 0.5) * 14 * (o.loose || 1), color: o.color || '#efe7d3', stuff: 'card', round: 0, in: n }); return n }
    m.bottle = (o = {}) => { const { color = '#3f6b46', h = 0.3 } = o; return m.turned(Object.assign({}, clean(o), { profile: [[0, 0], [0.036, 0], [0.04, 0.01], [0.04, h * 0.55], [0.014, h * 0.75], [0.014, h * 0.97], [0.017, h * 0.98], [0.017, h], [0, h]], color, stuff: o.stuff || 'plastic' })) }
    m.cup = (o = {}) => { const { color = '#efe6d2' } = o; const n = grp(o); m.turned({ profile: [[0, 0], [0.03, 0], [0.042, 0.085], [0.038, 0.085], [0.028, 0.012], [0, 0.012]], color, stuff: 'paint', in: n }); m.cyl({ r: 0.036, h: 0.004, y: 0.066, color: o.drink || '#3a2116', stuff: 'plastic', in: n }); m.tube({ points: [[0.037, 0.068, 0], [0.066, 0.062, 0], [0.062, 0.03, 0], [0.034, 0.024, 0]], r: 0.007, color, stuff: 'paint', in: n }); return n }
    m.suitcase = (o = {}) => { const { w = 0.62, h = 0.42, d = 0.19, color = '#8a4a2c' } = o; const n = grp(o); m.box({ w, h, d, round: 0.035, color, stuff: 'leather', in: n }); m.box({ w: w + 0.006, h: 0.012, d: d + 0.006, y: h * 0.62, color: '#3a2218', stuff: 'leather', in: n }); for (const i of [-1, 1]) { m.box({ w: 0.045, h: h + 0.008, d: d + 0.01, x: i * w * 0.3, y: -0.004, color: '#4a2a1c', stuff: 'leather', in: n }); m.box({ w: 0.05, h: 0.045, d: 0.014, x: i * w * 0.3, y: h * 0.6, z: d / 2 + 0.006, color: '#d9b25a', stuff: 'gold', in: n }) } m.tube({ points: [[-0.08, h, 0], [-0.06, h + 0.05, 0], [0.06, h + 0.05, 0], [0.08, h, 0]], r: 0.013, color: '#3a2218', stuff: 'leather', in: n }); return n }
    m.crate = (o = {}) => { const { s = 0.6, color = '#a5733f' } = o; const n = grp(o); m.box({ w: s * 0.94, h: s * 0.94, d: s * 0.94, y: s * 0.03, color: '#6f4a28', stuff: 'wood', in: n }); const b = s * 0.12; for (const z of [-1, 1]) { for (let i = 0; i < 4; i++) m.box({ w: s, h: s * 0.21, d: s * 0.05, y: i * s * 0.26, z: z * s * 0.475, color, stuff: 'wood', in: n }); for (const i of [-1, 1]) m.box({ w: b, h: s, d: s * 0.05, x: i * (s / 2 - b / 2), z: z * s * 0.51, color, stuff: 'wood', along: 'y', in: n }) } for (const x of [-1, 1]) for (let i = 0; i < 4; i++) m.box({ w: s * 0.05, h: s * 0.21, d: s, x: x * s * 0.475, y: i * s * 0.26, color, stuff: 'wood', along: 'z', in: n }); return n }
    m.barrel = (o = {}) => { const { h = 0.85, r = 0.29, color = '#8a5a30' } = o; const n = grp(o); m.turned({ profile: [[0, 0], [r * 0.84, 0], [r * 0.95, h * 0.25], [r, h * 0.5], [r * 0.95, h * 0.75], [r * 0.84, h], [r * 0.78, h], [r * 0.78, h - 0.03], [0, h - 0.03]], sides: 24, crease: 30, color, stuff: 'wood', in: n }); for (const y of [0.1, 0.3, 0.7, 0.9]) m.turned({ profile: [[r * (0.89 + (0.5 - Math.abs(y - 0.5)) * 0.24), h * y - 0.02], [r * (0.9 + (0.5 - Math.abs(y - 0.5)) * 0.24), h * y + 0.02]], color: '#33363a', stuff: 'metal', in: n }); return n }
    m.stairs = (o = {}) => { const { w = 1, steps = 8, rise = 0.18, run = 0.26, color = '#7a5232', stuff = 'wood' } = o; const n = grp(o); for (let i = 0; i < steps; i++) m.box({ w, h: rise * (i + 1), d: run, z: -i * run, color, stuff, in: n }); return n }
    m.safe = (o = {}) => { const { w = 0.8, h = 1, d = 0.7, color = '#3f4d4a' } = o; const n = grp(o); const t = 0.07; const wall0 = (a) => m.box(Object.assign({ color, metal: 0.5, rough: 0.4, in: n, round: 0.02 }, a)); wall0({ w, h: t, d }); wall0({ w, h: t, d, y: h - t }); wall0({ w: t, h, d, x: -w / 2 + t / 2 }); wall0({ w: t, h, d, x: w / 2 - t / 2 }); wall0({ w, h, d: t, z: -d / 2 + t / 2, color: '#1c2120' }); const i = o.hinge === 'right' ? 1 : -1; const mid = (-i * w) / 2; const s = m.group({ x: (i * w) / 2, z: d / 2, in: n }); m.box({ w, h, d: t, x: mid, z: t / 2, color, metal: 0.5, rough: 0.35, in: s, round: 0.02 }); m.box({ w: w - 0.18, h: h - 0.18, d: 0.02, x: mid, y: 0.09, z: t + 0.01, color, metal: 0.5, rough: 0.3, in: s }); const wheel = m.group({ x: mid, y: h * 0.45, z: t + 0.07, in: s }); m.tube({ points: Array.from({ length: 16 }, (_, i) => [Math.cos((i / 16) * 6.283) * 0.12, Math.sin((i / 16) * 6.283) * 0.12, 0]), closed: true, r: 0.013, color: '#d6d9dc', stuff: 'chrome', in: wheel }); for (let k0 = 0; k0 < 3; k0++) m.bar({ r: 0.009, h: 0.24, y: -0.12, lean: k0 * 60, pivot: [0, 0.12, 0], color: '#d6d9dc', stuff: 'chrome', in: wheel, sides: 10 }); m.cyl({ r: 0.05, h: 0.03, x: mid, y: h * 0.72, z: t + 0.02, tip: 90, color: '#d6d9dc', stuff: 'chrome', in: s }); return Object.assign(n, { door: s, wheel }) }
    m.gold = (o = {}) => { const { rows = 3, across = 4 } = o; const n = grp(o); for (let j = 0; j < rows; j++) for (let i = 0; i < across - j; i++) for (let q = 0; q < (o.deep || 2); q++) m.slab({ points: [[-0.045, 0], [0.045, 0], [0.034, 0.045], [-0.034, 0.045]], d: 0.2, round: 0.006, x: (i - (across - j - 1) / 2) * 0.1, y: j * 0.047, z: (q - ((o.deep || 2) - 1) / 2) * 0.22, color: '#e8b23c', stuff: 'gold', in: n }); return n }
    m.plant = (o = {}) => { const { h = 0.8, pot = '#a5573a', leaf = '#3f6b3f' } = o; const n = grp(o); m.turned({ profile: [[0, 0], [0.1, 0], [0.14, 0.2], [0.155, 0.2], [0.155, 0.24], [0.13, 0.24], [0.12, 0.2], [0, 0.2]], color: pot, stuff: 'clay', in: n }); for (let i = 0; i < 9; i++) { const a = i * 2.4; const l = h * (0.6 + rand() * 0.4); m.slab({ points: [[0, 0], [0.05, l * 0.3], [0.045, l * 0.6], [0, l], [-0.045, l * 0.6], [-0.05, l * 0.3]], d: 0.006, y: 0.2, turn: a / RAD, tip: 14 + rand() * 30, color: leaf, stuff: 'paint', in: n }) } return n }
    // Outdoors.
    m.tree = (o = {}) => { const { h = 3, kind = 'round', leaf = '#5f7f45', trunk = '#5a3d28' } = o; const n = grp(o); const r = mulberry(Math.floor((o.x || 0) * 91 + (o.z || 0) * 37 + 11)); m.cyl({ r: h * 0.035, r2: h * 0.02, h: h * 0.6, color: trunk, stuff: 'wood', in: n, sides: o.sides || 12 }); if (kind === 'pine') for (let i = 0; i < 4; i++) m.turned({ profile: [[h * (0.24 - i * 0.045), 0], [h * (0.13 - i * 0.03), h * 0.13], [0, h * 0.3]], y: h * (0.2 + i * 0.18), sides: o.sides || 14, crease: 20, color: leaf, stuff: o.stuff || 'grass', in: n }); else if (kind === 'bare') for (let i = 0; i < 9; i++) { const a = i * 2.4; m.bar({ r: h * 0.012, r2: h * 0.004, h: h * (0.25 + r() * 0.2), y: h * (0.3 + i * 0.034), turn: a / RAD, tip: 35 + r() * 25, color: trunk, stuff: 'wood', in: n, sides: 8 }) } else for (let i = 0; i < 6; i++) { const a = i * 2.4; const q = i ? h * 0.12 : 0; m.ball({ r: h * (0.17 + r() * 0.06), x: Math.cos(a) * q, z: Math.sin(a) * q, y: h * (0.66 + (i ? r() * 0.2 - 0.06 : 0.12)), color: leaf, stuff: o.stuff || 'grass', in: n, sides: o.sides || 18 }) } return n }
    m.house = (o = {}) => { const { w = 3, d = 3, h = 2.6, color = '#d8c7a4', roof = '#8c4632', lit = false, floors = 1 } = o; const n = grp(o); const H = h * floors; m.box({ w, h: H, d, color, stuff: o.stuff || 'plaster', in: n, round: 0.01 }); const e = 0.25; const t = w * 0.42; m.slab({ points: [[-w / 2 - e, 0], [w / 2 + e, 0], [0, t]], d: d + e * 2, y: H, color: roof, stuff: o.stuff || 'tiles', size: 0.3, in: n }); m.box({ w: 0.36, h: 0.9, d: 0.36, x: w * 0.25, y: H + t * 0.3, z: -d * 0.2, color: '#7d4a38', stuff: 'brick', in: n }); n.windows = []; for (let f = 0; f < floors; f++) for (const [sx, sz, tn, l] of [[0, 1, 0, w], [1, 0, 90, d], [0, -1, 180, w], [-1, 0, -90, d]]) for (const i of l > 2.4 ? [-1, 1] : [0]) { if (f === 0 && sz === 1 && i === (l > 2.4 ? 1 : 0)) { m.box({ w: 0.8, h: 1.8, d: 0.06, x: i * l * 0.25, z: d / 2 + 0.01, color: o.door || '#4a2d20', stuff: 'wood', in: n }); continue } const s = m.group({ x: sx * (w / 2 + 0.01) + (sz ? sz * i * l * 0.25 : 0), z: sz * (d / 2 + 0.01) - (sx ? sx * i * l * 0.25 : 0), y: f * h + h * 0.38, turn: tn, in: n }); m.box({ w: 0.78, h: 0.94, d: 0.05, y: -0.07, color: '#efe6d2', stuff: 'paint', in: s }); n.windows.push(m.box({ w: 0.62, h: 0.78, d: 0.07, color: lit ? '#ffcf87' : '#26323c', glow: lit ? 1.7 : 0, stuff: 'plastic', in: s })); m.box({ w: 0.04, h: 0.78, d: 0.08, color: '#efe6d2', in: s }) } return n }
    /** A block of flats or offices. `lit` is the share of windows with light. */
    m.block = (o = {}) => { const { w = 4, d = 4, floors = 8, color = '#6f7380', lit = 0.4, light = '#ffd08a', fh = 0.9, step = 0.8 } = o; const n = grp(o); const H = floors * fh + 0.3; m.box({ w, h: H, d, color, stuff: o.stuff || 'concrete', round: 0.02, in: n }); m.box({ w: w + 0.1, h: 0.14, d: d + 0.1, y: H, color, stuff: 'concrete', in: n }); for (const [sx, sz, tn, l] of [[0, 1, 0, w], [1, 0, 90, d], [-1, 0, -90, d]]) { const many = Math.floor((l - 0.3) / step); for (let f = 0; f < floors; f++) for (let i = 0; i < many; i++) { const on = rand() < lit; const q = (i - (many - 1) / 2) * step; m.box({ w: step * 0.56, h: fh * 0.6, d: 0.05, x: sx * (w / 2) + (sz ? q : 0), z: sz * (d / 2) + (sx ? q : 0), y: 0.3 + f * fh, turn: tn, color: on ? light : '#161b26', glow: on ? 0.9 + rand() * 0.9 : 0, rough: 0.15, round: 0, shadow: false, in: n }) } } return n }
    m.car = (o = {}) => { const { color = '#a8402f', glass = '#1d2733' } = o; const n = grp(o); const body = [[-2.05, 0.3], [2.05, 0.3], [2.1, 0.55], [2.02, 0.82], [1.05, 0.9], [-1.35, 0.92], [-2.05, 0.86], [-2.12, 0.55]]; m.slab({ points: body, d: 1.7, round: 0.1, turn: -90, color, stuff: 'paint', rough: 0.22, in: n }); m.slab({ points: [[-1.3, 0.86], [1.0, 0.86], [0.42, 1.4], [-0.85, 1.42]], d: 1.46, round: 0.08, turn: -90, color: glass, stuff: 'plastic', rough: 0.08, in: n }); m.slab({ points: [[-0.88, 1.38], [0.45, 1.36], [0.36, 1.46], [-0.8, 1.48]], d: 1.42, round: 0.03, turn: -90, color, stuff: 'paint', rough: 0.22, in: n }); for (const z of [-0.15, 0.95, -1.18]) for (const i of [-1, 1]) m.box({ w: 0.04, h: 0.56, d: 0.07, x: i * 0.715, y: 0.86, z, tip: z > 0.5 ? -44 : z < -1 ? 34 : 0, pivot: [0, 0, 0], color, stuff: 'paint', in: n }); n.wheels = []; for (const z of [-1.28, 1.28]) for (const i of [-1, 1]) { const q = m.group({ x: i * 0.78, y: 0.34, z, in: n }); m.cyl({ r: 0.34, h: 0.22, lean: 90, x: 0.11, color: '#17171a', stuff: 'rubber', round: 0.04, in: q }); m.cyl({ r: 0.2, h: 0.235, lean: 90, x: 0.1175, color: '#c9ccd0', stuff: 'chrome', round: 0.02, in: q }); n.wheels.push(q) } n.heads = [-1, 1].map((i) => m.cyl({ r: 0.13, h: 0.05, tip: 90, x: i * 0.6, y: 0.66, z: 2.04, color: '#fff3d2', glow: o.lights ? 5 : 0.1, in: n })); n.tails = [-1, 1].map((i) => m.box({ w: 0.22, h: 0.12, d: 0.04, x: i * 0.62, y: 0.6, z: -2.1, color: '#c22a20', glow: o.lights ? 2.4 : 0.1, in: n })); for (const z of [2.12, -2.14]) m.bar({ r: 0.05, h: 1.6, lean: 90, x: 0.8, y: 0.42, z, color: '#d6d9dc', stuff: 'chrome', in: n }); n.drive = (dz, { at = 0, dur = 2, ease = 'none' } = {}) => { const a = (n.turn || 0) * RAD; tl.to(n, { x: n.x + Math.sin(a) * dz, z: n.z + Math.cos(a) * dz, duration: dur, ease }, at); for (const q of n.wheels) tl.to(q, { tip: (dz / 0.34) / RAD, duration: dur, ease }, at); return n }; return n }
    m.fence = (o = {}) => { const { w = 4, h = 1.6, color = '#3b4146' } = o; const n = grp(o); for (let i = 0; i <= Math.round(w / 0.16); i++) m.cyl({ r: 0.013, h, x: -w / 2 + i * 0.16, color, stuff: 'metal', in: n, sides: 8 }); for (const y of [0.1, h - 0.12]) m.box({ w, h: 0.035, d: 0.03, y, color, stuff: 'metal', in: n }); return n }
    m.rocks = (o = {}) => { const { n: many = 6, size = 0.4, wide = 2, color = '#77736c' } = o; const n = grp(o); for (let i = 0; i < many; i++) m.ball({ r: size * (0.4 + rand() * 0.6), x: (rand() - 0.5) * wide, z: (rand() - 0.5) * wide, y: 0, sy: 0.7, turn: rand() * 180, color, stuff: 'concrete', in: n, sides: o.sides || 9 }); return n }
    /** A real map of any part of the world, printed on a sheet that lies in the set. `at(place)` is a point on it. */
    m.atlas = (o) => {
      const { w = 2, d = 2.6, sea = '#8fb0b0', land = '#e2cfa0', coast = '#5b4630', rivers = '#7ea3a6', sheet = '#ead9b2', tint = 0.12 } = o
      const [fw, fh] = [1000, Math.round((1000 * d) / w)]; const hide = RM.svg('svg', { viewBox: `0 0 ${fw} ${fh}`, width: 0, height: 0, style: 'position:absolute;opacity:0' }, ctx.$('.frame'))
      const map = ctx.atlas(hide, { show: o.show, across: o.across, as: 'plain', sea, land, coast, rivers, detail: o.detail || 2, frame: [0, 0, fw, fh], box: o.box || [fw * 0.18, fh * 0.16, fw * 0.82, fh * 0.84] })
      const lines = (k) => Array.from(hide.querySelectorAll(`[data-part="${k}"] path`)).map((e) => new Path2D(e.getAttribute('d')))
      const L = { land: lines('land'), lakes: lines('lakes'), rivers: lines('rivers'), coast: lines('coast') }; hide.replaceChildren()
      const n = grp(o)
      const draw = (g, W, H) => {
        const k = W / fw; const r = mulberry(7); g.fillStyle = sea; g.fillRect(0, 0, W, H); g.save(); g.scale(k, k); g.lineJoin = 'round'
        for (const [a, b] of [[46, 0.07], [30, 0.1], [16, 0.14]]) { g.strokeStyle = `rgba(255,255,255,${b})`; g.lineWidth = a; for (const p of L.coast) g.stroke(p) }
        g.fillStyle = land; for (const p of L.land) g.fill(p)
        g.save(); g.beginPath(); const all = new Path2D(); for (const p of L.land) all.addPath(p); g.clip(all)
        for (let i = 0; i < 260; i++) { const [x, y, q] = [r() * fw, r() * fh, 30 + r() * 120]; const c = g.createRadialGradient(x, y, 0, x, y, q); c.addColorStop(0, `rgba(${r() < 0.5 ? '120,84,40' : '255,246,214'},${tint * (0.4 + r() * 0.6)})`); c.addColorStop(1, 'rgba(120,84,40,0)'); g.fillStyle = c; g.fillRect(x - q, y - q, q * 2, q * 2) }
        g.restore()
        g.fillStyle = sea; for (const p of L.lakes) g.fill(p)
        g.strokeStyle = rivers; g.lineWidth = 2; for (const p of L.rivers) g.stroke(p)
        g.strokeStyle = coast; g.lineWidth = 2.6; for (const p of L.coast) g.stroke(p)
        if (o.over) o.over(g, map)
        g.restore()
        // An old sheet: a frame, folds, and paper that has yellowed.
        const e = W * 0.028; g.strokeStyle = sheet; g.lineWidth = e * 2; g.strokeRect(0, 0, W, H); g.strokeStyle = coast; g.lineWidth = W * 0.002; g.strokeRect(e, e, W - e * 2, H - e * 2); g.strokeRect(e * 1.25, e * 1.25, W - e * 2.5, H - e * 2.5)
        for (let i = 1; i < 4; i++) for (const up of [0, 1]) { const q = ((up ? H : W) * i) / 4; const z = W * 0.012; const c = up ? g.createLinearGradient(0, q - z, 0, q + z) : g.createLinearGradient(q - z, 0, q + z, 0); c.addColorStop(0, 'rgba(60,40,20,0)'); c.addColorStop(0.48, 'rgba(60,40,20,.2)'); c.addColorStop(0.52, 'rgba(255,250,230,.28)'); c.addColorStop(1, 'rgba(255,250,230,0)'); g.fillStyle = c; if (up) g.fillRect(0, q - z, W, z * 2); else g.fillRect(q - z, 0, z * 2, H) }
      }
      m.card({ w, h: d, tip: -90, y: 0.006, z: d / 2, paint: draw, sharp: o.sharp || 1.6, in: n }); m.box({ w, h: 0.005, d, color: sheet, stuff: 'card', round: 0, in: n })
      const spot = (place) => { const [x, y] = map.at(place); return [(x / fw - 0.5) * w, 0.007, (y / fh - 0.5) * d] }
      return Object.assign(n, { map, km: map.km, at: spot, size: (km) => (map.px(km) / fw) * w, put: (thing, place, dx = 0, dz = 0) => { const p = spot(place); Object.assign(thing, { x: p[0] + dx, y: p[1] + (thing.y || 0), z: p[2] + dz, in: n }); return thing } })
    }
    /** An arrow or a line that lies on a table and grows: points are [x, z]. */
    m.arrow = (o) => {
      const { width = 0.05, color = '#b8402c', head = true, high = 0.02, at = null, dur = 1, ease = 'power2.inOut', in: host, y = 0.008 } = o
      const l = []; const pts = o.points; const n = pts.length; const q = (i) => pts[clamp(i, 0, n - 1)]
      for (let i = 0; i < n - 1; i++) for (let k = 0; k < 12; k++) { const t = k / 12; const [a, b, c, d] = [q(i - 1), q(i), q(i + 1), q(i + 2)]; l.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3))) }
      l.push(pts[n - 1])
      const far = [0]; for (let i = 1; i < l.length; i++) far.push(far[i - 1] + Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]))
      const all = far[far.length - 1]; const s = { p: at == null ? 1 : 0 }; if (at != null) tl.fromTo(s, { p: 0 }, { p: 1, duration: dur, ease }, at)
      const place = (v) => { let i = 1; while (i < l.length - 1 && far[i] < v) i++; const k = clamp((v - far[i - 1]) / (far[i] - far[i - 1] || 1)); const [a, b] = [l[i - 1], l[i]]; return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), Math.atan2(b[0] - a[0], b[1] - a[1]) / RAD] }
      const body = all - (head ? width * 2 : 0); const bits = Math.max(4, Math.round(body / (width * 0.6))); const step = body / bits
      const parts = Array.from({ length: bits }, (_, i) => { const [x, z, a] = place((i + 0.5) * step); return m.box({ w: width * (o.taper ? 0.45 + (0.55 * i) / bits : 1), h: high, d: step * 1.12, x, z, y, turn: a, color, stuff: o.stuff || 'card', round: 0, along: 'z', in: host }) })
      const tip = head ? m.slab({ points: [[-width * 1.5, 0], [width * 1.5, 0], [0, width * 2.4]], d: high, tip: 90, y: y + high / 2, color, stuff: o.stuff || 'card', in: host }) : null
      m.each(() => { const v = s.p * body; parts.forEach((b, i) => (b.show = (i + 0.6) * step <= v ? 1 : 0)); if (tip) { const [x, z, a] = place(Math.max(0.001, v)); Object.assign(tip, { x, z, turn: a, show: s.p > 0.02 ? 1 : 0 }) } })
      return { state: s, at: (p) => { const [x, z, a] = place(p * all); return [x, y + high, z, a] }, tip }
    }
    /** Stars around everything, brighter and fainter ones. */
    m.stars = (o = {}) => { const r = mulberry(o.seed || 5); const R = o.far || 60; for (let i = 0; i < (o.n || 420); i++) { const [a, b] = [r() * 6.283, Math.asin(r() * 2 - 1)]; const k = r() ** 5; m.ball({ r: R * (0.0007 + k * 0.0016), x: Math.sin(a) * Math.cos(b) * R, y: Math.sin(b) * R, z: Math.cos(a) * Math.cos(b) * R, color: r() < 0.2 ? '#ffd9b0' : r() < 0.4 ? '#bcd4ff' : '#ffffff', glow: 0.5 + k * 5, shadow: false, wide: true, sides: 6 }) } }
    /** Things that belong to the air: snow, dust, sparks. Small balls that fall or rise and come round again. */
    m.air = (o = {}) => { const { n: many = 120, w = 8, h = 5, d = 8, size = 0.018, fall = 0.8, drift = 0.3, color = '#ffffff', glow = 0.2 } = o; const l = []; const r = mulberry(hash(`${ctx.id}air${many}`)); for (let i = 0; i < many; i++) l.push({ n: m.ball({ r: size * (0.6 + r() * 0.8), color, glow, shadow: false, sides: 6, in: o.in }), a: r(), b: r(), c: r(), p: r() * 6.28 }); m.each((t) => { for (const q of l) { const y = (((q.b * h - t * fall * (0.7 + q.a * 0.6)) % h) + h) % h; q.n.x = (o.x || 0) + (q.a - 0.5) * w + Math.sin(t * 0.8 + q.p) * drift; q.n.y = (o.y || 0) + y; q.n.z = (o.z || 0) + (q.c - 0.5) * d + Math.cos(t * 0.6 + q.p) * drift } }); return l }
    /** A cone of lit air under a lamp or in front of a window. */
    m.beam = (o = {}) => { const { r = 0.2, r2 = 1.1, h = 2, color = '#ffd9a0', power = 0.35, clear = 0.05 } = o; const n = grp(o); for (let i = 0; i < 5; i++) { const k = 0.4 + i * 0.15; m.turned({ profile: [[r2 * k, 0], [r * k, h]], y: -h, color, glow: power, clear, rough: 1, shadow: false, in: n }) } return n }
    m.lerp = lerp; m.smooth = smooth
  })
  RM.model = Object.assign(RM.model || {}, { poses: Object.keys(POSES) })
})()
