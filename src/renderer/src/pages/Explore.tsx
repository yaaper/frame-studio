import { useEffect, useRef, useState } from 'react'
import { STYLES, type VideoStyle } from '../../../shared/styles'
import { calm } from '../lib/place'
import { go, pickLook } from '../lib/store'
import { Button, IconButton } from '../ui/controls'
import { lookUrl } from './composer'
import { usePlayable } from '../lib/host'

function LookCard({ s, loud, setLoud }: { s: VideoStyle; loud: boolean; setLoud: (on: boolean) => void }) {
  const v = useRef<HTMLVideoElement>(null)
  const [seen, setSeen] = useState(false)
  const src = usePlayable(lookUrl(s.id, 'preview.mp4'), seen)
  const [on, setOn] = useState(!calm())
  useEffect(() => { const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.15 }); io.observe(v.current!); return () => io.disconnect() }, [])
  useEffect(() => { const el = v.current!; if (on && seen && src) void el.play().catch(() => setOn(false)); else el.pause() }, [on, seen, src])
  useEffect(() => { v.current!.muted = !loud; if (loud) { v.current!.currentTime = 0; setOn(true) } }, [loud])
  return (
    <article className="look-card">
      <div className="cel">
        <video ref={v} src={src} poster={lookUrl(s.id, 'poster.jpg')} loop muted playsInline preload="metadata" aria-label={`Example of ${s.name}`} onClick={() => setOn(!on)} />
        <span className="look-tools"><IconButton icon={on ? 'pause' : 'play'} label={on ? 'Pause' : 'Play'} onClick={() => setOn(!on)} /><IconButton icon={loud ? 'sound' : 'mute'} label={loud ? 'Turn sound off' : 'Play with sound'} onClick={() => setLoud(!loud)} /></span>
      </div>
      <h2>{s.name}</h2>
      <p>{s.blurb}</p>
      <small>Good for {s.goodFor[0].toLowerCase() + s.goodFor.slice(1)}</small>
      <Button onClick={() => { pickLook(s.id); go('new') }}>Use this look</Button>
    </article>
  )
}
export function Explore() {
  const [loud, setLoud] = useState<string | null>(null)
  return (
    <div className="explore">
      <header className="page-head"><h1>Looks</h1></header>
      <div className="look-grid">{STYLES.map((s) => <LookCard key={s.id} s={s} loud={loud === s.id} setLoud={(on) => setLoud(on ? s.id : null)} />)}</div>
    </div>
  )
}
