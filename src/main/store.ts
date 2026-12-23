import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { Activity, LiveProject, ProjectCard, SceneVersion, Snapshot } from '../shared/api'
import { compile } from '../shared/compile'
import { ASPECTS, Project, type Brief, type Note } from '../shared/model'
import { applyOp, nextSceneId, type Op } from '../shared/ops'
import { totalDuration } from '../shared/timing'
import { inside, settings, writeFile, writeJson, writeLog } from './env'

interface Doc {
  project: Project
  undo: Project[]
  redo: Project[]
  film: number
  busy: boolean
  activity: Activity | null
  merge: { key: string; at: number } | null
}
const docs = new Map<string, Doc>()
let emit: (l: LiveProject) => void = () => {}
export const onChange = (fn: typeof emit) => (emit = fn)

export const projectDir = (id: string, ...p: string[]) => {
  if (!/^[a-z0-9-]{4,64}$/.test(id)) throw new Error('Not a project')
  return path.join(settings().projectsDir, id, ...p)
}
export const uid = (n = 5) => randomBytes(n).toString('hex')
const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32).replace(/-+$/, '') || 'film'

const read = (id: string): Project => Project.parse(JSON.parse(fs.readFileSync(projectDir(id, 'project.json'), 'utf8')))

export function revSource(id: string, sceneId: string, rev: number): string | null {
  try { return fs.readFileSync(projectDir(id, 'history/scenes', sceneId, `r${rev}.html`), 'utf8') } catch { return null }
}
export const sources = (p: Project) => Object.fromEntries(p.scenes.filter((s) => s.rev > 0).map((s) => [s.id, revSource(p.id, s.id, s.rev) ?? '']).filter(([, v]) => v))

export function live(id: string): LiveProject {
  const d = doc(id)
  return { project: d.project, film: d.film, canUndo: d.undo.length > 0 && !d.busy, canRedo: d.redo.length > 0 && !d.busy, busy: d.busy, activity: d.activity }
}
export function doc(id: string): Doc {
  let d = docs.get(id)
  if (!d) {
    const project = read(id)
    // Nothing can still be running after a restart. Unfinished scenes become retryable.
    if (['story', 'scenes', 'review', 'edit'].includes(project.gen.stage)) {
      const drawn = project.scenes.length > 0 && project.scenes.every((s) => s.rev > 0)
      project.gen = { ...project.gen, stage: drawn ? 'done' : 'cancelled', error: drawn ? null : 'The app closed before this film was finished.' }
    }
    project.scenes = project.scenes.map((s) => (s.state === 'generating' ? { ...s, state: s.rev ? 'ready' : 'planned' } : s))
    project.notes = project.notes.map((n) => (n.status === 'queued' || n.status === 'working' ? { ...n, status: 'cancelled' } : n))
    d = { project, undo: [], redo: [], film: Date.now(), busy: false, activity: null, merge: null }
    docs.set(id, d)
    writeFilm(d)
  }
  return d
}
function writeFilm(d: Doc) {
  writeFile(projectDir(d.project.id, 'film.html'), compile(d.project, sources(d.project), settings().previewQuality))
}

/** The one place a project changes. Saves, rebuilds the preview page, tells the window. */
export function commit(id: string, next: Project, opt: { undo?: boolean; reload?: boolean; merge?: string } = {}) {
  const d = doc(id)
  if (opt.undo) {
    const joined = opt.merge && d.merge?.key === opt.merge && Date.now() - d.merge.at < 900
    if (!joined) d.undo.push(d.project)
    if (d.undo.length > 120) d.undo.shift()
    d.redo = []
    d.merge = opt.merge ? { key: opt.merge, at: Date.now() } : null
  }
  d.project = { ...next, updatedAt: Date.now(), version: d.project.version + 1 }
  writeJson(projectDir(id, 'project.json'), d.project)
  writeFilm(d)
  if (opt.reload !== false) d.film++
  emit(live(id))
}
export const update = (id: string, fn: (p: Project) => Project, opt?: Parameters<typeof commit>[2]) => commit(id, fn(doc(id).project), opt)
export function setBusy(id: string, busy: boolean) { doc(id).busy = busy; emit(live(id)) }
export function setActivity(id: string, a: Activity | null) { doc(id).activity = a }
/** An AI change becomes one undo step, whatever happened during it. */
export function pushUndo(id: string, before: Project) { const d = doc(id); d.undo.push(before); d.redo = []; d.merge = null }
export function clearUndo(id: string) { const d = doc(id); d.undo = []; d.redo = [] }

