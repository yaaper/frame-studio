import { useState, type ReactNode } from 'react'
import { ALIGNS, CAPTION_LOOKS, defaultProps, EASES, ENTRANCES, TRANSITIONS, type AudioClip, type Caption, type ElementMeta, type Layer, type Scene } from '../../../shared/model'
import { FONT_FILES } from '../../../shared/styles'
import type { OverridePatch } from '../../../shared/ops'
import { absStart, anchor, clock, pace, shown, totalDuration } from '../../../shared/timing'
import { redrawScene, trimScene, updateAudioClip, updateCaption, updateElementProperty, updateScene, updateSceneDuration } from '../lib/actions'
import { attempt } from '../lib/bridge'
import { player, usePlayer } from '../lib/player'
import { edit, set, useProject, useStudio } from '../lib/store'
import { Button, ColorField, Field, IconButton, NumberField, Section, Segments, Select, Slider, Switch, TextField } from '../ui/controls'
import { StateWord } from '../ui/frame'
import { Icon } from '../ui/icons'
import { askScene } from '../film/sceneMenu'
import { wordsOf } from '../lib/words'
import { Ask, Notes } from './Ask'

const pct = (v: number) => `${Math.round(v * 100)}%`
const sec = (v: number) => `${v.toFixed(1)} s`
const none = () => {}
const ENTER = { fade: 'Fade in', rise: 'Rise', pop: 'Pop', wipe: 'Wipe' } as const
const EASE: Record<(typeof EASES)[number], string> = { smooth: 'Smooth stop', soft: 'Soft start and stop', even: 'Even', spring: 'Overshoot' }
const FROM = { fade: { label: 'From opacity', min: 0, max: 1, step: 0.05, digits: 2, rest: 0 }, rise: { label: 'From below', min: -3000, max: 3000, step: 5, digits: 0, rest: 90 }, pop: { label: 'From size', min: 0, max: 3, step: 0.05, digits: 2, rest: 0 } } as const
const CUT: Record<(typeof TRANSITIONS)[number], string> = { cut: 'Straight cut', crossfade: 'Crossfade', dip: 'Through black', blur: 'Out of focus', 'wipe-left': 'Wipe from the right', 'wipe-up': 'Wipe upward', iris: 'Circle opens', push: 'Push' }
const LOOK: Record<(typeof CAPTION_LOOKS)[number], string> = { plain: 'Plain', strip: 'On a strip', words: 'Word by word', spoken: 'Outlined, spoken word lit', paper: 'Paper slips' }
const FontPick = ({ value, onChange, empty, disabled }: { value: string; onChange: (v: string) => void; empty?: string; disabled?: boolean }) => <Select label="Font" value={value} disabled={disabled} onChange={onChange}>{empty && <option value="">{empty}</option>}{Object.keys(FONT_FILES).map((f) => <option key={f} value={f}>{f.replace('Reel ', '')}</option>)}</Select>
const WeightPick = ({ value, onChange, empty, disabled }: { value: string; onChange: (v: string) => void; empty?: string; disabled?: boolean }) => <Select label="Weight" value={value} disabled={disabled} onChange={onChange}>{empty && <option value="">{empty}</option>}{[[400, 'Regular'], [500, 'Medium'], [600, 'Semibold'], [700, 'Bold'], [800, 'Extra bold']].map(([w, n]) => <option key={w} value={w}>{n}</option>)}</Select>
const AlignPick = ({ value, onChange, disabled }: { value: string; onChange: (v: never) => void; disabled?: boolean }) => <Segments label="Alignment" value={value} disabled={disabled} onChange={(v) => onChange(v as never)} options={ALIGNS.map((a) => ({ value: a as string, label: a[0].toUpperCase() + a.slice(1) }))} />
const Head = ({ kind, name, children }: { kind: string; name: ReactNode; children?: ReactNode }) => <header className="ins-head"><small>{kind}</small><h2>{name}</h2>{children}</header>
const Locked = ({ onOpen }: { onOpen: () => void }) => <p className="notice"><Icon name="lock" size={15} /><span>Locked. Unlock it to change it by hand.</span><button type="button" className="text-btn" onClick={onOpen}>Unlock</button></p>

