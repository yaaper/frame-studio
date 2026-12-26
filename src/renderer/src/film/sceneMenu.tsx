import { useEffect, useState } from 'react'
import { create } from 'zustand'
import type { SceneVersion } from '../../../shared/api'
import type { Scene } from '../../../shared/model'
import { canCut } from '../../../shared/ops'
import { applyAgentChanges, cutScene, deleteScene, duplicateScene, playScene, redrawScene, reorderScene, sayAgain, selectScene, setAside, updateScene } from '../lib/actions'
import { attempt } from '../lib/bridge'
import { reel } from '../lib/host'
import { usePlayer } from '../lib/player'
import { edit, get, toast, useProject, useStudio } from '../lib/store'
import { startWish } from '../lib/wishes'
import { wordsOf } from '../lib/words'
import { Button, Dialog, Field, NumberField, type MenuItem } from '../ui/controls'
import { Still } from '../ui/frame'
import { Icon } from '../ui/icons'
import { when } from '../shell/filmMenu'

type Asked = { kind: 'add'; after: string | null } | { kind: 'versions' | 'rename' | 'say'; id: string } | { kind: 'speak' } | { kind: 'score'; what: 'music' | 'sounds' }
/** The small windows that belong to a scene or to the sound. Any mode can ask for them. */
const useAsked = create<{ ask: Asked | null }>(() => ({ ask: null }))
export const askScene = (a: Asked | null) => useAsked.setState({ ask: a })

/** Everything that can be done to a scene, the same from every place it appears. */
export function sceneItems(s: Scene, here?: { note?: () => void }): MenuItem[] {
  const live = get().live!
  const p = live.project
  const busy = live.busy
  const i = p.scenes.findIndex((x) => x.id === s.id)
  const t = usePlayer.getState().t
  return [
    { label: 'Play this scene', icon: 'play', disabled: !s.rev, run: () => playScene(s.id) },
    { label: 'Write a note', icon: 'pencil', keys: 'N', run: here?.note ?? (() => { selectScene(s.id); startWish({ sceneId: s.id }) }) },
    { label: s.rev ? 'Draw again' : 'Draw this scene', icon: 'redraw', disabled: busy, run: () => redrawScene(s.id) },
    { label: 'Earlier versions', icon: 'history', disabled: s.rev < 2, run: () => askScene({ kind: 'versions', id: s.id }) },
    null,
    { label: 'Rename', icon: 'text', disabled: busy, run: () => askScene({ kind: 'rename', id: s.id }) },
    { label: 'Change what is said', icon: 'voice', disabled: busy || !wordsOf(p, s).own, run: () => askScene({ kind: 'say', id: s.id }) },
    { label: 'Duplicate', icon: 'copy', disabled: busy || !s.rev, run: () => duplicateScene(s.id) },
    { label: 'Add a scene after', icon: 'plus', disabled: busy, run: () => askScene({ kind: 'add', after: s.id }) },
    { label: 'Cut at the playhead', icon: 'scissors', keys: 'S', disabled: busy || !canCut(p, s.id, t), run: () => cutScene(s.id) },
    null,
    { label: 'Move earlier', icon: 'left', disabled: busy || i === 0, run: () => reorderScene(s.id, i - 1) },
    { label: 'Move later', icon: 'right', disabled: busy || i === p.scenes.length - 1, run: () => reorderScene(s.id, i + 1) },
    { label: 'Save to the library', icon: 'save', disabled: !s.rev, run: () => void attempt('library.saveScene', { id: p.id, sceneId: s.id }).then((r) => { if (r !== null) toast('Saved to the library') }) },
    null,
    { label: 'Put into the bin', icon: 'bin', disabled: busy || p.scenes.length < 2, run: () => setAside(s.id) },
    { label: 'Delete', icon: 'trash', danger: true, disabled: busy || p.scenes.length < 2, run: () => deleteScene(s.id) }
  ]
}

