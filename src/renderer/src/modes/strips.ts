import type { Scene } from '../../../shared/model'
import { calm } from '../lib/place'
import { stillUrl } from '../ui/frame'

/**
 * Strips of film that hang from a rail, drawn on one canvas. They have weight: they swing when they are touched, carried or cut.
 * When nothing moves any more nothing is drawn any more, so a room that rests costs nothing.
 */
const PIECE = 13
const PULL = 2300
/** The height the clips hang at, below the rail. */
export const RAIL = 38
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
interface Knot { x: number; y: number; ox: number; oy: number }
/** One hanging strip: points at fixed distances, pulled by their weight. The first one is held. */
class Rope {
  p: Knot[] = []
  seg: number
  private vx = 0
  private vy = 0
  constructor(public ax: number, public ay: number, len: number, from: Knot[] = []) {
    const n = Math.max(3, Math.round(len / PIECE) + 1)
    this.seg = len / (n - 1)
    const last = from[from.length - 1]
    for (let i = 0; i < n; i++) this.p.push(from[i] ? { ...from[i] } : last ? { x: last.x, y: last.y + (i - from.length + 1) * this.seg, ox: last.x, oy: last.y + (i - from.length + 1) * this.seg } : { x: ax, y: ay + i * this.seg, ox: ax, oy: ay + i * this.seg })
  }
  /** Straight down, at once. */
  rest(x: number, y: number) { this.ax = x; this.ay = y; this.vx = this.vy = 0; this.p.forEach((q, i) => { q.x = q.ox = x; q.y = q.oy = y + i * this.seg }) }
  /** One sixtieth of a second. Says how far anything moved. */
  step(tx: number, ty: number, held: boolean): number {
    const dt = 1 / 60
    const k = held ? 420 : 130
    const d = held ? 34 : 19
    const { p, seg } = this
    this.vx += ((tx - this.ax) * k - this.vx * d) * dt
    this.vy += ((ty - this.ay) * k - this.vy * d) * dt
    // Most of the way the whole strip is carried along. The rest is what makes it swing.
    const carry = held ? 0.55 : 0.8
    const [dx, dy] = [this.vx * dt, this.vy * dt]
    this.ax += dx
    this.ay += dy
    for (const q of p) { q.x += dx * carry; q.ox += dx * carry; q.y += dy * carry; q.oy += dy * carry }
    for (let i = 1; i < p.length; i++) { const q = p[i]; const drag = Math.abs(q.x - this.ax) < 2 ? 0.92 : 0.966; const vx = (q.x - q.ox) * drag; const vy = (q.y - q.oy) * drag; q.ox = q.x; q.oy = q.y; q.x += vx; q.y += vy + PULL * dt * dt }
    // Every point goes back to its distance from its neighbours, near ones for the length and far ones so the film stays stiff.
    for (let r = 0; r < 12; r++) {
      p[0].x = this.ax; p[0].y = this.ay
      for (const g of r % 2 ? [1, 2, 5] : [1, 3, 8]) for (let i = g; i < p.length; i++) {
        const a = p[i - g]; const b = p[i]
        const dx = b.x - a.x; const dy = b.y - a.y
        const l = Math.hypot(dx, dy) || 1
        const e = ((l - seg * g) / l) * (g > 1 ? 0.85 : 1)
        if (i === g) { b.x -= dx * e; b.y -= dy * e } else { a.x += (dx * e) / 2; a.y += (dy * e) / 2; b.x -= (dx * e) / 2; b.y -= (dy * e) / 2 }
      }
    }
    p[0].x = this.ax; p[0].y = this.ay
    let most = Math.abs(this.vx) * dt + Math.abs(this.vy) * dt
    for (let i = 1; i < p.length; i++) most = Math.max(most, Math.abs(p[i].x - p[i].ox))
    return most
  }
  /** A hand that brushes past. */
  brush(x: number, y: number, vx: number, reach: number) { for (const q of this.p) { const d = Math.hypot(q.x - x, q.y - y); if (d < reach) q.ox -= clamp(vx, -26, 26) * 0.16 * (1 - d / reach) } }
  /** How far along the strip a point lies, when it lies on it. */
  hit(x: number, y: number, wide: number): number | null {
    let best: { d: number; k: number } | null = null
    for (let i = 1; i < this.p.length; i++) { const a = this.p[i - 1]; const b = this.p[i]; const dx = b.x - a.x; const dy = b.y - a.y; const k = clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1); const d = Math.hypot(x - a.x - dx * k, y - a.y - dy * k); if (d < wide / 2 + 3 && (!best || d < best.d)) best = { d, k: (i - 1 + k) / (this.p.length - 1) } }
    return best && best.k
  }
  at(k: number) { const q = clamp(k, 0, 0.9999) * (this.p.length - 1); const i = Math.floor(q); const a = this.p[i]; const b = this.p[i + 1]; return { x: a.x + (b.x - a.x) * (q - i), y: a.y + (b.y - a.y) * (q - i), turn: -Math.atan2(b.x - a.x, b.y - a.y) } }
  /** Straight down from its place, and not moving any more. */
  hangs(x: number, y: number) { return Math.abs(this.ax - x) < 0.25 && Math.abs(this.ay - y) < 0.25 && Math.abs(this.vx) + Math.abs(this.vy) < 2 && this.p.every((q) => Math.abs(q.x - x) < 0.3 && Math.abs(q.x - q.ox) < 0.03) }
  get straight() { const x = this.p[0].x; return this.p.every((q) => Math.abs(q.x - x) < 0.35) }
}

