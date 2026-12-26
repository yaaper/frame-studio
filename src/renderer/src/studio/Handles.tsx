import { useRef, useState, type PointerEvent as PE } from 'react'
import type { Layer, Override } from '../../../shared/model'
import { usePlace } from '../lib/place'
import { player, usePlayer, type Box } from '../lib/player'
import { draftOp, edit, set, useProject, useStudio } from '../lib/store'
import { Icon } from '../ui/icons'

type Mode = 'move' | 'size' | 'turn'
type LayerBase = Pick<Layer, 'x' | 'y' | 'width' | 'fontSize' | 'rotation'>
interface From { base: Override; layer: LayerBase | null }
interface Change { dx: number; dy: number; k: number; turn: number }
const isLayer = (id: string) => id.startsWith('layer:')
const still: Change = { dx: 0, dy: 0, k: 1, turn: 0 }
/** The same limits that the film has, so what is seen while dragging is what is kept. */
const within = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
const turned = (v: number) => (Math.abs(v) > 720 ? v % 360 : v)

/** Outlines and handles over the film. Everything here ends up as the same edit the inspector makes. */
export function Handles({ k }: { k: number }) {
  const p = useProject()
  const sel = useStudio((s) => s.sel)
  const busy = useStudio((s) => s.live!.busy)
  const boxes = usePlayer((s) => s.boxes)
  const boxScene = usePlayer((s) => s.boxScene)
  const playing = usePlayer((s) => s.playing)
  const outlines = usePlace((s) => s.outlines)
  const drag = useRef<{ mode: Mode; x: number; y: number; box: Box; moved: boolean; cx: number; cy: number; a0: number; from: From } | null>(null)
  const [shift, setShift] = useState<({ id: string } & Change) | null>(null)
  const scene = p.scenes.find((s) => s.id === boxScene)
  if (playing) return null

  const apply = (b: Box, c: Change, done: boolean, from: From) => {
    if (isLayer(b.id)) {
      const l = p.layers.find((x) => x.id === b.id.slice(6))
      if (!l || !from.layer) return
      const patch: Partial<LayerBase> = c.turn ? { rotation: turned(Math.round(from.layer.rotation + c.turn)) } : c.k !== 1 ? (l.kind === 'image' ? { width: within(Math.round(from.layer.width * c.k), 10, 4000) } : { fontSize: within(Math.round(from.layer.fontSize * c.k), 6, 600) }) : { x: within(Math.round(from.layer.x + c.dx), -4000, 4000), y: within(Math.round(from.layer.y + c.dy), -4000, 4000) }
      player.layer(l.id, { ...(patch.x != null ? { left: `${patch.x}px`, top: `${patch.y}px` } : {}), ...(patch.width ? { width: `${patch.width}px` } : {}), ...(patch.fontSize ? { fontSize: `${patch.fontSize}px` } : {}), ...(patch.rotation != null ? { transform: `translate(-50%,-50%) rotate(${patch.rotation}deg)` } : {}) })
      const op = { type: 'layer.patch' as const, id: l.id, patch }
      if (done) void edit(op, { live: true }); else draftOp(op)
      return
    }
    if (!scene) return
    const patch: Override = c.turn ? { rotation: turned(Math.round((from.base.rotation ?? 0) + c.turn)) } : c.k !== 1 ? { scale: within(+((from.base.scale ?? 1) * c.k).toFixed(3), 0.05, 10) } : { x: within(Math.round((from.base.x ?? 0) + c.dx), -4000, 4000), y: within(Math.round((from.base.y ?? 0) + c.dy), -4000, 4000) }
    player.override(scene.id, b.id, { ...from.base, ...patch })
    const op = { type: 'scene.override' as const, id: scene.id, element: b.id, patch }
    if (done) void edit(op, { live: true }); else draftOp(op)
  }
  const pick = (b: Box) => set({ sel: isLayer(b.id) ? { kind: 'layer', id: b.id.slice(6) } : { kind: 'element', id: b.id, sceneId: boxScene! } })
  const origin = (b: Box): From => { const l = isLayer(b.id) ? p.layers.find((x) => x.id === b.id.slice(6)) : null; return { base: { ...(scene?.overrides[b.id] ?? {}) }, layer: l ? { x: l.x, y: l.y, width: l.width, fontSize: l.fontSize, rotation: l.rotation } : null } }
  const down = (e: PE, b: Box, mode: Mode, fixed: boolean) => {
    if (e.button) return
    e.stopPropagation()
    pick(b)
    if (fixed) return
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    const r = (e.currentTarget as HTMLElement).closest('.box')!.getBoundingClientRect()
    const cx = r.x + r.width / 2
    const cy = r.y + r.height / 2
    drag.current = { mode, x: e.clientX, y: e.clientY, box: b, moved: false, cx, cy, a0: Math.atan2(e.clientY - cy, e.clientX - cx), from: origin(b) }
  }
  const move = (e: PE, done = false) => {
    const d = drag.current
    if (!d) return
    const dx = (e.clientX - d.x) / k
    const dy = (e.clientY - d.y) / k
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 3) { if (done) drag.current = null; return }
    d.moved = true
    let c = still
    if (d.mode === 'move') { const lock = e.shiftKey ? (Math.abs(dx) > Math.abs(dy) ? 'x' : 'y') : ''; c = { ...still, dx: lock === 'y' ? 0 : dx, dy: lock === 'x' ? 0 : dy } }
    if (d.mode === 'size') c = { ...still, k: Math.max(0.05, 1 + (dx / d.box.w + dy / d.box.h)) }
    if (d.mode === 'turn') { let deg = ((Math.atan2(e.clientY - d.cy, e.clientX - d.cx) - d.a0) * 180) / Math.PI; deg = ((deg + 540) % 360) - 180; c = { ...still, turn: e.shiftKey ? Math.round(deg / 15) * 15 : deg } }
    apply(d.box, c, done, d.from)
    setShift(done ? null : { id: d.box.id, ...c })
    if (done) { drag.current = null; setTimeout(() => player.look(boxScene), 30) }
  }
  const stop = { onPointerMove: (e: PE) => { e.stopPropagation(); move(e) }, onPointerUp: (e: PE) => { e.stopPropagation(); move(e, true) } }
  // Big things first, so small ones on top of them can still be picked.
  const list = boxes.filter((b) => b.w > 4 && b.h > 4 && (isLayer(b.id) || scene?.elements.some((e) => e.id === b.id && e.type !== 'background'))).sort((a, b) => b.w * b.h - a.w * a.h)
  return <>{list.map((b) => {
    const layer = isLayer(b.id) ? p.layers.find((l) => l.id === b.id.slice(6)) : undefined
    const on = sel?.kind === 'element' ? sel.id === b.id && sel.sceneId === boxScene : sel?.kind === 'layer' && b.id === `layer:${sel.id}`
    const s = shift?.id === b.id ? shift : null
    const locked = layer ? layer.locked : !!scene?.marks[b.id]?.locked
    const name = layer ? layer.name : (scene?.marks[b.id]?.name ?? scene?.elements.find((e) => e.id === b.id)?.name ?? b.id)
    const fixed = locked || busy
    const words = layer ? layer.kind === 'text' : b.text != null
    const w = b.w * (s?.k ?? 1) * k
    const h = b.h * (s?.k ?? 1) * k
    return (
      <button key={b.id} type="button" className="box" data-on={on || undefined} data-shown={outlines || undefined} data-fixed={fixed || undefined} data-low={(b.y + (s?.dy ?? 0)) * k < 10 || undefined} aria-label={`Select ${name}${locked ? ', locked' : ''}`}
        style={{ left: (b.x + (s?.dx ?? 0)) * k - (w - b.w * k) / 2, top: (b.y + (s?.dy ?? 0)) * k - (h - b.h * k) / 2, width: w, height: h, transform: s?.turn ? `rotate(${s.turn}deg)` : undefined }}
        onPointerDown={(e) => down(e, b, 'move', fixed)} onPointerMove={move} onPointerUp={(e) => move(e, true)}
        onDoubleClick={() => { if (words) setTimeout(() => document.querySelector<HTMLTextAreaElement>('.inspect .words')?.focus(), 30) }}
        onKeyDown={(e) => {
          const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
          if (!d) { if (e.key === 'Enter') pick(b); return }
          e.preventDefault(); e.stopPropagation(); pick(b)
          if (fixed) return
          const n = e.shiftKey ? 20 : 2
          apply(b, { ...still, dx: d[0] * n, dy: d[1] * n }, true, origin(b)); setTimeout(() => player.look(boxScene), 30)
        }}>
        <span className="box-name">{locked && <Icon name="lock" size={12} />}{name}{s?.turn ? <b>{Math.round(s.turn)}°</b> : null}</span>
        {on && !fixed && <><span className="box-size" title="Drag to resize" onPointerDown={(e) => down(e, b, 'size', false)} {...stop} /><span className="box-turn" title="Drag to rotate. Hold Shift for steps of 15°." onPointerDown={(e) => down(e, b, 'turn', false)} {...stop} /></>}
      </button>
    )
  })}</>
}
