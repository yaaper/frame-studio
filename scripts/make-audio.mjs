// Builds the bundled sound library from code, so every file is original to this project.
// Output: resources/sounds/*.mp3 plus library.json with the source and licence of each file.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const SR = 44100
const out = path.resolve('resources/sounds')
fs.mkdirSync(out, { recursive: true })

const rng = (seed) => () => {
  seed |= 0
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const TAU = Math.PI * 2
const buf = (sec) => [new Float32Array(Math.ceil(sec * SR)), new Float32Array(Math.ceil(sec * SR))]
const midi = (n) => 440 * 2 ** ((n - 69) / 12)

/** Two-pole state variable filter over a generator; cutoff may be a function of time. */
function svf(input, cutoff, q = 0.8, mode = 'lp') {
  let low = 0
  let band = 0
  const o = new Float32Array(input.length)
  for (let i = 0; i < input.length; i++) {
    const fc = typeof cutoff === 'function' ? cutoff(i / SR) : cutoff
    const f = 2 * Math.sin((Math.PI * Math.min(fc, SR / 6.5)) / SR)
    low += f * band
    const high = input[i] - low - (1 / q) * band
    band += f * high
    o[i] = mode === 'lp' ? low : mode === 'hp' ? high : band
  }
  return o
}
const noise = (sec, seed) => {
  const r = rng(seed)
  return Float32Array.from({ length: Math.ceil(sec * SR) }, () => r() * 2 - 1)
}
const env = (o, fn) => {
  for (let i = 0; i < o.length; i++) o[i] *= fn(i / SR)
  return o
}
const mix = (dst, src, at = 0, gain = 1, pan = 0) => {
  const s = Math.round(at * SR)
  const l = gain * Math.cos(((pan + 1) * Math.PI) / 4) * 1.414
  const r = gain * Math.sin(((pan + 1) * Math.PI) / 4) * 1.414
  for (let i = 0; i < src.length && s + i < dst[0].length; i++) {
    if (s + i < 0) continue
    dst[0][s + i] += src[i] * l
    dst[1][s + i] += src[i] * r
  }
}

/** Small Schroeder/Freeverb style room. */
function reverb(st, wet = 0.3, size = 0.84, damp = 0.35) {
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617]
  const aps = [556, 441, 341, 225]
  return st.map((ch, c) => {
    const acc = new Float32Array(ch.length)
    for (const base of combs) {
      const d = new Float32Array(base + c * 23)
      let p = 0
      let lp = 0
      for (let i = 0; i < ch.length; i++) {
        const y = d[p]
        lp = y * (1 - damp) + lp * damp
        d[p] = ch[i] * 0.03 + lp * size
        acc[i] += y
        p = (p + 1) % d.length
      }
    }
    for (const base of aps) {
      const d = new Float32Array(base + c * 23)
      let p = 0
      for (let i = 0; i < acc.length; i++) {
        const b = d[p]
        const x = acc[i]
        acc[i] = b - x
        d[p] = x + b * 0.5
        p = (p + 1) % d.length
      }
    }
    return Float32Array.from(ch, (v, i) => v * (1 - wet * 0.4) + acc[i] * wet * 3)
  })
}