/** Saved frames of scenes on their way to a strip. They are unpacked aside, so the window never stands still for them. One that is still being saved is asked for again. */
const coming = new Map<string, { img: HTMLImageElement; ok: boolean; done: Set<() => void> }>()
function picture(url: string, done: () => void): HTMLImageElement | null {
  const had = coming.get(url)
  if (had) { had.done.add(done); return had.ok ? had.img : null }
  const it = { img: new Image(), ok: false, done: new Set([done]) }
  let tries = 0
  const there = () => { it.ok = true; it.done.forEach((f) => f()); it.done.clear() }
  it.img.onload = () => void it.img.decode().then(there, there)
  it.img.onerror = () => { if (tries++ < 8) setTimeout(() => { it.img.src = `${url}?again=${tries}` }, 1400); else coming.delete(url) }
  it.img.src = url
  coming.set(url, it)
  return null
}

export interface Hung { s: Scene; n: number }
/** A strip as it lies flat, and the frames that it still waits for. */
interface Art { key: string; c: HTMLCanvasElement; open: { url: string; y: number; part: number }[] }
/** Strips that were put together once. A room that is entered again has them at once. */
const kept = new Map<string, Art>()
interface Strip { rope: Rope; s: Scene; n: number; len: number; art?: Art }
export interface Colors { film: string; tape: string; ink: string; clip: string; metal: string; hole: string; cut: string; tall: string }
export class Rack {
  private strips = new Map<string, Strip>()
  private g: CanvasRenderingContext2D
  private slots = new Map<string, number>()
  private hung: Hung[] = []
  private film = { id: '', ratio: 1 }
  private frame = 0
  private quiet = 0
  private w = 0
  private h = 0
  private dpr = 1
  /** Pixels for each second of film, and how wide a strip is. */
  private k = 40
  private wide = 60
  private gap = 80
  private begin = 0
  /** How far the room was scrolled. */
  shift = 0
  total = 0
  /** The strip in the hand, and the place it would go to. */
  held: { id: string; x: number; y: number; to: number } | null = null
  hover: { id: string; k: number } | null = null
  cutting = false
  sel: string | null = null
  /** The strip the keyboard stands on. */
  focus: string | null = null
  /** The picture of the film glides here while the room opens. The strips get their frames when it has arrived. */
  private open = calm()
  private opens = 0
  /** Until when this round may go on putting frames on strips, and whether some are left for the next one. */
  private until = 0
  private more = false
  constructor(private canvas: HTMLCanvasElement, private colors: Colors, private moved: () => void) { this.g = canvas.getContext('2d')!; if (!this.open) this.opens = window.setTimeout(() => { this.open = true; this.wake() }, 340) }

