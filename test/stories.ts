import fs from 'node:fs'
import path from 'node:path'
import { Project, type AudioClip, type Caption, type Scene } from '../src/shared/model.ts'
import { captionStyleOf } from '../src/shared/styles.ts'

/** Films made up for looking at and for testing: with a voice, wide or tall, and as long as wanted. They are drawn in code, so they cost no disk. */
const PLACES = ['The gate', 'Two tickets', 'The window seat', 'A quiet note', 'The captain', 'Rain on the wing', 'The briefcase', 'Seat eighteen', 'A smile', 'The bottle', 'The list', 'Night over the river', 'The landing', 'Four parachutes', 'The trade']
const SAID = ['Nobody looked twice at the man in the dark suit.', 'He paid in cash, and he said thank you.', 'The note was short, and it was written in capital letters.', 'She thought it was his phone number.', 'He waited until she had read it to the end.', 'Outside, the rain ran along the glass.', 'Then he opened the case, only for a second.', 'Red sticks, a battery, and a lot of wire.', 'He asked for a drink, and he paid for that too.', 'Two hundred thousand, by five in the afternoon.']
const CHAPTERS = ['The man in the dark suit', 'What the note said', 'The money', 'Ten thousand feet', 'What the river gave back']
export interface Story { id?: string; name?: string; wide?: boolean; scenes?: number; chapters?: boolean; voice?: boolean; style?: string; more?: Partial<Project> }

