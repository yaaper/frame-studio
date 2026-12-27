import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { attempt, call, on } from './lib/bridge'
import { dropToast, refreshPlaces, refreshProjects, set, takeActivity, takeLive, takeSettings, toast, useStudio } from './lib/store'
import { Films } from './pages/Films'
import { LibraryPage } from './pages/Library'
import { Looks } from './pages/Looks'
import { NewFilm } from './pages/NewFilm'
import { ResultsPage } from './pages/Results'
import { SettingsPage } from './pages/Settings'
import { Band } from './shell/Band'
import { FilmDialogs } from './shell/filmMenu'
import { Find } from './shell/Find'
import { SideBar, sideWidth } from './shell/SideBar'
import { TitleBar } from './shell/TitleBar'
import { useKeys } from './shell/useKeys'
import { Workspace } from './film/Workspace'
import { Popped, useOnTop } from './ui/controls'
import { Icon } from './ui/icons'

document.documentElement.style.setProperty('--side-w', `${sideWidth()}px`)
export function App() {
  const page = useStudio((s) => s.page)
  const live = useStudio((s) => !!s.live)
  const studio = useStudio((s) => s.view === 'studio')
  const fold = useStudio((s) => s.fold)
  const find = useStudio((s) => s.find)
  const cinema = useStudio((s) => s.cinema)
  useKeys()
  // In a small window the side bar folds by itself, until someone chooses.
  useEffect(() => { const fit = () => { if (localStorage.getItem('fold') === null) set({ fold: innerWidth < 1200 }) }; fit(); addEventListener('resize', fit); return () => removeEventListener('resize', fit) }, [])
  useEffect(() => {
    const off = [
      on('project.changed', (l) => { takeLive(l); if (!l.busy) void refreshProjects().catch(() => {}) }),
      on('project.activity', ({ id, activity }) => takeActivity(id, activity)),
      on('claude.status', (claude) => set({ claude })),
      on('export.state', (exporting) => set({ exporting })),
      on('study.state', ({ text }) => { if (![null, 'Stopping'].includes(useStudio.getState().studying)) set({ studying: text }) }),
      on('storage.move', (move) => set({ move })),
      on('toast', (t) => toast(t.text, t.tone))
    ]
    // Without any film the app begins with a new one. When the folder is gone, that has to be said first.
    void Promise.all([refreshProjects(), refreshPlaces().catch(() => {})]).then(() => { const { projects, places } = useStudio.getState(); if (!projects?.length && !places?.projectsDir.problem) set({ page: 'new' }) }, (e) => toast(e.message, 'error'))
    void call('settings.get').then(takeSettings)
    void call('claude.check').then((claude) => set({ claude }))
    // Nothing moves and nothing is drawn behind a window that cannot be seen.
    const sleep = () => { const d = document.documentElement.dataset; if (document.hidden) d.asleep = ''; else delete d.asleep }
    document.addEventListener('visibilitychange', sleep)
    return () => { off.forEach((f) => f()); document.removeEventListener('visibilitychange', sleep) }
  }, [])
  useEffect(() => { if (page === 'films' || page === 'new') { void attempt('projects.list').then(() => refreshProjects().catch(() => {})); void refreshPlaces().catch(() => {}) } }, [page])
  const film = live && (page === 'film' || page === 'export')
  return (
    <div className="app" data-page={page} data-bare={(film && studio) || undefined} data-fold={fold || undefined} data-cinema={cinema || undefined}>
      <TitleBar />
      {!(film && studio) && <SideBar />}
      {film ? <Band /> : null}
      {live && <Workspace shown={film} />}
      {!film && (
        <main className="page" key={page}>
          {page === 'films' && <Films />}
          {page === 'new' && <NewFilm />}
          {page === 'looks' && <Looks />}
          {page === 'library' && <LibraryPage />}
          {page === 'results' && <ResultsPage />}
          {page === 'settings' && <SettingsPage />}
        </main>
      )}
      <FilmDialogs />
      {find && <Find />}
      <Popped />
      <Toasts />
    </div>
  )
}
/** Short messages. While a dialog is open they lie in it, where they can be read and pressed. */
function Toasts() {
  const toasts = useStudio((s) => s.toasts)
  const top = useOnTop((s) => s.list.at(-1))
  const all = (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => <div key={t.id} className="toast" data-tone={t.tone}><Icon name={t.tone === 'error' ? 'warn' : 'check'} size={16} /><span>{t.text}</span>{t.action && <button type="button" className="text-btn" onClick={() => { dropToast(t.id); t.action!.run() }}>{t.action.label}</button>}</div>)}
    </div>
  )
  return top ? createPortal(all, top) : all
}
