import { useState } from 'react'
import { FORMATS, MAX_SECONDS, MIN_SECONDS } from '../../../shared/model'
import { STYLES, type VideoStyle } from '../../../shared/styles'
import { call } from '../lib/bridge'
import { calm } from '../lib/place'
import { blankDraft, get, goSettings, openProject, pickLook, set, setDraft, toast, useStudio, type Draft } from '../lib/store'
import { Button, Field, NumberField, Segments, Select, Switch } from '../ui/controls'
import { reel } from '../lib/host'

export const LENGTHS = [15, 30, 45, 60, 90]
export const lookUrl = (id: string, f: 'preview.webp' | 'preview.mp3' | 'poster.jpg' | 'thumb.jpg') => reel('media', `styles/${id}/${f}`)

export function useDrawFilm() {
  const [busy, setBusy] = useState(false)
  const draft = useStudio((s) => s.draft)
  const claude = useStudio((s) => s.claude)
  const enough = draft.story.trim().length >= 12
  const start = async () => {
    if (!enough || busy) return
    if (claude.state !== 'ready' && claude.state !== 'checking') { toast(claude.detail || 'Connect Claude Code first', 'error'); goSettings('claude'); return }
    setBusy(true)
    try {
      const { id } = await call('projects.create', get().draft)
      set({ draft: blankDraft(draft.style, get().settings) })
      await openProject(id)
    } catch (e) { toast((e as Error).message, 'error') }
    setBusy(false)
  }
  return { start, busy, enough }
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
  return (
    <div className="looks" role="radiogroup" aria-label="Look">
      {STYLES.map((s) => (
        <label key={s.id} className="look" data-on={s.id === style || undefined}>
          <input type="radio" name="look" checked={s.id === style} onChange={() => { pickLook(s.id); onPick?.(s) }} />
          <img src={lookUrl(s.id, 'thumb.jpg')} alt="" width={54} height={96} />
          <span>{s.name}</span>
        </label>
      ))}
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
export const SHAPE_NAMES: [Draft['aspect'], string][] = [['9:16', 'Tall, 9:16'], ['4:5', 'Portrait, 4:5'], ['1:1', 'Square, 1:1'], ['16:9', 'Wide, 16:9']]
export const CAPTION_NAMES: [Draft['captions'], string][] = [['auto', 'Where they help'], ['off', 'None'], ['plain', 'Plain'], ['strip', 'On a strip'], ['words', 'Word by word'], ['spoken', 'Big, spoken word lit']]
export const PACES: { value: Draft['pacing']; label: string }[] = [{ value: 'calm', label: 'Calm' }, { value: 'balanced', label: 'Balanced' }, { value: 'quick', label: 'Quick' }]
export const options = (l: [string, string][]) => l.map(([v, n]) => <option key={v} value={v}>{n}</option>)
export function MoreSettings() {
  const d = useStudio((s) => s.draft)
  const voice = useStudio((s) => !!s.settings?.voiceCommand)
  return (
    <div className="more-grid">
      <Field label="Title" hint="Left empty, Claude suggests one"><input className="input" value={d.title} maxLength={100} onChange={(e) => setDraft({ title: e.target.value })} /></Field>
      <Field label="What should people take away?"><input className="input" value={d.message} maxLength={400} onChange={(e) => setDraft({ message: e.target.value })} /></Field>
      <Field label="Kind of story"><Select label="Kind of story" value={d.format ?? ''} onChange={(v) => setDraft({ format: (v || null) as never })}><option value="">Let Claude decide</option>{FORMATS.map((f) => <option key={f} value={f}>{f[0].toUpperCase() + f.slice(1)}</option>)}</Select></Field>
      <Field label="Shape"><Select label="Shape" value={d.aspect} onChange={(v) => setDraft({ aspect: v as never })}>{options(SHAPE_NAMES)}</Select></Field>
      <Field label="Pacing"><Segments label="Pacing" value={d.pacing} onChange={(pacing) => setDraft({ pacing })} options={PACES} /></Field>
      <Field label="Captions"><Select label="Captions" value={d.captions} onChange={(v) => setDraft({ captions: v as never })}>{options(CAPTION_NAMES)}</Select></Field>
      <Field label="Language on screen"><input className="input" value={d.language} maxLength={60} onChange={(e) => setDraft({ language: e.target.value })} /></Field>
      <Field label="Colours" hint="For example: mostly grey, one warm yellow"><input className="input" value={d.colors} maxLength={200} onChange={(e) => setDraft({ colors: e.target.value })} /></Field>
      <Field label="Music"><Select label="Music" value={['auto', 'off'].includes(d.music) ? d.music : 'ask'} onChange={(v) => setDraft({ music: v === 'ask' ? 'something ' : v })}><option value="auto">Let Claude choose</option><option value="off">None</option><option value="ask">Describe it</option></Select>
        {!['auto', 'off'].includes(d.music) && <input className="input" aria-label="Describe the music" value={d.music} maxLength={120} onChange={(e) => setDraft({ music: e.target.value || ' ' })} />}</Field>
      <div className="field switches">
        <Switch on={d.sfx} onChange={(sfx) => setDraft({ sfx })}>Sound effects</Switch>
        <Switch on={d.narration} onChange={(narration) => setDraft({ narration })} hint={d.narration && !voice ? 'No voice is set up, so the words will appear as captions' : undefined}>Narration</Switch>
      </div>
    </div>
  )
}
export const DrawButton = ({ enough, busy }: ReturnType<typeof useDrawFilm>) => <Button kind="main" className="btn-big" type="submit" busy={busy} disabled={!enough}>{busy ? 'Opening the project' : 'Create film'}</Button>
