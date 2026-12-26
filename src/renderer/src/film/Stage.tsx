import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { Scene } from '../../../shared/model'
import { sceneAt, sceneStart } from '../../../shared/timing'
import { redrawScene, selectScene, togglePlay } from '../lib/actions'
import { reel } from '../lib/host'
import { fitIn, placeFilm, usePlace, type Rect, type Spot } from '../lib/place'
import { attach, hear, player, usePlayer } from '../lib/player'
import { get, set, useProject, useStudio } from '../lib/store'
import { wordsOf } from '../lib/words'
import { Pins, PlanNote } from '../modes/Pins'
import { Pencil } from '../modes/Pencil'
import { Handles } from '../studio/Handles'
import { Button } from '../ui/controls'
import { planOf, Still, stillUrl } from '../ui/frame'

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
/** What stands where the picture will be: what is going to be seen and heard, and how far it is. */
function Waiting({ s, n }: { s: Scene | null; n: number }) {
  const p = useProject()
  const busy = useStudio((x) => x.live!.busy)
  const activity = useStudio((x) => x.activity)
  if (!s) return <div className="waiting" data-state="story"><strong>{busy ? (activity?.text ?? 'Reading your story') : 'No scenes yet'}</strong><p>{busy ? 'The scenes appear here as soon as they are planned.' : 'The plan was not finished.'}</p>{busy && <i className="busy-line" />}</div>
  const said = wordsOf(p, s).words.map((w) => w.text).join(' ')
  return (
    <div className="waiting" data-state={s.state}>
      <span className="waiting-n num">{n}</span>
      <strong>{s.state === 'generating' ? 'Claude is drawing this scene' : s.state === 'failed' ? 'This scene could not be drawn' : s.name}</strong>
      <p>{planOf(s)}</p>
      {said && s.state !== 'failed' && <q>{said}</q>}
      {s.state === 'failed' && !busy && <Button onClick={() => redrawScene(s.id)}>Try again</Button>}
      {s.state === 'generating' && <i className="busy-line" />}
    </div>
  )
}

