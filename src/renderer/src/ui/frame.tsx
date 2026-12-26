import { useEffect, useState, type ComponentProps, type KeyboardEvent } from 'react'
import type { ProjectCard } from '../../../shared/api'
import type { Scene } from '../../../shared/model'
import { mmss, stillAt, THUMBS } from '../../../shared/timing'
import { reel } from '../lib/host'
import { Icon, type IconName } from './icons'

type Drawn = Pick<Scene, 'id' | 'rev' | 'duration' | 'authored' | 'fit' | 'show'>
/** The saved frame of what is seen t seconds into a scene. */
export const stillUrl = (projectId: string, s: Drawn, t: number, rev = s.rev) => reel(`p-${projectId}`, `previews/${s.id}/r${rev}/${String(stillAt(s, t)).padStart(2, '0')}.jpg`)
/** One of the twelve small frames of a scene, spread evenly over its time. */
export const frameUrl = (projectId: string, s: Drawn, i = 6) => stillUrl(projectId, s, ((i + 0.5) / THUMBS) * s.duration)

/** One saved frame. While it is still being drawn its place stays empty, and it looks again: soon at first, later now and then. */
export function Still({ src, ...rest }: { src: string } & ComponentProps<'img'>) {
  const [tries, setTries] = useState(0)
  const [seen, setSeen] = useState(false)
  const [bad, setBad] = useState(false)
  useEffect(() => { setTries(0); setBad(false) }, [src])
  useEffect(() => { if (bad && tries < 40) { const t = setTimeout(() => { setTries(tries + 1); setBad(false) }, tries < 8 ? 1400 : 8000); return () => clearTimeout(t) } }, [bad, tries])
  // Unpacked aside, so that many of them at once never hold up what moves.
  return <img alt="" draggable={false} decoding="async" {...rest} src={tries ? `${src}?again=${tries}` : src} onLoad={() => setSeen(true)} onError={() => { setBad(true); setSeen(false) }} style={{ ...rest.style, visibility: seen ? undefined : 'hidden' }} />
}
/** The saved frames of a scene or film. Move across it, or press , and . to look through them. Only the one under the pointer loads more than a single frame. */
export function Flip({ frames, rest = 0.3, alt }: { frames: string[]; rest?: number; alt: string }) {
  const [on, setOn] = useState(false)
  const [i, setI] = useState<number | null>(null)
  const home = Math.min(frames.length - 1, Math.floor(rest * frames.length))
  const at = i ?? home
  return (
    <span className="flip" onPointerEnter={() => setOn(true)} onPointerLeave={() => { setI(null); setOn(false) }}
      onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setI(Math.min(frames.length - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * frames.length)))) }}
      ref={(el) => { if (el) (el as HTMLElement & { step?: (n: number) => void }).step = (n) => { setOn(true); setI((v) => ((v ?? home) + n + frames.length) % frames.length) } }}>
      {(on ? frames : [frames[home]]).map((f, k) => <Still key={f} src={f} decoding={on ? 'sync' : 'async'} alt={!on || k === at ? alt : ''} data-on={!on || k === at || undefined} />)}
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
  planned: { word: 'Planned', icon: 'dash' }, generating: { word: 'Being drawn', icon: 'pencil' }, ready: { word: 'Ready', icon: 'check' }, review: { word: 'Needs a look', icon: 'flag' }, failed: { word: 'Not drawn', icon: 'warn' }
}
export const StateWord = ({ state }: { state: Scene['state'] }) => <span className="state" data-state={state}><Icon name={STATE[state].icon} size={14} />{STATE[state].word}</span>
/** What will be seen in a scene, as long as there is no drawing of it. */
export const planOf = (s: Scene) => (s.state === 'failed' ? (s.problems[0] ?? 'This scene could not be drawn.') : s.plan?.picture || s.description)

/** The picture that stands for a film in lists. */
export const coverOf = (p: Pick<ProjectCard, 'frames'>) => p.frames[Math.floor(p.frames.length * 0.3)] ?? null
export const isWide = (p: { width: number; height: number }) => p.width > p.height * 1.15
/** Where a film stands, in a few words. A finished one says how long it is. */
export function filmState(p: ProjectCard): string {
  if (p.stage === 'plan') return 'Plan is ready'
  if (p.stage === 'failed' || p.stage === 'cancelled') return p.scenes ? `Stopped, ${p.ready} of ${p.scenes} drawn` : 'Stopped'
  if (['story', 'idle'].includes(p.stage) && !p.ready) return 'Being planned'
  if (['scenes', 'review'].includes(p.stage)) return `Being drawn, ${p.ready} of ${p.scenes}`
  return mmss(p.seconds).replace(/^0/, '')
}
