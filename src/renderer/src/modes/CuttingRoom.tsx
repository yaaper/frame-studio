import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as PE } from 'react'
import type { Aside, Scene } from '../../../shared/model'
import { canCut } from '../../../shared/ops'
import { sceneStart } from '../../../shared/timing'
import { FilmRuler, LevelPick, useLevel } from '../film/Ruler'
import { sceneItems } from '../film/sceneMenu'
import { useSpot } from '../film/Stage'
import { Transport } from '../film/Transport'
import { bringBack, cutScene, goTo, reorderScene, selectScene, setAside } from '../lib/actions'
import { chapterOf, chaptersOf, type ChapterView } from '../lib/chapters'
import { player, usePlayer } from '../lib/player'
import { useSpoken } from '../lib/spoken'
import { edit, set, toast, useProject, useStudio } from '../lib/store'
import { dropWish, endWish, isOpen, useWishes, type Numbered } from '../lib/wishes'
import { wordsOf } from '../lib/words'
import { can } from '../shell/useKeys'
import { Button, Confirm, IconButton, Menu, popMenu } from '../ui/controls'
import { frameUrl, isWide, planOf, StateWord, Still } from '../ui/frame'
import { Icon } from '../ui/icons'
import { chance } from './hand'
import { NoteActions, NoteFiles, NoteState, NoteText, SendButton, writeAgain } from './notes'
import { noteFilm, noteHere } from './PointAndSay'
import { Rack, type Colors } from './strips'

/** Every chapter has its own colour of tape. */
const TAPES = ['--camera-tape', '--tape-coral', '--tape-sky', '--tape-leaf', '--tape-rose']
const tapeOf = (chapter: number) => TAPES[chapter % TAPES.length]
/** The canvas cannot read the colours of the page by itself. */
function colors(chapter: number): Colors {
  const css = getComputedStyle(document.documentElement)
  const v = (n: string) => css.getPropertyValue(n).trim()
  return { film: v('--celluloid'), tape: v(tapeOf(chapter)), ink: v('--tape-ink'), clip: v('--steel-2'), metal: v('--rail-metal'), hole: v('--lightbox'), cut: v('--brick'), tall: v('--tall') }
}
const REEL = { tall: 74, wide: 104 }

