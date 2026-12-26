import { useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode } from 'react'
import { create } from 'zustand'
import { Icon, type IconName } from './icons'

export function Button({ kind = 'plain', icon, busy, children, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'main' | 'send' | 'plain' | 'quiet' | 'danger'; icon?: IconName; busy?: boolean }) {
  return (
    <button type="button" className={`btn btn-${kind} ${className}`} aria-busy={busy || undefined} {...rest} disabled={rest.disabled || busy}>
      {icon && <Icon name={icon} size={16} />}
      {children != null && <span>{children}</span>}
    </button>
  )
}
export const IconButton = ({ icon, label, size = 18, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string; size?: number }) => (
  <button type="button" className={`icon-btn ${className}`} aria-label={label} title={label} {...rest}><Icon name={icon} size={size} /></button>
)
/** A click gives the arrow keys back to the film. Reached by keyboard, the arrows choose. */
export function Segments<T extends string | number>({ value, options, onChange, label, className = '', disabled }: { value: T; options: { value: T; label: ReactNode; title?: string; disabled?: boolean }[]; onChange: (v: T) => void; label: string; className?: string; disabled?: boolean }) {
  const name = useId()
  return (
    <div className={`segments ${className}`} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <label key={String(o.value)} title={o.title} data-on={o.value === value || undefined} data-off={disabled || o.disabled || undefined}>
          <input type="radio" name={name} disabled={disabled || o.disabled} checked={o.value === value} onChange={() => onChange(o.value)} onClick={(e) => { if (e.detail > 0) e.currentTarget.blur() }} />
          <span>{o.label}</span>
        </label>
      ))}
    </div>
  )
}
export const Switch = ({ on, onChange, children, hint, disabled }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode; hint?: string; disabled?: boolean }) => (
  <label className="switch" data-off={disabled || undefined}>
    <input type="checkbox" role="switch" disabled={disabled} checked={on} onChange={(e) => onChange(e.target.checked)} />
    <span className="switch-slot" aria-hidden="true"><i /></span>
    <span>{children}{hint && <small>{hint}</small>}</span>
  </label>
)
/** `group` is for a name over several buttons: a click on the name must not press the first of them. */
export function Field({ label, children, hint, className = '', group }: { label: string; children: ReactNode; hint?: ReactNode; className?: string; group?: boolean }) {
  const Box = group ? 'div' : 'label'
  return <Box className={`field ${className}`}><span className="field-name">{label}</span>{children}{hint && <small>{hint}</small>}</Box>
}
/** Saves what is in a field also when the field goes away under the hands, for example because the film plays on into the next scene. */
function useLast(save: () => void) {
  const last = useRef(save)
  last.current = save
  useEffect(() => () => last.current(), [])
}
/** A press anywhere else saves the field first, before that press selects something else and the form is about another thing. */
export const pressSaves = (e: globalThis.PointerEvent) => { const a = document.activeElement; if (a instanceof HTMLElement && a.matches('[data-saves]') && a !== e.target) a.blur() }
/** Keeps what you type until you leave the field or press Enter, then saves once. */
export function TextField({ value, onSave, onLeave, multiline, ...rest }: { value: string; onSave: (v: string) => void; onLeave?: () => void; autoFocus?: boolean; multiline?: boolean; placeholder?: string; 'aria-label'?: string; rows?: number; disabled?: boolean; maxLength?: number; className?: string; id?: string }) {
  const [text, setText] = useState(value)
  const dirty = useRef(false)
  useEffect(() => { if (!dirty.current) setText(value) }, [value])
  const keep = () => { if (dirty.current && text !== value) onSave(text); dirty.current = false }
  const save = () => { keep(); onLeave?.() }
  useLast(keep)
  const props = { ...rest, 'data-saves': '', value: text, onChange: (e: { target: { value: string } }) => { dirty.current = true; setText(e.target.value) }, onBlur: save }
  return multiline ? <textarea className="input" {...props} /> : <input className="input" {...props} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { dirty.current = false; setText(value); e.currentTarget.blur() } }} />
}
/** A number you can type, step with arrows, or drag sideways. */
export function NumberField({ value, onChange, onDone, min = -9999, max = 9999, step = 1, digits = 0, unit = '', label, disabled, autoFocus, onLeave }: { autoFocus?: boolean; onLeave?: () => void; value: number; onChange: (v: number) => void; onDone: (v: number) => void; min?: number; max?: number; step?: number; digits?: number; unit?: string; label: string; disabled?: boolean }) {
  const [text, setText] = useState<string | null>(null)
  const drag = useRef<{ x: number; from: number; moved: boolean; last: number } | null>(null)
  const fit = (v: number) => +Math.min(max, Math.max(min, v)).toFixed(digits)
  const shown = text ?? `${value.toFixed(digits)}`
  const typed = useRef(false)
  const keep = () => { if (text == null || !typed.current) return; typed.current = false; const v = parseFloat(text.replace(',', '.')); if (Number.isFinite(v) && fit(v) !== value) onDone(fit(v)) }
  const finish = () => { onLeave?.(); keep(); setText(null) }
  useLast(keep)
  return (
    <span className="number" data-disabled={disabled || undefined}>
      <span className="number-name" onPointerDown={(e) => { if (disabled) return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, from: value, moved: false, last: value } }}
        onPointerMove={(e) => { const d = drag.current; if (!d) return; const dx = e.clientX - d.x; if (Math.abs(dx) > 2) d.moved = true; if (d.moved) { d.last = fit(d.from + Math.round(dx / 2) * step); onChange(d.last) } }}
        onPointerUp={() => { const d = drag.current; drag.current = null; if (d?.moved) onDone(d.last) }}>{label}</span>
      <input className="input" data-saves="" inputMode="decimal" aria-label={label} autoFocus={autoFocus} disabled={disabled} value={shown} onFocus={(e) => { setText(shown); e.currentTarget.select() }} onChange={(e) => { typed.current = true; setText(e.target.value) }} onBlur={finish}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const v = fit((parseFloat(shown) || 0) + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1)); typed.current = false; setText(v.toFixed(digits)); onDone(v) }
        }} />
      {unit && <span className="number-unit">{unit}</span>}
    </span>
  )
}
export function Slider({ label, value, min, max, step, onChange, onDone, show, disabled }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; onDone: (v: number) => void; show: (v: number) => string; disabled?: boolean }) {
  const [held, setHeld] = useState<number | null>(null)
  // The hand can let go before the last step was drawn.
  const now = useRef<number | null>(null)
  const v = held ?? value
  const end = () => { const n = now.current; now.current = null; if (n != null) { onDone(n); setHeld(null) } }
  return (
    <label className="slider">
      <span className="field-name">{label}</span><output>{show(v)}</output>
      <input type="range" aria-label={label} min={min} max={max} step={step} value={v} disabled={disabled} style={{ '--at': `${((v - min) / (max - min)) * 100}%` } as never} onChange={(e) => { now.current = +e.target.value; setHeld(now.current); onChange(now.current) }} onPointerUp={end} onKeyUp={end} onBlur={end} />
    </label>
  )
}
export const Select = ({ value, onChange, children, label, disabled }: { value: string; onChange: (v: string) => void; children: ReactNode; label: string; disabled?: boolean }) => (
  <span className="select"><select aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>{children}</select><Icon name="down" size={14} /></span>
)
export type MenuItem = { label: string; icon?: IconName; keys?: string; danger?: boolean; disabled?: boolean; run: () => void } | null
interface Anchor { left: number; right: number; top: number; bottom: number }
/** The list of a menu. It lies over everything, stays inside the window, and gives the keyboard back to where it came from. `owner` is what opened it: a second press there closes it. */
export function MenuList({ items, at, onClose, label, more, owner }: { items: MenuItem[]; at: Anchor; onClose: () => void; label: string; more?: (e: KeyboardEvent) => void; owner?: HTMLElement | null }) {
  const list = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const l = list.current!
    const was = document.activeElement as HTMLElement | null
    l.showPopover()
    const r = l.getBoundingClientRect()
    l.style.left = `${Math.max(8, at.left + r.width > innerWidth - 8 ? at.right - r.width : at.left)}px`
    l.style.top = `${at.bottom + 4 + r.height > innerHeight - 8 ? Math.max(8, at.top - 4 - r.height) : at.bottom + 4}px`
    l.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true })
    const away = (e: PointerEvent) => { if (!l.contains(e.target as Node) && !owner?.contains(e.target as Node)) onClose() }
    addEventListener('pointerdown', away, true)
    addEventListener('blur', onClose)
    addEventListener('resize', onClose)
    return () => { removeEventListener('pointerdown', away, true); removeEventListener('blur', onClose); removeEventListener('resize', onClose); if (l.contains(document.activeElement)) was?.focus?.({ preventScroll: true }) }
  }, [])
  return (
    <div className="menu-list" popover="manual" role="menu" aria-label={label} ref={list} onContextMenu={(e) => e.preventDefault()} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => {
      const all = [...list.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
      const to = { ArrowDown: 1, ArrowUp: -1 }[e.key]
      if (to) { e.preventDefault(); all[(all.indexOf(document.activeElement as HTMLButtonElement) + to + all.length) % all.length]?.focus() }
      if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); all.at(e.key === 'Home' ? 0 : -1)?.focus() }
      if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); onClose() }
      more?.(e)
      e.stopPropagation()
    }}>{items.map((it, i) => (it ? <button key={i} type="button" role="menuitem" disabled={it.disabled} data-danger={it.danger || undefined} onClick={() => { onClose(); it.run() }}>{it.icon && <Icon name={it.icon} size={16} />}<span>{it.label}</span>{it.keys && <kbd aria-hidden="true">{it.keys}</kbd>}</button> : <hr key={i} />))}</div>
  )
}
/** What is in the menu is worked out when it opens, so that it knows where the film stands then. */
export function Menu({ items, label, icon = 'more', size, children, className }: { size?: number; items: MenuItem[] | (() => MenuItem[]); label: string; icon?: IconName; children?: ReactNode; className?: string }) {
  const [at, setAt] = useState<{ box: Anchor; items: MenuItem[] } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const open = at !== null
  const flip = (e: { stopPropagation(): void }) => { e.stopPropagation(); setAt(open ? null : { box: box.current!.getBoundingClientRect(), items: typeof items === 'function' ? items() : items }) }
  return (
    <div className="menu" ref={box}>
      {children ? <button type="button" className={className} aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={flip}>{children}</button> : <IconButton icon={icon} size={size} label={label} aria-haspopup="menu" aria-expanded={open} onClick={flip} />}
      {at && <MenuList items={at.items} at={at.box} label={label} owner={box.current?.querySelector('button')} onClose={() => setAt(null)} />}
    </div>
  )
}
/** The menu of a right click, wherever that was. There is only one. */
const usePopped = create<{ items: MenuItem[] | null; x: number; y: number }>(() => ({ items: null, x: 0, y: 0 }))
export const popMenu = (e: { preventDefault(): void; clientX: number; clientY: number }, items: MenuItem[]) => { e.preventDefault(); usePopped.setState({ items: null }); setTimeout(() => usePopped.setState({ items, x: e.clientX, y: e.clientY })) }
export function Popped() {
  const { items, x, y } = usePopped()
  return items ? <MenuList items={items} at={{ left: x, right: x, top: y, bottom: y - 4 }} label="Actions" onClose={() => usePopped.setState({ items: null })} /> : null
}
/** The dialogs that are open. Messages are shown in the top one, because nothing outside it can be seen well or reached. */
export const useOnTop = create<{ list: HTMLElement[] }>(() => ({ list: [] }))
export const onTop = (d: HTMLElement) => { useOnTop.setState((s) => ({ list: [...s.list, d] })); return () => useOnTop.setState((s) => ({ list: s.list.filter((x) => x !== d) })) }
export function Dialog({ title, onClose, children, wide, locked }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; locked?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  // The keyboard starts in the first field, or on the first answer when there is nothing to write. Afterwards it goes back to where it was.
  useLayoutEffect(() => {
    const d = ref.current!
    d.showModal()
    const field = d.querySelector<HTMLInputElement>('.dialog-box > :not(header) :is(textarea, input:not([type=checkbox], [type=radio]))')
    const first = field ?? d.querySelector<HTMLElement>('.dialog-box footer button:not(:disabled)') ?? d.querySelector<HTMLElement>('.dialog-box > :not(header) button:not(:disabled)')
    first?.focus()
    const off = onTop(d)
    return () => { off(); d.close() }
  }, [])
  return (
    <dialog ref={ref} className="dialog" data-wide={wide || undefined} aria-label={title} onCancel={(e) => { e.preventDefault(); if (!locked) onClose() }} onPointerDown={(e) => { if (e.target === ref.current && !locked) onClose() }}>
      <div className="dialog-box">
        <header><h2>{title}</h2>{!locked && <IconButton icon="close" label="Close" onClick={onClose} />}</header>
        {children}
      </div>
    </dialog>
  )
}
export function Confirm({ title, body, action, onYes, onClose }: { title: string; body: string; action: string; onYes: () => void; onClose: () => void }) {
  return <Dialog title={title} onClose={onClose}><p className="dialog-text">{body}</p><footer><Button onClick={onClose} autoFocus>Keep it</Button><Button kind="danger" onClick={() => { onYes(); onClose() }}>{action}</Button></footer></Dialog>
}