  resize(w: number, h: number) {
    if (w === this.w && h === this.h) return
    this.w = w; this.h = h; this.dpr = Math.min(2, devicePixelRatio || 1)
    this.canvas.width = Math.round(w * this.dpr); this.canvas.height = Math.round(h * this.dpr)
    this.arrange(true)
  }
  /** Hangs up the scenes of the chapter that is open. sides is the room that rolled-up chapters need left and right. */
  hang(film: { id: string; ratio: number }, hung: Hung[], sides: [number, number], colors: Colors) {
    const other = this.film.id !== film.id || !this.hung.some((x) => hung.some((y) => y.s.id === x.s.id))
    if (other) this.strips.clear()
    this.film = film; this.hung = hung; this.sides = sides
    if (JSON.stringify(colors) !== JSON.stringify(this.colors)) { this.colors = colors; for (const t of this.strips.values()) t.art = undefined }
    // A room that is entered hangs still already. Only what comes in later is carried in.
    this.arrange(other)
  }
  private sides: [number, number] = [0, 0]
  /** Works out where every strip hangs, how wide it is and how long. */
  arrange(still = false) {
    if (!this.w || !this.h) return
    const tall = this.film.ratio < 1.15
    const n = this.hung.length
    const room = this.w - 36 - this.sides[0] - this.sides[1]
    const big = tall ? 66 : clamp(this.h * 0.31, 92, 128)
    const gap = clamp(room / Math.max(1, n), tall ? 50 : 62, big + 34)
    this.gap = gap
    this.wide = Math.floor(clamp(gap - 12, 38, big))
    // The longest strip reaches almost to the floor. A single long scene must not make all the others tiny.
    const longest = Math.max(tall ? 4.6 : 6, ...this.hung.map((x) => x.s.duration))
    this.k = (this.h - RAIL - 34) / longest
    this.begin = this.sides[0] + 18 + Math.max(0, (room - gap * n) / 2)
    this.total = this.sides[0] + this.sides[1] + 36 + gap * n
    const others = this.hung.filter((x) => x.s.id !== this.held?.id)
    const list: (Hung | null)[] = this.held ? [...others.slice(0, this.held.to), null, ...others.slice(this.held.to)] : others
    this.slots.clear()
    list.forEach((x, i) => { if (x) this.slots.set(x.s.id, this.begin + gap * (i + 0.5)) })
    const here = new Set(this.hung.map((x) => x.s.id))
    for (const id of this.strips.keys()) if (!here.has(id)) this.strips.delete(id)
    let before: { t: Strip; was: number } | null = null
    for (const { s, n: number } of this.hung) {
      if (!s.rev) { this.strips.delete(s.id); before = null; continue }
      const len = Math.max(40, s.duration * this.k)
      const x = this.slots.get(s.id) ?? this.held?.x ?? 0
      const t = this.strips.get(s.id)
      const was = t?.len ?? len
      if (!t) {
        const rope = new Rope(x, RAIL, len)
        // The lower half of a strip that was cut falls from where it hung. Any other new strip is carried in from above.
        if (!calm() && !still) { const [dx, dy] = before && before.was > before.t.len + 4 ? [before.t.rope.p[0].x - x, before.t.len + 12] : [(number % 2 ? 1 : -1) * 34, -70]; rope.ax = x + dx; rope.ay = RAIL + dy; for (const q of rope.p) { q.x += dx; q.ox = q.x; q.y += dy; q.oy = q.y } }
        this.strips.set(s.id, { rope, s, n: number, len })
      } else {
        if (Math.abs(t.len - len) > 0.5) { const old = t.rope; t.rope = new Rope(old.ax, old.ay, len, old.p.slice(0, Math.max(2, Math.round(len / PIECE)))); t.len = len }
        t.s = s; t.n = number
      }
      before = { t: this.strips.get(s.id)!, was }
    }
    if (still || calm()) for (const [id, t] of this.strips) if (this.held?.id !== id) t.rope.rest(this.slots.get(id) ?? t.rope.ax, RAIL)
    this.wake()
  }
  /** Which place among the others a strip at x would take. */
  slotAt(x: number) { return clamp(Math.round((x - this.begin) / this.gap - 0.5), 0, Math.max(0, this.hung.length - 1)) }
  find(x: number, y: number): { id: string; k: number } | null {
    let best: { id: string; k: number; d: number } | null = null
    for (const [id, t] of this.strips) { const k = t.rope.hit(x, y, this.wide); if (k == null) continue; const d = Math.abs(t.rope.at(k).x - x); if (!best || d < best.d) best = { id, k, d } }
    return best && { id: best.id, k: best.k }
  }
  brush(x: number, y: number, vx: number) { if (calm() || Math.abs(vx) < 0.5) return; for (const t of this.strips.values()) if (Math.abs(t.rope.ax - x) < this.wide) t.rope.brush(x, y, vx, 46); this.wake() }
  /** A place on a strip, for something that is stuck to it. Nothing is stuck over its number. */
  spot(id: string, k: number, below = 0) { const t = this.strips.get(id); return t ? { ...t.rope.at(Math.max(k, Math.min(0.9, below / t.len))), wide: this.wide } : null }
  /** How long a strip hangs, in pixels. */
  length(id: string) { return this.strips.get(id)?.len ?? 0 }
  slot(id: string) { return this.slots.get(id) ?? null }
  get width() { return this.wide }

