import { useEffect, useMemo, useState } from 'react'
import { applyAgentChanges } from '../lib/actions'
import { attempt } from '../lib/bridge'
import { edit, get, go, set, useProject, useStudio, type Scope } from '../lib/store'
import { Button, IconButton, Segments } from '../ui/controls'
import { Icon } from '../ui/icons'
import { TechnicalLog, when } from './Dialogs'

/** What the current scope is about, in the person's words. */
export function useTarget() {
  const p = useProject()
  const sceneId = useStudio((s) => s.sceneId)
  const sel = useStudio((s) => s.sel)
  const scope = useStudio((s) => s.scope)
  const view = useStudio((s) => s.view)
  const scene = p.scenes.find((s) => s.id === sceneId) ?? null
  const part = view === 'editor' && sel?.kind === 'element' && scene?.id === sel.sceneId ? (scene.elements.find((e) => e.id === sel.id) ?? null) : null
  const real: Scope = scope === 'layer' && !part ? 'scene' : scope === 'scene' && !scene ? 'film' : scope
  const partName = part ? (scene?.marks[part.id]?.name ?? part.name) : ''
  return { scope: real, scene: real === 'film' ? null : scene, part: real === 'layer' ? part : null, canPart: !!part, partName }
}
async function send() {
  const { words, files, live } = get()
  if (!live || live.busy || !words.trim()) return
  const t = target()
  set({ words: '', files: [] })
  const ok = await applyAgentChanges({ kind: 'direct', sceneId: t.sceneId, element: t.element, text: words.trim(), files: files.map((f) => f.file) })
  if (ok === null) set({ words, files })
}
function target() {
  const { scope, sel, sceneId, view } = get()
  const element = view === 'editor' && scope === 'layer' && sel?.kind === 'element' && sel.sceneId === sceneId ? sel.id : null
  return { sceneId: scope === 'film' ? null : sceneId, element }
}

function Working() {
  const a = useStudio((s) => s.activity)
  const p = useProject()
  const [open, setOpen] = useState(false)
  return (
    <div className="say-line" data-tone="work" role="status">
      <i className="pulse" aria-hidden="true" /><span className="say-text">{a?.text ?? 'Working'}</span>
      <button type="button" className="text-btn" aria-expanded={open} onClick={() => setOpen(!open)}>Details</button>
      <Button kind="quiet" icon="stop" onClick={() => void attempt('project.stop', { id: p.id })}>Stop</Button>
      {open && <TechnicalLog />}
    </div>
  )
}
function Question() {
  const p = useProject()
  const ask = p.gen.ask!
  const [text, setText] = useState('')
  const reply = (t: string) => { if (t.trim()) void applyAgentChanges({ kind: 'answer', text: t.trim() }) }
  return (
    <div className="ask" role="alertdialog" aria-label="Claude has a question">
      <p><strong>Claude needs an answer to go on</strong>{ask.text}</p>
      {ask.options.length > 0 && <div className="btn-row">{ask.options.map((o) => <Button key={o} onClick={() => reply(o)}>{o}</Button>)}</div>}
      <form className="ask-row" onSubmit={(e) => { e.preventDefault(); reply(text) }}><input className="input" aria-label="Your answer" placeholder={ask.options.length ? 'Or say it in your own words' : 'Your answer'} value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} /><Button kind="main" type="submit" disabled={!text.trim()}>Answer</Button><Button kind="quiet" onClick={() => void attempt('project.dismiss', { id: p.id })}>Never mind</Button></form>
    </div>
  )
}
/** The last thing that happened, in one line. It can be taken back, and it can be put away. */
function Outcome() {
  const p = useProject()
  const read = useStudio((s) => s.readNote)
  const [open, setOpen] = useState(false)
  const fresh = useMemo(() => { const i = p.notes.findIndex((n) => n.id === read); return p.notes.slice(i + 1).filter((n) => n.from === 'studio') }, [p.notes, read])
  const n = fresh.at(-1)
  if (!n) return null
  const asked = p.notes.slice(0, p.notes.indexOf(n)).reverse().find((x) => x.from === 'you')
  const failed = n.status === 'failed'
  const put = () => set({ readNote: p.notes.filter((x) => x.from === 'studio').at(-1)?.id ?? null })
  // Only offer the old drawing while the new one is still the one in the film.
  const back = n.changes.filter((c) => p.scenes.find((s) => s.id === c.sceneId)?.rev === c.to)
  return (
    <div className="say-line" data-tone={failed ? 'bad' : 'done'} role="status">
      <Icon name={failed ? 'warn' : 'check'} size={16} /><span className="say-text">{n.text}{fresh.length > 1 && !open && <button type="button" className="text-btn" onClick={() => setOpen(true)}>{fresh.length - 1} more</button>}</span>
      {back.length > 0 && <Button kind="quiet" icon="undo" onClick={async () => { for (const c of back) await edit({ type: 'scene.rev', id: c.sceneId, rev: c.from }); put() }}>{back.length > 1 ? 'Go back to the earlier scenes' : 'Go back to the earlier version'}</Button>}
      {failed && asked && <Button kind="quiet" icon="redraw" onClick={() => { put(); void applyAgentChanges({ kind: 'direct', sceneId: p.scenes.some((s) => s.id === asked.sceneId) ? asked.sceneId : null, text: asked.text }) }}>Try again</Button>}
      {failed && <button type="button" className="text-btn" aria-expanded={open} onClick={() => setOpen(!open)}>Details</button>}
      <IconButton icon="close" size={16} label="Put this away" onClick={put} />
      {open && (failed ? <TechnicalLog /> : <ul className="past">{fresh.slice(0, -1).reverse().map((x) => <li key={x.id}>{x.text}</li>)}</ul>)}
    </div>
  )
}
function Stuck() {
  const p = useProject()
  const left = p.scenes.filter((x) => !x.rev).length
  const [open, setOpen] = useState(false)
  return (
    <div className="say-line" data-tone={p.gen.error ? 'bad' : 'work'} role="status">
      <Icon name={p.gen.error ? 'warn' : 'pause'} size={16} />
      <span className="say-text">{p.gen.error ?? (left ? `Stopped with ${left} scene${left > 1 ? 's' : ''} left to draw.` : p.scenes.length ? 'Stopped.' : 'Stopped before the storyboard was finished.')}</span>
      {p.gen.error && <button type="button" className="text-btn" aria-expanded={open} onClick={() => setOpen(!open)}>Details</button>}
      <Button kind="main" onClick={() => void applyAgentChanges({ kind: 'resume' })}>Continue</Button>
      {open && <TechnicalLog />}
    </div>
  )
}
/** The story is worked out and nothing is drawn. The person reads it, changes it, and gives the word. */
function Plan() {
  const p = useProject()
  const rule = (p.direction as { rule?: { cause?: unknown } } | null)?.rule?.cause
  return (
    <div className="say-line" data-tone="work" role="status">
      <Icon name="note" size={16} />
      <span className="say-text">This is the plan, nothing is drawn yet.{typeof rule === 'string' && rule ? ` The idea behind it: ${rule}` : ''} Say below what should be different, or draw it as it is.</span>
      <Button kind="main" onClick={() => void applyAgentChanges({ kind: 'resume' })}>Draw the film</Button>
    </div>
  )
}
/** A few directions back, for remembering what was asked. */
function Past({ onClose }: { onClose: () => void }) {
  const p = useProject()
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; addEventListener('keydown', h); return () => removeEventListener('keydown', h) }, [])
  return <div className="past-box"><header><strong>Directions so far</strong><IconButton icon="close" size={16} label="Close" onClick={onClose} /></header><ol tabIndex={0}>{[...p.notes].reverse().map((n) => { const s = p.scenes.find((x) => x.id === n.sceneId); return <li key={n.id} data-from={n.from}><small>{n.from === 'you' ? 'You' : 'Claude'}{s ? `, ${s.name}` : ''}, {when(n.at)}{n.status === 'failed' ? ', did not work' : n.status === 'cancelled' ? ', stopped' : ''}</small><p>{n.text}</p></li> })}</ol></div>
}

