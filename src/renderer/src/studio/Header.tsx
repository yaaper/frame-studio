import { useEffect, useState } from 'react'
import { attempt } from '../lib/bridge'
import { redo, undo } from '../lib/actions'
import { player } from '../lib/player'
import { go, set, useProject, useStudio } from '../lib/store'
import { Button, IconButton, Menu, Segments, TextField } from '../ui/controls'
import { Icon } from '../ui/icons'
import { Wordmark } from '../ui/logo'
import { Earlier, KeepVersion } from './Dialogs'

/** Every edit is written to disk as it happens, so this is a fact and not a promise. */
function SaveState() {
  const saving = useStudio((s) => s.saving > 0)
  const unsaved = useStudio((s) => s.unsaved)
  const [slow, setSlow] = useState(false)
  useEffect(() => { if (!saving) return setSlow(false); const t = setTimeout(() => setSlow(true), 250); return () => clearTimeout(t) }, [saving])
  return <span className="save-state" data-tone={unsaved ? 'bad' : undefined} role="status">{unsaved ? <><Icon name="warn" size={14} />Not saved</> : slow ? 'Saving' : <><Icon name="check" size={14} />Saved</>}</span>
}
/** The same header in both views, so nothing in it moves when the view changes. */
export function Header() {
  const p = useProject()
  const live = useStudio((s) => s.live!)
  const view = useStudio((s) => s.view)
  const x = useStudio((s) => s.exporting)
  const [box, setBox] = useState<'earlier' | 'keep' | null>(null)
  const drawn = p.scenes.length > 0 && p.scenes.every((s) => s.rev > 0)
  const exporting = x && x.projectId === p.id && !['done', 'failed', 'cancelled'].includes(x.stage)
  return (
    <header className="work-head">
      <div className="head-l">
        <Wordmark />
        <button type="button" className="back" aria-label="Back to projects" title="Back to projects" onClick={() => { player.pause(); go('projects'); set({ live: null }) }}><Icon name="left" size={16} /><span>Projects</span></button>
        <i className="head-line" aria-hidden="true" />
        <TextField value={p.name} aria-label="Project name" className="input ghost project-name" maxLength={100} onSave={(name) => name.trim() && void attempt('projects.rename', { id: p.id, name: name.trim() })} />
        <SaveState />
      </div>
      <Segments className="view-switch" label="View" value={view} onChange={(v) => set({ view: v })} options={[{ value: 'director', label: 'Director' }, { value: 'editor', label: 'Editor' }]} />
      <div className="head-r">
        <IconButton icon="undo" label="Undo" title="Undo (Ctrl+Z)" disabled={!live.canUndo || live.busy} onClick={undo} />
        <IconButton icon="redo" label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!live.canRedo || live.busy} onClick={redo} />
        <Menu label="Project menu" items={[
          { label: 'Earlier versions', icon: 'history', disabled: live.busy, run: () => setBox('earlier') },
          { label: 'Keep this version', icon: 'save', disabled: !p.scenes.length || live.busy, run: () => setBox('keep') },
          null,
          { label: 'Show the project folder', icon: 'folder', run: () => void attempt('projects.reveal', { id: p.id }) }
        ]} />
        <Button kind="main" icon="upload" disabled={!exporting && (!drawn || live.busy)} title={live.busy ? 'Claude is still working on the film' : !drawn ? 'Every scene has to be drawn first' : 'Export (Ctrl+E)'} onClick={() => set({ exportOpen: true })}>{exporting ? `${Math.floor((x.frame / Math.max(1, x.frames)) * 100)}%` : 'Export'}</Button>
      </div>
      {box === 'earlier' && <Earlier onClose={() => setBox(null)} />}
      {box === 'keep' && <KeepVersion onClose={() => setBox(null)} />}
    </header>
  )
}
