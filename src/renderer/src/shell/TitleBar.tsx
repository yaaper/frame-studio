import { useEffect, useState, type MouseEvent, type ReactNode } from 'react'
import type { Calls } from '../../../shared/api'
import { NAME } from '../../../shared/brand'
import { redo, undo } from '../lib/actions'
import { attempt, on } from '../lib/bridge'
import { MODE_LIST } from '../lib/keys'
import { go, set, setFold, setMode, setView, useStudio, type Page } from '../lib/store'
import { Button, IconButton, Menu, Segments } from '../ui/controls'
import { Icon } from '../ui/icons'
import { Tabs, StudioMenus } from '../studio/Menus'
import { useOpenFilmMenu } from './filmMenu'

export const PAGES: Record<Exclude<Page, 'film'>, string> = { films: 'All films', new: 'New film', looks: 'Looks', library: 'Library', results: 'Results', settings: 'Settings', export: 'Export' }

// ---- the buttons of the window ---------------------------------------------------------------
const useFrame = () => {
  const [info, setInfo] = useState<Calls['app.info'][1] | null>(null)
  useEffect(() => { void attempt('app.info').then((i) => i && setInfo(i)) }, [])
  return info
}
const frame = (act: Calls['window.frame'][0]['act']) => void attempt('window.frame', { act })
/** The buttons that this computer puts on this side of a title bar. */
function WindowButtons({ list }: { list: string }) {
  const [large, setLarge] = useState(false)
  useEffect(() => on('window.large', ({ on: is }) => setLarge(is)), [])
  const all: Record<string, ReactNode> = {
    minimize: <IconButton key="min" icon="winMin" size={17} label="Minimise the window" onClick={() => frame('minimize')} />,
    maximize: <IconButton key="max" icon={large ? 'winBack' : 'winMax'} size={17} label={large ? 'Restore the window' : 'Fill the screen'} onClick={() => frame('maximize')} />,
    close: <IconButton key="close" icon="close" size={17} label="Close the window" className="win-close" onClick={() => frame('close')} />
  }
  const shown = list.split(',').map((n) => all[n.trim()]).filter(Boolean)
  return shown.length ? <span className="win">{shown}</span> : null
}
/** Empty places of the bar move the window. A double click fills the screen. */
const grab = (e: MouseEvent<HTMLElement>) => {
  if (e.button || (e.target as HTMLElement).closest('button, input, label, .menu-list, [role=tab]')) return
  e.preventDefault()
  ;(document.activeElement as HTMLElement | null)?.blur?.()
  frame(e.detail === 2 ? 'maximize' : 'drag')
}

/** Every edit is written to disk as it happens, so this is a fact and not a promise. */
export function SaveState() {
  const saving = useStudio((s) => s.saving > 0)
  const unsaved = useStudio((s) => s.unsaved)
  const [slow, setSlow] = useState(false)
  useEffect(() => { if (!saving) return setSlow(false); const t = setTimeout(() => setSlow(true), 250); return () => clearTimeout(t) }, [saving])
  return <span className="save-state" data-tone={unsaved ? 'bad' : undefined} role="status">{unsaved ? <><Icon name="warn" size={14} />Not saved</> : slow ? 'Saving' : 'Saved'}</span>
}
function FilmName() {
  const name = useStudio((s) => s.live!.project.name)
  const items = useOpenFilmMenu()
  return <><Menu className="film-name" label={`${name}, film menu`} items={items}><strong>{name}</strong><Icon name="down" size={14} /></Menu><SaveState /></>
}
/** The three ways to direct. Choosing one also leaves the Studio. */
export function ModeSwitch() {
  const mode = useStudio((s) => s.mode)
  return <Segments className="modes" label="Way of directing" value={mode} onChange={setMode} options={MODE_LIST.map((m) => ({ value: m.id, title: `${m.what} (${m.keys})`, label: <><Icon name={m.icon} size={17} />{m.name}</> }))} />
}
function ExportButton() {
  const p = useStudio((s) => s.live!.project)
  const busy = useStudio((s) => s.live!.busy)
  const x = useStudio((s) => s.exporting)
  const drawn = p.scenes.length > 0 && p.scenes.every((s) => s.rev > 0)
  const running = x && x.projectId === p.id && !['done', 'failed', 'cancelled'].includes(x.stage)
  return <Button kind="main" className="export-btn" disabled={!running && (!drawn || busy)} title={busy ? 'Claude is still working on the film' : !drawn ? 'Every scene has to be drawn first' : 'Export (Ctrl+E)'} onClick={() => go('export')}>{running ? `${Math.floor((x.frame / Math.max(1, x.frames)) * 100)}%` : 'Export'}</Button>
}
/** The same bar in every mode. What is on its right side never moves. */
export function TitleBar() {
  // Nothing that lies under the film in full screen can be reached.
  const covered = useStudio((s) => s.cinema)
  const page = useStudio((s) => s.page)
  const live = useStudio((s) => s.live)
  const view = useStudio((s) => s.view)
  const fold = useStudio((s) => s.fold)
  const info = useFrame()
  const film = live && (page === 'film' || page === 'export')
  const studio = film && view === 'studio'
  const [left, right] = info?.ownFrame ? info.buttons.split(':') : ['', '']
  return (
    <header className="bar" inert={covered} data-studio={studio || undefined} onMouseDown={info?.ownFrame ? grab : undefined}>
      {film && page !== 'export' && <h1 className="sr">{live.project.name}</h1>}
      {left && <WindowButtons list={left} />}
      <div className="bar-l">
        {studio ? <><StudioMenus /><Tabs /></> : <>
          <IconButton icon="panelL" label={fold ? 'Open the side bar' : 'Fold the side bar'} title={`${fold ? 'Open' : 'Fold'} the side bar (Ctrl+B)`} aria-pressed={false} onClick={() => setFold(!fold)} />
          {film ? <FilmName /> : <strong className="bar-title">{page === 'film' ? NAME : PAGES[page]}</strong>}
        </>}
      </div>
      {film && !studio && <ModeSwitch />}
      <div className="bar-r">
        <IconButton icon="search" label="Find anything" title="Find anything (Ctrl+K)" onClick={() => set({ find: true })} />
        {film && <>
          <IconButton icon="undo" label="Undo" title="Undo (Ctrl+Z)" disabled={!live.canUndo || live.busy} onClick={undo} />
          <IconButton icon="redo" label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!live.canRedo || live.busy} onClick={redo} />
          <Segments className="sides" label="Side of the app" value={view} onChange={setView} options={[{ value: 'director', label: 'Director', title: 'Simple and visual' }, { value: 'studio', label: 'Studio', title: 'The full editor (Ctrl+4)' }]} />
          <ExportButton />
        </>}
      </div>
      {right && <WindowButtons list={right} />}
    </header>
  )
}