/** Soft felt piano: a few decaying partials and a muffled hammer. */
function felt(note, len = 3.2, vel = 1) {
  const f = midi(note)
  const o = new Float32Array(Math.ceil(len * SR))
  const r = rng(note * 97)
  const parts = [1, 2.001, 3.004, 4.01, 5.02]
  const amps = [1, 0.34, 0.16, 0.06, 0.03]
  for (let i = 0; i < o.length; i++) {
    const t = i / SR
    let v = 0
    for (let k = 0; k < parts.length; k++) v += amps[k] * Math.exp(-t * (0.9 + k * 1.1 + f / 900)) * Math.sin(TAU * f * parts[k] * t)
    const a = Math.min(1, t / 0.009)
    const rel = Math.min(1, (len - t) / 0.25)
    o[i] = v * a * rel * vel * 0.34
  }
  const h = svf(Float32Array.from({ length: 1800 }, () => r() * 2 - 1), 900)
  for (let i = 0; i < h.length; i++) o[i] += h[i] * Math.exp(-i / 260) * 0.05 * vel
  return o
}
function pad(note, len, { attack = 1.4, release = 1.8, bright = 700, det = 0.004 } = {}) {
  const f = midi(note)
  const o = new Float32Array(Math.ceil(len * SR))
  for (const [m, a] of [[1 - det, 0.4], [1, 0.45], [1 + det, 0.4], [0.5, 0.25]]) {
    let ph = m * 1.7
    for (let i = 0; i < o.length; i++) {
      ph += (f * m) / SR
      const s = 2 * (ph % 1) - 1
      o[i] += s * a * 0.3
    }
  }
  const y = svf(o, (t) => bright * (0.75 + 0.25 * Math.sin(t * 0.6)), 0.6)
  return env(y, (t) => Math.min(1, t / attack) * Math.min(1, Math.max(0, len - t) / release))
}
const kick = () => {
  const o = new Float32Array(SR * 0.4)
  let ph = 0
  for (let i = 0; i < o.length; i++) {
    const t = i / SR
    ph += (46 + 120 * Math.exp(-t * 34)) / SR
    o[i] = Math.sin(TAU * ph) * Math.exp(-t * 8.5)
  }
  return o
}
const hat = (seed, d = 70) => env(svf(noise(0.12, seed), 7200, 0.7, 'hp'), (t) => Math.exp(-t * d) * 0.3)
const clap = (seed) => env(svf(noise(0.3, seed), 1700, 1.4, 'bp'), (t) => (Math.exp(-t * 18) + (t < 0.03 ? Math.abs(Math.sin(t * 330)) : 0)) * 0.55)
function bass(note, len) {
  const f = midi(note)
  const o = new Float32Array(Math.ceil(len * SR))
  let ph = 0
  for (let i = 0; i < o.length; i++) {
    ph += f / SR
    o[i] = (Math.sin(TAU * ph) + 0.35 * (2 * (ph % 1) - 1)) * 0.5
  }
  return env(svf(o, (t) => 260 + 700 * Math.exp(-t * 9)), (t) => Math.min(1, t / 0.006) * Math.min(1, (len - t) / 0.05))
}

