import { z } from 'zod'
import { AudioClip, Caption, CaptionStyle, Layer, MAX_SCENES, Override, Publish, SCENE_ID, Transition, Wish, AUDIO_KINDS, HIDEABLE, type Chapter, type Project, type Scene } from './model.ts'
import { absStart, drawnAt, pace, sceneStart, shown, snap } from './timing.ts'

const id = z.string().regex(SCENE_ID)
const key = z.string().max(60)
/** Only the fields that were sent. Plain .partial() would fill the rest with defaults and wipe them. */
const only = <S extends z.ZodRawShape>(o: z.ZodObject<S>) =>
  z.object(Object.fromEntries(Object.entries(o.shape).map(([k, v]) => [k, ((v instanceof z.ZodDefault ? v.unwrap() : v) as z.ZodType).optional()]))) as unknown as z.ZodType<Partial<z.output<z.ZodObject<S>>>>
/** Nothing in place of a property takes the person's own value away, and the part is as it was drawn. */
export type OverridePatch = { [K in keyof Override]?: Override[K] | null }
const OverridePatch = z.object(Object.fromEntries(Object.entries(Override.shape).map(([k, v]) => [k, (v.unwrap() as z.ZodType).nullable().optional()]))) as unknown as z.ZodType<OverridePatch>
const ScenePatch = z.object({ name: z.string().min(1).max(80), description: z.string().max(1200), duration: z.number().min(0.5).max(120), fit: z.enum(['stretch', 'hold']), transition: Transition }).partial()

/** Every manual edit is one of these. Both views send them, and one reducer applies them. */
export const Op = z.discriminatedUnion('type', [
  z.object({ type: z.literal('project.patch'), patch: z.object({ name: z.string().min(1).max(100), fps: z.union([z.literal(24), z.literal(25), z.literal(30), z.literal(50), z.literal(60)]), normalize: z.boolean(), publish: Publish }).partial() }),
  z.object({ type: z.literal('scene.patch'), id, patch: ScenePatch }),
  z.object({ type: z.literal('scene.move'), id, to: z.number().int().min(0).max(100) }),
  z.object({ type: z.literal('scene.delete'), id }),
  z.object({ type: z.literal('scene.duplicate'), id, as: id.optional() }),
  z.object({ type: z.literal('scene.rev'), id, rev: z.number().int().min(1) }),
  /** Cuts a scene in two at a moment of the film. Both halves go on showing the same drawing. */
  z.object({ type: z.literal('scene.cut'), id, at: z.number().min(0).max(3600), as: id.optional() }),
  /** Takes seconds off the front of a scene. Less than nothing gives them back. */
  z.object({ type: z.literal('scene.trim'), id, by: z.number().min(-120).max(120) }),
  /** Into the bin: kept with its sounds and captions, and not played. */
  z.object({ type: z.literal('scene.aside'), id }),
  z.object({ type: z.literal('scene.back'), id, to: z.number().int().min(0).max(100).optional() }),
  z.object({ type: z.literal('bin.delete'), id }),
  z.object({ type: z.literal('scene.override'), id, element: key, patch: OverridePatch.nullable() }),
  z.object({ type: z.literal('scene.mark'), id, element: key, patch: z.object({ name: z.string().min(1).max(60).nullable(), locked: z.boolean() }).partial() }),
  /** Cut a sound, caption, title or picture in two at a moment of the film. */
  z.object({ type: z.literal('split'), what: z.enum(['audio', 'caption', 'layer']), id: key, at: z.number().min(0).max(3600), as: key }),
  z.object({ type: z.literal('audio.add'), clip: AudioClip }),
  z.object({ type: z.literal('audio.patch'), id: key, patch: only(AudioClip.omit({ id: true, file: true, source: true, raw: true, speed: true, level: true, clean: true, speech: true, said: true, loud: true })) }),
  z.object({ type: z.literal('audio.delete'), id: key }),
  z.object({ type: z.literal('track.mute'), kind: z.enum(AUDIO_KINDS), muted: z.boolean() }),
  z.object({ type: z.literal('track.hide'), kind: z.enum(HIDEABLE), hidden: z.boolean() }),
  z.object({ type: z.literal('caption.add'), caption: Caption }),
  z.object({ type: z.literal('caption.patch'), id: key, patch: only(Caption.omit({ id: true, at: true })) }),
  z.object({ type: z.literal('caption.delete'), id: key }),
  z.object({ type: z.literal('caption.style'), patch: only(CaptionStyle) }),
  z.object({ type: z.literal('layer.add'), layer: Layer }),
  z.object({ type: z.literal('layer.patch'), id: key, patch: only(Layer.omit({ id: true, kind: true, file: true })) }),
  /** Later in the list is drawn on top. */
  z.object({ type: z.literal('layer.move'), id: key, to: z.number().int().min(0).max(100) }),
  z.object({ type: z.literal('layer.delete'), id: key }),
  /** What the person wants changed. None of these is a step for undo, and they work while Claude is busy. */
  z.object({ type: z.literal('wish.add'), wish: Wish }),
  /** Other words for it. One that was sent before is written again, and one that waits is taken back. */
  z.object({ type: z.literal('wish.patch'), id: key, patch: z.object({ text: z.string().max(1000), element: z.string().max(60).nullable(), files: Wish.shape.files.unwrap() }).partial() }),
  z.object({ type: z.literal('wish.delete'), id: key })
])
export type Op = z.infer<typeof Op>
/** The window shows every other edit at once, and lays it over each copy of the film that arrives until the engine has confirmed it. So those must give the same film when they are applied twice. These do not, or need something only the engine knows. */
export const ANSWERED: ReadonlySet<Op['type']> = new Set(['scene.duplicate', 'scene.rev', 'scene.cut', 'scene.trim'])

