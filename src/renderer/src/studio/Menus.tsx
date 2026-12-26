import { useEffect, useRef, useState } from 'react'
import type { PanelTab } from '../lib/store'
import { copySelected, cutScene, deleteSelected, duplicateSelected, pasteHeld, redo, setCinema, splitSelected, undo } from '../lib/actions'
import { usePlace } from '../lib/place'
import { player, usePlayer } from '../lib/player'
import { closeProject, get, go, goSettings, openProject, set, toneOf, useStudio } from '../lib/store'
import { wearTheme } from '../lib/theme'
import { sceneItems } from '../film/sceneMenu'
import { ask, useOpenFilmMenu } from '../shell/filmMenu'
import { IconButton, MenuList, type MenuItem } from '../ui/controls'
import { Icon } from '../ui/icons'
import { addCaption, addTitle, bringPicture, bringSound } from './clips'
import { flipPanel, openPanel, usePanels } from './layout'

/** Closes a film's tab. Its neighbour comes up, or all films when it was the only one. */
export function closeTab(id: string) {
  const { tabs, live } = get()
  const i = tabs.findIndex((t) => t.id === id)
  const next = tabs[i + 1] ?? tabs[i - 1]
  if (live?.project.id !== id) return set({ tabs: tabs.filter((t) => t.id !== id) })
  if (next) void openProject(next.id, { view: 'studio' }).then(() => set((s) => ({ tabs: s.tabs.filter((t) => t.id !== id) })))
  else closeProject(id)
}
const show = (tab: PanelTab) => () => { set({ tab }); openPanel('left') }
/** The menus of the Studio. Everything in them can also be done with a button on the screen. */
export function StudioMenus() {
  const [open, setOpen] = useState<number | null>(null)
  const bar = useRef<HTMLDivElement>(null)
  const live = useStudio((s) => s.live!)
  const sel = useStudio((s) => s.sel)
  const sceneId = useStudio((s) => s.sceneId)
  const dark = useStudio(toneOf) === 'dark'
  const system = useStudio((s) => s.settings?.theme === 'system')
  const { shut } = usePanels()
  const outlines = usePlace((s) => s.outlines)
  const guides = usePlace((s) => s.guides)
  const rate = usePlayer((s) => s.rate)
  const film = useOpenFilmMenu()
  const p = live.project
  const s = p.scenes.find((x) => x.id === sceneId)
  const busy = live.busy
  const drawn = p.scenes.length > 0 && p.scenes.every((x) => x.rev > 0)
  const clip = sel && ['audio', 'caption', 'layer'].includes(sel.kind)
  const on = (is: boolean) => (is ? 'check' : undefined) as 'check' | undefined
  const menus: [string, MenuItem[]][] = [
    ['File', [
      { label: 'New film', keys: 'Ctrl+N', run: () => go('new') }, ...film.slice(0, 4), null,
      { label: 'Bring in a picture', disabled: busy, run: () => void bringPicture() }, { label: 'Bring in music', disabled: busy, run: () => void bringSound('music') }, { label: 'Bring in a sound effect', disabled: busy, run: () => void bringSound('sfx') }, { label: 'Bring in a voice recording', disabled: busy, run: () => void bringSound('narration') }, null,
      { label: 'Export', keys: 'Ctrl+E', disabled: busy || !drawn, run: () => go('export') }, ...film.slice(5), { label: 'Settings', keys: 'Ctrl+,', run: () => go('settings') }, null, { label: 'Close this film', run: () => closeTab(p.id) }
    ].map((x) => (x && 'icon' in x ? { ...x, icon: undefined } : x)) as MenuItem[]],
    ['Edit', [
      { label: 'Undo', keys: 'Ctrl+Z', disabled: !live.canUndo || busy, run: undo }, { label: 'Redo', keys: 'Ctrl+Shift+Z', disabled: !live.canRedo || busy, run: redo }, null,
      { label: clip ? 'Split at the playhead' : 'Cut the scene at the playhead', keys: 'S', disabled: busy, run: () => (clip ? splitSelected() : cutScene()) }, { label: 'Duplicate', keys: 'Ctrl+D', disabled: busy || !sel || sel.kind === 'element', run: duplicateSelected }, { label: 'Copy', keys: 'Ctrl+C', disabled: !clip, run: () => void copySelected() }, { label: 'Paste at the playhead', keys: 'Ctrl+V', disabled: busy, run: pasteHeld }, { label: 'Delete', keys: 'Delete', disabled: busy || !sel, run: deleteSelected }, null,
      { label: 'Add a title', disabled: busy, run: addTitle }, { label: 'Add a caption', disabled: busy, run: addCaption }, null,
      { label: 'Find anything', keys: 'Ctrl+K', run: () => set({ find: true }) }
    ]],
    ['View', [
      { label: 'Scenes', run: show('scenes') }, { label: 'Script', run: show('script') }, { label: 'Media', run: show('media') }, { label: 'Layers', run: show('layers') }, { label: 'Audio', run: show('audio') }, { label: 'Assets', run: show('assets') }, null,
      { label: 'Left panel', icon: on(!shut.includes('left')), run: () => flipPanel('left') }, { label: 'Inspector', icon: on(!shut.includes('right')), run: () => flipPanel('right') }, { label: 'Timeline', icon: on(!shut.includes('tall')), run: () => flipPanel('tall') }, null,
      { label: 'Outline every part', icon: on(outlines), run: () => usePlace.setState({ outlines: !outlines }) }, { label: 'Safe area guides', icon: on(guides), run: () => usePlace.setState({ guides: !guides }) }, { label: 'Fit the film', run: () => usePlace.setState({ zoom: null, pan: { x: 0, y: 0 } }) }, { label: 'Full screen', keys: 'F', disabled: !drawn, run: () => setCinema(true) }, null,
      ...([[0.5, 'Play at half speed'], [1, 'Play at normal speed'], [2, 'Play at double speed']] as const).map(([k, label]) => ({ label, icon: on(rate === k), run: () => player.rate(k) })), null,
      { label: 'Dark colours', icon: on(dark), run: () => void wearTheme(dark ? 'light' : 'dark') }, { label: 'Colours like my computer', icon: on(system), run: () => void wearTheme(system ? (dark ? 'dark' : 'light') : 'system') }, { label: 'Shortcuts', run: () => goSettings('keys') }
    ]],
    ['Scene', s ? sceneItems(s).map((x) => (x ? { ...x, icon: undefined } : x)) : [{ label: 'No scene is selected', disabled: true, run: () => {} }]]
  ]
  const at = open == null ? null : bar.current?.children[open]?.getBoundingClientRect()
  const step = (by: number) => setOpen((o) => (o == null ? o : (o + by + menus.length) % menus.length))
  return (
    <div className="su-menus" role="menubar" aria-label="Menu" ref={bar} onPointerDownCapture={(e) => { if (open != null && (e.target as HTMLElement).closest('.su-menus > button')) { e.preventDefault(); e.stopPropagation() } }}>
      {menus.map(([name], i) => <button key={name} type="button" role="menuitem" aria-haspopup="menu" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)} onPointerEnter={() => { if (open != null) setOpen(i) }}>{name}</button>)}
      {open != null && at && <MenuList key={open} items={menus[open][1]} at={at} label={menus[open][0]} onClose={() => setOpen(null)} more={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); step(e.key === 'ArrowRight' ? 1 : -1) } }} />}
    </div>
  )
}
/** Films that were opened. One is live at a time, and each comes back at the moment it was left. */
export function Tabs() {
  const tabs = useStudio((s) => s.tabs)
  const live = useStudio((s) => s.live!.project)
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => { row.current?.querySelector('[data-on]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [live.id])
  return (
    <div className="su-tabs">
      <button type="button" className="su-all" aria-label="All films" title="All films" onClick={() => go('films')}><Icon name="films" size={16} /><span>All films</span></button>
      <div className="su-tabrow" role="tablist" aria-label="Open films" ref={row}>{tabs.map((t) => { const name = t.id === live.id ? live.name : t.name; return <span key={t.id} className="su-tab" data-on={t.id === live.id || undefined} onAuxClick={(e) => { if (e.button === 1) closeTab(t.id) }}><button type="button" role="tab" aria-selected={t.id === live.id} title={name} onClick={() => void openProject(t.id, { view: 'studio' })} onDoubleClick={() => { if (t.id === live.id) ask({ kind: 'rename', id: t.id, name }) }}>{name}</button><IconButton icon="close" size={12} label={`Close ${name}`} onClick={() => closeTab(t.id)} /></span> })}</div>
      <IconButton icon="plus" size={16} label="New film" title="New film (Ctrl+N)" onClick={() => go('new')} />
    </div>
  )
}
