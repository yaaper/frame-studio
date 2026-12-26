import { styleById } from '../../../shared/styles'
import { setDraft, useStudio } from '../lib/store'
import { DrawButton, Ideas, LengthPicker, LookPicker, LookVideo, MoreSettings, useDrawFilm } from './composer'

export function NewVideo() {
  const d = useStudio((s) => s.draft)
  const s = styleById(d.style)
  const film = useDrawFilm()
  return (
    <div className="new">
      <form className="new-form" onSubmit={(e) => { e.preventDefault(); void film.start() }}>
        <h1>New film</h1>
        <div className="field"><label className="field-name" htmlFor="story">Story</label><div className="story-box"><textarea id="story" className="story" value={d.story} maxLength={8000} autoFocus placeholder={s.prompt} onChange={(e) => setDraft({ story: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void film.start() }} /></div><Ideas /></div>
        <div className="field"><span className="field-name">Look</span><LookPicker /></div>
        <div className="field"><span className="field-name">Length</span><LengthPicker /></div>
        <MoreSettings />
        <footer><DrawButton {...film} /><p className="quiet">{film.enough ? 'You can watch the scenes arrive, or leave and come back.' : 'Write at least a sentence to start.'}</p></footer>
      </form>
      <LookVideo id={s.id} name={s.name} />
    </div>
  )
}