export function op(id: string, o: Op, liveEdit = false, merge?: string) {
  const d = doc(id)
  if (o.type === 'scene.duplicate') {
    const as = freshSceneId(id)
    fs.cpSync(projectDir(id, 'history/scenes', o.id), projectDir(id, 'history/scenes', as), { recursive: true })
    for (const f of fs.readdirSync(projectDir(id, 'history/scenes', as))) if (f.endsWith('.html')) {
      const file = projectDir(id, 'history/scenes', as, f)
      fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replaceAll(o.id, as))
    }
    if (fs.existsSync(projectDir(id, 'previews', o.id))) fs.cpSync(projectDir(id, 'previews', o.id), projectDir(id, 'previews', as), { recursive: true })
    o = { ...o, as }
  }
  if (o.type === 'scene.rev' && !revSource(id, o.id, o.rev)) throw new Error('That version is no longer on disk')
  if (o.type === 'scene.delete' && d.project.scenes.length === 1) throw new Error('A film needs at least one scene')
  const next = Project.parse(applyOp(d.project, o))
  if (o.type === 'scene.rev') {
    const meta = JSON.parse(fs.readFileSync(projectDir(id, 'history/scenes', o.id, `r${o.rev}.json`), 'utf8'))
    next.scenes = next.scenes.map((s) => (s.id === o.id ? { ...s, elements: meta.elements, authored: meta.duration } : s))
  }
  commit(id, next, { undo: true, reload: !liveEdit, merge })
}
export function step(id: string, back: boolean) {
  const d = doc(id)
  if (d.busy) throw new Error('Wait for Claude to finish, or stop it first')
  const from = back ? d.undo : d.redo
  const target = from.pop()
  if (!target) return
  ;(back ? d.redo : d.undo).push(d.project)
  d.merge = null
  commit(id, { ...target, notes: d.project.notes, gen: d.project.gen })
}

export function freshSceneId(id: string) {
  const taken = doc(id).project.scenes.map((s) => s.id)
  try { taken.push(...fs.readdirSync(projectDir(id, 'history/scenes')).filter((f) => /^scene-\d{3}$/.test(f))) } catch { /* none yet */ }
  return nextSceneId(taken)
}
/** Store a new version of a scene's files. Old versions are never overwritten. */
export function saveRev(id: string, sceneId: string, html: string, meta: { duration: number; elements: unknown[] }, note: string): number {
  const dir = projectDir(id, 'history/scenes', sceneId)
  fs.mkdirSync(dir, { recursive: true })
  const rev = Math.max(0, ...fs.readdirSync(dir).map((f) => Number(/^r(\d+)\.html$/.exec(f)?.[1] ?? 0))) + 1
  writeJson(path.join(dir, `r${rev}.json`), { ...meta, at: Date.now(), note })
  writeFile(path.join(dir, `r${rev}.html`), html)
  return rev
}
export function versions(id: string, sceneId: string): SceneVersion[] {
  const dir = projectDir(id, 'history/scenes', sceneId)
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir).flatMap((f) => {
    const rev = Number(/^r(\d+)\.html$/.exec(f)?.[1])
    if (!rev) return []
    let meta = { at: 0, note: '' }
    try { meta = JSON.parse(fs.readFileSync(path.join(dir, `r${rev}.json`), 'utf8')) } catch { /* keep blank */ }
    const frame = `previews/${sceneId}/r${rev}/06.jpg`
    return [{ rev, at: meta.at, note: meta.note, frame: fs.existsSync(projectDir(id, frame)) ? frame : null }]
  }).sort((a, b) => b.rev - a.rev)
}
export function snapshot(id: string, label: string) {
  writeJson(projectDir(id, 'history/snapshots', `${Date.now()}.json`), { label, project: doc(id).project })
  const all = fs.readdirSync(projectDir(id, 'history/snapshots')).sort()
  for (const f of all.slice(0, Math.max(0, all.length - 60))) fs.rmSync(projectDir(id, 'history/snapshots', f))
}
export function snapshots(id: string): Snapshot[] {
  const dir = projectDir(id, 'history/snapshots')
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir).filter((f) => /^\d+\.json$/.test(f)).sort().reverse().map((file) => {
    let label = ''
    try { label = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')).label } catch { /* unreadable */ }
    return { file, at: Number(file.slice(0, -5)), label }
  })
}
export function restore(id: string, file: string) {
  if (!/^\d+\.json$/.test(file)) throw new Error('Not a saved version')
  const d = doc(id)
  if (d.busy) throw new Error('Wait for Claude to finish, or stop it first')
  const p = Project.parse(JSON.parse(fs.readFileSync(projectDir(id, 'history/snapshots', file), 'utf8')).project)
  snapshot(id, 'Before going back to an earlier version')
  commit(id, { ...p, id, notes: d.project.notes, gen: { ...p.gen, session: d.project.gen.session, stage: p.scenes.every((s) => s.rev > 0) ? 'done' : 'cancelled' } }, { undo: true })
}

export function addNote(id: string, n: Omit<Note, 'id' | 'at'>): string {
  const note = { ...n, id: uid(4), at: Date.now() }
  update(id, (p) => ({ ...p, notes: [...p.notes, note].slice(-300) }), { reload: false })
  return note.id
}
export const patchNote = (id: string, noteId: string, patch: Partial<Note>) => update(id, (p) => ({ ...p, notes: p.notes.map((n) => (n.id === noteId ? { ...n, ...patch } : n)) }), { reload: false })

