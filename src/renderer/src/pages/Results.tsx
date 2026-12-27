import { useEffect, useRef, useState } from 'react'
import type { ResultLead, ResultPatch, ResultRow, Results } from '../../../shared/api'
import { attempt } from '../lib/bridge'
import { readCount, readShare } from '../lib/results'
import { toast } from '../lib/store'
import { Button, Confirm, Dialog, Field, IconButton, Menu, Select } from '../ui/controls'
import { Icon } from '../ui/icons'

const MEANS: Record<string, Record<string, string>> = {
  opening: { contradiction: 'Two things that cannot both be true', 'consequence first': 'The result comes first, how it happened later', confession: 'Somebody admits what they did', 'missing thing': 'Something that should be there is gone', challenge: 'The viewer is given something to work out' },
  story: { reversal: 'What we believed at the start turns out to be wrong', escalation: 'The same trouble, each time worse', search: 'Someone looks for a thing, a person or a reason', choice: 'Someone has to decide, and it costs them', return: 'Someone comes back to a place or a person, changed', collision: 'Two lives or two plans meet', unsolved: 'We follow the traces, and they do not close' },
  ending: { answer: 'It gives what the hook asked for', twist: 'It gives something else, and that explains more', echo: 'The opening picture comes back and means something new', consequence: 'It shows what the deed cost or gave', open: 'It shows honestly why nobody knows' }
}
const KINDS = [['opening', 'Opening'], ['story', 'Story'], ['ending', 'Ending']] as const
const NUMBERS = [
  { key: 'views', label: 'Views', about: 'How many people started it', read: readCount, share: false, wrong: 'Type a whole number, like 1,234 or 1.2K' },
  { key: 'stayed', label: 'Stayed', about: 'How many of 100 people did not swipe away', read: (s: string) => readShare(s, 100), share: true, wrong: 'Type a share between 0 and 100' },
  { key: 'watched', label: 'Watched', about: 'How much of the film people saw on average. More than 100% means they watched it again', read: (s: string) => readShare(s, 1000), share: true, wrong: 'Type a share, like 64 or 64.5' },
  { key: 'shares', label: 'Shares', about: 'How often it was sent on', read: readCount, share: false, wrong: 'Type a whole number, like 1,234 or 1.2K' }
] as const
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const show = (n: number | null, share: boolean) => (n == null ? '' : share ? `${n}%` : n.toLocaleString('en-US'))

