import { useRef, type KeyboardEvent, type PointerEvent as PE } from 'react'
import { mmss, totalDuration } from '../../../shared/timing'
import { setCinema } from '../lib/actions'
import { askScene } from '../film/sceneMenu'
import { Clock, PlayButtons } from '../film/Transport'
import { useSpot } from '../film/Stage'
import { usePlace } from '../lib/place'
import { player, usePlayer } from '../lib/player'
import { set, useProject, useStudio } from '../lib/store'
import { Progress } from '../shell/Progress'
import { SaveState } from '../shell/TitleBar'
import { IconButton, Menu, Select } from '../ui/controls'
import { addCaption, addTitle, bringPicture, bringSound } from './clips'
import { Inspector } from './Inspector'
import { flipPanel, keepPanels, LIMIT, usePanels, type Side } from './layout'
import { Panels } from './Panels'
import { SnapButton, SplitButton, Timeline } from './Timeline'

function Pull({ side, size }: { side: Side; size: number }) {
  const from = useRef<{ at: number; size: number; span: number } | null>(null)
  const fit = (v: number) => Math.min(LIMIT[side][2], Math.max(LIMIT[side][0], v))
  const at = (e: PE) => (side === 'tall' ? -e.clientY : side === 'left' ? e.clientX : -e.clientX)
  const move = (e: PE, done: boolean) => { const f = from.current; if (!f) return; if (done) from.current = null; const v = fit(f.size + (at(e) - f.at) / f.span); if (done) keepPanels({ [side]: v }); else usePanels.setState({ [side]: v }) }
  const keys = (e: KeyboardEvent) => { const d = { ArrowUp: side === 'tall' ? 1 : 0, ArrowDown: side === 'tall' ? -1 : 0, ArrowRight: side === 'left' ? 1 : side === 'right' ? -1 : 0, ArrowLeft: side === 'left' ? -1 : side === 'right' ? 1 : 0 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); keepPanels({ [side]: fit(size + d * 0.01) }) } if (e.key === 'Enter') flipPanel(side) }
  return <div className="pull" data-side={side === 'left' ? 'left' : side === 'right' ? 'right' : 'tall'} role="separator" tabIndex={0} aria-orientation={side === 'tall' ? 'horizontal' : 'vertical'} aria-label={{ left: 'Media panel width', right: 'Inspector width', tall: 'Timeline height' }[side]} aria-valuenow={Math.round(size * 100)} aria-valuemin={Math.round(LIMIT[side][0] * 100)} aria-valuemax={Math.round(LIMIT[side][2] * 100)} title="Drag to resize. Double-click to fold away."
    onPointerDown={(e) => { const f = e.currentTarget.closest('.studio')!.getBoundingClientRect(); e.currentTarget.setPointerCapture(e.pointerId); from.current = { at: at(e), size, span: side === 'tall' ? f.height : f.width } }} onPointerMove={(e) => move(e, false)} onPointerUp={(e) => move(e, true)} onDoubleClick={() => flipPanel(side)} onKeyDown={keys} />
}
const STEPS = [0.1, 0.25, 0.5, 0.75, 1]
/** Everything that plays and cuts, in one row above the tracks. */
function Tools({ open }: { open: boolean }) {
  const muted = usePlayer((s) => s.muted)
  const rate = usePlayer((s) => s.rate)
  const { zoom, guides, outlines } = usePlace()
  const busy = useStudio((s) => s.live!.busy)
  const voice = useStudio((s) => !!s.settings?.voiceCommand)
  const one = useStudio((s) => s.playScope === 'scene')
  return (
    <div className="su-tools">
      <div>
        <IconButton icon="panelB" size={16} label={open ? 'Fold the timeline away' : 'Open the timeline'} onClick={() => flipPanel('tall')} />
        {open && <><SplitButton /><SnapButton />
          <Menu label="Add to the film" icon="plus" size={17} items={[{ label: 'Title', icon: 'text', disabled: busy, run: addTitle }, { label: 'Caption', icon: 'caption', disabled: busy, run: addCaption }, { label: 'Picture', icon: 'image', disabled: busy, run: () => void bringPicture() }, null, ...(voice ? [{ label: 'Spoken line', icon: 'voice' as const, disabled: busy, run: () => askScene({ kind: 'speak' }) }] : []), { label: 'Music', icon: 'music', disabled: busy, run: () => void bringSound('music') }, { label: 'Sound effect', icon: 'wave', disabled: busy, run: () => void bringSound('sfx') }, { label: 'Voice recording', icon: 'voice', disabled: busy, run: () => void bringSound('narration') }]} /></>}
      </div>
      <div className="su-play">
        <PlayButtons /><Clock exact />
        <IconButton icon="one" label="Play only the selected scene" aria-pressed={one} onClick={() => { if (usePlayer.getState().playing) player.pause(); set({ playScope: one ? 'film' : 'scene' }) }} />
        <button type="button" className="rate num" title="Playback speed" aria-label={`Playback speed, ${rate} times`} onClick={() => player.rate(rate === 1 ? 0.5 : rate === 0.5 ? 2 : 1)}>{rate}×</button>
      </div>
      <div className="su-end">
        <Select label="Zoom" value={zoom == null ? 'fit' : STEPS.includes(zoom) ? String(zoom) : 'own'} onChange={(v) => usePlace.setState({ zoom: v === 'fit' ? null : Number(v), pan: { x: 0, y: 0 } })}><option value="fit">Fit</option>{zoom != null && !STEPS.includes(zoom) && <option value="own">{Math.round(zoom * 100)}%</option>}{STEPS.map((z) => <option key={z} value={z}>{Math.round(z * 100)}%</option>)}</Select>
        <IconButton icon="outline" label="Outline every part" aria-pressed={outlines} onClick={() => usePlace.setState({ outlines: !outlines })} />
        <IconButton icon="guides" label="Safe area guides" aria-pressed={guides} onClick={() => usePlace.setState({ guides: !guides })} />
        <IconButton icon={muted ? 'mute' : 'sound'} label={muted ? 'Turn sound on' : 'Turn sound off'} onClick={() => player.mute(!muted)} />
        <IconButton icon="full" label="Full screen" title="Full screen (F)" onClick={() => setCinema(true)} />
      </div>
    </div>
  )
}
function StateBar() {
  const p = useProject()
  return <footer className="su-state"><Progress flat /><span className="spacer" /><span className="num">{p.scenes.length} scenes, {mmss(totalDuration(p)).replace(/^0/, '')}, {p.width} × {p.height}, {p.fps} frames a second</span><SaveState /></footer>
}
/** Everything on one screen, for people who know a video editor. */
export function Studio({ active }: { active: boolean }) {
  const { left, right, tall, shut } = usePanels()
  const open = (k: Side) => !shut.includes(k)
  const view = useRef<HTMLDivElement>(null)
  useSpot('studio', view, active, (r) => ({ x: r.x + 14, y: r.y + 12, w: Math.max(40, r.w - 28), h: Math.max(40, r.h - 24) }))
  return (
    <div className="studio" style={{ gridTemplateColumns: `${open('left') ? `max(270px, ${left * 100}%)` : '52px'} minmax(0, 1fr) ${open('right') ? `max(252px, ${right * 100}%)` : '36px'}`, gridTemplateRows: `minmax(0, 1fr) ${open('tall') ? `${tall * 100}%` : '42px'} var(--h-state)` }}>
      <div className="su-left"><Panels open={open('left')} onFold={() => flipPanel('left')} />{open('left') && <Pull side="left" size={left} />}</div>
      <div className="su-view" ref={view} />
      <div className="su-right">{open('right') ? <><Inspector onFold={() => flipPanel('right')} /><Pull side="right" size={right} /></> : <IconButton icon="panelR" label="Open the inspector" onClick={() => flipPanel('right')} />}</div>
      <section className="su-time" aria-label="Timeline" data-open={open('tall') || undefined}><Tools open={open('tall')} />{open('tall') && <Timeline />}{open('tall') && <Pull side="tall" size={tall} />}</section>
      <StateBar />
    </div>
  )
}
