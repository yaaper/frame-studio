import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Idea, LibraryItem } from '../../../shared/api'
import { FORMATS, MAX_SECONDS, MIN_SECONDS } from '../../../shared/model'
import { FAMILIES, findLooks, STYLES, type VideoStyle } from '../../../shared/styles'
import { attempt, call } from '../lib/bridge'
import { calm } from '../lib/place'
import { blankDraft, get, goSettings, openProject, pickLook, set, setDraft, setWeb, toast, useStudio, type Draft } from '../lib/store'
import { begin, lockedOf, scriptOf, type Checked } from '../lib/study'
import { Button, Field, NumberField, Segments, Select, Switch } from '../ui/controls'
import { reel } from '../lib/host'

export const LENGTHS = [15, 30, 45, 60, 90]
export const lookUrl = (id: string, f: 'preview.webp' | 'preview.mp3' | 'poster.jpg' | 'thumb.jpg') => reel('media', `styles/${id}/${f}`)

export function useDrawFilm() {
  const [busy, setBusy] = useState(false)
  const draft = useStudio((s) => s.draft)
  const claude = useStudio((s) => s.claude)
  const enough = draft.story.trim().length >= 12
  /** With a checked script, that one is locked and made. Without one, the story as it stands. */
  const start = async (locked?: Checked) => {
    if (!enough || busy) return
    if (claude.state !== 'ready' && claude.state !== 'checking') { toast(claude.detail || 'Connect Claude Code first', 'error'); goSettings('claude'); return }
    setBusy(true)
    try {
      const now = get().draft
      const { id } = await call('projects.create', locked ? { ...now, story: scriptOf(locked).trim(), locked: lockedOf(locked) } : now)
      set({ draft: blankDraft(draft.style, get().settings), study: null })
      await openProject(id)
    } catch (e) { toast((e as Error).message, 'error') }
    setBusy(false)
  }
  return { start, busy, enough }
}
/** Has Claude read the story before anything is made of it. It goes on while the person looks at other pages. */
let halted = false
export function useCheck() {
  const words = useStudio((s) => s.studying)
  const start = async (story = get().draft.story) => {
    if (get().studying != null || story.trim().length < 12) return
    halted = false
    set({ studying: 'Getting ready' })
    if (get().claude.state === 'checking') { const c = await attempt('claude.check'); if (c) set({ claude: c }) }
    const { claude, draft, web } = get()
    if (claude.state !== 'ready') { set({ studying: null }); toast(claude.detail || 'Connect Claude Code first', 'error'); goSettings('claude'); return }
    const data = halted ? null : await attempt('claude.study', { brief: { ...draft, story }, web })
    set({ studying: null })
    if (!data || halted) return
    set({ study: begin(get().draft.story, data) })
    if (get().page !== 'new') toast('Your script has been checked', 'info', { label: 'Look at it', run: () => set({ page: 'new' }) })
  }
  // The check may only be on its way when somebody stops it, so it is told until it has heard.
  const stop = async () => {
    halted = true
    set({ studying: 'Stopping' })
    while (get().studying != null) { await attempt('claude.unstudy'); await new Promise((r) => setTimeout(r, 300)) }
  }
  return { start, stop: () => void stop(), busy: words != null, words }
}
/** Stories to choose from, for a day without one. What is typed already gives them a direction. */
export function Ideas({ children }: { children?: ReactNode }) {
  const [list, setList] = useState<Idea[]>([])
  const [busy, setBusy] = useState(false)
  const think = async () => {
    setBusy(true)
    // Right after the start of the app Claude is still being looked for. That is worth a moment of waiting.
    if (get().claude.state === 'checking') { const c = await attempt('claude.check'); if (c) set({ claude: c }) }
    const { claude, draft: { style, seconds, story } } = get()
    if (claude.state !== 'ready') { setBusy(false); toast(claude.detail || 'Connect Claude Code first', 'error'); goSettings('claude'); return }
    const got = await attempt('claude.ideas', { style, seconds, wish: list.some((i) => i.story === story) ? '' : story })
    setBusy(false)
    if (got?.length) setList(got)
  }
  return (
    <div className="ideas">
      <div className="ideas-head"><Button kind="quiet" busy={busy} onClick={() => void think()}>{busy ? 'Thinking of stories' : list.length ? 'Other ideas' : 'Give me ideas'}</Button>{busy ? <span className="quiet">About a minute</span> : children}</div>
      {list.length > 0 && <ul aria-label="Ideas">{list.map((i) => <li key={i.title}><button type="button" onClick={() => setDraft({ story: i.story })}><strong>{i.title}</strong><span>{i.hook}</span></button></li>)}</ul>}
    </div>
  )
}
export function LengthPicker() {
  const seconds = useStudio((s) => s.draft.seconds)
  const [other, setCustom] = useState(false)
  const custom = other || !LENGTHS.includes(seconds)
  return (
    <div className="lengths">
      <Segments label="Length" value={custom ? -1 : seconds} onChange={(v) => { if (v === -1) setCustom(true); else { setCustom(false); setDraft({ seconds: v }) } }} options={[...LENGTHS.map((l) => ({ value: l, label: `${l} s` })), { value: -1, label: 'Other' }]} />
      {custom && <NumberField label="Seconds" value={seconds} min={MIN_SECONDS} max={MAX_SECONDS} onChange={(v) => setDraft({ seconds: v })} onDone={(v) => setDraft({ seconds: v })} />}
    </div>
  )
}
export function LookPicker({ onPick }: { onPick?: (s: VideoStyle) => void }) {
  const style = useStudio((s) => s.draft.style)
  const [family, setFamily] = useState('')
  const box = useRef<HTMLDivElement>(null)
  // The one that is chosen may be further down in the list. Only the list moves, never the page.
  useEffect(() => { const b = box.current; const on = b?.querySelector<HTMLElement>('[data-on]'); if (b && on) b.scrollTop = on.offsetTop - b.offsetTop - 4 }, [family])
  return (
    <div className="field">
      <div className="look-line"><span className="field-name">Look</span><Select label="Kind of look" value={family} onChange={setFamily}><option value="">All kinds ({STYLES.length})</option>{FAMILIES.map((f) => <option key={f} value={f}>{f}</option>)}</Select></div>
    <div className="looks" role="radiogroup" aria-label="Look" ref={box}>
      {findLooks('', family).map((s) => (
        <label key={s.id} className="look" data-on={s.id === style || undefined}>
          <input type="radio" name="look" checked={s.id === style} onChange={() => { pickLook(s.id); onPick?.(s) }} />
          <img src={lookUrl(s.id, 'thumb.jpg')} alt="" width={54} height={96} />
          <span>{s.name}</span>
        </label>
      ))}
    </div>
    </div>
  )
}
/** A look's example. It is a picture that moves, not a video, so a page full of them needs no player and stays light. */
export function Example({ id, name, moving, round = 0, onClick }: { id: string; name: string; moving: boolean; round?: number; onClick?: () => void }) {
  const still = lookUrl(id, 'poster.jpg')
  return <img key={`${id}${moving ? round : ''}`} src={moving ? `${lookUrl(id, 'preview.webp')}${round ? `?round=${round}` : ''}` : still} style={{ backgroundImage: `url("${still}")`, backgroundSize: 'cover' }} alt={`Example of ${name}`} draggable={false} onClick={onClick} />
}
/** The chosen look, moving, so the choice is made by eye. */
export const LookVideo = ({ id, name }: { id: string; name: string }) => (
  <figure className="look-video"><span className="cel"><Example id={id} name={name} moving={!calm()} /></span><figcaption>{name}</figcaption></figure>
)
export const SHAPES: { value: Draft['aspect']; label: ReactNode; title: string }[] = [['9:16', 'Tall'], ['4:5', 'Portrait'], ['1:1', 'Square'], ['16:9', 'Wide']].map(([value, name]) => ({ value: value as Draft['aspect'], title: `${name}, ${value}`, label: <><i className="shape" style={{ aspectRatio: value.replace(':', ' / ') }} />{name}</> }))
export const SHAPE_NAMES: [Draft['aspect'], string][] = [['9:16', 'Tall, 9:16'], ['4:5', 'Portrait, 4:5'], ['1:1', 'Square, 1:1'], ['16:9', 'Wide, 16:9']]
export const CAPTION_NAMES: [Draft['captions'], string][] = [['auto', 'Where they help'], ['off', 'None'], ['plain', 'Plain'], ['strip', 'On a strip'], ['words', 'Word by word'], ['spoken', 'Big, spoken word lit'], ['paper', 'On paper slips, word by word']]
export const PACES: { value: Draft['pacing']; label: string }[] = [{ value: 'calm', label: 'Calm' }, { value: 'balanced', label: 'Balanced' }, { value: 'quick', label: 'Quick' }]
export const options = (l: [string, string][]) => l.map(([v, n]) => <option key={v} value={v}>{n}</option>)
/** Music is written for each film, unless the person brings a track of their own. */
function MusicChoice() {
  const music = useStudio((s) => s.draft.music)
  const [own, setOwn] = useState<LibraryItem[]>([])
  const load = () => attempt('library.list').then((l) => { const mine = (l ?? []).filter((i) => i.kind === 'music' && !i.builtIn); setOwn(mine); return mine })
  useEffect(() => void load(), [])
  const set = (v: string) => setDraft({ music: v })
  const bring = async () => { const had = new Set(own.map((i) => i.id)); const r = await attempt('library.import', { kind: 'music' }); if (r?.added) { const fresh = (await load()).find((i) => !had.has(i.id)); if (fresh) set(`item:${fresh.id}`) } }
  const kind = ['auto', 'off'].includes(music) || music.startsWith('item:') ? music : 'ask'
  return <Field label="Music" hint={kind.startsWith('item:') ? 'Your track, made softer while the voice speaks' : kind === 'auto' ? 'Written for this film, on its cuts and words' : undefined}>
    <Select label="Music" value={kind} onChange={(v) => (v === 'bring' ? void bring() : set(v === 'ask' ? 'something ' : v))}><option value="auto">Written for the film</option><option value="ask">Written, and I describe it</option>{own.map((i) => <option key={i.id} value={`item:${i.id}`}>Mine: {i.name}</option>)}<option value="bring">Bring my own track…</option><option value="off">None</option></Select>
    {kind === 'ask' && <input className="input" aria-label="Describe the music" value={music} maxLength={120} onChange={(e) => set(e.target.value || ' ')} />}
  </Field>
}
export function MoreSettings() {
  const d = useStudio((s) => s.draft)
  const web = useStudio((s) => s.web)
  const voice = useStudio((s) => !!s.settings?.voiceCommand)
  const pictures = useStudio((s) => !!s.settings?.pictureCommand)
  return (
    <div className="more-grid">
      <Field label="Title" hint="Left empty, Claude suggests one"><input className="input" value={d.title} maxLength={100} onChange={(e) => setDraft({ title: e.target.value })} /></Field>
      <Field label="What should people take away?"><input className="input" value={d.message} maxLength={400} onChange={(e) => setDraft({ message: e.target.value })} /></Field>
      <Field label="Kind of story"><Select label="Kind of story" value={d.format ?? ''} onChange={(v) => setDraft({ format: (v || null) as never })}><option value="">Let Claude decide</option>{FORMATS.map((f) => <option key={f} value={f}>{f[0].toUpperCase() + f.slice(1)}</option>)}</Select></Field>
      <Field group label="Pacing"><Segments label="Pacing" value={d.pacing} onChange={(pacing) => setDraft({ pacing })} options={PACES} /></Field>
      <Field label="Captions"><Select label="Captions" value={d.captions} onChange={(v) => setDraft({ captions: v as never })}>{options(CAPTION_NAMES)}</Select></Field>
      <Field label="Language on screen"><input className="input" value={d.language} maxLength={60} onChange={(e) => setDraft({ language: e.target.value })} /></Field>
      <Field label="Colours" hint="For example: mostly grey, one warm yellow"><input className="input" value={d.colors} maxLength={200} onChange={(e) => setDraft({ colors: e.target.value })} /></Field>
      <MusicChoice />
      <div className="field switches">
        <Switch on={d.sfx} onChange={(sfx) => setDraft({ sfx })}>Sound effects</Switch>
        <Switch on={d.narration} onChange={(narration) => setDraft({ narration })} hint={d.narration && !voice ? 'No voice is set up, so the words will appear as captions' : undefined}>Narration</Switch>
        <Switch on={web} onChange={setWeb} hint={web ? 'During the check, Claude looks up facts and what people search for. Its searches come from your story' : 'The check works without it, but facts stay unchecked'}>Research on the web</Switch>
        <Switch on={!!d.approve} onChange={(approve) => setDraft({ approve })} hint="For a short idea. A finished script is kept word for word and drawn at once">Show me the plan first</Switch>
        <Switch on={!!d.pictures} onChange={(on) => setDraft({ pictures: on })} hint={!d.pictures ? undefined : pictures ? 'Drawn first, for Claude to look at. The film itself stays code' : 'No picture program is set up yet. Add one in Settings'}>Reference pictures</Switch>
      </div>
    </div>
  )
}
export const DrawButton = ({ enough, busy, start }: ReturnType<typeof useDrawFilm>) => <Button className="btn-big" busy={busy} disabled={!enough} onClick={() => void start()}>{busy ? 'Opening the film' : 'Create film'}</Button>
