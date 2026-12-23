import { create } from 'zustand'

export interface Box { id: string; x: number; y: number; w: number; h: number; text: string | null; line?: string | null }
interface Player { t: number; playing: boolean; ready: boolean; duration: number; boxes: Box[]; boxScene: string | null; error: string | null; muted: boolean; rate: number; /** Resting on a scene's still, not on a moment someone chose. Play starts that scene from its beginning. */ rest: boolean }
export const usePlayer = create<Player>(() => ({ t: 0, playing: false, ready: false, duration: 0, boxes: [], boxScene: null, error: null, muted: false, rate: 1, rest: true }))
const set = usePlayer.setState
const get = usePlayer.getState

let frame: HTMLIFrameElement | null = null
const post = (m: object) => frame?.contentWindow?.postMessage({ rm: 1, ...m }, '*')

/** The film moves on the window's frames. By itself, an embedded page may only get every second one. */
let beating = false
usePlayer.subscribe((s) => {
  if (!s.playing || beating) return
  beating = true
  const beat = () => { if (!get().playing) { beating = false; return } post({ type: 'beat' }); requestAnimationFrame(beat) }
  requestAnimationFrame(beat)
})

/** One film page is on screen at a time. It is swapped for a newer one without losing the moment. */
export function attach(next: HTMLIFrameElement | null) {
  const { t, playing, muted } = get()
  const was = frame
  if (was && was !== next && playing) was.contentWindow?.postMessage({ rm: 1, type: 'pause' }, '*')
  frame = next
  if (!next) return
  post({ type: 'mute', muted })
  post({ type: 'seek', t })
  if (playing) post({ type: 'play', rate: get().rate })
}
export const player = {
  play(until?: number) { set({ playing: true, rest: false }); post({ type: 'play', rate: get().rate, until }) },
  pause() { set({ playing: false }); post({ type: 'pause' }) },
  seek(t: number, rest = false) {
    const to = Math.max(0, Math.min(t, get().duration || t))
    set({ t: to, playing: false, rest })
    post({ type: 'seek', t: to })
  },
  mute(muted: boolean) { set({ muted }); post({ type: 'mute', muted }) },
  rate(rate: number) { set({ rate }); if (get().playing) { post({ type: 'pause' }); post({ type: 'play', rate }) } },
  override(sceneId: string, id: string, value: object) { post({ type: 'override', sceneId, id, value }) },
  layer(id: string, style: object) { post({ type: 'layer', id, style }) },
  look(sceneId: string | null) { post({ type: 'elements', sceneId }) },
  reset() { frame = null; set({ t: 0, playing: false, ready: false, duration: 0, boxes: [], boxScene: null, error: null, rest: true }) }
}
/** Messages from the film page. Only the page on screen is listened to, and only known shapes. */
export function hear(e: MessageEvent, pending: HTMLIFrameElement | null, onReady: () => void) {
  const m = e.data
  if (!m || m.rm !== 1) return
  if (pending && e.source === pending.contentWindow) { if (m.type === 'ready') { set({ ready: true, duration: Number(m.duration) || 0, error: m.errors?.[0]?.message ?? null }); onReady() } return }
  if (!frame || e.source !== frame.contentWindow) return
  if (m.type === 'time' && Number.isFinite(m.t)) set({ t: m.t, playing: !!m.playing })
  else if (m.type === 'elements' && Array.isArray(m.list)) set({ boxes: m.list.filter((b: Box) => typeof b.id === 'string' && Number.isFinite(b.x) && Number.isFinite(b.w)), boxScene: m.sceneId })
  else if (m.type === 'error') set({ error: String(m.error?.message ?? m.error) })
}
