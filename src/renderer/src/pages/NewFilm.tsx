import { useState } from 'react'
import { styleById } from '../../../shared/styles'
import { goSettings, setDraft, useStudio } from '../lib/store'
import { Button, Segments } from '../ui/controls'
import { Icon } from '../ui/icons'
import { DrawButton, Ideas, LengthPicker, LookPicker, LookVideo, MoreSettings, SHAPES, useDrawFilm } from './composer'

/** The one place where a film begins. Everything it needs is on this page, and only the story has to be written. */
export function NewFilm() {
  const d = useStudio((s) => s.draft)
  const claude = useStudio((s) => s.claude)
  const look = styleById(d.style)
  const film = useDrawFilm()
  const [more, setMore] = useState(localStorage.getItem('more') === 'on')
  const off = ['missing', 'outdated', 'signed-out', 'error'].includes(claude.state)
  const flip = () => { localStorage.setItem('more', more ? 'off' : 'on'); setMore(!more) }
  return (
    <form className="new" onSubmit={(e) => { e.preventDefault(); void film.start() }}>
      <div className="new-form">
        {off && <p className="notice" data-tone="warn" role="status"><Icon name="warn" size={18} /><span><b>{claude.state === 'missing' ? 'Claude Code is not on this computer yet.' : claude.state === 'signed-out' ? 'Nobody is signed in to Claude.' : 'Claude Code needs a look.'}</b> It draws your films. You can write here already, and connect it before you start.</span><Button onClick={() => goSettings('claude')}>Connect Claude</Button></p>}
        <h1 id="ask">What happens in your film?</h1>
        <div className="story-box"><textarea id="story" className="story" value={d.story} maxLength={8000} autoFocus aria-labelledby="ask" placeholder="Who is in it, what changes, and how does it end? A finished script works too, and is kept word for word." onChange={(e) => setDraft({ story: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void film.start() } }} />{d.story.length > 6500 && <small className="num">{8000 - d.story.length} characters left</small>}</div>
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
      <footer><DrawButton {...film} /><p className="quiet">{film.enough ? (d.approve ? 'A short idea is shown as a plan first. You can go on doing other things.' : 'You can watch the scenes arrive, or leave and come back.') : 'Write at least a sentence to start.'}</p></footer>
    </form>
  )
}
