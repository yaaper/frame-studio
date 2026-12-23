import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as PE } from 'react'
import { timecode, totalDuration } from '../../../shared/timing'
import { setCinema, stepScene, togglePlay } from '../lib/actions'
import { usePlace } from '../lib/place'
import { player, usePlayer } from '../lib/player'
import { set, useProject, useStudio } from '../lib/store'
import { IconButton, Select } from '../ui/controls'
import { Icon } from '../ui/icons'
import { Composer } from './Composer'
import { Inspector } from './Inspector'
import { Panels } from './Panels'
import { useSpot } from './Stage'
import { Timeline } from './Timeline'

type Side = 'left' | 'right' | 'tall'
/** Shares of the window, so the panels keep their proportions on any screen. */
const LIMIT: Record<Side, [number, number, number]> = { left: [0.15, 0.2, 0.32], right: [0.17, 0.22, 0.34], tall: [0.2, 0.35, 0.58] }
interface Sizes { left: number; right: number; tall: number; shut: Side[] }
const saved = (): Sizes => { try { return { left: LIMIT.left[1], right: LIMIT.right[1], tall: LIMIT.tall[1], shut: [], ...JSON.parse(localStorage.getItem('panels') ?? '{}') } } catch { return { left: 0.2, right: 0.22, tall: 0.35, shut: [] } } }

