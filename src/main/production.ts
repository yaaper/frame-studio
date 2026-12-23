import { plain } from '../shared/words'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { Activity, SceneAction } from '../shared/api'
import { Direction, Question, SceneFile, StoryboardFile, type AudioClip, type Caption, type Project, type Scene } from '../shared/model'
import { captionStyleOf } from '../shared/styles'
import { fitDurations, snap, totalDuration } from '../shared/timing'
import type { AgentEvent, AgentResult, AgentRun } from './agent'
import { inspect, reviewSheet } from './checks'
import { claude } from './claude'
import { inside, resources, settings, writeFile, writeJson, writeLog } from './env'
import { clip, sounds, speak, takeSound } from './media'
import * as P from './prompts'
import { addNote, clearUndo, doc, freshSceneId, patchNote, projectDir, pushUndo, revSource, saveRev, setActivity, setBusy, snapshot, uid, update } from './store'

type Tell = (id: string, a: Activity) => void
let tell: Tell = () => {}
export const onActivity = (fn: Tell) => (tell = fn)

interface Job { cancelled: boolean; open: string | null; run: AgentRun | null; seen: Map<string, string>; ingest: Promise<void>; broken: Map<string, string[]>; changed: Set<string>; why: string; only: string | null }
const jobs = new Map<string, Job>()
const hash = (s: string) => createHash('sha1').update(s).digest('hex')
class Stop extends Error {}
/** Claude cannot go on without an answer. */
class Ask extends Error { constructor(public question: Question) { super(question.text) } }

const say = (id: string, text: string, sceneId: string | null = null, tone: Activity['tone'] = 'work') => {
  const a: Activity = { at: Date.now(), text, sceneId, tone }
  setActivity(id, a)
  tell(id, a)
}
const project = (id: string) => doc(id).project
const setScene = (id: string, sceneId: string, patch: Partial<Scene>, reload = false) => update(id, (p) => ({ ...p, scenes: p.scenes.map((s) => (s.id === sceneId ? { ...s, ...patch } : s)) }), { reload })
const stage = (id: string, s: Project['gen']['stage'], error: string | null = null) => update(id, (p) => ({ ...p, gen: { ...p.gen, stage: s, error } }), { reload: false })
const stagePath = (id: string, ...p: string[]) => projectDir(id, 'stage', ...p)

// ---- the folder Claude works in -----------------------------------------------
/** Claude sees this folder and nothing else: the plan, the scenes and the reference sheets. */
function layOut(id: string) {
  const p = project(id)
  fs.mkdirSync(stagePath(id, 'scenes'), { recursive: true })
  fs.mkdirSync(stagePath(id, 'reference'), { recursive: true })
  for (const f of ['question.json', 'attachments']) fs.rmSync(stagePath(id, f), { recursive: true, force: true })
  fs.copyFileSync(resources('reference/kit.md'), stagePath(id, 'reference/kit.md'))
  fs.copyFileSync(resources('styles', p.brief.style, 'scene.html'), stagePath(id, 'reference/example.html'))
  fs.copyFileSync(resources('styles', p.brief.style, 'cast.json'), stagePath(id, 'reference/example-cast.json'))
  writeJson(stagePath(id, 'reference/sounds.json'), sounds().map(({ id, kind, name, note, duration }) => ({ id, kind, name, note, seconds: duration })))
  if (p.direction) writeJson(stagePath(id, 'creative-direction.json'), p.direction)
  if (p.scenes.length) writeJson(stagePath(id, 'storyboard.json'), boardOf(p))
  const keep = new Set(p.scenes.map((s) => s.id))
  for (const f of fs.readdirSync(stagePath(id, 'scenes'))) if (!keep.has(f)) fs.rmSync(stagePath(id, 'scenes', f), { recursive: true, force: true })
  for (const s of p.scenes) {
    const html = s.rev > 0 ? revSource(id, s.id, s.rev) : null
    if (!html) continue
    writeFile(stagePath(id, 'scenes', s.id, 'scene.html'), html)
    writeJson(stagePath(id, 'scenes', s.id, 'scene.json'), { id: s.id, duration: s.authored, elements: s.elements })
  }
}
/** Captions made from the narration carry their own mark, so they can be remade when the words change. */
const spoken = (c: Caption) => c.id.startsWith('vo-')
/** The project written back as a storyboard, so hand edits are what Claude reads. */
function boardOf(p: Project): StoryboardFile {
  const music = p.audio.find((a) => a.kind === 'music')
  const soundId = (a: AudioClip) => sounds().find((s) => (a.raw ?? a.file).endsWith(`/${s.file}`))?.id
  return {
    title: p.name,
    music: music && soundId(music) ? { track: soundId(music)!, volume: music.volume } : null,
    scenes: p.scenes.map((s) => ({
      id: s.id, name: s.name, description: s.description, purpose: s.purpose, duration: +s.duration.toFixed(3), camera: s.camera,
      sound: p.audio.filter((a) => a.sceneId === s.id && a.kind === 'sfx' && soundId(a)).map((a) => ({ sound: soundId(a)!, at: +a.start.toFixed(3), volume: a.volume, duration: +a.duration.toFixed(3) })),
      captions: p.captions.filter((c) => c.sceneId === s.id && !spoken(c)).map((c) => ({ text: c.text, at: +c.start.toFixed(3), duration: +c.duration.toFixed(3) })),
      narration: p.captions.filter((c) => c.sceneId === s.id && spoken(c)).sort((a, b) => a.start - b.start).map((c) => c.text).join(' ') || (p.audio.find((a) => a.kind === 'narration' && a.sceneId === s.id)?.name.replace(/^Voice: /, '') ?? ''),
      transition: s.transition
    }))
  }
}
const readJson = (file: string): unknown => JSON.parse(fs.readFileSync(file, 'utf8'))
const issues = (e: { issues: { path: PropertyKey[]; message: string }[] }) => e.issues.slice(0, 8).map((i) => `${i.path.join('.') || 'file'}: ${i.message}`)

