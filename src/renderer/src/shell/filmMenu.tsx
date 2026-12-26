import { useEffect, useState } from 'react'
import { create } from 'zustand'
import type { Diagnostics, Snapshot } from '../../../shared/api'
import { createSnapshot } from '../lib/actions'
import { attempt } from '../lib/bridge'
import { closeProject, go, openProject, refreshProjects, toast, useProject, useStudio } from '../lib/store'
import { Button, Confirm, Dialog, Field, type MenuItem } from '../ui/controls'
import { Icon } from '../ui/icons'

type Asked = { kind: 'rename' | 'delete'; id: string; name: string } | { kind: 'earlier' | 'keep' | 'past' | 'log' }
/** The small windows that belong to a whole film. They can be asked for from anywhere. */
const useAsked = create<{ ask: Asked | null }>(() => ({ ask: null }))
export const ask = (a: Asked | null) => useAsked.setState({ ask: a })
export const when = (t: number) => new Date(t).toLocaleString('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

/** What can be done with a film in a list. */
export const filmMenu = (f: { id: string; name: string }): MenuItem[] => [
  { label: 'Open', icon: 'films', run: () => void openProject(f.id) },
  null,
  { label: 'Rename', icon: 'pencil', run: () => ask({ kind: 'rename', ...f }) },
  { label: 'Duplicate', icon: 'copy', run: async () => { if (await attempt('projects.duplicate', { id: f.id })) { toast(`“${f.name}” copied`); await refreshProjects() } } },
  { label: 'Show the folder', icon: 'folder', run: () => void attempt('projects.reveal', { id: f.id }) },
  null,
  { label: 'Delete', icon: 'trash', danger: true, run: () => ask({ kind: 'delete', ...f }) }
]
/** What can be done with the film that is open. */
export function useOpenFilmMenu(): MenuItem[] {
  const p = useProject()
  const busy = useStudio((s) => s.live!.busy)
  return [
    { label: 'Rename', icon: 'pencil', run: () => ask({ kind: 'rename', id: p.id, name: p.name }) },
    { label: 'Keep this version', icon: 'save', disabled: !p.scenes.length || busy, run: () => ask({ kind: 'keep' }) },
    { label: 'Earlier versions', icon: 'history', disabled: busy, run: () => ask({ kind: 'earlier' }) },
    { label: 'Everything said so far', icon: 'chat', disabled: !p.notes.length, run: () => ask({ kind: 'past' }) },
    null,
    { label: 'Show the folder', icon: 'folder', run: () => void attempt('projects.reveal', { id: p.id }) },
    { label: 'All films', icon: 'films', run: () => go('films') }
  ]
}
function Rename({ id, name: was, onClose }: { id: string; name: string; onClose: () => void }) {
  const [name, setName] = useState(was)
  const save = async () => { onClose(); if (name.trim() && name.trim() !== was) { await attempt('projects.rename', { id, name: name.trim() }); await refreshProjects() } }
  return <Dialog title="Rename this film" onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); void save() }}><input className="input" autoFocus aria-label="Name" value={name} maxLength={100} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setName(e.target.value)} /><footer><Button onClick={onClose}>Cancel</Button><Button kind="main" type="submit" disabled={!name.trim()}>Save name</Button></footer></form></Dialog>
}
function Earlier({ onClose }: { onClose: () => void }) {
  const p = useProject()
  const [list, setList] = useState<Snapshot[] | null>(null)
  useEffect(() => { void attempt('project.snapshots', { id: p.id }).then((l) => setList(l ?? [])) }, [])
  return (
    <Dialog title="Earlier versions of this film" onClose={onClose}>
      <p className="dialog-text">A copy is kept before every change Claude makes, and whenever you keep one yourself.</p>
      {list && !list.length && <p className="quiet">No versions yet.</p>}
      <ul className="snaps">{list?.map((s) => <li key={s.file}><span><strong>{s.label}</strong><small>{when(s.at)}</small></span><Button onClick={async () => { if ((await attempt('project.restore', { id: p.id, file: s.file })) !== null) { toast('Film brought back', 'info', { label: 'Undo', run: () => void attempt('project.undo', { id: p.id }) }); onClose() } }}>Go back to this</Button></li>)}</ul>
    </Dialog>
  )
}
function KeepVersion({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState(`Version from ${when(Date.now())}`)
  return <Dialog title="Keep this version" onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); void createSnapshot(name.trim()); onClose() }}><Field label="Name"><input className="input" autoFocus value={name} maxLength={120} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setName(e.target.value)} /></Field><footer><Button onClick={onClose}>Cancel</Button><Button kind="main" type="submit" disabled={!name.trim()}>Keep it</Button></footer></form></Dialog>
}
/** Everything that was asked, and what Claude said to it. */
function Past({ onClose }: { onClose: () => void }) {
  const p = useProject()
  return <Dialog title="Everything said so far" onClose={onClose}><ol className="past" tabIndex={0}>{[...p.notes].reverse().map((n) => { const s = p.scenes.find((x) => x.id === n.sceneId); return <li key={n.id} data-from={n.from}><small>{n.from === 'you' ? 'You' : 'Claude'}{s ? `, ${s.name}` : ''}, {when(n.at)}{n.status === 'failed' ? ', did not work' : n.status === 'cancelled' ? ', stopped' : ''}</small><p>{n.text}</p></li> })}</ol></Dialog>
}
/** What the tools are doing, for the person who wants to know. */
export function TechnicalLog({ projectId }: { projectId?: string }) {
  const [d, setD] = useState<Diagnostics | null>(null)
  useEffect(() => {
    const load = () => void attempt('app.diagnostics', projectId ? { projectId } : {}).then((x) => x && setD(x))
    load()
    const t = setInterval(load, 4000)
    return () => clearInterval(t)
  }, [projectId])
  return <div className="log">{d && <ul className="checks">{d.rows.map((r) => <li key={r.name} data-ok={r.ok || undefined}><Icon name={r.ok ? 'check' : 'flag'} size={16} /><strong>{r.name}</strong><span>{r.value}</span></li>)}</ul>}<pre tabIndex={0}>{d?.log.slice(-60).join('\n') || 'Nothing to show yet'}</pre></div>
}
export function FilmDialogs() {
  const a = useAsked((s) => s.ask)
  const live = useStudio((s) => s.live)
  const close = () => ask(null)
  if (!a) return null
  if (a.kind === 'rename') return <Rename key={a.id} id={a.id} name={a.name} onClose={close} />
  if (a.kind === 'delete') return <Confirm title={`Delete “${a.name}”?`} body="Its scenes, sounds and earlier versions are removed from this computer. Films you exported stay where they are." action="Delete the film" onClose={close} onYes={async () => { if ((await attempt('projects.delete', { id: a.id })) !== null) closeProject(a.id); await refreshProjects() }} />
  if (a.kind === 'log') return <Dialog title="What is going on" onClose={close} wide><TechnicalLog projectId={live?.project.id} /></Dialog>
  if (!live) return null
  return a.kind === 'earlier' ? <Earlier onClose={close} /> : a.kind === 'keep' ? <KeepVersion onClose={close} /> : <Past onClose={close} />
}