/** A number that may be missing. Something that is no number is not saved, and the old one comes back. */
function Cell({ value, of, title, usual, onSave }: { value: number | null; of: (typeof NUMBERS)[number]; title: string; usual: number | null; onSave: (v: number | null) => void }) {
  const [text, setText] = useState<string | null>(null)
  const save = () => {
    if (text == null) return
    setText(null)
    const n = of.read(text)
    if (n === undefined) toast(of.wrong, 'error')
    else if (n !== value) onSave(n)
  }
  const gap = value != null && usual != null ? Math.round(value - usual) : 0
  return <>
    <input className="input" data-saves="" inputMode="decimal" aria-label={`${of.label}, ${title}`} placeholder={of.share ? '%' : ''} value={text ?? show(value, of.share)} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setText(e.target.value)} onBlur={save}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setText(null); e.currentTarget.select() } }} />
    {gap !== 0 && <small data-up={gap > 0 || undefined} title={`Usual for you: ${usual}%`}>{gap > 0 ? `${gap} over usual` : `${-gap} under usual`}</small>}
  </>
}
function Told({ l }: { l: ResultLead }) {
  const n = <strong>{l.points} {l.part === 'opening' ? 'more of every 100 viewers' : 'points further'}</strong>
  return <li><Icon name="check" size={18} /><span>{l.part === 'opening' ? <>Films that open on “{l.kind}” kept {n} past the first seconds.</> : <>Films with the {l.part === 'story' ? 'story shape' : 'ending'} “{l.kind}” were watched {n} than others of about the same length.</>} <small>{l.films} films against {l.others}</small></span></li>
}
function About({ r, onClose, onSave }: { r: ResultRow | null; onClose: () => void; onSave: (p: ResultPatch) => void }) {
  const [title, setTitle] = useState(r?.title ?? '')
  const [seconds, setSeconds] = useState(String(Math.round(r?.seconds ?? 45)))
  const [line, setLine] = useState(r?.line ?? '')
  const [kinds, setKinds] = useState({ opening: r?.opening ?? '', story: r?.story ?? '', ending: r?.ending ?? '' })
  const long = Number(seconds)
  const ok = !!title.trim() && long >= 1 && long <= 36000
  return (
    <Dialog title={r ? 'About this film' : 'A film made elsewhere'} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (ok) { onSave({ title: title.trim(), seconds: long, line: line.trim(), ...kinds } as ResultPatch); onClose() } }}>
        <Field label="Title"><input className="input" value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Length in seconds"><input className="input" inputMode="decimal" value={seconds} maxLength={6} onChange={(e) => setSeconds(e.target.value)} /></Field>
        <Field label="First words"><input className="input" value={line} maxLength={300} onChange={(e) => setLine(e.target.value)} /></Field>
        <div className="res-kinds">{KINDS.map(([k, label]) => <Field key={k} label={label} hint={MEANS[k][kinds[k]]}><Kind label={label} value={kinds[k]} of={k} onChange={(v) => setKinds({ ...kinds, [k]: v })} /></Field>)}</div>
        <footer><Button onClick={onClose}>Cancel</Button><Button kind="main" type="submit" disabled={!ok}>{r ? 'Save' : 'Add it'}</Button></footer>
      </form>
    </Dialog>
  )
}
/** Every choice says what it means while the list is open. Claude may have named an opening in its own words, and that one is kept. */
const Kind = ({ label, value, of, onChange }: { label: string; value: string; of: string; onChange: (v: string) => void }) => {
  const list = Object.keys(MEANS[of])
  return <Select label={label} value={value} onChange={onChange}><option value="">Not set</option>{(value && !list.includes(value) ? [value, ...list] : list).map((k) => <option key={k} value={k} title={MEANS[of][k]}>{capital(k)}</option>)}</Select>
}
/** How finished films did, and what the next plan learns from it. */
export function ResultsPage() {
  const [all, setAll] = useState<Results | null>(null)
  const [about, setAbout] = useState<ResultRow | 'new' | null>(null)
  const [gone, setGone] = useState<ResultRow | null>(null)
  // Two answers can come back in another order than they were asked for. Only the last one counts.
  const asked = useRef(0)
  const load = async () => { const n = ++asked.current; const r = await attempt('results.list'); if (r && n === asked.current) setAll(r) }
  useEffect(() => { void load() }, [])
  const save = async (id: string, patch: ResultPatch) => { await attempt('results.save', { id, patch }); await load() }
  const need = all ? 3 - all.counted : 0
  const usual = all && [all.stayed != null && `${all.stayed}% stay`, all.watched != null && `${all.watched}% of a film is watched`].filter(Boolean).join(', ')
  return (
    <div className="results">
      <header className="page-head"><h1>Results</h1><p className="quiet">How your films did, so that the next one can learn from it.</p><span className="spacer" /><Button icon="plus" onClick={() => setAbout('new')}>Add a film made elsewhere</Button></header>
      {all && <section className="res-told" aria-label="What stands out">
        <h2>What stands out</h2>
        {need > 0 ? <p className="quiet">Nothing yet. {all.counted ? `${need} more ${need === 1 ? 'film' : 'films'}` : 'Three films'} with 100 views or more, and Claude looks at them before it plans the next one.</p>
          : all.leads.length ? <ul>{all.leads.map((l) => <Told key={l.part + l.kind} l={l} />)}</ul>
            : <p className="quiet">No kind of opening, story or ending is clearly ahead. That takes at least three films of one kind, and three others.</p>}
        {need <= 0 && <p className="quiet">{usual && `Usual for you: ${usual}. `}Claude reads this before it plans a film from an idea. It is a hint, not a rule, and a finished script of yours stays as it is.</p>}
      </section>}
      {all && !all.films.length && <div className="empty small"><Icon name="results" size={30} /><p>Finished films appear here. You can also add films that were made elsewhere.</p></div>}
      {all && all.films.length > 0 && <table>
        <thead><tr><th scope="col">Film</th>{KINDS.map(([k, label]) => <th key={k} scope="col">{label}</th>)}{NUMBERS.map((n) => <th key={n.key} scope="col" title={n.about}>{n.label}</th>)}<th><span className="sr">Actions</span></th></tr></thead>
        <tbody>{all.films.map((r) => (
          <tr key={r.id}>
            <th scope="row"><strong title={r.title}>{r.title}</strong><small>{Math.round(r.seconds)} s{r.film ? '' : ', not in the app'}{!r.counts && (r.stayed ?? r.watched) != null ? '. Counts from 100 views' : ''}</small></th>
            {KINDS.map(([k, label]) => <td key={k} title={MEANS[k][r[k]]}>{r.knows.includes(k) ? <span className="res-own">{capital(r[k])}</span> : <Kind label={`${label}, ${r.title}`} value={r[k]} of={k} onChange={(v) => void save(r.id, { [k]: v })} />}</td>)}
            {NUMBERS.map((n) => <td key={n.key} className="res-num"><Cell of={n} title={r.title} value={r[n.key]} usual={r.counts && n.share ? all[n.key as 'stayed' | 'watched'] : null} onSave={(v) => void save(r.id, { [n.key]: v })} /></td>)}
            <td>{r.film ? (r.typed && <IconButton icon="trash" label={`Clear the numbers of ${r.title}`} onClick={() => setGone(r)} />) : <Menu label={`Actions for ${r.title}`} items={[{ label: 'About this film', icon: 'pencil', run: () => setAbout(r) }, { label: 'Remove', icon: 'trash', danger: true, run: () => setGone(r) }]} />}</td>
          </tr>))}</tbody>
      </table>}
      <p className="quiet res-where">You find these numbers in the statistics of the app you post to. Take them from the same app for every film, and the same number of days after posting, or they cannot be compared.</p>
      <details className="res-where"><summary>What the kinds mean</summary><div className="res-means">{KINDS.map(([k, label]) => <dl key={k}><dt>{label}</dt>{Object.entries(MEANS[k]).map(([n, m]) => <dd key={n}><strong>{capital(n)}.</strong> {m}</dd>)}</dl>)}</div></details>
      {about && <About r={about === 'new' ? null : about} onClose={() => setAbout(null)} onSave={(p) => void save(about === 'new' ? '' : about.id, p)} />}
      {gone && <Confirm title={gone.film ? `Clear the numbers of “${gone.title}”?` : `Remove “${gone.title}”?`} body={gone.film ? 'What you chose for its opening, story and ending is cleared too. The film itself stays as it is.' : 'Its numbers are only kept here.'} action={gone.film ? 'Clear them' : 'Remove it'} onClose={() => setGone(null)} onYes={() => void attempt('results.forget', { id: gone.id }).then(load)} />}
    </div>
  )
}