  wake = () => { this.quiet = 0; if (!this.frame) this.frame = requestAnimationFrame(this.tick) }
  stop() { clearTimeout(this.opens); cancelAnimationFrame(this.frame); this.frame = -1 }
  private tick = () => {
    this.frame = 0
    this.until = performance.now() + 5
    this.more = false
    let most = 0
    const less = calm()
    for (const [id, t] of this.strips) {
      const held = this.held?.id === id
      const [x, y] = held ? [this.held!.x, this.held!.y] : [this.slots.get(id) ?? t.rope.ax, RAIL]
      if (less || (!held && t.rope.hangs(x, y))) { t.rope.rest(x, y); continue }
      most = Math.max(most, t.rope.step(x, y, held), 0.001)
    }
    this.paint()
    this.moved()
    // Strips that hang still are left alone. The others go on until they do.
    this.quiet = most < 0.03 ? this.quiet + 1 : 0
    if (((most > 0 && this.quiet < 40) || this.more) && !document.hidden) this.frame = requestAnimationFrame(this.tick)
  }
  /** The strip as it lies flat. It is put together once, and gets its frames as they arrive, a few in each round. */
  private flat(t: Strip): HTMLCanvasElement {
    const { s, len } = t
    const edge = this.wide > 80 ? 7 : 6
    const fw = this.wide - edge * 2
    const fh = fw / this.film.ratio
    const key = [this.film.id, s.id, s.rev, s.duration, s.show?.from, s.show?.to, s.fit, this.wide, len.toFixed(1), this.dpr, this.colors.film, this.colors.hole].join()
    let art = t.art
    if (art?.key !== key) {
      const was = art?.c
      art = kept.get(key)
      if (!art) {
        const c = document.createElement('canvas')
        c.width = Math.round(this.wide * this.dpr); c.height = Math.ceil(len * this.dpr)
        const g = c.getContext('2d')!
        g.scale(this.dpr, this.dpr)
        g.fillStyle = this.colors.film
        g.fillRect(0, 0, this.wide, len)
        // Until its own frames are there it looks the way it did a moment ago.
        if (was) g.drawImage(was, 0, 0, this.wide, len)
        g.fillStyle = this.colors.hole
        g.beginPath()
        for (let y = 3; y < len - 4; y += 9) for (const x of [edge / 2 - 1.5, this.wide - edge / 2 - 1.5]) g.roundRect(x, y, 3, 4.5, 1)
        g.fill()
        art = { key, c, open: [] }
        for (let y = 0; y < len; y += fh + 2) art.open.push({ url: stillUrl(this.film.id, s, Math.min(s.duration - 0.02, ((y + fh / 2) / len) * s.duration)), y, part: Math.min(1, (len - y) / fh) })
        kept.set(key, art)
        if (kept.size > 90) kept.delete(kept.keys().next().value!)
      }
      t.art = art
    }
    if (art.open.length && this.open) {
      const g = art.c.getContext('2d')!
      art.open = art.open.filter(({ url, y, part }) => {
        if (performance.now() > this.until) { this.more = true; return true }
        const img = picture(url, this.wake)
        if (!img) return true
        g.fillStyle = this.colors.film
        g.fillRect(edge, y, fw, fh * part + 2)
        g.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight * part, edge, y + 1, fw, fh * part)
        return false
      })
      // What lies on a strip now is not needed any more.
      if (!art.open.length) for (const [url, x] of coming) if (x.ok && !x.done.size && ![...this.strips.values()].some((o) => o.art?.open.some((f) => f.url === url))) coming.delete(url)
    }
    return art.c
  }
  private paint() {
    const { g, colors: q, wide } = this
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    g.clearRect(0, 0, this.w, this.h)
    g.translate(-this.shift, 0)
    // The one in the hand is on top.
    for (const [id, t] of [...this.strips].sort(([a], [b]) => Number(a === this.held?.id) - Number(b === this.held?.id))) {
      const { p } = t.rope
      if (p[0].x + wide * 2 < this.shift || p[0].x - wide * 2 > this.shift + this.w) continue
      const art = this.flat(t)
      const lit = id === this.sel || this.hover?.id === id || id === this.held?.id
      g.globalAlpha = 0.16
      g.fillStyle = q.film
      if (t.rope.straight) g.fillRect(p[0].x - wide / 2 + 8, p[0].y + 9, wide, t.len)
      else { g.beginPath(); for (const a of p) g.lineTo(a.x - wide / 2 + 8, a.y + 9); for (let i = p.length - 1; i >= 0; i--) g.lineTo(p[i].x + wide / 2 + 8, p[i].y + 9); g.fill() }
      g.globalAlpha = lit || this.sel === null ? 1 : 0.92
      if (t.rope.straight) g.drawImage(art, p[0].x - wide / 2, p[0].y, wide, t.len)
      else for (let i = 1; i < p.length; i++) {
        const a = p[i - 1]; const b = p[i]; const c = p[i + 1]
        const an = Math.atan2(b.x - a.x, b.y - a.y)
        const bend = c ? Math.abs(Math.atan2(c.x - b.x, c.y - b.y) - an) : 0
        const sy = (i - 1) * t.rope.seg * this.dpr
        const sh = Math.min(art.height - sy, (t.rope.seg + 1.5 + (wide / 2) * Math.min(0.6, bend)) * this.dpr)
        if (sh <= 0) continue
        g.save(); g.translate(a.x, a.y); g.rotate(-an); g.drawImage(art, 0, sy, art.width, sh, -wide / 2, 0, wide, sh / this.dpr); g.restore()
      }
      g.globalAlpha = 1
      if (this.cutting && this.hover?.id === id) { const a = t.rope.at(this.hover.k); g.save(); g.translate(a.x, a.y); g.rotate(a.turn); g.strokeStyle = q.cut; g.lineWidth = 2; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(-wide / 2 - 12, 0); g.lineTo(wide / 2 + 12, 0); g.stroke(); g.restore() }
      if (this.focus === id && t.rope.straight) { g.strokeStyle = q.ink; g.lineWidth = 3; g.strokeRect(p[0].x - wide / 2 - 4, p[0].y - 4, wide + 8, t.len + 8) }
      // The clip that holds it, and its number on a piece of tape.
      const top = p[0]
      if (id !== this.held?.id) { g.strokeStyle = q.metal; g.lineWidth = 2; g.beginPath(); g.moveTo(top.x, top.y - 6); g.lineTo(this.slots.get(id) ?? top.x, 18); g.stroke() }
      g.fillStyle = q.clip; g.beginPath(); g.roundRect(top.x - 9, top.y - 7, 18, 12, 2); g.fill()
      const a = t.rope.at(0.02)
      g.save(); g.translate(a.x, a.y + 14); g.rotate(a.turn - 0.03); g.fillStyle = q.tape; g.fillRect(-13, -11, 26, 23); g.fillStyle = q.ink; g.font = `400 21px ${q.tall}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(t.n), 0, 1.5); g.restore()
    }
  }
}
