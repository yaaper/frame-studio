import { useEffect, useState, type ReactNode } from 'react'
import type { Diagnostics, SceneVersion, Snapshot } from '../../../shared/api'
import type { Scene } from '../../../shared/model'
import { applyAgentChanges, createSnapshot, deleteScene, duplicateScene, playScene, redrawScene, reorderScene, updateScene } from '../lib/actions'
import { attempt } from '../lib/bridge'
import { usePlayer } from '../lib/player'
import { edit, get, toast, useProject, useStudio } from '../lib/store'
import { Button, Dialog, Field, NumberField } from '../ui/controls'
import { Still } from '../ui/frame'
import { Icon, type IconName } from '../ui/icons'
import { reel } from '../lib/host'

export const when = (t: number) => new Date(t).toLocaleString('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

export function Versions({ sceneId, onClose }: { sceneId: string; onClose: () => void }) {
  const p = useProject()
  const busy = useStudio((s) => s.live!.busy)
  const s = p.scenes.find((x) => x.id === sceneId)
  const [list, setList] = useState<SceneVersion[] | null>(null)
  useEffect(() => { void attempt('project.versions', { id: p.id, sceneId }).then((l) => setList(l ?? [])) }, [sceneId, s?.rev])
  if (!s) return null
  return (
    <Dialog title={`Versions of “${s.name}”`} onClose={onClose} wide>
      <ul className="versions">{list?.map((v) => (
        <li key={v.rev} data-on={v.rev === s.rev || undefined}>
          {v.frame ? <Still src={reel(`p-${p.id}`, v.frame)} /> : <span className="cel" />}
          <strong>{v.note || 'First drawing'}</strong><small>{v.at ? when(v.at) : ''}</small>
          {v.rev === s.rev ? <span className="now"><Icon name="check" size={16} />In the film</span> : <Button disabled={busy} onClick={() => { void edit({ type: 'scene.rev', id: s.id, rev: v.rev }); onClose() }}>Use this one</Button>}
        </li>))}</ul>
    </Dialog>
  )
}
export function Earlier({ onClose }: { onClose: () => void }) {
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
export function KeepVersion({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState(`Version from ${when(Date.now())}`)
  return <Dialog title="Keep this version" onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); void createSnapshot(name.trim()); onClose() }}><Field label="Name"><input className="input" autoFocus value={name} maxLength={120} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setName(e.target.value)} /></Field><footer><Button onClick={onClose}>Cancel</Button><Button kind="main" type="submit" disabled={!name.trim()}>Keep it</Button></footer></form></Dialog>
}
export function Rename({ s, onClose }: { s: Scene; onClose: () => void }) {
  const [name, setName] = useState(s.name)
  return <Dialog title="Rename the scene" onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); updateScene(s.id, { name: name.trim() }); onClose() }}><input className="input" autoFocus aria-label="Scene name" value={name} maxLength={80} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setName(e.target.value)} /><footer><Button onClick={onClose}>Cancel</Button><Button kind="main" type="submit" disabled={!name.trim()}>Save name</Button></footer></form></Dialog>
}
export function AddScene({ after, onClose }: { after: string | null; onClose: () => void }) {
  const p = useProject()
  const [text, setText] = useState('')
  const [seconds, setSeconds] = useState(4)
  const i = p.scenes.findIndex((s) => s.id === after)
  const a = p.scenes[i]
  const b = p.scenes[i + 1]
  return (
    <Dialog title="Add a scene" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (text.trim().length > 3) { void applyAgentChanges({ kind: 'add', after, text: text.trim(), seconds }); onClose() } }}>
        <p className="dialog-text">{a && b ? `It goes between “${a.name}” and “${b.name}”.` : a ? `It goes after “${a.name}”.` : `It becomes the first scene${b ? `, before “${b.name}”` : ''}.`}</p>
        <Field label="What happens in it?"><textarea className="input" rows={4} autoFocus value={text} maxLength={1200} onChange={(e) => setText(e.target.value)} /></Field>
        <NumberField label="Length" unit="s" value={seconds} min={1} max={60} step={0.5} digits={1} onChange={setSeconds} onDone={setSeconds} />
        <footer><Button onClick={onClose}>Cancel</Button><Button kind="main" type="submit" disabled={text.trim().length <= 3}>Create scene</Button></footer>
      </form>
    </Dialog>
  )
}
export function Speak({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  return <Dialog title="Add a spoken line" onClose={onClose} locked={busy}><form onSubmit={async (e) => { e.preventDefault(); setBusy(true); const r = await attempt('audio.speak', { id: get().live!.project.id, text: text.trim(), at: usePlayer.getState().t }); setBusy(false); if (r !== null) onClose() }}><textarea className="input" rows={4} autoFocus aria-label="Words to say" value={text} maxLength={3000} onChange={(e) => setText(e.target.value)} /><footer><Button onClick={onClose} disabled={busy}>Cancel</Button><Button kind="main" type="submit" busy={busy} disabled={!text.trim()}>{busy ? 'Recording' : 'Record it'}</Button></footer></form></Dialog>
}
/** Has music or sounds made anew. The picture stays as it is. */
export function NewSound({ what, onClose }: { what: 'music' | 'sounds'; onClose: () => void }) {
  const [text, setText] = useState('')
  const music = what === 'music'
  return <Dialog title={music ? 'New music for this film' : 'New sounds for this film'} onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); void attempt('project.act', { id: get().live!.project.id, action: { kind: 'score', what, text: text.trim() } }); onClose() }}>
    <Field label="What should be different?" hint={music ? 'For example: slower, one cello, silent before the end. Leave it empty for another idea' : 'For example: more rain, no steps. Leave it empty for another version'}><textarea className="input" autoFocus rows={3} value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} /></Field>
    <footer><Button onClick={onClose}>Cancel</Button><Button kind="main" type="submit">{music ? 'Write it' : 'Make them'}</Button></footer></form></Dialog>
}
/** What the tools are doing, for the person who wants to know. */
export function TechnicalLog() {
  const p = useProject()
  const [d, setD] = useState<Diagnostics | null>(null)
  useEffect(() => {
    const load = () => void attempt('app.diagnostics', { projectId: p.id }).then((x) => x && setD(x))
    load()
    const t = setInterval(load, 4000)
    return () => clearInterval(t)
  }, [p.id])
  return <div className="log">{d && <ul className="checks">{d.rows.map((r) => <li key={r.name} data-ok={r.ok || undefined}><Icon name={r.ok ? 'check' : 'flag'} size={16} /><strong>{r.name}</strong><span>{r.value}</span></li>)}</ul>}<pre tabIndex={0}>{d?.log.slice(-60).join('\n') || 'Nothing to show yet'}</pre></div>
}
export type MenuItem = { label: string; icon?: IconName; danger?: boolean; disabled?: boolean; run: () => void } | null

