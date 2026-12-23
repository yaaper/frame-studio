import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as PE, type ReactNode } from 'react'
import type { AudioClip, AudioKind, Project, Scene } from '../../../shared/model'
import { canSplit } from '../../../shared/ops'
import { absStart, anchor, clock, sceneStart, snap, THUMBS, totalDuration } from '../../../shared/timing'
import { goTo, reorderScene, selectScene, updateSceneDuration } from '../lib/actions'
import { attempt } from '../lib/bridge'
import { player, usePlayer } from '../lib/player'
import { edit, get, set, useProject, useStudio, type Selection } from '../lib/store'
import { IconButton } from '../ui/controls'
import { frameUrl, Still } from '../ui/frame'
import { Icon, type IconName } from '../ui/icons'
import { newId, placeItem } from './Panels'

const HEAD = 164
type Span = { start: number; duration: number }
interface Item extends Span { id: string; name: string; min?: number; maxLeft?: number; maxDur?: number }
type Commit = (id: string, next: Span, from: Span, side: 'move' | 'l' | 'r') => void
/** The part of the timeline worth drawing, in film pixels. Everything outside it stays out of the page. */
interface Window { from: number; to: number }
const seen = (w: Window, x: number, width: number) => x + width > w.from && x < w.to

/** Overlapping clips go to lanes below each other. */
function lanes<T extends Span>(items: T[]): { item: T; lane: number }[] {
  const ends: number[] = []
  return [...items].sort((a, b) => a.start - b.start).map((item) => {
    let lane = ends.findIndex((e) => e <= item.start + 0.01)
    if (lane < 0) lane = ends.length
    ends[lane] = item.start + item.duration
    return { item, lane }
  })
}
export function splitSelected() {
  const p = get().live!.project
  const s = get().sel
  const at = snap(usePlayer.getState().t, p.fps)
  if (!s || s.kind === 'scene' || s.kind === 'element' || !canSplit(p, s.kind, s.id, at)) return
  const as = newId()
  void edit({ type: 'split', what: s.kind, id: s.id, at, as })
  set({ sel: { kind: s.kind, id: as } })
}

