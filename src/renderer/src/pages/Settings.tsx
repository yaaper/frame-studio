import { useEffect, useState, type ReactNode } from 'react'
import type { Diagnostics, FolderKind, Offer, RawMaterial, SettingsPatch } from '../../../shared/api'
import { MAX_SECONDS, MIN_SECONDS } from '../../../shared/model'
import { STYLES } from '../../../shared/styles'
import { attempt } from '../lib/bridge'
import { KEYS, MODE_LIST } from '../lib/keys'
import { closeProject, goSettings, refreshPlaces, refreshProjects, set, takeSettings, toast, useStudio, type SettingsTab } from '../lib/store'
import { THEMES, wearTheme } from '../lib/theme'
import { Button, Confirm, Dialog, NumberField, Segments, Select, Switch, TextField } from '../ui/controls'
import { Icon } from '../ui/icons'
import { CAPTION_NAMES, options, PACES, SHAPE_NAMES } from './composer'

export const size = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.max(b > 0 ? 1 : 0, Math.round(b / 1e6))} MB`)
const films = (n: number) => `${n} ${n === 1 ? 'film' : 'films'}`
const save = async (patch: SettingsPatch) => { const s = await attempt('settings.set', patch); if (s) takeSettings(s) }

const Part = ({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) => <section className="setting" aria-label={title}><header><h2>{title}</h2>{note && <p>{note}</p>}</header>{children}</section>
const Row = ({ name, hint, children }: { name: string; hint?: ReactNode; children: ReactNode }) => <div className="setting-row"><div><strong>{name}</strong>{hint && <small>{hint}</small>}</div>{children}</div>
const Toggle = ({ name, hint, on, onChange }: { name: string; hint?: string; on: boolean; onChange: (v: boolean) => void }) => <Row name={name} hint={hint}><Switch on={on} onChange={onChange}><span className="sr">{name}</span></Switch></Row>
const Pick = <T extends string>({ name, hint, value, list, onChange }: { name: string; hint?: string; value: T; list: [T, string][]; onChange: (v: T) => void }) => <Row name={name} hint={hint}><Select label={name} value={value} onChange={(v) => onChange(v as T)}>{options(list)}</Select></Row>

// ---- storage ----------------------------------------------------------------------
function Folder({ what, title, note, used, choose }: { what: FolderKind; title: string; note: string; used: string | null; choose: (what: FolderKind, usual?: boolean) => void }) {
  const p = useStudio((s) => s.places?.[what])
  const dir = useStudio((s) => s.settings![what])
  return (
    <div className="folder">
      <div><strong>{title}</strong><small>{note}</small></div>
      <span className="path-row"><code title={dir}>{dir}</code><Button icon="folder" aria-label={`Change the folder: ${title}`} onClick={() => choose(what)}>Change</Button><Button kind="quiet" aria-label={`Open the folder: ${title}`} disabled={!!p?.problem} onClick={() => void attempt('storage.open', { what })}>Open</Button></span>
      {p?.problem && <p className="problem" role="alert"><Icon name="warn" size={16} />{p.problem}</p>}
      <span className="folder-facts">{used && <span>{used}</span>}{p?.free != null && <span>{size(p.free)} free on this disk</span>}{p && !p.usual && <button type="button" className="text-btn" onClick={() => choose(what, true)}>Use the usual folder</button>}</span>
    </div>
  )
}
/** Says exactly what will happen before anything does. The films stay complete in the old place until every one has arrived. */
function MoveDialog({ offer, onClose, onUse }: { offer: Offer; onClose: () => void; onUse: (bring: boolean) => Promise<boolean> }) {
  const move = useStudio((s) => s.move)
  const [busy, setBusy] = useState<'bring' | 'leave' | null>(null)
  const use = async (bring: boolean) => { setBusy(bring ? 'bring' : 'leave'); if (await onUse(bring)) onClose(); else setBusy(null) }
  if (busy === 'bring') return (
    <Dialog title="Moving your films" locked onClose={() => {}}>
      <div className="move">
        <div className="frames-bar" role="progressbar" aria-label="Moved so far" aria-valuemin={0} aria-valuemax={move?.total ?? 1} aria-valuenow={move?.done ?? 0}><i style={{ transform: `scaleX(${move?.total ? move.done / move.total : 0})` }} /></div>
        <p className="quiet" aria-live="polite">{move ? <>{size(move.done)} of {size(move.total)}. Copying “{move.name}”.</> : 'Getting ready'}</p>
        <footer><span className="spacer" /><Button onClick={() => void attempt('storage.stop')}>Stop, and keep them where they are</Button></footer>
      </div>
    </Dialog>
  )
  return (
    <Dialog title={`Bring your ${films(offer.moving)} along?`} onClose={onClose}>
      <div className="move">
        <p className="path">{offer.dir}</p>
        <p className="dialog-text">{offer.sameDisk ? `${size(offer.bytes)} on the same disk, so this takes a moment.` : `${size(offer.bytes)} will be copied to the other disk. The originals are removed only after every film has arrived.`}{offer.films > 0 && ` There are already ${films(offer.films)} in this folder. They will show up in All films too.`}</p>
        {!offer.room && <p className="problem"><Icon name="warn" size={16} />There is not enough room there: {size(offer.bytes)} are needed and {size(offer.free ?? 0)} are free.</p>}
        <footer><Button kind="quiet" onClick={onClose}>Cancel</Button><span className="spacer" /><Button busy={busy === 'leave'} title="They stay in the old folder and are no longer listed here" onClick={() => void use(false)}>Leave them there</Button><Button kind="main" disabled={!offer.room || !!busy} onClick={() => void use(true)}>Move my films</Button></footer>
      </div>
    </Dialog>
  )
}
/** Lists what would go, project by project. Nothing is chosen beforehand, and the button says how much is deleted. */
function RawDialog({ list, onClose, onCleared }: { list: RawMaterial[]; onClose: () => void; onCleared: () => void }) {
  const [ids, setIds] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const bytes = list.filter((r) => ids.includes(r.id)).reduce((n, r) => n + r.bytes, 0)
  const clear = async () => { setBusy(true); const r = await attempt('storage.clearRaw', { ids }); setBusy(false); if (r) toast(`${size(r.freed)} of raw material deleted`); onCleared() }
  return (
    <Dialog title="Clear raw material" locked={busy} onClose={onClose}>
      <div className="move">
        <p className="problem" role="alert"><Icon name="warn" size={16} />This cannot be undone. The drawings, recordings, 3D files and pictures you choose here are deleted for good, and those parts of a video can then not be made again or changed.</p>
        <p className="dialog-text">Your films stay in the app and can still be played, edited and exported. Exported videos stay too.</p>
        <ul className="raw-list">{list.map((r) => <li key={r.id}><label><input type="checkbox" checked={ids.includes(r.id)} disabled={busy} onChange={(e) => setIds(e.target.checked ? [...ids, r.id] : ids.filter((i) => i !== r.id))} /><span><strong>{r.name}</strong>{!r.film && <small>Only raw material, no film in the app</small>}</span><span className="num">{size(r.bytes)}</span></label></li>)}</ul>
        <footer><Button kind="quiet" autoFocus disabled={busy} onClick={onClose}>Keep everything</Button><span className="spacer" /><Button kind="danger" icon="trash" busy={busy} disabled={!ids.length} onClick={() => void clear()}>{ids.length ? `Delete ${size(bytes)} for good` : 'Delete for good'}</Button></footer>
      </div>
    </Dialog>
  )
}
function Storage() {
  const places = useStudio((s) => s.places)
  const [use, setUse] = useState<{ projects: number; raw: number; caches: number; exports: number } | null>(null)
  const [raw, setRaw] = useState<RawMaterial[] | null>(null)
  const [offer, setOffer] = useState<Offer | null>(null)
  const count = async () => { await Promise.all([attempt('storage.usage').then(setUse), refreshPlaces()]) }
  useEffect(() => { void count() }, [])
  const apply = async (what: FolderKind, dir: string, bring: boolean) => {
    const r = await attempt('storage.use', { what, dir, bring })
    if (r) {
      takeSettings(r.settings)
      if (what === 'projectsDir') { closeProject(); await refreshProjects() }
      toast(what === 'exportDir' ? 'New exports are saved here from now on' : bring ? `${films(r.moved)} moved${r.stayed ? `. ${films(r.stayed)} had a copy there already, so the old one was left alone.` : ''}` : 'New films are kept here from now on')
    }
    await count()
    return !!r
  }
  const choose = async (what: FolderKind, usual?: boolean) => {
    const o = await attempt('storage.choose', { what, usual })
    if (!o || o.same) return
    if (what === 'projectsDir' && o.moving) setOffer(o); else await apply(what, o.dir, false)
  }
  return (
    <Part title="Storage" note="Everything is kept on your own computer, in folders you choose. An external drive works too.">
      <Folder what="exportDir" title="Exported videos" note="The finished MP4 files. Videos you exported before stay where they are when you change this." used={use && `${size(use.exports)} used`} choose={choose} />
      <Folder what="projectsDir" title="Your films" note="Scenes, sounds and earlier versions, so you can keep editing. You can bring them along to the new folder." used={use && places ? `${films(places.projectsDir.films)}, ${size(use.projects)}` : null} choose={choose} />
      <Row name="Raw material" hint="What your films were made from: reference pictures, and everything in the folder “raw” of a project. Finished films do not need it."><Button disabled={!use?.raw} onClick={async () => { const l = await attempt('storage.raw'); if (l?.length) setRaw(l) }}>{use?.raw ? `Clear up to ${size(use.raw)}…` : 'Nothing to clear'}</Button></Row>
      <Row name="Logs and temporary files" hint="Safe to clear. No film loses anything."><Button disabled={!use?.caches} onClick={async () => { const r = await attempt('storage.clean'); if (r) { toast(`${size(r.freed)} cleared`); void count() } }}>{use?.caches ? `Clear ${size(use.caches)}` : 'Nothing to clear'}</Button></Row>
      {raw && <RawDialog list={raw} onClose={() => setRaw(null)} onCleared={() => { setRaw(null); void count() }} />}
      {offer && <MoveDialog offer={offer} onClose={() => setOffer(null)} onUse={(bring) => apply('projectsDir', offer.dir, bring)} />}
    </Part>
  )
}

// ---- what new films and exports start with -------------------------------------------
function Film() {
  const f = useStudio((s) => s.settings!.film)
  const film = (patch: Partial<typeof f>) => save({ film: patch })
  return (
    <Part title="New films" note="What a new film starts with. You can still change all of it for each film.">
      <Pick name="Look" value={f.style} list={[['', 'The one used last'], ...STYLES.map((s): [string, string] => [s.id, s.name])]} onChange={(style) => film({ style })} />
      <Pick name="Shape" value={f.aspect} list={SHAPE_NAMES} onChange={(aspect) => film({ aspect })} />
      <Row name="Length"><NumberField label="Seconds" value={f.seconds} min={MIN_SECONDS} max={MAX_SECONDS} onChange={() => {}} onDone={(seconds) => void film({ seconds: Math.round(seconds) })} /></Row>
      <Row name="Pacing"><Segments label="Pacing" value={f.pacing} onChange={(pacing) => void film({ pacing })} options={PACES} /></Row>
      <Pick name="Captions" value={f.captions} list={CAPTION_NAMES} onChange={(captions) => film({ captions })} />
      <Row name="Language on screen"><TextField aria-label="Language on screen" value={f.language} maxLength={60} onSave={(language) => { if (language.trim()) void film({ language }) }} /></Row>
      <Pick name="Music" value={f.music} list={[['auto', 'Written for each film'], ['off', 'None']]} onChange={(music) => film({ music })} />
      <Toggle name="Sound effects" on={f.sfx} onChange={(sfx) => void film({ sfx })} />
      <Toggle name="Reference pictures" hint="Claude draws from pictures made for the film. Needs a picture program, see Voice and pictures." on={f.pictures} onChange={(pictures) => void film({ pictures })} />
    </Part>
  )
}
function Export() {
  const x = useStudio((s) => s.settings!.export)
  const out = (patch: Partial<typeof x>) => save({ export: patch })
  return (
    <Part title="Export" note={<>What an export starts with. Videos are saved in the folder set under <button type="button" className="text-btn" onClick={() => goSettings('storage')}>Storage</button>.</>}>
      <Row name="Resolution"><Segments label="Resolution" value={x.height} onChange={(height) => void out({ height })} options={[{ value: 1080, label: '1080p' }, { value: 720, label: '720p' }]} /></Row>
      <Pick name="Frames a second" value={String(x.fps)} list={[['0', 'As the film was made'], ...['24', '25', '30', '50', '60'].map((f): [string, string] => [f, f])]} onChange={(v) => out({ fps: Number(v) as typeof x.fps })} />
      <Row name="Quality"><Segments label="Quality" value={x.quality} onChange={(quality) => void out({ quality })} options={[{ value: 'draft', label: 'Quick draft' }, { value: 'good', label: 'Good' }, { value: 'best', label: 'Best' }]} /></Row>
      <Toggle name="Include sound" on={x.sound} onChange={(sound) => void out({ sound })} />
      <Toggle name="Cover and words for the post" hint="Saved next to the video, with its name" on={x.kit} onChange={(kit) => void out({ kit })} />
      <Pick name="When an export is done" value={x.after} list={[['nothing', 'Just say so'], ['folder', 'Show it in its folder'], ['play', 'Play the video']]} onChange={(after) => out({ after })} />
    </Part>
  )
}
function Space() {
  const s = useStudio((x) => x.settings!)
  const night = useStudio((x) => x.night)
  return (
    <Part title="Workspace">
      <Row name="Open films in" hint="Each film remembers where you left it. A film that is still being drawn always opens in Director."><Segments label="Open films in" value={s.openIn} onChange={(openIn) => void save({ openIn })} options={[{ value: 'director', label: 'Director' }, { value: 'studio', label: 'Studio' }]} /></Row>
      <Pick name="Way of directing" hint="For films you have not directed yet." value={s.mode} list={[...MODE_LIST.map((m): [typeof s.mode, string] => [m.id, m.name]), ['last', 'The one used last']]} onChange={(mode) => save({ mode })} />
      <Row name="Colours" hint={s.theme === 'system' ? `System goes with your computer, which is set to ${night ? 'dark' : 'light'} right now.` : 'The same in every mode and on every page. System goes with your computer.'}><Segments label="Colours" value={s.theme} onChange={(theme) => void wearTheme(theme)} options={THEMES.map((t) => ({ value: t.id, label: <><Icon name={t.icon} size={16} />{t.name}</> }))} /></Row>
      <Row name="Title bar" hint="The app’s own bar leaves more room for the film. Counts from the next start."><Segments label="Title bar" value={s.frame} onChange={(frame) => void save({ frame })} options={[{ value: 'own', label: 'In the app' }, { value: 'system', label: 'From my computer' }]} /></Row>
      <Row name="Movement in the app" hint="Your films always keep their motion."><Segments label="Movement in the app" value={s.motion} onChange={(motion) => void save({ motion })} options={[{ value: 'system', label: 'Same as my computer' }, { value: 'less', label: 'Less' }]} /></Row>
    </Part>
  )
}

// ---- Claude, voice, speed ---------------------------------------------------------------
function Claude() {
  const s = useStudio((x) => x.settings!)
  const c = useStudio((x) => x.claude)
  const [busy, setBusy] = useState<'check' | 'test' | 'login' | null>(null)
  const ask = async (k: 'check' | 'test' | 'login') => { setBusy(k); if (k === 'login') { const r = await attempt('claude.login'); if (r) toast(r.detail) } else { const r = await attempt(k === 'check' ? 'claude.check' : 'claude.test'); if (r) set({ claude: r }) } setBusy(null) }
  const ok = c.state === 'ready'
  return (
    <Part title="Claude" note="Films are drawn by Claude Code, with your own sign-in. The studio never sees or stores your credentials.">
      <div className="status" data-ok={ok || undefined}>
        <Icon name={ok ? 'check' : c.state === 'checking' ? 'loop' : 'flag'} size={20} />
        <div><strong>{ok ? `Connected${c.plan ? `, ${c.plan} plan` : ''}` : c.state === 'checking' ? 'Checking' : c.state === 'missing' ? 'Claude Code was not found' : c.state === 'signed-out' ? 'Nobody is signed in' : c.state === 'outdated' ? 'Claude Code needs an update' : 'Claude did not answer properly'}</strong><span>{c.detail}{c.version && ` Version ${c.version}.`}</span></div>
      </div>
      <div className="btn-row">
        {c.state === 'signed-out' && <Button kind="main" busy={busy === 'login'} onClick={() => ask('login')}>Sign in with Claude Code</Button>}
        <Button busy={busy === 'check'} onClick={() => ask('check')}>Check again</Button>
        <Button busy={busy === 'test'} disabled={!ok} title="Uses a very small part of your plan" onClick={() => ask('test')}>{busy === 'test' ? 'Running a small task' : 'Run a small test'}</Button>
      </div>
      <Pick name="Model" hint="Stronger models draw better and use more of your plan." value={s.model} list={[['default', 'Whatever Claude Code uses'], ['opus', 'Opus'], ['sonnet', 'Sonnet'], ['haiku', 'Haiku']]} onChange={(model) => save({ model })} />
      <Toggle name="Review every film before it is done" hint="Claude looks at the finished frames and fixes what is wrong. Slower, and better." on={s.reviewPass} onChange={(reviewPass) => void save({ reviewPass })} />
      <div className="folder">
        <div><strong>Claude Code program</strong><small>{s.claudePath ? 'You chose this one yourself.' : 'Found automatically.'}</small></div>
        <span className="path-row"><code title={c.path ?? undefined}>{c.path ?? 'Not found'}</code><Button aria-label="Choose the Claude Code program" onClick={async () => { const r = await attempt('settings.pick', { what: 'claudePath' }); if (r) takeSettings(r) }}>Choose</Button>{s.claudePath && <Button kind="quiet" onClick={async () => { await save({ claudePath: '' }); void ask('check') }}>Find it automatically</Button>}</span>
      </div>
    </Part>
  )
}
function Voice() {
  const s = useStudio((x) => x.settings!)
  return (
    <div className="setting-pair"><Part title="Voice" note="Optional. Any speech program on this computer works, as long as it reads text and writes a WAV file. Without one, narration is shown as captions.">
      <div className="folder">
        <div><strong>Command</strong><small>The text arrives on standard input. Put <code>{'{out}'}</code> where the WAV file goes. Leave it empty for no voice.</small></div>
        <TextField value={s.voiceCommand} aria-label="Voice command" placeholder="speak --voice amy.model --write {out}" onSave={(voiceCommand) => void save({ voiceCommand })} />
      </div>
    </Part>
    <Part title="Reference pictures" note="Optional. A picture program can draw the people, places and props of a film before the scenes. Claude looks at them while it draws. They are never part of the video, which stays code from the first frame to the last.">
      <div className="folder">
        <div><strong>Command</strong><small>The description arrives on standard input. Put <code>{'{out}'}</code> where the PNG file goes. If the program can also redraw a picture as SVG, add <code>{'{from}'}</code>: then <code>{'{out}'}</code> ends in .svg, and people and props can be moved and recoloured part by part. The descriptions go to whatever service the program uses.</small></div>
        <TextField value={s.pictureCommand} aria-label="Picture command" placeholder="draw --to {out} {from}" onSave={(pictureCommand) => void save({ pictureCommand })} />
      </div>
    </Part></div>
  )
}
function Speed() {
  const s = useStudio((x) => x.settings!)
  return (
    <Part title="Performance">
      <Row name="Weather and glow in the preview" hint="Exports always use full detail."><Segments label="Preview detail" value={s.previewQuality} onChange={(previewQuality) => void save({ previewQuality })} options={[{ value: 0.35, label: 'Light' }, { value: 0.6, label: 'Normal' }, { value: 1, label: 'Full' }]} /></Row>
      <Row name="Parts of an export drawn side by side" hint="More is faster and uses more memory."><Segments label="Parts drawn side by side" value={s.workers} onChange={(workers) => void save({ workers })} options={[1, 2, 3, 4, 6].map((n) => ({ value: n, label: String(n) }))} /></Row>
    </Part>
  )
}

// ---- shortcuts, help -----------------------------------------------------------------------
const Keys = () => (
  <Part title="Shortcuts" note="Everything can also be done with a button on the screen.">
    {KEYS.map(([where, list]) => <div key={where} className="keys-group"><h3>{where}</h3><dl className="keys">{list.map(([name, keys]) => <div key={name}><dt>{name}</dt><dd>{keys.map((k) => <kbd key={k}>{k}</kbd>)}</dd></div>)}</dl></div>)}
  </Part>
)
function Help() {
  const [diag, setDiag] = useState<Diagnostics | null>(null)
  const [busy, setBusy] = useState(false)
  const [sure, setSure] = useState(false)
  const [version, setVersion] = useState('')
  useEffect(() => { void attempt('app.info').then((i) => i && setVersion(i.version)) }, [])
  return (
    <Part title="Help">
      <Row name="Something is not working" hint="Looks at Claude Code, the video encoder, the preview protection and disk space."><Button busy={busy} onClick={async () => { setBusy(true); setDiag(await attempt('app.diagnostics', {})); setBusy(false) }}>Check this computer</Button></Row>
      {diag && <><ul className="checks">{diag.rows.map((r) => <li key={r.name} data-ok={r.ok || undefined}><Icon name={r.ok ? 'check' : 'flag'} size={18} /><strong>{r.name}</strong><span>{r.value}</span></li>)}</ul>
        <details><summary>Technical log</summary><pre tabIndex={0}>{diag.log.join('\n') || 'Nothing yet'}</pre></details></>}
      <Row name="Start over with the settings" hint="Folders, the voice and the Claude Code program stay as they are."><Button onClick={() => setSure(true)}>Reset settings</Button></Row>
      <Row name="Version"><span className="num">{version}</span></Row>
      {sure && <Confirm title="Reset the settings?" body="New films, export, workspace, Claude and performance go back to how they were at first. Your films and folders are not touched." action="Reset settings" onClose={() => setSure(false)} onYes={async () => { setSure(false); const s = await attempt('settings.reset'); if (s) { takeSettings(s); toast('Settings are back to how they were at first') } }} />}
    </Part>
  )
}

const TABS: [SettingsTab, string, () => ReactNode][] = [['storage', 'Storage', Storage], ['film', 'New films', Film], ['export', 'Export', Export], ['workspace', 'Workspace', Space], ['claude', 'Claude', Claude], ['voice', 'Voice and pictures', Voice], ['speed', 'Performance', Speed], ['keys', 'Shortcuts', Keys], ['help', 'Help', Help]]
export function SettingsPage() {
  const ready = useStudio((x) => !!x.settings)
  const tab = useStudio((x) => x.settingsTab)
  if (!ready) return null
  const Body = TABS.find(([id]) => id === tab)![2]
  return (
    <div className="settings">
      <nav className="settings-nav" aria-label="Settings"><h1>Settings</h1>{TABS.map(([id, name]) => <button key={id} type="button" aria-current={id === tab ? 'page' : undefined} onClick={() => goSettings(id)}>{name}</button>)}</nav>
      <Body key={tab} />
    </div>
  )
}
