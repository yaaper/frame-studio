import { create } from 'zustand'

/**
 * There is one live film page, and it is never taken out of the document. Each view says where the film should be,
 * and the film glides there. That is all a change of view is, so nothing reloads and nothing is lost.
 */
export type Spot = 'strip' | 'desk' | 'editor' | 'cinema'
export interface Rect { x: number; y: number; w: number; h: number }
interface Place {
  spot: Spot
  rect: Rect | null
  /** On its way from one view to another. */
  gliding: boolean
  /** The filmstrip is moving, so stills stand in for the film. */
  moving: boolean
  zoom: number | null
  pan: { x: number; y: number }
  guides: boolean
  outlines: boolean
}
export const usePlace = create<Place>(() => ({ spot: 'strip', rect: null, gliding: false, moving: false, zoom: null, pan: { x: 0, y: 0 }, guides: false, outlines: false }))
export const calm = () => document.documentElement.dataset.motion === 'less' || matchMedia('(prefers-reduced-motion: reduce)').matches
export const GLIDE = 330
export const STEP = 300

let glide = 0
let step = 0
const same = (a: Rect | null, b: Rect) => !!a && Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.w - b.w) < 0.5 && Math.abs(a.h - b.h) < 0.5
export function placeFilm(spot: Spot, rect: Rect) {
  const s = usePlace.getState()
  if (s.spot === spot) { if (!same(s.rect, rect)) usePlace.setState({ rect }); return }
  const go = !!s.rect && !calm()
  clearTimeout(glide)
  usePlace.setState({ spot, rect, gliding: go, moving: false, pan: { x: 0, y: 0 } })
  if (go) glide = window.setTimeout(() => usePlace.setState({ gliding: false }), GLIDE)
}
export function moveStrip() {
  clearTimeout(step)
  usePlace.setState({ moving: true })
  step = window.setTimeout(() => usePlace.setState({ moving: false }), calm() ? 70 : STEP)
}
/** The largest the film can be inside a space, in its own shape. */
export function fitIn(r: Rect, w: number, h: number, zoom: number | null = null, pan = { x: 0, y: 0 }) {
  const k = zoom ?? Math.max(0.03, Math.min(r.w / w, r.h / h))
  return { k, w: w * k, h: h * k, x: r.x + (r.w - w * k) / 2 + pan.x, y: r.y + (r.h - h * k) / 2 + pan.y }
}
