import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { Attachment, AudioTreatment, LibraryItem } from '../shared/api'
import type { AudioClip, AudioKind } from '../shared/model'
import { ffmpeg, ffprobe, inside, resources, run, runBytes, settings, userDir, writeJson } from './env'
import { projectDir, uid } from './store'

export const AUDIO_EXT = ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac']
export const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'webp']
export const NOTE_EXT = ['txt', 'md']
interface Sound { id: string; kind: 'music' | 'sfx'; name: string; note?: string; file: string; duration: number; source: string }
let soundCache: Sound[] | null = null
export const sounds = (): Sound[] => (soundCache ??= JSON.parse(fs.readFileSync(resources('sounds/library.json'), 'utf8')))

export async function duration(file: string): Promise<number> {
  const r = await run(ffprobe(), ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=codec_type:format=duration', '-of', 'json', file])
  try {
    const j = JSON.parse(r.out)
    const d = Number(j.format?.duration)
    return j.streams?.length && Number.isFinite(d) && d > 0 ? d : 0
  } catch { return 0 }
}
const safeName = (s: string) => s.normalize('NFKD').replace(/[^\w\-. ]+/g, '').trim().slice(0, 60) || 'file'
export const title = (file: string) => path.basename(file, path.extname(file)).replace(/[_-]+/g, ' ').trim().slice(0, 80) || 'Untitled'

/** Copy a bundled or saved sound into the project, so the project never depends on the library. */
export async function takeSound(id: string, itemId: string): Promise<{ file: string; duration: number; kind: AudioKind; name: string }> {
  const s = sounds().find((x) => x.id === itemId)
  const item = s ? null : saved().find((x) => x.id === itemId)
  if (!s && !item) throw new Error('That sound is not in the library')
  const from = s ? resources('sounds', s.file) : userDir('library', item!.file)
  const rel = `audio/library/${s ? s.file : path.basename(item!.file)}`
  fs.mkdirSync(projectDir(id, 'audio/library'), { recursive: true })
  if (!fs.existsSync(projectDir(id, rel))) fs.copyFileSync(from, projectDir(id, rel))
  return { file: rel, duration: s ? s.duration : item!.duration, kind: (s ? s.kind : item!.kind) as AudioKind, name: s ? s.name : item!.name }
}
/** Bring an outside file in. Anything the encoder cannot read as sound is refused. */
export async function importAudio(id: string, src: string, kind: AudioKind): Promise<{ file: string; duration: number; name: string }> {
  const d = await duration(src)
  if (!d) throw new Error(`“${path.basename(src)}” has no sound the studio can read`)
  const ext = path.extname(src).slice(1).toLowerCase()
  const keep = AUDIO_EXT.includes(ext)
  const rel = `audio/${kind}/${uid(3)}-${safeName(title(src))}.${keep ? ext : 'm4a'}`
  fs.mkdirSync(path.dirname(projectDir(id, rel)), { recursive: true })
  if (keep) fs.copyFileSync(src, projectDir(id, rel))
  else {
    const r = await run(ffmpeg(), ['-v', 'error', '-y', '-i', src, '-vn', '-c:a', 'aac', '-b:a', '192k', projectDir(id, rel)])
    if (r.code) throw new Error(`“${path.basename(src)}” could not be read`)
  }
  return { file: rel, duration: d, name: title(src) }
}
/** A name ending in .png proves nothing. The picture has to open. */
async function opens(src: string) {
  const r = await run(ffmpeg(), ['-v', 'error', '-i', src, '-frames:v', '1', '-f', 'null', '-'], { timeout: 20000 })
  if (r.code) throw new Error(`“${path.basename(src)}” is not a picture the studio can open`)
}
export async function importImage(id: string, src: string): Promise<{ file: string; name: string }> {
  const ext = path.extname(src).slice(1).toLowerCase()
  if (!IMAGE_EXT.includes(ext)) throw new Error('Use a PNG, JPEG or WebP picture')
  await opens(src)
  const rel = `assets/graphics/${uid(3)}-${safeName(title(src))}.${ext}`
  fs.mkdirSync(path.dirname(projectDir(id, rel)), { recursive: true })
  fs.copyFileSync(src, projectDir(id, rel))
  return { file: rel, name: title(src) }
}
export const clip = (c: Partial<AudioClip> & Pick<AudioClip, 'kind' | 'name' | 'file' | 'source'>): AudioClip => ({ id: uid(5), sceneId: null, start: 0, offset: 0, duration: c.source, volume: 1, fadeIn: 0, fadeOut: 0, muted: false, raw: null, speed: 1, level: false, clean: false, ...c })

/** Speed, levelling and noise reduction are worked into a new file, so what is heard here is exactly what is exported. The recording itself is never touched. */
export async function treat(id: string, a: AudioClip, patch: AudioTreatment): Promise<Partial<AudioClip>> {
  const want = { speed: a.speed, level: a.level, clean: a.clean, ...patch }
  const raw = a.raw ?? a.file
  const from = inside(projectDir(id), raw)
  if (!from || !fs.existsSync(from)) throw new Error('The original recording is missing from the project')
  const plain = want.speed === 1 && !want.level && !want.clean
  let file = raw
  if (!plain) {
    file = `audio/treated/${createHash('sha1').update(`${raw}${JSON.stringify(want)}`).digest('hex').slice(0, 14)}.flac`
    const to = projectDir(id, file)
    if (!fs.existsSync(to)) {
      fs.mkdirSync(path.dirname(to), { recursive: true })
      const steps = [
        ...(want.clean ? ['highpass=f=70', 'afftdn=nr=14:nf=-42:tn=1'] : []),
        ...(want.level ? ['loudnorm=I=-16:TP=-1.5:LRA=11'] : []),
        ...(want.speed !== 1 ? [`atempo=${want.speed}`] : [])
      ]
      const r = await run(ffmpeg(), ['-v', 'error', '-y', '-i', from, '-vn', '-af', `${steps.join(',')},aresample=48000`, '-sample_fmt', 's16', '-f', 'flac', `${to}.part`], { timeout: 180000 })
      if (r.code) { fs.rmSync(`${to}.part`, { force: true }); throw new Error(`The sound could not be changed. ${r.err.slice(0, 160)}`) }
      fs.renameSync(`${to}.part`, to)
    }
  }
  const source = await duration(projectDir(id, file))
  if (!source) throw new Error('The sound could not be changed')
  const k = a.speed / want.speed
  const offset = Math.min(a.offset * k, Math.max(0, source - 0.05))
  return { ...want, file, raw: plain ? null : raw, source, offset, duration: Math.max(0.05, Math.min(a.duration * k, source - offset)) }
}
/** Something to show Claude next to a request: a picture, or a page of notes. */
export async function attach(id: string, src: string): Promise<Attachment> {
  const ext = path.extname(src).slice(1).toLowerCase()
  const note = NOTE_EXT.includes(ext)
  if (!note && !IMAGE_EXT.includes(ext)) throw new Error('Attach a picture, or a .txt or .md file')
  if (note ? fs.statSync(src).size > 200_000 : fs.statSync(src).size > 30_000_000) throw new Error(`“${path.basename(src)}” is too large to attach`)
  if (!note) await opens(src)
  const file = `assets/notes/${uid(3)}-${safeName(title(src))}.${ext}`
  fs.mkdirSync(path.dirname(projectDir(id, file)), { recursive: true })
  fs.copyFileSync(src, projectDir(id, file))
  return { file, name: path.basename(src).slice(0, 80), url: note ? null : `reel://p-${id}/${encodeURI(file)}` }
}

/** Waveform peaks measured from the file itself, at 100 a second. */
export async function peaks(file: string, cacheDir: string): Promise<{ peaks: number[]; perSecond: number }> {
  const st = fs.statSync(file)
  const cache = path.join(cacheDir, `peaks-${createHash('sha1').update(`${path.basename(file)}${st.size}${st.mtimeMs}`).digest('hex').slice(0, 16)}.json`)
  if (fs.existsSync(cache)) return JSON.parse(fs.readFileSync(cache, 'utf8'))
  const raw = await runBytes(ffmpeg(), ['-v', 'error', '-i', file, '-ac', '1', '-ar', '8000', '-f', 's16le', '-'])
  const pcm = new Int16Array(raw.buffer, raw.byteOffset, raw.byteLength >> 1)
  const out: number[] = []
  for (let i = 0; i < pcm.length; i += 80) {
    let m = 0
    for (let k = i; k < Math.min(i + 80, pcm.length); k++) m = Math.max(m, Math.abs(pcm[k]))
    out.push(Math.round((m / 32768) * 1000) / 1000)
  }
  const r = { peaks: out, perSecond: 100 }
  writeJson(cache, r)
  return r
}

/** Optional voice: any local program that reads text on stdin and writes a WAV to {out}. */
export async function speak(id: string, text: string): Promise<{ file: string; duration: number }> {
  const cmd = settings().voiceCommand.trim()
  if (!cmd) throw new Error('No voice is set up. Add one in Settings, or import a recording.')
  const parts = (cmd.match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map((x) => x.replace(/^(["'])(.*)\1$/, '$2'))
  if (!parts.some((x) => x.includes('{out}'))) throw new Error('The voice command needs {out} where the WAV file goes')
  const rel = `audio/narration/voice-${uid(4)}.wav`
  fs.mkdirSync(projectDir(id, 'audio/narration'), { recursive: true })
  const [bin, ...args] = parts.map((x) => x.replaceAll('{out}', projectDir(id, rel)).replaceAll('{text}', text))
  const r = await run(bin, args, { input: text, timeout: 180000 })
  const d = fs.existsSync(projectDir(id, rel)) ? await duration(projectDir(id, rel)) : 0
  if (!d) throw new Error(`The voice program did not produce any sound. ${r.err.slice(0, 160)}`)
  return { file: rel, duration: d }
}

// ---- library -----------------------------------------------------------------
interface Saved { id: string; kind: LibraryItem['kind']; name: string; file: string; duration: number; style?: string; at: number }
const index = () => userDir('library', 'index.json')
export const saved = (): Saved[] => { try { return JSON.parse(fs.readFileSync(index(), 'utf8')) } catch { return [] } }
const write = (l: Saved[]) => writeJson(index(), l)
export function library(): LibraryItem[] {
  return [
    ...saved().map((s): LibraryItem => ({ id: s.id, kind: s.kind, name: s.name, note: '', url: s.kind === 'scene' ? `reel://media/library/${s.file}/frame.jpg` : `reel://media/library/${encodeURI(s.file)}`, duration: s.duration, builtIn: false, source: 'Added by you', style: s.style })),
    ...sounds().map((s): LibraryItem => ({ id: s.id, kind: s.kind, name: s.name, note: s.note ?? '', url: `reel://media/sounds/${s.file}`, duration: s.duration, builtIn: true, source: s.source }))
  ]
}
export async function addToLibrary(kind: 'music' | 'sfx' | 'narration' | 'image', src: string) {
  const ext = path.extname(src).slice(1).toLowerCase()
  const ok = kind === 'image' ? IMAGE_EXT.includes(ext) : AUDIO_EXT.includes(ext)
  const d = kind === 'image' ? 0 : await duration(src)
  if (!ok || (kind !== 'image' && !d)) throw new Error(`“${path.basename(src)}” is not a file the studio can use`)
  if (kind === 'image') await opens(src)
  const id = uid(5)
  const file = `${kind}/${id}.${ext}`
  fs.mkdirSync(userDir('library', kind), { recursive: true })
  fs.copyFileSync(src, userDir('library', file))
  write([{ id, kind, name: title(src), file, duration: d, at: Date.now() }, ...saved()])
}
export function removeFromLibrary(id: string) {
  const s = saved().find((x) => x.id === id)
  if (!s) return
  fs.rmSync(userDir('library', s.file), { recursive: true, force: true })
  write(saved().filter((x) => x.id !== id))
}
export function saveScene(name: string, seconds: number, style: string, files: { html: string; json: string; frame: string | null; cast: unknown }) {
  const id = uid(5)
  const dir = userDir('library', 'scene', id)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'scene.html'), files.html)
  fs.writeFileSync(path.join(dir, 'scene.json'), files.json)
  writeJson(path.join(dir, 'cast.json'), files.cast)
  if (files.frame) fs.copyFileSync(files.frame, path.join(dir, 'frame.jpg'))
  write([{ id, kind: 'scene', name, file: `scene/${id}`, duration: seconds, style, at: Date.now() }, ...saved()])
}
export function savedScene(id: string) {
  const s = saved().find((x) => x.id === id && x.kind === 'scene')
  if (!s) throw new Error('That scene is not in the library')
  const f = (n: string) => fs.readFileSync(userDir('library', s.file, n), 'utf8')
  return { name: s.name, html: f('scene.html'), meta: JSON.parse(f('scene.json')), cast: JSON.parse(f('cast.json')) }
}
