// Where films and exported videos are kept, and moving films somewhere else without ever putting them at risk.
import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import type { FolderKind, MoveState, Offer, Place, Settings } from '../shared/api'
import { NAME } from '../shared/brand'
import { saveSettings, settings, usualSettings, userDir, writeLog } from './env'
import { forget } from './store'

const FILM = /^[a-z0-9-]{4,64}$/
const ARRIVING = '.arriving'
/** Copying a little less than the whole disk keeps the computer usable. */
const SPARE = 200e6

const real = (p: string) => { try { return fs.realpathSync(p) } catch { return path.resolve(p) } }
const within = (dir: string, root: string) => { const [a, b] = [real(dir), real(root)]; return a === b || a.startsWith(b.endsWith(path.sep) ? b : b + path.sep) }
export const filmsIn = (dir: string): string[] => {
  try { return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() && FILM.test(e.name) && fs.existsSync(path.join(dir, e.name, 'project.json'))).map((e) => e.name) } catch { return [] }
}
export const sizeOf = (dir: string, keep: (f: string) => boolean = () => true): number => {
  let n = 0
  try { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) n += sizeOf(f, keep); else if (e.isFile() && keep(f)) n += fs.statSync(f).size } } catch { /* gone */ }
  return n
}
/** The nearest folder that exists, so free space is known before a new folder is made. */
const standing = (dir: string): string => (fs.existsSync(dir) || path.dirname(dir) === dir ? dir : standing(path.dirname(dir)))
const freeAt = async (dir: string) => fs.promises.statfs(standing(dir)).then((d) => d.bavail * d.bsize, () => null)

const GONE = 'This folder cannot be reached. If it is on a drive, connect the drive, or choose another folder.'
/** The usual folder is made when it is first needed. Any other folder that is missing is on a drive that is not there. */
export function trouble(what: FolderKind, dir = settings()[what]): string | null {
  if (!fs.existsSync(dir)) return dir === usualSettings()[what] ? null : GONE
  try { fs.accessSync(dir, fs.constants.R_OK | fs.constants.W_OK); return null } catch { return 'The studio is not allowed to write in this folder.' }
}
export async function place(what: FolderKind): Promise<Place> {
  const dir = settings()[what]
  const problem = trouble(what)
  return { dir, usual: dir === usualSettings()[what], problem, free: problem ? null : await freeAt(dir), films: what === 'projectsDir' ? filmsIn(dir).length : 0 }
}

// ---- choosing ---------------------------------------------------------------------
/** Folders the person picked in the system's own window. Nothing else can be switched to. */
const offered = new Set<string>()
export async function offer(what: FolderKind, picked: string): Promise<Offer> {
  let dir = path.resolve(picked)
  const now = settings()[what]
  const usual = dir === usualSettings()[what]
  if (what === 'projectsDir') {
    if (fs.existsSync(path.join(dir, 'project.json'))) throw new Error('That folder is one film. Choose the folder that should hold all of them.')
    if (real(dir) !== real(now) && within(dir, now)) throw new Error('That folder is inside your films folder. Choose one outside it.')
    // Films are many folders. Among other files they get a folder of their own.
    const others = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => !f.startsWith('.') && f !== 'lost+found' && f !== 'System Volume Information') : []
    if (!usual && real(dir) !== real(now) && others.length && !filmsIn(dir).length) dir = path.join(dir, `${NAME} films`)
  }
  if (within(dir, userDir()) || within(dir, app.getAppPath())) throw new Error('That folder belongs to the app itself. Choose another one.')
  if (dir !== usualSettings()[what] || fs.existsSync(dir)) canWrite(standing(dir))
  offered.add(dir)
  const films = what === 'projectsDir' ? filmsIn(now) : []
  const bytes = films.reduce((n, f) => n + sizeOf(path.join(now, f)), 0)
  const sameDisk = devOf(now) === devOf(dir)
  const free = await freeAt(dir)
  return { dir, usual: dir === usualSettings()[what], problem: null, free, films: what === 'projectsDir' ? filmsIn(dir).length : 0, same: real(dir) === real(now), moving: films.length, bytes, sameDisk, room: sameDisk || free == null || free > bytes + SPARE }
}
const devOf = (dir: string) => fs.statSync(standing(dir)).dev
/** Asking the system is not enough on every kind of drive, so this writes a small file and takes it away again. */
function canWrite(dir: string) {
  const probe = path.join(dir, `.write-test-${process.pid}`)
  try { fs.writeFileSync(probe, ''); fs.rmSync(probe) } catch { throw new Error('The studio is not allowed to write in that folder. Choose another one.') }
}