const peakCache = new Map<string, Promise<{ peaks: number[]; perSecond: number } | null>>()
/** Peaks measured from the sound itself. Only the stretch on screen is drawn. */
const Wave = memo(function Wave({ projectId, clip, width, height, from, to }: { projectId: string; clip: AudioClip; width: number; height: number; from: number; to: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const x0 = Math.max(0, Math.floor(from))
  const w = Math.max(2, Math.round(Math.min(width, to) - x0))
  useEffect(() => {
    let live = true
    const key = `${projectId}/${clip.file}`
    if (!peakCache.has(key)) peakCache.set(key, attempt('audio.peaks', { id: projectId, file: clip.file }))
    void peakCache.get(key)!.then((d) => {
      const c = ref.current
      if (!live || !c) return
      if (!d) { peakCache.delete(key); return }
      const dpr = Math.min(2, devicePixelRatio)
      c.width = w * dpr; c.height = height * dpr
      const g = c.getContext('2d')!
      g.scale(dpr, dpr)
      g.fillStyle = getComputedStyle(c).color
      const mid = height / 2
      const per = clip.duration / width
      for (let x = x0 - (x0 % 3); x < x0 + w; x += 3) {
        const t0 = x * per
        const a = Math.floor((clip.offset + t0) * d.perSecond)
        const b = Math.max(a + 1, Math.floor((clip.offset + t0 + 3 * per) * d.perSecond))
        let m = 0
        for (let i = a; i < b && i < d.peaks.length; i++) m = Math.max(m, d.peaks[i])
        m = m ** 0.65 // quiet sounds stay visible
        const fade = Math.min(1, clip.fadeIn ? t0 / clip.fadeIn : 1, clip.fadeOut ? (clip.duration - t0) / clip.fadeOut : 1)
        const h = Math.max(1, Math.min(1, m * Math.min(1.2, clip.volume) * Math.max(0, fade)) * (height - 6))
        g.fillRect(x - x0, mid - h / 2, 1.6, h)
      }
    })
    return () => { live = false }
  }, [projectId, clip.file, clip.offset, clip.duration, clip.volume, clip.fadeIn, clip.fadeOut, w, x0, width, height])
  return <canvas ref={ref} style={{ left: x0, width: w, height }} aria-hidden="true" />
})

function Clip({ item, lane, h, px, marks, fps, on, disabled, tone, muted, icon, onPick, onCommit, children }: { item: Item; lane: number; h: number; px: number; marks: number[] | null; fps: number; on: boolean; disabled: boolean; tone: string; muted?: boolean; icon?: IconName; onPick: () => void; onCommit: Commit; children?: ReactNode }) {
  const [ghost, setGhost] = useState<Span | null>(null)
  const drag = useRef<{ x: number; side: 'move' | 'l' | 'r'; from: Span } | null>(null)
  useEffect(() => setGhost(null), [item.start, item.duration])
  const near = (t: number) => { let best = snap(t, fps); if (!marks) return best; let gap = 7 / px; for (const m of [...marks, usePlayer.getState().t]) if (Math.abs(m - t) < gap) { best = m; gap = Math.abs(m - t) } return best }
  const work = (dx: number): Span => {
    const { side, from } = drag.current!
    const end = from.start + from.duration
    if (side === 'move') { const s = near(from.start + dx); const e = near(end + dx); return { start: Math.max(0, Math.abs(s - from.start - dx) <= Math.abs(e - end - dx) ? s : e - from.duration), duration: from.duration } }
    if (side === 'r') return { start: from.start, duration: Math.min(item.maxDur ?? 1e9, Math.max(item.min ?? 0.1, near(end + dx) - from.start)) }
    const s = Math.min(end - (item.min ?? 0.1), Math.max(0, from.start - (item.maxLeft ?? 1e9), near(from.start + dx)))
    return { start: s, duration: end - s }
  }
  const down = (e: PE, side: 'move' | 'l' | 'r') => { if (e.button) return; e.stopPropagation(); onPick(); if (disabled) return; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); drag.current = { x: e.clientX, side, from: { start: item.start, duration: item.duration } } }
  const move = (e: PE) => { if (!drag.current) return; const dx = (e.clientX - drag.current.x) / px; if (ghost || Math.abs(dx * px) > 3) setGhost(work(dx)) }
  const up = () => { const d = drag.current; drag.current = null; if (d && ghost) onCommit(item.id, ghost, d.from, d.side) }
  const s = ghost ?? item
  const grip = (side: 'l' | 'r') => <i className={`grip-${side}`} onPointerDown={(e) => down(e, side)} onPointerMove={(e) => { e.stopPropagation(); move(e) }} onPointerUp={(e) => { e.stopPropagation(); up() }} />
  return (
    <div className="clip" data-tone={tone} data-on={on || undefined} data-muted={muted || undefined} data-moving={!!ghost || undefined} style={{ left: s.start * px, width: Math.max(4, s.duration * px - 1), top: lane * (h + 3) + 3, height: h }} role="button" tabIndex={0} aria-label={`${item.name}, starts at ${clock(item.start)}`} aria-pressed={on} title={item.name}
      onPointerDown={(e) => down(e, 'move')} onPointerMove={move} onPointerUp={up} onKeyDown={(e) => {
        if (e.key === 'Enter') onPick()
        if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !disabled) { e.preventDefault(); e.stopPropagation(); const from = { start: item.start, duration: item.duration }; onCommit(item.id, { ...from, start: Math.max(0, item.start + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 0.5 : 1 / fps)) }, from, 'move') }
      }}>
      {children}
      <span className="clip-name">{icon && <Icon name={icon} size={12} />}{item.name}</span>
      {!disabled && <>{grip('l')}{grip('r')}</>}
      {ghost && <span className="clip-tip mono">{drag.current?.side === 'move' ? clock(ghost.start) : `${ghost.duration.toFixed(2)}s`}</span>}
    </div>
  )
}
function SceneClip({ p, s, i, x, px, on, disabled, win, onDrag }: { p: Project; s: Scene; i: number; x: number; px: number; on: boolean; disabled: boolean; win: Window; onDrag: (x: number | null, drop?: boolean) => void }) {
  const [d, setD] = useState<number | null>(null)
  const from = useRef<{ x: number; duration: number } | null>(null)
  const pull = useRef<{ x: number; moved: boolean } | null>(null)
  useEffect(() => setD(null), [s.duration])
  const w = (d ?? s.duration) * px
  const tile = Math.max(28, 46 * (p.width / p.height))
  const n = Math.max(1, Math.ceil(w / tile))
  const tiles: ReactNode[] = []
  if (s.rev) for (let k = Math.max(0, Math.floor((win.from - x) / tile)); k < n && x + k * tile < win.to; k++) tiles.push(<Still key={k} src={frameUrl(p.id, s, Math.min(THUMBS - 1, Math.floor(((k + 0.5) / n) * THUMBS)))} style={{ width: tile, left: k * tile }} />)
  return (
    <div className="clip scene-clip" data-on={on || undefined} data-state={s.state} style={{ left: x, width: w - 1 }} role="button" tabIndex={0} aria-label={`Scene ${i + 1}, ${s.name}, ${s.duration.toFixed(1)} seconds`} aria-pressed={on} title={s.name}
      onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); pull.current = { x: e.clientX, moved: false } }}
      onPointerMove={(e) => { if (!pull.current || disabled) return; if (Math.abs(e.clientX - pull.current.x) > 6) pull.current.moved = true; if (pull.current.moved) onDrag(e.clientX) }}
      onPointerUp={(e) => { const m = pull.current; pull.current = null; if (m?.moved) onDrag(e.clientX, true); else if (m) selectScene(s.id) }} onPointerCancel={() => { pull.current = null; onDrag(null) }}
      onKeyDown={(e) => { if (e.key === 'Enter') selectScene(s.id); if (e.altKey && !disabled && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); e.stopPropagation(); reorderScene(s.id, i + (e.key === 'ArrowRight' ? 1 : -1)) } }}>
      <span className="strip-tiles">{tiles}</span>
      <span className="clip-name">{s.transition.type !== 'cut' && i > 0 && <Icon name="join" size={12} />}{s.name}<b className="mono">{s.duration.toFixed(1)}s</b></span>
      {s.state === 'generating' && <i className="busy-line" />}
      {!disabled && <i className="grip-r" title="Drag to change the length" onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); from.current = { x: e.clientX, duration: s.duration } }} onPointerMove={(e) => { e.stopPropagation(); if (from.current) setD(Math.max(0.5, snap(from.current.duration + (e.clientX - from.current.x) / px, p.fps))) }} onPointerUp={(e) => { e.stopPropagation(); from.current = null; if (d != null) updateSceneDuration(s.id, d) }} />}
      {d != null && <span className="clip-tip mono">{d.toFixed(2)}s</span>}
    </div>
  )
}
const AUDIO: { kind: AudioKind; name: string; icon: IconName }[] = [{ kind: 'narration', name: 'Narration', icon: 'voice' }, { kind: 'music', name: 'Music', icon: 'music' }, { kind: 'sfx', name: 'Sound effects', icon: 'wave' }]
const most = (l: { lane: number }[]) => Math.max(-1, ...l.map((x) => x.lane)) + 1

