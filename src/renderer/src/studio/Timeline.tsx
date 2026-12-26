import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as PE, type ReactNode } from 'react'
import type { AudioClip, AudioKind, Project, Scene } from '../../../shared/model'
import { canCut, canSplit, MIN_SCENE } from '../../../shared/ops'
import { absStart, anchor, clock, pace, shown, snap, totalDuration } from '../../../shared/timing'
import { Tiles } from '../film/Ruler'
import { sceneItems } from '../film/sceneMenu'
import { spread } from '../film/Transport'
import { copySelected, cutScene, deleteSelected, duplicateSelected, goTo, goToMoment, reorderScene, selectScene, splitSelected, trimScene, updateAudioClip, updateCaption, updateSceneDuration } from '../lib/actions'
import { attempt } from '../lib/bridge'
import { chaptersOf } from '../lib/chapters'
import { player, usePlayer } from '../lib/player'
import { edit, set, useProject, useStudio, type Selection } from '../lib/store'
import { useWishes } from '../lib/wishes'
import { IconButton, popMenu, TextField, type MenuItem } from '../ui/controls'
import { Icon, type IconName } from '../ui/icons'
import { placeItem } from './clips'

const HEAD = 152
const SCENE_H = 62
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

const peakCache = new Map<string, Promise<{ peaks: number[]; perSecond: number } | null>>()
type Level = Pick<AudioClip, 'volume' | 'fadeIn' | 'fadeOut'>
/** Peaks measured from the sound itself, as loud as they will be heard. Only the stretch on screen is drawn. */
const Wave = memo(function Wave({ projectId, clip, volume, fadeIn, fadeOut, width, height, from, to, tone }: { projectId: string; clip: AudioClip; width: number; height: number; from: number; to: number; tone: string } & Level) {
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
        const fade = Math.min(1, fadeIn ? t0 / fadeIn : 1, fadeOut ? (clip.duration - t0) / fadeOut : 1)
        const h = Math.max(1, Math.min(1, m * Math.min(1.2, volume) * Math.max(0, fade)) * (height - 6))
        g.fillRect(x - x0, mid - h / 2, 1.6, h)
      }
    })
    return () => { live = false }
  }, [projectId, clip.file, clip.offset, clip.duration, volume, fadeIn, fadeOut, w, x0, width, height, tone])
  return <canvas ref={ref} style={{ left: x0, width: w, height }} aria-hidden="true" />
})
/** Something that changes while a hand moves. The hand can let go before the last change was drawn, so what counts is read from the third one and not from the screen. */
function useHeld<T>() {
  const [drawn, draw] = useState<T | null>(null)
  const now = useRef<T | null>(null)
  const [set] = useState(() => (v: T | null) => { now.current = v; draw(v) })
  return [drawn, set, now] as const
}
const LOUD = 1.5
/** What a hand on the line of a sound does to its volume: how far it went up or down, and when it let go. */
type Lift = { pull: (dy: number, fine: boolean) => void; drop: () => void }
/** The sound on its clip: how loud it is as a line to drag, and how it fades as two handles at the corners. */
function Sound({ p, a, w, h, px, win, x, on, tone, lift }: { p: Project; a: AudioClip; w: number; h: number; px: number; win: Window; x: number; on: boolean; tone: string; lift: { current: Lift | null } }) {
  const [held, setHeld, now] = useHeld<Partial<Level>>()
  const drag = useRef<{ x: number; what: 'fadeIn' | 'fadeOut'; from: number } | null>(null)
  useEffect(() => setHeld(null), [a.volume, a.fadeIn, a.fadeOut])
  const { volume, fadeIn, fadeOut } = { ...a, ...held }
  const half = Math.min(8, a.duration / 2)
  const y = 3 + (1 - volume / LOUD) * (h - 6)
  // The clip itself feels the hand on the line, because a sideways pull there still moves the sound.
  lift.current = {
    pull: (dy, fine) => { const v = Math.min(LOUD, Math.max(0, a.volume - (dy / (h - 6)) * LOUD * (fine ? 0.25 : 1))); setHeld({ volume: Math.abs(v - 1) < 0.03 ? 1 : +v.toFixed(2) }) }, // the usual loudness is easy to hit
    drop: () => { const v = now.current; if (v?.volume != null && v.volume !== a.volume) updateAudioClip(a.id, v); else setHeld(null) }
  }
  const down = (what: 'fadeIn' | 'fadeOut') => (e: PE) => { if (e.button) return; e.stopPropagation(); set({ sel: { kind: 'audio', id: a.id } }); e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, what, from: a[what] } }
  const move = (e: PE) => { const d = drag.current; if (!d) return; e.stopPropagation(); setHeld({ [d.what]: +Math.min(half, Math.max(0, d.from + ((e.clientX - d.x) / px) * (d.what === 'fadeIn' ? 1 : -1))).toFixed(2) }) }
  const up = (e: PE) => { const d = drag.current; drag.current = null; e.stopPropagation(); const v = now.current; if (d && v && v[d.what] !== a[d.what]) updateAudioClip(a.id, v); else setHeld(null) }
  const hands = { onPointerMove: move, onPointerUp: up, onPointerCancel: () => { drag.current = null; setHeld(null) }, onDoubleClick: (e: { stopPropagation(): void }) => e.stopPropagation() }
  const wide = w > 46
  return <>
    <Wave projectId={p.id} clip={a} volume={volume} fadeIn={fadeIn} fadeOut={fadeOut} width={w} height={h} from={win.from - x} to={win.to - x} tone={tone} />
    {wide && <svg className="su-level" width={w} height={h} aria-hidden="true"><path d={`M0 ${h}L${fadeIn * px} ${y}L${w - fadeOut * px} ${y}L${w} ${h}`} /></svg>}
    {wide && <>
      <i className="su-vol" title="Drag up or down for the volume" style={{ top: y - 4, left: fadeIn * px, right: fadeOut * px }} />
      {on && <><i className="su-fade" title="Drag for the fade in" style={{ left: fadeIn * px }} onPointerDown={down('fadeIn')} {...hands} /><i className="su-fade" title="Drag for the fade out" style={{ left: w - fadeOut * px }} onPointerDown={down('fadeOut')} {...hands} /></>}
      {held && <span className="clip-tip">{held.volume != null ? `${Math.round(held.volume * 100)}%` : `${(held.fadeIn ?? held.fadeOut ?? 0).toFixed(1)} s`}</span>}
    </>}
  </>
}

