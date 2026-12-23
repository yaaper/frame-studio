import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { Scene } from '../../../shared/model'
import { mmss, sceneStart, totalDuration } from '../../../shared/timing'
import { redrawScene, selectScene, setCinema, stepScene, togglePlay } from '../lib/actions'
import { fitIn, usePlace, type Rect } from '../lib/place'
import { player, usePlayer } from '../lib/player'
import { set, setLayout, useProject, useStudio } from '../lib/store'
import { IconButton, Menu, Segments } from '../ui/controls'
import { Blank, frameUrl, StateWord, Still } from '../ui/frame'
import { Icon } from '../ui/icons'
import { Composer } from './Composer'
import { Desk, DeskTools } from './Desk'
import { useSceneMenu } from './Dialogs'
import { useSpot } from './Stage'

const FAR = 2
/** The strip of holes on both sides of the selected frame. */
const RAIL = 26
/** Film in the middle, its neighbours smaller and dimmer on both sides. The neighbours are saved stills. Only the film in the middle is live. */
export function Filmstrip({ active }: { active: boolean }) {
  const p = useProject()
  const sceneId = useStudio((s) => s.sceneId)
  const thumbs = useStudio((s) => s.thumbs)
  const gliding = usePlace((s) => s.gliding)
  const ref = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState<Rect | null>(null)
  // A sideways swipe on the trackpad moves one scene, wherever on the strip it starts.
  useEffect(() => {
    const floor = ref.current!.closest<HTMLElement>('.floor')!
    const box = ref.current!
    let sum = 0
    let until = 0
    const h = (e: WheelEvent) => {
      const r = box.getBoundingClientRect()
      if (!active || Math.abs(e.deltaX) <= Math.abs(e.deltaY) || e.clientY < r.top || e.clientY > r.bottom) return
      const now = performance.now()
      if (now < until) return
      sum += e.deltaX
      if (Math.abs(sum) > 70) { stepScene(sum > 0 ? 1 : -1); sum = 0; until = now + 380 }
    }
    floor.addEventListener('wheel', h, { passive: true })
    return () => floor.removeEventListener('wheel', h)
  }, [active])
  const wide = p.width / p.height
  const space = (r: Rect): Rect => { const w = r.w * (wide > 1.2 ? 0.5 : 0.46); const h = Math.min(r.h - 12, 820); return { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h } }
  useSpot('strip', ref, active, space, [wide])
  useLayoutEffect(() => {
    const el = ref.current!
    const read = () => setRoom({ x: 0, y: 0, w: el.clientWidth, h: el.clientHeight })
    read()
    const o = new ResizeObserver(read)
    o.observe(el)
    return () => o.disconnect()
  }, [])
  const at = Math.max(0, p.scenes.findIndex((s) => s.id === sceneId))
  const f = room ? fitIn(space(room), p.width, p.height) : null
  const gap = room ? Math.min(64, Math.max(24, room.w * 0.034)) : 0
  const side = 0.7
  const place = (d: number) => {
    const n = Math.abs(d)
    const x = f!.w / 2 + RAIL + gap + (f!.w * side) / 2
    return n === 0 ? { x: 0, k: 1, o: 1 } : n === 1 ? { x: Math.sign(d) * x, k: side, o: 0.5 } : { x: Math.sign(d) * (x + f!.w * 0.72 + gap), k: 0.55, o: 0 }
  }
  const edge = f && room ? Math.min(room.w / 2 - 30, f.w / 2 + RAIL + gap + f.w * side + 40) : 0
  return (
    <div className="strip" ref={ref} role="group" aria-label="Filmstrip">
      {f && !p.scenes.length && <div className="strip-card" data-at="0" style={{ width: f.w, height: f.h, left: f.x, top: f.y }}><span className="cel cel-wait" /></div>}
      {f && p.scenes.map((s, i) => {
        const d = i - at
        if (Math.abs(d) > FAR) return null
        const c = place(d)
        return (
          <div key={s.id} className="strip-card" data-at={Math.sign(d)} data-near={Math.abs(d) === 1 || undefined} data-hold={(d === 0 && gliding && s.rev > 0) || undefined} data-state={s.state} aria-hidden={Math.abs(d) > 1 || undefined}
            style={{ width: f.w, height: f.h, left: f.x, top: f.y, transform: `translateX(${c.x}px) scale(${c.k})`, opacity: c.o, zIndex: 3 - Math.abs(d) }}>
            <i className="rails" aria-hidden="true" />
            <span className="cel">{s.rev ? <Still src={frameUrl(p.id, s, thumbs[s.id] ?? 6)} /> : <Blank n={i + 1} s={s} onRetry={d === 0 ? () => redrawScene(s.id) : undefined} />}{s.state === 'generating' && <i className="busy-line" />}</span>
            {Math.abs(d) === 1 && <button type="button" className="strip-hit" aria-label={`${d < 0 ? 'Previous' : 'Next'} scene, ${s.name}`} onClick={() => selectScene(s.id)} />}
          </div>
        )
      })}
      {p.scenes.length > 1 && <>
        <button type="button" className="step" style={{ left: `calc(50% - ${edge}px)` }} aria-label="Previous scene" title="Previous scene (←)" disabled={at === 0} onClick={() => stepScene(-1)}><Icon name="left" size={20} /></button>
        <button type="button" className="step" style={{ left: `calc(50% + ${edge}px)` }} aria-label="Next scene" title="Next scene (→)" disabled={at === p.scenes.length - 1} onClick={() => stepScene(1)}><Icon name="right" size={20} /></button>
      </>}
    </div>
  )
}
export const sceneTimes = (p: Parameters<typeof sceneStart>[0], s: Scene) => `${mmss(sceneStart(p, s.id))}–${mmss(sceneStart(p, s.id) + s.duration)}`

