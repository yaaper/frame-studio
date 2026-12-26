import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as PE } from 'react'
import type { Scene, Wish } from '../../../shared/model'
import { sceneStart } from '../../../shared/timing'
import { player, usePlayer, type Box } from '../lib/player'
import { get, set, useProject, useStudio } from '../lib/store'
import { goToMoment } from '../lib/actions'
import { dropWish, endWish, patchWish, startWish, unguessed, useWishes } from '../lib/wishes'
import { Button, Menu } from '../ui/controls'
import { Icon } from '../ui/icons'
import { NoteFiles, NoteText, Quick } from './notes'

type Spot = NonNullable<Wish['spot']>
/** A note is seen this long before and after its moment. */
const NEAR = 1.3
const share = (v: number) => Math.min(1, Math.max(0, v))
/** What lies under a place in the picture, the best guess first. Someone who points at a face means the face, not the room behind it. */
export function partsAt(boxes: Box[], s: Scene, spot: Spot, w: number, h: number): Box[] {
  const drawn = boxes.filter((b) => { const e = s.elements.find((x) => x.id === b.id); return e && e.type !== 'background' && b.w > 3 && b.h > 3 && !s.overrides[b.id]?.hidden })
  const [x, y, x2, y2] = [spot.x * w, spot.y * h, (spot.x + spot.w) * w, (spot.y + spot.h) * h]
  if (spot.w > 0 || spot.h > 0) {
    const fit = (b: Box) => { const a = Math.max(0, Math.min(x2, b.x + b.w) - Math.max(x, b.x)) * Math.max(0, Math.min(y2, b.y + b.h) - Math.max(y, b.y)); return a / (b.w * b.h + (x2 - x) * (y2 - y) - a) }
    return drawn.map((b) => [fit(b), b] as const).filter(([k]) => k > 0.12).sort((a, b) => b[0] - a[0]).map(([, b]) => b)
  }
  return drawn.filter((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h).sort((a, b) => a.w * a.h - b.w * b.h)
}
export const nameOf = (s: Scene, id: string) => s.marks[id]?.name ?? s.elements.find((e) => e.id === id)?.name ?? id

/** What a note with a place is about: the parts that lie there, and the one that was chosen. */
export function useParts(w: Wish, scene: Scene | undefined) {
  const p = useProject()
  const boxes = usePlayer((s) => (scene && s.boxScene === scene.id ? s.boxes : null))
  const at = usePlayer((s) => s.boxT)
  const under = useMemo(() => (scene && w.spot && boxes ? partsAt(boxes, scene, w.spot, p.width, p.height).slice(0, 3) : []), [boxes, w.spot, scene?.id])
  // What lies there is known a moment after the film stopped. The best guess is taken then, once, and never changes by itself.
  useEffect(() => {
    if (!unguessed.has(w.id) || !scene || !boxes || Math.abs(at - sceneStart(p, scene.id) - (w.t ?? 0)) > 0.02) return
    unguessed.delete(w.id)
    if (w.state === 'written' && !w.element && under[0]) void patchWish(w.id, { element: under[0].id })
  }, [under, at])
  return { under, pick: (id: string | null) => { unguessed.delete(w.id); void patchWish(w.id, { element: id }) } }
}
/** The small window that opens where you pointed: what it is about, what should change, and the wishes that come up all the time. */
function Bubble({ w, scene, W, H }: { w: Wish; scene: Scene; W: number; H: number }) {
  const ref = useRef<HTMLFormElement>(null)
  const { under, pick } = useParts(w, scene)
  const cx = w.spot ? w.spot.x + w.spot.w / 2 : 0.5
  const cy = w.spot ? w.spot.y + w.spot.h / 2 : 0.4
  // It opens beside the place, never over it, and always inside the window.
  useLayoutEffect(() => {
    const el = ref.current!
    const place = () => {
      const o = el.offsetParent!.getBoundingClientRect()
      const floor = el.closest('.floor')!.getBoundingClientRect()
      // The side bar lies over the left end of the floor.
      const left = document.querySelector('.ps-film')?.getBoundingClientRect().left ?? floor.left
      const [bw, bh] = [el.offsetWidth, el.offsetHeight]
      const half = w.spot ? (w.spot.w / 2) * W + 24 : 0
      let x = w.spot ? cx * W + half : W / 2 - bw / 2
      if (o.left + x + bw > floor.right - 10) x = w.spot ? cx * W - half - bw : floor.right - 10 - bw - o.left
      x = Math.max(left + 10 - o.left, x)
      const y = Math.min(floor.bottom - 10 - bh - o.top, Math.max(floor.top + 8 - o.top, cy * H - 26))
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
    }
    place()
    const r = new ResizeObserver(place)
    r.observe(el)
    return () => r.disconnect()
  }, [cx, cy, W, H])
  const parts = scene.elements.filter((e) => e.type !== 'background')
  return (
    <form ref={ref} className="ps-bubble" role="dialog" aria-label="Note" onSubmit={(e) => { e.preventDefault(); endWish(w.id) }} onPointerDown={(e) => e.stopPropagation()}>
      {under.length > 0 ? <div className="chips" role="group" aria-label="What it is about">{under.map((b) => <button key={b.id} type="button" aria-pressed={w.element === b.id} onPointerDown={(e) => e.preventDefault()} onClick={() => pick(w.element === b.id ? null : b.id)}>{nameOf(scene, b.id)}</button>)}<button type="button" aria-pressed={!w.element} onPointerDown={(e) => e.preventDefault()} onClick={() => pick(null)}>{w.spot?.w ? 'This area' : 'Just this spot'}</button></div>
        : !w.spot && parts.length > 0 && <Menu className="ps-about" label="What it is about" items={[{ label: 'The whole picture', run: () => pick(null) }, null, ...parts.map((e) => ({ label: nameOf(scene, e.id), run: () => pick(e.id) }))]}><span>About <b>{w.element ? nameOf(scene, w.element) : 'the whole picture'}</b></span><Icon name="down" size={13} /></Menu>}
      <NoteText w={w} rows={2} placeholder={under.length || w.spot ? 'What should change here?' : 'What should change at this moment?'} />
      <Quick w={w} />
      <footer><NoteFiles w={w} /><span className="spacer" /><Button kind="quiet" onClick={() => dropWish(w.id)}>{w.text ? 'Delete' : 'Cancel'}</Button><Button kind="main" type="submit">Keep note</Button></footer>
    </form>
  )
}
/** A scene that has no picture yet has no places in it, but it can be talked about all the same. */
export function PlanNote({ w, h, scene }: { w: number; h: number; scene: Scene }) {
  const writing = useStudio((s) => s.writing)
  const mine = useWishes().find(({ w: n }) => n.id === writing && n.sceneId === scene.id && n.state === 'written')
  return mine ? <div className="ps-pins ps-plan"><Bubble key={mine.w.id} w={mine.w} scene={scene} W={w} H={h} /></div> : null
}
/** The picture as a place to point at. A click or a dragged area stops the film and opens a note there. */
export function Pins({ w, h, scene }: { w: number; h: number; scene: Scene }) {
  const p = useProject()
  const notes = useWishes()
  const writing = useStudio((s) => s.writing)
  const playing = usePlayer((s) => s.playing)
  const from = sceneStart(p, scene.id)
  const here = notes.filter(({ w: n }) => n.sceneId === scene.id && n.spot && n.state !== 'done')
  // Pins come and go with their moment. The film is only looked at here, nothing is drawn again unless a pin comes or goes.
  const near = usePlayer((s) => here.filter(({ w: n }) => n.id === writing || n.t == null || Math.abs(s.t - from - n.t) < NEAR).map(({ w: n }) => n.id).join())
  const open = notes.find(({ w: n }) => n.id === writing && n.sceneId === scene.id && n.state === 'written')
  const boxes = usePlayer((s) => (s.boxScene === scene.id ? s.boxes : null))
  const [area, setArea] = useState<Spot | null>(null)
  const [over, setOver] = useState<Box | null>(null)
  const [hint, setHint] = useState<{ x: number; y: number } | null>(null)
  const hold = useRef<{ x: number; y: number } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { if (playing) { setOver(null); if (get().writing) endWish(get().writing!) } }, [playing])
  const at = (e: PE) => { const r = box.current!.getBoundingClientRect(); return { x: share((e.clientX - r.left) / r.width), y: share((e.clientY - r.top) / r.height) } }
  const between = (a: { x: number; y: number }, b: { x: number; y: number }): Spot => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) })
  const move = (e: PE) => {
    const q = at(e)
    if (hold.current) { const a = between(hold.current, q); setArea(a.w * w > 5 || a.h * h > 5 ? a : null); setOver(null); return }
    if ((e.target as HTMLElement) !== box.current) { setOver(null); setHint(null); return }
    setHint(notes.length || writing ? null : { x: q.x * w, y: q.y * h })
    setOver(!playing && !writing && boxes ? (partsAt(boxes, scene, { ...q, w: 0, h: 0 }, p.width, p.height)[0] ?? null) : null)
  }
  const up = (e: PE) => {
    const a = hold.current
    hold.current = null
    setArea(null)
    if (!a) return
    const s = between(a, at(e))
    const spot = s.w * w > 14 && s.h * h > 14 ? s : { ...a, w: 0, h: 0 }
    const four = (v: number) => +v.toFixed(4)
    startWish({ sceneId: scene.id, t: four(Math.max(0, usePlayer.getState().t - from)), spot: { x: four(spot.x), y: four(spot.y), w: four(spot.w), h: four(spot.h) } })
  }
  const k = w / p.width
  return (
    <div className="ps-pins" ref={box} aria-label="The film. Click what should change" onPointerDown={(e) => { if (e.button || e.target !== box.current) return; e.currentTarget.setPointerCapture(e.pointerId); player.pause(); setHint(null); hold.current = at(e) }} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { hold.current = null; setArea(null) }} onPointerLeave={() => { setHint(null); setOver(null) }}>
      {over && <span className="ps-over" style={{ left: over.x * k, top: over.y * k, width: over.w * k, height: over.h * k }}><b>{nameOf(scene, over.id)}</b></span>}
      {area && <i className="ps-area" style={{ left: `${area.x * 100}%`, top: `${area.y * 100}%`, width: `${area.w * 100}%`, height: `${area.h * 100}%` }} />}
      {here.filter(({ w: n }) => near.split(',').includes(n.id)).map(({ w: n, n: number }) => <span key={n.id} className="ps-pin" data-on={writing === n.id || undefined} data-state={n.state}>
        {n.spot!.w > 0 && <i className="ps-area" style={{ left: `${n.spot!.x * 100}%`, top: `${n.spot!.y * 100}%`, width: `${n.spot!.w * 100}%`, height: `${n.spot!.h * 100}%` }} />}
        <button type="button" style={{ left: `${(n.spot!.w > 0 ? n.spot!.x : n.spot!.x) * 100}%`, top: `${n.spot!.y * 100}%` }} aria-label={`Note ${number}: ${n.text || 'being written'}`} title={n.text} onClick={() => { if (n.state === 'written') set({ writing: n.id }); else goToMoment(scene.id, n.t) }}>{number}</button></span>)}
      {hint && <span className="ps-hint" style={{ transform: `translate(${hint.x}px, ${hint.y}px)` }} data-left={hint.x > w * 0.55 || undefined}>Click what you want to change</span>}
      {open && <Bubble key={open.w.id} w={open.w} scene={scene} W={w} H={h} />}
    </div>
  )
}