// ---- moving -------------------------------------------------------------------------
let moving: { stop: boolean } | null = null
export const isMoving = () => moving !== null
export const stopMoving = () => { if (moving) moving.stop = true }

export async function use(what: FolderKind, dir: string, bring: boolean, tell: (s: MoveState | null) => void): Promise<{ settings: Settings; moved: number; stayed: number }> {
  if (!offered.has(dir)) throw new Error('Choose the folder again')
  if (moving) throw new Error('Your films are already being moved')
  const from = settings()[what]
  fs.mkdirSync(dir, { recursive: true })
  if (what === 'exportDir' || real(dir) === real(from)) return { settings: saveSettings({ [what]: dir }), moved: 0, stayed: 0 }
  if (!bring) { const next = saveSettings({ projectsDir: dir }); forget(); return { settings: next, moved: 0, stayed: filmsIn(from).length } }
  const job = (moving = { stop: false })
  try {
    const all = filmsIn(from)
    const go = all.filter((f) => !fs.existsSync(path.join(dir, f)))
    if (devOf(from) === devOf(dir)) shift(from, dir, go)
    else await carry(from, dir, go, job, tell)
    forget(all.filter((f) => !go.includes(f)))
    writeLog(`Moved ${go.length} films to another folder`)
    return { settings: settings(), moved: go.length, stayed: all.length - go.length }
  } finally {
    moving = null
    tell(null)
  }
}
/** On the same disk a film only changes its address. If one cannot, all go back. */
function shift(from: string, to: string, films: string[]) {
  const done: string[] = []
  try {
    for (const f of films) { fs.renameSync(path.join(from, f), path.join(to, f)); done.push(f) }
    saveSettings({ projectsDir: to })
  } catch (e) {
    for (const f of done) fs.renameSync(path.join(to, f), path.join(from, f))
    throw new Error(`Your films are still where they were. ${(e as Error).message}`)
  }
}
/** To another disk: copy everything, compare, switch, and only then remove the originals. */
async function carry(from: string, to: string, films: string[], job: { stop: boolean }, tell: (s: MoveState) => void) {
  const total = films.reduce((n, f) => n + sizeOf(path.join(from, f)), 0)
  const free = await freeAt(to)
  if (free != null && free < total + SPARE) throw new Error('There is not enough room in that folder. Your films are still where they were.')
  const hall = path.join(to, ARRIVING)
  let done = 0
  let told = 0
  const copy = async (a: string, b: string, name: string): Promise<void> => {
    await fs.promises.mkdir(b, { recursive: true })
    for (const e of await fs.promises.readdir(a, { withFileTypes: true })) {
      if (job.stop) throw new Error('Stopped')
      const [x, y] = [path.join(a, e.name), path.join(b, e.name)]
      if (e.isDirectory()) await copy(x, y, name)
      else if (e.isFile()) {
        await fs.promises.copyFile(x, y)
        const h = await fs.promises.open(y, 'r+')
        try { await h.sync() } finally { await h.close() }
        const [s, d] = await Promise.all([fs.promises.stat(x), fs.promises.stat(y)])
        if (s.size !== d.size) throw new Error(`${e.name} did not arrive whole`)
        await fs.promises.utimes(y, s.atime, s.mtime).catch(() => {})
        done += s.size
        if (Date.now() - told > 120) { told = Date.now(); tell({ done, total, name }) }
      }
    }
  }
  const nameOf = (f: string) => { try { return String(JSON.parse(fs.readFileSync(path.join(from, f, 'project.json'), 'utf8')).name) } catch { return 'a film' } }
  const landed: string[] = []
  try {
    await fs.promises.rm(hall, { recursive: true, force: true })
    for (const f of films) { const name = nameOf(f); tell({ done, total, name }); await copy(path.join(from, f), path.join(hall, f), name) }
    if (job.stop) throw new Error('Stopped')
    for (const f of films) { fs.renameSync(path.join(hall, f), path.join(to, f)); landed.push(f) }
    saveSettings({ projectsDir: to })
  } catch (e) {
    for (const f of landed) await fs.promises.rm(path.join(to, f), { recursive: true, force: true }).catch(() => {})
    await fs.promises.rm(hall, { recursive: true, force: true }).catch(() => {})
    throw new Error(`${job.stop ? 'Stopped.' : `The films could not be moved: ${(e as Error).message}.`} They are still where they were.`)
  }
  await fs.promises.rm(hall, { recursive: true, force: true }).catch(() => {})
  for (const f of films) await fs.promises.rm(path.join(from, f), { recursive: true, force: true }).catch((e: Error) => writeLog(`An old copy could not be removed: ${e.message}`))
}
