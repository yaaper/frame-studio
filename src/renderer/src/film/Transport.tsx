import { useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent as PE, type ReactNode } from 'react'
import { mmss, timecode, totalDuration } from '../../../shared/timing'
import { goTo, setCinema, stepScene, togglePlay } from '../lib/actions'
import { chaptersOf } from '../lib/chapters'
import { player, usePlayer } from '../lib/player'
import { set, useProject, useStudio } from '../lib/store'
import { IconButton } from '../ui/controls'

export const clockText = (t: number) => mmss(Math.floor(Math.max(0, t) + 0.001)).replace(/^0/, '')
/** The time now and the length. It moves by itself, so nothing else is drawn again while the film plays. */
export function Clock({ exact }: { exact?: boolean }) {
  const p = useProject()
  const ref = useRef<HTMLElement>(null)
  const text = (t: number) => (exact ? timecode(t, p.fps) : clockText(t))
  useLayoutEffect(() => { const show = () => { if (ref.current) ref.current.textContent = text(usePlayer.getState().t) }; show(); return usePlayer.subscribe(show) }, [exact, p.fps])
  return <output className="clock" title={exact ? 'Minutes, seconds, frames' : undefined}><b ref={ref} /> <span>/ {exact ? timecode(totalDuration(p), p.fps) : mmss(totalDuration(p)).replace(/^0/, '')}</span></output>
}
export function PlayButtons({ size = 20 }: { size?: number }) {
  const p = useProject()
  const playing = usePlayer((s) => s.playing)
  const sceneId = useStudio((s) => s.sceneId)
  const one = useStudio((s) => s.playScope === 'scene')
  const i = p.scenes.findIndex((s) => s.id === sceneId)
  const drawn = p.scenes.some((x) => x.rev > 0)
  return <>
    <IconButton icon="prev" size={16} label="Previous scene" title="Previous scene (←)" disabled={i <= 0} onClick={() => stepScene(-1)} />
    <IconButton icon={playing ? 'pause' : 'play'} size={size} className="play" label={playing ? 'Pause' : 'Play'} title={`${playing ? 'Pause' : one ? 'Play this scene' : 'Play the film'} (Space)`} disabled={!drawn || (one && !p.scenes[i]?.rev)} onClick={() => togglePlay()} />
    <IconButton icon="next" size={16} label="Next scene" title="Next scene (→)" disabled={i < 0 || i >= p.scenes.length - 1} onClick={() => stepScene(1)} />
  </>
}
export function PlayExtras() {
  const muted = usePlayer((s) => s.muted)
  const one = useStudio((s) => s.playScope === 'scene')
  const cinema = useStudio((s) => s.cinema)
  const drawn = useProject().scenes.some((x) => x.rev > 0)
  return <>
    <IconButton icon="one" size={18} label="Play only the selected scene" aria-pressed={one} onClick={() => { if (usePlayer.getState().playing) player.pause(); set({ playScope: one ? 'film' : 'scene' }) }} />
    <IconButton icon={muted ? 'mute' : 'sound'} size={18} label={muted ? 'Turn sound on' : 'Turn sound off'} onClick={() => player.mute(!muted)} />
    <IconButton icon={cinema ? 'unfull' : 'full'} size={18} label={cinema ? 'Leave full screen' : 'Full screen'} title={cinema ? 'Leave full screen (Esc)' : 'Full screen (F)'} disabled={!drawn} onClick={() => setCinema(!cinema)} />
  </>
}
/** One row with everything that plays the film. */
export const Transport = ({ children, className = '' }: { children?: ReactNode; className?: string }) => <div className={`transport ${className}`}><PlayButtons /><Clock />{children ?? <span className="spacer" />}<PlayExtras /></div>

/**
 * A line of time for the keyboard: half a second with an arrow, one frame with Shift, five seconds with Page Up and Down.
 * The mouse works with the line itself, so a click leaves the arrows to the scenes.
 */
export function TimeGrip({ total }: { total: number }) {
  const { fps } = useProject()
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => { const show = () => { const { t } = usePlayer.getState(); ref.current?.setAttribute('aria-valuenow', String(Math.round(t))); ref.current?.setAttribute('aria-valuetext', `${clockText(t)} of ${clockText(total)}`) }; show(); return usePlayer.subscribe(show) }, [total])
  const keys = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const { t } = usePlayer.getState()
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]
    const to = by ? t + by * (e.shiftKey ? 1 / fps : 0.5) : e.key === 'PageUp' ? t + 5 : e.key === 'PageDown' ? t - 5 : e.key === 'Home' ? 0 : e.key === 'End' ? total : null
    if (to == null) return
    e.preventDefault(); e.stopPropagation()
    player.pause()
    goTo(Math.min(total - 0.5 / fps, Math.max(0, to)))
  }
  return <span ref={ref} className="time-grip" role="slider" tabIndex={0} aria-label="Place in the film" aria-valuemin={0} aria-valuemax={Math.round(total)} title="Arrow keys move through the film" onKeyDown={keys} />
}
/** Marks that would lie on each other stand side by side, each as close to its moment as there is room. */
export function spread(at: number[], gap: number, width: number): number[] {
  const order = at.map((_, i) => i).sort((a, b) => at[a] - at[b])
  const g = Math.min(gap, width / Math.max(1, at.length))
  const x = order.map((i) => Math.max(g / 2, at[i]))
  for (let k = 1; k < x.length; k++) x[k] = Math.max(x[k], x[k - 1] + g)
  // What went over the end pushes the others back.
  for (let k = x.length - 1, end = width - g / 2; k >= 0; k--) { x[k] = Math.min(x[k], end); end = x[k] - g }
  const out = [...at]
  order.forEach((i, k) => { out[i] = x[k] })
  return out
}
/** The whole film as one line, with a piece for each scene. Click or drag to go anywhere. */
export function FilmLine({ children }: { children?: ReactNode }) {
  const p = useProject()
  const total = Math.max(0.01, totalDuration(p))
  const box = useRef<HTMLDivElement>(null)
  const chapters = chaptersOf(p)
  const firsts = new Set(chapters.slice(1).map((c) => c.scenes[0].id))
  useLayoutEffect(() => {
    const bars = [...box.current!.querySelectorAll<HTMLElement>('b')]
    let at = 0
    const spans = p.scenes.map((s) => { const a = at; at += s.duration; return [a, s.duration] as const })
    const last: number[] = []
    const show = () => {
      const { t } = usePlayer.getState()
      spans.forEach(([a, d], i) => { const k = Math.min(1, Math.max(0, (t - a) / d)); if (last[i] !== k && bars[i]) { last[i] = k; bars[i].style.transform = `scaleX(${k})` } })
    }
    show()
    return usePlayer.subscribe(show)
  }, [p.scenes])
  const go = (e: PE) => { const r = box.current!.getBoundingClientRect(); goTo(Math.min(total - 0.5 / p.fps, Math.max(0, ((e.clientX - r.left) / r.width) * total))) }
  return (
    <div className="line" ref={box} onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); player.pause(); go(e) }} onPointerMove={(e) => { if (e.buttons & 1) go(e) }}>
      {p.scenes.map((s) => <i key={s.id} style={{ flexGrow: s.duration }} title={s.name} data-state={s.rev ? undefined : s.state} data-gap={firsts.has(s.id) || undefined}><b /></i>)}
      <TimeGrip total={total} />
      {children}
    </div>
  )
}
