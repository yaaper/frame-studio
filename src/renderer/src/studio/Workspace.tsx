import { useEffect, useRef, useState } from 'react'
import { canSplit } from '../../../shared/ops'
import { totalDuration } from '../../../shared/timing'
import { deleteScene, goTo, redo, setCinema, stepScene, togglePlay, undo } from '../lib/actions'
import { on } from '../lib/bridge'
import { calm, GLIDE, usePlace } from '../lib/place'
import { usePlayer } from '../lib/player'
import { edit, get, set, useProject, useStudio } from '../lib/store'
import { Cinema, Director } from './Director'
import { Editor } from './Editor'
import { ExportDialog } from './ExportDialog'
import { Header } from './Header'
import { Stage } from './Stage'
import { splitSelected } from './Timeline'

export function Workspace() {
  const live = useStudio((s) => s.live)
  return live ? <Floor key={live.project.id} /> : null
}
/** Keeps a view on screen while it leaves. */
function usePresence(on: boolean): 'in' | 'out' | null {
  const [stay, setStay] = useState(on)
  const t = useRef(0)
  useEffect(() => { clearTimeout(t.current); if (on) setStay(true); else t.current = window.setTimeout(() => setStay(false), calm() ? 0 : GLIDE); return () => clearTimeout(t.current) }, [on])
  return on ? 'in' : stay ? 'out' : null
}
function Floor() {
  const view = useStudio((s) => s.view)
  const cinema = useStudio((s) => s.cinema)
  const exportOpen = useStudio((s) => s.exportOpen)
  const director = usePresence(view === 'director')
  const editor = usePresence(view === 'editor')
  useKeys()
  useEffect(() => on('window.full', ({ on: full }) => { if (!full) set({ cinema: false }) }), [])
  useEffect(() => () => usePlace.setState({ rect: null, gliding: false, moving: false, zoom: null, pan: { x: 0, y: 0 }, spot: 'strip' }), [])
  return (
    <div className="workspace" data-cinema={cinema || undefined}>
      <Header />
      <div className="floor" data-view={view}>
        {director && <Director active={director === 'in' && !cinema} state={director} />}
        <Stage />
        {editor && <Editor active={editor === 'in' && !cinema} state={editor} />}
        {cinema && <Cinema />}
      </div>
      {exportOpen && <ExportDialog />}
    </div>
  )
}
function useKeys() {
  const p = useProject()
  const busy = useStudio((s) => s.live!.busy)
  const drawn = p.scenes.length > 0 && p.scenes.every((s) => s.rev > 0)
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      const typing = el.matches('input:not([type=range]):not([type=radio]):not([type=checkbox]), textarea, select')
      if (e.defaultPrevented || document.querySelector('dialog[open]')) return
      const mod = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()
      const { view, cinema, layout } = get()
      if (mod && !typing && (key === 'z' || key === 'y')) { e.preventDefault(); if (!busy) { if (key === 'y' || e.shiftKey) redo(); else undo() } return }
      if (mod && key === 'e') { e.preventDefault(); if (drawn && !busy) set({ exportOpen: true }); return }
      if (cinema && e.key === 'Escape') return setCinema(false)
      if (typing || mod || e.altKey) return
      if (e.key === ' ') { if (el.matches('button, summary, [role=menuitem]') && !el.closest('.floor')) return; if (el.closest('.composer, .menu-list, .panel, .inspect')) return; e.preventDefault(); togglePlay(); return }
      if (el.matches('input, .box') || el.closest('.menu-list')) return
      const side = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
      const f = 1 / p.fps
      if (view === 'director' || cinema) {
        if (side) { e.preventDefault(); stepScene(side); if (layout === 'desk') requestAnimationFrame(() => document.querySelector<HTMLElement>('.scene-card[data-on] .card-cover')?.focus()) }
        if (e.key === 'Home') { e.preventDefault(); goTo(0) }
        return
      }
      const t = usePlayer.getState().t
      if (side) { e.preventDefault(); goTo((Math.round(t * p.fps) + side * (e.shiftKey ? p.fps : 1)) * f) }
      if (e.key === 'Home') { e.preventDefault(); goTo(0) }
      if (e.key === 'End') { e.preventDefault(); goTo(totalDuration(p) - f) }
      const s = get().sel
      if (key === 's' && s && !busy && s.kind !== 'scene' && s.kind !== 'element' && canSplit(p, s.kind, s.id, t)) { e.preventDefault(); splitSelected() }
      if ((e.key === 'Delete' || e.key === 'Backspace') && s && !busy) {
        if (s.kind === 'audio') void edit({ type: 'audio.delete', id: s.id })
        if (s.kind === 'caption') void edit({ type: 'caption.delete', id: s.id })
        if (s.kind === 'layer') void edit({ type: 'layer.delete', id: s.id })
        if (s.kind === 'scene') deleteScene(s.id)
        if (s.kind === 'element') void edit({ type: 'scene.override', id: s.sceneId, element: s.id, patch: { hidden: true } })
      }
    }
    addEventListener('keydown', h)
    return () => removeEventListener('keydown', h)
  }, [p, drawn, busy])
}