// ---- turning events into plain words -------------------------------------------
function narrate(id: string, job: Job, e: AgentEvent) {
  if (e.kind === 'session') return void update(id, (p) => ({ ...p, gen: { ...p.gen, session: e.id } }), { reload: false })
  if (e.kind === 'limit') return say(id, e.text, null, 'warn')
  if (e.kind === 'thinking') {
    const p = project(id)
    if (p.gen.stage === 'story' && !p.direction) return say(id, 'Working out the story')
    const next = p.gen.stage === 'scenes' ? p.scenes.find((s) => s.rev === 0 && s.state !== 'failed' && !job.seen.has(s.id)) : undefined
    if (!next) return
    if (next.state === 'planned') setScene(id, next.id, { state: 'generating' })
    return say(id, `Working out how “${next.name}” moves`, next.id)
  }
  if (e.kind !== 'tool' || !e.path) return
  const rel = path.isAbsolute(e.path) ? path.relative(fs.realpathSync(stagePath(id)), e.path) : e.path
  const sceneId = /scene-\d{3}/.exec(rel)?.[0] ?? null
  const scene = project(id).scenes.find((s) => s.id === sceneId)
  const writes = e.name === 'Write' || e.name === 'Edit'
  if (e.phase === 'end') {
    // A finished scene is often touched several times in a row. It counts once Claude moves on.
    if (writes && scene && e.ok) { if (scene.rev === 0) queueIngest(id, job, scene.id); else job.open = scene.id }
    return
  }
  if (job.open && job.open !== sceneId) { queueIngest(id, job, job.open); job.open = null }
  if (e.name === 'Skill') return say(id, /style-/.test(e.path) ? 'Studying the look' : /story|short/.test(e.path) ? 'Finding the shape of the story' : /quality/.test(e.path) ? 'Getting ready to review' : 'Preparing')
  if (writes && /creative-direction/.test(rel)) return say(id, 'Choosing the palette and the cast')
  if (writes && /storyboard/.test(rel)) return say(id, 'Drawing up the storyboard')
  if (writes && scene) {
    if (job.only && job.only !== scene.id && scene.rev > 0) return
    if (scene.state !== 'generating' && /scene\.html$/.test(rel)) setScene(id, scene.id, { state: 'generating' })
    if (/scene\.html$/.test(rel)) say(id, scene.rev ? `Reworking “${scene.name}”` : `Animating “${scene.name}”`, scene.id)
    return
  }
  if (e.name === 'Read' && /^review/.test(rel) && scene) return say(id, `Looking over “${scene.name}”`, scene.id)
}