/** Everything that can be done to a scene, the same from every place it appears. */
export function useSceneMenu(): { items: (s: Scene, rename?: () => void) => MenuItem[]; dialogs: ReactNode; add: (after: string | null) => void } {
  const p = useProject()
  const busy = useStudio((s) => s.live!.busy)
  const [box, setBox] = useState<{ kind: 'add'; after: string | null } | { kind: 'versions' | 'rename'; s: Scene } | null>(null)
  const close = () => setBox(null)
  return {
    add: (after) => setBox({ kind: 'add', after }),
    items: (s, rename) => {
      const i = p.scenes.findIndex((x) => x.id === s.id)
      return [
        { label: 'Play this scene', icon: 'play', disabled: !s.rev, run: () => playScene(s.id) },
        { label: s.rev ? 'Regenerate' : 'Generate', icon: 'redraw', disabled: busy, run: () => redrawScene(s.id) },
        { label: 'Earlier versions', icon: 'history', disabled: s.rev < 2, run: () => setBox({ kind: 'versions', s }) },
        null,
        { label: 'Rename', icon: 'pencil', disabled: busy, run: rename ?? (() => setBox({ kind: 'rename', s })) },
        { label: 'Duplicate', icon: 'copy', disabled: busy || !s.rev, run: () => duplicateScene(s.id) },
        { label: 'Add a scene after', icon: 'plus', disabled: busy, run: () => setBox({ kind: 'add', after: s.id }) },
        { label: 'Move earlier', icon: 'left', disabled: busy || i === 0, run: () => reorderScene(s.id, i - 1) },
        { label: 'Move later', icon: 'right', disabled: busy || i === p.scenes.length - 1, run: () => reorderScene(s.id, i + 1) },
        { label: 'Save to the library', icon: 'save', disabled: !s.rev, run: () => void attempt('library.saveScene', { id: p.id, sceneId: s.id }).then((r) => { if (r !== null) toast('Saved to the library') }) },
        null,
        { label: 'Delete', icon: 'trash', danger: true, disabled: busy || p.scenes.length < 2, run: () => deleteScene(s.id) }
      ]
    },
    dialogs: box?.kind === 'add' ? <AddScene after={box.after} onClose={close} /> : box?.kind === 'versions' ? <Versions sceneId={box.s.id} onClose={close} /> : box?.kind === 'rename' ? <Rename s={box.s} onClose={close} /> : null
  }
}