/** A moment that clips are pulled to, and the clip it belongs to. */
type Mark = readonly [t: number, id?: string]
interface ClipProps { item: Item; lane: number; h: number; px: number; marks: Mark[] | null; fps: number; on: boolean; disabled: boolean; tone: string; muted?: boolean; icon?: IconName; typing?: { value: string; most: number; save: (v: string) => void; stop: () => void } | null; onType?: () => void; onPick: () => void; onCommit: Commit; menu: () => MenuItem[]; lift?: { current: Lift | null }; children?: ReactNode }
function Clip({ item, lane, h, px, marks, fps, on, disabled, tone, muted, icon, typing, onType, onPick, onCommit, menu, lift, children }: ClipProps) {
  const [ghost, setGhost, now] = useHeld<Span>()
  const drag = useRef<{ x: number; y: number; side: 'move' | 'l' | 'r'; from: Span; /** On the line of a sound: undecided until the hand goes one way or the other. */ line: 'maybe' | 'yes' | 'no' } | null>(null)
  useEffect(() => setGhost(null), [item.start, item.duration])
  /** The edge that lies close to a moment. A clip is not held back by its own old place. */
  const edge = (t: number): number | null => { let best: number | null = null; let gap = 7 / px; if (marks) for (const [m, id] of [...marks, [usePlayer.getState().t] as Mark]) if (id !== item.id && Math.abs(m - t) < gap) { best = m; gap = Math.abs(m - t) } return best }
  const near = (t: number) => edge(t) ?? snap(t, fps)
  const work = (dx: number): Span => {
    const { side, from } = drag.current!
    const end = from.start + from.duration
    if (side === 'move') {
      const [a, z] = [from.start + dx, end + dx]
      const [s, e] = [edge(a), edge(z)]
      return { start: Math.max(0, s != null && (e == null || Math.abs(s - a) <= Math.abs(e - z)) ? s : e != null ? e - from.duration : snap(a, fps)), duration: from.duration }
    }
    if (side === 'r') return { start: from.start, duration: Math.min(item.maxDur ?? 1e9, Math.max(item.min ?? 0.1, near(end + dx) - from.start)) }
    const s = Math.min(end - (item.min ?? 0.1), Math.max(0, from.start - (item.maxLeft ?? 1e9), near(from.start + dx)))
    return { start: s, duration: end - s }
  }
  const down = (e: PE, side: 'move' | 'l' | 'r') => { if (e.button || typing) return; e.stopPropagation(); onPick(); if (disabled) return; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, side, from: { start: item.start, duration: item.duration }, line: lift && side === 'move' && (e.target as HTMLElement).matches('.su-vol') ? 'maybe' : 'no' } }
  const move = (e: PE) => {
    const d = drag.current
    if (!d) return
    const [dx, dy] = [e.clientX - d.x, e.clientY - d.y]
    if (d.line === 'maybe') { if (Math.hypot(dx, dy) < 4) return; d.line = Math.abs(dy) > Math.abs(dx) ? 'yes' : 'no' }
    if (d.line === 'yes') return lift!.current?.pull(dy, e.shiftKey)
    if (now.current || Math.abs(dx) > 3) setGhost(work(dx / px))
  }
  const up = () => { const d = drag.current; drag.current = null; if (d?.line === 'yes') return lift!.current?.drop(); const g = now.current; if (!d || !g) return; if (Math.abs(g.start - d.from.start) < 1e-4 && Math.abs(g.duration - d.from.duration) < 1e-4) setGhost(null); else onCommit(item.id, g, d.from, d.side) }
  const s = ghost ?? item
  const w = Math.max(4, s.duration * px - 1)
  const grip = (side: 'l' | 'r') => <i className={`grip-${side}`} title={side === 'l' ? 'Drag to change the beginning' : 'Drag to change the end'} onPointerDown={(e) => down(e, side)} onPointerMove={(e) => { e.stopPropagation(); move(e) }} onPointerUp={(e) => { e.stopPropagation(); up() }} />
  return (
    <div className="clip" data-tone={tone} data-on={on || undefined} data-muted={muted || undefined} data-moving={!!ghost || undefined} data-typing={!!typing || undefined} style={{ left: s.start * px, width: w, top: lane * (h + 3) + 3, height: h }} role="button" tabIndex={0} aria-label={`${item.name}, starts at ${clock(item.start)}`} aria-pressed={on} title={typing ? undefined : item.name}
      onPointerDown={(e) => down(e, 'move')} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; setGhost(null) }} onDoubleClick={() => { if (!disabled) onType?.() }} onContextMenu={(e) => { onPick(); popMenu(e, menu()) }} onKeyDown={(e) => {
        if (typing) return
        if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); if (on && onType && !disabled) onType(); else onPick() }
        if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !disabled) { e.preventDefault(); e.stopPropagation(); const from = { start: item.start, duration: item.duration }; onCommit(item.id, { ...from, start: Math.max(0, item.start + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 0.5 : 1 / fps)) }, from, 'move') }
      }}>
      {children}
      {typing ? <span className="su-type" style={{ width: Math.max(170, w) }} onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}><TextField autoFocus className="input" aria-label="Words" value={typing.value} maxLength={typing.most} onSave={typing.save} onLeave={typing.stop} /></span> : <span className="clip-name">{icon && <Icon name={icon} size={12} />}{item.name}</span>}
      {!disabled && !typing && <>{grip('l')}{grip('r')}</>}
      {ghost && <span className="clip-tip">{drag.current?.side === 'move' ? clock(ghost.start) : `${ghost.duration.toFixed(2)}s`}</span>}
    </div>
  )
}
function SceneClip({ p, s, i, x, px, on, disabled, win, onDrag }: { p: Project; s: Scene; i: number; x: number; px: number; on: boolean; disabled: boolean; win: Window; onDrag: (x: number | null, drop?: boolean) => void }) {
  /** The length while its end is dragged, or how much is taken off its front. */
  const [end, setEnd, endNow] = useHeld<number>()
  const [front, setFront, frontNow] = useHeld<number>()
  const from = useRef<{ x: number; duration: number } | null>(null)
  const pull = useRef<{ x: number; moved: boolean } | null>(null)
  useEffect(() => { setEnd(null); setFront(null) }, [s.duration, s.show?.from])
  const w = (end ?? s.duration - (front ?? 0)) * px
  const left = x + (front ?? 0) * px
  const least = -shown(s).from / Math.max(0.01, pace(s))
  const hold = (e: PE) => { e.stopPropagation(); if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); from.current = { x: e.clientX, duration: s.duration } }
  const by = (e: PE) => (e.clientX - from.current!.x) / px
  return (
    <div className="clip scene-clip" data-on={on || undefined} data-state={s.state} data-moving={end != null || front != null || undefined} style={{ left, width: Math.max(4, w - 1) }} role="button" tabIndex={0} aria-label={`Scene ${i + 1}, ${s.name}, ${s.duration.toFixed(1)} seconds`} aria-pressed={on} title={s.name}
      onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); pull.current = { x: e.clientX, moved: false } }}
      onPointerMove={(e) => { if (!pull.current || disabled) return; if (Math.abs(e.clientX - pull.current.x) > 6) pull.current.moved = true; if (pull.current.moved) onDrag(e.clientX) }}
      onPointerUp={(e) => { const m = pull.current; pull.current = null; if (m?.moved) onDrag(e.clientX, true); else if (m) selectScene(s.id) }} onPointerCancel={() => { pull.current = null; onDrag(null) }} onContextMenu={(e) => popMenu(e, sceneItems(s))}
      onKeyDown={(e) => { if (e.key === 'Enter') selectScene(s.id); if (e.altKey && !disabled && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); e.stopPropagation(); reorderScene(s.id, i + (e.key === 'ArrowRight' ? 1 : -1)) } }}>
      <span className="clip-name">{s.transition.type !== 'cut' && i > 0 && <Icon name="join" size={12} />}<span>{s.name}</span><b className="num">{s.duration.toFixed(1)}s</b></span>
      <span className="strip-tiles">{s.rev > 0 && <Tiles id={p.id} s={s} w={w} h={SCENE_H - 18} ratio={p.width / p.height} from={win.from - left} to={win.to - left} />}</span>
      {s.state === 'generating' && <i className="busy-line" />}
      {!disabled && s.rev > 0 && <i className="grip-l" title="Drag to change where the scene begins" onPointerDown={hold} onPointerMove={(e) => { e.stopPropagation(); if (from.current) setFront(Math.min(s.duration - MIN_SCENE, Math.max(least, snap(by(e), p.fps)))) }} onPointerUp={(e) => { e.stopPropagation(); from.current = null; const v = frontNow.current; if (v && Math.abs(v) > 1e-3) trimScene(s.id, v); else setFront(null) }} />}
      {!disabled && <i className="grip-r" title="Drag to change the length" onPointerDown={hold} onPointerMove={(e) => { e.stopPropagation(); if (from.current) setEnd(Math.max(MIN_SCENE, snap(from.current.duration + by(e), p.fps))) }} onPointerUp={(e) => { e.stopPropagation(); from.current = null; const v = endNow.current; if (v != null && Math.abs(v - s.duration) > 1e-3) updateSceneDuration(s.id, v); else setEnd(null) }} />}
      {(end != null || front != null) && <span className="clip-tip">{(end ?? s.duration - front!).toFixed(2)}s</span>}
    </div>
  )
}
/** A clip and the sound on it. Both feel the same hand. */
function SoundClip({ sound, ...clip }: Omit<ClipProps, 'lift' | 'children'> & { sound: Omit<Parameters<typeof Sound>[0], 'lift'> }) {
  const lift = useRef<Lift | null>(null)
  return <Clip {...clip} lift={lift}><Sound {...sound} lift={lift} /></Clip>
}
const AUDIO: { kind: AudioKind; name: string; icon: IconName }[] = [{ kind: 'narration', name: 'Narration', icon: 'voice' }, { kind: 'music', name: 'Music', icon: 'music' }, { kind: 'sfx', name: 'Sound effects', icon: 'wave' }]
const deep = (l: { lane: number }[]) => Math.max(-1, ...l.map((x) => x.lane)) + 1