// ---- taking scenes in ------------------------------------------------------------
function queueIngest(id: string, job: Job, sceneId: string) {
  // A request about one scene can only change that scene, or bring in a new one.
  if (job.only && job.only !== sceneId && (project(id).scenes.find((s) => s.id === sceneId)?.rev ?? 0) > 0) return
  job.ingest = job.ingest.then(() => ingest(id, job, sceneId)).catch((e) => writeLog(`Scene ${sceneId}: ${(e as Error).message}`))
}
/** A scene file changed on disk. If it is new and it works, it becomes the scene's next version. */
async function ingest(id: string, job: Job, sceneId: string) {
  const file = stagePath(id, 'scenes', sceneId, 'scene.html')
  const metaFile = stagePath(id, 'scenes', sceneId, 'scene.json')
  if (job.cancelled || !fs.existsSync(file) || !fs.existsSync(metaFile)) return
  const html = fs.readFileSync(file, 'utf8')
  const metaText = fs.readFileSync(metaFile, 'utf8')
  const key = hash(html + metaText)
  if (job.seen.get(sceneId) === key) return
  job.seen.set(sceneId, key)
  let p = project(id)
  let scene = p.scenes.find((s) => s.id === sceneId)
  if (!scene) return
  let meta: ReturnType<typeof SceneFile.parse>
  try {
    const r = SceneFile.safeParse(JSON.parse(metaText))
    if (!r.success) throw new Error(`scene.json: ${issues(r.error).join('; ')}`)
    meta = r.data
  } catch (e) {
    job.broken.set(sceneId, [(e as Error).message])
    return
  }
  const authored = scene.rev === 0 ? scene.duration : meta.duration
  // A redrawn scene that matches its slot plays straight, with no stretching.
  const trial: Scene = { ...scene, authored, elements: meta.elements, overrides: {} }
  const tmp = projectDir(id, 'previews', sceneId, 'incoming')
  fs.rmSync(tmp, { recursive: true, force: true })
  const seen = await inspect(p, trial, html, tmp)
  if (seen.errors.length) {
    writeLog(`${sceneId} has problems: ${seen.errors.join(' | ')}`)
    job.broken.set(sceneId, seen.errors)
    setScene(id, sceneId, { state: scene.rev ? 'review' : 'generating', problems: seen.errors })
    return
  }
  const rev = saveRev(id, sceneId, html, { duration: authored, elements: meta.elements }, job.why)
  fs.rmSync(projectDir(id, 'previews', sceneId, `r${rev}`), { recursive: true, force: true })
  fs.renameSync(tmp, projectDir(id, 'previews', sceneId, `r${rev}`))
  job.broken.delete(sceneId)
  job.changed.add(sceneId)
  p = project(id)
  scene = p.scenes.find((s) => s.id === sceneId)!
  const lost = Object.keys(scene.overrides).filter((k) => !meta.elements.some((e) => e.id === k) && !html.includes(`data-el="${k}"`) && !html.includes(`'${k}'`))
  setScene(id, sceneId, { rev, authored, elements: meta.elements, state: seen.warnings.length ? 'review' : 'ready', problems: seen.warnings }, true)
  say(id, `“${scene.name}” is ready`, sceneId, 'done')
  if (lost.length) addNote(id, { from: 'studio', sceneId, status: 'done', changes: [], text: `Your own changes to ${lost.map((l) => `“${l}”`).join(', ')} no longer apply, because the new drawing does not have ${lost.length > 1 ? 'them' : 'it'}. The earlier version is still under Versions.` })
}
const sweep = async (id: string, job: Job) => {
  job.open = null
  for (const s of project(id).scenes) queueIngest(id, job, s.id)
  await job.ingest
}

// ---- running Claude ----------------------------------------------------------------
async function turn(id: string, job: Job, prompt: (fresh: boolean) => string): Promise<AgentResult> {
  const ask = async (session: string | null, fresh: boolean) => {
    if (job.cancelled) throw new Stop()
    const logFile = projectDir(id, 'logs', `${new Date().toISOString().slice(0, 10)}.jsonl`)
    fs.mkdirSync(path.dirname(logFile), { recursive: true })
    job.run = claude.run({ cwd: fs.realpathSync(stagePath(id)), prompt: prompt(fresh), session, onEvent: (e) => narrate(id, job, e), onRaw: (l) => !l.includes('"thinking_tokens"') && fs.appendFile(logFile, `${l}\n`, () => {}) })
    return job.run.done
  }
  const session = project(id).gen.session
  let r = await ask(session, !session)
  if (r.reason === 'lost-session') r = await ask(null, true)
  job.run = null
  if (job.cancelled || r.reason === 'cancelled') throw new Stop()
  if (r.denied.length) {
    writeLog(`Refused: ${r.denied.join(', ')}`)
    addNote(id, { from: 'studio', sceneId: job.only, status: 'done', changes: [], text: `Claude wanted to do something this studio does not allow (${[...new Set(r.denied.map((d) => d.split(' ')[0]))].slice(0, 3).join(', ')}), so it was refused. Nothing outside this film was touched.` })
  }
  if (!r.ok) {
    throw new Error({
      'signed-out': 'Claude Code needs you to sign in again. Open Settings to do that, then continue.',
      limit: 'Your Claude plan has reached its usage limit for now. Everything drawn so far is saved. Continue when the limit resets.',
      failed: `Claude Code stopped early. ${r.text.slice(0, 220)}`
    }[r.reason as string] ?? 'Claude Code stopped early.')
  }
  await sweep(id, job)
  return r
}
/** Give Claude the exact errors, up to twice, before giving up on a scene. */
async function repair(id: string, job: Job) {
  for (let round = 0; round < 2 && job.broken.size; round++) {
    for (const [sceneId, errors] of [...job.broken]) {
      const s = project(id).scenes.find((x) => x.id === sceneId)
      if (!s) { job.broken.delete(sceneId); continue }
      say(id, `Fixing “${s.name}”`, sceneId)
      await turn(id, job, () => P.repairPrompt(sceneId, errors))
    }
  }
  for (const [sceneId, errors] of job.broken) {
    const s = project(id).scenes.find((x) => x.id === sceneId)
    // An older version that works is always better than a new one that does not.
    if (s) setScene(id, sceneId, s.rev ? { state: 'ready', problems: [] } : { state: 'failed', problems: errors })
  }
}