/** The scenes of a chapter as strips in front of a light. They are as long as they last. */
function LightBox({ here, chapters, scissors, onCut }: { here: ChapterView; chapters: ChapterView[]; scissors: boolean; onCut: () => void }) {
  const p = useProject()
  const busy = useStudio((s) => s.live!.busy)
  const sceneId = useStudio((s) => s.sceneId)
  const notes = useWishes()
  const box = useRef<HTMLDivElement>(null)
  const room = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const rack = useRef<Rack | null>(null)
  const label = useRef<HTMLSpanElement>(null)
  const now = useRef<HTMLElement>(null)
  const hold = useRef<{ id: string; x: number; y: number; k: number; up: boolean } | null>(null)
  const last = useRef<number | null>(null)
  const over = useRef<HTMLElement | null>(null)
  const lid = useRef<HTMLButtonElement>(null)
  const [bin, setBin] = useState(false)
  const [name, setName] = useState('')
  const wide = isWide(p)
  const reel = wide ? REEL.wide : REEL.tall
  const starts = useMemo(() => new Map(here.scenes.map((s) => [s.id, sceneStart(p, s.id)])), [p.scenes, here.i])
  const film = useRef({ p, here, starts, busy })
  film.current = { p, here, starts, busy }

  /** Everything that is stuck to a strip goes where the strip goes. */
  const follow = () => {
    const r = rack.current
    const el = room.current
    if (!r || !el) return
    el.style.width = r.total > box.current!.clientWidth + 1 ? `${Math.ceil(r.total)}px` : '100%'
    for (const x of el.querySelectorAll<HTMLElement>('[data-hang]')) x.style.transform = `translateX(${r.slot(x.dataset.hang!) ?? -999}px)`
    // Tapes on one strip lie below each other and lean the same way, each as close to its moment as there is room. So none covers the words of another.
    const low = new Map<string, number>()
    for (const x of el.querySelectorAll<HTMLElement>('[data-stuck]')) { const id = x.dataset.stuck!; const len = Math.max(1, r.length(id)); const y = Math.max((low.get(id) ?? 25) + 30, Math.min(len - 12, Number(x.dataset.k) * len)); low.set(id, y); const q = r.spot(id, y / len); x.style.visibility = q ? '' : 'hidden'; if (q) x.style.transform = `translate(${(q.x - q.wide / 2 + 5).toFixed(1)}px, ${q.y.toFixed(1)}px) rotate(${(q.turn + Number(x.dataset.turn)).toFixed(4)}rad)` }
    mark()
  }
  const mark = () => {
    const r = rack.current
    const id = useStudio.getState().sceneId
    const from = id ? film.current.starts.get(id) : undefined
    const s = film.current.here.scenes.find((x) => x.id === id)
    const el = now.current
    if (!r || !el) return
    const q = s && from != null ? r.spot(s.id, Math.min(1, Math.max(0, (usePlayer.getState().t - from) / s.duration))) : null
    el.style.visibility = q ? '' : 'hidden'
    if (q) { el.style.width = `${q.wide + 14}px`; el.style.transform = `translate(${(q.x - q.wide / 2 - 7).toFixed(1)}px, ${q.y.toFixed(1)}px) rotate(${q.turn.toFixed(4)}rad)` }
  }
  useLayoutEffect(() => {
    const r = new Rack(canvas.current!, colors(here.i), follow)
    rack.current = r
    const size = () => { const b = box.current!; canvas.current!.style.width = `${b.clientWidth}px`; canvas.current!.style.height = `${b.clientHeight}px`; r.resize(b.clientWidth, b.clientHeight) }
    size()
    const o = new ResizeObserver(size)
    o.observe(box.current!)
    const off = usePlayer.subscribe((a, b) => { if (a.t !== b.t) mark() })
    const see = () => { if (!document.hidden) r.wake() }
    document.addEventListener('visibilitychange', see)
    void document.fonts?.load(`21px ${colors(0).tall}`).then(() => r.wake())
    return () => { r.stop(); o.disconnect(); off(); document.removeEventListener('visibilitychange', see); rack.current = null }
  }, [])
  useLayoutEffect(() => { rack.current!.hang({ id: p.id, ratio: p.width / p.height }, here.scenes.map((s) => ({ s, n: p.scenes.indexOf(s) + 1 })), [here.i * reel, (chapters.length - 1 - here.i) * reel], colors(here.i)) }, [p.scenes, here.i, chapters.length])
  useLayoutEffect(() => { const r = rack.current!; r.sel = sceneId; r.wake(); const x = sceneId ? r.slot(sceneId) : null; const b = box.current!; if (x != null && (x < b.scrollLeft + 60 || x > b.scrollLeft + b.clientWidth - 60)) b.scrollLeft = x - b.clientWidth / 2 }, [sceneId, p.scenes])
  useLayoutEffect(() => { rack.current!.cutting = scissors; rack.current!.wake() }, [scissors])
  // The wheel of a mouse only turns one way, so here it moves sideways.
  useEffect(() => { const el = box.current!; const h = (e: WheelEvent) => { if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || el.scrollWidth <= el.clientWidth) return; e.preventDefault(); el.scrollLeft += e.deltaY }; el.addEventListener('wheel', h, { passive: false }); return () => el.removeEventListener('wheel', h) }, [])
  useLayoutEffect(follow)

  const at = (e: { clientX: number; clientY: number }) => { const b = box.current!.getBoundingClientRect(); return [e.clientX - b.left + box.current!.scrollLeft, e.clientY - b.top] as const }
  const cover = (el: HTMLElement | null) => { if (over.current === el) return; over.current?.removeAttribute('data-over'); over.current = el; el?.setAttribute('data-over', '') }
  const say = (id: string | null) => { const s = id ? here.scenes.find((x) => x.id === id) : null; const x = id ? rack.current!.slot(id) : null; setName(s && x != null ? s.name : ''); if (label.current && x != null) label.current.style.left = `${x}px` }
  const down = (e: PE) => {
    if (e.button || (e.target as HTMLElement).closest('button, .cr-binlist')) return
    setBin(false)
    const q = rack.current!.find(...at(e))
    if (!q) return
    const s = here.scenes.find((x) => x.id === q.id)!
    if (scissors) { cutScene(q.id, starts.get(q.id)! + q.k * s.duration); onCut(); return }
    e.currentTarget.setPointerCapture(e.pointerId)
    hold.current = { ...q, x: e.clientX, y: e.clientY, up: false }
  }
  const move = (e: PE) => {
    const r = rack.current!
    const [x, y] = at(e)
    const vx = last.current == null ? 0 : x - last.current
    last.current = x
    const d = hold.current
    if (!d) {
      r.brush(x, y, vx)
      const q = r.find(x, y)
      if (q?.id !== r.hover?.id) say(q?.id ?? null)
      if (scissors || q?.id !== r.hover?.id) { r.hover = q; r.wake() }
      box.current!.style.cursor = q ? (scissors ? 'crosshair' : busy ? 'pointer' : 'grab') : ''
      return
    }
    if (!d.up) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7 || busy) return; d.up = true; player.pause(); say(null) }
    // A scene cannot go before the first one of its chapter: there the chapter before it ends.
    const to = Math.max(here.i > 0 && here.scenes[0].id !== d.id ? 1 : 0, r.slotAt(x))
    const same = r.held?.to === to
    r.held = { id: d.id, x, y: Math.max(8, y - 8), to }
    if (same) r.wake(); else r.arrange()
    box.current!.style.cursor = 'grabbing'
    const under = [...box.current!.parentElement!.querySelectorAll<HTMLElement>('.cr-bin, .cr-reel')].find((el) => { const b = el.getBoundingClientRect(); return e.clientX > b.left - 14 && e.clientX < b.right + 14 && e.clientY > b.top - 14 && e.clientY < b.bottom + 14 })
    cover(under ?? null)
  }
  const up = () => {
    const d = hold.current
    const r = rack.current!
    const held = r.held
    const target = over.current
    hold.current = null; r.held = null; cover(null)
    box.current!.style.cursor = ''
    if (!d) return
    const s = here.scenes.find((x) => x.id === d.id)
    if (!d.up || !held || !s) { if (s) { selectScene(d.id); goTo(starts.get(d.id)! + Math.min(d.k, 0.985) * s.duration) } r.arrange(); return }
    if (target?.classList.contains('cr-bin')) { setAside(d.id); r.arrange(); return }
    const rest = p.scenes.filter((x) => x.id !== d.id)
    if (target) { const c = chapters[Number(target.dataset.chapter)]; if (here.scenes.length > 1) reorderScene(d.id, rest.indexOf(c.scenes[c.scenes.length - 1]) + 1, `“${s.name}” is in “${c.name}” now`); r.arrange(); return }
    const others = here.scenes.filter((x) => x.id !== d.id)
    // The only strip of its chapter has nowhere else to go in here.
    if (!others.length) { r.arrange(); return }
    const after = others[held.to]
    const to = after ? rest.indexOf(after) : rest.indexOf(others[others.length - 1]) + 1
    if (p.scenes.findIndex((x) => x.id === d.id) !== to) reorderScene(d.id, to)
    r.arrange()
  }
  const cancel = () => { hold.current = null; if (rack.current) { rack.current.held = null; rack.current.arrange() } cover(null) }
  const planned = here.scenes.filter((s) => !s.rev)
  const stuck = here.scenes.flatMap((s) => (s.rev > 0 ? notes.filter(({ w }) => w.sceneId === s.id && w.state !== 'done' && w.text.trim()) : []).map((x) => ({ ...x, s, k: (x.w.t ?? s.duration * 0.35) / s.duration })).sort((a, b) => a.k - b.k))
  return (
    <div className="cr-box" data-scissors={scissors || undefined}>
      <i className="cr-rail" aria-hidden="true" />
      <div className="cr-scroll" ref={box} onScroll={() => { if (rack.current) { rack.current.shift = box.current!.scrollLeft; rack.current.wake() } }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onPointerLeave={() => { last.current = null; if (!hold.current && rack.current?.hover) { rack.current.hover = null; say(null); rack.current.wake() } }}
        onContextMenu={(e) => { const q = rack.current!.find(...at(e)); const s = here.scenes.find((x) => x.id === q?.id); if (s && q) popMenu(e, [{ label: 'Cut it in two here', icon: 'scissors', disabled: busy || !canCut(p, s.id, starts.get(s.id)! + q.k * s.duration), run: () => cutScene(s.id, starts.get(s.id)! + q.k * s.duration) }, null, ...sceneItems(s)]) }} onDoubleClick={(e) => { if (rack.current!.find(...at(e))) noteHere() }}>
        <div className="cr-room" ref={room}>
          <canvas ref={canvas} aria-hidden="true" />
          {here.scenes.map((s) => s.rev > 0 && <i key={s.id} className="cr-hook" data-hang={s.id} aria-hidden="true" />)}
          {planned.map((s) => <span key={s.id} className="cr-hang" data-hang={s.id}><button type="button" className="cr-tag" data-state={s.state} data-on={s.id === sceneId || undefined} aria-label={`Scene ${p.scenes.indexOf(s) + 1}, ${s.name}. Not drawn yet`} title={s.name} onClick={() => selectScene(s.id)} onContextMenu={(e) => popMenu(e, sceneItems(s))}><b>{p.scenes.indexOf(s) + 1}</b><small>{s.state === 'generating' ? 'Being drawn' : s.state === 'failed' ? 'Not drawn' : `${s.duration.toFixed(1)} s`}</small>{s.state === 'generating' && <i className="busy-line" />}</button></span>)}
          {stuck.map(({ w, n, s, k }) => <button key={w.id} type="button" className="cr-stuck" data-stuck={s.id} data-k={k} data-turn={(chance(s.id)() - 0.5) * 0.12 + (chance(w.id)() - 0.5) * 0.02} data-state={w.state} aria-label={`Note ${n}: ${w.text}`} title={w.text} onClick={() => { selectScene(s.id); if (w.state === 'written') writeAgain(w) }}>{w.text}</button>)}
          <i className="cr-now" ref={now} aria-hidden="true" />
          <span className="cr-label" ref={label} hidden={!name} aria-hidden="true">{name}</span>
          {chapters.filter((c) => c.i !== here.i).map((c) => <button key={c.i} type="button" className="cr-reel" data-chapter={c.i} aria-label={`Open chapter ${c.i + 1}, ${c.name}, ${c.scenes.length} scenes`} style={{ width: reel, ...(c.i < here.i ? { left: c.i * reel } : { right: (chapters.length - 1 - c.i) * reel }), '--tape': `var(${tapeOf(c.i)})` } as never} onClick={() => selectScene(c.scenes[0].id)}><i data-drawn={c.scenes.some((s) => s.rev > 0) || undefined} /><b>{c.i + 1}</b><span>{c.name}</span></button>)}
        </div>
      </div>
      {/* Every strip can be reached, moved, cut and put away without a mouse. */}
      <ul className="sr" aria-label="Strips">{here.scenes.map((s) => { const i = p.scenes.indexOf(s); return <li key={s.id}><button type="button" aria-label={`Scene ${i + 1}, ${s.name}, ${s.duration.toFixed(1)} seconds${s.rev ? '' : ', not drawn yet'}. Alt and an arrow key moves it, Delete puts it into the bin`} aria-current={s.id === sceneId ? 'true' : undefined} onFocus={() => { const r = rack.current!; r.focus = s.id; r.wake(); const x = r.slot(s.id); if (x != null && (x < box.current!.scrollLeft || x > box.current!.scrollLeft + box.current!.clientWidth)) box.current!.scrollLeft = x - box.current!.clientWidth / 2 }} onBlur={() => { if (rack.current) { rack.current.focus = null; rack.current.wake() } }} onClick={() => selectScene(s.id)} onKeyDown={(e) => {
        if (e.altKey && !busy && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); e.stopPropagation(); reorderScene(s.id, i + (e.key === 'ArrowRight' ? 1 : -1)) }
        if (e.key === 'Delete' && !busy) { e.preventDefault(); e.stopPropagation(); setAside(s.id) }
      }}>{s.name}</button></li> })}</ul>
      <button type="button" className="cr-bin" ref={lid} aria-expanded={bin} title="Drop a strip here to take it out of the film" onClick={() => setBin(!bin)}><Icon name="bin" size={18} /><span>{p.bin?.length ? `Bin, ${p.bin.length}` : 'Bin'}</span></button>
      {bin && <Bin list={p.bin ?? []} busy={busy} onClose={() => { setBin(false); lid.current?.focus({ preventScroll: true }) }} />}
    </div>
  )
}
/** Scenes that were taken out of the film. They are kept with their sounds until someone throws them away. */
function Bin({ list, busy, onClose }: { list: Aside[]; busy: boolean; onClose: () => void }) {
  const p = useProject()
  const [gone, setGone] = useState<Aside | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { ref.current?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true }) }, [])
  return <><div className="cr-binlist" ref={ref} role="dialog" aria-label="Bin" data-own-keys onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose() } }}>
    <header><h3>In the bin</h3><IconButton icon="close" size={15} label="Close the bin" onClick={onClose} /></header>
    {!list.length ? <p className="quiet">Nothing is in here. Drop a strip on the bin to take it out of the film. It is kept, and you can bring it back.</p> : <ul>{[...list].reverse().map((b) => <li key={b.scene.id}><span className="cel" style={{ aspectRatio: `${p.width} / ${p.height}` }}>{b.scene.rev > 0 && <Still src={frameUrl(p.id, b.scene)} />}</span><span><strong>{b.scene.name}</strong><small>{b.scene.duration.toFixed(1)} s</small></span><Button disabled={busy} onClick={() => bringBack(b.scene.id)}>Bring back</Button><IconButton icon="trash" size={16} label={`Delete ${b.scene.name} for good`} disabled={busy} onClick={() => setGone(b)} /></li>)}</ul>}
  </div>
    {/* Outside of the bin, which has light words on dark in both versions of the room. */}
    {gone && <Confirm title={`Delete “${gone.scene.name}” for good?`} body="The scene and its sounds leave the bin. You can still undo it for as long as this film is open." action="Delete it" onClose={() => setGone(null)} onYes={() => void edit({ type: 'bin.delete', id: gone.scene.id }).then((ok) => { if (ok) toast(`“${gone.scene.name}” deleted`) })} />}
  </>
}
/** What is written on the strip that is selected, and the tape to write more. */
function Tapes({ s, list }: { s: Scene | null; list: Numbered[] }) {
  const writing = useStudio((x) => x.writing)
  const open = list.find(({ w }) => w.id === writing && w.state === 'written')
  // A strip that is put down takes its tape along: what was being written there is kept.
  useEffect(() => { const id = useStudio.getState().writing; if (id && !list.some(({ w }) => w.id === id)) endWish(id) }, [s?.id])
  const rest = list.filter((x) => x !== open)
  return <div className="cr-tapes" tabIndex={-1}>
    {rest.length > 0 && <div className="cr-list">{rest.map(({ w, n }) => <div key={w.id} className="cr-note" data-state={w.state}><span className="cr-tape"><b className="sr">{`Note ${n}: `}</b>{w.text}</span>{!w.sceneId && <small>Whole film</small>}<NoteFiles w={w} button={false} /><NoteState w={w} /><NoteActions w={w} onChange={() => { if (w.sceneId) writeAgain(w); else set({ writing: w.id }) }} />{w.reply && w.state !== 'written' && <small className="note-reply">{w.reply}</small>}</div>)}</div>}
    {open ? <form className="cr-write" data-open onSubmit={(e) => { e.preventDefault(); endWish(open.w.id) }}><NoteText key={open.w.id} w={open.w} className="cr-tape" placeholder={open.w.sceneId ? 'Write on tape what should change' : 'What should change in the whole film?'} /><NoteFiles w={open.w} /><IconButton icon="close" size={15} label="Throw this tape away" onPointerDown={(e) => e.preventDefault()} onClick={() => dropWish(open.w.id)} /><Button kind="main" type="submit">Stick it on</Button></form>
      : <div className="cr-write"><button type="button" className="cr-tape cr-blank" disabled={!s} title="N" onClick={noteHere}>Write on tape what should change</button><Button icon="film" title="A note for the whole film" aria-label="Whole film" disabled={!s} onClick={noteFilm}>Whole film</Button></div>}
  </div>
}
/** The scenes hang as strips in front of a light box. You see the rhythm of the film, and rearrange it by hand. */
export function CuttingRoom({ active }: { active: boolean }) {
  const p = useProject()
  const busy = useStudio((s) => s.live!.busy)
  const sceneId = useStudio((s) => s.sceneId)
  const notes = useWishes()
  const spot = useRef<HTMLDivElement>(null)
  const words = useRef<HTMLParagraphElement>(null)
  const [scissors, setScissors] = useState(false)
  const [level, setLevel] = useLevel()
  const chapters = chaptersOf(p)
  const here = chapterOf(p, sceneId) ?? chapters[0]
  const wide = isWide(p)
  const i = p.scenes.findIndex((x) => x.id === sceneId)
  const s = p.scenes[i] ?? null
  const from = s ? sceneStart(p, s.id) : 0
  const script = s ? wordsOf(p, s) : null
  useSpot('cutting', spot, active, (r) => ({ x: r.x + 6, y: r.y + 6, w: Math.max(10, r.w - 12), h: Math.max(10, r.h - 12) }))
  useSpoken(words, [s, p.captions, p.audio])
  useEffect(() => { can.note = noteHere; can.scissors = () => setScissors((x) => !x); return () => { delete can.note; delete can.scissors } }, [])
  useEffect(() => { if (busy) setScissors(false) }, [busy])
  useEffect(() => { if (!scissors) return; const h = (e: KeyboardEvent) => { if (e.key === 'Escape') setScissors(false) }; addEventListener('keydown', h); return () => removeEventListener('keydown', h) }, [scissors])
  const cutHere = usePlayer((x) => !!s && !busy && canCut(p, s.id, x.t))
  const mine = notes.filter(({ w }) => w.sceneId === sceneId || !w.sceneId)
  const open = notes.filter(({ w }) => isOpen(w))
  const strips = new Set(open.filter(({ w }) => w.sceneId).map(({ w }) => w.sceneId)).size
  return (
    <div className="mode cr" data-wide={wide || undefined} style={{ '--ratio': p.width / p.height, '--tape': `var(${tapeOf(here?.i ?? 0)})` } as never}>
      {here ? <LightBox key={p.id} here={here} chapters={chapters} scissors={scissors} onCut={() => setScissors(false)} /> : <div className="cr-box"><i className="cr-rail" aria-hidden="true" /><p className="cr-empty">The scenes are hung up here as they are planned.</p></div>}
      <div className="cr-pic"><div ref={spot} /></div>
      <section className="cr-card" aria-label="This strip">
        <header>{s && <><b className="cr-no">{i + 1}</b><h2>{s.name}</h2>{s.state !== 'ready' && <StateWord state={s.state} />}<span className="cr-hands">
          <IconButton icon="left" size={17} label="Move this strip earlier" title="Move it earlier (Alt+←)" disabled={busy || i === 0} onClick={() => reorderScene(s.id, i - 1)} />
          <IconButton icon="right" size={17} label="Move this strip later" title="Move it later (Alt+→)" disabled={busy || i === p.scenes.length - 1} onClick={() => reorderScene(s.id, i + 1)} />
          <IconButton icon="bin" size={17} label="Put this strip into the bin" title="Into the bin (Delete)" disabled={busy || p.scenes.length < 2} onClick={() => setAside(s.id)} />
          <Menu label={`Actions for ${s.name}`} items={() => sceneItems(s)} size={17} />
        </span></>}<span className="spacer" /><SendButton name={() => (strips ? `Send ${strips === 1 ? '1 strip' : `${strips} strips`} to Claude` : 'Send to Claude')} /></header>
        {s && <p className="cr-words" ref={words} data-scene={s.id} data-until={from + s.duration}>{script!.words.length ? script!.words.map((w) => <span key={w.i} data-at={w.at == null ? undefined : from + w.at} onClick={() => { if (w.at != null) goTo(from + w.at + 0.02) }}>{w.text} </span>) : <em>{s.rev ? `Nobody speaks here. ${s.description}` : planOf(s)}</em>}</p>}
        {s && script!.words.length > 0 && <p className="cr-does">{s.rev ? s.description : planOf(s)}</p>}
        <Tapes s={s} list={mine} />
      </section>
      <footer className="cr-bench">
        <Transport className="cr-play"><span className="spacer" />
          <LevelPick level={level} onLevel={setLevel} />
          <button type="button" className="btn btn-quiet cr-tool" aria-pressed={scissors} disabled={busy || !p.scenes.some((x) => x.rev)} title="Cut a strip where you click it (C)" onClick={() => setScissors(!scissors)}><Icon name="scissors" size={17} /><span>Scissors</span></button>
          <button type="button" className="btn btn-quiet cr-tool" disabled={!cutHere} title="Cut the scene in two at this moment (S)" onClick={() => cutScene()}><span>Cut here</span></button>
        </Transport>
        <FilmRuler className="cr-film" height={56} level={level} head={<i className="cr-head" />} mark={() => <i className="cr-dot" />} />
      </footer>
    </div>
  )
}
