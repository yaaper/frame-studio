import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import type { Project, Wish } from '../../../shared/model'
import { sceneStart } from '../../../shared/timing'
import { clockText } from '../film/Transport'
import { goToMoment } from '../lib/actions'
import { attempt } from '../lib/bridge'
import { reel } from '../lib/host'
import { player } from '../lib/player'
import { get, goSettings, set, toast, useProject, useStudio } from '../lib/store'
import { dropWish, endWish, isOpen, isShown, patchWish, QUICK, sendWishes, swapWish, useWishes, useWords, withQuick } from '../lib/wishes'
import { Button, IconButton } from '../ui/controls'
import { Still, stillUrl } from '../ui/frame'
import { Icon, type IconName } from '../ui/icons'

/** What a note is about, in words: the scene and the moment, or the words it marks. */
export function whereOf(p: Project, w: Wish): string {
  const s = p.scenes.find((x) => x.id === w.sceneId)
  if (!s) return 'The whole film'
  const e = w.element ? s.elements.find((x) => x.id === w.element) : null
  const part = e ? (s.marks[e.id]?.name ?? e.name) : ''
  return [part || s.name, w.t != null && s.rev > 0 ? clockText(sceneStart(p, s.id) + Math.min(w.t, s.duration)) : ''].filter(Boolean).join(', ')
}
export const partOf = (p: Project, w: Wish) => { const s = p.scenes.find((x) => x.id === w.sceneId); const e = s?.elements.find((x) => x.id === w.element); return e ? (s!.marks[e.id]?.name ?? e.name) : '' }
const SAID: Record<Wish['state'], [string, IconName]> = { written: ['Not sent yet', 'pencil'], waiting: ['Waiting for its turn', 'clock'], working: ['Being drawn', 'pencil'], done: ['Done', 'check'], failed: ['Did not work', 'warn'] }
/** How far a note is. It is not shown while it is only written, because every new note is that. */
export function NoteState({ w }: { w: Wish }) {
  const [word, icon] = SAID[w.state]
  if (w.state === 'written') return null
  return <span className="state note-state" data-state={w.state === 'working' ? 'generating' : w.state === 'done' ? 'ready' : w.state === 'failed' ? 'failed' : undefined}><Icon name={icon} size={14} />{word}</span>
}
/** Shows the drawing from before a note for as long as it is held. */
export function Before({ w }: { w: Wish }) {
  const c = w.changes?.find((x) => x.sceneId === w.sceneId) ?? w.changes?.[0]
  const live = useRef(false)
  const stop = () => { if (live.current) { live.current = false; set({ before: null }) } }
  useEffect(() => stop, [])
  if (!c || c.from < 1) return null
  const start = () => { live.current = true; player.pause(); goToMoment(c.sceneId, c.sceneId === w.sceneId ? w.t : undefined); set({ before: { sceneId: c.sceneId, rev: c.from } }) }
  return <button type="button" className="text-btn" title="Hold to see the drawing from before" onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); start() }} onPointerUp={stop} onPointerCancel={stop} onBlur={stop} onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); e.stopPropagation(); start() } }} onKeyUp={stop}>Before</button>
}
/** What can be done with a note. The same in every mode. */
export function NoteActions({ w, onChange }: { w: Wish; onChange: () => void }) {
  const p = useProject()
  const busy = useStudio((s) => s.live!.busy)
  const act = (name: string, run: () => void, off = false, title?: string) => <button type="button" className="text-btn" disabled={off} title={title} onClick={run}>{name}</button>
  if (w.state === 'working') return null
  if (w.state === 'written') return <>{act('Change', onChange)}{act('Delete', () => dropWish(w.id))}</>
  if (w.state === 'waiting') return act('Take it back', () => void patchWish(w.id, {}))
  if (w.state === 'failed') return <>{act('Try again', () => void sendWishes([w.id]))}{act('Change', () => { void patchWish(w.id, {}); onChange() })}{act('Delete', () => dropWish(w.id))}</>
  const now = isShown(p, w)
  return <>
    <Before w={w} />
    {!!w.changes?.length && act(now ? 'Undo' : 'Put back', () => void swapWish(w, now), busy, now ? 'Bring the drawing from before back' : 'Use the new drawing after all')}
    {act('Ask again', () => { void patchWish(w.id, {}); onChange() }, false, 'Say it in other words, or send it once more')}
    {act('Clear', () => dropWish(w.id), false, 'Take this note off the list. The film stays as it is')}
  </>
}
const PICTURE = /\.(png|jpe?g|webp|gif)$/i
/** Pictures and texts that go to Claude with a note. */
export function NoteFiles({ w, button = true }: { w: Wish; button?: boolean }) {
  const p = useProject()
  const files = w.files ?? []
  const free = w.state === 'written'
  if (!files.length && !button) return null
  return <span className="note-files">
    {files.map((f) => { const name = f.split('/').pop()!; return <span key={f} className="note-file" title={name}>{PICTURE.test(f) ? <img src={reel(`p-${p.id}`, encodeURI(f))} alt={name} /> : <Icon name="note" size={14} />}{free && <IconButton icon="close" size={11} label={`Remove ${name}`} onClick={() => void patchWish(w.id, { files: files.filter((x) => x !== f) })} />}</span> })}
    {button && free && <IconButton icon="attach" size={16} label="Add pictures or a text" disabled={files.length >= 6} onClick={() => void attach(w)} />}
  </span>
}
export async function attach(w: Wish) {
  const got = await attempt('project.attach', { id: get().live!.project.id })
  if (got?.length) await patchWish(w.id, { files: [...new Set([...(w.files ?? []), ...got.map((x) => x.file)])].slice(0, 6) })
}
/** The words of a note. Enter keeps it, Shift and Enter begins a new line. It grows with what is written. */
export function NoteText({ w, placeholder = 'What should change?', label = 'What should change?', className = 'input', rows = 1, focus = true, onSize }: { w: Wish; placeholder?: string; label?: string; className?: string; rows?: number; focus?: boolean; onSize?: () => void }) {
  const [text, type] = useWords(w)
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => { const e = ref.current!; e.style.height = 'auto'; e.style.height = `${e.scrollHeight}px`; onSize?.() }, [text])
  useLayoutEffect(() => { if (focus) { const e = ref.current!; e.focus({ preventScroll: true }); e.setSelectionRange(e.value.length, e.value.length) } }, [])
  const keys = (e: KeyboardEvent) => { if ((e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); endWish(w.id) } }
  return <textarea ref={ref} className={className} rows={rows} maxLength={1000} aria-label={label} placeholder={placeholder} value={text} onChange={(e) => type(e.target.value)} onKeyDown={keys} />
}
/** Wishes that come up all the time, one press away. They are added to what is written. */
export function Quick({ w }: { w: Wish }) {
  const [text, type] = useWords(w)
  return <span className="chips" role="group" aria-label="Quick wishes">{QUICK.map((q) => <button key={q} type="button" onPointerDown={(e) => e.preventDefault()} onClick={() => type(withQuick(text, q))}>{q}</button>)}</span>
}
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
/** A small picture of the place a note is about. */
export function Crop({ w, size = 64, children }: { w: Wish; size?: number; children?: ReactNode }) {
  const p = useProject()
  const s = p.scenes.find((x) => x.id === w.sceneId)
  const box = w.spot ?? null
  const cover = Math.max(size / p.width, size / p.height) * (box ? clamp(0.62 / Math.max(box.w, box.h, 0.3), 1.05, 2.1) : 1)
  const W = p.width * cover
  const H = p.height * cover
  const cx = box ? box.x + box.w / 2 : 0.5
  const cy = box ? box.y + box.h / 2 : 0.42
  return (
    <span className="crop" style={{ width: size, height: size }}>
      {s?.rev ? <span className="crop-in" style={{ width: W, height: H, left: clamp(size / 2 - cx * W, size - W, 0), top: clamp(size / 2 - cy * H, size - H, 0) }}><Still src={stillUrl(p.id, s, w.t ?? 0)} />{box && box.w > 0 && <i style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }} />}</span> : <span className="crop-none"><Icon name={s ? 'note' : 'film'} size={20} /></span>}
      {children}
    </span>
  )
}
/** Hands everything over that is written, whichever mode it was written in. */
export function SendButton({ name, className = '' }: { name: (n: number) => string; className?: string }) {
  const list = useWishes()
  const n = list.filter(({ w }) => isOpen(w)).length
  const busy = useStudio((s) => s.live!.busy)
  const claude = useStudio((s) => s.claude)
  const send = () => { if (['missing', 'outdated', 'signed-out', 'error'].includes(claude.state)) { toast(claude.detail || 'Connect Claude Code first', 'error', { label: 'Open settings', run: () => goSettings('claude') }); return } void sendWishes() }
  return <Button kind="send" className={className} disabled={!n} title={!n ? 'Write a note first' : busy ? 'Claude is busy. They wait for their turn' : 'Ctrl+Enter'} onClick={send}>{name(n)}</Button>
}
/** Opens a note to be written again, where the mode on screen writes its notes. */
export function writeAgain(w: Wish) { if (w.sceneId) goToMoment(w.sceneId, w.t); set({ writing: w.id }) }