// ---- storyboard ----------------------------------------------------------------------
async function soundFor(id: string, board: StoryboardFile, p: Project, scale: Map<string, number>): Promise<AudioClip[]> {
  const out: AudioClip[] = []
  const total = totalDuration(p)
  if (board.music && p.brief.music !== 'off') {
    const s = await takeSound(id, board.music.track).catch(() => null)
    if (s) for (let at = 0; at < total - 0.5; at += s.duration - 3) out.push(clip({ id: `sb-${uid(4)}`, kind: 'music', name: s.name, file: s.file, source: s.duration, start: at, duration: Math.min(s.duration, total - at), volume: board.music.volume, fadeIn: at ? 3 : 0, fadeOut: at + s.duration >= total ? Math.min(2, total / 6) : 3 }))
    else writeLog(`No track called ${board.music.track}`)
  }
  if (p.brief.sfx) for (const sc of board.scenes) for (const f of sc.sound) {
    const s = await takeSound(id, f.sound).catch(() => null)
    const scene = p.scenes.find((x) => x.id === sc.id)
    if (!s || !scene) { writeLog(`No sound called ${f.sound}`); continue }
    const start = Math.min(f.at * (scale.get(sc.id) ?? 1), scene.duration - 0.05)
    const bed = s.duration > 6
    const duration = Math.min(f.duration ?? s.duration, s.duration, bed ? scene.duration - start : s.duration)
    out.push(clip({ id: `sb-${uid(4)}`, kind: 'sfx', name: s.name, file: s.file, source: s.duration, sceneId: sc.id, start, duration: Math.max(0.05, duration), volume: f.volume, fadeIn: bed ? 0.25 : 0, fadeOut: bed ? 0.35 : 0 }))
  }
  return out
}
const phrases = (text: string) => {
  const words = text.trim().split(/\s+/)
  const out: string[] = []
  let cur: string[] = []
  for (const w of words) { cur.push(w); if ((/[.!?;:,]$/.test(w) && cur.length >= 3) || cur.length >= 7) { out.push(cur.join(' ')); cur = [] } }
  if (cur.length) { if (cur.length < 3 && out.length) out[out.length - 1] += ` ${cur.join(' ')}`; else out.push(cur.join(' ')) }
  return out
}
async function voiceFor(id: string, board: StoryboardFile): Promise<{ audio: AudioClip[]; captions: Caption[] }> {
  const p = project(id)
  const audio: AudioClip[] = []
  const captions: Caption[] = []
  for (const sc of board.scenes) {
    const scene = p.scenes.find((s) => s.id === sc.id)
    if (!sc.narration.trim() || !scene) continue
    let len = Math.min(scene.duration - 0.2, sc.narration.split(/\s+/).length / 2.3)
    if (settings().voiceCommand) {
      say(id, `Recording the voice for “${scene.name}”`, scene.id)
      const v = await speak(id, sc.narration)
      len = v.duration
      // The voice is never cut off: a scene that is too short for it waits.
      const need = snap(v.duration + 0.35, p.fps)
      if (need > scene.duration) update(id, (x) => ({ ...x, scenes: x.scenes.map((s) => (s.id === scene.id ? { ...s, duration: need, authored: need } : s)) }), { reload: false })
      audio.push(clip({ id: `sb-${uid(4)}`, kind: 'narration', name: `Voice: ${sc.narration}`.slice(0, 80), file: v.file, source: v.duration, sceneId: scene.id, start: 0.15, duration: v.duration }))
    }
    if (p.brief.captions === 'off') continue
    const parts = phrases(sc.narration)
    const chars = parts.reduce((n, x) => n + x.length, 0)
    let at = 0.15
    for (const text of parts) { const d = (len * text.length) / chars; captions.push({ id: `vo-${uid(4)}`, text, sceneId: scene.id, start: at, duration: Math.max(0.4, d) }); at += d }
  }
  return { audio, captions }
}
function readBoard(id: string): { board: StoryboardFile; direction: Direction } | { errors: string[] } {
  const errors: string[] = []
  const get = <T>(name: string, schema: { safeParse(v: unknown): { success: true; data: T } | { success: false; error: Parameters<typeof issues>[0] } }): T | null => {
    try {
      const r = schema.safeParse(readJson(stagePath(id, name)))
      if (r.success) return r.data
      errors.push(...issues(r.error).map((x) => `${name}: ${x}`))
    } catch (e) { errors.push(`${name}: ${(e as Error).message}`) }
    return null
  }
  const board = get<StoryboardFile>('storyboard.json', StoryboardFile as never)
  const direction = get<Direction>('creative-direction.json', Direction as never)
  if (board && new Set(board.scenes.map((s) => s.id)).size !== board.scenes.length) errors.push('storyboard.json: scene ids repeat')
  return board && direction && !errors.length ? { board, direction } : { errors }
}
async function developStory(id: string, job: Job) {
  stage(id, 'story')
  say(id, 'Reading your story')
  let r = await turn(id, job, () => P.storyPrompt(project(id)))
  let read = readBoard(id)
  for (let k = 0; 'errors' in read && k < 2; k++) {
    say(id, 'Tidying the storyboard')
    const errors = read.errors
    r = await turn(id, job, () => `The app could not read the plan:\n${errors.map((e) => `- ${e}`).join('\n')}\n\nFix those files. Then reply with one or two plain sentences about the film for the person who asked.`)
    read = readBoard(id)
  }
  if ('errors' in read) throw new Error(`The storyboard could not be read. ${read.errors[0]}`)
  const { board, direction } = read
  const p = project(id)
  const lengths = fitDurations(board.scenes.map((s) => s.duration), p.brief.seconds, p.fps)
  const scale = new Map(board.scenes.map((s, i) => [s.id, lengths[i] / s.duration]))
  const scenes: Scene[] = board.scenes.map((s, i) => ({
    id: s.id, name: s.name, description: s.description, purpose: s.purpose, camera: s.camera, duration: lengths[i], authored: lengths[i], fit: 'stretch',
    transition: i === 0 ? { type: 'cut', duration: 0.4 } : { type: s.transition.type, duration: Math.min(s.transition.duration, lengths[i] / 2) },
    state: 'planned', problems: [], rev: 0, elements: [], overrides: {}, marks: {}
  }))
  const next: Project = {
    ...p, scenes, direction, name: p.brief.title.trim() || board.title || direction.title || p.name,
    captionStyle: { ...captionStyleOf(p.brief.style, p.width), ...(p.brief.captions === 'auto' || p.brief.captions === 'off' ? {} : { look: p.brief.captions }) }
  }
  const captions: Caption[] = p.brief.captions === 'off' ? [] : board.scenes.flatMap((s) => (p.brief.narration && s.narration.trim() ? [] : s.captions).map((c) => ({ id: `sb-${uid(4)}`, text: c.text, sceneId: s.id, start: c.at * scale.get(s.id)!, duration: c.duration * scale.get(s.id)! })))
  update(id, () => ({ ...next, captions, audio: [] }))
  const audio = await soundFor(id, board, project(id), scale)
  update(id, (x) => ({ ...x, audio }), { reload: false })
  if (p.brief.narration) {
    const v = await voiceFor(id, board).catch((e: unknown) => { addNote(id, { from: 'studio', sceneId: null, status: 'done', changes: [], text: (e as Error).message }); return { audio: [], captions: [] } })
    const quiet = v.audio.length ? audio.map((a) => (a.kind === 'music' ? { ...a, volume: Math.min(a.volume, 0.18) } : a)) : audio
    update(id, (x) => ({ ...x, audio: [...quiet, ...v.audio], captions: [...x.captions, ...v.captions] }))
    if (!v.audio.length && !settings().voiceCommand) addNote(id, { from: 'studio', sceneId: null, status: 'done', changes: [], text: 'No voice is set up, so the narration is shown as captions. Add a voice in Settings, or import a recording in Editor View.' })
  }
  if (r.text) addNote(id, { from: 'studio', sceneId: null, status: 'done', changes: [], text: plain(r.text) })
}

