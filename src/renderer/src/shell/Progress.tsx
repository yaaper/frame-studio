import { selectScene } from '../lib/actions'
import { attempt } from '../lib/bridge'
import { edit, get, goSettings, openProject, set, useStudio, type Job } from '../lib/store'
import { Button, IconButton } from '../ui/controls'
import { Icon } from '../ui/icons'
import { ask } from './filmMenu'

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
/** What is left to do, counted and never guessed. */
export function leftOf(j: Job): string {
  if (j.notes > 0) return `${plural(j.notes, 'note')} left`
  if (j.stage === 'story') return 'Story and plan'
  if (j.stage === 'review') return 'Looking at every scene once more'
  if (j.scenes && j.ready < j.scenes) return `${j.ready} of ${plural(j.scenes, 'scene')} drawn`
  return ''
}
const CLAUDE = { missing: 'Claude Code not found', outdated: 'Claude Code needs an update', 'signed-out': 'Nobody is signed in to Claude', error: 'Claude has a problem' } as const
/** The last thing Claude said, until it is put away. */
function useMessage() {
  const p = useStudio((s) => s.live?.project)
  const read = useStudio((s) => s.readNote)
  // A question is asked right under the title bar, and needs no second place.
  if (!p || p.gen.ask) return null
  const i = p.notes.findIndex((n) => n.id === read)
  const n = p.notes.slice(i + 1).filter((x) => x.from === 'studio').at(-1)
  // The answer to a note stands at that note already.
  if (!n || (p.wishes ?? []).some((w) => w.note && w.note === n.to)) return null
  return { n, back: n.changes.filter((c) => p.scenes.find((s) => s.id === c.sceneId)?.rev === c.to), away: () => set({ readNote: p.notes.filter((x) => x.from === 'studio').at(-1)?.id ?? null }) }
}
/** What Claude is doing. It always has the same place: the lower left corner. `slim` is for a side bar that is folded, `flat` for the status bar. */
export function Progress({ slim, flat }: { slim?: boolean; flat?: boolean }) {
  const jobs = useStudio((s) => s.jobs)
  const claude = useStudio((s) => s.claude)
  const here = useStudio((s) => s.live?.project.id)
  const message = useMessage()
  const list = Object.values(jobs).sort((a, b) => Number(b.id === here) - Number(a.id === here))
  const j = list[0]
  if (j) {
    const text = j.activity?.text ?? 'Getting ready'
    const left = leftOf(j)
    const show = async () => { if (j.id !== here || get().page !== 'film') await openProject(j.id); const s = j.activity?.sceneId; if (s && get().live?.project.scenes.some((x) => x.id === s)) selectScene(s) }
    const more = list.length > 1 ? `and ${plural(list.length - 1, 'other film')}` : ''
    const about = [j.id !== here && j.name, left, more].filter(Boolean).join(', ')
    return (
      <div className="doing" data-slim={slim || undefined} data-flat={flat || undefined} data-on role="status">
        <button type="button" className="doing-main" title={slim ? `${text}. ${about}` : 'Show it'} aria-label={slim ? `${text}. ${about}` : undefined} onClick={() => void show()}>
          <i className="doing-dot" aria-hidden="true" />
          {!slim && <span><strong>{text}</strong>{about && <small>{about}</small>}</span>}
          {slim && j.scenes > 0 && <small className="num">{j.ready}/{j.scenes}</small>}
        </button>
        {slim ? <IconButton icon="stop" size={14} label="Stop" title={`Stop. ${text}`} onClick={() => void attempt('project.stop', { id: j.id })} /> : <span className="doing-acts"><Button kind="quiet" onClick={() => ask({ kind: 'log' })}>Details</Button><Button icon="stop" onClick={() => void attempt('project.stop', { id: j.id })}>Stop</Button></span>}
      </div>
    )
  }
  if (claude.state !== 'ready' && claude.state !== 'checking') return (
    <div className="doing" data-slim={slim || undefined} data-flat={flat || undefined} data-tone="bad" role="status"><button type="button" className="doing-main" title={claude.detail || CLAUDE[claude.state]} aria-label={CLAUDE[claude.state]} onClick={() => goSettings('claude')}><Icon name="warn" size={16} />{!slim && <span><strong>{CLAUDE[claude.state]}</strong><small>Open settings</small></span>}</button></div>
  )
  if (message && !slim) {
    const { n, back, away } = message
    const failed = n.status === 'failed'
    return (
      <div className="doing" data-flat={flat || undefined} data-tone={failed ? 'bad' : 'done'} role="status">
        <button type="button" className="doing-main" title={n.text} onClick={() => ask({ kind: 'past' })}><Icon name={failed ? 'warn' : 'check'} size={16} /><span><em>{n.text}</em></span></button>
        <span className="doing-acts">{back.length > 0 && <Button icon="undo" onClick={async () => { for (const c of back) await edit({ type: 'scene.rev', id: c.sceneId, rev: c.from }); away() }}>Undo</Button>}<IconButton icon="close" size={15} label="Put this away" onClick={away} /></span>
      </div>
    )
  }
  return <div className="doing" data-slim={slim || undefined} data-flat={flat || undefined} role="status" title={slim ? 'Claude is ready' : undefined}><span className="doing-main"><i className="doing-dot" data-tone={claude.state === 'ready' ? 'ok' : undefined} aria-hidden="true" />{slim ? <span className="sr">Claude is ready</span> : <span>{claude.state === 'ready' ? 'Claude is ready' : 'Looking for Claude'}</span>}</span></div>
}
