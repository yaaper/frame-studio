import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { sceneStart, totalDuration } from '../../../shared/timing'
import { sceneItems } from '../film/sceneMenu'
import { useSpot } from '../film/Stage'
import { FilmLine, spread, Transport } from '../film/Transport'
import { goToMoment, reorderScene, selectScene } from '../lib/actions'
import { chaptersOf } from '../lib/chapters'
import { player, usePlayer } from '../lib/player'
import { useProject, useStudio } from '../lib/store'
import { endWish, startWish, useWishes } from '../lib/wishes'
import { can } from '../shell/useKeys'
import { Button, Menu, popMenu } from '../ui/controls'
import { frameUrl, isWide, StateWord, Still } from '../ui/frame'
import { Crop, NoteActions, NoteFiles, NoteState, NoteText, Quick, SendButton, whereOf, writeAgain } from './notes'

/** Notes on the line, at the moment they are about. */
function Dots() {
  const p = useProject()
  const total = Math.max(0.01, totalDuration(p))
  const box = useRef<HTMLSpanElement>(null)
  const [wide, setWide] = useState(0)
  useLayoutEffect(() => { const o = new ResizeObserver(([e]) => setWide(e.contentRect.width)); o.observe(box.current!); return () => o.disconnect() }, [])
  const list = useWishes().filter(({ w }) => w.sceneId && w.state !== 'done').map((x) => { const s = p.scenes.find((y) => y.id === x.w.sceneId)!; return { ...x, s, x: ((sceneStart(p, s.id) + Math.min(x.w.t ?? 0, s.duration)) / total) * wide } })
  const stands = spread(list.map((l) => l.x), 24, wide)
  return <span className="ps-dots" ref={box}>{wide > 0 && list.map(({ w, n, s }, i) => <button key={w.id} type="button" className="pin-n" data-state={w.state} aria-label={`Go to note ${n}`} title={w.text} style={{ left: stands[i] }} onPointerDown={(e) => e.stopPropagation()} onClick={() => goToMoment(s.id, w.t)}>{n}</button>)}</span>
}
/** Every scene in order. It is the way around the film, and shows what is still being drawn. */
export function SceneRow() {
  const p = useProject()
  const sceneId = useStudio((s) => s.sceneId)
  const busy = useStudio((s) => s.live!.busy)
  const row = useRef<HTMLDivElement>(null)
  const chapters = chaptersOf(p)
  useEffect(() => { row.current?.querySelector('[data-on]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [sceneId])
  // The wheel of a mouse only turns one way, so here it moves sideways.
  useEffect(() => { const el = row.current!; const h = (e: WheelEvent) => { if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; e.preventDefault(); el.scrollLeft += e.deltaY }; el.addEventListener('wheel', h, { passive: false }); return () => el.removeEventListener('wheel', h) }, [])
  return (
    <div className="ps-row" ref={row} role="group" aria-label="Scenes">{chapters.map((c) => <section key={c.i}>
      {chapters.length > 1 && <h3>{c.name}</h3>}
      <div>{c.scenes.map((s) => { const i = p.scenes.indexOf(s); return (
        <span key={s.id} className="ps-scene scene-card" data-scene={s.id} data-on={s.id === sceneId || undefined} data-state={s.state} onContextMenu={(e) => popMenu(e, sceneItems(s))}>
          <button type="button" aria-label={`Scene ${i + 1}, ${s.name}`} aria-current={s.id === sceneId ? 'true' : undefined} title={s.name} onClick={() => selectScene(s.id)} onKeyDown={(e) => { if (e.altKey && !busy && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); e.stopPropagation(); reorderScene(s.id, i + (e.key === 'ArrowRight' ? 1 : -1)) } }}>
            <span className="cel" style={{ aspectRatio: `${p.width} / ${p.height}` }}>{s.rev > 0 ? <Still src={frameUrl(p.id, s)} loading="lazy" /> : <b className="num">{i + 1}</b>}{s.state === 'generating' && <i className="busy-line" />}</span>
            <span className="ps-name">{s.name}</span>{s.state !== 'ready' && s.state !== 'generating' && <StateWord state={s.state} />}
          </button>
          <Menu label={`Actions for ${s.name}`} items={() => sceneItems(s)} size={15} />
        </span>) })}</div>
    </section>)}</div>
  )
}
/** The notes that were made, in any mode, and what became of them. */
function NoteList() {
  const p = useProject()
  const list = useWishes()
  const writing = useStudio((s) => s.writing)
  const sceneId = useStudio((s) => s.sceneId)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { if (writing) box.current?.querySelector(`[data-note="${writing}"]`)?.scrollIntoView({ block: 'nearest' }) }, [writing])
  if (!list.length && !p.scenes.some((s) => s.rev > 0)) return <div className="ps-none"><b>{p.scenes.length ? 'This is still a plan' : 'No notes yet'}</b><p>{p.scenes.length ? 'Read it scene by scene. When something should be different, press' : 'As soon as there are scenes, you can say here what should be different. Press'} <kbd>N</kbd> or use the buttons above.</p></div>
  if (!list.length) return <div className="ps-none"><b>No notes yet</b><p>Play the film. When something bothers you, click it in the picture and say what should change.</p><p>For a moment as a whole press <kbd>N</kbd>, or use the buttons above.</p></div>
  return (
    <div ref={box} className="ps-list">{list.map(({ w, n }) => {
      // A note for the whole film has no place in the picture, so it is written here.
      const own = writing === w.id && !w.sceneId
      return (
        <article key={w.id} className="ps-note" data-note={w.id} tabIndex={-1} data-state={w.state} data-on={(w.sceneId === sceneId && !!w.sceneId) || undefined}>
          {own ? <div className="ps-own"><NoteText w={w} rows={2} placeholder="What should change in the whole film?" /><Quick w={w} /><footer><NoteFiles w={w} /><span className="spacer" /><Button kind="main" onClick={() => endWish(w.id)}>Keep note</Button></footer></div> : <>
            <button type="button" className="ps-go" aria-label={`Note ${n}: ${w.text || 'being written'}. ${whereOf(p, w)}`} onClick={() => { if (w.sceneId) goToMoment(w.sceneId, w.t) }} />
            <Crop w={w}><b className="pin-n">{n}</b></Crop><strong>{w.text || 'Being written'}</strong><small>{whereOf(p, w)}</small>{w.reply && w.state !== 'written' && <small className="note-reply">{w.reply}</small>}
            <NoteFiles w={w} button={false} />
            <span className="note-acts"><NoteState w={w} />{writing !== w.id && <NoteActions w={w} onChange={() => writeAgain(w)} />}</span>
            {w.state === 'working' && <i className="busy-line" />}
          </>}
        </article>)
    })}</div>
  )
}
const LIMIT = [264, 460] as const
const width = () => Math.min(LIMIT[1], Math.max(LIMIT[0], Number(localStorage.getItem('notes')) || 316))
function Pull({ value, onValue }: { value: number; onValue: (v: number, done: boolean) => void }) {
  const from = useRef<{ x: number; w: number } | null>(null)
  const keys = (e: KeyboardEvent) => { const d = { ArrowLeft: 12, ArrowRight: -12 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); onValue(value + d, true) } }
  return <div className="pull" data-side="right" role="separator" tabIndex={0} aria-orientation="vertical" aria-label="Width of your notes" aria-valuenow={value} aria-valuemin={LIMIT[0]} aria-valuemax={LIMIT[1]} title="Drag to resize" onKeyDown={keys} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { x: e.clientX, w: value } }} onPointerMove={(e) => { if (from.current) onValue(from.current.w + from.current.x - e.clientX, false) }} onPointerUp={(e) => { if (from.current) onValue(from.current.w + from.current.x - e.clientX, true); from.current = null }} />
}
/** A note for the scene and the moment on screen, without a place in the picture. */
export function noteHere() {
  player.pause()
  const { sceneId, live } = useStudio.getState()
  if (!live || !sceneId) return
  const s = live.project.scenes.find((x) => x.id === sceneId)!
  startWish({ sceneId, ...(s.rev > 0 ? { t: +Math.max(0, usePlayer.getState().t - sceneStart(live.project, sceneId)).toFixed(3) } : {}) })
}
export const noteFilm = () => { player.pause(); startWish({ sceneId: null }) }
/** Watch the film, click the thing that bothers you, and say what should change. */
export function PointAndSay({ active }: { active: boolean }) {
  const p = useProject()
  const spot = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(width)
  const none = !p.scenes.length
  const drawn = useStudio((s) => !!p.scenes.find((x) => x.id === s.sceneId)?.rev)
  useSpot('point', spot, active)
  useEffect(() => { can.note = noteHere; return () => { delete can.note } }, [])
  const size = (v: number, done: boolean) => { const n = Math.min(LIMIT[1], Math.max(LIMIT[0], v)); setW(n); if (done) localStorage.setItem('notes', String(n)) }
  return (
    <div className="mode ps" data-wide={isWide(p) || undefined} style={{ '--notes-w': `${w}px`, '--ratio': p.width / p.height } as never}>
      <div className="ps-film"><div ref={spot} /></div>
      <Transport className="ps-play"><FilmLine><Dots /></FilmLine></Transport>
      <SceneRow />
      <aside className="ps-notes" aria-label="Your notes">
        <header><h2>Your notes</h2><Button icon="pencil" disabled={none} title="Say something about the moment on screen (N)" onClick={noteHere}>{drawn ? 'This moment' : 'This scene'}</Button><Button icon="film" disabled={none} onClick={noteFilm}>Whole film</Button></header>
        <div className="ps-body" tabIndex={-1}><NoteList /></div>
        <footer><SendButton className="wide" name={(n) => (n ? `Send ${n === 1 ? '1 note' : `${n} notes`} to Claude` : 'Send to Claude')} /></footer>
        <Pull value={w} onValue={size} />
      </aside>
    </div>
  )
}
