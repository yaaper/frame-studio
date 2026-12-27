import { useState } from 'react'
import { styleById } from '../../../shared/styles'
import { goSettings, patchStudy, setDraft, useStudio } from '../lib/store'
import { Button, Segments } from '../ui/controls'
import { Icon } from '../ui/icons'
import { ScriptCheck } from './ScriptCheck'
import { DrawButton, Ideas, LengthPicker, LookPicker, LookVideo, MoreSettings, SHAPES, useCheck, useDrawFilm } from './composer'

/** The one place where a film begins. Everything it needs is on this page, and only the story has to be written. */
export function NewFilm() {
  const d = useStudio((s) => s.draft)
  const claude = useStudio((s) => s.claude)
  const look = styleById(d.style)
  const film = useDrawFilm()
  const check = useCheck()
  const study = useStudio((s) => s.study)
  const [more, setMore] = useState(localStorage.getItem('more') === 'on')
  const off = ['missing', 'outdated', 'signed-out', 'error'].includes(claude.state)
  const flip = () => { localStorage.setItem('more', more ? 'off' : 'on'); setMore(!more) }
  if (study?.open) return <ScriptCheck check={check} film={film} />
  // A check of exactly these words is still there.
  const done = study && study.asked === d.story
  const next = () => (done ? patchStudy((c) => ({ ...c, open: true })) : void check.start())
  return (
    <form className="new" onSubmit={(e) => { e.preventDefault(); next() }}>
      <div className="new-form">
        {off && <p className="notice" data-tone="warn" role="status"><Icon name="warn" size={18} /><span><b>{claude.state === 'missing' ? 'Claude Code is not on this computer yet.' : claude.state === 'signed-out' ? 'Nobody is signed in to Claude.' : 'Claude Code needs a look.'}</b> It draws your films. You can write here already, and connect it before you start.</span><Button onClick={() => goSettings('claude')}>Connect Claude</Button></p>}
        <h1 id="ask">What happens in your film?</h1>
        <div className="story-box"><textarea id="story" className="story" value={d.story} maxLength={8000} readOnly={check.busy} autoFocus aria-labelledby="ask" placeholder="Who is in it, what changes, and how does it end? A finished script works too, and is kept word for word." onChange={(e) => setDraft({ story: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); next() } }} />{d.story.length > 6500 && <small className="num">{8000 - d.story.length} characters left</small>}</div>
        <Ideas>{!d.story.trim() && <Button kind="quiet" onClick={() => { setDraft({ story: look.prompt }); document.getElementById('story')?.focus() }}>Use an example story</Button>}</Ideas>
        <div className="field"><span className="field-name">Look</span><LookPicker /></div>
        <div className="new-row">
          <div className="field"><span className="field-name">Length</span><LengthPicker /></div>
          <div className="field"><span className="field-name">Shape</span><Segments label="Shape" value={d.aspect} onChange={(aspect) => setDraft({ aspect })} options={SHAPES} /></div>
        </div>
        <button type="button" className="fold-btn" aria-expanded={more} onClick={flip}><Icon name="right" size={14} />More settings</button>
        {more && <MoreSettings />}
      </div>
      <aside><LookVideo id={look.id} name={look.name} /><p>{look.blurb}</p></aside>
      <footer>
        <Button kind="main" className="btn-big" type="submit" busy={check.busy} disabled={!film.enough || film.busy}>{done ? 'Go on with the check' : 'Research and check'}</Button>
        {/* The words change all the time. The button stands before them, so that it never moves away from the hand. */}
        {check.busy ? <><Button className="btn-big" onClick={check.stop}>Stop</Button><p className="quiet" role="status">{check.words}. You can go on doing other things.</p></>
          : <><DrawButton {...film} /><p className="quiet">{film.enough ? 'The check looks at the opening, the middle, the ending, the facts and what people search for. Nothing is drawn before you lock the script.' : 'Write at least a sentence to start.'}</p></>}
      </footer>
    </form>
  )
}