const scene = (id: string, i: number, W: number, H: number, title: string) => {
  const hue = (i * 47 + 200) % 360
  const [x, y] = [W * (0.2 + ((i * 37) % 60) / 100), H * (0.24 + ((i * 17) % 20) / 100)]
  const r = Math.min(W, H) * 0.12
  return `<style>.frame{background:hsl(${hue} 34% 22%)}svg{position:absolute;inset:0;width:100%;height:100%}h1{position:absolute;left:6%;right:6%;top:7%;margin:0;text-align:center;font:400 ${Math.round(Math.min(W, H) * 0.075)}px/1.1 "Reel Serif";color:#f6ead2}</style>
<div class="frame" data-scene="${id}"><svg viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="hsl(${hue} 34% 26%)" data-el="sky"/><circle class="sun" data-el="moon" cx="${x}" cy="${y}" r="${r}" fill="hsl(${(hue + 40) % 360} 80% 82%)"/>
<path data-el="hills" fill="hsl(${hue} 30% 16%)" d="M0 ${H * 0.7}Q${W * 0.25} ${H * 0.52} ${W * 0.5} ${H * 0.68}T${W} ${H * 0.62}V${H}H0Z"/>
<g class="man" data-el="the-man"><rect x="${W * 0.44}" y="${H * 0.52}" width="${r * 0.9}" height="${H * 0.26}" rx="${r * 0.2}" fill="#0d1416"/><circle cx="${W * 0.44 + r * 0.45}" cy="${H * 0.49}" r="${r * 0.42}" fill="hsl(${(hue + 20) % 360} 45% 72%)"/></g>
<g class="case" data-el="briefcase"><rect x="${W * 0.56}" y="${H * 0.69}" width="${r * 1.3}" height="${r * 0.9}" rx="10" fill="#7a4a24"/><rect x="${W * 0.56 + r * 0.45}" y="${H * 0.69 - r * 0.18}" width="${r * 0.4}" height="${r * 0.2}" fill="none" stroke="#7a4a24" stroke-width="10"/></g></svg><h1 data-el="title">${title}</h1></div>
<script>RM.scene('${id}',(s)=>{const{tl}=s
tl.fromTo('.sun',{y:0},{y:-${Math.round(H * 0.05)},duration:s.D,ease:'none'},0)
tl.fromTo('.man',{x:-${Math.round(W * 0.16)}},{x:${Math.round(W * 0.04)},duration:s.D*0.8,ease:'sine.inOut'},0)
tl.fromTo('.case',{opacity:0,y:30},{opacity:1,y:0,duration:0.6},Math.min(1,s.D*0.3))
s.words('h1',{at:0.2,by:'words',from:'rise',each:0.12,dur:0.5})})</script>`
}
/** A voice made of soft noise, one burst for each word, so there is a real wave to look at. */
function wav(file: string, seconds: number, words: number[]) {
  const rate = 16000
  const n = Math.round(seconds * rate)
  const b = Buffer.alloc(44 + n * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) { const t = i / rate; const w = words.findLast((x) => x <= t); const d = w == null ? 9 : t - w; const e = d < 0.26 ? Math.sin((Math.PI * d) / 0.26) : 0; b.writeInt16LE(Math.round(e * 9000 * Math.sin(2 * Math.PI * (130 + 30 * Math.sin(t * 3)) * t) * (0.7 + 0.3 * Math.sin(t * 777))), 44 + i * 2) }
  fs.writeFileSync(file, b)
}
export function plantStory(home: string, o: Story = {}): string {
  const wide = o.wide ?? false
  const [W, H] = wide ? [1920, 1080] : [1080, 1920]
  const count = o.scenes ?? (wide ? 47 : 11)
  const id = o.id ?? (wide ? 'long-story' : 'short-story')
  const style = o.style ?? 'silhouette'
  const dir = path.join(home, 'videos/Projects', id)
  for (const d of ['stage/scenes', 'audio', 'assets', 'previews', 'logs']) fs.mkdirSync(path.join(dir, d), { recursive: true })
  const audio: Partial<AudioClip>[] = []
  const captions: Partial<Caption>[] = []
  const scenes = Array.from({ length: count }, (_, i): Scene => {
    const sid = `scene-${String(i + 1).padStart(3, '0')}`
    const name = PLACES[i % PLACES.length] + (i >= PLACES.length ? `, ${Math.floor(i / PLACES.length) + 1}` : '')
    const line = SAID[i % SAID.length]
    const words = line.split(' ')
    const duration = Math.round((wide ? 6.4 + ((i * 7) % 5) * 0.9 : 2.6 + ((i * 7) % 5) * 0.55) * 30) / 30
    const h = path.join(dir, 'history/scenes', sid)
    fs.mkdirSync(h, { recursive: true })
    const elements = [{ id: 'title', name: 'Title', type: 'text' as const }, { id: 'the-man', name: 'the man', type: 'figure' as const }, { id: 'briefcase', name: 'the briefcase', type: 'shape' as const }, { id: 'moon', name: 'the moon', type: 'shape' as const }, { id: 'hills', name: 'the hills', type: 'shape' as const }, { id: 'sky', name: 'the sky', type: 'background' as const }]
    fs.writeFileSync(path.join(h, 'r1.html'), scene(sid, i, W, H, name))
    fs.writeFileSync(path.join(h, 'r1.json'), JSON.stringify({ duration, elements, at: Date.now(), note: 'First drawing' }))
    if (o.voice !== false) {
      const step = Math.min(0.34, (duration - 0.5) / words.length)
      const at = words.map((_, k) => +(0.2 + k * step).toFixed(3))
      wav(path.join(dir, 'audio', `voice-${i + 1}.wav`), duration - 0.1, at)
      audio.push({ id: `vo-${i + 1}`, kind: 'narration', name: `Voice: ${line.slice(0, 40)}`, file: `audio/voice-${i + 1}.wav`, sceneId: sid, start: 0, duration: duration - 0.1, source: duration - 0.1, said: words.map((text, k) => ({ text, at: at[k] })), speech: [{ from: 0.2, to: duration - 0.3 }] })
      for (let k = 0; k < words.length; k += 4) { const end = at[k + 4] ?? duration - 0.15; captions.push({ id: `vo-${i + 1}-${k}`, text: words.slice(k, k + 4).join(' '), sceneId: sid, start: at[k], duration: +(end - at[k]).toFixed(3), at: at.slice(k, k + 4).map((t) => +(t - at[k]).toFixed(3)) }) }
    }
    return { id: sid, name, description: `${name}. A man in a dark suit walks into the light, and the briefcase stands on the ground beside him.`, purpose: '', camera: '', duration, authored: duration, fit: 'stretch', transition: { type: i % 4 === 3 ? 'crossfade' : 'cut', duration: 0.4 }, state: 'ready', problems: [], rev: 1, elements, overrides: {}, marks: {} }
  })
  const total = scenes.reduce((n, s) => n + s.duration, 0)
  wav(path.join(dir, 'audio', 'music.wav'), Math.min(60, total), Array.from({ length: 200 }, (_, k) => k * 0.5))
  audio.push({ id: 'mu-1', kind: 'music', name: 'Slow strings', file: 'audio/music.wav', sceneId: null, start: 0, duration: Math.min(60, total), source: Math.min(60, total), volume: 0.4, fadeIn: 0.8, fadeOut: 1.5 })
  const each = Math.ceil(count / 5)
  const chapters = o.chapters ?? wide ? CHAPTERS.map((name, i) => ({ name, scene: scenes[i * each]?.id })).filter((c) => c.scene) : undefined
  const now = Date.now()
  const p = Project.parse({ schema: 1, id, name: o.name ?? (wide ? 'The man who jumped' : 'The dark suit'), brief: { story: 'A test film for the studio, with a voice.', style, seconds: 60, narration: o.voice !== false }, direction: { title: o.name ?? (wide ? 'The man who jumped' : 'The dark suit'), logline: 'Test', cast: {} }, width: W, height: H, captionStyle: captionStyleOf(style, W), scenes, audio, captions, ...(chapters && { chapters }), gen: { stage: 'done', session: null, error: null }, createdAt: now, updatedAt: now, ...o.more })
  fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify(p))
  return id
}

/** Made-up numbers of films made elsewhere: enough of them that one kind of opening stands out, one with too few viewers, and one with none yet. */
export function plantResults(home: string) {
  const films: [string, string, string, string, number | null, number | null, number | null, number | null][] = [
    ['The key under the third step', 'confession', 'reversal', 'twist', 18400, 82, 71.5, 214], ['Nobody bought the lighthouse', 'confession', 'search', 'open', 9120, 79, 63, 88], ['I counted the spoons twice', 'confession', 'escalation', 'answer', 41000, 86, 74, 1204],
    ['A map with one road', 'challenge', 'search', 'echo', 3300, 68, 58, 21], ['The bridge that was sold three times over', 'consequence first', 'reversal', 'consequence', 12050, 71, 61, 96], ['Eleven clocks', 'missing thing', '', '', 2210, 66, 49.5, 9], ['Low water', 'challenge', 'choice', 'open', 61, 90, 80, 2], ['The last ferry', '', '', '', null, null, null, null]
  ]
  fs.writeFileSync(path.join(home, 'data/results.json'), JSON.stringify(films.map(([title, opening, story, ending, views, stayed, watched, shares], i) => ({ id: `+0000000${i}`, title, seconds: 45, opening, line: '', story, ending, views, stayed, watched, shares, made: 1000 - i }))))
}
