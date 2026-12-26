import { memo, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as PE, type RefObject } from 'react'
import type { Scene } from '../../../shared/model'
import { sceneStart } from '../../../shared/timing'
import { FilmRuler, LevelPick, useLevel } from '../film/Ruler'
import { askScene, sceneItems } from '../film/sceneMenu'
import { useSpot } from '../film/Stage'
import { Transport } from '../film/Transport'
import { goTo, goToMoment, selectScene } from '../lib/actions'
import { chapterOf, chaptersOf } from '../lib/chapters'
import { calm } from '../lib/place'
import { usePlayer } from '../lib/player'
import { useSpoken } from '../lib/spoken'
import { toast, useProject, useStudio } from '../lib/store'
import { dropWish, isOpen, startWish, useWishes, type Numbered } from '../lib/wishes'
import { findWords, wordsOf, type Script } from '../lib/words'
import { can } from '../shell/useKeys'
import { Button, IconButton, Menu, popMenu } from '../ui/controls'
import { frameUrl, isWide, planOf, StateWord, Still, stillUrl } from '../ui/frame'
import { Icon } from '../ui/icons'
import { chance, curve, ring } from './hand'
import { lineOf } from './Pencil'
import { nameOf, useParts } from './Pins'
import { NoteActions, NoteFiles, NoteState, NoteText, partOf, SendButton, writeAgain } from './notes'
import { noteFilm, noteHere } from './PointAndSay'

/** Changed pages come on paper of another colour, in this order. That is how a film crew knows which page is the new one. */
const PAPERS = ['White', 'Blue', 'Pink', 'Yellow', 'Green'] as const
const paperOf = (s: Scene) => PAPERS[Math.max(0, s.rev - 1) % PAPERS.length]
const splitWords = (text: string) => text.trim().split(/\s+/).filter(Boolean)
const same = (a: Script, b: Script) => a === b || (a.own === b.own && a.words.length === b.words.length && a.words.every((w, i) => w.text === b.words[i].text && w.at === b.words[i].at) && a.shown.join('\n') === b.shown.join('\n'))

/** One scene of the script: number, picture, heading, what happens, and what is said. */
const Page = memo(function Page({ id, s, n, from, script, on, ratio, busy }: { id: string; s: Scene; n: number; from: number; script: Script; on: boolean; ratio: number; busy: boolean }) {
  const act = splitWords(s.rev ? s.description : planOf(s))
  const run = (kind: 'act' | 'said', words: { text: string; at: number | null }[]) => (
    <p className={`ms-${kind}`} data-run={kind} tabIndex={0} aria-label={`${kind === 'act' ? 'What happens' : 'What is said'} in scene ${n}: ${words.map((w) => w.text).join(' ')}`} aria-description="Arrow keys choose a word, Shift takes more of them, N marks them">
      {words.map((w, i) => <span key={i}><span className="w" data-i={i} data-at={kind === 'said' && w.at != null ? from + w.at : undefined}>{w.text}</span> </span>)}
    </p>
  )
  return (
    <article data-scene={s.id} data-until={from + s.duration} data-on={on || undefined} data-state={s.state} data-paper={s.rev > 1 ? paperOf(s).toLowerCase() : undefined} onContextMenu={(e) => popMenu(e, sceneItems(s))}>
      <button type="button" className="ms-no" aria-label={`Go to scene ${n}, ${s.name}`} aria-current={on ? 'true' : undefined} onClick={() => selectScene(s.id)}>{n}</button>
      <span className="ms-print" style={{ aspectRatio: ratio }} onClick={() => selectScene(s.id)}>{s.rev > 0 && <Still src={frameUrl(id, s)} loading="lazy" />}{s.state === 'generating' && <i className="busy-line" />}</span>
      <div className="ms-body">
        <h3>{s.name}</h3>
        {s.state !== 'ready' && <StateWord state={s.state} />}
        {act.length > 0 && run('act', act.map((text) => ({ text, at: null })))}
        {script.words.length > 0 && <><p className="ms-who">Narrator{script.own && s.rev > 0 && <IconButton icon="voice" size={14} label={`Change what is said in ${s.name}`} title={busy ? 'Claude is working. This opens again when it is done' : 'Change what is said here'} disabled={busy} onClick={() => askScene({ kind: 'say', id: s.id })} />}</p>{run('said', script.words)}</>}
        {script.shown.length > 0 && <><p className="ms-who">On the screen</p><p className="ms-said ms-shown">{script.shown.join(' / ')}</p></>}
      </div>
      {s.rev > 1 && <span className="ms-star" title={`${paperOf(s)} page: this scene was changed`} aria-label="Changed">*</span>}
      <Menu label={`Actions for ${s.name}`} items={() => sceneItems(s)} size={16} />
    </article>
  )
}, (a, b) => a.s === b.s && a.n === b.n && a.from === b.from && a.on === b.on && a.id === b.id && a.busy === b.busy && same(a.script, b.script))

