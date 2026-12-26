import { useRef, useState, type PointerEvent as PE } from 'react'
import type { Scene, Wish } from '../../../shared/model'
import { sceneStart } from '../../../shared/timing'
import { togglePlay } from '../lib/actions'
import { player, usePlayer } from '../lib/player'
import { useProject } from '../lib/store'
import { startWish, useWishes } from '../lib/wishes'
import { chance, curve, pairs, ring } from './hand'

const NEAR = 0.9
/** The line around a place, in a picture of w by h. A note that was made by pointing gets a ring as well. */
export function lineOf(n: Wish, w: number, h: number): string | null {
  if (n.ink?.length) return curve(pairs(n.ink, w, h))
  if (!n.spot) return null
  const m = Math.min(w, h)
  const [a, b] = n.spot.w > 0 ? [n.spot.w * w * 1.12, n.spot.h * h * 1.12] : [m * 0.24, m * 0.22]
  return ring((n.spot.x + n.spot.w / 2) * w - a / 2, (n.spot.y + n.spot.h / 2) * h - b / 2, a, b, chance(n.id))
}
/** A pencil on the picture. A line around something becomes a mark, and a plain click plays or stops the film. */
export function Pencil({ w, h, scene }: { w: number; h: number; scene: Scene }) {
  const p = useProject()
  const from = sceneStart(p, scene.id)
  const notes = useWishes().filter(({ w: n }) => n.sceneId === scene.id && (n.spot || n.ink) && n.state !== 'done')
  const near = usePlayer((s) => notes.filter(({ w: n }) => n.t == null || Math.abs(s.t - from - n.t) < NEAR).map(({ w: n }) => n.id).join()).split(',')
  const [line, setLine] = useState<number[] | null>(null)
  const hold = useRef<{ x: number; y: number; ink: number[] } | null>(null)
  const at = (e: PE) => { const r = e.currentTarget.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height] as const }
  const move = (e: PE) => {
    const d = hold.current
    if (!d) return
    if (!line && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return
    if (!line) player.pause()
    const [x, y] = at(e)
    const [a, b] = d.ink.slice(-2)
    if (Math.hypot(x - a, y - b) > 0.007) d.ink.push(+x.toFixed(4), +y.toFixed(4))
    setLine([...d.ink])
  }
  const up = () => {
    const d = hold.current
    hold.current = null
    setLine(null)
    if (!d) return
    if (!line) return togglePlay()
    if (d.ink.length < 10) return
    // A long line keeps its shape with fewer points.
    const every = Math.ceil(d.ink.length / 240)
    const ink = d.ink.filter((_, i) => Math.floor(i / 2) % every === 0)
    const xs = ink.filter((_, i) => i % 2 === 0)
    const ys = ink.filter((_, i) => i % 2 === 1)
    const four = (v: number) => +Math.min(1, Math.max(0, v)).toFixed(4)
    const [x, y] = [four(Math.min(...xs)), four(Math.min(...ys))]
    startWish({ sceneId: scene.id, t: +Math.max(0, usePlayer.getState().t - from).toFixed(3), ink, spot: { x, y, w: four(four(Math.max(...xs)) - x), h: four(four(Math.max(...ys)) - y) } })
  }
  return (
    <div className="ms-film" aria-label="The film. Draw around what should change" onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); const [x, y] = at(e); hold.current = { x: e.clientX, y: e.clientY, ink: [x, y] } }} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { hold.current = null; setLine(null) }}>
      <svg width={w} height={h} aria-hidden="true">{notes.filter(({ w: n }) => near.includes(n.id)).map(({ w: n }) => <path key={n.id} d={lineOf(n, w, h) ?? ''} />)}{line && <path d={curve(pairs(line, w, h))} />}</svg>
    </div>
  )
}
