import { useEffect, useMemo, useRef, useState } from 'react'
import { mmss, sceneStart } from '../../../shared/timing'
import { goTo, selectScene, setCinema, togglePlay, undo } from '../lib/actions'
import { MODE_LIST } from '../lib/keys'
import { go, openProject, set, setMode, setView, useStudio } from '../lib/store'
import { THEMES, wearTheme } from '../lib/theme'
import { wordsOf } from '../lib/words'
import { coverOf, frameUrl } from '../ui/frame'
import { onTop } from '../ui/controls'
import { Icon, type IconName } from '../ui/icons'

interface Hit { kind: 'Action' | 'Scene' | 'Words' | 'Film'; text: string; side?: string; icon?: IconName; pic?: string | null; run: () => void }
const short = (t: number) => mmss(t).replace(/^0/, '')
/** Everything by typing: scenes, spoken words, films, and what can be done. */
export function Find() {
  const live = useStudio((s) => s.live)
  const films = useStudio((s) => s.projects)
  const page = useStudio((s) => s.page)
  const [q, setQ] = useState('')
  const [at, setAt] = useState(0)
  const box = useRef<HTMLDialogElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const close = () => set({ find: false })
  useEffect(() => { const d = box.current!; d.showModal(); const off = onTop(d); return () => { off(); d.close() } }, [])
  const all = useMemo<Hit[]>(() => {
    const p = live?.project
    const inFilm = (run: () => void) => () => { set({ page: 'film' }); run() }
    const drawn = !!p?.scenes.length && p.scenes.every((s) => s.rev > 0) && !live!.busy
    return [
      ...(p ? [
        { kind: 'Action' as const, text: 'Play or pause', side: 'Space', icon: 'play' as const, run: inFilm(() => togglePlay()) },
        ...MODE_LIST.map((m) => ({ kind: 'Action' as const, text: m.name, side: m.keys, icon: m.icon, run: () => setMode(m.id) })),
        { kind: 'Action' as const, text: 'Studio', side: 'Ctrl+4', icon: 'studio' as const, run: () => setView('studio') },
        { kind: 'Action' as const, text: 'Watch in full screen', side: 'F', icon: 'full' as const, run: inFilm(() => setCinema(true)) },
        ...(drawn ? [{ kind: 'Action' as const, text: 'Export this film', side: 'Ctrl+E', icon: 'upload' as const, run: () => go('export') }] : []),
        ...(live!.canUndo ? [{ kind: 'Action' as const, text: 'Undo', side: 'Ctrl+Z', icon: 'undo' as const, run: undo }] : [])
      ] : []),
      { kind: 'Action', text: 'New film', side: 'Ctrl+N', icon: 'plus', run: () => go('new') },
      { kind: 'Action', text: 'All films', icon: 'films', run: () => go('films') }, { kind: 'Action', text: 'Looks', icon: 'looks', run: () => go('looks') }, { kind: 'Action', text: 'Library', icon: 'library', run: () => go('library') }, { kind: 'Action', text: 'Results', icon: 'results', run: () => go('results') },
      { kind: 'Action', text: 'Settings', side: 'Ctrl+,', icon: 'sliders', run: () => go('settings') },
      ...THEMES.map((t) => ({ kind: 'Action' as const, text: t.does, icon: t.icon, run: () => void wearTheme(t.id) })),
      ...(p ? p.scenes.map((s) => ({ kind: 'Scene' as const, text: s.name, side: short(sceneStart(p, s.id)), pic: s.rev ? frameUrl(p.id, s) : null, run: inFilm(() => selectScene(s.id)) })) : []),
      ...(films ?? []).filter((f) => f.id !== p?.id).map((f) => ({ kind: 'Film' as const, text: f.name, side: short(f.seconds), pic: coverOf(f), run: () => void openProject(f.id) })),
      ...(p ? p.scenes.flatMap((s) => wordsOf(p, s).lines.map((l) => ({ kind: 'Words' as const, text: l.text, side: l.at == null ? s.name : short(sceneStart(p, s.id) + l.at), pic: s.rev ? frameUrl(p.id, s) : null, run: inFilm(() => (l.at == null ? selectScene(s.id) : goTo(sceneStart(p, s.id) + l.at + 0.02))) }))) : [])
    ]
  }, [live, films])
  const hits = useMemo(() => {
    const w = q.trim().toLowerCase()
    if (!w) return all.filter((h) => h.kind !== 'Words' && (page === 'film' || h.kind !== 'Scene')).slice(0, 40)
    // Whole beginnings first, then anything that holds the words.
    return all.map((h) => ({ h, k: h.text.toLowerCase().startsWith(w) ? 0 : h.text.toLowerCase().includes(` ${w}`) ? 1 : h.text.toLowerCase().includes(w) ? 2 : 9 })).filter((x) => x.k < 9).sort((a, b) => a.k - b.k).slice(0, 40).map((x) => x.h)
  }, [q, all, page])
  useEffect(() => setAt(0), [q])
  useEffect(() => { list.current?.children[at]?.scrollIntoView({ block: 'nearest' }) }, [at])
  const run = (h?: Hit) => { if (h) { close(); h.run() } }
  return (
    <dialog ref={box} className="find" aria-label="Find anything" onCancel={(e) => { e.preventDefault(); close() }} onPointerDown={(e) => { if (e.target === box.current) close() }}>
      <div className="find-field"><Icon name="search" size={18} /><input role="combobox" aria-expanded="true" aria-controls="find-list" aria-activedescendant={hits.length ? `find-${at}` : undefined} aria-label="Find anything" placeholder={live ? 'A scene, a spoken word, a film, or something to do' : 'A film, or something to do'} value={q} spellCheck={false} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (hits.length) setAt((at + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length) }
        if (e.key === 'Enter') { e.preventDefault(); run(hits[at]) }
      }} /></div>
      <ul ref={list} id="find-list" role="listbox" aria-label="Found">
        {hits.map((h, i) => <li key={`${h.kind}${h.text}${i}`} id={`find-${i}`} role="option" aria-selected={i === at} onPointerMove={() => setAt(i)} onClick={() => run(h)}><span className="find-pic">{h.pic ? <img src={h.pic} alt="" /> : <Icon name={h.icon ?? 'film'} size={17} />}</span><span className="find-text">{h.text}</span><small>{h.kind === 'Action' ? (h.side && <kbd>{h.side}</kbd>) : `${h.kind === 'Words' ? 'Said' : h.kind}, ${h.side}`}</small></li>)}
        {!hits.length && <li className="find-none">Nothing here is called “{q.trim()}”.</li>}
      </ul>
    </dialog>
  )
}
