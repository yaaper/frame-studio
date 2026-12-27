import type { Study } from '../../../shared/api'
import type { Brief } from '../../../shared/model'

/** A script that is being checked. The text on screen is `base` with everything that was taken from the proposals put in. */
export interface Checked {
  /** What was in the story field when the check began. */
  asked: string
  data: Study
  base: string
  /** Proposals that are in the text now, and can be taken out again. */
  used: number[]
  /** Proposals that were in it when somebody typed. From then on they are part of the words. */
  past: number[]
  hook: number | null
  hookPast: number | null
  /** −1 lets Claude write the title. */
  title: number
  loop: boolean
  /** The check is on screen. Without it, the story is. */
  open: boolean
}
export const begin = (asked: string, data: Study): Checked => ({ asked, data, base: data.script, used: [], past: [], hook: null, hookPast: null, title: data.titles.length ? 0 : -1, loop: false, open: true })

/** Where words are, when they are in the text exactly once. */
export function once(text: string, quote: string): [number, number] | null {
  const i = quote ? text.indexOf(quote) : -1
  return i < 0 || text.indexOf(quote, i + 1) >= 0 ? null : [i, i + quote.length]
}
const NARRATOR = /^[^\S\n]*(?:narrator|voice[^\S\n]*over|vo|v\.o\.)[^\S\n]*:[^\S\n]*/i
/** Takes words out together with the space or the line that would be left behind. */
function cut(t: string, a: number, z: number): string {
  const [before, after] = [t[a - 1] ?? '\n', t[z] ?? '\n']
  if (after === ' ' && /\s/.test(before)) z++
  else if (before === ' ' && /\s/.test(after)) a--
  const from = t.lastIndexOf('\n', a - 1) + 1
  const end = t.indexOf('\n', z) < 0 ? t.length : t.indexOf('\n', z)
  // A line with nothing left to say goes too.
  if (!`${t.slice(from, a)}${t.slice(z, end)}`.replace(NARRATOR, '').trim()) return (t.slice(0, from) + t.slice(Math.min(t.length, end + 1))).replace(/\n$/, '')
  return t.slice(0, a) + t.slice(z)
}
type Edit = { at: [number, number]; instead: string }
export function scriptOf(c: Pick<Checked, 'data' | 'base' | 'used' | 'hook'>): string {
  const edits: Edit[] = c.used.flatMap((i) => { const f = c.data.fixes[i]; const at = f && once(c.base, f.quote); return at ? [{ at, instead: f.instead }] : [] })
  const h = c.hook == null ? null : c.data.hooks[c.hook]
  const at = h && once(c.base, c.data.first.quote)
  if (h && at) edits.push({ at, instead: c.data.first.keep ? `${h.line} ${c.data.first.quote}` : h.line })
  // From the back, so that the places before stay where they are.
  return edits.sort((a, b) => b.at[0] - a.at[0]).reduce((t, e) => (e.instead ? t.slice(0, e.at[0]) + e.instead + t.slice(e.at[1]) : cut(t, ...e.at)), c.base)
}
/** Somebody typed. What they see is their text now. */
export const typed = (c: Checked, text: string): Checked => ({ ...c, base: text, used: [], past: [...c.past, ...c.used], hook: null, hookPast: c.hook ?? c.hookPast })
/** Whether a proposal can still be carried out. */
export const fits = (c: Checked, i: number) => !c.past.includes(i) && !!once(c.base, c.data.fixes[i].quote)
export const hookFits = (c: Checked) => c.hookPast == null && !!once(c.base, c.data.first.quote)

/** The words a voice says, or null when the text does not show which ones they are. */
export function spokenOf(text: string): string | null {
  const lines = text.split('\n')
  const said = lines.filter((l) => NARRATOR.test(l)).map((l) => l.replace(NARRATOR, ''))
  if (said.length) return said.join('\n')
  return lines.some((l) => /^\s*(?:scene|shot|clip|beat)\s*\d+\b/i.test(l)) ? null : text
}
/** Words in a second, measured on twelve finished films: a calm voice and a quick one. */
const [CALM, QUICK] = [2.2, 3.1]
const count = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length
/** How long the voice needs, quick and calm, and how long a voice in between needs to the first full stop. Counted, not judged. */
export function measure(text: string): { words: number; quick: number; calm: number; first: number } | null {
  const said = spokenOf(text)
  if (said == null || !count(said)) return null
  const n = count(said)
  return { words: n, quick: Math.round(n / QUICK), calm: Math.round(n / CALM), first: Math.max(1, Math.round((count(/^[\s\S]*?[.!?…](?=\s|$)/.exec(said.trim())?.[0] ?? said) * 2) / (CALM + QUICK))) }
}
const STATES = { confirmed: 'confirmed', disputed: 'sources disagree', wrong: 'a source says otherwise', unsure: 'not checked' } as const
/** What goes into the film with the locked script. */
export function lockedOf(c: Checked): NonNullable<Brief['locked']> {
  const h = c.hook ?? c.hookPast
  return {
    searches: c.data.searches, title: c.data.titles[c.title] ?? '', picture: h == null ? '' : c.data.hooks[h]?.picture ?? '', loop: c.loop ? c.data.loop : '',
    facts: c.data.facts.map((f) => `${f.says}: ${STATES[f.state]}. ${f.note}`.trim().slice(0, 800))
  }
}
