/*
 * Frame Studio sound. Runs the two scripts that belong to one film: music.js writes notes for a small band, sounds.js builds every
 * noise for the moment it is heard. The notes go to the engine, which plays them on sampled instruments. The noises are made here,
 * from real recordings and from shaped layers. Nothing depends on a clock or on chance, so the same script always sounds the same.
 */
;(function () {
  'use strict'
  const FILM = window.RM_FILM
  const SR = 48000
  const errors = []
  const fail = (e) => errors.push({ message: String((e && e.message) || e) + (e && e.stack ? ` ${e.stack.split('\n').filter((l) => /music|sounds/.test(l)).slice(0, 2).join(' ')}` : '') })
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
  const chance = (seed) => { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
  const plain = (w) => String(w).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

  // ---- the film, as both scripts see it --------------------------------------------------
  const scenes = FILM.scenes.map((s) => Object.assign({}, s, { end: s.at + s.D }))
  // The film may have been cut since the script was written. A scene can be several scenes now, and one can lie in the bin.
  const away = FILM.away || []
  const pieces = (id, l = scenes) => l.filter((s) => s.id === id || s.of === id)
  let gone = 0
  /** Something that is asked for and has no moment in the film any more. A time that is no time, so nothing is heard there. */
  const nowhere = () => { gone++; return NaN }
  const sceneOf = (id) => {
    const l = pieces(id)
    if (!l.length) {
      if (FILM.loose || pieces(id, away).length) return { id, name: '', at: nowhere(), D: NaN, end: NaN, said: [], hits: [] }
      throw new Error(`There is no scene called ${id}`)
    }
    if (l.length === 1) return l[0]
    // Pieces that still follow each other are the scene that the script knew.
    const last = l.reduce((a, s) => (Math.abs(s.at - a.end) < 0.01 ? s : a))
    const from = (k) => l.flatMap((s) => s[k].map(([w, t]) => [w, s.at + t - l[0].at]))
    return Object.assign({}, l[0], { end: last.end, D: last.end - l[0].at, said: from('said'), hits: from('hits') })
  }
  const find = (want, l, nth) => {
    const all = l.flatMap((s) => s.said.map(([w, t]) => [plain(w), s.at + t]))
    let left = nth
    for (let i = 0; want.length && i + want.length <= all.length; i++) if (want.every((w, k) => all[i + k][0] === w) && --left < 1) return all[i]
    return null
  }
  function said(words, { scene, nth = 1, or } = {}) {
    const want = String(words).split(/\s+/).map(plain).filter(Boolean)
    const at = find(want, scene ? pieces(scene) : scenes, nth)
    if (at) return at[1]
    if (or != null) return or
    if (FILM.loose || find(want, scene ? pieces(scene, away) : away, 1)) return nowhere()
    throw new Error(`The voice never says “${words}”${scene ? ` in ${scene}` : ''}`)
  }
  function hit(scene, name) {
    const s = sceneOf(scene)
    const h = s.hits.find(([n]) => n === name)
    if (h) return s.at + h[1]
    if (FILM.loose || pieces(scene, away).some((a) => a.hits.some(([n]) => n === name))) return nowhere()
    throw new Error(`${scene} has no moment called “${name}”. It has: ${s.hits.map(([n]) => n).join(', ') || 'none'}`)
  }
  /** Whether something is left out because its moment is gone. Without that, a time that is no time is a mistake in the script. */
  const lost = []
  const drop = (name) => { if (name && !lost.includes(name)) lost.push(name); return true }
  const skip = (at, name) => ((gone && !Number.isFinite(at)) || (FILM.loose && !(at >= -0.05 && at <= FILM.seconds)) ? drop(name) : false)
  const shared = { seconds: FILM.seconds, scenes, scene: sceneOf, said, hit, chance }

  // ---- music ------------------------------------------------------------------------------
  const NAMES = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 }
  const DRUMS = { kick: 36, stick: 37, snare: 38, tap: 38, slap: 39, sweep: 40, 'tom-low': 41, hat: 42, 'tom-mid': 45, pedal: 44, 'hat-open': 46, 'tom-high': 48, crash: 49, ride: 51, bell: 53, tambourine: 54, cowbell: 56, bongo: 60, conga: 63, shaker: 70, claves: 75, 'block-high': 76, 'block-low': 77, triangle: 81 }
  const key = (k, who) => {
    if (typeof k === 'number') return k
    if (DRUMS[k] != null) return DRUMS[k]
    const m = /^([A-G][#b]?)(-?\d)$/.exec(k)
    if (!m) throw new Error(`“${k}” is not a note${who ? ` for ${who}` : ''}. Write C4, F#3, Bb2, or a drum: ${Object.keys(DRUMS).join(', ')}`)
    return NAMES[m[1]] + 12 * (Number(m[2]) + 1)
  }
  const notes = []
  let players = {}
  let tape = 'warm'
  let title = ''
  function musicKit() {
    const r = chance(71)
    const bell = () => (r() + r() + r() - 1.5) / 0.5
    const kit = {
      ...shared,
      /** Who plays: { bass: 'upright-bass', horn: { play: 'muted-trumpet', level: 2, pan: 0.2 } } */
      band(who) { for (const [k, v] of Object.entries(who)) { const p = typeof v === 'string' ? { play: v } : v; if (!FILM.players.includes(p.play)) throw new Error(`Nobody here plays “${p.play}”. Players: ${FILM.players.join(', ')}`); players[k] = { play: p.play, level: p.level || 0, pan: p.pan == null ? null : p.pan } } return kit },
      sound: (kind) => { if (!['warm', 'old', 'clean', 'far'].includes(kind)) throw new Error('sound is warm, old, clean or far'); tape = kind; return kit },
      title: (t) => { title = String(t).slice(0, 70); return kit },
      /** One note. loose is how far a human hand may be off, in seconds. Use 0.002 where it must hit a cut or a word. */
      note(who, at, len, k, vel = 80, loose = 0.007) {
        if (!players[who]) throw new Error(`“${who}” is not in the band`)
        if (skip(at) || (gone && !Number.isFinite(len))) return kit
        if (![at, len, vel].every(Number.isFinite)) throw new Error(`A note of ${who} has no time or length`)
        if (at > FILM.seconds + 0.01 || at < -0.05) throw new Error(`${who} plays at ${at.toFixed(2)} s, and the film lasts ${FILM.seconds} s`)
        notes.push([who, +Math.max(0, at + bell() * loose).toFixed(4), +clamp(len, 0.03, 30).toFixed(3), key(k, who), Math.round(clamp(vel + bell() * 4, 12, 124))])
        return kit
      },
      chord(who, at, len, ks, vel = 60, loose = 0.007) { ks.forEach((k) => kit.note(who, at, len, k, vel, loose)); return kit },
      /** A melody in beats: [[beat, length, note, velocity?], …]. swing moves the off-beats: 0.5 is straight, 0.64 is lazy. */
      line(who, at, beat, seq, vel = 76, swing = 0.5) { for (const [b, l, k, v] of seq) { const i = Math.floor(b); const f = b - i; kit.note(who, at + (i + (Math.abs(f - 0.5) < 1e-6 ? swing : f)) * beat, l * beat, k, v == null ? vel : v) } return kit },
      /** One note a beat, null rests. */
      walk(who, at, beat, ks, vel = 84) { ks.forEach((k, i) => k != null && kit.note(who, at + i * beat, beat * 0.92, k, vel + (i % 2 ? -2 : 6))); return kit },
      /** Even strokes from one moment to another that grow or fade. */
      pulse(who, from, to, step, ks, v0 = 50, v1 = 80) { const n = Math.max(1, Math.round((to - from) / step)); for (let i = 0; i < n; i++) kit.note(who, from + i * step, step * 0.55, ks[i % ks.length], v0 + ((v1 - v0) * i) / Math.max(1, n - 1) + (i % 4 ? 0 : 6)); return kit },
      /** Notes run after each other: a harp, a falling vibraphone. */
      run(who, at, step, ks, vel = 60, len = 1.2) { ks.forEach((k, i) => kit.note(who, at + i * step, len, k, vel, 0.002)); return kit }
    }
    return kit
  }
  /** What makes music sound like a machine, in words Claude can act on. */
  function judge() {
    const out = []
    if (!notes.length) return ['The band plays no note']
    const sorted = [...notes].sort((a, b) => a[1] - b[1])
    const cuts = scenes.slice(1).map((s) => s.at)
    const near = cuts.filter((c) => sorted.some((n) => Math.abs(n[1] - c) < 0.09) || !sorted.some((n) => n[1] < c + 0.4 && n[1] + n[2] > c - 0.2))
    if (cuts.length > 2 && near.length < cuts.length * 0.5) out.push(`Only ${near.length} of ${cuts.length} cuts are met by a note or by silence. Let the music change with the picture`)
    // The same bar over and over: compare what each player does in windows of eight notes.
    let same = 0; let all = 0
    for (const who of Object.keys(players)) {
      const l = sorted.filter((n) => n[0] === who); const seen = new Map()
      for (let i = 0; i + 8 <= l.length; i++) { const w = l.slice(i, i + 8); const k = w.map((n, j) => `${n[3]}:${j ? Math.round((n[1] - w[j - 1][1]) * 12) : 0}`).join(); seen.set(k, (seen.get(k) || 0) + 1) }
      for (const c of seen.values()) { all += c; if (c > 3) same += c }
    }
    if (all > 40 && same / all > 0.35) out.push(`${Math.round((same / all) * 100)}% of the music is the same bar again. Vary it, thin it out, or stop`)
    let end = 0; let rest = 0
    for (const n of sorted) { rest = Math.max(rest, n[1] - end); end = Math.max(end, n[1] + n[2]) }
    rest = Math.max(rest, FILM.seconds - end)
    if (FILM.seconds > 20 && rest < 0.5) out.push('The music never stops. Leave at least one real silence, where the story needs it')
    return out
  }

  // ---- noises ------------------------------------------------------------------------------
  const len = (s) => Math.max(1, Math.round(s * SR))
  const make = (s, fn) => { const o = new Float32Array(len(s)); for (let i = 0; i < o.length; i++) o[i] = fn(i / SR, i); return o }
  function pole(x, f, mode, q = 0.707) {
    // One second-order filter.
    const w = (2 * Math.PI * clamp(f, 10, SR * 0.45)) / SR; const c = Math.cos(w); const a = Math.sin(w) / (2 * q)
    const [b0, b1, b2] = mode === 'low' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : mode === 'high' ? [(1 + c) / 2, -(1 + c), (1 + c) / 2] : [a, 0, -a]
    const o = new Float32Array(x.length); let x1 = 0; let x2 = 0; let y1 = 0; let y2 = 0
    for (let i = 0; i < x.length; i++) { const y = (b0 * x[i] + b1 * x1 + b2 * x2 + 2 * c * y1 - (1 - a) * y2) / (1 + a); x2 = x1; x1 = x[i]; y2 = y1; y1 = y; o[i] = y }
    return o
  }
  const low = (x, f) => pole(x, f, 'low'); const high = (x, f) => pole(x, f, 'high'); const band = (x, a, b) => low(high(x, a), b)
  const peak = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-9)
  const gain = (x, g) => x.map((v, i) => v * (typeof g === 'function' ? g(i / SR, i / x.length) : g))
  const mix = (...l) => { const o = new Float32Array(Math.max(...l.map((x) => x.length))); for (const x of l) for (let i = 0; i < x.length; i++) o[i] += x[i]; return o }
  const later = (x, s) => { const o = new Float32Array(x.length + len(s)); o.set(x, len(s)); return o }
  const fade = (x, a = 0.005, b = 0.02) => { const [n, m] = [len(a), len(b)]; return x.map((v, i) => v * Math.min(1, i / n, (x.length - i) / m)) }
  const cut = (x, a, b) => fade(x.slice(len(a), b == null ? x.length : len(b)), 0.002, 0.015)
  /** Slower and lower below 1, quicker and higher above. */
  const pitch = (x, k) => { const o = new Float32Array(Math.floor(x.length / k)); for (let i = 0; i < o.length; i++) { const p = i * k; const j = Math.floor(p); o[i] = x[j] + ((x[j + 1] || 0) - x[j]) * (p - j) } return o }
  /** Goes on as long as it is needed, without a seam. */
  const loop = (x, s) => { const o = new Float32Array(len(s)); const f = Math.min(len(0.6), Math.floor(x.length / 3)); const step = x.length - f; for (let at = 0; at < o.length; at += step) for (let i = 0; i < x.length && at + i < o.length; i++) o[at + i] += x[i] * Math.sqrt(Math.min(1, at ? i / f : 1, (x.length - i) / f)); return o }
  let seed = 1
  const noise = (s, n = seed++) => { const r = chance(n); return make(s, () => r() * 2 - 1) }
  const thump = (from, to, decay) => { let p = 0; return make(decay * 6, (t) => { p += (to + (from - to) * Math.exp(-t / (decay * 0.35))) / SR; return Math.sin(2 * Math.PI * p) * Math.min(1, t / 0.001) * Math.exp(-t / decay) }) }
  /** A struck object: [[frequency, decay, strength], …] and the tick of the contact. */
  const ring = (parts) => { const r = chance(seed++); const ph = parts.map(() => r() * 6.28); return make(Math.max(...parts.map((q) => q[1])) * 6, (t) => parts.reduce((v, [f, d, g], i) => v + g * Math.sin(2 * Math.PI * f * t + ph[i]) * Math.exp(-t / d), 0) * Math.min(1, t / 0.0006)) }
  const tick = (decay = 0.006, a = 1500, b = 7000) => gain(band(noise(decay * 7), a, b), (t) => Math.exp(-t / decay))
  const swish = (s, from, to, top = 0.5) => { const x = noise(s); const o = new Float32Array(x.length); const n = 512; let y1 = 0; let y2 = 0; let x1 = 0; let x2 = 0
    for (let b = 0; b < x.length; b += n) { const f = from * (to / from) ** (b / x.length); const w = (2 * Math.PI * f) / SR; const c = Math.cos(w); const a = Math.sin(w) / 1.6; for (let i = b; i < Math.min(x.length, b + n); i++) { const y = (a * x[i] - a * x2 + 2 * c * y1 - (1 - a) * y2) / (1 + a); x2 = x1; x1 = x[i]; y2 = y1; y1 = y; o[i] = y } }
    return gain(o, (t, u) => (u < top ? (u / top) ** 2 : ((1 - u) / (1 - top)) ** 1.6)) }
  const drops = (s, rate, lo = 900, hi = 5200) => { const r = chance(seed++); const o = new Float32Array(len(s)); for (let k = 0; k < rate * s; k++) { const at = Math.floor(r() * o.length); const f = lo + (hi - lo) * r() ** 2; const d = 0.0016 + 0.003 * r(); const g = r() ** 2; for (let i = 0; i < d * 6 * SR && at + i < o.length; i++) o[at + i] += g * Math.sin((2 * Math.PI * f * i) / SR) * Math.exp(-i / SR / d) } return o }
  const hum = (s, parts, wobble = 0.3) => make(s, (t) => parts.reduce((v, [f, g]) => v + g * Math.sin(2 * Math.PI * f * t + wobble * Math.sin(2 * Math.PI * 0.23 * t + f)), 0))

  // Rooms: the sound of the place, laid over a dry noise.
  const ROOMS = { close: null, room: [0.35, 200, 5000, 0.006, 0.22], cabin: [0.18, 250, 6000, 0.004, 0.25], hall: [1.9, 180, 4200, 0.025, 0.45], street: [0.9, 200, 3500, 0.05, 0.2], cellar: [1.1, 120, 2200, 0.012, 0.5], dream: [2.4, 300, 8000, 0.02, 0.5] }
  function fft(re, im, back) {
    const n = re.length
    for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]] } }
    for (let l = 2; l <= n; l <<= 1) { const a = ((back ? 2 : -2) * Math.PI) / l; const [wr, wi] = [Math.cos(a), Math.sin(a)]; for (let i = 0; i < n; i += l) { let [cr, ci] = [1, 0]; for (let k = 0; k < l / 2; k++) { const p = i + k; const q = p + l / 2; const xr = re[q] * cr - im[q] * ci; const xi = re[q] * ci + im[q] * cr; re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi; [cr, ci] = [cr * wr - ci * wi, cr * wi + ci * wr] } } }
  }
  const walls = {}
  function inRoom(x, name, side) {
    const [s, a, b, wait] = ROOMS[name]
    const h = (walls[name + side] ??= (() => { const y = band(gain(noise(s, side ? 901 : 907), (t) => (t < wait ? 0 : Math.exp((-6.9 * t) / s))), a, b); const e = Math.sqrt(y.reduce((q, v) => q + v * v, 0)); return gain(y, 1 / e) })())
    let n = 1; while (n < x.length + h.length) n <<= 1
    const [ar, ai, br, bi] = [new Float64Array(n), new Float64Array(n), new Float64Array(n), new Float64Array(n)]
    ar.set(x); br.set(h); fft(ar, ai); fft(br, bi)
    for (let i = 0; i < n; i++) { const r = ar[i] * br[i] - ai[i] * bi[i]; ai[i] = ar[i] * bi[i] + ai[i] * br[i]; ar[i] = r }
    fft(ar, ai, true)
    return Float32Array.from({ length: x.length + h.length }, (_, i) => ar[i] / n)
  }
  const takes = new Map()
  const turn = new Map()
  const made = []
  function soundKit() {
    /** A real recording. Without a number, each call brings the next one of its kind, so nothing is heard twice in a row. */
    const take = (id, n) => { const l = takes.get(id); if (!l) throw new Error(`There is no recording called “${id}”. Write its name directly in take('…'). See reference/takes.json`); const i = n == null ? (turn.get(id) || 0) : n - 1; turn.set(id, i + 1); return l[i % l.length].slice() }
    const place = (name, at, x, o, bed) => {
      if (skip(at, name)) return
      if (!(x instanceof Float32Array) || !x.length) throw new Error(`“${name}” has no sound in it`)
      if (!Number.isFinite(at)) throw new Error(`“${name}” has no time`)
      if (x.some((v) => !Number.isFinite(v))) throw new Error(`“${name}” is broken: it holds numbers that are not finite`)
      const { db = bed ? -34 : -16, pan = 0, room = bed ? 'close' : 'room', wet } = o || {}
      if (!(room in ROOMS)) throw new Error(`Rooms are ${Object.keys(ROOMS).join(', ')}`)
      if (at < -0.05 || at > FILM.seconds) throw new Error(`“${name}” starts at ${at.toFixed(2)} s, and the film lasts ${FILM.seconds} s`)
      // What counts is the moment it is loud, not the moment the recording starts.
      const top = peak(x); let on = 0
      if (!bed && !(o && o.raw)) while (on < x.length && Math.abs(x[on]) < top * 0.5) on++
      const lead = on / SR; const dry = gain(x, 1 / top); const [l, r] = [Math.cos(((pan + 1) * Math.PI) / 4) * 1.414, Math.sin(((pan + 1) * Math.PI) / 4) * 1.414]
      const w = ROOMS[room]; const k = wet == null ? (w ? w[4] : 0) : wet
      const [a, b] = w && k ? [inRoom(dry, room, 0), inRoom(dry, room, 1)] : [null, null]
      const n = a ? a.length : dry.length; const out = new Float32Array(n * 2)
      for (let i = 0; i < n; i++) { const v = dry[i] || 0; out[i * 2] = v * l + (a ? a[i] * k : 0); out[i * 2 + 1] = v * r + (b ? b[i] * k : 0) }
      // Nothing useful below 0.1% any more: the tail of a large room can be long.
      let end = n; const loud = peak(out) * 0.001; while (end > 1 && Math.abs(out[end * 2 - 1]) < loud && Math.abs(out[end * 2 - 2]) < loud) end--
      made.push({ name: String(name).slice(0, 70), at: Math.max(0, at - lead), skip: Math.max(0, lead - at), db, bed: !!bed, pcm: out.subarray(0, end * 2) })
    }
    return {
      ...shared, take, mix, later, gain, fade, cut, pitch, loop, low, high, band, noise, thump, ring, tick, swish, drops, hum, wave: make,
      /** A noise with a cause: its loud moment falls on `at`. */
      put: (name, at, x, o) => place(name, at, x, o, false),
      /** Something that lies under a stretch of the film: rain, a hall, an engine. */
      bed: (name, from, to, x, o = {}) => { const s = Math.min(to, FILM.seconds) - Math.max(0, from); if (!(s > 0.2) && (FILM.loose || (gone && Number.isNaN(s)))) return void drop(name); if (!(s > 0.2)) throw new Error(`“${name}” is too short to lie under anything`); place(name, Math.max(0, from), fade(x.length < len(s) ? loop(x, s) : x.slice(0, len(s)), o.in == null ? 0.4 : o.in, o.out == null ? 0.5 : o.out), o, true) }
    }
  }

  // ---- running the script -------------------------------------------------------------------
  const pending = {}
  async function start() {
    const src = document.querySelector('script[data-part]').textContent
    const names = new Set([...src.matchAll(/\btake\(\s*['"`]([a-z-]+)['"`]/g)].map((m) => m[1]))
    const ac = new OfflineAudioContext(1, 1, SR)
    await Promise.all(FILM.takes.filter((f) => names.has(f.id)).map(async (f) => {
      takes.set(f.id, await Promise.all(f.takes.map(async (t) => { const r = await fetch(`assets/takes/${t.id}.mp3`); if (!r.ok) throw new Error(`The recording ${t.id} is missing`); return (await ac.decodeAudioData(await r.arrayBuffer())).getChannelData(0).slice() })))
    }))
    if (FILM.part === 'music') { if (!pending.music) throw new Error('music.js has to call RM.music((m) => { … }) once'); pending.music(musicKit()) } else { if (!pending.sounds) throw new Error('sounds.js has to call RM.sounds((f) => { … }) once'); pending.sounds(soundKit()) }
    if (FILM.loose && FILM.part === 'music' && !notes.length) throw new Error('Nothing of this music has a moment in the film any more')
  }
  const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 32766) s += btoa(String.fromCharCode.apply(null, bytes.subarray(i, i + 32766))); return s }
  window.RM = {
    errors, built: {}, music: (f) => { pending.music = f }, sounds: (f) => { pending.sounds = f },
    /** One noise as 16-bit stereo, in pieces that fit through the door. */
    pcm: (i, from, count) => { const x = made[i].pcm.subarray(from, from + count); const o = new Int16Array(x.length); for (let k = 0; k < x.length; k++) o[k] = Math.round(clamp(x[k], -1.99, 1.99) * 16383); return b64(new Uint8Array(o.buffer)) },
    film: {}
  }
  window.RM.film.ready = new Promise((ok) => addEventListener('DOMContentLoaded', ok)).then(start).catch(fail).then(() => {
    Object.assign(window.RM.built, FILM.part === 'music' ? { notes, players, tape, title, advice: errors.length || FILM.loose ? [] : judge() } : { lost, sounds: made.map((m) => ({ name: m.name, at: +m.at.toFixed(4), skip: +m.skip.toFixed(4), db: m.db, bed: m.bed, samples: m.pcm.length })) })
  })
})()
