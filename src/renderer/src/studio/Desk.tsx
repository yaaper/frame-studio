import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { create } from 'zustand'
import type { Scene } from '../../../shared/model'
import { playScene, redrawScene, reorderScene, selectScene, updateScene, updateSceneDuration } from '../lib/actions'
import { usePlace } from '../lib/place'
import { player, usePlayer } from '../lib/player'
import { get, setLayout, useProject, useStudio } from '../lib/store'
import { IconButton, Menu, NumberField, TextField } from '../ui/controls'
import { Blank, Flip, flipKeys, frameUrls, StateWord } from '../ui/frame'
import { Icon } from '../ui/icons'
import { useSceneMenu, type MenuItem } from './Dialogs'
import { useSpot } from './Stage'

/** How the desk was left, for each film: card size and scroll position. */
const useDesk = create<{ size: number | null; fit: number; scroll: Record<string, number> }>(() => ({ size: Number(localStorage.getItem('desk')) || null, fit: 176, scroll: {} }))
const cardWidth = (size: number, wide: number) => (wide > 1.2 ? size * 1.6 : wide > 0.9 ? size * 1.2 : size)
/** The largest cards that show the whole film without scrolling. */
function fitCards(n: number, wide: number, w: number, h: number) {
  for (let size = 320; size > 130; size -= 4) {
    const c = cardWidth(size, wide)
    const rows = Math.ceil(n / Math.max(1, Math.floor((w - 24) / (c + 24))))
    if (rows * ((c - 18) / wide + 86) + (rows - 1) * 28 <= h) return size
  }
  return 150
}
export function DeskTools() {
  const p = useProject()
  const size = useDesk((s) => s.size ?? s.fit)
  const { add, dialogs } = useSceneMenu()
  const busy = useStudio((s) => s.live!.busy)
  const save = () => { const s = useDesk.getState().size; if (s) localStorage.setItem('desk', String(s)) }
  const ready = p.scenes.filter((s) => s.rev).length
  return (
    <div className="desk-tools">
      <span className="quiet">{ready < p.scenes.length ? `${ready} of ${p.scenes.length} scenes drawn` : `${p.scenes.length} scenes`}</span>
      <label className="zoom" title="Card size"><Icon name="grid" size={16} /><input type="range" aria-label="Card size" min={110} max={320} step={2} value={size} style={{ '--at': `${((size - 110) / 210) * 100}%` } as never} onChange={(e) => useDesk.setState({ size: +e.target.value })} onPointerUp={save} onKeyUp={save} /></label>
      <button type="button" className="btn btn-plain" disabled={busy} onClick={() => add(p.scenes[p.scenes.length - 1]?.id ?? null)}><Icon name="plus" size={16} /><span>Add scene</span></button>
      {dialogs}
    </div>
  )
}