const music = {
  'quiet-rooms': {
    name: 'Quiet rooms', mood: 'Tender, hopeful. Felt piano over a low pad.', bpm: 72,
    make() {
      const beat = 60 / 72
      const st = buf(64 * beat * 1.5 + 4)
      const prog = [[50, 57, 62, 66], [47, 54, 59, 62], [43, 50, 59, 62], [45, 52, 57, 61]]
      const mel = [[0, 74], [1.5, 78], [3, 76], [4, 74], [6, 71], [8, 69], [9.5, 71], [11, 74], [12, 73], [14, 69]]
      for (let bar = 0; bar < 24; bar++) {
        const c = prog[bar % 4]
        const at = bar * 4 * beat
        if (at > st[0].length / SR - 4) break
        mix(st, pad(c[0], 4 * beat + 1.5, { bright: 420 }), at, 0.22, -0.2)
        mix(st, pad(c[2], 4 * beat + 1.5, { bright: 520 }), at, 0.16, 0.25)
        c.forEach((n, i) => mix(st, felt(n + 12, 3, 0.62 - i * 0.05), at + i * beat * 0.5 + (i % 2) * 0.012, 0.55, -0.3 + i * 0.2))
        if (bar % 2 === 1) mix(st, felt(c[3] + 12, 2.6, 0.4), at + 3 * beat, 0.45, 0.3)
      }
      for (let rep = 0; rep < 6; rep++) {
        if (rep === 0) continue
        for (const [b, n] of mel) mix(st, felt(n + (rep === 4 ? 12 : 0), 3.4, rep === 3 ? 0.55 : 0.8), (rep * 16 + b) * beat + 0.01, 0.6, 0.1)
      }
      return reverb(st, 0.34, 0.86)
    }
  },
  'night-platform': {
    name: 'Night platform', mood: 'Uneasy, watchful. Low drone, distant tones, slow heartbeat.', bpm: 60,
    make() {
      const st = buf(80)
      for (let k = 0; k < 9; k++) {
        const r = [38, 38, 36, 41, 38, 34, 36, 38, 38][k]
        mix(st, pad(r, 11, { attack: 3, release: 3.5, bright: 240, det: 0.007 }), k * 9, 0.5, -0.15)
        mix(st, pad(r + 7, 11, { attack: 4, release: 4, bright: 330, det: 0.009 }), k * 9 + 1, 0.2, 0.3)
        mix(st, pad(r + 15, 9, { attack: 4, release: 4, bright: 600 }), k * 9 + 3, 0.08, -0.5)
      }
      const tones = [[4, 81], [11, 77], [19.5, 82], [27, 74], [33.5, 81], [41, 77], [48, 86], [56, 82], [63, 74], [70, 81]]
      for (const [at, n] of tones) mix(st, felt(n, 5, 0.5), at, 0.42, Math.sin(at) * 0.6)
      for (let t = 8; t < 76; t += 2) {
        mix(st, kick(), t, 0.2)
        mix(st, kick(), t + 0.34, 0.12)
      }
      const air = env(svf(noise(80, 5), (t) => 420 + 160 * Math.sin(t * 0.21), 0.9, 'bp'), (t) => 0.16 + 0.07 * Math.sin(t * 0.33))
      mix(st, air, 0, 0.35)
      return reverb(st, 0.46, 0.9, 0.3)
    }
  },
  'on-the-clock': {
    name: 'On the clock', mood: 'Driving, direct. Drums and a stepping bass at 112 BPM.', bpm: 112,
    make() {
      const beat = 60 / 112
      const bars = 30
      const st = buf(bars * 4 * beat + 2)
      const roots = [33, 33, 36, 31]
      for (let bar = 0; bar < bars; bar++) {
        const at = bar * 4 * beat
        const r = roots[Math.floor(bar / 2) % 4]
        const full = bar >= 2
        for (let b = 0; b < 4; b++) {
          mix(st, kick(), at + b * beat, b % 2 === 0 || full ? 0.72 : 0.0)
          if (full && b % 2 === 1) mix(st, clap(bar * 4 + b), at + b * beat, 0.5)
          for (let e = 0; e < 4; e++) if (full || e % 2 === 0) mix(st, hat(bar * 16 + b * 4 + e, e % 2 ? 95 : 60), at + (b + e / 4) * beat, e % 2 ? 0.22 : 0.4, 0.2)
        }
        const steps = [0, 0.75, 1.5, 2, 2.75, 3.5]
        steps.forEach((s, i) => mix(st, bass(r + (i === 3 ? 12 : i === 5 ? 7 : 0), beat * 0.6), at + s * beat, 0.55))
        if (bar >= 4) for (const n of [r + 24, r + 31, r + 36]) mix(st, env(pad(n, beat * 0.45, { attack: 0.01, release: 0.1, bright: 1500 }), (t) => Math.exp(-t * 5)), at + 1.5 * beat, 0.32, n % 2 ? 0.3 : -0.3)
        if (bar >= 8 && bar % 2 === 0) mix(st, pad(r + 36, 8 * beat, { attack: 0.8, release: 1, bright: 800 }), at, 0.09, 0.4)
      }
      return reverb(st, 0.13, 0.72)
    }
  }
}

