import { z } from 'zod'
import { AudioClip, Caption, CaptionStyle, Layer, Override, Publish, SCENE_ID, Transition, AUDIO_KINDS, HIDEABLE, type Project, type Scene } from './model.ts'
import { absStart, snap } from './timing.ts'

const id = z.string().regex(SCENE_ID)
const key = z.string().max(60)
/** Only the fields that were sent. Plain .partial() would fill the rest with defaults and wipe them. */
const only = <S extends z.ZodRawShape>(o: z.ZodObject<S>) =>
  z.object(Object.fromEntries(Object.entries(o.shape).map(([k, v]) => [k, ((v instanceof z.ZodDefault ? v.unwrap() : v) as z.ZodType).optional()]))) as unknown as z.ZodType<Partial<z.output<z.ZodObject<S>>>>
const ScenePatch = z.object({ name: z.string().min(1).max(80), description: z.string().max(1200), duration: z.number().min(0.5).max(120), fit: z.enum(['stretch', 'hold']), transition: Transition }).partial()

/** Every manual edit is one of these. Both views send them, and one reducer applies them. */
export const Op = z.discriminatedUnion('type', [
  z.object({ type: z.literal('project.patch'), patch: z.object({ name: z.string().min(1).max(100), fps: z.union([z.literal(24), z.literal(25), z.literal(30), z.literal(50), z.literal(60)]), normalize: z.boolean(), publish: Publish }).partial() }),
  z.object({ type: z.literal('scene.patch'), id, patch: ScenePatch }),
  z.object({ type: z.literal('scene.move'), id, to: z.number().int().min(0).max(100) }),
  z.object({ type: z.literal('scene.delete'), id }),
  z.object({ type: z.literal('scene.duplicate'), id, as: id.optional() }),
  z.object({ type: z.literal('scene.rev'), id, rev: z.number().int().min(1) }),
  z.object({ type: z.literal('scene.override'), id, element: key, patch: Override.nullable() }),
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
  z.object({ type: z.literal('layer.delete'), id: key })
])
export type Op = z.infer<typeof Op>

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
  // The words are shared out by how much of the caption lies on each side.
  const cut = (text: string, k: number) => { const w = text.split(/\s+/); const n = Math.min(w.length - 1, Math.max(1, Math.round(w.length * k))); return w.length < 2 ? [text, text] : [w.slice(0, n).join(' '), w.slice(n).join(' ')] }
  return { ...p, captions: two(p.captions, (c) => absStart(p, c), (c, len) => { const text = cut(c.text, len / c.duration)[0]; return { text, ...(c.at && { at: c.at.slice(0, text.split(/\s+/).length) }) } },
    (c, len) => { const [a, text] = cut(c.text, len / c.duration); return { start: c.start + len, text, ...(c.at && { at: a === text ? [] : c.at.slice(a.split(/\s+/).length).map((t) => Math.max(0, +(t - len).toFixed(4))) }) } }) }
}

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
      const retime = <T extends { sceneId: string | null; start: number; duration: number }>(c: T, len: boolean): T => (c.sceneId === op.id && k !== 1 ? { ...c, start: c.start * k, duration: len ? c.duration * k : c.duration } : c)
      return { ...p, scenes: p.scenes.map((s) => (s.id === op.id ? scene : s)), audio: p.audio.map((a) => retime(a, false)), captions: p.captions.map((c) => { const x = retime(c, true); return x !== c && x.at ? { ...x, at: x.at.map((t) => t * k) } : x }) }
    }
    case 'scene.move': {
      const s = p.scenes.find((x) => x.id === op.id)
      if (!s) return p
      const rest = p.scenes.filter((x) => x.id !== op.id)
      rest.splice(Math.min(op.to, rest.length), 0, s)
      return { ...p, scenes: rest }
    }
    case 'scene.delete':
      return { ...p, scenes: p.scenes.filter((s) => s.id !== op.id), audio: p.audio.filter((a) => a.sceneId !== op.id), captions: p.captions.filter((c) => c.sceneId !== op.id) }
    case 'scene.duplicate': {
      const i = p.scenes.findIndex((s) => s.id === op.id)
      if (i < 0 || !op.as) return p
      const copy: Scene = { ...structuredClone(p.scenes[i]), id: op.as, name: `${p.scenes[i].name} copy`.slice(0, 80) }
      const scenes = [...p.scenes]
      scenes.splice(i + 1, 0, copy)
      return {
        ...p, scenes,
        audio: [...p.audio, ...p.audio.filter((a) => a.sceneId === op.id).map((a) => ({ ...a, id: `${a.id}-${op.as}`.slice(-40), sceneId: op.as! }))],
        captions: [...p.captions, ...p.captions.filter((c) => c.sceneId === op.id).map((c) => ({ ...c, id: `${c.id}-${op.as}`.slice(-40), sceneId: op.as! }))]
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
            for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k]
            overrides[op.element] = next as Override
          }
          return { ...s, overrides }
        })
      }
    case 'audio.add': return p.audio.some((x) => x.id === op.clip.id) ? p : { ...p, audio: [...p.audio, op.clip] }
    case 'audio.patch': return { ...p, audio: swap(p.audio, op.id, op.patch) }
    case 'audio.delete': return { ...p, audio: without(p.audio, op.id) }
    case 'split': return split(p, op)
    case 'track.hide': return { ...p, hiddenTracks: op.hidden ? [...new Set([...p.hiddenTracks, op.kind])] : p.hiddenTracks.filter((k) => k !== op.kind) }
    case 'track.mute': return { ...p, mutedTracks: op.muted ? [...new Set([...p.mutedTracks, op.kind])] : p.mutedTracks.filter((k) => k !== op.kind) }
    case 'caption.add': return p.captions.some((x) => x.id === op.caption.id) ? p : { ...p, captions: [...p.captions, op.caption] }
    case 'caption.patch': {
      // Other words, or another length: the moments of the old words no longer fit.
      const same = (c: Caption) => (op.patch.text ?? c.text) === c.text && (op.patch.duration ?? c.duration) === c.duration
      return { ...p, captions: p.captions.map((c) => { if (c.id !== op.id) return c; const { at, ...rest } = c; return { ...rest, ...(at && same(c) && { at }), ...op.patch } }) }
    }
    case 'caption.delete': return { ...p, captions: without(p.captions, op.id) }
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
  }
}