const swap = <T extends { id: string }>(list: T[], itemId: string, patch: Partial<NoInfer<T>>) => list.map((x) => (x.id === itemId ? { ...x, ...patch } : x))
const without = <T extends { id: string }>(list: T[], itemId: string) => list.filter((x) => x.id !== itemId)

export function nextSceneId(taken: Iterable<string>): string {
  let n = 0
  for (const t of taken) n = Math.max(n, Number(t.slice(6)) || 0)
  return `scene-${String(n + 1).padStart(3, '0')}`
}

/** A locked part cannot be changed by hand. Showing and hiding it is still fine. */
const onlyHides = (patch: object | null) => !!patch && Object.keys(patch).every((k) => k === 'hidden')
const shut = (p: Project, layer: string) => !!p.layers.find((l) => l.id === layer)?.locked
/** Shortest piece a cut may leave behind. */
export const MIN_PIECE = 0.1
export function canSplit(p: Project, what: 'audio' | 'caption' | 'layer', id: string, at: number): boolean {
  const c = what === 'audio' ? p.audio.find((x) => x.id === id) : what === 'caption' ? p.captions.find((x) => x.id === id) : p.layers.find((x) => x.id === id)
  if (!c || (what === 'layer' && shut(p, id))) return false
  const start = 'sceneId' in c ? absStart(p, c) : c.start
  return at - start >= MIN_PIECE && start + c.duration - at >= MIN_PIECE
}
function split(p: Project, op: Extract<Op, { type: 'split' }>): Project {
  if (!canSplit(p, op.what, op.id, op.at) || [...p.audio, ...p.captions, ...p.layers].some((x) => x.id === op.as)) return p
  const two = <T extends { id: string; duration: number }>(list: T[], start: (c: T) => number, a: (c: T, len: number) => Partial<T>, b: (c: T, len: number) => Partial<T>) =>
    list.flatMap((c) => {
      if (c.id !== op.id) return [c]
      const len = +(op.at - start(c)).toFixed(4)
      return [{ ...c, duration: len, ...a(c, len) }, { ...c, id: op.as, duration: +(c.duration - len).toFixed(4), ...b(c, len) }]
    })
  if (op.what === 'audio') return { ...p, audio: two(p.audio, (c) => absStart(p, c), () => ({ fadeOut: 0 }), (c, len) => ({ start: c.start + len, offset: c.offset + len, fadeIn: 0 })) }
  if (op.what === 'layer') return { ...p, layers: two(p.layers, (c) => c.start, () => ({}), (c, len) => ({ start: c.start + len, enter: 'none' as const })) }
  return { ...p, captions: two(p.captions, (c) => absStart(p, c), (c, len) => shareWords(c, len)[0], (c, len) => ({ start: c.start + len, ...shareWords(c, len)[1] })) }
}
/** The words of a caption that is cut, shared out by how much of it lies on each side. */
function shareWords(c: Caption, len: number): [Partial<Caption>, Partial<Caption>] {
  const w = c.text.split(/\s+/)
  const n = Math.min(w.length - 1, Math.max(1, Math.round((w.length * len) / c.duration)))
  if (w.length < 2) return [{ ...(c.at && { at: c.at.slice(0, 1) }) }, { ...(c.at && { at: [] }) }]
  return [{ text: w.slice(0, n).join(' '), ...(c.at && { at: c.at.slice(0, n) }) }, { text: w.slice(n).join(' '), ...(c.at && { at: c.at.slice(n).map((t) => Math.max(0, +(t - len).toFixed(4))) }) }]
}

