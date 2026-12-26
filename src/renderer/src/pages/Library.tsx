import { useEffect, useRef, useState } from 'react'
import type { LibraryItem } from '../../../shared/api'
import { styleById } from '../../../shared/styles'
import { clock } from '../../../shared/timing'
import { attempt } from '../lib/bridge'
import { toast } from '../lib/store'
import { Button, Confirm, IconButton, Segments } from '../ui/controls'
import { Icon } from '../ui/icons'
import { playable } from '../lib/host'

export type Kind = LibraryItem['kind']
export const KINDS: { value: Kind; label: string; empty: string }[] = [
  { value: 'music', label: 'Music', empty: 'No music yet.' },
  { value: 'sfx', label: 'Sound effects', empty: 'No sound effects yet.' },
  { value: 'narration', label: 'Voice', empty: 'Recordings you import once can be used in every film.' },
  { value: 'image', label: 'Pictures', empty: 'Logos and pictures you import once can be laid over any film.' },
  { value: 'scene', label: 'Scenes', empty: 'Save a scene from a film, and it can join another film in the same look.' }
]
/** One sound at a time, wherever it was started. */
export function useListen() {
  const audio = useRef<HTMLAudioElement | null>(null)
  const [on, setOn] = useState<string | null>(null)
  useEffect(() => () => audio.current?.pause(), [])
  return { on, listen: (it: { id: string; url: string }) => { audio.current?.pause(); if (on === it.id) return setOn(null); const a = new Audio(); audio.current = a; a.onended = () => setOn(null); void playable(it.url).then((u) => { if (audio.current !== a) return; a.src = u; return a.play().then(() => setOn(it.id)) }).catch(() => toast('This sound could not be played', 'error')) } }
}
export function LibraryPage() {
  const [kind, setKind] = useState<Kind>('music')
  const [items, setItems] = useState<LibraryItem[] | null>(null)
  const [gone, setGone] = useState<LibraryItem | null>(null)
  const { on, listen } = useListen()
  const load = () => attempt('library.list').then((l) => l && setItems(l))
  useEffect(() => { void load() }, [])
  const list = items?.filter((i) => i.kind === kind) ?? []
  const info = KINDS.find((k) => k.value === kind)!
  return (
    <div className="library">
      <header className="page-head"><h1>Library</h1><p className="quiet">Sounds, pictures and scenes to use in every film.</p><span className="spacer" />{kind !== 'scene' && <Button icon="download" onClick={async () => { const r = await attempt('library.import', { kind }); if (r?.added) { toast(r.added === 1 ? 'Added to the library' : `${r.added} files added`); void load() } }}>Import {info.label.toLowerCase()}</Button>}</header>
      <Segments label="Show" value={kind} onChange={setKind} options={KINDS} />
      {items && !list.length && <div className="empty small"><Icon name={kind === 'scene' ? 'film' : kind === 'image' ? 'image' : 'voice'} size={30} /><p>{info.empty}</p></div>}
      {kind === 'image' || kind === 'scene' ? (
        <ul className="pictures">{list.map((i) => <li key={i.id}><img src={i.url} alt="" loading="lazy" /><strong>{i.name}</strong><small>{i.style ? `${styleById(i.style).name}, ${clock(i.duration)}` : ''}</small><IconButton icon="trash" label={`Remove ${i.name}`} size={18} onClick={() => setGone(i)} /></li>)}</ul>
      ) : (
        <ul className="sounds">{list.map((i) => (
          <li key={i.id} data-on={on === i.id || undefined}>
            <IconButton icon={on === i.id ? 'pause' : 'play'} label={on === i.id ? `Stop ${i.name}` : `Play ${i.name}`} onClick={() => listen(i)} />
            <strong>{i.name}</strong><span>{i.note}</span><small>{i.builtIn ? 'Included' : i.source}</small><time>{i.duration < 10 ? `${i.duration.toFixed(1)} s` : clock(i.duration)}</time>
            {i.builtIn ? <span className="icon-btn-gap" /> : <IconButton icon="trash" label={`Remove ${i.name}`} size={18} onClick={() => setGone(i)} />}
          </li>))}</ul>
      )}
      {gone && <Confirm title={`Remove “${gone.name}”?`} body="Films that already use it keep their own copy." action="Remove it" onClose={() => setGone(null)} onYes={async () => { await attempt('library.delete', { item: gone.id }); void load() }} />}
    </div>
  )
}