/** Cuts whatever is selected at the playhead: a clip, or else the scene under it. */
export function SplitButton() {
  const p = useProject()
  const busy = useStudio((s) => s.live!.busy)
  const sel = useStudio((s) => s.sel)
  const sceneId = useStudio((s) => s.sceneId)
  const clip = sel?.kind === 'audio' || sel?.kind === 'caption' || sel?.kind === 'layer' ? { kind: sel.kind, id: sel.id } : null
  const ok = usePlayer((s) => !busy && (clip ? canSplit(p, clip.kind, clip.id, snap(s.t, p.fps)) : !!sceneId && canCut(p, sceneId, s.t)))
  return <IconButton icon="scissors" size={17} label={clip ? 'Split the selected clip at the playhead' : 'Cut the scene at the playhead'} title={`${clip ? 'Split at the playhead' : 'Cut the scene at the playhead'} (S)`} disabled={!ok} onClick={() => (clip ? splitSelected() : cutScene())} />
}
export function SnapButton() {
  const [on, setOn] = useState(snapping())
  useEffect(() => { const f = () => setOn(snapping()); addEventListener('snap', f); return () => removeEventListener('snap', f) }, [])
  return <IconButton icon="magnet" size={16} label="Snap to clips and the playhead" aria-pressed={on} onClick={() => { localStorage.setItem('snap', on ? 'off' : 'on'); dispatchEvent(new Event('snap')) }} />
}
const snapping = () => localStorage.getItem('snap') !== 'off'

