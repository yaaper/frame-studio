import { useState } from 'react'
import type { ProjectCard } from '../../../shared/api'
import { styleById } from '../../../shared/styles'
import { attempt } from '../lib/bridge'
import { go, goSettings, openProject, refreshPlaces, refreshProjects, toast, useStudio } from '../lib/store'
import { filmMenu } from '../shell/filmMenu'
import { leftOf } from '../shell/Progress'
import { Button, Menu, popMenu } from '../ui/controls'
import { filmState, Flip, flipKeys } from '../ui/frame'
import { Icon } from '../ui/icons'

const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000)
  const f = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
  return m < 1 ? 'just now' : m < 60 ? f.format(-m, 'minute') : m < 1440 ? f.format(-Math.round(m / 60), 'hour') : f.format(-Math.round(m / 1440), 'day')
}
function Card({ f }: { f: ProjectCard }) {
  const job = useStudio((s) => s.jobs[f.id])
  const done = f.stage === 'done' && !job
  return (
    <article className="card" style={{ '--ratio': f.width / f.height } as never} onContextMenu={(e) => popMenu(e, filmMenu(f))}>
      <button type="button" className="card-hit" aria-label={`Open ${f.name}`} onClick={() => void openProject(f.id)} onKeyDown={flipKeys}>
        <span className="cel">{f.frames.length ? <Flip frames={f.frames} alt="" /> : <span className="card-none"><Icon name="film" size={24} /></span>}{job && <i className="busy-line" />}</span>
      </button>
      <div className="card-text"><strong title={f.name}>{f.name}</strong><Menu label={`Actions for ${f.name}`} items={filmMenu(f)} size={16} /></div>
      <p><span className="num">{job ? leftOf(job) || 'Claude is working' : filmState(f)}</span>, {styleById(f.style).name}{done && <><br />Edited {ago(f.updatedAt)}</>}</p>
    </article>
  )
}
/** Every film on this computer. The app opens here. */
export function Films() {
  const films = useStudio((s) => s.projects)
  const gone = useStudio((s) => (s.places?.projectsDir.problem ? s.places.projectsDir : null))
  const [q, setQ] = useState('')
  const list = films?.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase())) ?? null
  const bringIn = async () => { const r = await attempt('projects.import'); if (r) { toast('Film added'); await refreshProjects() } }
  return (
    <div className="films">
      <header className="page-head"><h1>All films</h1>{films && films.length > 5 && <span className="search"><Icon name="search" size={16} /><input className="input" type="search" placeholder="Find a film" aria-label="Find a film" value={q} onChange={(e) => setQ(e.target.value)} /></span>}<span className="spacer" /><Button icon="folder" onClick={() => void bringIn()}>Bring in a film folder</Button><Button kind="main" icon="plus" onClick={() => go('new')}>New film</Button></header>
      {list === null ? <div className="wall">{Array.from({ length: 6 }, (_, i) => <article key={i} className="card card-wait" style={{ '--ratio': 0.5625 } as never}><span className="cel" /></article>)}</div>
        : gone && !films?.length ? <div className="empty" role="alert"><Icon name="folder" size={28} /><h2>Your films folder is not there</h2><p className="path">{gone.dir}</p><p>{gone.problem}</p><span className="btn-row"><Button kind="main" onClick={async () => { await refreshPlaces(); await refreshProjects() }}>Look again</Button><Button onClick={() => goSettings('storage')}>Choose another folder</Button></span></div>
          : !films?.length ? <div className="empty"><Icon name="film" size={28} /><h2>No films yet</h2><p>Write what happens, choose a look, and Claude draws it.</p><Button kind="main" icon="plus" onClick={() => go('new')}>New film</Button></div>
            : !list.length ? <p className="quiet">No film is called “{q.trim()}”.</p>
              : <div className="wall">{list.map((f) => <Card key={f.id} f={f} />)}</div>}
    </div>
  )
}
