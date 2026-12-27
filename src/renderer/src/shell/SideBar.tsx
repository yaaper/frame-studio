import { useRef, type KeyboardEvent } from 'react'
import type { ProjectCard } from '../../../shared/api'
import { go, openProject, setFold, useStudio, type Page } from '../lib/store'
import { popMenu } from '../ui/controls'
import { coverOf, filmState, isWide, Still } from '../ui/frame'
import { Icon, type IconName } from '../ui/icons'
import { filmMenu } from './filmMenu'
import { leftOf, Progress } from './Progress'

const NAV: [Page, string, IconName][] = [['films', 'All films', 'films'], ['looks', 'Looks', 'looks'], ['library', 'Library', 'library'], ['results', 'Results', 'results']]
function Film({ f, slim }: { f: ProjectCard; slim: boolean }) {
  const on = useStudio((s) => s.live?.project.id === f.id && (s.page === 'film' || s.page === 'export'))
  const job = useStudio((s) => s.jobs[f.id])
  const name = useStudio((s) => (s.live?.project.id === f.id ? s.live.project.name : f.name))
  const pic = coverOf(f)
  const state = job ? leftOf(job) || 'Claude is working' : filmState(f)
  return (
    <button type="button" className="side-film" data-film={f.id} data-wide={isWide(f) || undefined} data-busy={job ? '' : undefined} aria-current={on ? 'page' : undefined} title={slim ? `${name}, ${state}` : name} aria-label={`${name}, ${state}`} onClick={() => void openProject(f.id)} onContextMenu={(e) => popMenu(e, filmMenu({ id: f.id, name }))}>
      <span className="side-pic"><Icon name="film" size={15} />{pic && <Still src={pic} width={isWide(f) ? 42 : 22} height={isWide(f) ? 24 : 38} loading="lazy" />}</span>
      {!slim && <span className="side-name"><b>{name}</b><small>{state}</small></span>}
    </button>
  )
}
const LIMIT = [180, 340] as const
/** Width of the side bar. It is kept on this computer. */
export const sideWidth = () => Math.min(LIMIT[1], Math.max(LIMIT[0], Number(localStorage.getItem('side')) || 212))
function Pull() {
  const from = useRef<{ x: number; w: number } | null>(null)
  const put = (w: number, done: boolean) => { const v = Math.min(LIMIT[1], Math.max(LIMIT[0], w)); document.documentElement.style.setProperty('--side-w', `${v}px`); if (done) localStorage.setItem('side', String(v)) }
  const keys = (e: KeyboardEvent) => { const d = { ArrowLeft: -12, ArrowRight: 12 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); put(sideWidth() + d, true) } if (e.key === 'Enter') setFold(true) }
  return <div className="pull" data-side="left" role="separator" tabIndex={0} aria-orientation="vertical" aria-label="Side bar width" aria-valuenow={sideWidth()} aria-valuemin={LIMIT[0]} aria-valuemax={LIMIT[1]} title="Drag to resize. Double-click to fold away." onDoubleClick={() => setFold(true)} onKeyDown={keys}
    onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { x: e.clientX, w: sideWidth() } }} onPointerMove={(e) => { if (from.current) put(from.current.w + e.clientX - from.current.x, false) }} onPointerUp={(e) => { if (from.current) put(from.current.w + e.clientX - from.current.x, true); from.current = null }} />
}
/** Where everything is. The films themselves are the navigation. */
export function SideBar() {
  const covered = useStudio((s) => s.cinema)
  const page = useStudio((s) => s.page)
  const slim = useStudio((s) => s.fold)
  const films = useStudio((s) => s.projects)
  const one = (id: Page, name: string, icon: IconName, keys?: string) => <button key={id} type="button" className="side-item" aria-current={page === id ? 'page' : undefined} aria-label={name} title={keys ? `${name} (${keys})` : slim ? name : undefined} onClick={() => go(id)}><Icon name={icon} size={18} />{!slim && <span>{name}</span>}</button>
  return (
    <nav className="side" inert={covered} aria-label="Main" data-slim={slim || undefined}>
      <button type="button" className="side-new" aria-label="New film" title="New film (Ctrl+N)" aria-current={page === 'new' ? 'page' : undefined} onClick={() => go('new')}><Icon name="plus" size={18} />{!slim && <span>New film</span>}</button>
      {NAV.map(([id, name, icon]) => one(id, name, icon))}
      <h2 className={slim ? 'sr' : 'side-head'}>Films</h2>
      <div className="side-films">{films?.map((f) => <Film key={f.id} f={f} slim={slim} />)}{films && !films.length && !slim && <p className="side-none">Your films appear here.</p>}</div>
      {one('settings', 'Settings', 'sliders', 'Ctrl+,')}
      <Progress slim={slim} />
      {!slim && <Pull />}
    </nav>
  )
}