/** A mark in the margin, in pencil. */
function Mark({ x: { w, n }, onSize }: { x: Numbered; onSize: () => void }) {
  const p = useProject()
  const writing = useStudio((s) => s.writing === w.id) && w.state === 'written'
  const s = p.scenes.find((x) => x.id === w.sceneId)
  const { pick } = useParts(w, s)
  const line = lineOf(w, 100, (100 * p.height) / p.width)
  const part = partOf(p, w)
  return (
    <div className="ms-mark" data-note={w.id} tabIndex={-1} data-state={w.state} data-writing={writing || undefined}>
      {line && !!s?.rev && <span className="ms-little" style={{ aspectRatio: p.width / p.height }}><Still src={stillUrl(p.id, s, w.t ?? 0)} /><svg viewBox={`0 0 100 ${(100 * p.height) / p.width}`} aria-hidden="true"><path d={line} /></svg></span>}
      {w.words && <q className="ms-quote">{w.words.text}</q>}
      {writing ? <NoteText w={w} className="ms-hand" placeholder="Write what should change" onSize={onSize} /> : <button type="button" className="ms-hand" aria-label={`Note ${n}: ${w.text}`} onClick={() => { if (w.state === 'written') writeAgain(w); else if (w.sceneId) goToMoment(w.sceneId, w.t) }}>{w.text}</button>}
      {writing ? <span className="ms-acts">{w.spot && s && <Menu className="ms-about" label="What it is about" items={[{ label: 'Just this spot', run: () => pick(null) }, null, ...s.elements.filter((e) => e.type !== 'background').map((e) => ({ label: nameOf(s, e.id), run: () => pick(e.id) }))]}>{part || 'This spot'}<Icon name="down" size={11} /></Menu>}<NoteFiles w={w} /><IconButton icon="close" size={13} label="Rub this out" onPointerDown={(e) => e.preventDefault()} onClick={() => dropWish(w.id)} /></span>
        : <span className="ms-acts">{part && <small>{part}</small>}<NoteFiles w={w} button={false} /><NoteState w={w} /><NoteActions w={w} onChange={() => writeAgain(w)} /></span>}
      {w.reply && w.state !== 'written' && <small className="note-reply">{w.reply}</small>}
    </div>
  )
}

interface Pull { art: HTMLElement; act: boolean; all: HTMLElement[]; a: number; b: number }
/** Marks a run of words: the same for a drag of the mouse and for the arrow keys. */
function markWords(q: Pull) {
  const [a, b] = [Math.min(q.a, q.b), Math.max(q.a, q.b)]
  const at = q.all[a].dataset.at
  const id = q.art.dataset.scene!
  const p = useStudio.getState().live!.project
  if (at != null) goTo(Number(at) + 0.02); else selectScene(id)
  startWish({ sceneId: id, ...(at != null ? { t: +(Number(at) - sceneStart(p, id)).toFixed(3) } : {}), words: { from: a, to: b, text: q.all.slice(a, b + 1).map((w) => w.textContent).join(' ').slice(0, 400), ...(q.act ? { act: true } : {}) } })
}
const show = (q: Pull | null, on: boolean) => { if (!q) return; const [a, b] = [Math.min(q.a, q.b), Math.max(q.a, q.b)]; q.all.forEach((w, i) => { if (on && i >= a && i <= b) w.dataset.pull = ''; else delete w.dataset.pull }) }

