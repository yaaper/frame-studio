import { useRef } from 'react'
import { STYLES, styleById } from '../../../shared/styles'
import { mmss } from '../../../shared/timing'
import { go, openProject, setDraft, useStudio } from '../lib/store'
import { Button } from '../ui/controls'
import { FilmCard } from '../ui/frame'
import { DrawButton, Ideas, LengthPicker, LookPicker, LookVideo, useDrawFilm } from './composer'

export const filmState = (p: { stage: string; frames: string[] }) => (p.frames.length ? undefined : p.stage === 'failed' ? 'Stopped before the first scene' : p.stage === 'done' ? undefined : 'Not drawn yet')
export function Home() {
  const projects = useStudio((s) => s.projects)
  const story = useStudio((s) => s.draft.story)
  const style = styleById(useStudio((s) => s.draft.style))
  const film = useDrawFilm()
  const area = useRef<HTMLTextAreaElement>(null)
  const recent = projects?.slice(0, 6) ?? null
  return (
    <div className="home">
      <section className="start" aria-labelledby="ask">
        <form className="start-write" onSubmit={(e) => { e.preventDefault(); void film.start() }}>
          <h1 id="ask">What happens in your film?</h1>
          <div className="story-box">
            <textarea ref={area} className="story" value={story} maxLength={8000} autoFocus aria-labelledby="ask" placeholder="Who is in it, what changes, and how does it end?" onChange={(e) => setDraft({ story: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void film.start() }} />
            {!story.trim() && <button type="button" className="text-btn" onClick={() => { setDraft({ story: style.prompt }); area.current?.focus() }}>Use an example story</button>}
          </div>
          <Ideas />
          <LookPicker />
          <div className="start-foot"><LengthPicker /><span className="spacer" /><Button kind="quiet" onClick={() => go('new')}>More settings</Button><DrawButton {...film} /></div>
        </form>
        <LookVideo id={style.id} name={style.name} />
      </section>
      <section className="shelf" aria-labelledby="recent">
        <header><h2 id="recent">Recent films</h2>{!!projects?.length && <Button kind="quiet" onClick={() => go('projects')}>All projects</Button>}</header>
        {recent === null ? <div className="shelf-row">{Array.from({ length: 5 }, (_, i) => <span key={i} className="card card-wait"><span className="cel" /></span>)}</div>
          : recent.length ? <div className="shelf-row">{recent.map((p) => <FilmCard key={p.id} name={p.name} frames={p.frames} note={filmState(p)} meta={<><span className="mono">{mmss(p.seconds)}</span> {styleById(p.style).name}</>} onOpen={() => void openProject(p.id)} />)}</div>
            : <p className="quiet">Films you make are kept here. <button type="button" className="text-btn" onClick={() => go('explore')}>See the {STYLES.length} looks</button></p>}
      </section>
    </div>
  )
}
