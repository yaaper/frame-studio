import { useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Icon, type IconName } from './icons'

export function Button({ kind = 'plain', icon, busy, children, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'main' | 'plain' | 'quiet' | 'danger'; icon?: IconName; busy?: boolean }) {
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
export const Field = ({ label, children, hint, className = '' }: { label: string; children: ReactNode; hint?: ReactNode; className?: string }) => (
  <label className={`field ${className}`}><span className="field-name">{label}</span>{children}{hint && <small>{hint}</small>}</label>
)
/** Keeps what you type until you leave the field or press Enter, then saves once. */
export function TextField({ value, onSave, onLeave, multiline, ...rest }: { value: string; onSave: (v: string) => void; onLeave?: () => void; autoFocus?: boolean; multiline?: boolean; placeholder?: string; 'aria-label'?: string; rows?: number; disabled?: boolean; maxLength?: number; className?: string; id?: string }) {
  const [text, setText] = useState(value)
  const dirty = useRef(false)
  useEffect(() => { if (!dirty.current) setText(value) }, [value])
  const save = () => { if (dirty.current && text !== value) onSave(text); dirty.current = false; onLeave?.() }
  const props = { ...rest, value: text, onChange: (e: { target: { value: string } }) => { dirty.current = true; setText(e.target.value) }, onBlur: save }
  return multiline ? <textarea className="input" {...props} /> : <input className="input" {...props} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { dirty.current = false; setText(value); e.currentTarget.blur() } }} />
}
/** A number you can type, step with arrows, or drag sideways. */
export function NumberField({ value, onChange, onDone, min = -9999, max = 9999, step = 1, digits = 0, unit = '', label, disabled, autoFocus, onLeave }: { autoFocus?: boolean; onLeave?: () => void; value: number; onChange: (v: number) => void; onDone: (v: number) => void; min?: number; max?: number; step?: number; digits?: number; unit?: string; label: string; disabled?: boolean }) {
  const [text, setText] = useState<string | null>(null)
  const drag = useRef<{ x: number; from: number; moved: boolean; last: number } | null>(null)
  const fit = (v: number) => +Math.min(max, Math.max(min, v)).toFixed(digits)
  const shown = text ?? `${value.toFixed(digits)}`
  const finish = () => { onLeave?.(); if (text == null) return; const v = parseFloat(text.replace(',', '.')); setText(null); if (Number.isFinite(v) && fit(v) !== value) onDone(fit(v)) }
  return (
    <span className="number" data-disabled={disabled || undefined}>
      <span className="number-name" onPointerDown={(e) => { if (disabled) return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, from: value, moved: false, last: value } }}
        onPointerMove={(e) => { const d = drag.current; if (!d) return; const dx = e.clientX - d.x; if (Math.abs(dx) > 2) d.moved = true; if (d.moved) { d.last = fit(d.from + Math.round(dx / 2) * step); onChange(d.last) } }}
        onPointerUp={() => { const d = drag.current; drag.current = null; if (d?.moved) onDone(d.last) }}>{label}</span>
      <input className="input" inputMode="decimal" aria-label={label} autoFocus={autoFocus} disabled={disabled} value={shown} onFocus={(e) => { setText(shown); e.currentTarget.select() }} onChange={(e) => setText(e.target.value)} onBlur={finish}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const v = fit((parseFloat(shown) || 0) + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1)); setText(v.toFixed(digits)); onDone(v) }
        }} />
      {unit && <span className="number-unit">{unit}</span>}
    </span>
  )
}
export function Slider({ label, value, min, max, step, onChange, onDone, show, disabled }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; onDone: (v: number) => void; show: (v: number) => string; disabled?: boolean }) {
  const [held, setHeld] = useState<number | null>(null)
  const v = held ?? value
  const end = () => { if (held != null) { onDone(held); setHeld(null) } }
  return (
    <label className="slider">
      <span className="field-name">{label}</span><output>{show(v)}</output>
      <input type="range" aria-label={label} min={min} max={max} step={step} value={v} disabled={disabled} style={{ '--at': `${((v - min) / (max - min)) * 100}%` } as never} onChange={(e) => { setHeld(+e.target.value); onChange(+e.target.value) }} onPointerUp={end} onKeyUp={end} onBlur={end} />
    </label>
  )
}
export const Select = ({ value, onChange, children, label, disabled }: { value: string; onChange: (v: string) => void; children: ReactNode; label: string; disabled?: boolean }) => (
  <span className="select"><select aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>{children}</select><Icon name="down" size={14} /></span>
)
export function Menu({ items, label, icon = 'more', size }: { size?: number; items: ({ label: string; icon?: IconName; danger?: boolean; disabled?: boolean; run: () => void } | null)[]; label: string; icon?: IconName }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!open) return
    const l = list.current!
    const r = l.getBoundingClientRect()
    if (r.right > innerWidth - 8) l.dataset.end = ''
    if (r.bottom > innerHeight - 8) l.dataset.up = ''
    l.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    addEventListener('pointerdown', away, true)
    return () => removeEventListener('pointerdown', away, true)
  }, [open])
  return (
    <div className="menu" ref={box} onKeyDown={(e) => {
      if (!open) return
      if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); box.current?.querySelector('button')?.focus() }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const all = [...list.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
        all[(all.indexOf(document.activeElement as HTMLButtonElement) + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus()
      }
    }}>
      <IconButton icon={icon} size={size} label={label} aria-haspopup="menu" aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen(!open) }} />
      {open && <div className="menu-list" role="menu" ref={list}>{items.map((it, i) => it ? <button key={i} type="button" role="menuitem" disabled={it.disabled} data-danger={it.danger || undefined} onClick={() => { setOpen(false); it.run() }}>{it.icon && <Icon name={it.icon} size={16} />}{it.label}</button> : <hr key={i} />)}</div>}
    </div>
  )
}
export function Dialog({ title, onClose, children, wide, locked }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; locked?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current!; d.showModal(); return () => d.close() }, [])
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
  const done = () => { if (held && held !== value) onDone(held); setHeld(null) }
  return (
    <span className="color"><span className="field-name">{label}</span>
      {value && onClear && !disabled && <IconButton icon="close" size={14} label={`Clear ${label.toLowerCase()}`} onClick={onClear} />}
      <code>{held ?? value ?? empty}</code>
      <input type="color" aria-label={label} disabled={disabled} value={held ?? value ?? '#888888'} data-empty={!value && !held ? '' : undefined} onInput={(e) => { setHeld(e.currentTarget.value); onLive?.(e.currentTarget.value) }} onChange={() => {}} onBlur={done} ref={(el) => { if (el) el.onchange = () => { const v = el.value; setHeld(null); if (v !== value) onDone(v) } }} />
    </span>
  )
}
