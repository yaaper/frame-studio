import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { sceneAt, sceneStart, thumbTime } from '../../../shared/timing'
import { selectScene, togglePlay } from '../lib/actions'
import { fitIn, placeFilm, usePlace, type Rect, type Spot } from '../lib/place'
import { attach, hear, player, usePlayer } from '../lib/player'
import { get, set, useProject, useStudio } from '../lib/store'
import { Blank } from '../ui/frame'
import { Handles } from './Handles'
import { reel } from '../lib/host'

/** Tell the film where this view wants it. `shape` turns the space that was measured into the space the film may use. */
export function useSpot(spot: Spot, ref: RefObject<HTMLElement | null>, active: boolean, shape: (r: Rect) => Rect = (r) => r, deps: unknown[] = []) {
  useLayoutEffect(() => {
    const el = ref.current
    const floor = el?.closest('.floor')
    if (!el || !floor || !active) return
    const tell = () => {
      const a = el.getBoundingClientRect()
      const b = floor.getBoundingClientRect()
      if (a.width > 1 && a.height > 1) placeFilm(spot, shape({ x: a.x - b.x, y: a.y - b.y, w: a.width, h: a.height }))
    }
    tell()
    const o = new ResizeObserver(tell)
    o.observe(el)
    o.observe(floor)
    return () => o.disconnect()
  }, [active, spot, ...deps])
}

/** Two pages overlap for a moment: the one you see, and its newer copy getting ready behind it. */
function Film() {
  const p = useProject()
  const film = useStudio((s) => s.live!.film)
  const drawn = p.scenes.some((s) => s.rev > 0)
  const [pages, setPages] = useState<number[]>([])
  const [shown, setShown] = useState<number | null>(null)
  const refs = useRef(new Map<number, HTMLIFrameElement>())
  useEffect(() => { if (drawn) setPages((l) => (l.includes(film) ? l : [...l.filter((x) => x === shown), film])) }, [film, drawn])
  useEffect(() => {
    const next = pages[pages.length - 1]
    const h = (e: MessageEvent) => hear(e, next !== shown ? (refs.current.get(next) ?? null) : null, () => {
      attach(refs.current.get(next) ?? null)
      setShown(next)
      setTimeout(() => setPages((l) => l.filter((x) => x >= next)), 60)
    })
    addEventListener('message', h)
    return () => removeEventListener('message', h)
  }, [pages, shown])
  useEffect(() => () => player.reset(), [])
  return <>{pages.map((n) => (
    <iframe key={n} ref={(el) => { if (el) refs.current.set(n, el); else refs.current.delete(n) }} title="Film preview" sandbox="allow-scripts" allow="autoplay" tabIndex={-1} src={reel(`p-${p.id}`, `film.html?v=${n}`)} data-on={n === shown || undefined} style={{ width: p.width, height: p.height }} />
  ))}</>
}
/** Where phones put their own buttons and text over a tall film, and the usual margins for the other shapes. */
function Guides({ tall }: { tall: boolean }) {
  return <svg className="guides" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{tall ? <><rect x="6" y="11" width="78" height="67" /><path d="M0 11h100M0 78h100M84 11v67" /></> : <><rect x="5" y="5" width="90" height="90" /><rect x="10" y="10" width="80" height="80" /></>}<path d="M50 47v6M47 50h6" /></svg>
}

