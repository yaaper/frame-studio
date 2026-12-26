import { useMemo } from 'react'
import { create } from 'zustand'
import type { Project, Wish } from '../../../shared/model'
import { attempt } from './bridge'
import { edit, get, onLeave, set, useStudio } from './store'

/**
 * A mark on the script, a piece of tape on a strip and a pin on the picture are the same thing: a note about a scene, maybe a moment,
 * a place or some words in it. They are kept with the film, so every mode shows all of them, and they are handed over together.
 */
export const newId = () => Math.random().toString(36).slice(2, 10)
const all = () => get().live?.project.wishes ?? []
const find = (id: string) => all().find((w) => w.id === id)

/** Words that are being typed. They are saved in the next pause, and at once when the view changes. Every field and button for a note sees them right away. */
const useTyped = create<Record<string, string>>(() => ({}))
const typed = (id: string): string | undefined => useTyped.getState()[id]
const timers = new Map<string, number>()
function forget(id: string) { clearTimeout(timers.get(id)); timers.delete(id); if (typed(id) !== undefined) useTyped.setState((s) => { const { [id]: _, ...rest } = s; return rest }, true) }
function keep(id: string): Promise<unknown> | null {
  const text = typed(id)
  if (text === undefined) return null
  const w = find(id)
  const saved = w && w.state === 'written' && w.text !== text ? edit({ type: 'wish.patch', id, patch: { text } }) : null
  forget(id)
  return saved
}
const keepAll = () => Promise.all(Object.keys(useTyped.getState()).map(keep))
/** Notes without a word are nothing. */
function sweep(but?: string) { for (const w of all()) if (w.id !== but && w.state === 'written' && !(typed(w.id) ?? w.text).trim()) void edit({ type: 'wish.delete', id: w.id }) }
onLeave(() => { void keepAll(); sweep(); if (get().writing) set({ writing: null }) })
addEventListener('beforeunload', () => void keepAll())

/** Notes that point at a place, until it is known what lies there. */
export const unguessed = new Set<string>()
export type About = Partial<Pick<Wish, 'sceneId' | 't' | 'element' | 'spot' | 'ink' | 'words' | 'text' | 'files'>>
export function startWish(about: About, write = true): string {
  void keepAll()
  sweep()
  const id = newId()
  void edit({ type: 'wish.add', wish: { id, at: Date.now(), sceneId: null, text: '', state: 'written', ...about } })
  if (about.spot && !about.element) unguessed.add(id)
  if (write) set({ writing: id })
  return id
}
/** The keyboard goes on at the note that was just written. Space still belongs to the film there. */
const backTo = (id: string) => requestAnimationFrame(() => { if (document.activeElement && document.activeElement !== document.body) return; (document.querySelector<HTMLElement>(`[data-note="${id}"][tabindex]`) ?? document.querySelector<HTMLElement>('.cr-tapes, .ps-body'))?.focus({ preventScroll: true }) })
/** The words of a note, for a field to type in. */
export function useWords(w: Wish) {
  const text = useTyped((s) => s[w.id]) ?? w.text
  const type = (v: string) => { useTyped.setState({ [w.id]: v.slice(0, 1000) }); clearTimeout(timers.get(w.id)); timers.set(w.id, window.setTimeout(() => void keep(w.id), 350)) }
  return [text, type] as const
}
/** The note is written. Without any words it goes away again. */
export function endWish(id: string) { const x = typed(id) ?? find(id)?.text ?? ''; if (x.trim()) void keep(id); else dropWish(id); if (get().writing === id) { set({ writing: null }); backTo(id) } }
export function dropWish(id: string) { forget(id); if (get().writing === id) { set({ writing: null }); backTo(id) } if (find(id)) void edit({ type: 'wish.delete', id }) }
export const patchWish = (id: string, patch: { text?: string; element?: string | null; files?: string[] }) => { void keep(id); return edit({ type: 'wish.patch', id, patch }) }
export const isOpen = (w: Wish) => w.state === 'written' && !!w.text.trim()
/** Hands notes over. Without a list: everything that is written. */
export async function sendWishes(ids?: string[]) {
  const live = get().live
  if (!live) return
  if (get().writing) endWish(get().writing!)
  await keepAll()
  // Those of scenes in the bin wait there with their scene.
  const here = new Set(get().live?.project.scenes.map((s) => s.id))
  const l = ids ?? all().filter((w) => isOpen(w) && (w.sceneId === null || here.has(w.sceneId))).map((w) => w.id)
  if (l.length) await attempt('project.act', { id: live.project.id, action: { kind: 'send', ids: l } })
}
/** Whether the drawing a note led to is the one in the film now. It is not when the change was taken back, here or with undo. */
export const isShown = (p: Project, w: Wish) => !w.changes?.length || w.changes.some((c) => p.scenes.find((s) => s.id === c.sceneId)?.rev === c.to)
/** Puts the drawings from before a note back, or the new ones. */
export async function swapWish(w: Wish, back: boolean) { for (const c of w.changes ?? []) if (get().live?.project.scenes.some((s) => s.id === c.sceneId && s.rev === (back ? c.to : c.from))) await edit({ type: 'scene.rev', id: c.sceneId, rev: back ? c.from : c.to }) }

export interface Numbered { w: Wish; n: number }
/** The notes to show, each with its number. Those of scenes that are not in the film are left out, and come back with them. */
export function useWishes(): Numbered[] {
  const wishes = useStudio((s) => s.live?.project.wishes)
  const scenes = useStudio((s) => s.live?.project.scenes)
  const writing = useStudio((s) => s.writing)
  return useMemo(() => {
    const here = new Set(scenes?.map((s) => s.id))
    return (wishes ?? []).filter((w) => (w.sceneId === null || here.has(w.sceneId)) && (w.text.trim() || w.id === writing || w.state !== 'written')).map((w, i) => ({ w, n: i + 1 }))
  }, [wishes, scenes, writing])
}
export const QUICK = ['Closer', 'Brighter', 'Darker', 'Warmer', 'Slower'] as const
/** Adds a quick wish to what is written already. */
export const withQuick = (text: string, q: string) => (text.trim() ? `${text.trim().replace(/[,.\s]*$/, '')}, ${q.toLowerCase()}` : q)