function Card({ s, i, on, busy, items, live, drag, onDrag }: { s: Scene; i: number; on: boolean; busy: boolean; items: MenuItem[]; live: boolean; drag: boolean; onDrag: (over: 'start' | 'end') => void }) {
  const p = useProject()
  const [name, setName] = useState(false)
  const [time, setTime] = useState(false)
  const menu = items.map((it) => (it?.label === 'Rename' ? { ...it, run: () => setName(true) } : it))
  const open = () => { selectScene(s.id); player.pause(); setLayout('strip') }
  const keys = (e: KeyboardEvent<HTMLElement>) => {
    flipKeys(e)
    if (e.altKey && !busy && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); e.stopPropagation(); reorderScene(s.id, i + (e.key === 'ArrowRight' ? 1 : -1)) }
    if (e.key === 'Enter' && on) { e.preventDefault(); open() }
  }
  return (
    <article className="scene-card" data-scene={s.id} data-on={on || undefined} data-state={s.state} data-drag={drag || undefined} data-live={live || undefined} draggable={!busy && !name && !time} onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('reel/scene', s.id); onDrag('start') }} onDragEnd={() => onDrag('end')}>
      <span className="cel" style={{ aspectRatio: `${p.width} / ${p.height}` }}>
        {s.rev ? <Flip frames={frameUrls(p.id, s)} rest={((get().thumbs[s.id] ?? 6) + 0.5) / 12} alt="" /> : <Blank n={i + 1} s={s} onRetry={busy ? undefined : () => redrawScene(s.id)} />}
        {s.state === 'generating' && <i className="busy-line" />}
        <button type="button" className="card-cover" aria-label={`Scene ${i + 1}, ${s.name}. ${s.state === 'ready' ? 'Ready' : s.state}`} aria-pressed={on} onClick={() => selectScene(s.id)} onDoubleClick={open} onKeyDown={keys} />
        <span className="card-acts">
          {s.rev > 0 && <IconButton icon={live ? 'pause' : 'play'} label={live ? `Pause ${s.name}` : `Play ${s.name}`} onClick={() => (live ? player.pause() : playScene(s.id))} />}
          <IconButton icon="full" label={`Open ${s.name} in the filmstrip`} onClick={open} />
        </span>
      </span>
      <div className="scene-card-label">
        <span className="mono scene-n">{String(i + 1).padStart(2, '0')}</span>
        {name ? <TextField autoFocus value={s.name} aria-label="Scene name" maxLength={80} className="input" onSave={(v) => v.trim() && updateScene(s.id, { name: v.trim() })} onLeave={() => setName(false)} /> : <strong title={s.name}>{s.name}</strong>}
        <Menu label={`Actions for ${s.name}`} items={menu} size={16} />
      </div>
      <div className="scene-card-foot">
        {time ? <NumberField autoFocus label="s" value={s.duration} min={0.5} max={120} step={0.1} digits={1} onChange={() => {}} onDone={(v) => updateSceneDuration(s.id, v)} onLeave={() => setTime(false)} /> : <button type="button" className="mono time-btn" title="Change the length" disabled={busy} onClick={() => setTime(true)}>{s.duration.toFixed(1)} s</button>}
        <StateWord state={s.state} />
      </div>
    </article>
  )
}
/** The whole film at a glance, in order. */
export function Desk({ active }: { active: boolean }) {
  const p = useProject()
  const busy = useStudio((s) => s.live!.busy)
  const sceneId = useStudio((s) => s.sceneId)
  const playing = usePlayer((s) => s.playing)
  const size = useDesk((s) => s.size ?? s.fit)
  const { items, dialogs, add } = useSceneMenu()
  const [drag, setDrag] = useState<{ id: string; to: number | null } | null>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const cel = useRef<HTMLElement | null>(null)
  const wide = p.width / p.height
  const w = cardWidth(size, wide)
  useLayoutEffect(() => {
    const el = scroll.current!
    const fit = () => useDesk.setState({ fit: fitCards(p.scenes.length, wide, el.clientWidth - 40, el.clientHeight - 34) })
    fit()
    const o = new ResizeObserver(fit)
    o.observe(el)
    return () => o.disconnect()
  }, [p.scenes.length, wide])
  // The film waits, unseen, behind the selected card. It shows there while it plays, and glides from there to the other views.
  useLayoutEffect(() => { cel.current = scroll.current?.querySelector(`[data-scene="${sceneId}"] .cel`) ?? null }, [sceneId, p.scenes])
  useSpot('desk', cel, active, (r) => r, [sceneId, size, p.scenes.map((s) => s.id).join()])
  useLayoutEffect(() => {
    const el = scroll.current!
    el.scrollTop = useDesk.getState().scroll[p.id] ?? 0
    const c = el.querySelector(`[data-scene="${get().sceneId}"]`)
    if (c) { const a = c.getBoundingClientRect(); const b = el.getBoundingClientRect(); if (a.top < b.top || a.bottom > b.bottom) c.scrollIntoView({ block: 'center' }) }
  }, [])
  const track = () => {
    useDesk.setState((s) => ({ scroll: { ...s.scroll, [p.id]: scroll.current!.scrollTop } }))
    const floor = scroll.current!.closest('.floor')?.getBoundingClientRect()
    const a = cel.current?.getBoundingClientRect()
    if (!floor || !a || !active) return
    const b = scroll.current!.getBoundingClientRect()
    if (usePlayer.getState().playing && (a.top < b.top - 2 || a.bottom > b.bottom + 2)) player.pause()
    usePlace.setState({ rect: { x: a.x - floor.x, y: a.y - floor.y, w: a.width, h: a.height } })
  }
  const over = (clientX: number, clientY: number) => {
    const cards = [...scroll.current!.querySelectorAll<HTMLElement>('.scene-card')]
    let best = 0
    let gap = Infinity
    cards.forEach((c, i) => {
      const r = c.getBoundingClientRect()
      const d = Math.abs(clientY - (r.top + r.height / 2)) * 3 + Math.abs(clientX - (r.left + r.width / 2))
      if (d < gap) { gap = d; best = clientX > r.left + r.width / 2 ? i + 1 : i }
    })
    return best
  }
  const drop = () => { if (!drag || drag.to == null) return; const from = p.scenes.findIndex((s) => s.id === drag.id); reorderScene(drag.id, drag.to > from ? drag.to - 1 : drag.to); setDrag(null) }
  return (
    <div className="desk" ref={scroll} onScroll={track} onDragOver={(e) => { if (!drag) return; e.preventDefault(); const to = over(e.clientX, e.clientY); if (to !== drag.to) setDrag({ ...drag, to }) }} onDrop={(e) => { e.preventDefault(); drop() }}>
      <div className="desk-row" style={{ '--card': `${w}px` } as never}>
        {p.scenes.map((s, i) => (
          <div key={s.id} className="desk-cell">
            <button type="button" className="between" data-drop={(drag && drag.to === i) || undefined} disabled={busy} aria-label={i ? `Add a scene between ${p.scenes[i - 1].name} and ${s.name}` : 'Add a scene at the start'} title="Add a scene here" onClick={() => add(i ? p.scenes[i - 1].id : null)}><Icon name="plus" size={14} /></button>
            <Card s={s} i={i} on={s.id === sceneId} busy={busy} items={items(s)} live={playing && s.id === sceneId} drag={drag?.id === s.id} onDrag={(k) => setDrag(k === 'start' ? { id: s.id, to: null } : null)} />
            {i === p.scenes.length - 1 && <button type="button" className="between last" data-drop={(drag && drag.to === p.scenes.length) || undefined} disabled={busy} aria-label="Add a scene at the end" title="Add a scene here" onClick={() => add(s.id)}><Icon name="plus" size={14} /></button>}
          </div>
        ))}
      </div>
      {dialogs}
    </div>
  )
}