const sfx = {
  whoosh: ['Whoosh', 0.7, () => env(svf(noise(0.7, 1), (t) => 300 + 3600 * Math.sin(Math.min(1, t / 0.7) * Math.PI) ** 2, 1.2, 'bp'), (t) => Math.sin((t / 0.7) * Math.PI) ** 2 * 1.3)],
  'whoosh-soft': ['Soft whoosh', 1, () => env(svf(noise(1, 2), (t) => 200 + 1200 * Math.sin(t * Math.PI) ** 2, 0.8, 'bp'), (t) => Math.sin(t * Math.PI) ** 2)],
  thud: ['Thud', 0.6, () => { const k = kick(); const n = env(svf(noise(0.4, 3), 420), (t) => Math.exp(-t * 26) * 1.1); return Float32Array.from({ length: SR * 0.6 }, (_, i) => (k[i] ?? 0) + (n[i] ?? 0)) }],
  impact: ['Impact', 1.8, () => { let ph = 0; const n = env(svf(noise(1.8, 4), (t) => 200 + 2600 * Math.exp(-t * 9)), (t) => Math.exp(-t * 4)); return n.map((v, i) => { const t = i / SR; ph += (34 + 70 * Math.exp(-t * 12)) / SR; return v * 0.8 + Math.sin(TAU * ph) * Math.exp(-t * 2.6) }) }],
  tick: ['Clock tick', 0.12, () => env(svf(noise(0.12, 5), 3400, 5, 'bp'), (t) => Math.exp(-t * 85) * 2.4)],
  tock: ['Clock tock', 0.14, () => env(svf(noise(0.14, 6), 2100, 5, 'bp'), (t) => Math.exp(-t * 70) * 2.6)],
  pop: ['Pop', 0.14, () => { let ph = 0; return Float32Array.from({ length: SR * 0.14 }, (_, i) => { const t = i / SR; ph += (300 + 900 * t * 7) / SR; return Math.sin(TAU * ph) * Math.exp(-t * 38) * Math.min(1, t / 0.002) }) }],
  pencil: ['Pencil stroke', 0.6, () => env(svf(noise(0.6, 7), 4300, 0.9, 'bp'), (t) => Math.sin((t / 0.6) * Math.PI) ** 0.6 * (0.5 + 0.5 * Math.sin(t * 95) ** 2) * 0.55)],
  paper: ['Paper turn', 0.55, () => { const r = rng(8); let g = 0; return env(svf(noise(0.55, 9), 3000, 0.6, 'hp'), (t) => { if (r() < 0.004) g = r(); g *= 0.9992; return (g * 0.9 + 0.12) * Math.sin((t / 0.55) * Math.PI) }) }],
  step: ['Footstep', 0.22, () => env(svf(noise(0.22, 10), 620), (t) => (Math.exp(-t * 42) + 0.4 * Math.exp(-Math.abs(t - 0.07) * 70)) * 1.5)],
  'step-stone': ['Footstep on stone', 0.24, () => env(svf(noise(0.24, 11), 1900, 1.4, 'bp'), (t) => (Math.exp(-t * 60) + 0.45 * Math.exp(-Math.abs(t - 0.075) * 90)) * 1.8)],
  door: ['Door closes', 0.9, () => { const k = kick(); const c = env(svf(noise(0.9, 12), 1500, 3, 'bp'), (t) => Math.exp(-Math.abs(t - 0.05) * 60) * 1.4); return Float32Array.from({ length: SR * 0.9 }, (_, i) => c[i] + (i > SR * 0.05 ? (k[i - Math.round(SR * 0.05)] ?? 0) * 0.9 : 0)) }],
  rain: ['Rain', 20, () => { const r = rng(13); const b = svf(noise(20, 14), 5200); const h = svf(noise(20, 15), 1200, 0.7, 'hp'); let d = 0; return b.map((v, i) => { if (r() < 0.0011) d = r(); d *= 0.992; const t = i / SR; return (v * 0.22 + h[i] * (0.1 + d * 0.5)) * Math.min(1, t / 0.6, (20 - t) / 0.6) }) }],
  wind: ['Wind', 20, () => env(svf(noise(20, 16), (t) => 420 + 260 * Math.sin(t * 0.7) + 140 * Math.sin(t * 1.9), 2.2, 'bp'), (t) => (0.5 + 0.3 * Math.sin(t * 0.52)) * Math.min(1, t / 1.2, (20 - t) / 1.2))],
  'train-pass': ['Train arrives', 7, () => { const r = svf(noise(7, 17), (t) => 130 + 260 * Math.exp(-((t - 4) ** 2) / 4)); const s = svf(noise(7, 18), 2600, 6, 'bp'); let c = 0; return r.map((v, i) => { const t = i / SR; const e = Math.exp(-((t - 4) ** 2) / 5); const ph = (t * 3.2) % 1; if (ph < 0.02 || (ph > 0.16 && ph < 0.18)) c = 1; c *= 0.9985; return v * e * 2 + s[i] * e * c * 0.5 + (t > 4.6 ? s[i] * 0.35 * Math.exp(-((t - 5.6) ** 2) * 2) : 0) }) }],
  'train-horn': ['Distant horn', 3, () => { const f = [311, 370, 466]; const o = Float32Array.from({ length: SR * 3 }, (_, i) => { const t = i / SR; return f.reduce((s, x) => s + Math.sin(TAU * x * t + 1.4 * Math.sin(TAU * x * t)), 0) * 0.16 * Math.min(1, t / 0.25) * Math.min(1, Math.max(0, 2.3 - t) / 0.9) }); return svf(o, 900) }],
  riser: ['Riser', 2.2, () => env(svf(noise(2.2, 19), (t) => 220 + 5200 * (t / 2.2) ** 3, 1.6, 'bp'), (t) => (t / 2.2) ** 2.4 * Math.min(1, (2.2 - t) / 0.03) * 1.2)],
  lamp: ['Lamp switch', 0.2, () => env(svf(noise(0.2, 20), 2600, 3, 'bp'), (t) => (Math.exp(-t * 120) + 0.6 * Math.exp(-Math.abs(t - 0.05) * 160)) * 2)],
  heartbeat: ['Heartbeat', 1, () => { const k = kick(); return Float32Array.from({ length: SR }, (_, i) => (k[i] ?? 0) * 0.9 + (k[i - Math.round(SR * 0.26)] ?? 0) * 0.6) }]
}