/** The one live film. It stays in this place in the document for as long as the project is open. */
export function Stage() {
  const p = useProject()
  const filmNo = useStudio((s) => s.live!.film)
  const sceneId = useStudio((s) => s.sceneId)
  const before = useStudio((s) => s.before)
  const { spot, rect, gliding, zoom, pan, guides } = usePlace()
  const ready = usePlayer((s) => s.ready)
  const playing = usePlayer((s) => s.playing)
  const still = usePlayer((s) => (s.playing ? -1 : s.t))
  const here = usePlayer((s) => (s.ready ? (sceneAt(p, s.t)?.id ?? null) : null))
  const length = usePlayer((s) => s.duration)
  // Before the film page is there, the selected scene says what belongs here.
  const scene = useMemo(() => p.scenes.find((s) => s.id === (here ?? sceneId)) ?? p.scenes[0] ?? null, [p, here, sceneId])
  const drawn = !!scene?.rev

  // The first page of a film stands where the film was left, or at the beginning of the selected scene.
  useEffect(() => {
    if (!ready) return
    const { resume, sceneId: id, sel } = get()
    if (resume != null) { set({ resume: null }); player.seek(resume) } else if (usePlayer.getState().rest && id) selectScene(id, sel)
  }, [ready])
  // When scenes change length or order, stay on the same moment of the same scene.
  const was = useRef(new Map<string, [number, number]>())
  const plan = p.scenes.map((s) => `${s.id}:${s.duration}:${s.show?.from ?? 0}`).join()
  useLayoutEffect(() => {
    const id = get().sceneId
    const known = was.current
    const old = id ? known.get(id) : undefined
    const s = p.scenes.find((x) => x.id === id)
    was.current = new Map(p.scenes.map((x) => [x.id, [sceneStart(p, x.id), x.duration]]))
    const { t, playing: on } = usePlayer.getState()
    if (!s || on) return
    const now = sceneStart(p, s.id)
    // A scene that was cut in two: the playhead stays where it is, and the half under it is the selected one.
    const under = sceneAt(p, t)
    if (old && under && under.id !== s.id && !known.has(under.id) && Math.abs(now - old[0]) < 1e-4 && t < old[0] + old[1] - 1e-4) { set({ sceneId: under.id, ...(get().sel?.kind === 'scene' ? { sel: { kind: 'scene', id: under.id } } : {}) }); return }
    if (!old) { if (usePlayer.getState().ready && under?.id !== s.id) selectScene(s.id, get().sel); return }
    if (Math.abs(now - old[0]) < 1e-4 && Math.abs(s.duration - old[1]) < 1e-4) return
    player.seek(now + Math.min(s.duration - 1 / p.fps, Math.max(0, t - old[0])), usePlayer.getState().rest)
  }, [plan])
  // Where the parts of the picture are is only known while it stands still.
  const looks = spot === 'studio' || spot === 'point' || spot === 'script'
  useEffect(() => { if (looks && !playing && ready) { const k = setTimeout(() => player.look(here), 25); return () => clearTimeout(k) } }, [looks, playing, ready, still, here, filmNo, length])
  // While the film plays, the selected scene is the one you are watching.
  useEffect(() => { if (playing && here && here !== get().sceneId) set({ sceneId: here, ...(get().sel && ['scene', 'element'].includes(get().sel!.kind) ? { sel: { kind: 'scene', id: here } } : {}) }) }, [playing, here])

  const studio = spot === 'studio'
  const at = rect ? fitIn(rect, p.width, p.height, studio ? zoom : null, studio ? pan : undefined) : null
  const show = ready && drawn
  const hold = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const old = before && scene && before.sceneId === scene.id ? before.rev : null
  return (
    <div className="stage" data-spot={spot ?? undefined} aria-label="Film" role="region" onWheel={(e) => {
      if (!studio || !at || !rect) return
      if (e.ctrlKey) {
        const next = Math.min(2, Math.max(0.05, at.k * (e.deltaY < 0 ? 1.12 : 0.89)))
        const floor = e.currentTarget.getBoundingClientRect()
        const cx = e.clientX - floor.x - (rect.x + rect.w / 2)
        const cy = e.clientY - floor.y - (rect.y + rect.h / 2)
        usePlace.setState({ zoom: +next.toFixed(3), pan: { x: cx - ((cx - pan.x) * next) / at.k, y: cy - ((cy - pan.y) * next) / at.k } })
      } else if (zoom != null) usePlace.setState({ pan: { x: pan.x - e.deltaX, y: pan.y - e.deltaY } })
    }}>
      {studio && rect && <div className="catch" style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); hold.current = { x: e.clientX - pan.x, y: e.clientY - pan.y, moved: false } }}
        onPointerMove={(e) => { const h = hold.current; if (!h || zoom == null) return; const next = { x: e.clientX - h.x, y: e.clientY - h.y }; if (h.moved || Math.hypot(next.x - pan.x, next.y - pan.y) > 3) { h.moved = true; usePlace.setState({ pan: next }) } }} onPointerUp={() => { if (hold.current && !hold.current.moved) set({ sel: null }); hold.current = null }} />}
      <div className="screen" data-glide={gliding || undefined} data-show={show || undefined} style={{ width: p.width, height: p.height, transform: at ? `translate(${at.x}px, ${at.y}px) scale(${at.k})` : undefined }}><Film /></div>
      {at && !gliding && (
        <div className="over" style={{ left: at.x, top: at.y, width: at.w, height: at.h }}>
          {!drawn && <Waiting s={scene} n={scene ? p.scenes.indexOf(scene) + 1 : 0} />}
          {!drawn && scene && spot === 'point' && <PlanNote w={at.w} h={at.h} scene={scene} />}
          {drawn && !ready && <Still className="poster" src={stillUrl(p.id, scene!, 0)} />}
          {show && (studio ? <Handles k={at.k} /> : spot === 'point' ? <Pins w={at.w} h={at.h} scene={scene!} /> : spot === 'script' ? <Pencil w={at.w} h={at.h} scene={scene!} /> : <button type="button" className="screen-hit" aria-label={playing ? 'Pause the film' : 'Play the film'} tabIndex={-1} onClick={() => togglePlay()} />)}
          {guides && studio && <Guides tall={p.height > p.width * 1.2} />}
          {old != null && <span className="was"><Still src={stillUrl(p.id, scene!, Math.max(0, still - sceneStart(p, scene!.id)), old)} /><b>Before</b></span>}
          {scene?.state === 'generating' && drawn && <i className="busy-line" title={`“${scene.name}” is being drawn again. This is the version from before.`} />}
        </div>
      )}
    </div>
  )
}
