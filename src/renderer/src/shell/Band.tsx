import { useState } from 'react'
import { applyAgentChanges } from '../lib/actions'
import { attempt } from '../lib/bridge'
import { goSettings, useProject, useStudio } from '../lib/store'
import { Button } from '../ui/controls'
import { Icon } from '../ui/icons'
import { ask } from './filmMenu'

function Question() {
  const p = useProject()
  const q = p.gen.ask!
  const [text, setText] = useState('')
  const reply = (t: string) => { if (t.trim()) void applyAgentChanges({ kind: 'answer', text: t.trim() }) }
  return (
    <div className="band" data-tone="ask" role="alertdialog" aria-label="Claude has a question">
      <Icon name="chat" size={18} /><p><strong>Claude asks:</strong> {q.text}</p>
      <form className="band-acts" onSubmit={(e) => { e.preventDefault(); reply(text) }}>
        {q.options.map((o) => <Button key={o} onClick={() => reply(o)}>{o}</Button>)}
        <input className="input" aria-label="Your answer" placeholder={q.options.length ? 'Another answer' : 'Your answer'} value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} />
        <Button kind="main" type="submit" disabled={!text.trim()}>Answer</Button><Button kind="quiet" onClick={() => void attempt('project.dismiss', { id: p.id })}>Never mind</Button>
      </form>
    </div>
  )
}
/** Things that wait for the person: a plan, a question, work that stopped. It lies above every mode, and is not there when nothing waits. */
export function Band() {
  const p = useProject()
  const busy = useStudio((s) => s.live!.busy)
  const claude = useStudio((s) => s.claude)
  const none = !p.scenes.length
  const left = p.scenes.filter((x) => !x.rev).length
  if (busy) return null
  if (p.gen.ask) return <Question />
  if ((p.gen.stage === 'failed' || p.gen.stage === 'cancelled') && (none || left > 0)) return (
    <div className="band" data-tone={p.gen.error ? 'bad' : undefined} role="status">
      <Icon name={p.gen.error ? 'warn' : 'pause'} size={18} /><p>{p.gen.error ?? (left ? `Stopped with ${left} scene${left > 1 ? 's' : ''} left to draw.` : 'Stopped before the plan was finished.')}</p>
      <span className="band-acts">{p.gen.error && <Button kind="quiet" onClick={() => ask({ kind: 'log' })}>Details</Button>}{claude.state === 'signed-out' && <Button onClick={() => goSettings('claude')}>Sign in</Button>}<Button kind="main" onClick={() => void applyAgentChanges({ kind: 'resume' })}>Continue</Button></span>
    </div>
  )
  if (p.gen.stage === 'plan') {
    const rule = (p.direction as { rule?: { cause?: unknown } } | null)?.rule?.cause
    return (
      <div className="band" role="status">
        <Icon name="note" size={18} /><p><strong>This is the plan, nothing is drawn yet.</strong> {typeof rule === 'string' && rule ? `The idea behind it: ${rule} ` : ''}Write notes on what should be different, or draw it as it is.</p>
        <span className="band-acts"><Button kind="main" onClick={() => void applyAgentChanges({ kind: 'resume' })}>Draw the film</Button></span>
      </div>
    )
  }
  if (p.gen.stage === 'done' && p.gen.error) return <div className="band" data-tone="bad" role="status"><Icon name="warn" size={18} /><p>{p.gen.error}</p></div>
  return null
}