/** `mini` shows only what is happening, for when the drawer in Editor View is closed. */
export function Composer({ mini = false }: { mini?: boolean }) {
  const p = useProject()
  const busy = useStudio((s) => s.live!.busy)
  const claude = useStudio((s) => s.claude)
  const words = useStudio((s) => s.words)
  const files = useStudio((s) => s.files)
  const view = useStudio((s) => s.view)
  const t = useTarget()
  const [past, setPast] = useState(false)
  const none = !p.scenes.length
  const stuck = !busy && !p.gen.ask && (p.gen.stage === 'failed' || p.gen.stage === 'cancelled') && (none || p.scenes.some((s) => !s.rev))
  const off = ['missing', 'outdated', 'signed-out', 'error'].includes(claude.state)
  const attachFiles = async () => { const got = await attempt('project.attach', { id: p.id }); if (got?.length) set({ files: [...files, ...got].slice(0, 6) }) }
  return (
    <div className="composer">
      {past && <Past onClose={() => setPast(false)} />}
      {busy ? <Working /> : p.gen.ask ? <Question /> : stuck ? <Stuck /> : p.gen.stage === 'plan' ? <Plan /> : <Outcome />}
      {off && !busy && !mini && <div className="say-line" data-tone="bad" role="status"><Icon name="warn" size={16} /><span className="say-text">{claude.detail || 'Claude Code is not connected.'} You can still edit by hand and export.</span><Button onClick={() => go('settings')}>Open settings</Button></div>}
      {!p.gen.ask && !mini && (
        <form className="composer-box" onSubmit={(e) => { e.preventDefault(); void send() }}>
          {files.length > 0 && <ul className="files">{files.map((f) => <li key={f.file}>{f.url ? <img src={f.url} alt="" /> : <Icon name="note" size={16} />}<span>{f.name}</span><IconButton icon="close" size={14} label={`Remove ${f.name}`} onClick={() => set({ files: files.filter((x) => x !== f) })} /></li>)}</ul>}
          <textarea rows={1} maxLength={3600} aria-label="Your direction" disabled={none} value={words}
            placeholder={none ? 'You can direct the film once its scenes are planned' : t.scope === 'layer' ? `Describe what should change about “${t.partName}”...` : t.scene ? 'Describe what should change in this scene...' : 'Describe what should change in the film...'}
            onChange={(e) => set({ words: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send() } }} />
          <div className="composer-foot">
            <Segments label="What this is about" disabled={none} value={t.scope} onChange={(scope) => set({ scope })} options={[...(view === 'editor' ? [{ value: 'layer' as const, label: 'Selected layer', disabled: !t.canPart, title: t.canPart ? t.partName : 'Select a part of the scene first' }] : []), { value: 'scene', label: 'Selected scene', title: t.scene?.name }, { value: 'film', label: 'Entire film' }]} />
            <span className="spacer" />
            {p.notes.length > 0 && <IconButton icon="history" label="Directions so far" aria-expanded={past} onClick={() => setPast(!past)} />}
            <IconButton icon="attach" label="Attach pictures or notes" disabled={none || files.length >= 6} onClick={attachFiles} />
            <button type="submit" className="send" aria-label="Send to Claude" title={busy ? 'Claude is still working' : 'Send to Claude (Enter)'} disabled={!words.trim() || busy || off || none}><Icon name="up" size={18} /></button>
          </div>
        </form>
      )}
    </div>
  )
}