function Pull({ side, size, onSize, onShut }: { side: Side; size: number; onSize: (v: number, done: boolean) => void; onShut: () => void }) {
  const from = useRef<{ at: number; size: number; span: number } | null>(null)
  const fit = (v: number) => Math.min(LIMIT[side][2], Math.max(LIMIT[side][0], v))
  const at = (e: PE) => (side === 'tall' ? -e.clientY : side === 'left' ? e.clientX : -e.clientX)
  const move = (e: PE, done: boolean) => { const f = from.current; if (!f) return; if (done) from.current = null; onSize(fit(f.size + (at(e) - f.at) / f.span), done) }
  const keys = (e: KeyboardEvent) => { const d = { ArrowUp: side === 'tall' ? 1 : 0, ArrowDown: side === 'tall' ? -1 : 0, ArrowRight: side === 'left' ? 1 : side === 'right' ? -1 : 0, ArrowLeft: side === 'left' ? -1 : side === 'right' ? 1 : 0 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); onSize(fit(size + d * 0.01), true) } if (e.key === 'Enter') onShut() }
  return <div className="pull" data-side={side} role="separator" tabIndex={0} aria-orientation={side === 'tall' ? 'horizontal' : 'vertical'} aria-label={{ left: 'Media panel width', right: 'Inspector width', tall: 'Timeline height' }[side]} aria-valuenow={Math.round(size * 100)} aria-valuemin={Math.round(LIMIT[side][0] * 100)} aria-valuemax={Math.round(LIMIT[side][2] * 100)} title="Drag to resize. Double-click to fold away."
    onPointerDown={(e) => { const f = e.currentTarget.closest('.editor')!.getBoundingClientRect(); e.currentTarget.setPointerCapture(e.pointerId); from.current = { at: at(e), size, span: side === 'tall' ? f.height : f.width } }} onPointerMove={(e) => move(e, false)} onPointerUp={(e) => move(e, true)} onDoubleClick={onShut} onKeyDown={keys} />
}
function ExactClock() {
  const p = useProject()
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => { const show = () => { if (ref.current) ref.current.textContent = timecode(usePlayer.getState().t, p.fps) }; show(); return usePlayer.subscribe(show) }, [p.fps])
  return <span className="timecode" title="Minutes, seconds, frames"><span ref={ref} /> <small>/ {timecode(totalDuration(p), p.fps)}</small></span>
}
function Bar() {
  const p = useProject()
  const { playing, muted, rate } = usePlayer()
  const { zoom, guides, outlines } = usePlace()
  const scope = useStudio((s) => s.playScope)
  const drawer = useStudio((s) => s.drawer)
  const sceneId = useStudio((s) => s.sceneId)
  const i = p.scenes.findIndex((s) => s.id === sceneId)
  const steps = [0.1, 0.25, 0.5, 0.75, 1]
  return (
    <div className="ed-bar">
      <div className="bar-side"><button type="button" className="btn btn-plain direct-btn" aria-expanded={drawer} onClick={() => set({ drawer: !drawer })}><Icon name="direct" size={16} /><span>Direct</span></button></div>
      <div className="bar-mid">
        <IconButton icon="prev" label="Go to the previous scene" disabled={i <= 0} onClick={() => stepScene(-1)} />
        <IconButton icon={playing ? 'pause' : 'play'} size={20} className="play" label={playing ? 'Pause' : 'Play'} title={`${playing ? 'Pause' : 'Play'} (Space)`} onClick={() => togglePlay()} />
        <IconButton icon="next" label="Go to the next scene" disabled={i >= p.scenes.length - 1} onClick={() => stepScene(1)} />
        <ExactClock />
        <IconButton icon="strip" label="Play only the selected scene" aria-pressed={scope === 'scene'} onClick={() => set({ playScope: scope === 'scene' ? 'film' : 'scene' })} />
        <button type="button" className="rate mono" title="Playback speed" onClick={() => player.rate(rate === 1 ? 0.5 : rate === 0.5 ? 2 : 1)}>{rate}×</button>
      </div>
      <div className="bar-side end">
        <Select label="Zoom" value={zoom == null ? 'fit' : steps.includes(zoom) ? String(zoom) : 'own'} onChange={(v) => usePlace.setState({ zoom: v === 'fit' ? null : Number(v), pan: { x: 0, y: 0 } })}><option value="fit">Fit</option>{zoom != null && !steps.includes(zoom) && <option value="own">{Math.round(zoom * 100)}%</option>}{steps.map((z) => <option key={z} value={z}>{Math.round(z * 100)}%</option>)}</Select>
        <IconButton icon="outline" label="Outline every part" aria-pressed={outlines} onClick={() => usePlace.setState({ outlines: !outlines })} />
        <IconButton icon="guides" label="Safe area guides" aria-pressed={guides} onClick={() => usePlace.setState({ guides: !guides })} />
        <IconButton icon={muted ? 'mute' : 'sound'} label={muted ? 'Turn sound on' : 'Turn sound off'} onClick={() => player.mute(!muted)} />
        <IconButton icon="full" label="Full screen" onClick={() => setCinema(true)} />
      </div>
    </div>
  )
}
export function Editor({ active, state }: { active: boolean; state: 'in' | 'out' }) {
  const drawer = useStudio((s) => s.drawer)
  const [size, setSize] = useState(saved)
  const keep = (s: Sizes) => { setSize(s); localStorage.setItem('panels', JSON.stringify(s)) }
  const flip = (k: Side) => keep({ ...size, shut: size.shut.includes(k) ? size.shut.filter((x) => x !== k) : [...size.shut, k] })
  const change = (k: Side) => (v: number, done: boolean) => (done ? keep : setSize)({ ...size, [k]: v })
  const open = (k: Side) => !size.shut.includes(k)
  const view = useRef<HTMLDivElement>(null)
  useSpot('editor', view, active, (r) => ({ x: r.x + 14, y: r.y + 14, w: Math.max(40, r.w - 28), h: Math.max(40, r.h - 28) }))
  return (
    <div className="editor" data-state={state} data-shut={size.shut.join(' ') || undefined} style={{ gridTemplateColumns: `${open('left') ? `max(236px, ${size.left * 100}%)` : '48px'} minmax(0, 1fr) ${open('right') ? `max(236px, ${size.right * 100}%)` : '36px'}`, gridTemplateRows: `minmax(0, 1fr) ${open('tall') ? `${size.tall * 100}%` : '38px'}` }}>
      <div className="ed-left"><Panels open={open('left')} onFold={() => flip('left')} />{open('left') && <Pull side="left" size={size.left} onSize={change('left')} onShut={() => flip('left')} />}</div>
      <div className="ed-mid">
        <div className="ed-view" ref={view} />
        <div className="ed-drawer" data-open={drawer || undefined}><Composer mini={!drawer} /></div>
        <Bar />
      </div>
      <div className="ed-right">{open('right') ? <><Inspector onFold={() => flip('right')} /><Pull side="right" size={size.right} onSize={change('right')} onShut={() => flip('right')} /></> : <IconButton icon="panelR" label="Open the inspector" onClick={() => flip('right')} />}</div>
      <div className="ed-bottom"><Timeline open={open('tall')} onFold={() => flip('tall')} />{open('tall') && <Pull side="tall" size={size.tall} onSize={change('tall')} onShut={() => flip('tall')} />}</div>
    </div>
  )
}