export function Timeline() {
  const p = useProject()
  const sel = useStudio((s) => s.sel)
  const sceneId = useStudio((s) => s.sceneId)
  const busy = useStudio((s) => s.live!.busy)
  const tone = useStudio((s) => s.settings?.studio ?? 'dark')
  const notes = useWishes()
  const total = Math.max(1, totalDuration(p))
  const scroll = useRef<HTMLDivElement>(null)
  const head = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(900)
  const [zoom, setZoom] = useState(1)
  const [left, setLeft] = useState(0)
  const [drop, setDrop] = useState<number | null>(null)
  const [snaps, setSnaps] = useState(snapping())
  const [typing, setTyping] = useState<string | null>(null)
  const [warm, setWarm] = useState(false)
  // Zoomed in all the way, single frames can be told apart, however long the film is.
  const fit = Math.max(3, (room - HEAD - 28) / total)
  const most = Math.max(24, (11 * p.fps) / fit)
  const px = fit * zoom
  useEffect(() => { const f = () => setSnaps(snapping()); addEventListener('snap', f); return () => removeEventListener('snap', f) }, [])
  useLayoutEffect(() => { const o = new ResizeObserver(() => setRoom(scroll.current?.clientWidth ?? 900)); o.observe(scroll.current!); return () => o.disconnect() }, [])
  // The clips are drawn a moment after the panel is on screen, so opening the Studio stays smooth.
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
  }, [px, total])
  // Keep the moment under the pointer, or the playhead, in place while zooming.
  const hold = useRef<{ t: number; x: number } | null>(null)
  const zoomTo = (z: number, clientX?: number) => {
    const s = scroll.current!
    const x = clientX == null ? HEAD + usePlayer.getState().t * px - s.scrollLeft : clientX - s.getBoundingClientRect().left
    hold.current = { t: (s.scrollLeft + x - HEAD) / px, x }
    setZoom(Math.min(most, Math.max(1, z)))
  }
  useLayoutEffect(() => { const h = hold.current; if (h && scroll.current) { scroll.current.scrollLeft = HEAD + h.t * px - h.x; hold.current = null } }, [px])
  useEffect(() => { const el = scroll.current; if (!el) return; const h = (e: WheelEvent) => { if (e.ctrlKey) { e.preventDefault(); zoomTo(zoom * (e.deltaY < 0 ? 1.18 : 0.85), e.clientX) } }; el.addEventListener('wheel', h, { passive: false }); return () => el.removeEventListener('wheel', h) }, [zoom, px])
  const at = (clientX: number) => Math.max(0, Math.min(total, (clientX - inner.current!.getBoundingClientRect().left - HEAD) / px))
  const scrub = (e: PE) => goTo(Math.min(total - 0.5 / p.fps, snap(at(e.clientX), p.fps)))
  const starts = useMemo(() => { let t = 0; return p.scenes.map((s) => { const a = t; t += s.duration; return a }) }, [p.scenes])
  const marks = useMemo<Mark[]>(() => [...starts.map((t) => [t] as Mark), [total], ...p.audio.flatMap((a) => [[absStart(p, a), a.id], [absStart(p, a) + a.duration, a.id]] as Mark[]), ...p.layers.flatMap((l) => [[l.start, l.id], [l.start + l.duration, l.id]] as Mark[])], [p, starts, total])
  const win = useMemo<Window>(() => ({ from: left - 500, to: left + room + 700 }), [left, room])
  const step = [0.2, 0.5, 1, 2, 5, 10, 15, 30, 60].find((s) => s * px > 58) ?? 120
  const chapters = chaptersOf(p)
  const pins = notes.flatMap(({ w, n }) => { const i = w.state === 'done' ? -1 : p.scenes.findIndex((s) => s.id === w.sceneId); return i < 0 ? [] : [{ w, n, x: (starts[i] + Math.min(w.t ?? 0, p.scenes[i].duration)) * px }] })
  const stands = spread(pins.map((k) => k.x), 24, total * px)
  /** What stands on the ruler instead of a time: a note, or the flag of a chapter. */
  const taken = [...stands.map((x) => [x - 12, x + 12]), ...chapters.slice(1).map((c) => [c.start * px, c.start * px + 18])]
  const pick = (s: Selection) => set({ sel: s })
  const texts = useMemo(() => lanes([...p.layers.filter((l) => l.kind === 'text').map((l) => ({ id: l.id, name: l.name, start: l.start, duration: l.duration, what: 'layer' as const, off: l.hidden, locked: l.locked, text: l.text })), ...p.captions.map((c) => ({ id: c.id, name: c.text || 'Empty caption', start: absStart(p, c), duration: c.duration, what: 'caption' as const, off: false, locked: false, text: c.text }))]), [p])
  const visuals = useMemo(() => lanes(p.layers.filter((l) => l.kind === 'image').map((l) => ({ id: l.id, name: l.name, start: l.start, duration: l.duration, off: l.hidden, locked: l.locked }))), [p])
  const track = (name: string, icon: IconName, kind: string, count: number, h: number, body: ReactNode, side?: { icon: IconName; on: boolean; label: string; run: () => void }) => (
    <div className="track" data-tone={kind} style={{ height: count ? count * (h + 3) + 5 : 26 }}>
      <div className="track-head"><i><Icon name={icon} size={14} /></i><span>{name}</span>{side && <IconButton icon={side.icon} size={15} label={side.label} aria-pressed={side.on} onClick={side.run} />}</div>
      <div className="track-lane">{warm && body}</div>
    </div>
  )
  const base = { px, marks: snaps ? marks : null, fps: p.fps }
  const slot = (x: number) => { const t = at(x); let k = 0; for (const [i, s] of p.scenes.entries()) { if (t < starts[i] + s.duration / 2) return k; k++ } return k }
  const hide = (kind: 'visual' | 'text', name: string) => { const on = p.hiddenTracks.includes(kind); return { icon: (on ? 'hide' : 'eye') as IconName, on, label: on ? `Show ${name}` : `Hide ${name}`, run: () => void edit({ type: 'track.hide', kind, hidden: !on }) } }
  const moveLayer: Commit = (id, n) => void edit({ type: 'layer.patch', id, patch: { start: n.start, duration: n.duration } })
  /** What a right click offers. The clip is selected first, so every entry is about it. */
  const menu = (own: MenuItem[], fixed = false) => (): MenuItem[] => [...own, { label: 'Split at the playhead', icon: 'scissors', keys: 'S', disabled: busy || fixed, run: splitSelected }, { label: 'Duplicate', icon: 'copy', keys: 'Ctrl+D', disabled: busy, run: duplicateSelected }, { label: 'Copy', keys: 'Ctrl+C', run: () => void copySelected() }, null, { label: 'Delete', icon: 'trash', keys: 'Delete', danger: true, disabled: busy || fixed, run: deleteSelected }]
  const type = (id: string): MenuItem => ({ label: 'Change the words', icon: 'pencil', keys: 'Enter', disabled: busy, run: () => setTyping(id) })
  return (
    <div className="tl-scroll" ref={scroll} onScroll={(e) => { const x = Math.round(e.currentTarget.scrollLeft / 200) * 200; if (x !== left) setLeft(x) }}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('reel/media') && !busy) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy' } }}
      onDrop={(e) => { const d = e.dataTransfer.getData('reel/media'); if (d && !busy) { e.preventDefault(); void placeItem(JSON.parse(d), snap(at(e.clientX), p.fps)) } }}
      onPointerDown={(e) => { if ((e.target as HTMLElement).matches('.track-lane, .tl-inner, .scene-lane')) set({ sel: null }) }}>
      <div className="tl-inner" ref={inner} style={{ width: HEAD + total * px + 28 }}>
        {/* It stands beside the ruler and not in it, so that nothing that scrolls ever covers it. */}
        <span className="ruler-corner">
          <IconButton icon="minus" size={14} label="Zoom out" disabled={zoom <= 1} onClick={() => zoomTo(zoom / 1.5)} />
          <input type="range" aria-label="Timeline zoom" min={0} max={1} step={0.01} value={Math.log(zoom) / Math.log(most)} style={{ '--at': `${Math.min(1, Math.log(zoom) / Math.log(most)) * 100}%` } as never} onChange={(e) => zoomTo(most ** +e.target.value)} />
          <IconButton icon="plus" size={14} label="Zoom in" disabled={zoom >= most} onClick={() => zoomTo(zoom * 1.5)} />
          <IconButton icon="fit" size={14} label="Fit the whole film" disabled={zoom === 1} onClick={() => setZoom(1)} />
        </span>
        <div className="ruler" onPointerDown={(e) => { if (e.button || (e.target as HTMLElement).closest('button')) return; e.currentTarget.setPointerCapture(e.pointerId); player.pause(); scrub(e) }} onPointerMove={(e) => { if (e.buttons & 1 && e.currentTarget.hasPointerCapture(e.pointerId)) scrub(e) }}>
          {Array.from({ length: Math.floor(total / step) + 1 }, (_, i) => i).filter((i) => seen(win, i * step * px, 60) && (i === 0 || i * step * px < total * px - 34) && !taken.some(([a, z]) => z > i * step * px && a < i * step * px + 32)).map((i) => <span key={i} className="tick" style={{ left: HEAD + i * step * px }}>{step < 1 ? (i * step).toFixed(1) : clock(i * step)}</span>)}
          {chapters.length > 1 && chapters.slice(1).map((c) => <span key={c.i} className="su-chapter" style={{ left: HEAD + c.start * px }} title={c.name}><b>{c.i + 1}</b></span>)}
          {pins.map(({ w, n }, i) => <button key={w.id} type="button" className="pin-n su-pin" data-state={w.state} aria-label={`Go to note ${n}`} title={w.text} style={{ left: HEAD + stands[i] }} onClick={() => { selectScene(w.sceneId!); if (w.t != null) goToMoment(w.sceneId!, w.t) }}>{n}</button>)}
        </div>
        {track('Scenes', 'film', 'scene', 1, SCENE_H, <div className="scene-lane">{p.scenes.map((s, i) => (seen(win, starts[i] * px, s.duration * px) ? <SceneClip key={s.id} p={p} s={s} i={i} x={starts[i] * px} px={px} win={win} disabled={busy} on={s.id === sceneId} onDrag={(x, done) => { if (x == null) return setDrop(null); const to = slot(x); if (!done) return setDrop(to); setDrop(null); reorderScene(s.id, to > i ? to - 1 : to) }} /> : null))}{drop != null && <i className="drop-line" style={{ left: (starts[drop] ?? total) * px }} />}</div>)}
        {track('Visual layers', 'image', 'visual', deep(visuals), 24, visuals.map(({ item, lane }) => seen(win, item.start * px, item.duration * px) && <Clip key={item.id} {...base} disabled={busy || item.locked} item={item} lane={lane} h={24} tone="visual" icon={item.locked ? 'lock' : undefined} muted={item.off || p.hiddenTracks.includes('visual')} on={sel?.kind === 'layer' && sel.id === item.id} onPick={() => pick({ kind: 'layer', id: item.id })} onCommit={moveLayer} menu={menu([], item.locked)} />), hide('visual', 'visual layers'))}
        {track('Text & captions', 'text', 'text', deep(texts), 24, texts.map(({ item, lane }) => seen(win, item.start * px, item.duration * px) && <Clip key={item.id} {...base} disabled={busy || item.locked} item={item} lane={lane} h={24} tone="text" icon={item.locked ? 'lock' : item.what === 'layer' ? 'text' : undefined} muted={item.off || p.hiddenTracks.includes('text')} on={sel?.kind === item.what && sel.id === item.id} onPick={() => pick({ kind: item.what, id: item.id })}
          typing={typing === item.id ? { value: item.text, most: item.what === 'layer' ? 400 : 240, save: (v) => { if (item.what === 'caption') updateCaption(item.id, { text: v }); else void edit({ type: 'layer.patch', id: item.id, patch: { text: v, name: v.trim().slice(0, 40) || 'Title' } }) }, stop: () => setTyping(null) } : null} onType={() => setTyping(item.id)} menu={menu([type(item.id)], item.locked)}
          onCommit={item.what === 'layer' ? moveLayer : (id, n) => void edit({ type: 'caption.patch', id, patch: { ...anchor(p, n.start, true), duration: n.duration } })} />), hide('text', 'text and captions'))}
        {AUDIO.map((k) => {
          const list = lanes(p.audio.filter((a) => a.kind === k.kind).map((a) => ({ id: a.id, name: a.name.replace(/^Voice: /, ''), start: absStart(p, a), duration: a.duration, min: 0.05, maxLeft: a.offset, maxDur: a.source - a.offset, clip: a })))
          const off = p.mutedTracks.includes(k.kind)
          const h = deep(list) > 2 ? 26 : 38
          return <div key={k.kind} style={{ display: 'contents' }}>{track(k.name, k.icon, k.kind, deep(list), h, list.map(({ item, lane }) => { const on = sel?.kind === 'audio' && sel.id === item.id; return seen(win, item.start * px, item.duration * px) && <SoundClip key={item.id} {...base} sound={{ p, a: item.clip, w: Math.max(4, item.duration * px - 1), h, px, win, x: item.start * px, on, tone }} disabled={busy} item={item} lane={lane} h={h} tone={k.kind} muted={off || item.clip.muted} on={on} onPick={() => pick({ kind: 'audio', id: item.id })} menu={menu([{ label: item.clip.muted ? 'Turn it on' : 'Mute', icon: item.clip.muted ? 'sound' : 'mute', run: () => updateAudioClip(item.id, { muted: !item.clip.muted }) }])}
            onCommit={(id, n, from, side) => void edit({ type: 'audio.patch', id, patch: { ...anchor(p, n.start, !!item.clip.sceneId), duration: n.duration, ...(side === 'l' ? { offset: Math.max(0, item.clip.offset + (n.start - from.start)) } : {}) } })} /> }), { icon: off ? 'mute' : 'sound', on: off, label: off ? `Turn ${k.name.toLowerCase()} on` : `Mute ${k.name.toLowerCase()}`, run: () => void edit({ type: 'track.mute', kind: k.kind, muted: !off }) })}</div>
        })}
        <div className="playhead" ref={head}><i title="Drag to move through the film" onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); player.pause() }} onPointerMove={(e) => { if (e.buttons & 1) scrub(e) }} /></div>
      </div>
    </div>
  )
}