/** The film is a screenplay on paper. You read it, and mark what should change. */
export function MarkedScript({ active }: { active: boolean }) {
  const p = useProject()
  const notes = useWishes()
  const sceneId = useStudio((s) => s.sceneId)
  const writing = useStudio((s) => s.writing)
  const busy = useStudio((s) => s.live!.busy)
  const spot = useRef<HTMLDivElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const find = useRef<HTMLInputElement>(null)
  const quiet = useRef(0)
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<{ n: number; at: number; chapters: Set<number> }>({ n: 0, at: 0, chapters: new Set() })
  const [level, setLevel] = useLevel()
  const chapters = chaptersOf(p)
  const here = chapterOf(p, sceneId)
  const wide = isWide(p)
  useSpot('script', spot, active)
  useSpoken(sheet, [p.scenes, p.captions, p.audio])
  useEffect(() => { can.note = noteHere; can.find = () => { find.current?.focus(); find.current?.select() }; return () => { delete can.note; delete can.find } }, [])

  // The page turns to the scene on screen, unless a hand was on it a moment ago.
  useLayoutEffect(() => {
    const box = scroll.current!
    const el = sheet.current!.querySelector<HTMLElement>(`article[data-scene="${sceneId}"]`)
    if (!el || performance.now() < quiet.current) return
    const top = el.offsetTop
    if (top > box.scrollTop + 10 && top + Math.min(el.offsetHeight, 220) < box.scrollTop + box.clientHeight - 20) return
    const to = top - box.clientHeight * 0.2
    box.scrollTo({ top: to, behavior: calm() || Math.abs(box.scrollTop - to) > 1100 || !usePlayer.getState().playing ? 'auto' : 'smooth' })
  }, [sceneId, p.scenes.length])

  // Rings and margin notes are laid out by hand: a note stands beside what it is about, and none covers another.
  const place = () => {
    const el = sheet.current
    if (!el) return
    const o = el.getBoundingClientRect()
    let low = 0
    const list = notes.flatMap(({ w }) => {
      const mark = el.querySelector<HTMLElement>(`.ms-mark[data-note="${w.id}"]`)
      if (!mark) return []
      const art = w.sceneId ? el.querySelector<HTMLElement>(`article[data-scene="${w.sceneId}"]`) : el.querySelector<HTMLElement>('header')
      const rects: { x: number; y: number; w: number; h: number }[] = []
      if (art && w.words) {
        const all = [...art.querySelectorAll<HTMLElement>(`[data-run="${w.words.act ? 'act' : 'said'}"] .w`)]
        const at = findWords(all.map((x) => x.textContent ?? ''), w.words)
        if (at) for (const x of all.slice(at[0], at[1] + 1)) { const b = x.getBoundingClientRect(); const last = rects[rects.length - 1]; if (last && Math.abs(last.y - (b.top - o.top)) < 6) last.w = b.right - o.left - last.x; else rects.push({ x: b.left - o.left, y: b.top - o.top, w: b.width, h: b.height }) }
      }
      return [{ w, mark, rects, y: rects[0]?.y ?? (art ? art.getBoundingClientRect().top - o.top + 6 : 0) }]
    }).sort((a, b) => a.y - b.y)
    for (const { w, mark, rects, y } of list) {
      const top = Math.max(y - 4, low)
      mark.style.top = `${top}px`
      // A note that found no room beside its words says which ones it means. A line across the page would only be in the way.
      const far = top - y > 74
      mark.toggleAttribute('data-far', far)
      low = top + mark.offsetHeight + 10
      const r = chance(w.id)
      const lines = rects.map((b) => ring(b.x - 7, b.y - 4, b.w + 14, b.h + 7, r))
      const e = rects[0]
      if (e && !far) { const x2 = mark.offsetLeft - 4; lines.push(curve([[e.x + e.w + 7, e.y + e.h / 2], [(e.x + e.w + x2) / 2, (e.y + top) / 2 + 9 + r() * 4], [x2, top + 14]])) }
      const svg = el.querySelector<SVGSVGElement>(`svg[data-ring="${w.id}"]`)
      if (svg) [...svg.children].forEach((c, i) => { c.setAttribute('d', lines[i] ?? ''); c.setAttribute('class', i === rects.length ? 'lead' : '') })
    }
    el.style.minHeight = `${low + 80}px`
  }
  useLayoutEffect(place)
  useEffect(() => { const o = new ResizeObserver(place); o.observe(sheet.current!); void document.fonts?.ready.then(place); return () => o.disconnect() }, [notes])
  useLayoutEffect(() => { if (!writing) return; const m = sheet.current!.querySelector<HTMLElement>(`.ms-mark[data-note="${writing}"]`); const box = scroll.current!; quiet.current = performance.now() + 5000; if (m && (m.offsetTop < box.scrollTop + 10 || m.offsetTop + m.offsetHeight > box.scrollTop + box.clientHeight - 20)) box.scrollTo({ top: m.offsetTop - box.clientHeight * 0.35 }) }, [writing])

  // ---- marking words ------------------------------------------------------------------------------
  const pull = useRef<Pull | null>(null)
  const runOf = (w: HTMLElement): Pull | null => { const run = w.closest<HTMLElement>('[data-run]'); const art = w.closest<HTMLElement>('article'); if (!run || !art) return null; const all = [...run.querySelectorAll<HTMLElement>('.w')]; return { art, act: run.dataset.run === 'act', all, a: all.indexOf(w), b: all.indexOf(w) } }
  const word = (e: PE) => document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.w') ?? null
  const down = (e: PE) => { if (e.button) return; const w = word(e); if (!w) return; show(cursor.current, false); cursor.current = null; pull.current = runOf(w); quiet.current = performance.now() + 4000; e.currentTarget.setPointerCapture(e.pointerId) }
  const move = (e: PE) => { const d = pull.current; if (!d) return; const w = word(e); const i = w ? d.all.indexOf(w) : -1; if (i >= 0 && i !== d.b) { d.b = i; show(d, d.a !== d.b) } }
  const up = () => { const d = pull.current; pull.current = null; if (!d) return; show(d, false); if (d.a !== d.b) return markWords(d); const at = d.all[d.a].dataset.at; if (at != null) goTo(Number(at) + 0.02); else selectScene(d.art.dataset.scene!) }
  /** The words chosen with the arrow keys. */
  const cursor = useRef<Pull | null>(null)
  const keys = (e: KeyboardEvent<HTMLElement>) => {
    const run = (e.target as HTMLElement).closest<HTMLElement>('[data-run]')
    if (!run || e.target !== run || e.ctrlKey || e.metaKey || e.altKey) return
    let c = cursor.current
    if (c && !run.contains(c.all[0])) { show(c, false); c = null }
    const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (by) {
      e.preventDefault(); e.stopPropagation()
      const all = [...run.querySelectorAll<HTMLElement>('.w')]
      const lit = all.findLastIndex((w) => 'said' in w.dataset)
      if (!c) c = { art: run.closest('article')!, act: run.dataset.run === 'act', all, a: Math.max(0, lit), b: Math.max(0, lit) }
      else { const next = Math.min(all.length - 1, Math.max(0, c.b + by)); c = { ...c, b: next, a: e.shiftKey ? c.a : next } }
      show(cursor.current, false); show(c, true); cursor.current = c
      c.all[c.b].scrollIntoView({ block: 'nearest' }); quiet.current = performance.now() + 4000
      return
    }
    if (!c) return
    if (e.key.toLowerCase() === 'n') { e.preventDefault(); e.stopPropagation(); show(c, false); cursor.current = null; markWords(c) }
    if (e.key === 'Enter') { e.preventDefault(); const at = c.all[c.b].dataset.at; if (at != null) goTo(Number(at) + 0.02); else selectScene(c.art.dataset.scene!) }
    if (e.key === 'Escape') { e.preventDefault(); show(c, false); cursor.current = null }
  }

  // ---- finding a word -----------------------------------------------------------------------------
  useLayoutEffect(() => {
    const w = q.trim().toLowerCase()
    const all = [...sheet.current!.querySelectorAll<HTMLElement>('.w')]
    const found = w.length > 1 ? all.filter((x) => x.textContent!.toLowerCase().includes(w)) : []
    for (const x of all) delete x.dataset.hit
    found.forEach((x) => { x.dataset.hit = '' })
    setHits({ n: found.length, at: 0, chapters: new Set(found.map((x) => Number(x.closest<HTMLElement>('section')!.dataset.chapter))) })
    if (found[0]) stand(found[0])
  }, [q])
  const stand = (x: HTMLElement) => { sheet.current!.querySelectorAll<HTMLElement>('.w[data-hit="now"]').forEach((y) => { y.dataset.hit = '' }); x.dataset.hit = 'now'; quiet.current = performance.now() + 3000; const box = scroll.current!; const top = x.getBoundingClientRect().top - sheet.current!.getBoundingClientRect().top; if (top < box.scrollTop + 30 || top > box.scrollTop + box.clientHeight - 60) box.scrollTo({ top: top - box.clientHeight * 0.3 }) }
  const nextHit = (by: number) => { const l = [...sheet.current!.querySelectorAll<HTMLElement>('.w[data-hit]')]; if (!l.length) return; const at = (hits.at + by + l.length) % l.length; setHits({ ...hits, at }); stand(l[at]); const t = l[at].dataset.at; if (t != null) goTo(Number(t) + 0.02) }
  const copy = async () => { const text = p.scenes.map((s, i) => { const x = wordsOf(p, s); return [`${i + 1}. ${s.name}`, s.description, x.words.map((w) => w.text).join(' ')].filter(Boolean).join('\n') }).join('\n\n'); try { await navigator.clipboard.writeText(text); toast('Script copied') } catch { toast('The script could not be copied', 'error') } }

  const top = Math.max(0, ...p.scenes.map((s) => s.rev))
  const open = notes.filter(({ w }) => isOpen(w)).length
  let t = 0
  return (
    <div className="mode ms" data-wide={wide || undefined} style={{ '--ratio': p.width / p.height } as never}>
      <i className="ms-sun" aria-hidden="true" />
      <section className="ms-page" aria-label="Script">
        <div className="ms-find"><Icon name="search" size={15} /><input ref={find} type="search" placeholder="Find a word" aria-label="Find a word in the script" value={q} spellCheck={false} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); nextHit(e.shiftKey ? -1 : hits.at === 0 && sheet.current?.querySelector('[data-hit="now"]') && usePlayer.getState().rest ? 0 : 1) } if (e.key === 'Escape') { setQ(''); e.currentTarget.blur() } }} />{q.trim().length > 1 && <small role="status">{hits.n ? `${hits.at + 1} of ${hits.n}` : 'Not in the script'}</small>}<IconButton icon="copy" size={15} label="Copy the script" disabled={!p.scenes.length} onClick={() => void copy()} /></div>
        <div className="ms-scroll" ref={scroll} onWheel={() => { quiet.current = performance.now() + 4000 }}>
          <div className="ms-sheet" ref={sheet} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { show(pull.current, false); pull.current = null }} onKeyDown={keys}>
            <header><h2>{p.direction?.title || p.name}</h2><p>{!p.scenes.length ? 'Not written yet' : top < 1 ? 'The plan. Nothing is drawn yet' : top < 2 ? 'White pages, first draft' : 'Changed scenes are on coloured pages'}</p></header>
            {chapters.map((c) => <section key={c.i} data-chapter={c.i}>{chapters.length > 1 && <h2 className="ms-chapter"><small>Chapter {c.i + 1}</small>{c.name}</h2>}{c.scenes.map((s) => { const from = t; t += s.duration; return <Page key={s.id} id={p.id} s={s} n={p.scenes.indexOf(s) + 1} from={from} script={wordsOf(p, s)} on={s.id === sceneId} ratio={p.width / p.height} busy={busy} /> })}</section>)}
            {!p.scenes.length ? <p className="ms-wait">The scenes appear here as they are written.</p> : <p className="ms-fin">The end</p>}
            {notes.map(({ w }) => w.words && <svg key={w.id} className="ms-ring" data-ring={w.id} data-new={Date.now() - w.at < 1500 || undefined} data-state={w.state} aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <path key={i} pathLength={1} />)}</svg>)}
            <div className="ms-margin">{notes.map((x) => <Mark key={x.w.id} x={x} onSize={place} />)}</div>
          </div>
        </div>
        <footer className="ms-foot"><Icon name="pencil" size={18} /><span className="ms-count">{notes.length ? (open ? `${open} ${open === 1 ? 'mark' : 'marks'}` : 'Everything is handed over') : 'Drag across words, or draw around something in the picture'}</span><Button kind="quiet" disabled={!p.scenes.length} title="A mark at this moment (N)" onClick={noteHere}>This moment</Button><Button kind="quiet" disabled={!p.scenes.length} onClick={noteFilm}>Whole film</Button><SendButton name={() => 'Hand to Claude'} /></footer>
        {chapters.length > 1 && <nav className="ms-tabs" aria-label="Chapters">{chapters.map((c) => <button key={c.i} type="button" title={c.name} aria-label={`Chapter ${c.i + 1}, ${c.name}`} aria-current={here?.i === c.i ? 'true' : undefined} data-hit={hits.chapters.has(c.i) || undefined} onClick={() => { quiet.current = 0; selectScene(c.scenes[0].id) }}>{c.i + 1}</button>)}</nav>}
      </section>
      <div className="ms-pic">
        <div className="ms-screen" ref={spot} />
        <FilmRuler className="ms-ruler" steady height={50} level={level} head={<PencilHead />} mark={() => <i className="ms-dot" />} />
        <Transport className="ms-play"><span className="spacer" /><LevelPick level={level} onLevel={setLevel} /></Transport>
        {wide && <Prints scenes={here?.scenes ?? p.scenes} />}
      </div>
    </div>
  )
}
/** The pencil that stands on the ruler. It writes while the film plays, and moves a little now and then. */
function PencilHead() {
  const ref = useRef<SVGSVGElement>(null)
  useEffect(() => {
    if (calm()) return
    const off = usePlayer.subscribe((s) => { const e = ref.current; if (!e) return; const t = s.t; e.style.transform = s.playing ? `translate(${(Math.sin(t * 23) * 0.8).toFixed(2)}px, ${(Math.cos(t * 19) * 1.1).toFixed(2)}px) rotate(${(Math.sin(t * 11) * 1.4).toFixed(2)}deg)` : '' })
    let timer = 0
    const beat = () => { timer = window.setTimeout(() => { if (!document.hidden && !usePlayer.getState().playing) ref.current?.animate([{ transform: 'none' }, { transform: 'rotate(5deg)' }, { transform: 'rotate(-3deg) translateY(-3px)' }, { transform: 'none' }], { duration: 900, easing: 'cubic-bezier(.45,.05,.55,.95)' }); beat() }, 9000 + Math.random() * 9000) }
    beat()
    return () => { off(); clearTimeout(timer) }
  }, [])
  return <svg ref={ref} className="ms-pencil" width="150" height="150" viewBox="0 0 150 150" aria-hidden="true"><g transform="rotate(-38)"><path className="wood" d="M0 0l17-5.500v11z" /><path className="lead" d="M0 0l6-2v4z" /><rect className="body" x="17" y="-5.500" width="96" height="11" /><rect className="lit" x="17" y="-5.500" width="96" height="3.600" /><rect className="dim" x="17" y="2.200" width="96" height="3.300" /><rect className="metal" x="113" y="-5.500" width="9" height="11" /><rect className="rubber" x="122" y="-5.500" width="10" height="11" rx="3" /></g></svg>
}
/** Under a wide film there is room for its scenes, as prints lying on the desk. */
function Prints({ scenes }: { scenes: Scene[] }) {
  const p = useProject()
  const sceneId = useStudio((s) => s.sceneId)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { box.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' }) }, [sceneId])
  return <div className="ms-prints" ref={box as RefObject<HTMLDivElement>}>{scenes.map((s, i) => <button key={s.id} type="button" aria-label={`Scene ${p.scenes.indexOf(s) + 1}, ${s.name}`} aria-current={s.id === sceneId ? 'true' : undefined} data-state={s.state} title={s.name} style={{ rotate: `${(((i * 37 + 11) % 9) - 4) * 0.22}deg` }} onClick={() => selectScene(s.id)} onContextMenu={(e) => popMenu(e, sceneItems(s))}><span style={{ aspectRatio: p.width / p.height }}>{s.rev > 0 && <Still src={frameUrl(p.id, s)} loading="lazy" />}</span><small>{s.name}</small></button>)}</div>
}
