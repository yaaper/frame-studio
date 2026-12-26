import type { SceneAction } from '../../../shared/api'
import type { AudioClip, Caption, Layer, Scene } from '../../../shared/model'
import { canCut, canSplit, type OverridePatch } from '../../../shared/ops'
import { absStart, anchor, sceneAt, sceneStart, snap, syncWarning, totalDuration } from '../../../shared/timing'
import { attempt } from './bridge'
import { player, usePlayer } from './player'
import { draftOp, edit, get, set, toast, type Selection } from './store'
import { newId } from './wishes'

/** Every change to the film, from any mode, goes through one of these. */
export const film = () => get().live!.project
const byId = (id: string | null) => film().scenes.find((s) => s.id === id)
const now = () => usePlayer.getState().t
export const undo = () => { if (get().live?.canUndo) void attempt('project.undo', { id: film().id }) }
export const redo = () => { if (get().live?.canRedo) void attempt('project.redo', { id: film().id }) }
/** The way back in a message. It belongs to the film it was said about. */
const taking = () => { const { id } = film(); return { label: 'Undo', undo: true, run: () => { if (get().live?.project.id === id) undo() } } }
export const createSnapshot = async (label: string) => { if ((await attempt('project.snapshot', { id: film().id, label })) !== null) toast('Version kept') }
export const applyAgentChanges = (action: SceneAction) => attempt('project.act', { id: film().id, action })

/** Order and length changes can pull sound away from the picture. Say so, with a way back. */
async function retime(run: () => Promise<unknown>, said?: string) {
  const before = film()
  await run()
  const live = get().live
  if (!live || live.project.id !== before.id) return
  const w = syncWarning(before, live.project)
  if (w || said) toast([said, w].filter(Boolean).join('. '), 'info', taking())
}
export const reorderScene = (id: string, to: number, said?: string) => { const i = film().scenes.findIndex((s) => s.id === id); if (to !== i && to >= 0 && to < film().scenes.length) void retime(() => edit({ type: 'scene.move', id, to }), said) }
export const updateSceneDuration = (id: string, duration: number) => { if (byId(id) && Math.abs(byId(id)!.duration - duration) > 0.001) void retime(() => edit({ type: 'scene.patch', id, patch: { duration } })) }
export const updateScene = (id: string, patch: Partial<Pick<Scene, 'name' | 'description' | 'fit' | 'transition'>>) => void edit({ type: 'scene.patch', id, patch })
export const duplicateScene = (id: string) => void edit({ type: 'scene.duplicate', id })
export function deleteScene(id: string) {
  const s = byId(id)
  if (!s || film().scenes.length < 2) return
  void edit({ type: 'scene.delete', id }).then((ok) => { if (ok) toast(`“${s.name}” deleted`, 'info', taking()) })
}
export const redrawScene = (id: string) => void applyAgentChanges({ kind: 'regenerate', sceneId: id })
/** Cuts a scene in two. Without a moment, at the playhead. */
export function cutScene(id = get().sceneId, at = now()) {
  const p = film()
  if (!id || !byId(id)) return
  const s = byId(id)!
  if (!canCut(p, id, at)) { toast(!s.rev ? 'This scene is not drawn yet, so there is nothing to cut' : s.duration < 1 ? 'This scene is too short to cut' : 'Move a little further into the scene to cut there'); return }
  void edit({ type: 'scene.cut', id, at }).then((ok) => { if (ok) toast(`“${s.name}” is two scenes now`, 'info', taking()) })
}
export const trimScene = (id: string, by: number) => { if (Math.abs(by) > 1e-3) void retime(() => edit({ type: 'scene.trim', id, by })) }
/** Into the bin: out of the film, and kept. */
export function setAside(id: string) {
  const s = byId(id)
  if (!s) return
  if (film().scenes.length < 2) { toast('A film needs at least one scene'); return }
  void retime(() => edit({ type: 'scene.aside', id }), `“${s.name}” is in the bin`)
}
export const bringBack = (id: string, to?: number) => { const b = film().bin?.find((x) => x.scene.id === id); if (b) void retime(() => edit({ type: 'scene.back', id, ...(to != null && { to }) }), `“${b.scene.name}” is back in the film`).then(() => selectScene(id)) }
export const sayAgain = (sceneId: string, text: string) => applyAgentChanges({ kind: 'say', sceneId, text })

/** Shows a change in the film at once, then saves it. `done: false` is for while a control is still moving. Nothing in place of a property brings back what was drawn. */
export function updateElementProperty(sceneId: string, element: string, patch: OverridePatch, opt: { done?: boolean; reload?: boolean } = {}) {
  const s = byId(sceneId)
  if (!s || (s.marks[element]?.locked && !('hidden' in patch))) return
  player.override(sceneId, element, Object.fromEntries(Object.entries({ ...s.overrides[element], ...patch }).filter(([, v]) => v != null)))
  const op = { type: 'scene.override' as const, id: sceneId, element, patch }
  if (opt.done === false) draftOp(op)
  else void edit(op, { live: !opt.reload, merge: `${sceneId}.${element}.${Object.keys(patch).join()}` })
}
export const updateAudioClip = (id: string, patch: Partial<AudioClip>) => void edit({ type: 'audio.patch', id, patch }, { merge: `${id}.${Object.keys(patch).join()}` })
export const updateCaption = (id: string, patch: Partial<Caption>) => void edit({ type: 'caption.patch', id, patch }, { merge: `${id}.${Object.keys(patch).join()}` })