async function drawScenes(id: string, job: Job) {
  stage(id, 'scenes')
  const todo = () => project(id).scenes.filter((s) => s.rev === 0)
  if (todo().length) await turn(id, job, (fresh) => P.scenesPrompt(project(id), todo(), fresh))
  await repair(id, job)
  // Claude can stop after a few scenes of a long film. Ask for the rest rather than leaving gaps.
  for (let k = 0; k < 2 && todo().some((s) => s.state !== 'failed'); k++) {
    await turn(id, job, () => P.scenesPrompt(project(id), todo(), false))
    await repair(id, job)
  }
  for (const s of todo()) if (s.state !== 'failed') setScene(id, s.id, { state: 'failed', problems: ['This scene was not drawn'] })
}
async function review(id: string, job: Job) {
  stage(id, 'review')
  say(id, 'Reviewing the frames')
  fs.rmSync(stagePath(id, 'review'), { recursive: true, force: true })
  const p = project(id)
  await Promise.all(p.scenes.filter((s) => s.rev > 0).map((s) => reviewSheet(p, s, stagePath(id, 'review', `${s.id}.jpg`))))
  const problems = p.scenes.filter((s) => s.problems.length).map((s) => ({ id: s.id, list: s.problems }))
  const r = await turn(id, job, () => P.reviewPrompt(project(id), problems))
  await repair(id, job)
  if (r.text) addNote(id, { from: 'studio', sceneId: null, status: 'done', changes: [], text: plain(r.text) })
}

