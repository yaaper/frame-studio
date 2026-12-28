import { useEffect, useRef, useState } from 'react'
import { FAMILIES, findLooks, STYLES, type VideoStyle } from '../../../shared/styles'
import { calm } from '../lib/place'
import { go, pickLook } from '../lib/store'
import { Button, IconButton, Select } from '../ui/controls'
import { Icon } from '../ui/icons'
import { Example, lookUrl } from './composer'
import { playable } from '../lib/host'

function LookCard({ s, loud, setLoud }: { s: VideoStyle; loud: boolean; setLoud: (on: boolean) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [seen, setSeen] = useState(false)
  const [on, setOn] = useState(!calm())
  // Each round starts the picture from its beginning, so it stays together with the sound.
  const [round, setRound] = useState(0)
  useEffect(() => { const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.15 }); io.observe(box.current!); return () => io.disconnect() }, [])
  useEffect(() => { if (loud) setOn(true) }, [loud])
  useEffect(() => {
    if (!loud || !on) return
    let sound: HTMLAudioElement | null = null
    let here = true
    void playable(lookUrl(s.id, 'preview.mp3')).then((url) => {
      if (!here) return
      sound = new Audio(url)
      const again = () => { setRound((n) => n + 1); void sound!.play().catch(() => setLoud(false)) }
      sound.onended = again
      again()
    }, () => setLoud(false))
    return () => { here = false; if (sound) { sound.onended = null; sound.pause() } }
  }, [loud, on])
  return (
    <article className="look-card">
      <div className="cel" ref={box}>
        <Example id={s.id} name={s.name} moving={on && seen} round={round} onClick={() => setOn(!on)} />
        <span className="look-tools"><IconButton icon={on ? 'pause' : 'play'} label={on ? 'Pause' : 'Play'} onClick={() => setOn(!on)} /><IconButton icon={loud ? 'sound' : 'mute'} label={loud ? 'Turn sound off' : 'Play with sound'} onClick={() => setLoud(!loud)} /></span>
      </div>
      <h2>{s.name}</h2>
      <p>{s.blurb}</p>
      <small>Good for {s.goodFor[0].toLowerCase() + s.goodFor.slice(1)}</small>
      <Button onClick={() => { pickLook(s.id); go('new') }}>Use this look</Button>
    </article>
  )
}
export function Looks() {
  const [loud, setLoud] = useState<string | null>(null)
  const [words, setWords] = useState('')
  const [family, setFamily] = useState('')
  const list = findLooks(words, family)
  return (
    <div className="looks-page">
      <header className="page-head"><h1>Looks</h1><p className="quiet">How a film is drawn. Every example was made in this app.</p></header>
      <div className="look-find">
        <span className="search"><Icon name="search" size={16} /><input className="input" type="search" placeholder="Find a look" aria-label="Find a look" value={words} onChange={(e) => setWords(e.target.value)} /></span>
        <Select label="Kind of look" value={family} onChange={setFamily}><option value="">All kinds ({STYLES.length})</option>{FAMILIES.map((f) => <option key={f} value={f}>{f} ({STYLES.filter((s) => s.family === f).length})</option>)}</Select>
      </div>
      {!list.length && <p className="quiet">No look fits these words. Try the subject of your story, such as “crime” or “journey”.</p>}
      <div className="look-grid">{list.map((s) => <LookCard key={s.id} s={s} loud={loud === s.id} setLoud={(on) => setLoud(on ? s.id : null)} />)}</div>
    </div>
  )
}