function SplitButton() {
  const p = useProject()
  const busy = useStudio((s) => s.live!.busy)
  const sel = useStudio((s) => s.sel)
  const ok = usePlayer((s) => !busy && !!sel && sel.kind !== 'scene' && sel.kind !== 'element' && canSplit(p, sel.kind, sel.id, snap(s.t, p.fps)))
  return <IconButton icon="cut" size={16} label="Split the selected clip at the playhead" title="Split at the playhead (S)" disabled={!ok} onClick={splitSelected} />
}

export function Timeline({ open, onFold }: { open: boolean; onFold: () => void }) {
  const p = useProject()
  const sel = useStudio((s) => s.sel)
  const sceneId = useStudio((s) => s.sceneId)
  const busy = useStudio((s) => s.live!.busy)
  const total = Math.max(1, totalDuration(p))
  const scroll = useRef<HTMLDivElement>(null)
  const head = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(900)
  const [zoom, setZoom] = useState(1)
  const [left, setLeft] = useState(0)
  const [drop, setDrop] = useState<number | null>(null)
  const [snaps, setSnaps] = useState(localStorage.getItem('snap') !== 'off')
  const [warm, setWarm] = useState(false)
  const px = Math.max(3, ((room - HEAD - 28) / total) * zoom)
  useLayoutEffect(() => { if (!open) return; const o = new ResizeObserver(() => setRoom(scroll.current?.clientWidth ?? 900)); o.observe(scroll.current!); return () => o.disconnect() }, [open])
  // The clips are drawn a moment after the panel is on screen, so opening the editor stays smooth.
  useEffect(() => { const t = setTimeout(() => setWarm(true), 40); return () => clearTimeout(t) }, [])
  // The playhead moves by itself. Nothing else in the timeline is drawn again while the film plays.
  useLayoutEffect(() => {
    const show = (t: number, follow: boolean) => {
      const x = HEAD + Math.min(t, total) * px
      if (head.current) head.current.style.transform = `translateX(${x}px)`
      const s = scroll.current
      if (follow && s && (x > s.scrollLeft + s.clientWidth - 40 || x < s.scrollLeft + HEAD)) s.scrollLeft = x - HEAD - 40
    }
    show(usePlayer.getState().t, true)
    return usePlayer.subscribe((s, was) => { if (s.t !== was.t || s.playing !== was.playing) show(s.t, s.playing) })
  }, [px, total, open])
  // Keep the moment under the pointer, or the playhead, in place while zooming.
  const hold = useRef<{ t: number; x: number } | null>(null)
  const zoomTo = (z: number, clientX?: number) => {
    const s = scroll.current!
    const x = clientX == null ? HEAD + usePlayer.getState().t * px - s.scrollLeft : clientX - s.getBoundingClientRect().left
    hold.current = { t: (s.scrollLeft + x - HEAD) / px, x }
    setZoom(Math.min(24, Math.max(1, z)))
  }
  useLayoutEffect(() => { const h = hold.current; if (h && scroll.current) { scroll.current.scrollLeft = HEAD + h.t * px - h.x; hold.current = null } }, [px])
  useEffect(() => { const el = scroll.current; if (!el) return; const h = (e: WheelEvent) => { if (e.ctrlKey) { e.preventDefault(); zoomTo(zoom * (e.deltaY < 0 ? 1.18 : 0.85), e.clientX) } }; el.addEventListener('wheel', h, { passive: false }); return () => el.removeEventListener('wheel', h) }, [zoom, px, open])
  const at = (clientX: number) => Math.max(0, Math.min(total, (clientX - inner.current!.getBoundingClientRect().left - HEAD) / px))
  const scrub = (e: PE) => goTo(Math.min(total - 0.5 / p.fps, snap(at(e.clientX), p.fps)))
  const starts = useMemo(() => { let t = 0; return p.scenes.map((s) => { const a = t; t += s.duration; return a }) }, [p.scenes])
  const marks = useMemo(() => [...starts, total, ...p.audio.flatMap((a) => [absStart(p, a), absStart(p, a) + a.duration]), ...p.layers.flatMap((l) => [l.start, l.start + l.duration])], [p, starts, total])
  const win = useMemo<Window>(() => ({ from: left - 500, to: left + room + 700 }), [left, room])
  const step = [0.2, 0.5, 1, 2, 5, 10, 15, 30, 60].find((s) => s * px > 58) ?? 120
  const pick = (s: Selection) => set({ sel: s })
  const texts = useMemo(() => lanes([...p.layers.filter((l) => l.kind === 'text').map((l) => ({ id: l.id, name: l.name, start: l.start, duration: l.duration, what: 'layer' as const, off: l.hidden, locked: l.locked })), ...p.captions.map((c) => ({ id: c.id, name: c.text || 'Empty caption', start: absStart(p, c), duration: c.duration, what: 'caption' as const, off: false, locked: false }))]), [p])
  const visuals = useMemo(() => lanes(p.layers.filter((l) => l.kind === 'image').map((l) => ({ id: l.id, name: l.name, start: l.start, duration: l.duration, off: l.hidden, locked: l.locked }))), [p])
  const track = (name: string, icon: IconName, tone: string, count: number, h: number, body: ReactNode, side?: { icon: IconName; on: boolean; label: string; run: () => void }) => (
    <div className="track" data-tone={tone} style={{ height: count ? count * (h + 3) + 5 : 26 }}>
      <div className="track-head"><Icon name={icon} size={15} /><span>{name}</span>{side && <IconButton icon={side.icon} size={15} label={side.label} aria-pressed={side.on} onClick={side.run} />}</div>
      <div className="track-lane">{warm && body}</div>
    </div>
  )
  const base = { px, marks: snaps ? marks : null, fps: p.fps }
  const slot = (x: number) => { const t = at(x); let k = 0; for (const [i, s] of p.scenes.entries()) { if (t < starts[i] + s.duration / 2) return k; k++ } return k }
  const hide = (kind: 'visual' | 'text', name: string) => { const on = p.hiddenTracks.includes(kind); return { icon: (on ? 'hide' : 'eye') as IconName, on, label: on ? `Show ${name}` : `Hide ${name}`, run: () => void edit({ type: 'track.hide', kind, hidden: !on }) } }
  const moveLayer: Commit = (id, n) => void edit({ type: 'layer.patch', id, patch: { start: n.start, duration: n.duration } })
  return (
    <section className="timeline" aria-label="Timeline" data-open={open || undefined}>
      <header>
        <IconButton icon="panelB" size={16} label={open ? 'Fold the timeline away' : 'Open the timeline'} onClick={onFold} />
        <h2>Timeline</h2>
        {open && <>
          <SplitButton />
          <IconButton icon="magnet" size={16} label="Snap to clips and the playhead" aria-pressed={snaps} onClick={() => { localStorage.setItem('snap', snaps ? 'off' : 'on'); setSnaps(!snaps) }} />
          <span className="spacer" />
          <span className="quiet mono">{total.toFixed(1)}s, {p.fps} fps</span>
          <IconButton icon="minus" size={16} label="Zoom out" disabled={zoom <= 1} onClick={() => zoomTo(zoom / 1.5)} />
          <label className="zoom"><input type="range" aria-label="Timeline zoom" min={0} max={1} step={0.01} value={Math.log(zoom) / Math.log(24)} style={{ '--at': `${(Math.log(zoom) / Math.log(24)) * 100}%` } as never} onChange={(e) => zoomTo(24 ** +e.target.value)} /></label>
          <IconButton icon="plus" size={16} label="Zoom in" disabled={zoom >= 24} onClick={() => zoomTo(zoom * 1.5)} />
          <IconButton icon="fit" size={16} label="Fit the whole film" disabled={zoom === 1} onClick={() => setZoom(1)} />
        </>}
      </header>
      {open && <div className="tl-scroll" ref={scroll} onScroll={(e) => { const x = Math.round(e.currentTarget.scrollLeft / 200) * 200; if (x !== left) setLeft(x) }}
        onDragOver={(e) => { if (e.dataTransfer.types.includes('reel/media') && !busy) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy' } }}
        onDrop={(e) => { const d = e.dataTransfer.getData('reel/media'); if (d && !busy) { e.preventDefault(); void placeItem(JSON.parse(d), snap(at(e.clientX), p.fps)) } }}
        onPointerDown={(e) => { if ((e.target as HTMLElement).matches('.track-lane, .tl-inner, .scene-lane')) set({ sel: null }) }}>
        <div className="tl-inner" ref={inner} style={{ width: HEAD + total * px + 28 }}>
          <div className="ruler" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); player.pause(); scrub(e) }} onPointerMove={(e) => e.buttons & 1 && scrub(e)}><span className="ruler-corner" />{Array.from({ length: Math.floor(total / step) + 1 }, (_, i) => i).filter((i) => seen(win, i * step * px, 60) && (i === 0 || i * step * px < total * px - 34)).map((i) => <span key={i} style={{ left: HEAD + i * step * px }}>{step < 1 ? (i * step).toFixed(1) : clock(i * step)}</span>)}</div>
          {track('Scenes', 'film', 'scene', 1, 46, <div className="scene-lane">{p.scenes.map((s, i) => (seen(win, starts[i] * px, s.duration * px) ? <SceneClip key={s.id} p={p} s={s} i={i} x={starts[i] * px} px={px} win={win} disabled={busy} on={s.id === sceneId} onDrag={(x, done) => { if (x == null) return setDrop(null); const to = slot(x); if (!done) return setDrop(to); setDrop(null); reorderScene(s.id, to > i ? to - 1 : to) }} /> : null))}{drop != null && <i className="drop-line" style={{ left: (starts[drop] ?? total) * px }} />}</div>)}
          {track('Visual layers', 'image', 'visual', most(visuals), 24, visuals.map(({ item, lane }) => seen(win, item.start * px, item.duration * px) && <Clip key={item.id} {...base} disabled={busy || item.locked} item={item} lane={lane} h={24} tone="visual" icon={item.locked ? 'lock' : undefined} muted={item.off || p.hiddenTracks.includes('visual')} on={sel?.kind === 'layer' && sel.id === item.id} onPick={() => pick({ kind: 'layer', id: item.id })} onCommit={moveLayer} />), hide('visual', 'visual layers'))}
          {track('Text & captions', 'text', 'text', most(texts), 24, texts.map(({ item, lane }) => seen(win, item.start * px, item.duration * px) && <Clip key={item.id} {...base} disabled={busy || item.locked} item={item} lane={lane} h={24} tone="text" icon={item.locked ? 'lock' : item.what === 'layer' ? 'text' : undefined} muted={item.off || p.hiddenTracks.includes('text')} on={sel?.kind === item.what && sel.id === item.id} onPick={() => pick({ kind: item.what, id: item.id })} onCommit={item.what === 'layer' ? moveLayer : (id, n) => void edit({ type: 'caption.patch', id, patch: { ...anchor(p, n.start, true), duration: n.duration } })} />), hide('text', 'text and captions'))}
          {AUDIO.map((k) => {
            const list = lanes(p.audio.filter((a) => a.kind === k.kind).map((a) => ({ id: a.id, name: a.name.replace(/^Voice: /, ''), start: absStart(p, a), duration: a.duration, min: 0.05, maxLeft: a.offset, maxDur: a.source - a.offset, clip: a })))
            const off = p.mutedTracks.includes(k.kind)
            const h = most(list) > 2 ? 24 : 32
            return <div key={k.kind} style={{ display: 'contents' }}>{track(k.name, k.icon, k.kind, most(list), h, list.map(({ item, lane }) => seen(win, item.start * px, item.duration * px) && <Clip key={item.id} {...base} disabled={busy} item={item} lane={lane} h={h} tone={k.kind} muted={off || item.clip.muted} on={sel?.kind === 'audio' && sel.id === item.id} onPick={() => pick({ kind: 'audio', id: item.id })}
              onCommit={(id, n, from, side) => void edit({ type: 'audio.patch', id, patch: { ...anchor(p, n.start, !!item.clip.sceneId), duration: n.duration, ...(side === 'l' ? { offset: Math.max(0, item.clip.offset + (n.start - from.start)) } : {}) } })}><Wave projectId={p.id} clip={item.clip} width={item.duration * px} height={h} from={win.from - item.start * px} to={win.to - item.start * px} /></Clip>), { icon: off ? 'mute' : 'sound', on: off, label: off ? `Turn ${k.name.toLowerCase()} on` : `Mute ${k.name.toLowerCase()}`, run: () => void edit({ type: 'track.mute', kind: k.kind, muted: !off }) })}</div>
          })}
          <div className="playhead" ref={head}><i title="Drag to move through the film" onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); player.pause() }} onPointerMove={(e) => { if (e.buttons & 1) scrub(e) }} /></div>
        </div>
      </div>}
    </section>
  )
}