const four = (v: number) => +v.toFixed(4)
/** New ids for clips that are copied into another scene. The beginning of an id stays, because it tells what made the clip. */
function copyIds(scene: string) {
  const made = new Map<string, string>()
  return (id: string) => {
    const had = made.get(id)
    if (had) return had
    const bare = id.replace(/(-scene-\d{3}(-\d+)?)+$/, '')
    for (let n = 1; ; n++) {
      const end = `-${scene}${n > 1 ? `-${n}` : ''}`
      const next = bare.slice(0, 40 - end.length) + end
      if (![...made.values()].includes(next)) { made.set(id, next); return next }
    }
  }
}
/** Shortest scene, and the last moment of a drawing that a held picture may still show. */
export const MIN_SCENE = 0.5
const LAST = 0.02
export function canCut(p: Project, id: string, at: number): boolean {
  const s = p.scenes.find((x) => x.id === id)
  if (!s?.rev || p.scenes.length >= MAX_SCENES) return false
  const len = four(snap(at - sceneStart(p, id), p.fps))
  return len >= MIN_SCENE && four(s.duration - len) >= MIN_SCENE
}
/** “The note” becomes “The note” and “The note, part 2”. */
const nextPart = (name: string) => { const m = /^(.*), part (\d+)$/.exec(name); return `${(m ? m[1] : name).slice(0, 70)}, part ${m ? Number(m[2]) + 1 : 2}` }
/** Each half keeps the part of the plan that happens in it, in the time of the drawing. Words that are recorded are in the recording, not in the plan. */
function sharePlan(p: Project, s: Scene, len: number, own: number): [Pick<Scene, 'plan'>, Pick<Scene, 'plan'>] {
  if (!s.plan) return [{}, {}]
  const recorded = p.audio.some((a) => a.kind === 'narration' && a.sceneId === s.id) || p.captions.some((c) => c.id.startsWith('vo-') && c.sceneId === s.id)
  const w = recorded ? [] : (s.plan.words ?? '').split(/\s+/).filter(Boolean)
  const n = Math.min(w.length, Math.round((w.length * len) / s.duration))
  const words = (l: string[]) => (l.length ? { words: l.join(' ') } : {})
  const { words: _, ...plan } = s.plan
  return [
    { plan: { ...plan, ends: '', beats: plan.beats.filter((b) => b.at < own), ...words(w.slice(0, n)) } },
    { plan: { ...plan, starts: '', beats: plan.beats.filter((b) => b.at >= own), ...words(w.slice(n)) } }
  ]
}
function cutScene(p: Project, id: string, at: number, as?: string): Project {
  if (!as || !canCut(p, id, at) || p.scenes.some((s) => s.id === as)) return p
  const s = p.scenes.find((x) => x.id === id)!
  const len = four(snap(at - sceneStart(p, id), p.fps))
  const { from, to } = shown(s)
  const own = four(Math.max(from, Math.min(drawnAt(s, len), to - LAST)))
  const [plan, planAfter] = sharePlan(p, s, len, own)
  const { front: _, ...bare } = s
  const halves: Scene[] = [{ ...s, ...plan, duration: len, show: { from, to: own } }, { ...bare, ...planAfter, id: as, name: nextPart(s.name), duration: four(s.duration - len), show: { from: own, to }, transition: { type: 'cut', duration: 0.4 }, of: s.of ?? id }]
  const scenes = p.scenes.flatMap((x) => (x.id === id ? halves : [x]))
  const copyId = copyIds(as)
  return {
    ...p, scenes, ...chaptered(p, scenes),
    audio: p.audio.flatMap((c) => {
      if (c.sceneId !== id || c.start + c.duration <= len + 0.05) return [c]
      if (c.start >= len - 0.05) return [{ ...c, sceneId: as, start: four(Math.max(0, c.start - len)) }]
      const first = four(len - c.start)
      return [{ ...c, duration: first, fadeOut: 0 }, { ...c, id: copyId(c.id), sceneId: as, start: 0, offset: four(c.offset + first), duration: four(c.duration - first), fadeIn: 0 }]
    }),
    captions: p.captions.flatMap((c) => {
      if (c.sceneId !== id || c.start + c.duration <= len + MIN_PIECE) return [c]
      if (c.start >= len - MIN_PIECE) return [{ ...c, sceneId: as, start: four(Math.max(0, c.start - len)) }]
      const first = four(len - c.start)
      const [a, b] = shareWords(c, first)
      return [{ ...c, duration: first, ...a }, { ...c, id: copyId(c.id), sceneId: as, start: 0, duration: four(c.duration - first), ...b }]
    }),
    ...(p.wishes && { wishes: p.wishes.map((w) => (w.sceneId === id && w.t != null && w.t >= len ? { ...w, sceneId: as, t: four(w.t - len) } : w)) })
  }
}
/** Takes seconds off the front of a scene, or gives them back. Its sounds and captions stay with the picture they belong to, and what they lose is kept, to be given back with it. */
function trimScene(p: Project, id: string, by: number): Project {
  const s = p.scenes.find((x) => x.id === id)
  if (!s?.rev) return p
  const { from, to } = shown(s)
  const k = pace(s)
  const d = four(snap(Math.min(s.duration - MIN_SCENE, Math.max(k > 0 ? -from / k : 0, by)), p.fps))
  if (!d) return p
  const own = four(Math.max(0, Math.min(from + d * k, to - LAST)))
  const was = s.front?.by ?? 0
  const off = four(was + d)
  /** Lays everything out again as it was before anything was taken off, and then takes off what is gone now. */
  const again = <T extends { id: string; sceneId: string | null; start: number; duration: number }>(l: T[], kept: T[] = [], least: number, whole: (c: T, old: T) => T | null, crop: (c: T, lost: number) => Partial<T>) => {
    const front: T[] = []
    const lay = (c: T): T[] => {
      const start = four(c.start - off)
      if (start >= 0) return [{ ...c, start }]
      front.push({ ...c, start: Math.max(0, c.start) })
      const left = four(c.duration + start)
      return left < least ? [] : [{ ...c, start: 0, duration: left, ...crop(c, -start) }]
    }
    const now = l.flatMap((c) => {
      if (c.sceneId !== id) return [c]
      const old = c.start < 1e-4 ? kept.find((o) => o.id === c.id) : undefined
      return lay((old && whole(c, old)) ?? { ...c, start: four(c.start + was) })
    })
    return { front, now: [...now, ...kept.filter((o) => !l.some((c) => c.id === o.id)).flatMap(lay)] }
  }
  const audio = again<AudioClip>(p.audio, s.front?.audio, 0.05,
    (c, old) => { const lost = four(c.offset - old.offset); return c.file === old.file && lost > 0 ? { ...c, start: four(was - lost), offset: old.offset, duration: four(c.duration + lost), fadeIn: old.fadeIn } : null },
    (c, lost) => ({ offset: four(c.offset + lost), fadeIn: 0 }))
  const captions = again<Caption>(p.captions, s.front?.captions, MIN_PIECE,
    (c, old) => { const lost = four(was - old.start); return lost > 0 ? { ...c, start: old.start, duration: four(c.duration + lost), ...(c.at && old.at && { at: old.at.slice(0, c.at.length) }) } : null },
    (c, lost) => ({ ...(c.at && { at: c.at.map((t) => four(Math.max(0, t - lost))) }) }))
  const { show: _, front: __, ...bare } = s
  const scene: Scene = {
    ...bare, duration: four(s.duration - d), ...(own > 0 || to < s.authored ? { show: { from: own, to } } : {}),
    ...(audio.front.length || captions.front.length ? { front: { by: off, audio: audio.front, captions: captions.front } } : {})
  }
  return {
    ...p, scenes: p.scenes.map((x) => (x.id === id ? scene : x)), audio: audio.now, captions: captions.now,
    ...(p.wishes && { wishes: p.wishes.map((w) => (w.sceneId === id && w.t != null ? { ...w, t: four(Math.max(0, w.t - d)) } : w)) })
  }
}
/** A chapter begins with a scene. When that scene goes somewhere else, the chapter begins with the one after it. */
function chaptered(p: Project, scenes: Scene[], gone?: string): { chapters?: Chapter[] } {
  if (!p.chapters?.length) return {}
  const firsts = p.chapters.map((c) => c.scene)
  const left = p.chapters.flatMap((c) => {
    let i = p.scenes.findIndex((s) => s.id === c.scene)
    if (i >= 0 && c.scene === gone) i = p.scenes[i + 1] && !firsts.includes(p.scenes[i + 1].id) ? i + 1 : -1
    return i < 0 ? [] : [{ ...c, scene: p.scenes[i].id }]
  })
  return { chapters: left.length ? left.map((c, i) => (i ? c : { ...c, scene: scenes[0]?.id ?? c.scene })) : undefined }
}
/** A clip that was thrown away does not come back with the front of its scene. */
const forget = (l: Scene[], clip: string) => l.map((s) => {
  if (!s.front || ![...s.front.audio, ...s.front.captions].some((c) => c.id === clip)) return s
  const { front, ...bare } = s
  const [audio, captions] = [without(front.audio, clip), without(front.captions, clip)]
  return audio.length || captions.length ? { ...bare, front: { ...front, audio, captions } } : bare
})
/** A wish as it is before it is sent. */
const written = ({ reply: _r, changes: _c, note: _n, ...w }: Wish): Wish => ({ ...w, state: 'written' })