/** After an edit, take in whatever changed in the plan: order, lengths, captions, sounds, new or dropped scenes. */
async function mergeBoard(id: string, before: string) {
  const file = stagePath(id, 'storyboard.json')
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') === before) {
    mergeDirection(id)
    return
  }
  const read = readBoard(id)
  if ('errors' in read) { writeLog(`Storyboard edit ignored: ${read.errors.join(' | ')}`); return }
  const was = StoryboardFile.parse(JSON.parse(before))
  const p = project(id)
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  const scenes: Scene[] = read.board.scenes.map((s) => {
    const old = p.scenes.find((x) => x.id === s.id)
    const prev = was.scenes.find((x) => x.id === s.id)
    const duration = Math.max(0.5, snap(s.duration, p.fps))
    const words = { name: s.name, description: s.description, purpose: s.purpose, camera: s.camera, transition: s.transition }
    return old
      ? { ...old, ...words, duration: prev && prev.duration === s.duration ? old.duration : duration }
      : { id: s.id, ...words, duration, authored: duration, fit: 'stretch' as const, state: 'planned' as const, problems: [], rev: 0, elements: [], overrides: {}, marks: {} }
  })
  const next: Project = { ...p, scenes, name: read.board.title && read.board.title !== was.title ? read.board.title : p.name }
  const soundChanged = !same(read.board.music, was.music) || !same(read.board.scenes.map((s) => [s.id, s.sound]), was.scenes.map((s) => [s.id, s.sound]))
  if (soundChanged) {
    const known = (a: AudioClip) => (a.kind === 'music' || a.kind === 'sfx') && sounds().some((s) => (a.raw ?? a.file).endsWith(`/${s.file}`))
    next.audio = [...p.audio.filter((a) => !known(a)), ...(await soundFor(id, read.board, next, new Map()))]
  }
  // New words are spoken and captioned again. The rest of the voice stays as it is.
  const resaid = read.board.scenes.filter((s) => s.narration.trim() !== (was.scenes.find((x) => x.id === s.id)?.narration ?? '').trim())
  const stale = new Set(resaid.map((s) => s.id))
  next.audio = next.audio.filter((a) => a.kind !== 'narration' || !a.sceneId || !stale.has(a.sceneId))
  if (!same(read.board.scenes.map((s) => [s.id, s.captions]), was.scenes.map((s) => [s.id, s.captions]))) next.captions = [...p.captions.filter((c) => !c.sceneId || spoken(c)), ...read.board.scenes.flatMap((s) => s.captions.map((c) => ({ id: `sb-${uid(4)}`, text: c.text, sceneId: s.id, start: c.at, duration: c.duration })))]
  next.captions = next.captions.filter((c) => !spoken(c) || !stale.has(c.sceneId ?? ''))
  const live = new Set(scenes.map((s) => s.id))
  next.audio = next.audio.filter((a) => !a.sceneId || live.has(a.sceneId))
  next.captions = next.captions.filter((c) => !c.sceneId || live.has(c.sceneId))
  update(id, () => next)
  if (resaid.some((s) => s.narration.trim())) {
    const v = await voiceFor(id, { ...read.board, scenes: resaid }).catch((e: unknown) => { addNote(id, { from: 'studio', sceneId: null, status: 'done', changes: [], text: (e as Error).message }); return null })
    if (v) update(id, (x) => ({ ...x, audio: [...x.audio, ...v.audio], captions: [...x.captions, ...v.captions] }))
  }
  mergeDirection(id)
}
function mergeDirection(id: string) {
  try {
    const d = Direction.parse(readJson(stagePath(id, 'creative-direction.json')))
    if (JSON.stringify(d) !== JSON.stringify(project(id).direction)) update(id, (p) => ({ ...p, direction: d }))
  } catch { /* keep the direction we have */ }
}