function SceneLine() {
  const p = useProject()
  const sceneId = useStudio((s) => s.sceneId)
  const i = p.scenes.findIndex((s) => s.id === sceneId)
  const s = p.scenes[i]
  const { items, dialogs } = useSceneMenu()
  if (!s) return <div className="scene-line"><strong>Reading your story</strong><span className="quiet">Scenes appear here as soon as they are planned</span></div>
  return (
    <div className="scene-line">
      <strong><span>Scene {String(i + 1).padStart(2, '0')}</span><i aria-hidden="true">·</i>{s.name}</strong>
      <span className="scene-sub"><time className="mono">{sceneTimes(p, s)}</time>{s.state !== 'ready' && <StateWord state={s.state} />}</span>
      <Menu label={`Actions for ${s.name}`} items={items(s)} />
      {dialogs}
    </div>
  )
}

/** One segment for each scene. The selected one fills as it plays. Long films scroll. */
function Navigator() {
  const p = useProject()
  const sceneId = useStudio((s) => s.sceneId)
  const bar = useRef<HTMLDivElement>(null)
  const fill = useRef<HTMLElement>(null)
  const i = p.scenes.findIndex((s) => s.id === sceneId)
  const s = p.scenes[i]
  const many = p.scenes.length > 14
  useLayoutEffect(() => {
    if (!s) return
    const from = sceneStart(p, s.id)
    const show = () => { const { t, rest } = usePlayer.getState(); if (fill.current) fill.current.style.transform = `scaleX(${rest ? 1 : Math.min(1, Math.max(0.02, (t - from) / s.duration))})` }
    show()
    return usePlayer.subscribe(show)
  }, [p, s])
  useLayoutEffect(() => { bar.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' }) }, [i])
  if (!p.scenes.length) return <div className="nav-row" />
  return (
    <div className="nav-row" data-many={many || undefined}>
      <span className="mono nav-count">{i + 1} of {p.scenes.length}</span>
      <div className="nav" ref={bar} role="group" aria-label="Scenes">
        {p.scenes.map((x, n) => <button key={x.id} type="button" style={{ flexGrow: x.duration }} data-state={x.rev ? 'ready' : x.state} aria-current={x.id === sceneId ? 'true' : undefined} aria-label={`Scene ${n + 1}, ${x.name}`} title={`${n + 1}. ${x.name}`} onClick={() => selectScene(x.id)}><i>{x.id === sceneId && <b ref={fill} />}</i></button>)}
      </div>
      <button type="button" className="text-btn" onClick={() => setLayout('desk')}>All scenes</button>
    </div>
  )
}
export function Clock({ total, base = 0 }: { total: number; base?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const show = () => { if (ref.current) ref.current.textContent = mmss(Math.floor(Math.max(0, usePlayer.getState().t - base) + 0.001)) }
    show()
    return usePlayer.subscribe(show)
  }, [base])
  return <span className="timecode"><span ref={ref} /> <small>/ {mmss(total)}</small></span>
}
export function PlayRow() {
  const p = useProject()
  const playing = usePlayer((s) => s.playing)
  const muted = usePlayer((s) => s.muted)
  const scope = useStudio((s) => s.playScope)
  const cinema = useStudio((s) => s.cinema)
  const sceneId = useStudio((s) => s.sceneId)
  const i = p.scenes.findIndex((s) => s.id === sceneId)
  const s = p.scenes[i]
  const one = scope === 'scene' && s
  const drawn = p.scenes.some((x) => x.rev > 0)
  return (
    <div className="play-row">
      <div className="play-side"><Segments label="What to play" value={scope} onChange={(playScope) => { if (playing) player.pause(); set({ playScope }) }} options={[{ value: 'scene', label: 'Scene', title: 'Play only the selected scene' }, { value: 'film', label: 'Film', title: 'Play on to the end of the film' }]} /></div>
      <div className="play-mid">
        <IconButton icon="prev" label="Go to the previous scene" disabled={i <= 0} onClick={() => stepScene(-1)} />
        <IconButton icon={playing ? 'pause' : 'play'} size={22} className="play" label={playing ? 'Pause' : 'Play'} title={`${playing ? 'Pause' : one ? 'Play this scene' : 'Play the film'} (Space)`} disabled={!drawn || (!!one && !s.rev)} onClick={() => togglePlay()} />
        <IconButton icon="next" label="Go to the next scene" disabled={i < 0 || i >= p.scenes.length - 1} onClick={() => stepScene(1)} />
      </div>
      <div className="play-side end">
        <Clock key={one ? s.id : 'film'} total={one ? s.duration : totalDuration(p)} base={one ? sceneStart(p, s.id) : 0} />
        <IconButton icon={muted ? 'mute' : 'sound'} label={muted ? 'Turn sound on' : 'Turn sound off'} onClick={() => player.mute(!muted)} />
        <IconButton icon={cinema ? 'unfull' : 'full'} label={cinema ? 'Leave full screen' : 'Full screen'} disabled={!drawn} onClick={() => setCinema(!cinema)} />
      </div>
    </div>
  )
}
export function Director({ active, state }: { active: boolean; state: 'in' | 'out' }) {
  const layout = useStudio((s) => s.layout)
  const many = useProject().scenes.length > 0
  return (
    <div className="director" data-state={state} data-layout={layout}>
      <div className="layout-row">
        <Segments label="Layout" value={layout} disabled={!many} onChange={setLayout} options={[{ value: 'strip', label: <><Icon name="strip" size={16} />Filmstrip</> }, { value: 'desk', label: <><Icon name="grid" size={16} />Storyboard</> }]} />
        <span className="spacer" />
        {layout === 'desk' && <DeskTools />}
      </div>
      {layout === 'desk' && many ? <Desk active={active} /> : <><Filmstrip active={active} /><SceneLine /><Navigator /></>}
      <div className="director-foot">{(layout === 'strip' || !many) && <PlayRow />}<Composer /></div>
    </div>
  )
}
/** The film and nothing else. The controls come back when the pointer moves. */
export function Cinema() {
  const ref = useRef<HTMLDivElement>(null) as RefObject<HTMLDivElement>
  const [awake, setAwake] = useState(true)
  const t = useRef(0)
  useSpot('cinema', ref, true)
  const wake = () => { setAwake(true); clearTimeout(t.current); t.current = window.setTimeout(() => setAwake(false), 2200) }
  useLayoutEffect(() => { wake(); return () => clearTimeout(t.current) }, [])
  return <div className="cinema" ref={ref} data-awake={awake || undefined} onPointerMove={wake}><div className="cinema-bar" onFocus={wake}><PlayRow /></div></div>
}
