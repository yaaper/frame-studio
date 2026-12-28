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
  const REST = { armL: [4, 10], armR: [4, 10], outL: 7, outR: 7, legL: [0, 0], legR: [0, 0], wideL: 3, wideR: 3, nod: 0, look: 0, tilt: 0, lean: 0, side: 0, twist: 0, lift: 0, eyeX: 0, eyeY: 0, brow: 0 }
  const POSES = {
    stand: {}, relaxed: { armL: [8, 28], armR: [-4, 16], legL: [6, 4], legR: [-4, 2], side: 2, tilt: 3 },
    sit: { legL: [84, 84], legR: [84, 84], armL: [28, 52], armR: [28, 52], lean: 2 }, sitSlump: { legL: [82, 78], legR: [86, 88], lean: 20, nod: 28, armL: [34, 40], armR: [30, 46] },
    think: { armR: [44, 118], outR: 2, armL: [26, 84], nod: 12 }, reach: { armR: [82, 8], lean: 6 }, offer: { armR: [62, 30], armL: [58, 34], lean: 4 }, point: { armR: [88, 2], outR: 6 }, wave: { armR: [150, 42], outR: 34, tilt: 4 }, cheer: { armL: [165, 14], armR: [165, 14], outL: 24, outR: 24, nod: -14 },
    carry: { armL: [46, 62], armR: [46, 62], outL: 4, outR: 4, lean: -5 }, slump: { lean: 16, nod: 34, armL: [12, 8], armR: [12, 8] }, lookUp: { nod: -34, lean: -5 }, lookBack: { look: 70, twist: 24 }, hips: { armL: [-14, 92], armR: [-14, 92], outL: 46, outR: 46 },
    kneel: { legL: [88, 92], legR: [2, 92], lean: 8 }, crouch: { legL: [98, 122], legR: [84, 118], lean: 26, armL: [48, 40], armR: [48, 40], nod: -14 }, scared: { armL: [66, 104], armR: [66, 104], lean: -11, nod: -5, legL: [10, 14], legR: [-14, 10] }, lie: { }, push: { armL: [80, 16], armR: [80, 16], lean: 24, legL: [32, 28], legR: [-24, 8] }, phone: { armR: [42, 132], outR: 26, nod: 6 }, write: { armR: [46, 58], armL: [40, 62], nod: 30, lean: 10, legL: [84, 84], legR: [84, 84] }, creep: { lean: 24, legL: [38, 48], legR: [-8, 34], armL: [36, 64], armR: [22, 70], nod: -12 }
  }
  /** What people can be made of. Those without legs hop. */
  const BODIES = { figure: {}, clay: { stuff: 'clay', fat: 1.4, head: 0.185, leg: 0.29, eyes: 1 }, peg: { stuff: 'paint', head: 0.2, bare: true, sh: 0.62 }, match: { stuff: 'paint', head: 0.2, bare: true, sh: 0.83, wide: 0.1, eyes: 1.25 } }
  const FLAT = ['armL', 'armR', 'legL', 'legR']
  const spread = (p) => { const o = {}; for (const [k, v] of Object.entries(p)) if (FLAT.includes(k)) { o[`${k}0`] = v[0]; o[`${k}1`] = v[1] } else o[k] = v; return o }

  function person(m, ctx, kit, who, opt = {}) {
    const { tl } = ctx
    const cast = Object.assign({}, (DATA.cast || {})[who], opt.cast)
    if (!(DATA.cast || {})[who] && !opt.cast) throw new Error(`Nobody called "${who}" in the cast`)
    const c = Object.assign({ skin: '#d9a37e', shirt: '#3f6f8f', trousers: '#2b3040', shoes: '#1d1a1a', hairColor: '#3a2a20', accent: '#b8402c', hair: 'short', hat: 'none', outfit: 'shirt', extras: [], girth: 1, tall: 1.72 }, cast)
    c.sleeve = c.sleeve || c.shirt; c.hatColor = c.hatColor || c.trousers
    const k = c.tall / 1.72 * (opt.size || 1); const seg = opt.sides || 20; const f = c.girth
    const st = Object.assign({ x: 0, y: 0, z: 0, turn: 0, gone: 0, going: 0, gripL: 0, gripR: 0, show: 1 }, spread(REST), spread(typeof opt.pose === 'object' ? opt.pose : POSES[opt.pose] || {}), { x: opt.x || 0, y: opt.y || 0, z: opt.z || 0, turn: opt.turn || 0 })
    if (typeof opt.pose === 'string' && !POSES[opt.pose]) kit.known('pose', opt.pose, POSES)
    const root = m.group({ name: opt.name || who, in: opt.in, x: st.x, y: st.y, z: st.z, turn: st.turn, tone: c.shirt })
    const body = opt.body || c.body || 'figure'; const Y = kit.known('body', body, BODIES); const fat = Y.fat || 1
    const mat = opt.stuff || c.stuff || Y.stuff || 'paint'; const cloth = opt.stuff || c.stuff || Y.stuff || 'cloth'
    const part = (kind, o) => m[kind](Object.assign({ in: root, sides: seg }, o))
    // Sizes in metres for somebody of 1.72. Head, hands and feet are a little large, so that they can be read from far away.
    const S = { hip: 0.09 * f, thigh: 0.41, shin: 0.41, foot: 0.075, body: 0.5, wide: Y.wide || 0.185 * (0.6 + 0.4 * f), arm: body === 'match' ? 0.36 : 0.28, fore: body === 'match' ? 0.34 : 0.25, neck: 0.07, head: Y.head || 0.135, sh: Y.sh || 0.43 }
    if (Y.leg) S.thigh = S.shin = Y.leg
    const limb = (r, r2, l, color, stuff = cloth) => part('bar', { r: r * k * fat, r2: r2 * k * fat, h: l * k, color, stuff })
    const legs = c.outfit === 'dress' ? c.skin : c.trousers
    const N = {
      thighL: limb(0.082 * f, 0.062, S.thigh, legs), thighR: limb(0.082 * f, 0.062, S.thigh, legs), shinL: limb(0.062, 0.052, S.shin, c.shorts ? c.skin : legs), shinR: limb(0.062, 0.052, S.shin, c.shorts ? c.skin : legs),
      footL: part('box', { w: 0.105 * k, h: 0.085 * k, d: 0.27 * k, round: 0.04 * k, color: c.shoes, stuff: mat }), footR: part('box', { w: 0.105 * k, h: 0.085 * k, d: 0.27 * k, round: 0.04 * k, color: c.shoes, stuff: mat }),
      armL: limb(0.06, 0.05, S.arm, c.sleeve), armR: limb(0.06, 0.05, S.arm, c.sleeve), foreL: limb(0.05, 0.042, S.fore, c.sleeve), foreR: limb(0.05, 0.042, S.fore, c.sleeve),
      handL: part('ball', { r: 0.056 * k, color: c.gloves || c.skin, stuff: 'skin' }), handR: part('ball', { r: 0.056 * k, color: c.gloves || c.skin, stuff: 'skin' })
    }
    if (body === 'match') for (const s of ['L', 'R']) for (const [n, r] of [[N[`arm${s}`], 0.024], [N[`fore${s}`], 0.02]]) { n.sx = n.sz = r / 0.055; n.color = c.arms || '#1d1a19'; n.kind = 0 }
    if (body === 'match') for (const s of ['L', 'R']) { N[`hand${s}`].grow = 1.15; N[`hand${s}`].color = c.gloves || '#f4ecdc' }
    if (Y.bare) for (const n of ['thigh', 'shin', 'foot', ...(body === 'peg' ? ['arm', 'fore', 'hand'] : [])]) for (const s of ['L', 'R']) N[n + s].show = 0
    // The body is turned on a lathe and pressed flat. Its own group bends at the hips.
    const chest = m.group({ in: root })
    const inChest = (kind, o) => m[kind](Object.assign({ in: chest, sides: seg + 8 }, o))
    const dressed = !Y.bare
    if (body === 'peg') { const w = (l) => l.map((p) => p.map((v) => +(v * k).toFixed(4))); inChest('turned', { profile: w([[0, 0], [0.19, 0], [0.215, 0.03], [0.2, 0.3], [0.185, 0.36]]), color: c.trousers, stuff: mat, rough: 0.3 }); inChest('turned', { profile: w([[0.187, 0.36], [0.19, 0.5], [0.175, 0.68], [0.11, 0.8], [0, 0.82]]), color: c.shirt, stuff: mat, rough: 0.3 }); inChest('turned', { profile: w([[0.19, 0.345], [0.197, 0.36], [0.19, 0.375]]), color: c.accent, stuff: mat, rough: 0.3 }) }
    if (body === 'match') { const a = 0.15 * k; inChest('box', { w: a, h: 1.12 * k, d: a, color: c.wood || '#dcb67f', stuff: 'wood', along: 'y', round: 0.008 }); if (c.outfit !== 'none') { inChest('box', { w: a * 1.09, h: 0.52 * k, d: a * 1.09, y: 0.44 * k, color: c.shirt, stuff: 'cloth', round: 0.012 }); inChest('slab', { points: [[-0.05, 0.96], [0.05, 0.96], [0, 0.72]].map((p) => p.map((v) => v * k)), d: 0.008, z: a * 0.55 + 0.002, color: c.under || '#f1e9d8', in: chest }); inChest('slab', { points: [[-0.016, 0.95], [0.016, 0.95], [0.02, 0.78], [0, 0.75], [-0.02, 0.78]].map((p) => p.map((v) => v * k)), d: 0.01, z: a * 0.55 + 0.006, color: c.accent, in: chest }); for (const y of [0.52, 0.62]) inChest('ball', { r: 0.013 * k, y: y * k, z: a * 0.56, color: '#1c1917', stuff: 'plastic', sides: 10 }) } }
    const coat = dressed && ['coat', 'uniform', 'labcoat', 'robe'].includes(c.outfit); const dress = dressed && c.outfit === 'dress'
    if (dressed) inChest('turned', { profile: [[0, -0.09], [0.12 * f, -0.08], [0.158 * f, 0], [0.148 * f, 0.14], [0.172 * (0.5 + 0.5 * f), 0.36], [0.16, 0.45], [0.09, 0.515], [0.05, 0.54], [0, 0.545]].map((p) => p.map((v) => +(v * k).toFixed(4))), crease: 89, sz: 0.72, sx: 1.08, color: c.shirt, stuff: cloth })
    if (coat || dress) { const drop = c.outfit === 'uniform' ? 0.16 : dress || c.outfit === 'coat' ? 0.42 : 0.5; const over = fat > 1 ? 0.05 : 0; inChest('turned', { profile: [[0.17 * f + (dress ? 0.1 : 0.05) + over, -drop * (Y.leg ? Y.leg / 0.41 : 1)], [0.166 * f + over, 0], [0.15 * f, 0.17]].map((p) => p.map((v) => +(v * k).toFixed(4))), crease: 89, sz: 0.84, sx: 1.04, color: c.shirt, stuff: cloth }) }
    if (dressed && (c.outfit === 'suit' || coat)) { inChest('slab', { points: [[-0.05, 0.5], [0.05, 0.5], [0, 0.27]].map((p) => p.map((v) => +(v * k).toFixed(4))), d: 0.02 * k, z: 0.115 * k, tip: 4, color: c.under || '#e9e2d2', stuff: cloth }); inChest('slab', { points: [[-0.016, 0.48], [0.016, 0.48], [0.022, 0.32], [0, 0.29], [-0.022, 0.32]].map((p) => p.map((v) => +(v * k).toFixed(4))), d: 0.016 * k, z: 0.124 * k, tip: 4, color: c.accent, stuff: cloth }) }
    if (dressed && (coat || c.outfit === 'suit')) for (const y of [0.05, 0.15, 0.25]) inChest('ball', { r: 0.013 * k, x: 0.012 * k, y: y * k, z: 0.118 * f * k, color: c.outfit === 'uniform' ? '#d9b25a' : '#1c1917', stuff: c.outfit === 'uniform' ? 'gold' : 'plastic', sides: 10 })
    if (dressed && c.outfit === 'apron') inChest('slab', { points: [[-0.12, -0.3], [0.12, -0.3], [0.12, 0.1], [0.07, 0.34], [-0.07, 0.34], [-0.12, 0.1]].map((p) => p.map((v) => +(v * k).toFixed(4))), d: 0.02 * k, z: 0.125 * k, color: c.accent, stuff: cloth })
    if (coat || (dressed && c.belt)) inChest('turned', { profile: [[0.166 * f, 0.02], [0.17 * f, 0.03], [0.168 * f, 0.075], [0.16 * f, 0.08]].map((p) => p.map((v) => +(v * k).toFixed(4))), sz: 0.8, sx: 1.06, color: '#2a1e17', stuff: 'leather' })
    const collar = { peg: 0.79, match: 1.08 }[body] || 0.53
    if (c.extras.includes('scarf')) inChest('tube', { points: Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; const w = Y.bare ? 1.35 : 1; return [Math.cos(a) * 0.088 * k * w, (collar + Math.sin(a * 2) * 0.01) * k, Math.sin(a) * 0.08 * k * w] }), closed: true, r: 0.034 * k, color: c.accent, stuff: cloth })
    if (c.extras.includes('backpack')) inChest('box', { w: 0.28 * k, h: 0.38 * k, d: 0.16 * k, round: 0.05 * k, y: 0.08 * k, z: -0.2 * k, color: c.accent, stuff: cloth })
    if (dressed) inChest('bar', { r: 0.05 * k, r2: 0.05 * k, h: S.neck * k, y: 0.5 * k, color: c.skin, stuff: 'skin' })
    const head = m.group({ in: chest, y: ({ peg: 0.76, match: 1.08 }[body] || 0.545 + S.neck * 0.5) * k })
    const inHead = (kind, o) => m[kind](Object.assign({ in: head, sides: seg + 8 }, o))
    const R = S.head * k
    inHead('ball', { r: R, y: R * 1.02, sx: body === 'figure' ? 0.88 : 0.96, sy: body === 'match' ? 1.24 : 1.1, sz: 0.95, color: c.skin, stuff: body === 'figure' ? 'skin' : mat, rough: body === 'match' ? 0.75 : undefined })
    if (body !== 'match') inHead('ball', { r: R * 0.2, y: R * 0.95, z: R * 0.95, sy: 1.25, color: c.skin, stuff: 'skin', sides: 12 })
    if (body !== 'match' && body !== 'peg') for (const i of [-1, 1]) inHead('ball', { r: R * 0.2, x: i * R * 0.88, y: R * 0.98, sx: 0.5, sy: 1.2, color: c.skin, stuff: 'skin', sides: 12 })
    const brows = []
    // Large eyes with a pupil that looks around, for people of clay and matches.
    const pupils = Y.eyes && opt.face !== false ? [-1, 1].map((i) => { const e = R * 0.27 * Y.eyes; inHead('ball', { r: e, x: i * R * 0.36, y: R * 1.2, z: R * 0.72, sz: 0.7, color: '#fbf7ee', stuff: 'plastic', rough: 0.2 }); const p = inHead('ball', { r: e * 0.5, x: i * R * 0.36, y: R * 1.2, z: R * 0.72 + e * 0.52, sz: 0.5, color: '#171212', stuff: 'plastic', rough: 0.1 }); return { p, x: i * R * 0.36, y: R * 1.2, z: R * 0.72 + e * 0.52, e } }) : []
    const eyes = opt.face === false || Y.eyes ? [] : [-1, 1].map((i) => inHead('ball', { r: R * 0.1, x: i * R * 0.33, y: R * 1.16, z: R * 0.87, sz: 0.5, sy: 1.25, color: '#191414', stuff: 'plastic', sides: 12 }))
    if (opt.face !== false) for (const i of [-1, 1]) brows.push({ i, n: inHead('box', { w: R * (Y.eyes ? 0.5 : 0.34), h: R * (Y.eyes ? 0.12 : 0.08), d: R * 0.1, x: i * R * 0.35, y: R * (Y.eyes ? 1.58 : 1.4), z: R * (Y.eyes ? (['beanie', 'helmet', 'hardhat'].includes(c.hat) ? 1.06 : 0.86) : 0.82), lean: i * -6, color: c.hairColor, round: R * 0.03 }) })
    const browAt = R * (Y.eyes ? (['beanie', 'helmet', 'hardhat'].includes(c.hat) ? 1.5 : 1.58) : 1.4)
    // A mouth for those with large eyes: straight, a smile, a sad one, or open. While somebody speaks it opens with the voice.
    const lips = []; const SAY = ['flat', 'smile', 'sad', 'oh', 'laugh']; st.mouth = 0; st.talk = 0
    if (Y.eyes && opt.face !== false && !c.extras.includes('beard')) {
      const tall = body === 'match' ? 1.24 : 1.1; const line = (l) => inHead('tube', { points: l.map(([x, y]) => [x * R, y * R, Math.sqrt(Math.max(0.05, 0.93 - x * x * 1.05 - ((y - 1.02) / tall) ** 2)) * 0.95 * R + 0.004]), r: R * 0.045, sides: 8, color: '#2a0f0b' })
      const up0 = body === 'match' ? 0 : 0.08
      lips.push(line([[-0.26, 0.52 + up0], [0, 0.54 + up0], [0.26, 0.52 + up0]]), line([[-0.4, 0.66 + up0], [-0.22, 0.5 + up0], [0, 0.45 + up0], [0.22, 0.5 + up0], [0.4, 0.66 + up0]]), line([[-0.32, 0.44 + up0], [-0.17, 0.54 + up0], [0, 0.57 + up0], [0.17, 0.54 + up0], [0.32, 0.44 + up0]]), inHead('ball', { r: R * 0.17, y: R * (0.5 + up0), z: R * 0.84, sz: 0.45, sy: 1.2, color: '#2a0f0b' }), inHead('slab', { points: Array.from({ length: 13 }, (_, i) => [Math.cos(Math.PI + (i / 12) * Math.PI) * R * 0.34, Math.sin(Math.PI + (i / 12) * Math.PI) * R * 0.27]), d: R * 0.22, round: R * 0.05, y: R * (0.66 + up0), z: R * 0.86, tip: 12, color: '#6e1f1c' }))
    }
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
    const grips = { L: [], R: [] }
    const aim = (n, a, b) => { const d = sub(b, a); const l = long(d) || 1; [n.x, n.y, n.z] = a; n.tip = Math.acos(clamp(d[1] / l, -1, 1)) / RAD; n.turn = Math.atan2(d[0], d[2]) / RAD }
    const bones = { }
    function draw(now = 0) {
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
      const up = Y.bare ? st.lift + Math.abs(Math.sin(ph)) * 0.07 * k * go : -low + st.lift
      for (const s of ['L', 'R']) {
        const q = feet[s]; for (const v of [q.h, q.kn, q.an]) v[1] += up
        aim(N[`thigh${s}`], q.h, q.kn); aim(N[`shin${s}`], q.kn, q.an)
        const n = N[`foot${s}`]; const free = clamp((q.an[1] - S.foot * k * 0.55) / 0.12, 0, 1); n.x = q.an[0]; n.y = q.an[1] - 0.045 * k; n.z = q.an[2] + 0.055 * k; n.tip = clamp(-q.a / RAD, -30, 60) * free * -0.7; n.turn = s === 'L' ? 7 : -7; n.pivot = [0, 0.04 * k, -0.05 * k]
      }
      Object.assign(chest, { y: up, tip: st.lean + (Y.bare ? 4 * go : 0), lean: -st.side + (Y.bare ? Math.sin(ph) * 8 * go : 0), turn: st.twist + (go ? Math.sin(ph) * -5 * go : 0) })
      for (const q of pupils) { q.p.x = q.x + clamp(st.eyeX, -1, 1) * q.e * 0.42; q.p.y = q.y + clamp(st.eyeY, -1, 1) * q.e * 0.42; q.p.z = q.z - (Math.abs(st.eyeX) + Math.abs(st.eyeY)) * q.e * 0.1 }
      if (lips.length) { const wide = st.talk > 0.5 ? (ctx.loud ? ctx.loud(now) : 0.35 + 0.35 * Math.sin(now * 21) * Math.sin(now * 8.3)) : 0; const on = wide > 0.12 ? 3 : Math.round(st.mouth); lips.forEach((q, i) => (q.show = i === on ? 1 : 0)); lips[3].sy = wide > 0.12 ? 0.35 + wide * 1.3 : 1.2 }
      for (const q of brows) { q.n.lean = q.i * (-6 - st.brow * 22); q.n.y = browAt + Math.max(0, st.brow) * R * 0.14 }
      Object.assign(head, { tip: st.nod - st.lean * 0.5, turn: st.look, lean: -st.tilt })
      const T = kit.place(Object.assign({}, chest, { in: null })); const inBody = (p) => [0, 1, 2].map((j) => T[j] * p[0] + T[4 + j] * p[1] + T[8 + j] * p[2] + T[12 + j])
      const world = kit.place(root)
      const home = (p) => { const q = sub(p, [world[12], world[13], world[14]]); return [0, 1, 2].map((j) => world[j * 4] * q[0] + world[j * 4 + 1] * q[1] + world[j * 4 + 2] * q[2]) }
      for (const s of ['L', 'R']) {
        const i = s === 'L' ? 1 : -1; const sh = inBody([i * S.wide * k, S.sh * k, 0]); const sw = (s === 'L' ? -swing : swing) * 0.9
        const a = (st[`arm${s}0`] + sw - st.lean * 0.15) * RAD; const b = a + (st[`arm${s}1`] + 14 * go) * RAD; const o = st[`out${s}`] * RAD * i
        const dir = (g, l) => { const v = [Math.sin(o) * l, -Math.cos(g) * Math.cos(o) * l, Math.sin(g) * l].map((q) => q * k); const [c0, s0] = [Math.cos((st.twist) * RAD), Math.sin((st.twist) * RAD)]; return [v[0] * c0 + v[2] * s0, v[1], v[2] * c0 - v[0] * s0] }
        let el = sh.map((v, j) => v + dir(a, S.arm)[j]); let ha = el.map((v, j) => v + dir(b, S.fore)[j])
        const g = st[`grip${s}`]
        if (g > 0.001) {
          let to = null; for (const q of grips[s]) { if (to && q.k < 0.001) continue; const w = q.n ? m.where(q.n, q.p) : q.p; to = to && q.k < 0.999 ? mix3(to, w, q.k) : w } to = home(to)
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
        // Each reach is a place of its own, so a second one carries the hand on from the first.
        const q = Array.isArray(on) ? { p: on, k: 0, at } : { n: on.node || on, p, k: 0, at }
        if (api[`_${s}`]) tl.to(q, { k: 1, duration: dur, ease: 'power2.inOut' }, at); else tl.set(q, { k: 1 }, at)
        grips[s].push(q); grips[s].sort((a, b) => a.at - b.at)
        if (!api[`_${s}`]) tl.to(st, { [`grip${s}`]: 1, duration: dur, ease: 'power2.inOut' }, at)
        api[`_${s}`] = true; return api
      },
      letGo(s, { at = 0, dur = 0.4 } = {}) { tl.to(st, { [`grip${s}`]: 0, duration: dur, ease: 'power2.inOut' }, at); api[`_${s}`] = false; return api },
      /** Puts a thing into a hand. Build it in the group that comes back, around 0 0 0. */
      hold(s, { x = 0, y = 0, z = 0, turn = 0, tip = 0 } = {}) { const g = m.group({ in: root, turn, tip }); held.push({ s, g, x, y, z }); return g },
      /** The head catches fire: an idea, shame, rage. A match does this best. */
      ignite({ at = 0, dur, size = 1 } = {}) {
        const g = m.group({ in: head, y: R * 1.7 }); const s = { p: 0 }; const tongue = (r, h, color, glow, z) => m.turned({ in: g, profile: [[0, -r * 0.8], [r * 0.8, -r * 0.35], [r, r * 0.3], [r * 0.72, h * 0.42], [r * 0.3, h * 0.75], [0, h]], crease: 89, color, glow, clear: 0.86, shadow: false, rough: 1, z, sides: 20 })
        const l = [tongue(R * 1.02, R * 3.2, '#9c4c12', 1.5, 0), tongue(R * 0.66, R * 2.2, '#cf9a34', 1.4, R * 0.2), tongue(R * 0.34, R * 1.2, '#fff0c4', 2, R * 0.4)]
        // The light stands away from the head, or it would bleach the face.
        const lamp = m.lamp({ in: head, x: 0, y: R * 4.75, z: R * 5, color: '#ff9a3c', power: 0, reach: 8 })
        tl.fromTo(s, { p: 0 }, { p: size, duration: 0.35, ease: 'back.out(2)' }, at); if (dur) tl.to(s, { p: 0, duration: 0.25 }, at + dur)
        m.each((t) => { g.show = s.p > 0.02 ? 1 : 0; g.grow = Math.max(0.01, s.p); lamp.power = 3.4 * s.p * (1 + jit(Math.floor(t * 12), 5) * 0.16); l.forEach((q, i) => { q.sy = 1 + jit(Math.floor(t * 12), i * 7 + 1) * 0.16; q.lean = jit(Math.floor(t * 12), i * 5 + 3) * 7; q.sx = 1 + jit(Math.floor(t * 12), i * 3 + 9) * 0.07 }) })
        return api
      },
      /** flat, smile, laugh, sad or oh, for people of clay and matches. */
      mouth(kind, { at = 0 } = {}) { const i = SAY.indexOf(kind); if (i < 0) throw new Error(`Unknown mouth "${kind}". Known: ${SAY.join(', ')}`); tl.set(st, { mouth: i }, at); return api },
      say({ at = 0, dur = 1 } = {}) { tl.set(st, { talk: 1 }, at); tl.set(st, { talk: 0 }, at + dur); const n = Math.max(2, Math.round(dur * 5)); for (let i = 0; i < n; i++) tl.to(st, { nod: (i % 2 ? 1 : -1) * (3 + jit(i, 4) * 3), duration: dur / n, ease: 'sine.inOut' }, at + (i * dur) / n); return api },
      x: st.x, z: st.z, a: st.turn, g: 0, eyes
    }
    return api
  }

  // ---- soft bodies -----------------------------------------------------------------------------------
  // A body is a sum of round pieces that melt into each other and get one skin without a seam. Each piece says how far a point is
  // from it, below 0 inside.
  const melt = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }
  /** A round piece from a to b, thicker or thinner at the end. */
  // A cone with round ends that has no edge where the round begins.
  const limbOf = (a, b, ra, rb = ra) => {
    const d = b.map((v, i) => v - a[i]); const l = d[0] * d[0] + d[1] * d[1] + d[2] * d[2]; const rr = ra - rb; const a2 = l - rr * rr; const [ax, ay, az] = a; const [bx, by, bz] = b; const [dx, dy, dz] = d
    if (a2 <= 1e-9) { const [cx, cy, cz, r] = ra > rb ? [ax, ay, az, ra] : [bx, by, bz, rb]; return (x, y, z) => Math.hypot(x - cx, y - cy, z - cz) - r }
    return (x, y, z) => {
      const [p, q, r] = [x - ax, y - ay, z - az]; const h = p * dx + q * dy + r * dz; const e = h - l
      const [u, v, w] = [p * l - dx * h, q * l - dy * h, r * l - dz * h]; const x2 = u * u + v * v + w * w; const k = Math.sign(rr) * rr * rr * x2
      if (Math.sign(e) * a2 * e * e * l > k) return Math.sqrt(x2 + e * e * l) / l - rb
      if (Math.sign(h) * a2 * h * h * l < k) return Math.sqrt(x2 + h * h * l) / l - ra
      return (Math.sqrt((x2 * a2) / l) + h * rr) / l - ra
    }
  }
  const eggOf = (c, r) => { const n = Math.min(...r); const [cx, cy, cz] = c; const [a, b, d] = r.map((v) => 1 / v); return (x, y, z) => { const p = (x - cx) * a; const q = (y - cy) * b; const w = (z - cz) * d; const k = Math.sqrt(p * p + q * q + w * w); const g = Math.sqrt(p * p * a * a + q * q * b * b + w * w * d * d); return g > 1e-6 ? (k * (k - 1)) / g : -n } }
  const sumOf = (list, k) => (x, y, z) => { let v = 9; for (let i = 0; i < list.length; i++) v = melt(v, list[i](x, y, z), k); return v }
  const skins = new Map()
  /** The skin where f is 0, in cells of the size e, between two corners. The same shape is only made once for the whole film. */
  function skinOf(id, f, lo, hi, e, tint) {
    const n = lo.map((v, k) => Math.ceil((hi[k] - v) / e) + 1); const [nx, ny, nz] = n
    if (!(nx * ny * nz > 0 && nx * ny * nz < 6e6)) throw new Error(`The skin "${id}" would have ${nx} by ${ny} by ${nz} cells. Take larger cells or closer corners`)
    // Two scenes may use one name for different shapes, so a few points are asked before an old one is taken.
    const r0 = mulberry(9); let sign = 0; for (let i = 0; i < 80; i++) sign = (sign * 1.7 + f(...lo.map((v, k) => v + r0() * (hi[k] - v)))) % 9973
    const key = `${id}|${lo}|${hi}|${e}|${sign.toFixed(6)}`; if (skins.has(key)) return skins.get(key)
    const v = new Float32Array(nx * ny * nz); const at = (i, j, k) => (k * ny + j) * nx + i
    // Blocks far from the skin are only asked once.
    const B = 5; const far = e * B * 1.5
    for (let c = 0; c < nz; c += B) for (let b = 0; b < ny; b += B) for (let a = 0; a < nx; a += B) { const h = (B - 1) / 2; const w = f(lo[0] + (a + h) * e, lo[1] + (b + h) * e, lo[2] + (c + h) * e); const near = Math.abs(w) < far; for (let k = c; k < Math.min(nz, c + B); k++) for (let j = b; j < Math.min(ny, b + B); j++) for (let i = a; i < Math.min(nx, a + B); i++) v[at(i, j, k)] = near ? f(lo[0] + i * e, lo[1] + j * e, lo[2] + k * e) : w }
    const spots = new Map(); const E = e * 0.3
    const spot = (i, j, k) => {
      const q0 = at(i, j, k); if (spots.has(q0)) return spots.get(q0)
      let [x, y, z, c] = [0, 0, 0, 0]; const g = (a, b, d) => v[at(i + a, j + b, k + d)]
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { let [p, q] = [g(0, a, b), g(1, a, b)]; if (p < 0 !== q < 0) { x += p / (p - q); y += a; z += b; c++ } [p, q] = [g(a, 0, b), g(a, 1, b)]; if (p < 0 !== q < 0) { y += p / (p - q); x += a; z += b; c++ } [p, q] = [g(a, b, 0), g(a, b, 1)]; if (p < 0 !== q < 0) { z += p / (p - q); x += a; y += b; c++ } }
      const p = [lo[0] + (i + x / c) * e, lo[1] + (j + y / c) * e, lo[2] + (k + z / c) * e]; const w = [f(p[0] + E, p[1], p[2]) - f(p[0] - E, p[1], p[2]), f(p[0], p[1] + E, p[2]) - f(p[0], p[1] - E, p[2]), f(p[0], p[1], p[2] + E) - f(p[0], p[1], p[2] - E)]; const l = Math.hypot(...w) || 1
      const o = [...p, w[0] / l, w[1] / l, w[2] / l, 0, 0, ...(tint ? tint(...p) : [1, 1, 1])]; spots.set(q0, o); return o
    }
    const out = []; const quad = (a, b, c, d) => out.push(a, b, c, a, c, d)
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const o = v[at(i, j, k)] < 0; if (o !== v[at(i + 1, j, k)] < 0) quad(spot(i, j - 1, k - 1), spot(i, j, k - 1), spot(i, j, k), spot(i, j - 1, k)); if (o !== v[at(i, j + 1, k)] < 0) quad(spot(i - 1, j, k - 1), spot(i, j, k - 1), spot(i, j, k), spot(i - 1, j, k)); if (o !== v[at(i, j, k + 1)] < 0) quad(spot(i - 1, j - 1, k), spot(i, j - 1, k), spot(i, j, k), spot(i - 1, j, k)) }
    if (!out.length) throw new Error(`The skin "${id}" is empty. Nothing of it lies between its two corners`)
    const data = new Float32Array(out.length * 11); out.forEach((p, i) => data.set(p, i * 11))
    const made = { id: `skin ${skins.size}`, data, count: out.length, reach: Math.max(...lo.map(Math.abs), ...hi.map(Math.abs)), ends: [lo, hi] }
    skins.set(key, made); return made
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
    Object.assign(m, { melt, limb: limbOf, egg: eggOf, sum: sumOf, skin: skinOf })
    /** A thing with a shape made by m.skin. Many things may share one. */
    m.body = (shape, o) => kit.add(shape, clean(o || {}))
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
    m.streetLamp = (o = {}) => { const { h = 3.4, light = '#ffc27c', power = 9 } = o; const n = grp(o); m.turned({ profile: [[0.12, 0], [0.12, 0.1], [0.06, 0.24], [0.045, 0.5], [0.035, h - 0.1], [0.06, h], [0, h]], color: '#23282b', stuff: 'metal', rough: 0.5, in: n }); m.turned({ profile: [[0.21, 0.29], [0.21, 0.32], [0.05, 0.45], [0, 0.47]], y: h, sides: 6, crease: 1, color: '#23282b', stuff: 'metal', rough: 0.5, shadow: false, in: n }); const s = m.cyl({ r: 0.09, r2: 0.16, h: 0.27, y: h + 0.02, color: '#ffe2b0', glow: 5, shadow: false, in: n, sides: 6 }); return lampOf(n, m.lamp({ x: 0, y: h + 0.1, z: 0.22, in: n, color: light, power, reach: o.reach || 8, shadow: o.shadow ?? false, aim: [0, -1, 0], angle: 78, soft: 0.05 }), s, power, 5) }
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
    /** The Earth with its real coasts, as a ball. `at(place, up)` is a point on it, `turnTo(place, angle)` the turn that brings it to the front. */
    m.earth = (o = {}) => {
      const { r = 1, sea = '#7fa3a0', land = '#e7d9b4', coast = '#7a6242' } = o
      const X = (lon, w) => ((lon + 180) / 360) * w; const Z = (lat, h) => ((90 - lat) / 180) * h
      const outline = (g, l, w, h) => { for (const by of [-w, 0, w]) { g.moveTo(X(l.lon[0], w) + by, Z(l.lat[0], h)); for (let i = 1; i < l.n; i++) g.lineTo(X(l.lon[i], w) + by, Z(l.lat[i], h)); if (l.round) { g.lineTo(X(l.lon[l.n - 1], w) + by, h * 1.1); g.lineTo(X(l.lon[0], w) + by, h * 1.1) } g.closePath() } }
      const ball = m.globe({ name: o.name, x: o.x, y: o.y, z: o.z, turn: o.turn, tip: o.tip, lean: o.lean, in: o.in, r, sharp: o.sharp || 2048, air: o.air, airPower: o.airPower, paint: (g, w, h) => {
        g.fillStyle = sea; g.fillRect(0, 0, w, h); const q = mulberry(3); for (let i = 0; i < 700; i++) { g.fillStyle = q() < 0.5 ? 'rgba(255,255,255,.03)' : 'rgba(30,40,50,.03)'; g.fillRect(q() * w, q() * h, 20 + q() * 120, 1 + q() * 3) }
        const all = RM.atlas.shapes('land').filter((l) => l.reach > 0.004); g.lineJoin = 'round'
        if (!o.plain) for (const [a, b] of [[w / 130, 0.1], [w / 260, 0.16]]) { g.strokeStyle = `rgba(255,255,255,${b})`; g.lineWidth = a; g.beginPath(); for (const l of all) outline(g, l, w, h); g.stroke() }
        g.fillStyle = land; g.beginPath(); for (const l of all) outline(g, l, w, h); g.fill('evenodd'); if (coast !== 'none') { g.strokeStyle = coast; g.lineWidth = w / 1500; g.stroke() }
        g.fillStyle = sea; g.beginPath(); for (const l of RM.atlas.shapes('lakes').filter((l) => l.reach > 0.006)) outline(g, l, w, h); g.fill()
        if (o.over) o.over(g, w, h, (place) => { const [a, b] = RM.atlas.find(place); return [X(b, w), Z(a, h)] })
      } })
      const at = (place, up = 0) => { const [a, b] = RM.atlas.find(place); const [t, e] = [(b / 360 + 0.5) * Math.PI * 2, a * RAD]; return [Math.cos(e) * Math.sin(t), Math.sin(e), Math.cos(e) * Math.cos(t)].map((v) => v * (r + up)) }
      const out = Object.assign(ball, { at, km: RM.atlas.km, turnTo: (place, angle = 0) => angle - (RM.atlas.find(place)[1] / 360 + 0.5) * 360,
        /** Puts something onto the ground of a place, upright there. */
        put: (thing, place, up = 0) => { const p = at(place, up); Object.assign(thing, { x: p[0], y: p[1], z: p[2], in: ball }); const l = long(p); thing.tip = Math.acos(p[1] / l) / RAD; thing.turn = Math.atan2(p[0], p[2]) / RAD; return thing },
        /** A thread from place to place that rises over the ground and grows. */
        thread: ({ places, times, at: from = 0, dur = 2, color = '#b8402c', width = 0.012, high = 0.12 }) => {
          const legs = places.length - 1; const pts = []; const each = 26
          for (let i = 0; i < legs; i++) { const [a, b] = [at(places[i]), at(places[i + 1])].map((p) => p.map((v) => v / r)); const w = Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1)); for (let k = i ? 1 : 0; k <= each; k++) { const f = k / each; const s = Math.sin(w) || 1; const u = r * (1 + 0.006 + high * Math.min(1, w) * Math.sin(Math.PI * f)); pts.push([0, 1, 2].map((j) => +(((Math.sin((1 - f) * w) * a[j] + Math.sin(f * w) * b[j]) / s) * u).toFixed(4))) } }
          const bits = pts.slice(1).map((p, i) => m.tube({ in: ball, points: [pts[i], p], r: width, bend: false, sides: 8, color, stuff: 'cloth' })); const st = { p: 0 }
          const T = times || places.map((_, i) => from + (dur * i) / legs); for (let i = 0; i < legs; i++) tl.fromTo(st, { p: i * each }, { p: (i + 1) * each, duration: T[i + 1] - T[i], ease: 'sine.inOut' }, T[i])
          m.each(() => bits.forEach((b, i) => (b.show = i + 0.5 <= st.p ? 1 : 0)))
          return { state: st, end: T[legs], at: () => { const i = clamp(Math.floor(st.p), 0, pts.length - 2); return mix3(pts[i], pts[i + 1], clamp(st.p - i)) } }
        } })
      return out
    }
    /** Real coasts, raised out of the sea. The height is only there to tell land from water: it says nothing about mountains. */
    m.relief = (o) => {
      const { w = 6, d = 8, high = 0.16, sea = '#3f7f8f', shallow = '#7fc0b8', land = '#8fae62', cliff = '#d9c79a', points = 190 } = o
      const [fw, fh] = [1000, Math.round((1000 * d) / w)]; const hide = RM.svg('svg', { viewBox: `0 0 ${fw} ${fh}`, width: 0, height: 0, style: 'position:absolute;opacity:0' }, ctx.$('.frame'))
      const map = ctx.atlas(hide, { show: o.show, across: o.across, as: 'plain', sea: '#000', land: '#fff', coast: '#fff', detail: 2, frame: [0, 0, fw, fh], box: o.box || [fw * 0.2, fh * 0.2, fw * 0.8, fh * 0.8] })
      const lines = (k) => Array.from(hide.querySelectorAll(`[data-part="${k}"] path`)).map((e) => new Path2D(e.getAttribute('d'))); const L = { land: lines('land'), lakes: lines('lakes'), coast: lines('coast'), rivers: lines('rivers') }; hide.replaceChildren()
      const [nx, ny] = [260, Math.round((260 * d) / w)]; const c = document.createElement('canvas'); c.width = nx; c.height = ny; const g = c.getContext('2d', { willReadFrequently: true }); g.scale(nx / fw, nx / fw); g.fillStyle = '#fff'; for (const p of L.land) g.fill(p); g.fillStyle = '#000'; for (const p of L.lakes) g.fill(p)
      const px = g.getImageData(0, 0, nx, ny).data; let a = new Float32Array(nx * ny); for (let i = 0; i < a.length; i++) a[i] = px[i * 4] / 255
      for (let k = 0; k < 2; k++) { const b = new Float32Array(a.length); for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { let [s, n] = [0, 0]; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const [u, v] = [x + i, y + j]; if (u < 0 || v < 0 || u >= nx || v >= ny) continue; s += a[v * nx + u]; n++ } b[y * nx + x] = s / n } a = b }
      const h = (x, z) => { const [u, v] = [clamp(x / w + 0.5) * (nx - 1), clamp(z / d + 0.5) * (ny - 1)]; const [i, j] = [Math.min(nx - 2, Math.floor(u)), Math.min(ny - 2, Math.floor(v))]; const [p, q] = [u - i, v - j]; return lerp(lerp(a[j * nx + i], a[j * nx + i + 1], p), lerp(a[(j + 1) * nx + i], a[(j + 1) * nx + i + 1], p), q) }
      const rise = (x, z) => smooth(clamp((h(x, z) - 0.3) / 0.4)) * high * (1 + 0.1 * Math.sin(x * 5.1) * Math.cos(z * 4.3)) - 0.03
      const n = grp(o)
      m.land({ in: n, w, d, points, height: rise, stuff: 'grass', rough: 1, wide: false, sharp: o.sharp || 1.5, paint: (g2, W, H) => { const k = W / fw; g2.fillStyle = sea; g2.fillRect(0, 0, W, H); g2.scale(k, k); g2.lineJoin = 'round'; for (const [q, al] of [[70, 0.16], [44, 0.24], [22, 0.4]]) { g2.globalAlpha = al; g2.strokeStyle = shallow; g2.lineWidth = q; for (const p of L.coast) g2.stroke(p) } g2.globalAlpha = 1; g2.fillStyle = land; for (const p of L.land) g2.fill(p); g2.strokeStyle = cliff; g2.lineWidth = 11; for (const p of L.coast) g2.stroke(p); g2.strokeStyle = shallow; g2.lineWidth = 2.5; for (const p of L.rivers) g2.stroke(p); g2.fillStyle = shallow; for (const p of L.lakes) g2.fill(p); const r = mulberry(4); g2.save(); const all = new Path2D(); for (const p of L.land) all.addPath(p); g2.clip(all); for (let i = 0; i < 500; i++) { g2.fillStyle = r() < 0.5 ? 'rgba(255,240,180,.10)' : 'rgba(30,70,40,.10)'; g2.beginPath(); g2.ellipse(r() * fw, r() * fh, 8 + r() * 34, 5 + r() * 16, r() * 3, 0, 7); g2.fill() } g2.restore(); if (o.over) o.over(g2, map) } })
      m.box({ in: n, w: w * 0.999, h: 0.02, d: d * 0.999, y: -0.02, color: sea, clear: 0.42, rough: 0.12, stuff: 'plain', shadow: false, round: 0, wide: true })
      const spot = (place) => { const [x, y] = map.at(place); const [u, v] = [(x / fw - 0.5) * w, (y / fh - 0.5) * d]; return [u, Math.max(0.002, rise(u, v)), v] }
      return Object.assign(n, { map, km: map.km, at: spot, height: rise, size: (km) => (map.px(km) / fw) * w, put: (thing, place, up = 0) => { const p = spot(place); Object.assign(thing, { x: p[0], y: p[1] + up, z: p[2], in: n }); return thing } })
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
    m.air = (o = {}) => { const { n: many = 120, w = 8, h = 5, d = 8, size = 0.018, fall = 0.8, drift = 0.3, color = '#ffffff', glow = 0.2, ball = 0, stir = null, sides = 8 } = o; const l = []; const r = mulberry(hash(`${ctx.id}air${many}`)); for (let i = 0; i < many; i++) l.push({ n: m.ball({ r: size * (0.6 + r() * 0.8), color, glow, shadow: false, sides, in: o.in }), a: r(), b: r(), c: r(), p: r() * 6.28 }); m.each((t) => { for (const q of l) { const y = (((q.b * h - t * fall * (0.7 + q.a * 0.6)) % h) + h) % h; q.n.x = (o.x || 0) + (q.a - 0.5) * w + Math.sin(t * 0.8 + q.p) * drift; q.n.y = (o.y || 0) + y; q.n.z = (o.z || 0) + (q.c - 0.5) * d + Math.cos(t * 0.6 + q.p) * drift; if (ball) { const s = stir ? stir.v : 1; const a = q.p + t * (0.5 + q.a) * s * 2.2; const u = ball * 0.9 * Math.cbrt(q.c); const fy = (((q.b * 2 - 1) - t * fall * (0.5 + q.a * 0.5)) % 2 + 4) % 2 - 1; const w1 = Math.sqrt(Math.max(0, 1 - fy * fy)); q.n.x = (o.x || 0) + Math.cos(a) * w1 * u; q.n.z = (o.z || 0) + Math.sin(a) * w1 * u; q.n.y = (o.y || 0) + fy * ball * 0.9; q.n.show = q.n.y - (o.y || 0) > -ball * 0.52 ? 1 : 0 } } }); return l }
    /** A cone of lit air under a lamp or in front of a window. */
    m.beam = (o = {}) => { const { r = 0.2, r2 = 1.1, h = 2, color = '#ffd9a0', power = 0.35, clear = 0.05 } = o; const n = grp(o); for (let i = 0; i < 5; i++) { const k = 0.4 + i * 0.15; m.turned({ profile: [[r2 * k, 0], [r * k, h]], y: -h, color, glow: power, clear, rough: 1, shadow: false, in: n }) } return n }
    m.lerp = lerp; m.smooth = smooth
  })
  RM.model = Object.assign(RM.model || {}, { poses: Object.keys(POSES) })
})()
