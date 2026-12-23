import { useState } from 'react'
import type { ProjectCard } from '../../../shared/api'
import { styleById } from '../../../shared/styles'
import { mmss } from '../../../shared/timing'
import { attempt } from '../lib/bridge'
import { go, goSettings, openProject, refreshPlaces, refreshProjects, toast, useStudio } from '../lib/store'
import { Button, Confirm, Dialog, Menu } from '../ui/controls'
import { Icon } from '../ui/icons'
import { FilmCard } from '../ui/frame'
import { filmState } from './Home'

const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000)
  const f = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
  return m < 1 ? 'just now' : m < 60 ? f.format(-m, 'minute') : m < 1440 ? f.format(-Math.round(m / 60), 'hour') : f.format(-Math.round(m / 1440), 'day')
}
export function Projects() {
  const projects = useStudio((s) => s.projects)
  const gone = useStudio((s) => s.places?.projectsDir.problem ? s.places.projectsDir : null)
  const [q, setQ] = useState('')
  const [renaming, setRenaming] = useState<ProjectCard | null>(null)
  const [deleting, setDeleting] = useState<ProjectCard | null>(null)
  const [name, setName] = useState('')
  const list = projects?.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase())) ?? null
  const bringIn = async () => { const r = await attempt('projects.import'); if (r) { toast('Project added'); await refreshProjects() } }
  const saveName = async () => { if (renaming && name.trim()) { await attempt('projects.rename', { id: renaming.id, name: name.trim() }); await refreshProjects() } setRenaming(null) }
  return (
    <div className="projects">
      <header className="page-head row"><h1>Projects</h1>{projects && projects.length > 5 && <input className="input search" type="search" placeholder="Find a film" aria-label="Find a film" value={q} onChange={(e) => setQ(e.target.value)} />}<span className="spacer" /><Button icon="folder" onClick={bringIn}>Import a project folder</Button></header>
      {list === null ? <div className="wall">{Array.from({ length: 6 }, (_, i) => <span key={i} className="card card-wait"><span className="cel" /></span>)}</div>
        : gone && !projects?.length ? <div className="empty" role="alert"><Icon name="folder" size={28} /><h2>Your films folder is not there</h2><p className="path">{gone.dir}</p><p>{gone.problem}</p><span className="btn-row"><Button kind="main" onClick={async () => { await refreshPlaces(); await refreshProjects() }}>Look again</Button><Button onClick={() => goSettings('storage')}>Choose another folder</Button></span></div>
        : !projects?.length ? <div className="empty"><Icon name="film" size={28} /><h2>No films yet</h2><Button kind="main" icon="plus" onClick={() => go('new')}>New film</Button></div>
          : !list.length ? <p className="quiet">No film is called “{q.trim()}”.</p>
            : <div className="wall">{list.map((p) => (
              <FilmCard key={p.id} name={p.name} frames={p.frames} note={filmState(p)} onOpen={() => void openProject(p.id)}
                meta={<><span className="mono">{mmss(p.seconds)}</span> {styleById(p.style).name}<br />{p.stage === 'done' ? `Edited ${ago(p.updatedAt)}` : p.stage === 'failed' || p.stage === 'cancelled' ? `Stopped, ${p.ready} of ${p.scenes || '?'} drawn` : `Drawing, ${p.ready} of ${p.scenes || '?'} done`}</>}>
                <Menu label={`Actions for ${p.name}`} items={[
                  { label: 'Rename', icon: 'pencil', run: () => { setName(p.name); setRenaming(p) } },
                  { label: 'Duplicate', icon: 'copy', run: async () => { if (await attempt('projects.duplicate', { id: p.id })) { toast('Copied'); await refreshProjects() } } },
                  { label: 'Show the folder', icon: 'folder', run: () => void attempt('projects.reveal', { id: p.id }) },
                  null,
                  { label: 'Delete', icon: 'trash', danger: true, run: () => setDeleting(p) }
                ]} />
              </FilmCard>))}</div>}
      {renaming && <Dialog title="Rename this film" onClose={() => setRenaming(null)}><form onSubmit={(e) => { e.preventDefault(); void saveName() }}><input className="input" autoFocus aria-label="Name" value={name} maxLength={100} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setName(e.target.value)} /><footer><Button onClick={() => setRenaming(null)}>Cancel</Button><Button kind="main" type="submit" disabled={!name.trim()}>Save name</Button></footer></form></Dialog>}
      {deleting && <Confirm title={`Delete “${deleting.name}”?`} body="Its scenes, sounds and earlier versions are removed from this computer. Films you exported stay where they are." action="Delete the project" onClose={() => setDeleting(null)} onYes={async () => { await attempt('projects.delete', { id: deleting.id }); await refreshProjects() }} />}
    </div>
  )
}