function Versions({ id, onClose }: { id: string; onClose: () => void }) {
  const p = useProject()
  const busy = useStudio((s) => s.live!.busy)
  const s = p.scenes.find((x) => x.id === id)
  const [list, setList] = useState<SceneVersion[] | null>(null)
  useEffect(() => { void attempt('project.versions', { id: p.id, sceneId: id }).then((l) => setList(l ?? [])) }, [id, s?.rev])
  if (!s) return null
  return (
    <Dialog title={`Versions of “${s.name}”`} onClose={onClose} wide>
      <ul className="versions">{list?.map((v) => (
        <li key={v.rev} data-on={v.rev === s.rev || undefined}>
          <span className="cel" style={{ aspectRatio: `${p.width} / ${p.height}` }}>{v.frame && <Still src={reel(`p-${p.id}`, v.frame)} />}</span>
          <strong>{v.note || 'First drawing'}</strong><small>{v.at ? when(v.at) : ''}</small>
          {v.rev === s.rev ? <span className="now"><Icon name="check" size={16} />In the film</span> : <Button disabled={busy} onClick={() => { void edit({ type: 'scene.rev', id: s.id, rev: v.rev }); onClose() }}>Use this one</Button>}
        </li>))}</ul>
    </Dialog>
  )
}
function Rename({ s, onClose }: { s: Scene; onClose: () => void }) {
  const [name, setName] = useState(s.name)
  return <Dialog title="Rename the scene" onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); updateScene(s.id, { name: name.trim() }); onClose() }}><input className="input" autoFocus aria-label="Scene name" value={name} maxLength={80} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setName(e.target.value)} /><footer><Button onClick={onClose}>Cancel</Button><Button kind="main" type="submit" disabled={!name.trim()}>Save name</Button></footer></form></Dialog>
}
/** Other words for the voice. They are spoken again, and that is said before anything happens. */
function Say({ s, onClose }: { s: Scene; onClose: () => void }) {
  const p = useProject()
  const voice = useStudio((x) => !!x.settings?.voiceCommand)
  const was = wordsOf(p, s).words.map((w) => w.text).join(' ')
  const [text, setText] = useState(was)
  const same = text.trim() === was
  return (
    <Dialog title={`What is said in “${s.name}”`} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (!same) void sayAgain(s.id, text.trim()); onClose() }}>
        <textarea className="input" rows={5} autoFocus aria-label="Words of this scene" value={text} maxLength={1200} onChange={(e) => setText(e.target.value)} />
        <p className="dialog-text">{voice ? 'The voice speaks this scene again, and its captions follow. The scene gets longer if the new words need more time. The picture stays as it is.' : 'No voice is set up, so only the captions change. The picture stays as it is.'}</p>
        <footer><Button onClick={onClose}>Cancel</Button><Button kind="main" type="submit" disabled={same}>{voice ? 'Speak it again' : 'Change the captions'}</Button></footer>
      </form>
    </Dialog>
  )
}
function AddScene({ after, onClose }: { after: string | null; onClose: () => void }) {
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
function Speak({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  return <Dialog title="Add a spoken line" onClose={onClose} locked={busy}><form onSubmit={async (e) => { e.preventDefault(); setBusy(true); const r = await attempt('audio.speak', { id: get().live!.project.id, text: text.trim(), at: usePlayer.getState().t }); setBusy(false); if (r !== null) onClose() }}><textarea className="input" rows={4} autoFocus aria-label="Words to say" value={text} maxLength={3000} onChange={(e) => setText(e.target.value)} /><footer><Button onClick={onClose} disabled={busy}>Cancel</Button><Button kind="main" type="submit" busy={busy} disabled={!text.trim()}>{busy ? 'Recording' : 'Record it'}</Button></footer></form></Dialog>
}
/** Has music or sounds made anew. The picture stays as it is. */
function NewSound({ what, onClose }: { what: 'music' | 'sounds'; onClose: () => void }) {
  const [text, setText] = useState('')
  const music = what === 'music'
  return <Dialog title={music ? 'New music for this film' : 'New sounds for this film'} onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); void applyAgentChanges({ kind: 'score', what, text: text.trim() }); onClose() }}>
    <Field label="What should be different?" hint={music ? 'For example: slower, one cello, silent before the end. Leave it empty for another idea' : 'For example: more rain, no steps. Leave it empty for another version'}><textarea className="input" autoFocus rows={3} value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} /></Field>
    <footer><Button onClick={onClose}>Cancel</Button><Button kind="main" type="submit">{music ? 'Write it' : 'Make them'}</Button></footer></form></Dialog>
}
export function SceneDialogs() {
  const a = useAsked((s) => s.ask)
  const p = useProject()
  const close = () => askScene(null)
  if (!a) return null
  if (a.kind === 'add') return <AddScene after={a.after} onClose={close} />
  if (a.kind === 'speak') return <Speak onClose={close} />
  if (a.kind === 'score') return <NewSound what={a.what} onClose={close} />
  const s = p.scenes.find((x) => x.id === a.id)
  if (!s) return null
  return a.kind === 'versions' ? <Versions id={s.id} onClose={close} /> : a.kind === 'rename' ? <Rename s={s} onClose={close} /> : <Say s={s} onClose={close} />
}