function Look({ s, e, off }: { s: Scene; e: ElementMeta; off: boolean }) {
  const o = s.overrides[e.id] ?? {}
  const can = new Set(e.props ?? defaultProps(e.type))
  const line = usePlayer((x) => x.boxes.find((b) => b.id === e.id)?.line)
  const live = (patch: OverridePatch) => updateElementProperty(s.id, e.id, patch, { done: false })
  const done = (patch: OverridePatch, reload = false) => updateElementProperty(s.id, e.id, patch, { reload })
  const range = (k: 'brightness' | 'contrast' | 'saturation', label: string) => <Slider key={k} label={label} value={o[k] ?? 1} min={0} max={2} step={0.01} show={pct} disabled={off} onChange={(v) => live({ [k]: v })} onDone={(v) => done({ [k]: v })} />
  return <>
    {can.has('color') && <ColorField label="Fill" value={o.color} disabled={off} onLive={(color) => live({ color })} onDone={(color) => done({ color })} onClear={() => done({ color: null }, true)} />}
    {can.has('stroke') && (line || o.stroke) && <ColorField label="Stroke" value={o.stroke} disabled={off} onLive={(stroke) => live({ stroke })} onDone={(stroke) => done({ stroke })} onClear={() => done({ stroke: null }, true)} />}
    {can.has('filter') && <>{range('brightness', 'Brightness')}{range('contrast', 'Contrast')}{range('saturation', 'Saturation')}
      <ColorField label="Tint" empty="None" value={o.tint} disabled={off} onLive={(tint) => live({ tint, tintAmount: o.tintAmount ?? 0.4 })} onDone={(tint) => done({ tint, tintAmount: o.tintAmount ?? 0.4 })} onClear={() => done({ tint: null, tintAmount: null }, true)} />
      {o.tint && <Slider label="Tint strength" value={o.tintAmount ?? 0.4} min={0} max={1} step={0.01} show={pct} disabled={off} onChange={(tintAmount) => live({ tintAmount })} onDone={(tintAmount) => done({ tintAmount })} />}</>}
    {can.has('visibility') && <Switch on={!o.hidden} onChange={(v) => done({ hidden: v ? null : true })}>Visible</Switch>}
  </>
}
function ElementForm({ s, e, busy }: { s: Scene; e: ElementMeta; busy: boolean }) {
  const o = s.overrides[e.id] ?? {}
  const m = s.marks[e.id] ?? {}
  const off = busy || !!m.locked
  const can = new Set(e.props ?? defaultProps(e.type))
  const drawnText = usePlayer((x) => x.boxes.find((b) => b.id === e.id)?.text ?? '')
  const live = (patch: OverridePatch) => updateElementProperty(s.id, e.id, patch, { done: false })
  const done = (patch: OverridePatch, reload = false) => updateElementProperty(s.id, e.id, patch, { reload })
  const from = o.enter && o.enter !== 'wipe' ? FROM[o.enter] : null
  return <>
    <Head kind={`${e.type === 'text' ? 'Text' : 'Layer'} in ${s.name}`} name={m.name ?? e.name} />
    <Ask />
    {m.locked && <Locked onOpen={() => void edit({ type: 'scene.mark', id: s.id, element: e.id, patch: { locked: false } }, { live: true })} />}
    {can.has('text') && <Section name="Text">
      <TextField multiline rows={2} className="input words" value={o.text ?? drawnText} aria-label="Words" maxLength={400} disabled={off} onSave={(text) => done({ text }, true)} />
      {can.has('font') && <div className="pair"><FontPick empty="As drawn" value={o.font ?? ''} disabled={off} onChange={(font) => done({ font: font || null }, true)} /><WeightPick empty="As drawn" value={o.weight ? String(o.weight) : ''} disabled={off} onChange={(v) => done({ weight: v ? Number(v) : null }, true)} /></div>}
      {can.has('fontSize') && <NumberField label="Size" unit={o.fontSize ? 'px' : 'as drawn'} value={o.fontSize ?? 0} min={0} max={900} disabled={off} onChange={(v) => live({ fontSize: v >= 6 ? v : null })} onDone={(v) => done({ fontSize: v >= 6 ? v : null })} />}
    </Section>}
    {(can.has('position') || can.has('scale') || can.has('rotation') || can.has('opacity')) && <Section name="Transform">
      {can.has('position') && <div className="pair"><NumberField label="X" value={o.x ?? 0} min={-4000} max={4000} disabled={off} onChange={(x) => live({ x })} onDone={(x) => done({ x })} /><NumberField label="Y" value={o.y ?? 0} min={-4000} max={4000} disabled={off} onChange={(y) => live({ y })} onDone={(y) => done({ y })} /></div>}
      <div className="pair">{can.has('scale') && <NumberField label="Scale" unit="%" value={Math.round((o.scale ?? 1) * 100)} min={5} max={1000} disabled={off} onChange={(v) => live({ scale: v / 100 })} onDone={(v) => done({ scale: v / 100 })} />}{can.has('rotation') && <NumberField label="Rotation" unit="°" value={o.rotation ?? 0} min={-720} max={720} disabled={off} onChange={(rotation) => live({ rotation })} onDone={(rotation) => done({ rotation })} />}</div>
      {can.has('opacity') && <Slider label="Opacity" value={o.opacity ?? 1} min={0} max={1} step={0.01} show={pct} disabled={off} onChange={(opacity) => live({ opacity })} onDone={(opacity) => done({ opacity })} />}
    </Section>}
    <Section name="Appearance"><Look s={s} e={e} off={off} /></Section>
    {can.has('entrance') && <Section name="Motion">
      <Select label="Entrance" value={o.enter ?? ''} disabled={off} onChange={(v) => done(v ? { enter: v as never, enterAt: o.enterAt ?? 0.2, enterDur: o.enterDur ?? 0.6, enterFrom: null } : { enter: null, enterAt: null, enterDur: null, enterEase: null, enterFrom: null }, true)}><option value="">As drawn</option>{ENTRANCES.map((x) => <option key={x} value={x}>{ENTER[x]}</option>)}</Select>
      {o.enter && <><div className="pair"><NumberField label="Delay" unit="s" value={o.enterAt ?? 0} min={0} max={s.duration} step={0.1} digits={1} disabled={off} onChange={none} onDone={(enterAt) => done({ enterAt }, true)} /><NumberField label="Duration" unit="s" value={o.enterDur ?? 0.6} min={0.1} max={10} step={0.1} digits={1} disabled={off} onChange={none} onDone={(enterDur) => done({ enterDur }, true)} /></div>
        <Select label="Easing" value={o.enterEase ?? 'smooth'} disabled={off} onChange={(v) => done({ enterEase: v as never }, true)}>{EASES.map((x) => <option key={x} value={x}>{EASE[x]}</option>)}</Select>
        {from && <NumberField label={from.label} value={o.enterFrom ?? from.rest} min={from.min} max={from.max} step={from.step} digits={from.digits} disabled={off} onChange={none} onDone={(enterFrom) => done({ enterFrom }, true)} />}</>}
    </Section>}
    {s.overrides[e.id] && <div className="ins-foot"><Button kind="quiet" icon="undo" disabled={off} onClick={() => void edit({ type: 'scene.override', id: s.id, element: e.id, patch: null })}>Reset to how it was drawn</Button></div>}
  </>
}
function SceneForm({ s, busy }: { s: Scene; busy: boolean }) {
  const p = useProject()
  const first = p.scenes[0]?.id === s.id
  const script = wordsOf(p, s)
  // What of the drawing is seen, and how much of it is skipped, in seconds of the film.
  const whole = shown(s)
  const skipped = whole.from / Math.max(0.01, pace(s))
  const backs = s.elements.filter((e) => e.type === 'background')
  return <>
    <Head kind={`Scene ${p.scenes.indexOf(s) + 1}`} name={<TextField value={s.name} aria-label="Scene name" maxLength={80} className="input ghost" disabled={busy} onSave={(name) => name.trim() && updateScene(s.id, { name: name.trim() })} />}>{s.state !== 'ready' && <StateWord state={s.state} />}</Head>
    <Ask />
    <Notes sceneId={s.id} />
    {s.problems.length > 0 && <p className="notice" data-tone="warn"><Icon name="flag" size={15} /><span>{s.problems[0]}{s.problems.length > 1 && ` (and ${s.problems.length - 1} more)`}</span></p>}
    <Section name="Time">
      <NumberField label="Duration" unit="s" value={s.duration} min={0.5} max={120} step={0.1} digits={2} disabled={busy} onChange={none} onDone={(v) => updateSceneDuration(s.id, v)} />
      {s.rev > 0 && <NumberField label="Skip from its beginning" unit="s" value={skipped} min={0} max={Math.max(0, skipped + s.duration - 0.5)} step={0.1} digits={2} disabled={busy} onChange={none} onDone={(v) => trimScene(s.id, v - skipped)} />}
      {Math.abs(s.duration - (whole.to - whole.from)) > 0.02 && <Field group label={`Drawn for ${sec(whole.to - whole.from)}`}><Segments label="How the drawing fits its new length" disabled={busy} value={s.fit} onChange={(fit) => updateScene(s.id, { fit })} options={[{ value: 'stretch', label: s.duration > whole.to - whole.from ? 'Slow down' : 'Speed up' }, { value: 'hold', label: s.duration > whole.to - whole.from ? 'Hold the end' : 'Cut the end' }]} /></Field>}
    </Section>
    <Section name="Words">
      {script.words.length ? <p className="ins-words">{script.words.map((w) => w.text).join(' ')}</p> : <p className="quiet">Nobody speaks here.</p>}
      <Button icon="voice" disabled={busy || !script.own} title={script.own ? undefined : 'One recording speaks over several scenes, so its words cannot be changed for a single scene'} onClick={() => askScene({ kind: 'say', id: s.id })}>Change what is said</Button>
    </Section>
    <Section name="Transition">
      <Select label="Transition" value={s.transition.type} disabled={busy || first} onChange={(type) => updateScene(s.id, { transition: { ...s.transition, type: type as never } })}>{TRANSITIONS.map((t) => <option key={t} value={t}>{CUT[t]}</option>)}</Select>
      {first ? <p className="quiet">The first scene starts straight away.</p> : s.transition.type !== 'cut' && <Slider label="Duration" value={s.transition.duration} min={0.1} max={2} step={0.1} show={sec} disabled={busy} onChange={none} onDone={(duration) => updateScene(s.id, { transition: { ...s.transition, duration } })} />}
    </Section>
    {backs.map((e) => <Section key={e.id} id="Background" name={backs.length > 1 ? `Background, ${e.name}` : 'Background'}><Look s={s} e={e} off={busy || !!s.marks[e.id]?.locked} /></Section>)}
    <Section name="Description"><TextField multiline rows={4} value={s.description} aria-label="What happens in this scene" maxLength={1200} disabled={busy} onSave={(description) => updateScene(s.id, { description })} /><p className="quiet">Drawing the scene again starts from this text.</p></Section>
    <div className="ins-foot"><Button icon="redraw" disabled={busy} onClick={() => redrawScene(s.id)}>{s.rev ? 'Draw the scene again' : 'Draw this scene'}</Button><Button icon="history" disabled={s.rev < 2} onClick={() => askScene({ kind: 'versions', id: s.id })}>Earlier versions</Button></div>
  </>
}
function LayerForm({ l, busy }: { l: Layer; busy: boolean }) {
  const p = useProject()
  const off = busy || l.locked
  const patch = (x: Partial<Layer>, live = false) => void edit({ type: 'layer.patch', id: l.id, patch: x }, { live, merge: `${l.id}.${Object.keys(x).join()}` })
  const css = (k: string, v: string) => player.layer(l.id, { [k]: v })
  return <>
    <Head kind={l.kind === 'text' ? 'Title over the film' : 'Picture over the film'} name={l.name} />
    {l.locked && <Locked onOpen={() => patch({ locked: false }, true)} />}
    {l.kind === 'text' && <Section name="Text">
      <TextField multiline rows={2} className="input words" value={l.text} aria-label="Words" maxLength={400} disabled={off} onSave={(text) => patch({ text, name: text.trim().slice(0, 40) || 'Title' })} />
      <div className="pair"><FontPick value={l.font} disabled={off} onChange={(font) => patch({ font })} /><WeightPick value={String(l.weight)} disabled={off} onChange={(v) => patch({ weight: Number(v) })} /></div>
      <NumberField label="Size" unit="px" value={l.fontSize} min={6} max={600} disabled={off} onChange={(v) => css('fontSize', `${v}px`)} onDone={(fontSize) => patch({ fontSize })} />
      <AlignPick value={l.align} disabled={off} onChange={(align) => patch({ align })} />
    </Section>}
    <Section name="Transform">
      <div className="pair"><NumberField label="X" value={l.x} min={-4000} max={4000} disabled={off} onChange={(v) => css('left', `${v}px`)} onDone={(x) => { css('left', `${x}px`); patch({ x }, true) }} /><NumberField label="Y" value={l.y} min={-4000} max={4000} disabled={off} onChange={(v) => css('top', `${v}px`)} onDone={(y) => { css('top', `${y}px`); patch({ y }, true) }} /></div>
      <div className="pair"><NumberField label="Width" value={l.width} min={10} max={4000} disabled={off} onChange={(v) => css('width', `${v}px`)} onDone={(width) => patch({ width })} /><NumberField label="Rotation" unit="°" value={l.rotation} min={-720} max={720} disabled={off} onChange={(v) => css('transform', `translate(-50%,-50%) rotate(${v}deg)`)} onDone={(rotation) => patch({ rotation })} /></div>
      <Slider label="Opacity" value={l.opacity} min={0} max={1} step={0.01} show={pct} disabled={off} onChange={(v) => css('opacity', String(v))} onDone={(opacity) => patch({ opacity }, true)} />
    </Section>
    <Section name="Appearance">
      {l.kind === 'text' && <><ColorField label="Fill" value={l.color} disabled={off} onLive={(c) => css('color', c)} onDone={(color) => patch({ color })} />
        <ColorField label="Stroke" empty="None" value={l.stroke} disabled={off} onDone={(stroke) => patch({ stroke })} onClear={() => patch({ stroke: null })} />{l.stroke && <Slider label="Stroke width" value={l.strokeWidth} min={1} max={40} step={1} show={(v) => `${v} px`} disabled={off} onChange={none} onDone={(strokeWidth) => patch({ strokeWidth })} />}
        <ColorField label="Background" empty="None" value={l.background} disabled={off} onDone={(background) => patch({ background })} onClear={() => patch({ background: null })} /></>}
      <Switch on={!l.hidden} disabled={busy} onChange={(v) => patch({ hidden: !v })}>Visible</Switch>
    </Section>
    <Section name="Motion"><Select label="Entrance" value={l.enter} disabled={off} onChange={(enter) => patch({ enter: enter as never })}><option value="none">Appears at once</option>{ENTRANCES.map((x) => <option key={x} value={x}>{ENTER[x]}</option>)}</Select></Section>
    <Section name="Time"><div className="pair"><NumberField label="Start" unit="s" value={l.start} min={0} max={totalDuration(p)} step={0.1} digits={1} disabled={off} onChange={none} onDone={(start) => patch({ start })} /><NumberField label="Duration" unit="s" value={l.duration} min={0.1} max={600} step={0.1} digits={1} disabled={off} onChange={none} onDone={(duration) => patch({ duration })} /></div></Section>
    <div className="ins-foot"><Button kind="danger" icon="trash" disabled={off} onClick={() => void edit({ type: 'layer.delete', id: l.id })}>Delete</Button></div>
  </>
}
function AudioForm({ a, busy }: { a: AudioClip; busy: boolean }) {
  const p = useProject()
  const [work, setWork] = useState(false)
  const patch = (x: Partial<AudioClip>) => updateAudioClip(a.id, x)
  const follows = p.scenes.find((s) => s.id === a.sceneId)
  const half = Math.min(8, Math.max(0.1, +(a.duration / 2).toFixed(1)))
  const treat = async (x: { speed?: number; level?: boolean; clean?: boolean }) => { setWork(true); await attempt('audio.treat', { id: p.id, clip: a.id, patch: x }); setWork(false) }
  return <>
    <Head kind={{ narration: 'Narration', music: 'Music', sfx: 'Sound effect' }[a.kind]} name={a.name}><span className="quiet file-name" title={a.raw ?? a.file}>{(a.raw ?? a.file).split('/').pop()}, {clock(a.source)}</span></Head>
    <Ask clip={a} />
    <Section name="Level">
      <Slider label="Volume" value={a.volume} min={0} max={1.5} step={0.01} show={pct} onChange={none} onDone={(volume) => patch({ volume })} />
      <Slider label="Fade in" value={a.fadeIn} min={0} max={half} step={0.1} show={sec} onChange={none} onDone={(fadeIn) => patch({ fadeIn })} /><Slider label="Fade out" value={a.fadeOut} min={0} max={half} step={0.1} show={sec} onChange={none} onDone={(fadeOut) => patch({ fadeOut })} />
      <Switch on={a.muted} onChange={(muted) => patch({ muted })}>Mute</Switch>
      {a.kind === 'music' && <Switch on={!!a.dip} onChange={(on) => patch({ dip: on ? 0.44 : 0 })} hint="Softer while someone speaks, back up in the pauses">Make room for the voice</Switch>}
    </Section>
    <Section name="Time">
      <div className="pair"><NumberField label="Start" unit="s" value={absStart(p, a)} min={0} max={totalDuration(p)} step={0.1} digits={2} onChange={none} onDone={(v) => patch(anchor(p, v, !!a.sceneId))} /><NumberField label="End" unit="s" value={absStart(p, a) + a.duration} min={absStart(p, a) + 0.05} max={absStart(p, a) + a.source - a.offset} step={0.1} digits={2} onChange={none} onDone={(v) => patch({ duration: Math.max(0.05, v - absStart(p, a)) })} /></div>
      <NumberField label="Skip from its beginning" unit="s" value={a.offset} min={0} max={Math.max(0, a.source - 0.1)} step={0.1} digits={2} onChange={none} onDone={(offset) => patch({ offset, duration: Math.min(a.duration, a.source - offset) })} />
      <Switch on={!!a.sceneId} onChange={(v) => patch(anchor(p, absStart(p, a), v))} hint={follows ? `Moves with “${follows.name}”` : 'Stays at its place in the film'}>Follow the scene</Switch>
    </Section>
    <Section name="Sound">
      <Slider label="Speed" value={a.speed} min={0.5} max={2} step={0.05} show={(v) => `${v.toFixed(2)}×`} disabled={work || busy} onChange={none} onDone={(speed) => void treat({ speed })} />
      <Switch on={a.level} disabled={work || busy} onChange={(level) => void treat({ level })} hint="Brings quiet and loud recordings to the same level">Normalize</Switch>
      <Switch on={a.clean} disabled={work || busy} onChange={(clean) => void treat({ clean })} hint="Takes out steady hiss and low rumble">Reduce noise</Switch>
      {work && <p className="quiet" role="status">Working on the sound</p>}
    </Section>
    <div className="ins-foot"><Button kind="danger" icon="trash" disabled={busy} onClick={() => void edit({ type: 'audio.delete', id: a.id })}>Delete</Button></div>
  </>
}
function CaptionForm({ c, busy }: { c: Caption; busy: boolean }) {
  const p = useProject()
  const cs = p.captionStyle
  const style = (x: Partial<typeof cs>) => void edit({ type: 'caption.style', patch: x }, { merge: `cs.${Object.keys(x).join()}` })
  return <>
    <Head kind="Caption" name={c.text || 'Empty caption'} />
    <Ask />
    <Section name="Text"><TextField multiline rows={3} className="input words" value={c.text} aria-label="Caption" maxLength={240} disabled={busy} onSave={(text) => updateCaption(c.id, { text })} /></Section>
    <Section name="Time"><div className="pair"><NumberField label="Start" unit="s" value={absStart(p, c)} min={0} max={totalDuration(p)} step={0.1} digits={2} disabled={busy} onChange={none} onDone={(v) => updateCaption(c.id, anchor(p, v, true))} /><NumberField label="Duration" unit="s" value={c.duration} min={0.1} max={60} step={0.1} digits={2} disabled={busy} onChange={none} onDone={(duration) => updateCaption(c.id, { duration })} /></div></Section>
    <Section name="Style of all captions">
      <Select label="Caption style" value={cs.look} onChange={(look) => style({ look: look as never })}>{CAPTION_LOOKS.map((v) => <option key={v} value={v}>{LOOK[v]}</option>)}</Select>
      <div className="pair"><FontPick empty="Font of the look" value={cs.font ?? ''} onChange={(font) => style({ font: font || null })} /><WeightPick empty="Weight of the look" value={cs.weight ? String(cs.weight) : ''} onChange={(v) => style({ weight: v ? Number(v) : null })} /></div>
      <AlignPick value={cs.align} onChange={(align) => style({ align })} />
      <Slider label="Size" value={cs.size} min={24} max={140} step={1} show={(v) => `${v} px`} onChange={none} onDone={(size) => style({ size })} /><Slider label="Height on the frame" value={1 - cs.y} min={0.05} max={0.9} step={0.01} show={pct} onChange={none} onDone={(v) => style({ y: +(1 - v).toFixed(2) })} />
      <ColorField label="Colour" value={cs.color} onDone={(color) => style({ color })} />{(cs.look === 'spoken' || cs.look === 'paper') && <ColorField label="Word being said" value={cs.accent} onDone={(accent) => style({ accent })} />}
    </Section>
    <div className="ins-foot"><Button kind="danger" icon="trash" disabled={busy} onClick={() => void edit({ type: 'caption.delete', id: c.id })}>Delete</Button></div>
  </>
}
function FilmForm() {
  const p = useProject()
  return <>
    <Head kind="Film" name={p.name} />
    <Ask />
    <Notes sceneId={null} />
    <Section name="Film settings">
      <dl className="facts"><dt>Frame</dt><dd className="num">{p.width} × {p.height}</dd><dt>Length</dt><dd className="num">{totalDuration(p).toFixed(1)} s</dd><dt>Scenes</dt><dd className="num">{p.scenes.length}</dd></dl>
      <Field label="Frames a second"><Select label="Frames a second" value={String(p.fps)} onChange={(v) => void edit({ type: 'project.patch', patch: { fps: Number(v) as never } })}>{[24, 25, 30, 50, 60].map((f) => <option key={f}>{f}</option>)}</Select></Field>
      <Switch on={p.normalize} onChange={(normalize) => void edit({ type: 'project.patch', patch: { normalize } })} hint="Exports at the loudness phones expect">Even out the loudness</Switch>
    </Section>
    <p className="quiet ins-tip">Select something in the preview or on the timeline to change it.</p>
  </>
}
export function Inspector({ onFold }: { onFold: () => void }) {
  const p = useProject()
  const sel = useStudio((s) => s.sel)
  const busy = useStudio((s) => s.live!.busy)
  const activity = useStudio((s) => s.activity)
  const scene = p.scenes.find((s) => s.id === (sel?.kind === 'scene' ? sel.id : sel?.kind === 'element' ? sel.sceneId : ''))
  const body = () => {
    if (sel?.kind === 'element' && scene) { const e = scene.elements.find((x) => x.id === sel.id); if (e) return <ElementForm key={scene.id + e.id} s={scene} e={e} busy={busy} /> }
    if (scene) return <SceneForm key={scene.id} s={scene} busy={busy} />
    if (sel?.kind === 'layer') { const l = p.layers.find((x) => x.id === sel.id); if (l) return <LayerForm key={l.id} l={l} busy={busy} /> }
    if (sel?.kind === 'audio') { const a = p.audio.find((x) => x.id === sel.id); if (a) return <AudioForm key={a.id} a={a} busy={busy} /> }
    if (sel?.kind === 'caption') { const c = p.captions.find((x) => x.id === sel.id); if (c) return <CaptionForm key={c.id} c={c} busy={busy} /> }
    return <FilmForm />
  }
  return (
    <aside className="inspect" aria-label="Inspector">
      <header><h2>Inspector</h2><span>{sel && <IconButton icon="close" size={16} label="Select nothing" onClick={() => set({ sel: null })} />}<IconButton icon="panelR" size={16} label="Fold the inspector away" onClick={onFold} /></span></header>
      <div className="inspect-body">
        {busy && <p className="notice" role="status"><Icon name="pencil" size={15} /><span>{activity?.sceneId && scene?.id === activity.sceneId ? `Claude is changing this scene. ${activity.text}.` : 'Claude is changing the film. Editing by hand opens again when it is done. Notes work all the time.'}</span></p>}
        {body()}
      </div>
    </aside>
  )
}
