import { useEffect } from 'react'
import { totalDuration } from '../../../shared/timing'
import { copySelected, cutScene, deleteSelected, duplicateSelected, goTo, pasteHeld, redo, reorderScene, setAside, setCinema, splitSelected, stepScene, togglePlay, undo } from '../lib/actions'
import { MODE_LIST } from '../lib/keys'
import { usePlayer } from '../lib/player'
import { get, go, set, setFold, setMode, setView } from '../lib/store'
import { sendWishes } from '../lib/wishes'
import { pressSaves } from '../ui/controls'

/** Things the mode on screen can do that a key asks for. Each mode says what it means there. */
export const can: { note?: () => void; find?: () => void; scissors?: () => void } = {}

/** Every shortcut in one place. The list for the person is in lib/keys.ts. */
export function useKeys() {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || document.querySelector('dialog[open], .menu-list')) return
      const el = e.target as HTMLElement
      const typing = el.matches?.('input:not([type=range]):not([type=radio]):not([type=checkbox]), textarea, select')
      const mod = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()
      const { live, page, view, mode, cinema, fold } = get()
      const film = live && page === 'film'
      const p = live?.project
      const drawn = !!p?.scenes.length && p.scenes.every((s) => s.rev > 0)
      const take = (run: () => void) => { e.preventDefault(); run() }

      if (mod && !e.altKey) {
        if (key === 'k') return take(() => set({ find: true }))
        if (key === 'n') return take(() => go('new'))
        if (key === ',') return take(() => go('settings'))
        if (key === 'b') return take(() => setFold(!fold))
        if (!film) return
        const m = MODE_LIST[Number(key) - 1]
        if (m) return take(() => setMode(m.id))
        if (key === '4') return take(() => setView('studio'))
        if (key === 'e') return take(() => { if (drawn && !live.busy) go('export') })
        if (key === 'f') return take(() => (can.find ?? (() => set({ find: true })))())
        if (key === 'enter' && view === 'director') return take(() => void sendWishes())
        if (typing) return
        if (key === 'z' || key === 'y') return take(() => { if (!live.busy) (key === 'y' || e.shiftKey ? redo : undo)() })
        if (view !== 'studio' || live.busy) return
        if (key === 'd') return take(duplicateSelected)
        // Words that are marked are copied as words.
        if (key === 'c' && !String(getSelection())) { if (copySelected()) e.preventDefault(); return }
        if (key === 'v') return take(pasteHeld)
        return
      }
      if (e.key === 'Escape') { if (cinema) return take(() => setCinema(false)); if (typing) return el.blur(); if (page === 'export') return take(() => go('film')); return }
      if (!film || !p || typing) return
      const side = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
      // Alt and an arrow move the selected scene, wherever the last click was.
      if (e.altKey) { const i = p.scenes.findIndex((s) => s.id === get().sceneId); if (side && !live.busy && !cinema && i >= 0) take(() => reorderScene(p.scenes[i].id, i + side)); return }
      // A button that was reached with the keyboard is pressed by the space bar. After a click, the space bar belongs to the film.
      if (e.key === ' ') { if (el.matches('button, summary, [role=tab], input') && el.matches(':focus-visible')) return; return take(() => togglePlay()) }
      // What the keyboard is on keeps the keys that move it. A line of time only when it was reached with the keyboard.
      if (/^(Arrow|Home|End|Page)/.test(e.key) && (el.matches('input, .box, [role=separator]') || (el.matches('[role=slider]') && el.matches(':focus-visible')))) return
      if ((e.key === 'Delete' || e.key === 'Backspace') && el.closest('[data-own-keys]')) return
      const t = usePlayer.getState().t
      if (e.key === 'Home') return take(() => goTo(0))
      if (key === 'f') return take(() => { if (drawn || p.scenes.some((s) => s.rev > 0)) setCinema(!cinema) })
      if (view === 'director' || cinema) {
        if (side) return take(() => stepScene(side))
        if (cinema) return
        if (key === 'n' && can.note) return take(can.note)
        if (mode !== 'cutting' || live.busy) return
        if (key === 'c' && can.scissors) return take(can.scissors)
        if (key === 's') return take(() => cutScene())
        if (e.key === 'Delete' && get().sceneId) return take(() => setAside(get().sceneId!))
        return
      }
      if (side) return take(() => goTo((Math.round(t * p.fps) + side * (e.shiftKey ? p.fps : 1)) / p.fps))
      if (e.key === 'End') return take(() => goTo(totalDuration(p) - 1 / p.fps))
      if (key === 'n' && can.note) return take(can.note)
      if (live.busy) return
      if (key === 's') return take(splitSelected)
      if (e.key === 'Delete' || e.key === 'Backspace') return take(deleteSelected)
    }
    addEventListener('keydown', h)
    addEventListener('pointerdown', pressSaves, true)
    return () => { removeEventListener('keydown', h); removeEventListener('pointerdown', pressSaves, true) }
  }, [])
}
