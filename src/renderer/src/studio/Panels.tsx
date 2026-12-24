import { useEffect, useState, type ReactNode } from 'react'
import type { LibraryItem } from '../../../shared/api'
import type { AudioKind, Layer } from '../../../shared/model'
import { styleById } from '../../../shared/styles'
import { absStart, anchor, mmss, sceneStart, totalDuration } from '../../../shared/timing'
import { goTo, selectScene, updateAudioClip } from '../lib/actions'
import { attempt } from '../lib/bridge'
import { usePlayer } from '../lib/player'
import { edit, get, set, toast, useProject, useStudio, type PanelTab } from '../lib/store'
import { useListen } from '../pages/Library'
import { Button, IconButton, Menu, Select, Switch, TextField } from '../ui/controls'
import { frameUrl, StateWord, Still } from '../ui/frame'
import { Icon, type IconName } from '../ui/icons'
import { NewSound, Speak, useSceneMenu } from './Dialogs'
import { reel } from '../lib/host'

const now = () => usePlayer.getState().t
export const newId = () => Math.random().toString(36).slice(2, 10)
export function addTitle() {
  const p = get().live!.project
  const total = totalDuration(p)
  const start = Math.min(now(), Math.max(0, total - 1))
  const id = newId()
  const light = p.brief.style === 'ink-line' || p.brief.style === 'pencil-sketch' || p.brief.style === 'stickman'
  void edit({ type: 'layer.add', layer: { id, kind: 'text', name: 'Title', text: 'Your title', file: null, start, duration: Math.min(3, total - start), x: p.width / 2, y: Math.round(p.height * 0.18), width: Math.round(p.width * 0.84), fontSize: Math.round(p.width * 0.09), font: styleById(p.brief.style).fonts[0].family, color: light ? '#1d1f1e' : '#ffffff', rotation: 0, opacity: 1, enter: 'rise', weight: 700, align: 'center', stroke: null, strokeWidth: 8, background: null, hidden: false, locked: false } })
  set({ sel: { kind: 'layer', id } })
}
export function addCaption() {
  const p = get().live!.project
  const id = newId()
  void edit({ type: 'caption.add', caption: { id, text: 'New caption', duration: 2, ...anchor(p, Math.min(now(), Math.max(0, totalDuration(p) - 0.5)), true) } })
  set({ sel: { kind: 'caption', id } })
}
const bring = async (kind: AudioKind) => { const r = await attempt('audio.import', { id: get().live!.project.id, kind, at: kind === 'music' ? 0 : now() }); if (r?.added) toast(r.added === 1 ? 'Added to the timeline' : `${r.added} sounds added`) }
export const placeItem = (i: Pick<LibraryItem, 'id' | 'kind'>, at: number) => attempt(...(i.kind === 'image' ? ['layer.image', { id: get().live!.project.id, at, item: i.id }] as const : ['audio.use', { id: get().live!.project.id, item: i.id, at }] as const) as ['audio.use', { id: string; item: string; at: number }])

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
  const drag = (i: LibraryItem) => ({ draggable: !busy, onDragStart: (e: React.DragEvent) => { e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('reel/media', JSON.stringify({ id: i.id, kind: i.kind })) } })
  return <>
    <div className="panel-tools"><input className="input" type="search" placeholder="Search" aria-label="Search media" value={q} onChange={(e) => setQ(e.target.value)} />
      <Menu label="Import" icon="download" items={[{ label: 'Pictures', icon: 'image', run: () => void bringIn('image') }, { label: 'Music', icon: 'music', run: () => void bringIn('music') }, { label: 'Sound effects', icon: 'wave', run: () => void bringIn('sfx') }, { label: 'Voice recordings', icon: 'voice', run: () => void bringIn('narration') }]} /></div>
    <Select label="Show" value={kind} onChange={(v) => setKind(v as Filter)}><option value="all">All media</option><option value="image">Pictures</option><option value="music">Music</option><option value="sfx">Sound effects</option><option value="narration">Voice recordings</option></Select>
    {pictures.length > 0 && <ul className="tiles">{pictures.map((i) => <li key={i.id} {...drag(i)}><img src={i.url} alt="" draggable={false} /><span>{i.name}</span><IconButton icon="plus" size={16} label={`Add ${i.name} at the playhead`} disabled={busy} onClick={() => void placeItem(i, now())} /></li>)}</ul>}
    {sounds.length > 0 && <ul className="rows">{sounds.map((i) => (
      <li key={i.id} {...drag(i)} data-on={on === i.id || undefined}>
        <IconButton icon={on === i.id ? 'pause' : 'play'} size={16} label={on === i.id ? `Stop ${i.name}` : `Hear ${i.name}`} onClick={() => listen(i)} />
        <span className="row-name" title={i.note}><Icon name={i.kind === 'music' ? 'music' : i.kind === 'narration' ? 'voice' : 'wave'} size={14} data-kind={i.kind} /><span>{i.name}</span></span><small className="mono">{i.duration < 10 ? `${i.duration.toFixed(1)}s` : mmss(i.duration)}</small>
        <IconButton icon="plus" size={16} label={`Add ${i.name} at the playhead`} disabled={busy} onClick={() => void placeItem(i, i.kind === 'music' ? 0 : now())} />
      </li>))}</ul>}
    {!list.length && <p className="quiet">{q ? 'Nothing by that name.' : 'Nothing here yet. Import a file to start.'}</p>}
  </>
}
function ScenesTab() {
  const p = useProject()
  const busy = useStudio((s) => s.live!.busy)
  const sceneId = useStudio((s) => s.sceneId)
  const { items, dialogs, add } = useSceneMenu()
  return <>
    <ul className="scene-rows">{p.scenes.map((s, i) => (
      <li key={s.id} data-on={s.id === sceneId || undefined}>
        <button type="button" onClick={() => selectScene(s.id)}><span className="thumb" style={{ aspectRatio: `${p.width} / ${p.height}` }}>{s.rev > 0 && <Still src={frameUrl(p.id, s)} />}</span><span><strong>{s.name}</strong><small className="mono">{String(i + 1).padStart(2, '0')}  {mmss(sceneStart(p, s.id))}  {s.duration.toFixed(1)}s</small>{s.state !== 'ready' && <StateWord state={s.state} />}</span></button>
        <Menu label={`Actions for ${s.name}`} items={items(s)} size={16} />
      </li>))}</ul>
    <Button icon="plus" disabled={busy || !p.scenes.length} onClick={() => add(p.scenes[p.scenes.length - 1].id)}>Add scene</Button>
    {dialogs}
  </>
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
        onHide={() => void edit({ type: 'scene.override', id: s.id, element: e.id, patch: { hidden: o?.hidden ? undefined : true } })} onLock={() => void edit({ type: 'scene.mark', id: s.id, element: e.id, patch: { locked: !m.locked } }, { live: true })} onName={(name) => void edit({ type: 'scene.mark', id: s.id, element: e.id, patch: { name } }, { live: true })} /> })}</ul>
        : <p className="quiet">{s.rev ? 'This scene has no parts that can be picked out by hand. Claude can still change it.' : 'This scene is not drawn yet.'}</p>}</section>}
  </>
}
const SOUND: { kind: AudioKind; name: string; icon: IconName }[] = [{ kind: 'narration', name: 'Narration', icon: 'voice' }, { kind: 'music', name: 'Music', icon: 'music' }, { kind: 'sfx', name: 'Sound effects', icon: 'wave' }]
function AudioTab() {
  const p = useProject()
  const busy = useStudio((s) => s.live!.busy)
  const sel = useStudio((s) => s.sel)
  const voice = useStudio((s) => !!s.settings?.voiceCommand)
  const [speak, setSpeak] = useState(false)
  const [anew, setAnew] = useState<'music' | 'sounds' | null>(null)
  const { on, listen } = useListen()
  return <>
    {SOUND.map((k) => {
      const list = p.audio.filter((a) => a.kind === k.kind).sort((a, b) => absStart(p, a) - absStart(p, b))
      return <section key={k.kind}>
        <h3>{k.name}{k.kind === 'narration' && voice && <IconButton icon="voice" size={15} label="Record a line in the computer’s voice" disabled={busy} onClick={() => setSpeak(true)} />}<IconButton icon="plus" size={15} label={`Import ${k.name.toLowerCase()} from a file`} disabled={busy} onClick={() => void bring(k.kind)} /></h3>
        {list.length ? <ul className="rows">{list.map((a) => <li key={a.id} data-on={(sel?.kind === 'audio' && sel.id === a.id) || undefined} data-hidden={a.muted || p.mutedTracks.includes(a.kind) || undefined}>
          <IconButton icon={on === a.id ? 'pause' : 'play'} size={16} label={on === a.id ? `Stop ${a.name}` : `Hear ${a.name}`} onClick={() => listen({ id: a.id, url: reel(`p-${p.id}`, encodeURI(a.file)) })} />
          <button type="button" className="row-name" onClick={() => { goTo(absStart(p, a)); set({ sel: { kind: 'audio', id: a.id } }) }}><span>{a.name}</span></button><small className="mono">{mmss(absStart(p, a))}</small>
          <IconButton icon={a.muted ? 'mute' : 'sound'} size={16} label={a.muted ? `Turn ${a.name} on` : `Mute ${a.name}`} aria-pressed={a.muted} onClick={() => updateAudioClip(a.id, { muted: !a.muted })} />
        </li>)}</ul> : <p className="quiet">None in this film.</p>}
      </section>
    })}
    <Switch on={p.normalize} onChange={(normalize) => void edit({ type: 'project.patch', patch: { normalize } })} hint="Exports at the loudness phones expect">Even out the loudness</Switch>
    <section><h3>Made for this film</h3><div className="btn-row"><Button icon="music" disabled={busy || !p.scenes.length} onClick={() => setAnew('music')}>New music</Button><Button icon="wave" disabled={busy || !p.scenes.length} onClick={() => setAnew('sounds')}>New sounds</Button></div>
      {p.audio.some((a) => a.id.startsWith('mu-') || a.id.startsWith('fx-')) && <><Button kind="quiet" icon="loop" disabled={busy} onClick={() => void attempt('project.act', { id: p.id, action: { kind: 'fit' } })}>Fit them to the cut again</Button><p className="quiet">After you moved or trimmed scenes by hand. Quick, and without Claude.</p></>}</section>
    {anew && <NewSound what={anew} onClose={() => setAnew(null)} />}
    {speak && <Speak onClose={() => setSpeak(false)} />}
  </>
}
function AssetsTab() {
  const p = useProject()
  const busy = useStudio((s) => s.live!.busy)
  const { items, load } = useLibrary()
  const saved = items.filter((i) => i.kind === 'scene' && i.style === p.brief.style)
  return <>
    <section><h3>Text</h3><div className="text-assets"><button type="button" disabled={busy} onClick={addTitle}><b>Title</b><small>Over the film</small></button><button type="button" disabled={busy} onClick={addCaption}><span>Caption</span><small>In the caption style</small></button></div></section>
    {!!p.pictures?.length && <section><h3>Reference pictures</h3><ul className="tiles">{p.pictures.map((r) => <li key={r.id} title={r.prompt}><img src={reel(`p-${p.id}`, encodeURI(r.drawing ?? r.file))} alt={r.name} draggable={false} /><span>{r.name}</span></li>)}</ul><p className="quiet">Claude looks at these while it draws. They are not in the film.</p></section>}
    <section><h3>Saved scenes</h3>{saved.length ? <ul className="tiles">{saved.map((i) => <li key={i.id}><img src={i.url} alt="" /><span>{i.name}</span><IconButton icon="plus" size={16} label={`Add ${i.name} to the end`} disabled={busy} onClick={() => void attempt('library.useScene', { id: p.id, item: i.id }).then((r) => { if (r !== null) toast(`“${i.name}” added to the end`); load() })} /></li>)}</ul> : <p className="quiet">Save a scene from its menu to use it again in another film with this look.</p>}</section>
  </>
}
const TABS: { id: PanelTab; name: string; icon: IconName; body: () => ReactNode }[] = [
  { id: 'media', name: 'Media', icon: 'folder', body: () => <MediaTab /> }, { id: 'scenes', name: 'Scenes', icon: 'film', body: () => <ScenesTab /> }, { id: 'layers', name: 'Layers', icon: 'layers', body: () => <LayersTab /> }, { id: 'audio', name: 'Audio', icon: 'wave', body: () => <AudioTab /> }, { id: 'assets', name: 'Assets', icon: 'box', body: () => <AssetsTab /> }
]
export function Panels({ open, onFold }: { open: boolean; onFold: () => void }) {
  const tab = useStudio((s) => s.tab)
  const now = TABS.find((t) => t.id === tab)!
  return <>
    <nav className="rail" role="tablist" aria-label="Panels" aria-orientation="vertical">{TABS.map((t) => <button key={t.id} type="button" role="tab" aria-selected={open && t.id === tab} onClick={() => { if (!open) onFold(); set({ tab: t.id }) }}><Icon name={t.icon} size={18} /><span>{t.name}</span></button>)}</nav>
    {open && <aside className="panel" aria-label={now.name}><header><h2>{now.name}</h2><IconButton icon="panelL" size={16} label="Fold this panel away" onClick={onFold} /></header><div className="panel-body" data-tab={tab}>{now.body()}</div></aside>}
  </>
}