function write(id, st, peakDb, kbps) {
  let peak = 0
  for (const c of st) for (const v of c) peak = Math.max(peak, Math.abs(v))
  const g = 10 ** (peakDb / 20) / (peak || 1)
  const n = st[0].length
  const pcm = Buffer.alloc(n * 4)
  for (let i = 0; i < n; i++) {
    pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(st[0][i] * g * 32767))), i * 4)
    pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(st[1][i] * g * 32767))), i * 4 + 2)
  }
  const file = path.join(out, `${id}.mp3`)
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 's16le', '-ar', String(SR), '-ac', '2', '-i', '-', '-b:a', `${kbps}k`, file], { input: pcm, maxBuffer: 1 << 28 })
  if (r.status !== 0) throw new Error(r.stderr.toString())
  return n / SR
}

const licence = 'Made for Frame Studio. Free to use in anything you make with it.'
const lib = []
for (const [id, m] of Object.entries(music)) {
  const st = m.make()
  const n = st[0].length
  for (const c of st) for (let i = 0; i < n; i++) c[i] *= Math.min(1, i / (SR * 0.02), (n - i) / (SR * 2.5))
  const duration = write(id, st, -2, 160)
  lib.push({ id, kind: 'music', name: m.name, note: m.mood, bpm: m.bpm, file: `${id}.mp3`, duration: +duration.toFixed(2), source: licence })
}
for (const [id, [name, , make]] of Object.entries(sfx)) {
  const mono = make()
  const duration = write(id, [mono, mono], -3, 128)
  lib.push({ id, kind: 'sfx', name, file: `${id}.mp3`, duration: +duration.toFixed(2), source: licence })
}
fs.writeFileSync(path.join(out, 'library.json'), JSON.stringify(lib, null, 2))
console.log(lib.map((l) => `${l.kind.padEnd(5)} ${l.id.padEnd(16)} ${l.duration}s`).join('\n'))
