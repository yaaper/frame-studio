import type { Caption, Project, Scene } from '../../../shared/model'
import { absStart, sceneStart } from '../../../shared/timing'

/** A word of the script, and when it is said, in seconds from the start of its scene. Without a voice nobody knows yet. */
export interface Word { text: string; at: number | null; i: number }
export interface Line { text: string; at: number | null; words: Word[] }
export interface Script {
  words: Word[]
  /** The same words, sentence by sentence. */
  lines: Line[]
  /** Words on the screen that nobody says. */
  shown: string[]
  /** The voice of this scene is a recording of its own, or there is none yet. Only then can its words be changed for this scene alone. */
  own: boolean
}
const memory = new WeakMap<Project, Map<string, Script>>()
/** Captions made from the voice carry a mark. Others belong to the voice when the film is told by one and they were not planned as text on screen. */
const spoken = (p: Project, c: Caption) => c.id.startsWith('vo-') || (!c.id.startsWith('sb-') && p.audio.some((a) => a.kind === 'narration'))
/** When each word of a caption is said. Without a voice that was listened to, longer words get more time. */
function times(c: Caption): number[] {
  const w = c.text.trim().split(/\s+/)
  if (c.at?.length === w.length) return c.at
  const weight = w.map((x) => 1.6 + x.length * 0.42)
  const all = weight.reduce((a, b) => a + b, 0)
  let t = 0
  return weight.map((k) => { const at = t; t += (k / all) * c.duration; return at })
}
const ENDS = /[.!?…]["'”’»)\]]*$/
const SHORT = /^(st|mr|mrs|ms|dr|jr|sr|prof|gen|lt|col|capt|sgt|mt|ft|no|vs|\p{L})\.$/iu
export function wordsOf(p: Project, s: Scene): Script {
  let film = memory.get(p)
  if (!film) memory.set(p, (film = new Map()))
  const known = film.get(s.id)
  if (known) return known
  const from = sceneStart(p, s.id)
  const inside = (t: number) => t >= -0.02 && t < s.duration - 1e-3
  const voices = p.audio.filter((a) => a.kind === 'narration').map((a) => ({ a, at: absStart(p, a) - from })).filter(({ a, at }) => at < s.duration && at + a.duration > 0)
  let list: { text: string; at: number | null }[] = voices.flatMap(({ a, at }) => (a.said ?? []).filter((w) => w.at >= a.offset - 0.02 && w.at < a.offset + a.duration).map((w) => ({ text: w.text, at: at + w.at - a.offset }))).filter((w) => inside(w.at)).map((w) => ({ ...w, at: Math.max(0, w.at) }))
  const captions = p.captions.map((c) => ({ c, at: absStart(p, c) - from })).filter(({ c, at }) => inside(at) && c.text.trim()).sort((a, b) => a.at - b.at)
  if (!list.length) list = captions.filter(({ c }) => spoken(p, c)).flatMap(({ c, at }) => { const t = times(c); return c.text.trim().split(/\s+/).map((text, i) => ({ text, at: at + t[i] })) })
  if (!list.length && s.plan?.words) list = s.plan.words.trim().split(/\s+/).filter(Boolean).map((text) => ({ text, at: null }))
  if (list.every((w) => w.at != null)) list.sort((a, b) => a.at! - b.at!)
  const words = list.map((w, i) => ({ ...w, i }))
  const lines: Line[] = []
  let open = true
  for (const w of words) {
    if (open) lines.push({ text: '', at: w.at, words: [] })
    const l = lines[lines.length - 1]
    l.words.push(w)
    l.text += `${l.text ? ' ' : ''}${w.text}`
    open = ENDS.test(w.text) && !SHORT.test(w.text)
  }
  const out: Script = { words, lines, shown: captions.filter(({ c }) => !spoken(p, c)).map(({ c }) => c.text.trim()), own: voices.every(({ a }) => a.sceneId === s.id) }
  film.set(s.id, out)
  return out
}
/** The words a note is about, wherever they are now. The script may have been spoken again since. */
export function findWords(words: string[], q: { from: number; to: number; text: string }): [number, number] | null {
  const want = q.text.split(/\s+/)
  const fits = (i: number) => want.every((w, k) => words[i + k] === w)
  if (fits(q.from)) return [q.from, q.from + want.length - 1]
  let best = -1
  for (let i = 0; i + want.length <= words.length; i++) if (fits(i) && (best < 0 || Math.abs(i - q.from) < Math.abs(best - q.from))) best = i
  return best < 0 ? null : [best, best + want.length - 1]
}