// ---- one selected clip, whatever it is --------------------------------------------------
export function splitSelected() {
  const p = film()
  const s = get().sel
  if (!s || s.kind === 'scene' || s.kind === 'element') return cutScene()
  const at = snap(now(), p.fps)
  if (!canSplit(p, s.kind, s.id, at)) { toast('Move the playhead into the selected clip to split it there'); return }
  const as = newId()
  void edit({ type: 'split', what: s.kind, id: s.id, at, as })
  set({ sel: { kind: s.kind, id: as } })
}
export function deleteSelected() {
  const s = get().sel
  if (!s) return
  if (s.kind === 'audio') void edit({ type: 'audio.delete', id: s.id })
  if (s.kind === 'caption') void edit({ type: 'caption.delete', id: s.id })
  if (s.kind === 'layer') void edit({ type: 'layer.delete', id: s.id })
  if (s.kind === 'scene') deleteScene(s.id)
  if (s.kind === 'element') void edit({ type: 'scene.override', id: s.sceneId, element: s.id, patch: { hidden: true } })
}
type Piece = { kind: 'audio'; what: AudioClip } | { kind: 'caption'; what: Caption } | { kind: 'layer'; what: Layer }
/** What was copied last. It can go into another film of the same app only when that has its files, so it stays with its own. */
let held: (Piece & { film: string }) | null = null
function piece(): Piece | null {
  const p = film()
  const s = get().sel
  if (s?.kind === 'audio') { const what = p.audio.find((x) => x.id === s.id); return what ? { kind: 'audio', what } : null }
  if (s?.kind === 'caption') { const what = p.captions.find((x) => x.id === s.id); return what ? { kind: 'caption', what } : null }
  if (s?.kind === 'layer') { const what = p.layers.find((x) => x.id === s.id); return what ? { kind: 'layer', what } : null }
  return null
}
function put(x: Piece, at: number) {
  const p = film()
  const id = newId()
  const start = Math.max(0, Math.min(at, totalDuration(p) - 0.1))
  if (x.kind === 'audio') void edit({ type: 'audio.add', clip: { ...x.what, id, ...anchor(p, start, !!x.what.sceneId) } })
  if (x.kind === 'caption') void edit({ type: 'caption.add', caption: { ...x.what, id, ...anchor(p, start, true) } })
  if (x.kind === 'layer') void edit({ type: 'layer.add', layer: { ...x.what, id, start, locked: false } })
  set({ sel: { kind: x.kind, id } })
}
/** Right after the one that is selected. */
export function duplicateSelected() {
  const x = piece()
  if (x) put(x, (x.kind === 'layer' ? x.what.start : absStart(film(), x.what)) + x.what.duration)
  else if (get().sel?.kind === 'scene') duplicateScene(get().sel!.id)
}
export function copySelected() { const x = piece(); if (x) { held = { ...x, film: film().id }; toast('Copied. Paste puts it at the playhead') } return !!x }
export function pasteHeld() {
  if (!held) return
  if (held.film !== film().id && (held.kind === 'audio' || (held.kind === 'layer' && held.what.file))) { toast('Sounds and pictures can be pasted inside their own film. Use the library to take them along'); return }
  put(held, now())
}

// ---- selection, the clock and playback --------------------------------------------
/** The first moment a scene is seen without the one before it. */
const entered = (s: Scene, first: boolean) => (first || s.transition.type === 'cut' ? 0 : Math.min(s.transition.duration, s.duration / 2))
/** Select a scene and rest the film on it. Every mode, the clock and the timeline follow. */
export function selectScene(id: string, sel: Selection | null = { kind: 'scene', id }) {
  const p = film()
  const s = byId(id)
  if (!s) return
  const { t, rest } = usePlayer.getState()
  const from = sceneStart(p, id)
  if (get().sceneId === id && rest && t >= from && t < from + s.duration) { set({ sel }); return }
  set({ sceneId: id, sel })
  player.seek(from + entered(s, p.scenes[0].id === id) + 0.5 / p.fps, true)
}
export function stepScene(by: number) {
  const list = film().scenes
  const next = list[list.findIndex((s) => s.id === get().sceneId) + by]
  if (next) selectScene(next.id)
}
/** Move the playhead. The selected scene follows it. */
export function goTo(t: number) {
  const p = film()
  const to = Math.max(0, Math.min(t, totalDuration(p)))
  player.seek(to)
  const s = sceneAt(p, to)
  if (s && s.id !== get().sceneId) set({ sceneId: s.id, ...(['scene', 'element'].includes(get().sel?.kind ?? '') ? { sel: { kind: 'scene', id: s.id } } : {}) })
}
/** To the moment a note is about. */
export function goToMoment(sceneId: string, t = 0) { const p = film(); const s = byId(sceneId); if (s) goTo(sceneStart(p, sceneId) + Math.min(Math.max(t, 0.5 / p.fps), s.duration - 1 / p.fps)) }
export function togglePlay(scope = get().playScope) {
  const { playing, t, rest } = usePlayer.getState()
  if (playing) return player.pause()
  const p = film()
  if (!p.scenes.some((x) => x.rev > 0)) return
  const s = byId(get().sceneId)
  const total = totalDuration(p)
  if (scope === 'scene' && s) {
    const start = sceneStart(p, s.id)
    const end = start + s.duration
    if (rest || t < start || t > end - 0.08) player.seek(start)
    return player.play(end)
  }
  if (rest && s) player.seek(sceneStart(p, s.id))
  if (usePlayer.getState().t > total - 0.08) player.seek(0)
  player.play()
}
export function playScene(id: string) {
  const p = film()
  const s = byId(id)
  if (!s?.rev) return
  if (get().sceneId !== id) selectScene(id)
  player.seek(sceneStart(p, id))
  player.play(sceneStart(p, id) + s.duration)
}
export const setCinema = (on: boolean) => set({ cinema: on })