// ---- public ------------------------------------------------------------------------------
/** Nothing is being drawn once the work is over, also when a file was written again without a change. */
function rest(id: string) {
  for (const s of project(id).scenes) if (s.state === 'generating') setScene(id, s.id, { state: s.rev ? 'ready' : 'planned', problems: [] })
}
async function work(id: string, why: string, body: (job: Job) => Promise<void>, onFail: (message: string, stopped: boolean, ask: Question | null) => void) {
  if (jobs.has(id)) throw new Error('Claude is still working on this film. Wait for it to finish, or stop it.')
  const job: Job = { cancelled: false, open: null, run: null, seen: new Map(), ingest: Promise.resolve(), broken: new Map(), changed: new Set(), why, only: null }
  jobs.set(id, job)
  setBusy(id, true)
  try {
    layOut(id)
    for (const s of project(id).scenes) {
      const dir = stagePath(id, 'scenes', s.id)
      if (s.rev > 0 && fs.existsSync(path.join(dir, 'scene.html'))) job.seen.set(s.id, hash(fs.readFileSync(path.join(dir, 'scene.html'), 'utf8') + fs.readFileSync(path.join(dir, 'scene.json'), 'utf8')))
    }
    await body(job)
  } catch (e) {
    await job.ingest
    const stopped = e instanceof Stop
    if (!stopped && !(e instanceof Ask)) writeLog(`Work stopped: ${(e as Error).stack ?? e}`)
    rest(id)
    onFail(stopped ? 'Stopped.' : (e as Error).message, stopped, e instanceof Ask ? e.question : null)
  } finally {
    rest(id)
    jobs.delete(id)
    setActivity(id, null)
    setBusy(id, false)
  }
}
export const isRunning = (id: string) => jobs.has(id)
export function stop(id: string) {
  const j = jobs.get(id)
  if (!j) return
  j.cancelled = true
  j.run?.cancel()
  say(id, 'Stopping', null, 'warn')
}
export const stopAll = () => jobs.forEach((_, id) => stop(id))

/** Story, scenes, review. Picks up wherever the film was left. */
export function produce(id: string) {
  return work(id, 'First drawing', async (job) => {
    if (!project(id).scenes.length) await developStory(id, job)
    await drawScenes(id, job)
    if (settings().reviewPass && project(id).scenes.some((s) => s.rev > 0)) { job.why = 'Review fixes'; await review(id, job) }
    const failed = project(id).scenes.filter((s) => s.state === 'failed').length
    stage(id, 'done', failed ? `${failed} scene${failed > 1 ? 's' : ''} could not be drawn. Select it to try again.` : null)
    say(id, 'Your film is ready to watch', null, 'done')
    clearUndo(id)
    snapshot(id, 'First cut')
  }, (message, stopped) => stage(id, stopped ? 'cancelled' : 'failed', stopped ? null : message))
}