/** The bin without one of its scenes. An empty bin is no bin. */
const binned = (p: Project, scene: string) => { const left = p.bin?.filter((x) => x.scene.id !== scene); return { bin: left?.length ? left : undefined } }

export function applyOp(p: Project, op: Op): Project {
  switch (op.type) {
    case 'project.patch':
      return { ...p, ...op.patch }
    case 'scene.patch': {
      const old = p.scenes.find((s) => s.id === op.id)
      if (!old) return p
      const patch = { ...op.patch }
      if (patch.duration != null) patch.duration = Math.max(0.5, snap(patch.duration, p.fps))
      // An undrawn scene is animated to its final length, so both lengths move together.
      const scene: Scene = { ...old, ...patch, ...(old.rev === 0 && patch.duration != null ? { authored: patch.duration } : {}) }
      const k = scene.fit === 'stretch' ? scene.duration / old.duration : 1
      const sound = (c: AudioClip) => (c.sceneId === op.id && k !== 1 ? { ...c, start: c.start * k } : c)
      const words = (c: Caption) => (c.sceneId === op.id && k !== 1 ? { ...c, start: c.start * k, duration: c.duration * k, ...(c.at && { at: c.at.map((t) => t * k) }) } : c)
      if (scene.front && k !== 1) scene.front = { by: scene.front.by * k, audio: scene.front.audio.map(sound), captions: scene.front.captions.map(words) }
      return { ...p, scenes: p.scenes.map((s) => (s.id === op.id ? scene : s)), audio: p.audio.map(sound), captions: p.captions.map(words) }
    }
    case 'scene.move': {
      const s = p.scenes.find((x) => x.id === op.id)
      if (!s) return p
      const rest = p.scenes.filter((x) => x.id !== op.id)
      rest.splice(Math.min(op.to, rest.length), 0, s)
      return { ...p, scenes: rest, ...chaptered(p, rest, op.id) }
    }
    case 'scene.delete': {
      const scenes = p.scenes.filter((s) => s.id !== op.id)
      return { ...p, scenes, ...chaptered(p, scenes, op.id), audio: p.audio.filter((a) => a.sceneId !== op.id), captions: p.captions.filter((c) => c.sceneId !== op.id) }
    }
    case 'scene.cut': return cutScene(p, op.id, op.at, op.as)
    case 'scene.trim': return trimScene(p, op.id, op.by)
    case 'scene.aside': {
      const home = p.scenes.findIndex((s) => s.id === op.id)
      if (home < 0 || p.scenes.length < 2) return p
      const scenes = p.scenes.filter((s) => s.id !== op.id)
      const mine = (x: { sceneId: string | null }) => x.sceneId === op.id
      return { ...p, scenes, ...chaptered(p, scenes, op.id), audio: p.audio.filter((a) => !mine(a)), captions: p.captions.filter((c) => !mine(c)), bin: [...(p.bin ?? []), { scene: p.scenes[home], home, audio: p.audio.filter(mine), captions: p.captions.filter(mine) }] }
    }
    case 'scene.back': {
      const b = p.bin?.find((x) => x.scene.id === op.id)
      if (!b || p.scenes.some((s) => s.id === op.id)) return p
      const scenes = [...p.scenes]
      scenes.splice(Math.min(op.to ?? b.home, scenes.length), 0, b.scene)
      return { ...p, scenes, ...chaptered(p, scenes), audio: [...p.audio, ...b.audio], captions: [...p.captions, ...b.captions], ...binned(p, op.id) }
    }
    case 'bin.delete': return { ...p, ...binned(p, op.id) }
    case 'scene.duplicate': {
      const i = p.scenes.findIndex((s) => s.id === op.id)
      if (i < 0 || !op.as) return p
      const copyId = copyIds(op.as)
      const mine = <T extends { id: string; sceneId: string | null }>(l: T[]) => l.map((c) => ({ ...c, id: copyId(c.id), sceneId: op.as! }))
      const { of: _, front, ...first } = structuredClone(p.scenes[i])
      const [audio, sounds] = [mine(p.audio.filter((a) => a.sceneId === op.id)), mine(front?.audio ?? [])]
      const [captions, words] = [mine(p.captions.filter((c) => c.sceneId === op.id)), mine(front?.captions ?? [])]
      const copy: Scene = { ...first, id: op.as, name: `${first.name} copy`.slice(0, 80), ...(front && { front: { by: front.by, audio: sounds, captions: words } }) }
      const scenes = [...p.scenes]
      scenes.splice(i + 1, 0, copy)
      return {
        ...p, scenes, ...chaptered(p, scenes),
        audio: [...p.audio, ...audio], captions: [...p.captions, ...captions]
      }
    }
    case 'scene.rev':
      return { ...p, scenes: p.scenes.map((s) => (s.id === op.id ? { ...s, rev: op.rev, state: 'ready', problems: [] } : s)) }
    case 'scene.mark':
      return {
        ...p,
        scenes: p.scenes.map((s) => {
          if (s.id !== op.id) return s
          const next = { ...s.marks[op.element], ...op.patch }
          const mark = { ...(next.name ? { name: next.name } : {}), ...(next.locked ? { locked: true } : {}) }
          const { [op.element]: _, ...rest } = s.marks
          return { ...s, marks: Object.keys(mark).length ? { ...rest, [op.element]: mark } : rest }
        })
      }
    case 'scene.override':
      if (p.scenes.find((s) => s.id === op.id)?.marks[op.element]?.locked && !onlyHides(op.patch)) return p
      return {
        ...p,
        scenes: p.scenes.map((s) => {
          if (s.id !== op.id) return s
          const overrides = { ...s.overrides }
          if (op.patch === null) delete overrides[op.element]
          else {
            const next: Record<string, unknown> = { ...overrides[op.element], ...op.patch }
            for (const k of Object.keys(next)) if (next[k] == null) delete next[k]
            if (Object.keys(next).length) overrides[op.element] = next as Override
            else delete overrides[op.element]
          }
          return { ...s, overrides }
        })
      }
    case 'audio.add': return p.audio.some((x) => x.id === op.clip.id) ? p : { ...p, audio: [...p.audio, op.clip] }
    case 'audio.patch': return { ...p, audio: swap(p.audio, op.id, op.patch) }
    case 'audio.delete': return { ...p, scenes: forget(p.scenes, op.id), audio: without(p.audio, op.id) }
    case 'split': return split(p, op)
    case 'track.hide': return { ...p, hiddenTracks: op.hidden ? [...new Set([...p.hiddenTracks, op.kind])] : p.hiddenTracks.filter((k) => k !== op.kind) }
    case 'track.mute': return { ...p, mutedTracks: op.muted ? [...new Set([...p.mutedTracks, op.kind])] : p.mutedTracks.filter((k) => k !== op.kind) }
    case 'caption.add': return p.captions.some((x) => x.id === op.caption.id) ? p : { ...p, captions: [...p.captions, op.caption] }
    case 'caption.patch': {
      // Other words, or another length: the moments of the old words no longer fit.
      const same = (c: Caption) => (op.patch.text ?? c.text) === c.text && (op.patch.duration ?? c.duration) === c.duration
      return { ...p, captions: p.captions.map((c) => { if (c.id !== op.id) return c; const { at, ...rest } = c; return { ...rest, ...(at && same(c) && { at }), ...op.patch } }) }
    }
    case 'caption.delete': return { ...p, scenes: forget(p.scenes, op.id), captions: without(p.captions, op.id) }
    case 'caption.style': return { ...p, captionStyle: { ...p.captionStyle, ...op.patch } }
    case 'layer.add': return p.layers.some((x) => x.id === op.layer.id) ? p : { ...p, layers: [...p.layers, op.layer] }
    case 'layer.patch': return shut(p, op.id) && op.patch.locked !== false && !onlyHides(op.patch) ? p : { ...p, layers: swap(p.layers, op.id, op.patch) }
    case 'layer.move': {
      const l = p.layers.find((x) => x.id === op.id)
      if (!l) return p
      const rest = without(p.layers, op.id)
      rest.splice(Math.min(op.to, rest.length), 0, l)
      return { ...p, layers: rest }
    }
    case 'layer.delete': return shut(p, op.id) ? p : { ...p, layers: without(p.layers, op.id) }
    case 'wish.add': {
      const l = p.wishes ?? []
      // A list that is full loses what is finished.
      return l.some((w) => w.id === op.wish.id) ? p : { ...p, wishes: [...(l.length < 300 ? l : l.filter((w) => w.state !== 'done')), written(op.wish)] }
    }
    case 'wish.patch': return p.wishes ? { ...p, wishes: p.wishes.map((w) => { if (w.id !== op.id || w.state === 'working') return w; const { element, ...rest } = { ...written(w), ...op.patch }; return { ...rest, ...(element ? { element } : {}) } }) } : p
    case 'wish.delete': { const left = p.wishes?.filter((w) => w.id !== op.id || w.state === 'working'); return { ...p, wishes: left?.length ? left : undefined } }
  }
}
