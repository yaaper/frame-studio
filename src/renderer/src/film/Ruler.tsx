import { memo, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as PE, type ReactNode } from 'react'
import type { Scene } from '../../../shared/model'
import { THUMBS, totalDuration } from '../../../shared/timing'
import { goTo, goToMoment, selectScene } from '../lib/actions'
import { chapterOf, chaptersOf } from '../lib/chapters'
import { player, usePlayer } from '../lib/player'
import { useProject, useStudio } from '../lib/store'
import { useWishes } from '../lib/wishes'
import { popMenu, Segments } from '../ui/controls'
import { frameUrl, Still } from '../ui/frame'
import { sceneItems } from './sceneMenu'
import { clockText, spread, TimeGrip } from './Transport'

/** Frames of a scene side by side, as many as fit into its place. */
export const Tiles = memo(function Tiles({ id, s, w, h, ratio, from = 0, to = Infinity }: { id: string; s: Scene; w: number; h: number; ratio: number; from?: number; to?: number }) {
  const tile = Math.max(6, h * ratio)
  const n = Math.max(1, Math.ceil(w / tile - 0.05))
  const list: ReactNode[] = []
  for (let k = Math.max(0, Math.floor(from / tile)); k < n && k * tile < to; k++) list.push(<Still key={k} src={frameUrl(id, s, Math.min(THUMBS - 1, Math.floor(((k + 0.5) / n) * THUMBS)))} style={{ width: tile, left: k * tile }} />)
  return <>{list}</>
})
export type Level = 'film' | 'chapter' | 'scene'
/** The film lying flat: its frames in one row, the time above them, and what was written down. A click or a drag goes to that moment. */
export function FilmRuler({ height, level = 'film', head, className = '', mark, steady }: { height: number; level?: Level; className?: string; /** The marks lie where the times are, so a time makes room for them. */ steady?: boolean; /** Drawn at the playhead. It is moved, never drawn again. */ head: ReactNode; mark: (n: number, state: string) => ReactNode }) {
  const p = useProject()
  const notes = useWishes()
  const sceneId = useStudio((s) => s.sceneId)
  const total = Math.max(0.5, totalDuration(p))
  const box = useRef<HTMLDivElement>(null)
  const at = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => { const o = new ResizeObserver(([e]) => setW(e.contentRect.width)); o.observe(box.current!); return () => o.disconnect() }, [])
  const spans = useMemo(() => { let t = 0; return p.scenes.map((s) => { const a = t; t += s.duration; return { s, a, z: t } }) }, [p.scenes])
  const now = spans.find((x) => x.s.id === sceneId)
  const c = level === 'chapter' ? chapterOf(p, sceneId) : null
  // While a hand is on the ruler, the stretch it shows stays put. Otherwise it would run away under the pointer.
  const held = useRef<[number, number] | null>(null)
  const [, setFree] = useState(0)
  const [a, z] = held.current ?? (c ? [c.start, c.start + c.seconds] : level === 'scene' && now ? [Math.max(0, now.a - 0.5), Math.min(total, now.z + 0.5)] : [0, total])
  const px = w / Math.max(0.5, z - a)
  const x = (t: number) => (t - a) * px
  useLayoutEffect(() => {
    const show = () => { const { t } = usePlayer.getState(); const el = at.current; if (!el) return; const v = (Math.min(t, total) - a) * px; el.style.transform = `translateX(${v.toFixed(2)}px)`; el.style.visibility = v < -2 || v > w + 2 ? 'hidden' : ''; box.current!.style.setProperty('--gone', `${Math.max(0, v).toFixed(1)}px`) }
    show()
    return usePlayer.subscribe(show)
  }, [a, px, w, total])
  const go = (e: PE) => goTo(Math.min(total - 0.5 / p.fps, Math.max(0, a + (e.clientX - box.current!.getBoundingClientRect().left) / px)))
  const step = [0.5, 1, 2, 5, 10, 15, 30, 60, 120].find((s) => s * px > 46) ?? 300
  const firsts = new Map(chaptersOf(p).slice(1).map((k) => [k.scenes[0].id, k.i]))
  const marks = notes.flatMap(({ w: k, n }) => { const q = k.sceneId && k.state !== 'done' ? spans.find((y) => y.s.id === k.sceneId) : null; const t = q ? q.a + Math.min(k.t ?? 0, q.z - q.a) : -1; return q && t >= a && t <= z ? [{ k, n, id: q.s.id, t }] : [] })
  const stands = spread(marks.map((m) => x(m.t)), 24, w)
  return (
    <div className={`ruler-film ${className}`} ref={box} style={{ '--film-h': `${height}px` } as never}
      onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); held.current = [a, z]; player.pause(); go(e) }} onPointerMove={(e) => { if (held.current) go(e) }} onPointerUp={() => { held.current = null; setFree((n) => n + 1) }} onPointerCancel={() => { held.current = null }}>
      <div className="ruler-times" aria-hidden="true">{w > 0 && Array.from({ length: Math.floor((z - a) / step) + 2 }, (_, i) => (Math.ceil(a / step) + i) * step).filter((t) => t < z && x(t) < w - 22 && !(steady && stands.some((s) => s > x(t) - 11 && s < x(t) + 34))).map((t) => <span key={t} style={{ left: x(t) }}>{clockText(t)}</span>)}</div>
      <div className="ruler-row">{w > 0 && spans.filter((q) => q.z > a + 1e-3 && q.a < z - 1e-3).map(({ s, a: from, z: to }) => <span key={s.id} className="ruler-scene" data-on={s.id === sceneId || undefined} data-state={s.rev ? 'ready' : s.state} data-chapter={firsts.get(s.id)} style={{ left: x(from), width: Math.max(1, (to - from) * px) }} title={s.name} onContextMenu={(e) => popMenu(e, sceneItems(s))}>{s.rev > 0 && <Tiles id={p.id} s={s} w={(to - from) * px} h={height} ratio={p.width / p.height} from={-x(from)} to={w - x(from)} />}{s.state === 'generating' && <i className="busy-line" />}</span>)}</div>
      <TimeGrip total={total} />
      <div className="ruler-notes">{w > 0 && marks.map(({ k, n, id }, i) => <button key={k.id} type="button" aria-label={`Go to note ${n}`} title={k.text} style={{ left: stands[i] }} onPointerDown={(e) => e.stopPropagation()} onClick={() => { if (k.t == null) selectScene(id); else goToMoment(id, k.t) }}>{mark(n, k.state)}</button>)}</div>
      <div className="ruler-head" ref={at}>{head}</div>
    </div>
  )
}
/** How much of a long film lies on the ruler. A short film always lies there in full. */
export function LevelPick({ level, onLevel }: { level: Level; onLevel: (l: Level) => void }) {
  const p = useProject()
  const many = chaptersOf(p).length > 1
  if (!many && p.scenes.length < 16) return null
  return <Segments label="Shown on the ruler" value={level} onChange={onLevel} options={[{ value: 'film', label: 'Film' }, ...(many ? [{ value: 'chapter' as const, label: 'Chapter' }] : []), { value: 'scene', label: 'Scene' }]} />
}
export const useLevel = () => useState<Level>('film')
