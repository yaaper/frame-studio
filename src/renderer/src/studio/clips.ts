import type { LibraryItem } from '../../../shared/api'
import type { AudioKind } from '../../../shared/model'
import { styleById } from '../../../shared/styles'
import { anchor, totalDuration } from '../../../shared/timing'
import { attempt } from '../lib/bridge'
import { usePlayer } from '../lib/player'
import { edit, get, set, toast } from '../lib/store'
import { newId } from '../lib/wishes'

/** Everything that puts something new onto the timeline. */
export const now = () => usePlayer.getState().t
export function addTitle() {
  const p = get().live!.project
  const total = totalDuration(p)
  const start = Math.min(now(), Math.max(0, total - 1))
  const id = newId()
  const light = p.brief.style === 'ink-line' || p.brief.style === 'pencil-sketch' || p.brief.style === 'stickman'
  void edit({ type: 'layer.add', layer: { id, kind: 'text', name: 'Title', text: 'Your title', file: null, start, duration: Math.min(3, total - start), x: p.width / 2, y: Math.round(p.height * 0.18), width: Math.round(p.width * 0.84), fontSize: Math.round(p.width * 0.09), font: styleById(p.brief.style).fonts[0].family, color: light ? '#1d1f1e' : '#ffffff', rotation: 0, opacity: 1, enter: 'rise', weight: 700, align: 'center', stroke: null, strokeWidth: 8, background: null, hidden: false, locked: false } })
  set({ sel: { kind: 'layer', id } })
}
export function addCaption() {
  const p = get().live!.project
  const id = newId()
  void edit({ type: 'caption.add', caption: { id, text: 'New caption', duration: 2, ...anchor(p, Math.min(now(), Math.max(0, totalDuration(p) - 0.5)), true) } })
  set({ sel: { kind: 'caption', id } })
}
export async function bringSound(kind: AudioKind) {
  const r = await attempt('audio.import', { id: get().live!.project.id, kind, at: kind === 'music' ? 0 : now() })
  if (r?.added) toast(r.added === 1 ? 'Added to the timeline' : `${r.added} sounds added`)
}
export async function bringPicture() {
  const r = await attempt('layer.image', { id: get().live!.project.id, at: now() })
  if (r?.added) toast(r.added === 1 ? 'Added over the film' : `${r.added} pictures added`)
}
export const placeItem = (i: Pick<LibraryItem, 'id' | 'kind'>, at: number) => attempt(...(i.kind === 'image' ? ['layer.image', { id: get().live!.project.id, at, item: i.id }] as const : ['audio.use', { id: get().live!.project.id, item: i.id, at }] as const) as ['audio.use', { id: string; item: string; at: number }])
