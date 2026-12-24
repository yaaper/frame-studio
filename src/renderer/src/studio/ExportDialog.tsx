import { useEffect, useState } from 'react'
import { estimateBytes, outSize, SHAPES, type Calls, type ExportOptions } from '../../../shared/api'
import { clock, totalDuration } from '../../../shared/timing'
import { attempt } from '../lib/bridge'
import { set, useProject, useStudio } from '../lib/store'
import { Button, Dialog, Field, Segments, Select, Switch } from '../ui/controls'
import { Icon } from '../ui/icons'
import { PostKit } from './PostKit'

const STAGE = { preparing: 'Getting ready', drawing: 'Drawing frames', sound: 'Mixing the sound', finishing: 'Writing and checking the file', done: 'Your film is ready', failed: 'The export did not finish', cancelled: 'Export stopped' } as const
const left = (s: number) => (s < 5 ? 'a few seconds left' : s < 90 ? `about ${Math.round(s / 5) * 5} seconds left` : `about ${Math.round(s / 60)} minutes left`)
const mb = (b: number) => (b < 9.95e6 ? (b / 1e6).toFixed(1) : String(Math.round(b / 1e6)))
export function ExportDialog() {
  const p = useProject()
  const x = useStudio((s) => s.exporting)
  const s = useStudio((s) => s.settings)
  const [o, setO] = useState<ExportOptions>({ height: s?.export.height ?? 1080, fps: s?.export.fps || p.fps, quality: s?.export.quality ?? 'good', shape: 'film', sound: s?.export.sound ?? true, kit: s?.export.kit ?? true, dir: s?.exportDir ?? '', name: p.name })
  const [again, setAgain] = useState(!x || x.projectId !== p.id || ['done', 'cancelled'].includes(x.stage))
  // What is still being typed is saved when its field is left, so it is left first.
  const close = () => { (document.activeElement as HTMLElement | null)?.blur(); set({ exportOpen: false }) }
  const running = x && !['done', 'failed', 'cancelled'].includes(x.stage)
  const size = outSize(p, o)
  const seconds = totalDuration(p)
  // Which chip encodes depends on the size of the picture, so it is asked again when that changes.
  const [by, setBy] = useState<Calls['export.encoder'][1] | null>(null)
  const asking = again && !running
  useEffect(() => { let on = true; if (asking) void attempt('export.encoder', { id: p.id, options: o }).then((e) => { if (on && e) setBy(e) }); return () => { on = false } }, [asking, p.id, o.height, o.shape, o.fps])
  const [low, high] = estimateBytes(p, seconds, o, by?.chip)
  const own = Object.entries(SHAPES).find(([, r]) => r && Math.abs(r[0] / r[1] - p.width / p.height) < 0.01)?.[0]
  const start = async () => { set({ exporting: null }); if ((await attempt('export.start', { id: p.id, options: o })) !== null) setAgain(false) }
  if (again && !running) return (
    <Dialog title="Export" onClose={close}>
      <form className="export" onSubmit={(e) => { e.preventDefault(); void start() }}>
        <Field label="File name"><input className="input" value={o.name} maxLength={100} onChange={(e) => setO({ ...o, name: e.target.value })} /></Field>
        <Field label="Save in"><span className="path-row"><code>{o.dir}</code><Button onClick={async () => { const r = await attempt('export.pickDir', { dir: o.dir }); if (r) setO({ ...o, dir: r.dir }) }}>Change</Button></span></Field>
        <div className="pair">
          <Field label="Shape"><Select label="Shape" value={o.shape} onChange={(shape) => setO({ ...o, shape: shape as never })}><option value="film">{own ? `${own}, as made` : 'As made'}</option>{Object.keys(SHAPES).filter((k) => k !== 'film' && k !== own).map((k) => <option key={k} value={k}>{k}</option>)}</Select></Field>
          <Field label="Frames a second"><Select label="Frames a second" value={String(o.fps)} onChange={(v) => setO({ ...o, fps: Number(v) as never })}>{[24, 25, 30, 50, 60].map((f) => <option key={f}>{f}</option>)}</Select></Field>
        </div>
        {o.shape !== 'film' && <p className="quiet">The scenes were drawn for {own ?? 'another shape'}. The whole picture is kept, on a soft copy of itself.</p>}
        <Field label="Resolution"><Segments label="Resolution" value={o.height} onChange={(height) => setO({ ...o, height })} options={[{ value: 1080, label: '1080p' }, { value: 720, label: '720p' }]} /></Field>
        <Field label="Quality"><Segments label="Quality" value={o.quality} onChange={(quality) => setO({ ...o, quality })} options={[{ value: 'draft', label: 'Quick draft' }, { value: 'good', label: 'Good' }, { value: 'best', label: 'Best' }]} /></Field>
        <Switch on={o.sound} onChange={(sound) => setO({ ...o, sound })} hint={p.audio.length ? undefined : 'This film has no sound yet'}>Include sound</Switch>
        <Switch on={o.kit ?? true} onChange={(kit) => setO({ ...o, kit })} hint="Saved next to the video, with its name">Cover and words for the post</Switch>
        <dl className="facts export-facts"><dt>Format</dt><dd className="mono">MP4, H.264{o.sound && p.audio.length ? ', AAC' : ''}</dd><dt>Encoded by</dt><dd className="mono">{by?.place ?? '…'}</dd><dt>Picture</dt><dd className="mono">{size.width} × {size.height}</dd><dt>Frames</dt><dd className="mono">{Math.round(seconds * o.fps)}</dd><dt>Estimated size</dt><dd className="mono">{mb(low)}–{mb(high)} MB</dd></dl>
        <footer>{x?.stage === 'done' && x.projectId === p.id && <Button kind="quiet" onClick={() => setAgain(false)}>Last export</Button>}<span className="spacer" /><Button onClick={close}>Cancel</Button><Button kind="main" icon="upload" type="submit" disabled={!o.name.trim() || !o.dir}>Export the film</Button></footer>
      </form>
    </Dialog>
  )
  return (
    <Dialog title={x ? STAGE[x.stage] : 'Getting ready'} onClose={close} wide={x?.stage === 'done'}>
      <div className="export-run" data-stage={x?.stage}>
        <div className="frames-bar" role="progressbar" aria-label="Frames drawn" aria-valuemin={0} aria-valuemax={x?.frames ?? 1} aria-valuenow={x?.frame ?? 0}><i style={{ transform: `scaleX(${x ? x.frame / x.frames : 0})` }} /></div>
        <p className="frames-count"><strong>{x?.frame ?? 0}</strong> of {x?.frames ?? '…'} frames</p>
        {running && <p className="quiet">{clock(x.elapsed)} so far{x.eta != null && x.stage === 'drawing' ? `, ${left(x.eta)}` : ''}</p>}
        {x?.stage === 'done' && <><ul className="checks">{x.checks.map((c) => <li key={c} data-ok={!/Worth a look/.test(c) || undefined}><Icon name={/Worth a look/.test(c) ? 'flag' : 'check'} size={18} /><span>{c}</span></li>)}</ul><p className="path">{x.file}<br />{((x.bytes ?? 0) / 1e6).toFixed(1)} MB, {x.seconds?.toFixed(1)} s long, exported in {x.elapsed.toFixed(0)} s</p><PostKit file={x.file} /></>}
        {x?.stage === 'failed' && <p className="problem"><Icon name="flag" size={17} />{x.error}</p>}
        <footer>{running ? <><span className="quiet">You can close this and keep working.</span><span className="spacer" /><Button onClick={() => void attempt('export.cancel')}>Stop the export</Button></> : <><Button onClick={() => setAgain(true)}>{x?.stage === 'done' ? 'Export again' : 'Change settings'}</Button><span className="spacer" />{x?.stage === 'done' && <><Button icon="folder" onClick={() => void attempt('export.reveal')}>Open folder</Button><Button kind="main" icon="play" onClick={() => void attempt('export.play')}>Open video</Button></>}{x?.stage === 'failed' && <Button kind="main" onClick={start}>Try again</Button>}</>}</footer>
      </div>
    </Dialog>
  )
}
