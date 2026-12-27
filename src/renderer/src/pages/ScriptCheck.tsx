import { useRef, type ReactNode } from 'react'
import type { StudyFact, StudyPart } from '../../../shared/api'
import { attempt } from '../lib/bridge'
import { fits, hookFits, measure, once, scriptOf, typed, type Checked } from '../lib/study'
import { patchStudy, useStudio } from '../lib/store'
import { Button, Switch } from '../ui/controls'
import { Icon } from '../ui/icons'
import type { useCheck, useDrawFilm } from './composer'

const STATE: Record<StudyFact['state'], string> = { confirmed: 'Confirmed', disputed: 'Sources disagree', wrong: 'Looks wrong', unsure: 'Not checked' }
const host = (url: string) => url.replace(/^https:\/\/(www\.)?/, '').split(/[/?#]/)[0]

function Section({ title, part, children }: { title: string; part?: StudyPart; children?: ReactNode }) {
  return (
    <section className="chk-part" aria-label={title}>
      <h2>{part && <Icon name={part.ok ? 'check' : 'flag'} size={17} data-ok={part.ok || undefined} />}{title}</h2>
      {part && <p>{part.says}</p>}
      {children}
    </section>
  )
}
/** Before a film is made: what the script does well, what to change, whether its facts hold, and how people will find it. Every change is a choice. */
export function ScriptCheck({ check, film }: { check: ReturnType<typeof useCheck>; film: ReturnType<typeof useDrawFilm> }) {
  const c = useStudio((s) => s.study)!
  const d = useStudio((s) => s.draft)
  const box = useRef<HTMLTextAreaElement>(null)
  const s = c.data
  const text = scriptOf(c)
  const m = d.narration ? measure(text) : null
  const change = (p: Partial<Checked>) => patchStudy((x) => ({ ...x, ...p }))
  const flip = (i: number) => change({ used: c.used.includes(i) ? c.used.filter((x) => x !== i) : [...c.used, i] })
  const open = s.fixes.map((_, i) => i).filter((i) => fits(c, i) && !c.used.includes(i))
  /** Marks the words in the text, in the middle of the box. */
  const show = (quote: string) => {
    const at = once(text, quote); const b = box.current
    if (!at || !b) return
    b.focus(); b.setSelectionRange(...at)
    b.scrollTop = (at[0] / text.length) * b.scrollHeight - b.clientHeight / 2
  }
  const fixes = (part: 'opening' | 'middle' | 'ending') => {
    const l = s.fixes.map((f, i) => ({ f, i })).filter((x) => x.f.part === part)
    return l.length > 0 && <ul className="chk-fixes">{l.map(({ f, i }) => {
      const [used, past] = [c.used.includes(i), c.past.includes(i)]
      return (
        <li key={i} data-used={used || past || undefined}>
          <p><button type="button" className="chk-quote" title="Show it in the script" disabled={used || !once(text, f.quote)} onClick={() => show(f.quote)}><del>{f.quote}</del></button>{f.instead && <ins>{f.instead}</ins>}</p>
          <div><small>{f.instead ? '' : 'Cut it: '}{f.why}</small>{past ? <span className="now"><Icon name="check" size={15} />In your script</span> : used ? <Button kind="quiet" icon="undo" onClick={() => flip(i)}>Take it back</Button> : <Button disabled={!fits(c, i)} title={fits(c, i) ? undefined : 'These words are not in the script any more'} onClick={() => flip(i)}>{f.instead ? 'Use this' : 'Cut it'}</Button>}</div>
        </li>)
    })}</ul>
  }
  // Only what no voice can put right is worth a warning.
  const long = m && m.quick > d.seconds * 1.05
  const short = m && m.calm < d.seconds * 0.75
  return (
    <form className="chk" onSubmit={(e) => { e.preventDefault(); void film.start(c) }}>
      <header className="page-head"><h1>Research and check</h1><p className="quiet">{s.written ? 'Claude turned your idea into a script. Change anything you like.' : 'Your script is as you wrote it. Every change is up to you.'}</p><span className="spacer" />{open.length > 1 && <Button icon="check" onClick={() => change({ used: [...c.used, ...open] })}>Use all {open.length} changes</Button>}</header>
      <div className="chk-text">
        <textarea ref={box} className="story" aria-label="The script" value={text} maxLength={8000} spellCheck={false} onChange={(e) => patchStudy((x) => typed(x, e.target.value))} />
        <p className="quiet num" role="status">{m ? <><span data-warn={long || short || undefined}>{m.quick} to {m.calm} s of speech, from a quick voice to a calm one, for a film of {d.seconds} s{long ? '. That is too much' : short ? '. That leaves long silences' : ''}.</span> <span>The first sentence takes about {m.first} s.</span></> : `A film of ${d.seconds} s.`}</p>
      </div>
      <div className="chk-found">
        <Section title="Opening" part={s.opening}>
          <p className="chk-best"><strong>Strongest moment:</strong> {s.strongest}</p>
          {s.hooks.length > 0 && (c.hookPast != null ? <p className="now"><Icon name="check" size={15} />A new opening is in your script</p> : <fieldset className="chk-hooks" disabled={!hookFits(c)}><legend className="field-name">{hookFits(c) ? 'Begin with' : 'The first words changed. Check again for new openings'}</legend>
            {[null, 0, 1, 2].filter((i) => i == null || s.hooks[i]).map((i) => <label key={String(i)} data-on={c.hook === i || undefined}><input type="radio" name="hook" checked={c.hook === i} onChange={() => change({ hook: i })} /><span><b>{i == null ? 'What is there now' : `“${s.hooks[i].line}”`}</b>{i != null && <small>We see: {s.hooks[i].picture}</small>}{i != null && s.hooks[i].why && <small>{s.hooks[i].why}</small>}</span></label>)}
          </fieldset>)}
          {fixes('opening')}
        </Section>
        <Section title="Middle" part={s.middle}>{fixes('middle')}</Section>
        <Section title="Ending" part={s.ending}>
          {fixes('ending')}
          {s.loop && <Switch on={c.loop} onChange={(loop) => change({ loop })} hint={s.loop}>Let the end run into the beginning</Switch>}
        </Section>
        <Section title="How people find it">
          <p>What someone would type: {s.searches.map((x, i) => <span key={x} className="chk-search" data-main={i === 0 || undefined}>{x}</span>)}</p>
          {(s.told || s.gap) && <p>{s.told}{s.gap && <> <strong>What is missing there:</strong> {s.gap}</>}</p>}
          <fieldset className="chk-hooks"><legend className="field-name">Title of the post</legend>
            {[...s.titles.keys(), -1].map((i) => <label key={i} data-on={c.title === i || undefined}><input type="radio" name="post-title" checked={c.title === i} onChange={() => change({ title: i })} /><span><b>{s.titles[i] ?? 'Claude writes it with the film'}</b></span></label>)}
          </fieldset>
        </Section>
        {s.facts.length > 0 && <Section title="Facts">
          {!s.web && <p className="quiet">Nothing was looked up, so these are the claims you should check yourself.</p>}
          <ul className="chk-facts">{s.facts.map((f, i) => <li key={i} data-state={f.state}><b>{STATE[f.state]}</b><span>{f.says}{f.note && <small>{f.note}</small>}{f.source && <button type="button" className="text-btn" onClick={() => void attempt('app.source', { url: f.source })}>{host(f.source)}</button>}</span></li>)}</ul>
        </Section>}
      </div>
      <footer>
        <Button kind="main" className="btn-big" icon="lock" type="submit" busy={film.busy} disabled={text.trim().length < 12 || check.busy}>Lock the script and create the film</Button>
        <Button disabled={check.busy || film.busy} onClick={() => change({ open: false })}>Back to the story</Button>
        <Button kind="quiet" icon="redraw" busy={check.busy} disabled={film.busy} onClick={() => void check.start(text)}>Check again</Button>
        {check.busy ? <><Button onClick={check.stop}>Stop</Button><span className="quiet" role="status">{check.words}</span></> : <p className="quiet">Nothing is drawn before you lock it.</p>}
      </footer>
    </form>
  )
}