export async function act(id: string, a: SceneAction): Promise<void> {
  if (a.kind === 'resume') return produce(id)
  if (a.kind === 'answer') return answer(id, a.text)
  if (jobs.has(id)) throw new Error('Claude is still working on this film. Wait for it to finish, or stop it.')
  if (project(id).gen.ask) dismiss(id)
  const before = project(id)
  if (a.kind !== 'add' && a.kind !== 'direct' && !before.scenes.some((s) => s.id === a.sceneId)) throw new Error('That scene is not in this film')
  const scene = 'sceneId' in a ? before.scenes.find((s) => s.id === a.sceneId) : undefined
  const words = a.kind === 'direct' ? a.text.trim() : a.kind === 'add' ? `Add a scene: ${a.text.trim()}` : `Draw “${scene!.name}” again`
  if (!words) return
  snapshot(id, `Before “${words.slice(0, 110)}”`)
  const element = a.kind === 'direct' && scene ? (a.element ?? null) : null
  const files = a.kind === 'direct' ? (a.files ?? []) : []
  const noteId = addNote(id, { from: 'you', text: words, sceneId: scene?.id ?? null, status: 'working', changes: [] })
  const undoPoint = project(id)
  let added: string | null = null
  if (a.kind === 'add') {
    added = freshSceneId(id)
    const at = a.after ? before.scenes.findIndex((s) => s.id === a.after) + 1 : 0
    const s: Scene = { id: added, name: 'New scene', description: a.text.trim().slice(0, 1200), purpose: '', camera: '', duration: snap(a.seconds, before.fps), authored: snap(a.seconds, before.fps), fit: 'stretch', transition: { type: 'cut', duration: 0.4 }, state: 'planned', problems: [], rev: 0, elements: [], overrides: {}, marks: {} }
    update(id, (p) => ({ ...p, scenes: [...p.scenes.slice(0, at), s, ...p.scenes.slice(at)] }))
  }
  const back = before.gen.stage
  return work(id, words, async (job) => {
    stage(id, 'edit')
    if (scene) job.only = scene.id
    say(id, scene ? `Thinking about “${scene.name}”` : 'Thinking about your note', scene?.id ?? null)
    const given = files.map((f) => { const from = inside(projectDir(id), f); if (!from || !/^assets\/notes\//.test(f) || !fs.existsSync(from)) throw new Error('An attached file is missing'); const rel = `attachments/${path.basename(f)}`; fs.mkdirSync(stagePath(id, 'attachments'), { recursive: true }); fs.copyFileSync(from, stagePath(id, rel)); return rel })
    const board = fs.readFileSync(stagePath(id, 'storyboard.json'), 'utf8')
    const r = await turn(id, job, (fresh) => {
      const p = project(id)
      if (a.kind === 'add') { const i = p.scenes.findIndex((s) => s.id === added); return P.addScenePrompt(p, p.scenes[i], p.scenes[i - 1], p.scenes[i + 1], fresh) }
      if (a.kind === 'regenerate') return P.redrawPrompt(p, scene!, fresh)
      return scene ? P.directScenePrompt(p, scene, a.text, fresh, element, given) : P.directFilmPrompt(p, a.text, fresh, given)
    })
    const ask = questionIn(id)
    if (ask) throw new Ask(ask)
    await mergeBoard(id, board)
    await sweep(id, job)
    await repair(id, job)
    // A redraw made for a new length should play at that length, not be stretched twice.
    const undrawn = project(id).scenes.filter((s) => s.rev === 0 && s.state !== 'failed')
    if (undrawn.length) { await turn(id, job, (fresh) => P.scenesPrompt(project(id), undrawn, fresh)); await repair(id, job) }
    // Done means the new drawing works. When it does not, the film goes back to how it was.
    const target = scene?.id ?? added
    if (target && job.broken.has(target)) throw new Error('The new drawing did not work, so it was not used.')
    if (!target && job.broken.size && !job.changed.size) throw new Error('The new drawings did not work, so they were not used.')
    const changes = project(id).scenes.flatMap((s) => { const from = undoPoint.scenes.find((x) => x.id === s.id)?.rev ?? 0; return from && from !== s.rev ? [{ sceneId: s.id, from, to: s.rev }] : [] })
    pushUndo(id, undoPoint)
    stage(id, project(id).scenes.every((s) => s.rev > 0) ? 'done' : back === 'idle' ? 'done' : back)
    patchNote(id, noteId, { status: 'done' })
    addNote(id, { from: 'studio', text: plain(r.text) || 'Done.', sceneId: scene?.id ?? added, status: 'done', changes })
    say(id, 'Done', scene?.id ?? added, 'done')
  }, (message, stopped, ask) => {
    // Nothing half-finished stays: go back to how the film was before the request, and keep what was changed by hand meanwhile.
    update(id, (p) => ({
      ...undoPoint, name: p.name, fps: p.fps, normalize: p.normalize, mutedTracks: p.mutedTracks, hiddenTracks: p.hiddenTracks, captionStyle: p.captionStyle, notes: p.notes,
      audio: undoPoint.audio.map((c) => p.audio.find((x) => x.id === c.id) ?? c),
      gen: { ...p.gen, stage: back === 'edit' ? 'done' : back, error: null, ask: ask ? { ...ask, noteId, sceneId: scene?.id ?? null, element } : null }
    }))
    patchNote(id, noteId, { status: ask ? 'queued' : stopped ? 'cancelled' : 'failed' })
    if (ask) return void addNote(id, { from: 'studio', text: ask.text, sceneId: scene?.id ?? null, status: 'done', changes: [] })
    if (!stopped) addNote(id, { from: 'studio', text: `${message} Your film is unchanged.`, sceneId: scene?.id ?? null, status: 'failed', changes: [] })
  })
}

function questionIn(id: string): Question | null {
  try { return Question.parse(readJson(stagePath(id, 'question.json'))) } catch { return null }
}
/** The person answered. The first request runs again with the answer added. */
async function answer(id: string, text: string): Promise<void> {
  const p = project(id)
  const ask = p.gen.ask
  const first = ask && p.notes.find((n) => n.id === ask.noteId)
  if (!ask || !first) throw new Error('That question is no longer open')
  update(id, (x) => ({ ...x, gen: { ...x.gen, ask: null } }), { reload: false })
  patchNote(id, ask.noteId, { status: 'done' })
  const scene = ask.sceneId && p.scenes.some((s) => s.id === ask.sceneId) ? ask.sceneId : null
  return act(id, { kind: 'direct', sceneId: scene, element: ask.element, text: P.answered(first.text, ask.text, text.trim()).slice(0, 4000) })
}
export function dismiss(id: string) {
  const ask = project(id).gen.ask
  if (!ask) return
  update(id, (p) => ({ ...p, gen: { ...p.gen, ask: null } }), { reload: false })
  patchNote(id, ask.noteId, { status: 'cancelled' })
}
