import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react'
import type { LibraryItem } from '../../../shared/api'
import type { AudioKind, Layer } from '../../../shared/model'
import { absStart, mmss, sceneStart } from '../../../shared/timing'
import { goTo, reorderScene, selectScene, updateAudioClip } from '../lib/actions'
import { attempt } from '../lib/bridge'
import { chaptersOf } from '../lib/chapters'
import { reel } from '../lib/host'
import { useSpoken } from '../lib/spoken'
import { edit, set, toast, useProject, useStudio, type PanelTab } from '../lib/store'
import { wordsOf } from '../lib/words'
import { askScene, sceneItems } from '../film/sceneMenu'
import { useListen } from '../pages/Library'
import { Button, IconButton, Menu, popMenu, Select, Switch, TextField } from '../ui/controls'
import { frameUrl, isWide, StateWord, Still } from '../ui/frame'
import { Icon, type IconName } from '../ui/icons'
import { addCaption, addTitle, bringPicture, bringSound, now, placeItem } from './clips'

function useLibrary() {
  const [items, setItems] = useState<LibraryItem[]>([])
  const load = () => void attempt('library.list').then((l) => l && setItems(l))
  useEffect(load, [])
  return { items, load }
}
type Filter = 'all' | 'image' | 'music' | 'sfx' | 'narration'
function MediaTab() {
  const busy = useStudio((s) => s.live!.busy)
  const { items, load } = useLibrary()
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<Filter>('all')
  const { on, listen } = useListen()
  const list = items.filter((i) => i.kind !== 'scene' && (kind === 'all' || i.kind === kind) && `${i.name} ${i.note}`.toLowerCase().includes(q.trim().toLowerCase()))
  const pictures = list.filter((i) => i.kind === 'image')
  const sounds = list.filter((i) => i.kind !== 'image')
  const bringIn = async (k: Exclude<Filter, 'all'>) => { const r = await attempt('library.import', { kind: k }); if (r?.added) { setKind(k); load(); toast(r.added === 1 ? 'Imported' : `${r.added} files imported`) } }
  const drag = (i: LibraryItem) => ({ draggable: !busy, onDragStart: (e: DragEvent) => { e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('reel/media', JSON.stringify({ id: i.id, kind: i.kind })) } })
  return <>
    <div className="panel-tools"><input className="input" type="search" placeholder="Search" aria-label="Search media" value={q} onChange={(e) => setQ(e.target.value)} />
      <Menu label="Import" icon="download" items={[{ label: 'Pictures', icon: 'image', run: () => void bringIn('image') }, { label: 'Music', icon: 'music', run: () => void bringIn('music') }, { label: 'Sound effects', icon: 'wave', run: () => void bringIn('sfx') }, { label: 'Voice recordings', icon: 'voice', run: () => void bringIn('narration') }]} /></div>
    <Select label="Show" value={kind} onChange={(v) => setKind(v as Filter)}><option value="all">All media</option><option value="image">Pictures</option><option value="music">Music</option><option value="sfx">Sound effects</option><option value="narration">Voice recordings</option></Select>
    {pictures.length > 0 && <ul className="tiles">{pictures.map((i) => <li key={i.id} {...drag(i)}><img src={i.url} alt="" draggable={false} /><span>{i.name}</span><IconButton icon="plus" size={16} label={`Add ${i.name} at the playhead`} disabled={busy} onClick={() => void placeItem(i, now())} /></li>)}</ul>}
    {sounds.length > 0 && <ul className="rows">{sounds.map((i) => (
      <li key={i.id} {...drag(i)} data-on={on === i.id || undefined}>
        <IconButton icon={on === i.id ? 'pause' : 'play'} size={16} label={on === i.id ? `Stop ${i.name}` : `Hear ${i.name}`} onClick={() => listen(i)} />
        <span className="row-name" title={i.note}><Icon name={i.kind === 'music' ? 'music' : i.kind === 'narration' ? 'voice' : 'wave'} size={14} data-kind={i.kind} /><span>{i.name}</span></span><small className="num">{i.duration < 10 ? `${i.duration.toFixed(1)}s` : mmss(i.duration)}</small>
        <IconButton icon="plus" size={16} label={`Add ${i.name} at the playhead`} disabled={busy} onClick={() => void placeItem(i, i.kind === 'music' ? 0 : now())} />
      </li>))}</ul>}
    {!list.length && <p className="quiet">{q ? 'Nothing by that name.' : 'Nothing here yet. Import a file to start.'}</p>}
  </>
}
function ScenesTab() {
  const p = useProject()
  const busy = useStudio((s) => s.live!.busy)
  const sceneId = useStudio((s) => s.sceneId)
  const chapters = chaptersOf(p)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => { list.current?.querySelector('[data-on]')?.scrollIntoView({ block: 'nearest' }) }, [sceneId])
  return <>
    <div ref={list} className="su-scenes" data-wide={isWide(p) || undefined}>{chapters.map((c) => <section key={c.i}>{chapters.length > 1 && <h3>{c.name}</h3>}<ul className="scene-rows">{c.scenes.map((s) => { const i = p.scenes.indexOf(s); return (
      <li key={s.id} data-on={s.id === sceneId || undefined} onContextMenu={(e) => popMenu(e, sceneItems(s))}>
        <button type="button" aria-label={`Scene ${i + 1}, ${s.name}`} aria-current={s.id === sceneId ? 'true' : undefined} onClick={() => selectScene(s.id)} onKeyDown={(e) => { if (e.altKey && !busy && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); e.stopPropagation(); reorderScene(s.id, i + (e.key === 'ArrowDown' ? 1 : -1)) } }}>
          <span className="thumb" style={{ aspectRatio: `${p.width} / ${p.height}` }}>{s.rev > 0 && <Still src={frameUrl(p.id, s)} loading="lazy" />}</span><i className="num">{i + 1}</i><strong>{s.name}</strong>{s.state === 'ready' ? <small className="num">{s.duration.toFixed(1)}</small> : <StateWord state={s.state} />}
        </button>
        <Menu label={`Actions for ${s.name}`} items={() => sceneItems(s)} size={16} />
      </li>) })}</ul></section>)}</div>
    <Button icon="plus" disabled={busy || !p.scenes.length} onClick={() => askScene({ kind: 'add', after: p.scenes[p.scenes.length - 1].id })}>Add scene</Button>
  </>
}
/** Everything that is said, to read and to jump by. The words light up as they are spoken. */
function ScriptTab() {
  const p = useProject()
  const sceneId = useStudio((s) => s.sceneId)
  const busy = useStudio((s) => s.live!.busy)
  const box = useRef<HTMLDivElement>(null)
  useSpoken(box, [p.scenes, p.captions, p.audio])
  useEffect(() => { box.current?.querySelector('[data-on]')?.scrollIntoView({ block: 'nearest' }) }, [sceneId])
  return <div className="su-script" ref={box}>{p.scenes.map((s, i) => { const from = sceneStart(p, s.id); const { lines, own } = wordsOf(p, s); return (
    <article key={s.id} data-scene={s.id} data-until={from + s.duration} data-on={s.id === sceneId || undefined}>
      <header><button type="button" onClick={() => selectScene(s.id)}><i className="num">{i + 1}</i><strong>{s.name}</strong></button><IconButton icon="pencil" size={14} label={`Change what is said in ${s.name}`} title={own ? 'Change what is said here' : 'One recording speaks over several scenes, so its words cannot be changed for a single scene'} disabled={busy || !own} onClick={() => askScene({ kind: 'say', id: s.id })} /></header>
      {lines.length ? <p>{lines.map((l, k) => <button key={k} type="button" className="line-text" onClick={() => { if (l.at == null) selectScene(s.id); else goTo(from + l.at + 0.02) }}>{l.words.map((w) => <span key={w.i} data-at={w.at == null ? undefined : from + w.at}>{w.text} </span>)}</button>)}</p> : <p className="quiet">Nobody speaks here.</p>}
    </article>) })}</div>
}
const KIND: Record<string, IconName> = { text: 'text', background: 'image', figure: 'person', shape: 'pencil', prop: 'box', image: 'image' }
function Row({ icon, name, on, hidden, locked, changed, busy, onPick, onHide, onLock, onName, children }: { icon: IconName; name: string; on: boolean; hidden: boolean; locked: boolean; changed?: boolean; busy: boolean; onPick: () => void; onHide: () => void; onLock: () => void; onName: (v: string) => void; children?: ReactNode }) {
  const [typing, setTyping] = useState(false)
  return (
    <li className="layer-row" data-on={on || undefined} data-hidden={hidden || undefined}>
      {typing ? <TextField autoFocus className="input" value={name} aria-label="Layer name" maxLength={60} onSave={(v) => v.trim() && onName(v.trim())} onLeave={() => setTyping(false)} />
        : <button type="button" className="layer-name" aria-pressed={on} onClick={onPick} onDoubleClick={() => !busy && setTyping(true)} onKeyDown={(e) => { if (e.key === 'F2' && !busy) setTyping(true) }} title="Double-click to rename"><Icon name={icon} size={15} /><span>{name}</span>{changed && <i title="Changed by hand" />}</button>}
      {children}
      <IconButton icon={locked ? 'lock' : 'unlock'} size={15} label={locked ? `Unlock ${name}` : `Lock ${name}`} aria-pressed={locked} disabled={busy} onClick={onLock} />
      <IconButton icon={hidden ? 'hide' : 'eye'} size={15} label={hidden ? `Show ${name}` : `Hide ${name}`} aria-pressed={hidden} disabled={busy} onClick={onHide} />
    </li>
  )
}
function LayersTab() {
  const p = useProject()
  const busy = useStudio((s) => s.live!.busy)
  const sel = useStudio((s) => s.sel)
  const sceneId = useStudio((s) => s.sceneId)
  const s = p.scenes.find((x) => x.id === sceneId)
  const change = (l: Layer, patch: Partial<Layer>) => void edit({ type: 'layer.patch', id: l.id, patch })
  // The top row is the one drawn on top.
  const over = [...p.layers].reverse()
  return <>
    {over.length > 0 && <section><h3>Over the film</h3><ul>{over.map((l, k) => { const i = p.layers.length - 1 - k; return (
      <Row key={l.id} icon={l.kind === 'text' ? 'text' : 'image'} name={l.name} on={sel?.kind === 'layer' && sel.id === l.id} hidden={l.hidden} locked={l.locked} busy={busy} onPick={() => { const t = now(); if (t < l.start || t >= l.start + l.duration) goTo(l.start + Math.min(0.7, l.duration / 2)); set({ sel: { kind: 'layer', id: l.id } }) }} onHide={() => change(l, { hidden: !l.hidden })} onLock={() => change(l, { locked: !l.locked })} onName={(name) => change(l, { name })}>
        <Menu label={`Actions for ${l.name}`} size={15} items={[{ label: 'Bring forward', icon: 'up', disabled: busy || i === p.layers.length - 1, run: () => void edit({ type: 'layer.move', id: l.id, to: i + 1 }) }, { label: 'Send backward', icon: 'down', disabled: busy || i === 0, run: () => void edit({ type: 'layer.move', id: l.id, to: i - 1 }) }, null, { label: 'Delete', icon: 'trash', danger: true, disabled: busy || l.locked, run: () => void edit({ type: 'layer.delete', id: l.id }) }]} />
      </Row>) })}</ul></section>}
    {s && <section><h3>{s.name}</h3>
      {s.elements.length ? <ul>{s.elements.map((e) => { const m = s.marks[e.id] ?? {}; const o = s.overrides[e.id]; return <Row key={e.id} icon={KIND[e.type] ?? 'box'} name={m.name ?? e.name} changed={!!o && Object.keys(o).some((k) => k !== 'hidden')} on={sel?.kind === 'element' && sel.id === e.id && sel.sceneId === s.id} hidden={!!o?.hidden} locked={!!m.locked} busy={busy} onPick={() => set({ sel: { kind: 'element', id: e.id, sceneId: s.id } })}
        onHide={() => void edit({ type: 'scene.override', id: s.id, element: e.id, patch: { hidden: o?.hidden ? null : true } })} onLock={() => void edit({ type: 'scene.mark', id: s.id, element: e.id, patch: { locked: !m.locked } }, { live: true })} onName={(name) => void edit({ type: 'scene.mark', id: s.id, element: e.id, patch: { name } }, { live: true })} /> })}</ul>
        : <p className="quiet">{s.rev ? 'This scene has no parts that can be picked out by hand. Claude can still change it.' : 'This scene is not drawn yet.'}</p>}</section>}
  </>
}
const SOUND: { kind: AudioKind; name: string; icon: IconName }[] = [{ kind: 'narration', name: 'Narration', icon: 'voice' }, { kind: 'music', name: 'Music', icon: 'music' }, { kind: 'sfx', name: 'Sound effects', icon: 'wave' }]
function AudioTab() {
  const p = useProject()
  const busy = useStudio((s) => s.live!.busy)
  const sel = useStudio((s) => s.sel)
  const voice = useStudio((s) => !!s.settings?.voiceCommand)
  const { on, listen } = useListen()
  return <>
    {SOUND.map((k) => {
      const list = p.audio.filter((a) => a.kind === k.kind).sort((a, b) => absStart(p, a) - absStart(p, b))
      return <section key={k.kind}>
        <h3>{k.name}{k.kind === 'narration' && voice && <IconButton icon="voice" size={15} label="Record a line in the computer’s voice" disabled={busy} onClick={() => askScene({ kind: 'speak' })} />}<IconButton icon="plus" size={15} label={`Import ${k.name.toLowerCase()} from a file`} disabled={busy} onClick={() => void bringSound(k.kind)} /></h3>
        {list.length ? <ul className="rows">{list.map((a) => <li key={a.id} data-on={(sel?.kind === 'audio' && sel.id === a.id) || undefined} data-hidden={a.muted || p.mutedTracks.includes(a.kind) || undefined}>
          <IconButton icon={on === a.id ? 'pause' : 'play'} size={16} label={on === a.id ? `Stop ${a.name}` : `Hear ${a.name}`} onClick={() => listen({ id: a.id, url: reel(`p-${p.id}`, encodeURI(a.file)) })} />
          <button type="button" className="row-name" onClick={() => { goTo(absStart(p, a)); set({ sel: { kind: 'audio', id: a.id } }) }}><span>{a.name}</span></button><small className="num">{mmss(absStart(p, a))}</small>
          <IconButton icon={a.muted ? 'mute' : 'sound'} size={16} label={a.muted ? `Turn ${a.name} on` : `Mute ${a.name}`} aria-pressed={a.muted} onClick={() => updateAudioClip(a.id, { muted: !a.muted })} />
        </li>)}</ul> : <p className="quiet">None in this film.</p>}
      </section>
    })}
    <Switch on={p.normalize} onChange={(normalize) => void edit({ type: 'project.patch', patch: { normalize } })} hint="Exports at the loudness phones expect">Even out the loudness</Switch>
    <section><h3>Made for this film</h3><div className="btn-row"><Button icon="music" disabled={busy || !p.scenes.length} onClick={() => askScene({ kind: 'score', what: 'music' })}>New music</Button><Button icon="wave" disabled={busy || !p.scenes.length} onClick={() => askScene({ kind: 'score', what: 'sounds' })}>New sounds</Button></div>
      {p.audio.some((a) => a.id.startsWith('mu-') || a.id.startsWith('fx-')) && <><Button kind="quiet" icon="loop" disabled={busy} onClick={() => void attempt('project.act', { id: p.id, action: { kind: 'fit' } })}>Fit them to the cut again</Button><p className="quiet">After you moved or trimmed scenes by hand. Quick, and without Claude.</p></>}</section>
  </>
}
function AssetsTab() {
  const p = useProject()
  const busy = useStudio((s) => s.live!.busy)
  const { items, load } = useLibrary()
  const saved = items.filter((i) => i.kind === 'scene' && i.style === p.brief.style)
  return <>
    <section><h3>Over the film</h3><div className="text-assets"><button type="button" disabled={busy} onClick={addTitle}><b>Title</b><small>Over the film</small></button><button type="button" disabled={busy} onClick={addCaption}><span>Caption</span><small>In the caption style</small></button><button type="button" disabled={busy} onClick={() => void bringPicture()}><Icon name="image" size={18} /><small>Picture from a file</small></button></div></section>
    {!!p.pictures?.length && <section><h3>Reference pictures</h3><ul className="tiles">{p.pictures.map((r) => <li key={r.id} title={r.prompt}><img src={reel(`p-${p.id}`, encodeURI(r.drawing ?? r.file))} alt={r.name} draggable={false} /><span>{r.name}</span></li>)}</ul><p className="quiet">Claude looks at these while it draws. They are not in the film.</p></section>}
    <section><h3>Saved scenes</h3>{saved.length ? <ul className="tiles">{saved.map((i) => <li key={i.id}><img src={i.url} alt="" /><span>{i.name}</span><IconButton icon="plus" size={16} label={`Add ${i.name} to the end`} disabled={busy} onClick={() => void attempt('library.useScene', { id: p.id, item: i.id }).then((r) => { if (r !== null) toast(`“${i.name}” added to the end`); load() })} /></li>)}</ul> : <p className="quiet">Save a scene from its menu to use it again in another film with this look.</p>}</section>
  </>
}
const TABS: { id: PanelTab; name: string; icon: IconName; body: () => ReactNode }[] = [
  { id: 'scenes', name: 'Scenes', icon: 'film', body: () => <ScenesTab /> }, { id: 'script', name: 'Script', icon: 'script', body: () => <ScriptTab /> }, { id: 'media', name: 'Media', icon: 'folder', body: () => <MediaTab /> }, { id: 'layers', name: 'Layers', icon: 'layers', body: () => <LayersTab /> }, { id: 'audio', name: 'Audio', icon: 'wave', body: () => <AudioTab /> }, { id: 'assets', name: 'Assets', icon: 'box', body: () => <AssetsTab /> }
]
export function Panels({ open, onFold }: { open: boolean; onFold: () => void }) {
  const tab = useStudio((s) => s.tab)
  const at = TABS.find((t) => t.id === tab)!
  return <>
    <nav className="su-rail" role="tablist" aria-label="Panels" aria-orientation="vertical" onKeyDown={(e) => { const by = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!by) return; e.preventDefault(); e.stopPropagation(); const next = TABS[(TABS.indexOf(at) + by + TABS.length) % TABS.length]; set({ tab: next.id }); (e.currentTarget.children[TABS.indexOf(next)] as HTMLElement).focus() }}>{TABS.map((t) => <button key={t.id} type="button" role="tab" tabIndex={t.id === tab ? 0 : -1} aria-selected={open && t.id === tab} onClick={() => { if (!open || t.id === tab) onFold(); set({ tab: t.id }) }}><Icon name={t.icon} size={18} /><span>{t.name}</span></button>)}</nav>
    {open && <aside className="su-panel" aria-label={at.name}><header><h2>{at.name}</h2><IconButton icon="panelL" size={16} label="Fold this panel away" onClick={onFold} /></header><div className="su-panel-body" data-tab={tab}>{at.body()}</div></aside>}
  </>
}
