import { useEffect, useState } from 'react'
import type { AudioClip } from '../../../shared/model'
import { sceneStart } from '../../../shared/timing'
import { applyAgentChanges } from '../lib/actions'
import { attempt } from '../lib/bridge'
import { reel } from '../lib/host'
import { usePlayer } from '../lib/player'
import { goSettings, set, toast, useProject, useStudio, type Scope } from '../lib/store'
import { endWish, sendWishes, startWish, useWishes, withQuick } from '../lib/wishes'
import { NoteActions, NoteState, NoteText, whereOf, writeAgain } from '../modes/notes'
import { Button, IconButton, Segments } from '../ui/controls'
import { Icon } from '../ui/icons'

const QUICK = ['Closer', 'Slower', 'Brighter', 'Warmer']
/** What was typed and not sent, for each film. Nothing written is lost by selecting something else. */
const kept = new Map<string, { text: string; files: string[] }>()
/** Says to Claude what should be different about the very thing that is selected. It goes the same way as a note from any other mode. */
export function Ask({ clip }: { clip?: AudioClip }) {
  const p = useProject()
  const sel = useStudio((s) => s.sel)
  const sceneId = useStudio((s) => s.sceneId)
  const scope = useStudio((s) => s.scope)
  const busy = useStudio((s) => s.live!.busy)
  const claude = useStudio((s) => s.claude)
  const scene = p.scenes.find((s) => s.id === sceneId) ?? null
  const part = sel?.kind === 'element' && sel.sceneId === scene?.id ? scene.elements.find((e) => e.id === sel.id) : undefined
  const partName = part && scene ? (scene.marks[part.id]?.name ?? part.name) : ''
  // Music and sounds belong to the whole film, and are made in one go.
  const score = clip?.kind === 'music' ? ('music' as const) : clip?.kind === 'sfx' ? ('sounds' as const) : null
  const real: Scope = (scope === 'part' && !part && !score) || (scope === 'scene' && !scene) ? (scene ? 'scene' : 'film') : scope
  const was = kept.get(p.id)
  const [text, setText] = useState(was?.text ?? '')
  const [files, setFiles] = useState<string[]>(was?.files ?? [])
  useEffect(() => { kept.set(p.id, { text, files }) }, [text, files, p.id])
  // It is about whatever is selected, unless something is written already: words never change what they are about by themselves.
  const natural: Scope = part || score ? 'part' : sel ? 'scene' : 'film'
  useEffect(() => { if (!text.trim()) set({ scope: natural }) }, [part?.id, clip?.id, sel?.kind, sel?.id])
  const off = ['missing', 'outdated', 'signed-out', 'error'].includes(claude.state)
  const none = !p.scenes.length
  const send = async () => {
    const words = text.trim()
    if (!words || none) return
    if (off) { toast(claude.detail || 'Connect Claude Code first', 'error', { label: 'Open settings', run: () => goSettings('claude') }); return }
    if (real === 'part' && score) { setText(''); if ((await applyAgentChanges({ kind: 'score', what: score, text: words })) === null) setText(words); return }
    setText(''); setFiles([])
    const t = scene ? Math.max(0, usePlayer.getState().t - sceneStart(p, scene.id)) : 0
    const id = startWish({ sceneId: real === 'film' ? null : (scene?.id ?? null), text: words, ...(real !== 'film' && scene?.rev && !usePlayer.getState().rest ? { t } : {}), ...(real === 'part' && part ? { element: part.id } : {}), ...(files.length ? { files } : {}) }, false)
    await sendWishes([id])
  }
  const attach = async () => { const got = await attempt('project.attach', { id: p.id }); if (got?.length) setFiles([...new Set([...files, ...got.map((x) => x.file)])].slice(0, 6)) }
  return (
    <form className="su-ask" aria-label="Ask Claude" onSubmit={(e) => { e.preventDefault(); void send() }}>
      <Segments label="What this is about" value={real} onChange={(v) => set({ scope: v })} options={[...(part || score ? [{ value: 'part' as const, label: score ? (score === 'music' ? 'The music' : 'The sounds') : 'This part', title: partName || undefined }] : []), ...(scene ? [{ value: 'scene' as const, label: 'This scene', title: scene.name }] : []), { value: 'film', label: 'Whole film' }]} />
      <textarea className="input" rows={2} maxLength={1000} aria-label="Your direction" disabled={none} value={text} placeholder={real === 'part' && part ? `What should change about “${partName}”?` : real === 'part' ? 'What should be different? For example: slower, one cello' : real === 'scene' ? 'What should change in this scene?' : 'What should change in the whole film?'} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send() } }} />
      {files.length > 0 && <span className="note-files">{files.map((f) => { const name = f.split('/').pop()!; return <span key={f} className="note-file" title={name}>{/\.(png|jpe?g|webp|gif)$/i.test(f) ? <img src={reel(`p-${p.id}`, encodeURI(f))} alt={name} /> : <Icon name="note" size={14} />}<IconButton icon="close" size={11} label={`Remove ${name}`} onClick={() => setFiles(files.filter((x) => x !== f))} /></span> })}</span>}
      {!score && <span className="chips" role="group" aria-label="Quick wishes">{QUICK.map((q) => <button key={q} type="button" disabled={none} onClick={() => setText(withQuick(text, q))}>{q}</button>)}</span>}
      <div className="su-ask-foot"><Button kind="send" type="submit" className="wide" disabled={!text.trim() || none} title={busy ? 'Claude is busy. It waits for its turn' : 'Enter'}>{busy ? 'Ask Claude next' : 'Ask Claude'}</Button>{real !== 'part' || !score ? <IconButton icon="attach" label="Attach pictures or notes" disabled={none || files.length >= 6} onClick={() => void attach()} /> : null}</div>
    </form>
  )
}
/** The notes about a scene, from any mode, with what became of them. */
export function Notes({ sceneId }: { sceneId: string | null }) {
  const p = useProject()
  const writing = useStudio((s) => s.writing)
  const list = useWishes().filter(({ w }) => w.sceneId === sceneId)
  if (!list.length) return null
  return <ul className="su-notes" aria-label="Notes">{list.map(({ w, n }) => (
    <li key={w.id} data-state={w.state}>
      <b className="pin-n">{n}</b>
      <div>{writing === w.id ? <><NoteText w={w} /><Button kind="quiet" onClick={() => endWish(w.id)}>Keep note</Button></> : <p>{w.text}</p>}<small>{whereOf(p, w)}</small>{w.reply && <small className="note-reply">{w.reply}</small>}<span className="note-acts"><NoteState w={w} />{w.state === 'written' && writing !== w.id && <button type="button" className="text-btn" onClick={() => void sendWishes([w.id])}>Send</button>}{writing !== w.id && <NoteActions w={w} onChange={() => writeAgain(w)} />}</span></div>
    </li>))}</ul>
}
