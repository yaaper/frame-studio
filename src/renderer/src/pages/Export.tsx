import { useEffect, useRef, useState } from 'react'
import { estimateBytes, outSize, SHAPES, type Calls, type ExportOptions } from '../../../shared/api'
import { clock, totalDuration } from '../../../shared/timing'
import { useSpot } from '../film/Stage'
import { Clock, FilmLine, PlayButtons } from '../film/Transport'
import { attempt } from '../lib/bridge'
import { go, set, useProject, useStudio } from '../lib/store'
import { Button, Field, Segments, Select, Switch } from '../ui/controls'
import { Icon } from '../ui/icons'
import { PostKit } from './PostKit'

const STAGE = { preparing: 'Getting ready', drawing: 'Drawing frames', sound: 'Mixing the sound', finishing: 'Writing and checking the file', done: 'Your film is ready', failed: 'The export did not finish', cancelled: 'Export stopped' } as const
const left = (s: number) => (s < 5 ? 'a few seconds left' : s < 90 ? `about ${Math.round(s / 5) * 5} seconds left` : `about ${Math.round(s / 60)} minutes left`)
const mb = (b: number) => (b < 9.95e6 ? (b / 1e6).toFixed(1) : String(Math.round(b / 1e6)))
/** From the film to a video file: what it will be, how far it is, and what it is posted with. */
export function ExportScreen({ active }: { active: boolean }) {
  const p = useProject()
  const x = useStudio((s) => s.exporting)
  const s = useStudio((s) => s.settings)
  const spot = useRef<HTMLDivElement>(null)
  useSpot('export', spot, active)
  const [o, setO] = useState<ExportOptions>({ height: s?.export.height ?? 1080, fps: s?.export.fps || p.fps, quality: s?.export.quality ?? 'good', shape: 'film', sound: s?.export.sound ?? true, kit: s?.export.kit ?? true, dir: s?.exportDir ?? '', name: p.name })
  const [again, setAgain] = useState(!x || x.projectId !== p.id || ['done', 'cancelled'].includes(x.stage))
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
  const last = x?.stage === 'done' && x.projectId === p.id
  return (
    <div className="mode export-page">
      <div className="ex-film"><div ref={spot} /><div className="transport"><PlayButtons /><Clock /><FilmLine /></div></div>
      <div className="ex-side">
        <header className="page-head"><h1>Export</h1><span className="spacer" /><Button icon="back" onClick={() => go('film')}>Back to the film</Button></header>
        <div className="ex-cols">
          {again && !running ? (
            <form className="ex-form" aria-label="The video" onSubmit={(e) => { e.preventDefault(); void start() }}>
              <Field label="File name"><input className="input" value={o.name} maxLength={100} onChange={(e) => setO({ ...o, name: e.target.value })} /></Field>
              <Field label="Save in"><span className="path-row"><code title={o.dir}>{o.dir}</code><Button onClick={async () => { const r = await attempt('export.pickDir', { dir: o.dir }); if (r) setO({ ...o, dir: r.dir }) }}>Change</Button></span></Field>
              <div className="pair">
                <Field label="Shape"><Select label="Shape" value={o.shape} onChange={(shape) => setO({ ...o, shape: shape as never })}><option value="film">{own ? `${own}, as made` : 'As made'}</option>{Object.keys(SHAPES).filter((k) => k !== 'film' && k !== own).map((k) => <option key={k} value={k}>{k}</option>)}</Select></Field>
                <Field label="Frames a second"><Select label="Frames a second" value={String(o.fps)} onChange={(v) => setO({ ...o, fps: Number(v) as never })}>{[24, 25, 30, 50, 60].map((f) => <option key={f}>{f}</option>)}</Select></Field>
              </div>
              {o.shape !== 'film' && <p className="quiet">The scenes were drawn for {own ?? 'another shape'}. The whole picture is kept, on a soft copy of itself.</p>}
              <div className="field"><span className="field-name">Resolution</span><Segments label="Resolution" value={o.height} onChange={(height) => setO({ ...o, height })} options={[{ value: 1080, label: '1080p' }, { value: 720, label: '720p' }]} /></div>
              <div className="field"><span className="field-name">Quality</span><Segments label="Quality" value={o.quality} onChange={(quality) => setO({ ...o, quality })} options={[{ value: 'draft', label: 'Quick draft' }, { value: 'good', label: 'Good' }, { value: 'best', label: 'Best' }]} /></div>
              <Switch on={o.sound} onChange={(sound) => setO({ ...o, sound })} hint={p.audio.length ? undefined : 'This film has no sound yet'}>Include sound</Switch>
              <Switch on={o.kit ?? true} onChange={(kit) => setO({ ...o, kit })} hint="Saved next to the video, with its name">Cover and words for the post</Switch>
              <dl className="facts"><dt>Format</dt><dd>MP4, H.264{o.sound && p.audio.length ? ', AAC' : ''}</dd><dt>Encoded by</dt><dd>{by?.place ?? '…'}</dd><dt>Picture</dt><dd>{size.width} × {size.height}</dd><dt>Frames</dt><dd>{Math.round(seconds * o.fps)}</dd><dt>Estimated size</dt><dd>{mb(low)}–{mb(high)} MB</dd></dl>
              <footer><Button kind="main" className="btn-big" icon="upload" type="submit" disabled={!o.name.trim() || !o.dir}>Export the film</Button>{last && <Button kind="quiet" onClick={() => setAgain(false)}>Last export</Button>}</footer>
            </form>
          ) : (
            <section className="ex-run" data-stage={x?.stage} aria-label="The export">
              <h2 role="status">{x ? STAGE[x.stage] : 'Getting ready'}</h2>
              {running && x.projectId !== p.id && <p className="quiet">This is another film. One is exported at a time.</p>}
              <div className="frames-bar" role="progressbar" aria-label="Frames drawn" aria-valuemin={0} aria-valuemax={x?.frames ?? 1} aria-valuenow={x?.frame ?? 0}><i style={{ transform: `scaleX(${x ? x.frame / x.frames : 0})` }} /></div>
              <p className="frames-count"><strong>{x?.frame ?? 0}</strong> of {x?.frames ?? '…'} frames</p>
              {running && <p className="quiet">{clock(x.elapsed)} so far{x.eta != null && x.stage === 'drawing' ? `, ${left(x.eta)}` : ''}. You can go on working on the film meanwhile.</p>}
              {x?.stage === 'done' && <><ul className="checks">{x.checks.map((c) => <li key={c} data-ok={!/Worth a look/.test(c) || undefined}><Icon name={/Worth a look/.test(c) ? 'flag' : 'check'} size={18} /><span>{c}</span></li>)}</ul><p className="path">{x.file}</p><p className="quiet num">{((x.bytes ?? 0) / 1e6).toFixed(1)} MB, {x.seconds?.toFixed(1)} s long, exported in {x.elapsed.toFixed(0)} s</p></>}
              {x?.stage === 'failed' && <p className="problem"><Icon name="flag" size={17} />{x.error}</p>}
              <footer>{running ? <Button onClick={() => void attempt('export.cancel')}>Stop the export</Button> : <>{x?.stage === 'done' && <><Button kind="main" icon="play" onClick={() => void attempt('export.play')}>Open video</Button><Button icon="folder" onClick={() => void attempt('export.reveal')}>Open folder</Button></>}{x?.stage === 'failed' && <Button kind="main" onClick={() => void start()}>Try again</Button>}<Button onClick={() => setAgain(true)}>{x?.stage === 'done' ? 'Export again' : 'Change settings'}</Button></>}</footer>
            </section>
          )}
          <PostKit file={last ? x.file : null} />
        </div>
      </div>
    </div>
  )
}
