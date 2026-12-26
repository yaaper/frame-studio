import { useEffect, useState, type ComponentProps, type KeyboardEvent, type ReactNode } from 'react'
import type { Scene } from '../../../shared/model'
import { THUMBS } from '../../../shared/timing'
import { Icon, type IconName } from './icons'
import { reel } from '../lib/host'

export const frameUrl = (projectId: string, s: { id: string; rev: number }, i = 6) => reel(`p-${projectId}`, `previews/${s.id}/r${s.rev}/${String(i).padStart(2, '0')}.jpg`)
export const frameUrls = (projectId: string, s: { id: string; rev: number }) => (s.rev > 0 ? Array.from({ length: THUMBS }, (_, i) => frameUrl(projectId, s, i)) : [])

/** One saved frame. While it is still being drawn it stays empty and looks again. */
export function Still({ src, ...rest }: { src: string } & ComponentProps<'img'>) {
  const [tries, setTries] = useState(0)
  const [bad, setBad] = useState(false)
  useEffect(() => { setTries(0); setBad(false) }, [src])
  useEffect(() => { if (bad && tries < 9) { const t = setTimeout(() => { setTries(tries + 1); setBad(false) }, 1400); return () => clearTimeout(t) } }, [bad, tries])
  return <img alt="" draggable={false} {...rest} src={tries ? `${src}?again=${tries}` : src} onError={() => setBad(true)} style={{ ...rest.style, visibility: bad ? 'hidden' : undefined }} />
}
/** The saved frames of a scene or film. Move across it, or press , and . to look through them. Only the one under the pointer loads more than a single frame. */
export function Flip({ frames, rest = 0.5, alt }: { frames: string[]; rest?: number; alt: string }) {
  const [on, setOn] = useState(false)
  const [i, setI] = useState<number | null>(null)
  const home = Math.min(frames.length - 1, Math.floor(rest * frames.length))
  const at = i ?? home
  return (
    <span className="flip" onPointerEnter={() => setOn(true)} onPointerLeave={() => { setI(null); setOn(false) }}
      onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setI(Math.min(frames.length - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * frames.length)))) }}
      ref={(el) => { if (el) (el as HTMLElement & { step?: (n: number) => void }).step = (n) => { setOn(true); setI((v) => ((v ?? home) + n + frames.length) % frames.length) } }}>
      {(on ? frames : [frames[home]]).map((f, k) => <Still key={f} src={f} alt={!on || k === at ? alt : ''} data-on={!on || k === at || undefined} />)}
      {on && i != null && <span className="flip-mark" style={{ '--at': (at + 1) / frames.length } as never} />}
    </span>
  )
}
export const flipKeys = (e: KeyboardEvent<HTMLElement>) => {
  if (e.key !== ',' && e.key !== '.') return
  const f = e.currentTarget.querySelector('.flip') as (HTMLElement & { step?: (n: number) => void }) | null
  f?.step?.(e.key === '.' ? 1 : -1)
}

export const STATE: Record<Scene['state'], { word: string; icon: IconName }> = {
  planned: { word: 'Planned', icon: 'dash' }, generating: { word: 'Generating', icon: 'pencil' }, ready: { word: 'Ready', icon: 'check' }, review: { word: 'Needs review', icon: 'flag' }, failed: { word: 'Failed', icon: 'warn' }
}
export const StateWord = ({ state }: { state: Scene['state'] }) => <span className="state" data-state={state}><Icon name={STATE[state].icon} size={14} />{STATE[state].word}</span>

/** What a scene shows before it has a drawing: its number and what will happen in it. */
export const Blank = ({ n, s, onRetry }: { n: number; s: Scene; onRetry?: () => void }) => (
  <span className="blank" data-state={s.state}>
    <span className="blank-n">{String(n).padStart(2, '0')}</span>
    <span className="blank-text">{s.state === 'failed' ? (s.problems[0] ?? 'This scene could not be drawn.') : s.plan?.picture || s.description}</span>
    {s.state !== 'failed' && s.plan?.words && <span className="blank-said">“{s.plan.words}”</span>}
    {s.state === 'failed' && onRetry && <button type="button" className="btn btn-plain" onClick={(e) => { e.stopPropagation(); onRetry() }}><span>Try again</span></button>}
  </span>
)
/** A film on the shelf. */
export function FilmCard({ name, meta, frames, onOpen, children, note }: { name: string; meta: ReactNode; frames: string[]; onOpen: () => void; children?: ReactNode; note?: string }) {
  return (
    <article className="card">
      <button type="button" className="card-hit" onClick={onOpen} onKeyDown={flipKeys} aria-label={`Open ${name}`}>
        <span className="cel">{frames.length ? <Flip frames={frames} alt="" /> : <span className="blank"><Icon name="film" size={26} /><span className="blank-text">{note ?? 'No scenes yet'}</span></span>}</span>
        <span className="card-label"><strong>{name}</strong><small>{meta}</small></span>
      </button>
      {children && <span className="card-tools">{children}</span>}
    </article>
  )
}
