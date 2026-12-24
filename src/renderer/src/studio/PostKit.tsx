import { useCallback, useEffect, useState } from 'react'
import type { Calls } from '../../../shared/api'
import type { Publish } from '../../../shared/model'
import { attempt } from '../lib/bridge'
import { edit, useProject, useStudio } from '../lib/store'
import { Button, Field, TextField } from '../ui/controls'
import { frameUrl, Still } from '../ui/frame'
import { Icon } from '../ui/icons'

const none: Publish = { title: '', description: '', tags: [], question: '' }
const hash = (tags: string[]) => tags.map((t) => `#${t}`).join(' ')
/** The same rules the engine has: at most five, none twice, no signs in them. */
const readTags = (s: string) => {
  const all = s.split(/[\s,#]+/).map((t) => t.slice(0, 40)).filter(Boolean)
  return all.filter((t, i) => all.findIndex((x) => x.toLowerCase() === t.toLowerCase()) === i).slice(0, 5)
}
async function toClipboard(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true } catch { /* the older way below */ }
  // Outside an open dialog nothing can be selected.
  const t = Object.assign(document.createElement('textarea'), { value: text, className: 'sr' })
  ;(document.querySelector('dialog[open]') ?? document.body).append(t)
  t.select()
  const ok = document.execCommand('copy')
  t.remove()
  return ok
}
function Copy({ text, what }: { text: string; what: string }) {
  const [said, setSaid] = useState('')
  useEffect(() => { if (!said) return; const t = setTimeout(() => setSaid(''), 1800); return () => clearTimeout(t) }, [said])
  return <Button kind="quiet" icon={said === 'Copied' ? 'check' : 'copy'} aria-label={`Copy the ${what}`} disabled={!text} onClick={async () => setSaid((await toClipboard(text)) ? 'Copied' : 'Not copied')}><span aria-live="polite">{said || 'Copy'}</span></Button>
}
/** What a finished video is posted with. Everything here is saved in the film, and next to the video. */
export function PostKit({ file }: { file: string | null }) {
  const p = useProject()
  const busy = useStudio((s) => !!s.live?.busy)
  const [side, setSide] = useState<Calls['export.kit'][1] | null>(null)
  const refresh = useCallback(async () => { const r = await attempt('export.kit', { id: p.id }); if (r) setSide(r) }, [p.id])
  // Also after Claude has written new words.
  useEffect(() => { if (!busy) void refresh() }, [refresh, file, busy])
  const k = p.publish ?? none
  const words = !!(k.title || k.description)
  const save = async (patch: Partial<Publish>) => { await edit({ type: 'project.patch', patch: { publish: { ...k, ...patch } } }); await refresh() }
  const drawn = p.scenes.filter((s) => s.rev > 0)
  const frames = drawn.flatMap((s, i) => (i ? [6] : [0, 6]).map((frame) => ({ s, frame })))
  const at = frames.find((f) => f.s.id === k.cover?.sceneId && f.frame === k.cover.frame) ?? frames[0]
  const write = <Button kind={words ? 'quiet' : 'plain'} icon="pencil" busy={busy} onClick={() => void attempt('project.act', { id: p.id, action: { kind: 'publish' } })}>{busy ? 'Claude is writing' : words ? 'Write other words' : 'Let Claude write the words'}</Button>
  return (
    <section className="kit" aria-label="For the post">
      <header><h3>For the post</h3>{words && write}</header>
      <fieldset className="covers"><legend className="field-name">Cover</legend>
        <div>{frames.map(({ s, frame }) => <label key={`${s.id}-${frame}`} title={s.name} data-on={at?.s === s && at.frame === frame || undefined}><input type="radio" name="cover" className="sr" aria-label={frame ? s.name : `${s.name}, first frame`} checked={at?.s === s && at.frame === frame} onChange={() => void save({ cover: { sceneId: s.id, frame } })} /><Still src={frameUrl(p.id, s, frame)} style={{ aspectRatio: `${p.width} / ${p.height}` }} /></label>)}</div>
      </fieldset>
      {words ? <>
        <div className="kit-row"><Field label="Title"><TextField value={k.title} maxLength={100} disabled={busy} onSave={(title) => void save({ title: title.trim() })} /></Field><Copy what="title" text={k.title} /></div>
        <div className="kit-row"><Field label="Description"><TextField multiline rows={4} value={k.description} maxLength={2000} disabled={busy} onSave={(description) => void save({ description: description.trim() })} /></Field><Copy what="description and tags" text={[k.description, hash(k.tags)].filter(Boolean).join('\n\n')} /></div>
        <Field label="Tags" hint="At most five. They are copied with the description"><TextField value={hash(k.tags)} maxLength={220} disabled={busy} onSave={(t) => void save({ tags: readTags(t) })} /></Field>
        <div className="kit-row"><Field label="First comment"><TextField value={k.question} maxLength={200} disabled={busy} onSave={(question) => void save({ question: question.trim() })} /></Field><Copy what="first comment" text={k.question} /></div>
      </> : <p className="quiet">This film has no title, description and tags for a post yet.</p>}
      {!words && <div>{write}</div>}
      {side && <p className="kit-label" data-needed={side.label.needed || undefined}><Icon name={side.label.needed ? 'flag' : 'note'} size={17} /><span>{side.label.text}</span></p>}
    </section>
  )
}