/** The one live film. It stays in this place in the document for as long as the project is open. */
export function Stage() {
  const p = useProject()
  const filmNo = useStudio((s) => s.live!.film)
  const view = useStudio((s) => s.view)
  const sceneId = useStudio((s) => s.sceneId)
  const { spot, rect, gliding, moving, zoom, pan, guides } = usePlace()
  const ready = usePlayer((s) => s.ready)
  const playing = usePlayer((s) => s.playing)
  const still = usePlayer((s) => (s.playing ? -1 : s.t))
  const here = usePlayer((s) => sceneAt(p, s.t)?.id ?? null)
  const length = usePlayer((s) => s.duration)
  const scene = useMemo(() => p.scenes.find((s) => s.id === here) ?? null, [p, here])
  const drawn = !!scene?.rev

  // The first page of the film rests on the selected scene's still.
  useEffect(() => { if (ready && usePlayer.getState().rest && get().sceneId) selectScene(get().sceneId!, get().sel); if (ready) rest() }, [ready])
  const rest = () => { const s = p.scenes.find((x) => x.id === get().sceneId); if (s?.rev && usePlayer.getState().rest) player.seek(sceneStart(p, s.id) + thumbTime(s.duration, p.fps, get().thumbs[s.id] ?? 6), true) }
  // When scenes change length or order, stay on the same moment of the same scene.
  const was = useRef(new Map<string, [number, number]>())
  const plan = p.scenes.map((s) => `${s.id}:${s.duration}`).join()
  useLayoutEffect(() => {
    const id = get().sceneId
    const old = id ? was.current.get(id) : undefined
    const s = p.scenes.find((x) => x.id === id)
    was.current = new Map(p.scenes.map((x) => [x.id, [sceneStart(p, x.id), x.duration]]))
    if (!old || !s) return
    const { t, rest: resting, playing: on } = usePlayer.getState()
    const now = sceneStart(p, s.id)
    if (on || (Math.abs(now - old[0]) < 1e-4 && Math.abs(s.duration - old[1]) < 1e-4)) return
    if (resting) rest()
    else player.seek(now + Math.min(s.duration - 1 / p.fps, Math.max(0, t - old[0])))
  }, [plan])
  useEffect(() => { if (view === 'editor' && !playing && ready) { const k = setTimeout(() => player.look(here), 25); return () => clearTimeout(k) } }, [view, playing, ready, still, here, filmNo, length])
  // While the film plays, the selected scene is the one you are watching.
  useEffect(() => { if (playing && here && here !== get().sceneId) set({ sceneId: here, ...(get().sel && ['scene', 'element'].includes(get().sel!.kind) ? { sel: { kind: 'scene', id: here } } : {}) }) }, [playing, here])

  const at = rect ? fitIn(rect, p.width, p.height, spot === 'editor' ? zoom : null, spot === 'editor' ? pan : undefined) : null
  const show = ready && drawn && !moving && (spot !== 'desk' || playing || gliding)
  const hold = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const selected = p.scenes.find((s) => s.id === sceneId)
  return (
    <div className="stage" data-spot={spot} aria-label="Preview" role="region" onWheel={(e) => {
      if (spot !== 'editor' || !at || !rect) return
      if (e.ctrlKey) {
        const next = Math.min(2, Math.max(0.05, at.k * (e.deltaY < 0 ? 1.12 : 0.89)))
        const floor = e.currentTarget.getBoundingClientRect()
        const cx = e.clientX - floor.x - (rect.x + rect.w / 2)
        const cy = e.clientY - floor.y - (rect.y + rect.h / 2)
        usePlace.setState({ zoom: +next.toFixed(3), pan: { x: cx - ((cx - pan.x) * next) / at.k, y: cy - ((cy - pan.y) * next) / at.k } })
      } else if (zoom != null) usePlace.setState({ pan: { x: pan.x - e.deltaX, y: pan.y - e.deltaY } })
    }}>
      {spot === 'editor' && rect && <div className="catch" style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); hold.current = { x: e.clientX - pan.x, y: e.clientY - pan.y, moved: false } }}
        onPointerMove={(e) => { const h = hold.current; if (!h || zoom == null) return; const next = { x: e.clientX - h.x, y: e.clientY - h.y }; if (h.moved || Math.hypot(next.x - pan.x, next.y - pan.y) > 3) { h.moved = true; usePlace.setState({ pan: next }) } }} onPointerUp={() => { if (hold.current && !hold.current.moved) set({ sel: null }); hold.current = null }} />}
      <div className="screen" data-glide={gliding || undefined} data-show={show || undefined} style={{ width: p.width, height: p.height, transform: at ? `translate(${at.x}px, ${at.y}px) scale(${at.k})` : undefined }}><Film /></div>
      {at && !gliding && !moving && (
        <div className="over" style={{ left: at.x, top: at.y, width: at.w, height: at.h }}>
          {spot === 'editor' && !drawn && <span className="cel cel-bare">{scene ? <Blank n={p.scenes.indexOf(scene) + 1} s={scene} /> : null}</span>}
          {spot === 'editor' && drawn && !ready && <span className="cel cel-bare" />}
          {spot === 'editor' && drawn && ready ? <Handles k={at.k} /> : show && <button type="button" className="screen-hit" aria-label={playing ? 'Pause' : 'Play'} tabIndex={-1} onClick={() => togglePlay()} />}
          {guides && spot === 'editor' && <Guides tall={p.height > p.width * 1.2} />}
          {scene?.state === 'generating' && drawn && spot !== 'desk' && <i className="busy-line" title={`${selected?.name ?? 'This scene'} is being drawn again. This is the version from before.`} />}
        </div>
      )}
    </div>
  )
}