// ---- the shelf -------------------------------------------------------------
export function create(brief: Brief): string {
  const [width, height] = ASPECTS[brief.aspect]
  const words = brief.story.trim().split(/\s+/).slice(0, 6).join(' ')
  const name = brief.title.trim() || `${words}${brief.story.trim().split(/\s+/).length > 6 ? '…' : ''}`
  const id = `${slug(brief.title || words)}-${uid(3)}`
  const now = Date.now()
  const project = Project.parse({ schema: 1, id, name: name.slice(0, 100), brief, width, height, scenes: [], createdAt: now, updatedAt: now })
  for (const d of ['stage/scenes', 'audio', 'assets', 'previews', 'history/scenes', 'logs']) fs.mkdirSync(projectDir(id, d), { recursive: true })
  writeJson(projectDir(id, 'project.json'), project)
  return id
}
function card(p: Project): ProjectCard {
  const ready = p.scenes.filter((s) => s.rev > 0)
  // Frames spread across the whole film, so flipping a sheet runs through the story.
  const pool = ready.flatMap((s) => Array.from({ length: 12 }, (_, i) => `reel://p-${p.id}/previews/${s.id}/r${s.rev}/${String(i).padStart(2, '0')}.jpg`))
  const n = Math.min(20, pool.length)
  return {
    id: p.id, name: p.name, style: p.brief.style, seconds: p.scenes.length ? totalDuration(p) : p.brief.seconds, scenes: p.scenes.length, ready: ready.length, createdAt: p.createdAt, updatedAt: p.updatedAt, stage: p.gen.stage,
    frames: Array.from({ length: n }, (_, i) => pool[Math.floor(((i + 0.5) / n) * pool.length)])
  }
}
export function list(): ProjectCard[] {
  const root = settings().projectsDir
  if (!fs.existsSync(root)) return []
  return fs.readdirSync(root, { withFileTypes: true }).flatMap((e) => {
    if (!e.isDirectory() || !/^[a-z0-9-]{4,64}$/.test(e.name)) return []
    try { return [card(docs.get(e.name)?.project ?? read(e.name))] } catch (err) { writeLog(`Skipped ${e.name}: ${(err as Error).message.slice(0, 200)}`); return [] }
  }).sort((a, b) => b.updatedAt - a.updatedAt)
}
export function rename(id: string, name: string) { update(id, (p) => ({ ...p, name: name.trim().slice(0, 100) || p.name }), { undo: true, reload: false }) }
export function duplicate(id: string): string {
  const p = doc(id).project
  const as = `${slug(p.name)}-${uid(3)}`
  fs.cpSync(projectDir(id), projectDir(as), { recursive: true, filter: (f) => !/[\\/]logs[\\/]/.test(f) })
  const now = Date.now()
  writeJson(projectDir(as, 'project.json'), { ...p, id: as, name: `${p.name} copy`.slice(0, 100), createdAt: now, updatedAt: now, gen: { ...p.gen, session: null } })
  return as
}
export function remove(id: string) {
  if (docs.get(id)?.busy) throw new Error('Stop the running work before deleting this film')
  docs.delete(id)
  fs.rmSync(projectDir(id), { recursive: true, force: true })
}
/** Copy a project folder in. Links are refused, and only the parts a project needs come along. */
export function importFrom(dir: string): string {
  const p = Project.parse(JSON.parse(fs.readFileSync(path.join(dir, 'project.json'), 'utf8')))
  const walk = (d: string, depth = 0): void => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.isSymbolicLink()) throw new Error('This folder contains links to other places, so it was not imported')
      if (e.isDirectory() && depth < 6) walk(path.join(d, e.name), depth + 1)
    }
  }
  walk(dir)
  for (const s of p.scenes) if (s.rev > 0 && !fs.existsSync(path.join(dir, 'history/scenes', s.id, `r${s.rev}.html`))) throw new Error(`Scene “${s.name}” is missing its files`)
  for (const f of [...p.audio.map((a) => a.file), ...p.layers.flatMap((l) => (l.file ? [l.file] : []))]) if (!inside(dir, f)) throw new Error('A file reference points outside the project')
  const as = `${slug(p.name)}-${uid(3)}`
  for (const part of ['stage', 'audio', 'assets', 'previews', 'history']) if (fs.existsSync(path.join(dir, part))) fs.cpSync(path.join(dir, part), projectDir(as, part), { recursive: true })
  for (const part of ['stage/scenes', 'logs']) fs.mkdirSync(projectDir(as, part), { recursive: true })
  writeJson(projectDir(as, 'project.json'), { ...p, id: as, gen: { ...p.gen, session: null }, updatedAt: Date.now() })
  return as
}
/** Films that are now somewhere else are read again from there. Without a list: all of them. */
export const forget = (ids: string[] = [...docs.keys()]) => ids.forEach((id) => docs.delete(id))
export const isBusy = () => [...docs.values()].some((d) => d.busy)
