import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { on } from '../lib/bridge'
import { forgetPlace } from '../lib/place'
import { player } from '../lib/player'
import { set, useStudio } from '../lib/store'
import { CuttingRoom } from '../modes/CuttingRoom'
import { MarkedScript } from '../modes/MarkedScript'
import { PointAndSay } from '../modes/PointAndSay'
import { ExportScreen } from '../pages/Export'
import { Studio } from '../studio/Studio'
import { SceneDialogs } from './sceneMenu'
import { Stage, useSpot } from './Stage'
import { FilmLine, Transport } from './Transport'

/** The open film. It stays in the document while another page is shown, so coming back to it is instant. */
export function Workspace({ shown }: { shown: boolean }) {
  const id = useStudio((s) => s.live?.project.id)
  return id ? <Floor key={id} shown={shown} /> : null
}
function Floor({ shown }: { shown: boolean }) {
  const page = useStudio((s) => s.page)
  const view = useStudio((s) => s.view)
  const mode = useStudio((s) => s.mode)
  const cinema = useStudio((s) => s.cinema)
  // A page that is open over the film does not change what lies under it.
  const last = useRef<'export' | 'studio' | typeof mode>(mode)
  if (shown) last.current = page === 'export' ? 'export' : view === 'studio' ? 'studio' : mode
  const now = last.current
  const active = shown && !cinema
  useEffect(() => { if (!shown) player.pause() }, [shown])
  useEffect(() => on('window.full', ({ on: full }) => { if (!full) set({ cinema: false }) }), [])
  useEffect(() => forgetPlace, [])
  return (
    <div className="floor" data-now={now} data-away={!shown || undefined} inert={!shown}>
      {now === 'export' ? <ExportScreen active={active} /> : now === 'studio' ? <Studio active={active} /> : now === 'script' ? <MarkedScript active={active} /> : now === 'cutting' ? <CuttingRoom active={active} /> : <PointAndSay active={active} />}
      <Stage />
      {cinema && <Cinema />}
      <SceneDialogs />
    </div>
  )
}
/** The film and nothing else. The controls come back when the pointer moves. */
function Cinema() {
  const ref = useRef<HTMLDivElement>(null) as RefObject<HTMLDivElement>
  const [awake, setAwake] = useState(true)
  const t = useRef(0)
  useSpot('cinema', ref, true)
  const wake = () => { setAwake(true); clearTimeout(t.current); t.current = window.setTimeout(() => setAwake(false), 2200) }
  useLayoutEffect(() => { wake(); return () => clearTimeout(t.current) }, [])
  return <div className="cinema" ref={ref} data-awake={awake || undefined} onPointerMove={wake}><div className="cinema-bar" onFocus={wake}><Transport><FilmLine /></Transport></div></div>
}
