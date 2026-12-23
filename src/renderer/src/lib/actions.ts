import type { SceneAction } from '../../../shared/api'
import type { AudioClip, Caption, Override, Scene } from '../../../shared/model'
import { sceneAt, sceneStart, syncWarning, thumbAt, thumbTime, totalDuration } from '../../../shared/timing'
import { attempt } from './bridge'
import { moveStrip } from './place'
import { player, usePlayer } from './player'
import { draftOp, edit, get, set, toast, type Selection } from './store'

/** Every change to the film, from either view, goes through one of these. */
export const film = () => get().live!.project
const byId = (id: string | null) => film().scenes.find((s) => s.id === id)
export const undo = () => void attempt('project.undo', { id: film().id })
export const redo = () => void attempt('project.redo', { id: film().id })
export const createSnapshot = async (label: string) => { if ((await attempt('project.snapshot', { id: film().id, label })) !== null) toast('Version kept') }
export const applyAgentChanges = (action: SceneAction) => attempt('project.act', { id: film().id, action })

/** Order and length changes can pull sound away from the picture. Say so, with a way back. */
async function retime(run: () => Promise<void>) {
  const before = film()
  await run()
  const live = get().live
  const w = live && live.project.id === before.id ? syncWarning(before, live.project) : null
  if (w) toast(w, 'info', { label: 'Undo', run: undo })
}
export const reorderScene = (id: string, to: number) => { const i = film().scenes.findIndex((s) => s.id === id); if (to !== i && to >= 0 && to < film().scenes.length) void retime(() => edit({ type: 'scene.move', id, to })) }
export const updateSceneDuration = (id: string, duration: number) => { if (byId(id) && Math.abs(byId(id)!.duration - duration) > 0.001) void retime(() => edit({ type: 'scene.patch', id, patch: { duration } })) }
export const updateScene = (id: string, patch: Partial<Pick<Scene, 'name' | 'description' | 'fit' | 'transition'>>) => void edit({ type: 'scene.patch', id, patch })
export const duplicateScene = (id: string) => void edit({ type: 'scene.duplicate', id })
export function deleteScene(id: string) {
  const s = byId(id)
  if (!s || film().scenes.length < 2) return
  void edit({ type: 'scene.delete', id }).then(() => { if (!byId(id)) toast(`“${s.name}” deleted`, 'info', { label: 'Undo', run: undo }) })
}
export const redrawScene = (id: string) => void applyAgentChanges({ kind: 'regenerate', sceneId: id })
/** Shows a change in the film at once, then saves it. `done: false` is for while a control is still moving. */
export function updateElementProperty(sceneId: string, element: string, patch: Override, opt: { done?: boolean; reload?: boolean } = {}) {
  const s = byId(sceneId)
  if (!s || (s.marks[element]?.locked && !('hidden' in patch))) return
  player.override(sceneId, element, { ...s.overrides[element], ...patch })
  const op = { type: 'scene.override' as const, id: sceneId, element, patch }
  if (opt.done === false) draftOp(op)
  else void edit(op, { live: !opt.reload, merge: `${sceneId}.${element}.${Object.keys(patch).join()}` })
}
export const updateAudioClip = (id: string, patch: Partial<AudioClip>) => void edit({ type: 'audio.patch', id, patch }, { merge: `${id}.${Object.keys(patch).join()}` })
export const updateCaption = (id: string, patch: Partial<Caption>) => void edit({ type: 'caption.patch', id, patch }, { merge: `${id}.${Object.keys(patch).join()}` })

// ---- selection, the clock and playback --------------------------------------------
/** Select a scene and rest the film on its still. Both views, the clock and the timeline follow. */
export function selectScene(id: string, sel: Selection | null = { kind: 'scene', id }) {
  const p = film()
  const s = byId(id)
  if (!s) return
  const { sceneId, view, layout, thumbs } = get()
  const { t, rest } = usePlayer.getState()
  const left = byId(sceneId)
  const local = left ? t - sceneStart(p, left.id) : 0
  if (sceneId === id && rest) { set({ sel }); return }
  // Leave the old scene's still on the moment that was showing, so nothing jumps when the strip starts to move.
  set({ sceneId: id, sel, scope: get().scope === 'layer' ? 'scene' : get().scope, thumbs: left && !rest && local >= 0 && local < left.duration ? { ...thumbs, [left.id]: thumbAt(left.duration, local) } : thumbs })
  if (view === 'director' && layout === 'strip' && sceneId !== id) moveStrip()
  if (s.rev > 0) player.seek(sceneStart(p, id) + thumbTime(s.duration, p.fps, get().thumbs[id] ?? 6), true)
  else player.seek(sceneStart(p, id) + 0.001, true)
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
export function togglePlay(scope = get().playScope) {
  const { playing, t, rest } = usePlayer.getState()
  if (playing) return player.pause()
  const p = film()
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
export const setCinema = (on: boolean) => { set({ cinema: on }); void attempt('window.full', { on }) }
/** Open the composer with something already in focus. */
export function askClaude(scope: 'layer' | 'scene' | 'film') {
  set({ scope, drawer: true })
  setTimeout(() => document.querySelector<HTMLTextAreaElement>('.composer textarea')?.focus(), 60)
}