const shut = new Set<string>(JSON.parse(localStorage.getItem('sections') ?? '[]'))
/** A part of a panel that folds away, and stays folded the next time. */
export function Section({ name, id = name, children, tools }: { name: string; id?: string; children: ReactNode; tools?: ReactNode }) {
  const [open, setOpen] = useState(!shut.has(id))
  const flip = () => { if (open) shut.add(id); else shut.delete(id); localStorage.setItem('sections', JSON.stringify([...shut])); setOpen(!open) }
  return (
    <section className="section" data-open={open || undefined}>
      <header><button type="button" aria-expanded={open} onClick={flip}><Icon name="right" size={14} />{name}</button>{tools}</header>
      {open && <div className="section-body">{children}</div>}
    </section>
  )
}
export const ColorField = ({ value, onDone, onLive, onClear, label, empty = 'As drawn', disabled }: { value: string | undefined | null; label: string; empty?: string; disabled?: boolean; onDone: (v: string) => void; onLive?: (v: string) => void; onClear?: () => void }) => {
  const [held, setHeld] = useState<string | null>(null)
  // While a colour is being chosen the film shows it already. Whether anything changed is told by the colour from before that.
  const from = useRef<{ was: string | null | undefined } | null>(null)
  const done = (v: string | null) => { const f = from.current; from.current = null; setHeld(null); if (v && f && v !== f.was) onDone(v) }
  return (
    <span className="color"><span className="field-name">{label}</span>
      {value && onClear && !disabled && <IconButton icon="close" size={14} label={`Clear ${label.toLowerCase()}`} onClick={onClear} />}
      <code>{held ?? value ?? empty}</code>
      <input type="color" aria-label={label} disabled={disabled} value={held ?? value ?? '#888888'} data-empty={!value && !held ? '' : undefined} onInput={(e) => { from.current ??= { was: value }; setHeld(e.currentTarget.value); onLive?.(e.currentTarget.value) }} onChange={() => {}} onBlur={() => done(held)} ref={(el) => { if (el) el.onchange = () => { from.current ??= { was: value }; done(el.value) } }} />
    </span>
  )
}
