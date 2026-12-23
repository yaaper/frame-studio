import { useEffect } from 'react'
import { NAME } from '../../shared/brand'
import { attempt, call, on } from './lib/bridge'
import { dropToast, get, go, goSettings, refreshPlaces, refreshProjects, set, takeLive, takeSettings, toast, type Page, useStudio } from './lib/store'
import { Explore } from './pages/Explore'
import { Home } from './pages/Home'
import { LibraryPage } from './pages/Library'
import { NewVideo } from './pages/NewVideo'
import { Projects } from './pages/Projects'
import { SettingsPage } from './pages/Settings'
import { Workspace } from './studio/Workspace'
import { Button } from './ui/controls'
import { Icon } from './ui/icons'
import { Wordmark } from './ui/logo'

const NAV: [Page, string][] = [['home', 'Home'], ['projects', 'Projects'], ['explore', 'Looks'], ['library', 'Library'], ['settings', 'Settings']]

export function ClaudeChip() {
  const c = useStudio((s) => s.claude)
  if (c.state === 'ready') return <button type="button" className="chip" data-tone="ok" onClick={() => goSettings('claude')} title={`Claude Code ${c.version}`}><i />Claude connected</button>
  if (c.state === 'checking') return <span className="chip"><i />Checking Claude</span>
  return <button type="button" className="chip" data-tone="bad" onClick={() => goSettings('claude')} title={c.detail}><i />{{ missing: 'Claude Code not found', outdated: 'Update Claude Code', 'signed-out': 'Sign in to Claude', error: 'Claude has a problem' }[c.state]}</button>
}

export function App() {
  const page = useStudio((s) => s.page)
  const toasts = useStudio((s) => s.toasts)
  useEffect(() => {
    const off = [
      on('project.changed', takeLive),
      on('project.activity', ({ id, activity }) => { if (get().live?.project.id === id) set({ activity }) }),
      on('claude.status', (claude) => set({ claude })),
      on('export.state', (exporting) => set({ exporting })),
      on('storage.move', (move) => set({ move })),
      on('toast', (t) => toast(t.text, t.tone))
    ]
    void refreshProjects().catch((e) => toast(e.message, 'error'))
    void call('settings.get').then(takeSettings)
    void call('claude.check').then((claude) => set({ claude }))
    return () => off.forEach((f) => f())
  }, [])
  useEffect(() => {
    if (page === 'home' || page === 'projects') { void attempt('projects.list').then((projects) => projects && set({ projects })); void refreshPlaces().catch(() => {}) }
  }, [page])

  return (
    <div className="app" data-page={page}>
      {page === 'studio' ? <Workspace /> : (
        <>
          <header className="topbar">
            <button type="button" className="brand" onClick={() => go('home')} aria-label={`${NAME}, home`}><Wordmark /></button>
            <nav aria-label="Main">{NAV.map(([id, label]) => <button key={id} type="button" aria-current={page === id ? 'page' : undefined} onClick={() => go(id)}>{label}</button>)}</nav>
            <ClaudeChip />
            {page !== 'new' && page !== 'home' && <Button kind="main" icon="plus" onClick={() => go('new')}>New film</Button>}
          </header>
          <main className="page" key={page}>
            {page === 'home' && <Home />}
            {page === 'explore' && <Explore />}
            {page === 'new' && <NewVideo />}
            {page === 'projects' && <Projects />}
            {page === 'library' && <LibraryPage />}
            {page === 'settings' && <SettingsPage />}
          </main>
        </>
      )}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => <div key={t.id} className="toast" data-tone={t.tone}><Icon name={t.tone === 'error' ? 'warn' : 'check'} size={16} /><span>{t.text}</span>{t.action && <button type="button" className="text-btn" onClick={() => { dropToast(t.id); t.action!.run() }}>{t.action.label}</button>}</div>)}
      </div>
    </div>
  )
}
