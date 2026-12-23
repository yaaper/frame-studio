import { app } from 'electron'
import { execFile, spawn, type ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import type { Settings, SettingsPatch } from '../shared/api'
import { DATA_NAME } from '../shared/brand'
import { Brief, MAX_SECONDS, MIN_SECONDS } from '../shared/model'
import { STYLES } from '../shared/styles'

export const resources = (...p: string[]) => path.join(app.isPackaged ? path.join(process.resourcesPath, 'studio') : path.join(app.getAppPath(), 'resources'), ...p)
export const userDir = (...p: string[]) => path.join(app.getPath('userData'), ...p)

const film = z.object({
  style: z.enum(['', ...STYLES.map((s) => s.id)]), aspect: Brief.shape.aspect.removeDefault(), seconds: z.number().min(MIN_SECONDS).max(MAX_SECONDS), pacing: Brief.shape.pacing.removeDefault(),
  captions: Brief.shape.captions.removeDefault(), language: z.string().trim().min(1).max(60), music: z.enum(['auto', 'off']), sfx: z.boolean()
}).strict()
const out = z.object({ height: z.union([z.literal(1080), z.literal(720)]), fps: z.union([z.literal(0), z.literal(24), z.literal(25), z.literal(30), z.literal(50), z.literal(60)]), quality: z.enum(['draft', 'good', 'best']), sound: z.boolean(), after: z.enum(['nothing', 'folder', 'play']) }).strict()
const own = { openIn: z.enum(['director', 'editor']), layout: z.enum(['strip', 'desk']), motion: z.enum(['system', 'less']) }
const SettingsSchema = z.object({
  film, export: out, ...own,
  claudePath: z.string().max(500), model: z.enum(['default', 'sonnet', 'opus', 'haiku']), projectsDir: z.string().min(1).max(500), exportDir: z.string().min(1).max(500),
  workers: z.number().int().min(1).max(8), previewQuality: z.number().min(0.25).max(1), reviewPass: z.boolean(), voiceCommand: z.string().max(1000)
})
/** What the window may change directly. Folders and programs are only ever picked in the system's own window. */
export const SettingsPatchShape = SettingsSchema.omit({ projectsDir: true, exportDir: true }).extend({ film: film.partial(), export: out.partial(), claudePath: z.literal('') }).partial().strict()
let cached: Settings | null = null
export const usualSettings = (): Settings => {
  const root = process.env.REEL_HOME || path.join(app.getPath('videos'), DATA_NAME)
  return {
    film: { style: '', aspect: '9:16', seconds: 30, pacing: 'balanced', captions: 'auto', language: 'English', music: 'auto', sfx: true }, export: { height: 1080, fps: 0, quality: 'good', sound: true, after: 'nothing' },
    openIn: 'director', layout: 'strip', motion: 'system',
    claudePath: '', model: 'default', projectsDir: path.join(root, 'Projects'), exportDir: path.join(root, 'Exports'), workers: 3, previewQuality: 0.6, reviewPass: true, voiceCommand: ''
  }
}
export function settings(): Settings {
  if (cached) return cached
  let saved: Record<string, unknown> = {}
  try { saved = JSON.parse(fs.readFileSync(userDir('settings.json'), 'utf8')) } catch { /* first run */ }
  // One damaged value must not take the others with it, least of all the folder the films are in.
  const usual = usualSettings()
  const keep = <T extends object>(base: T, shape: Record<string, z.ZodType>, from: unknown): T =>
    Object.fromEntries(Object.entries(base).map(([k, v]) => { const r = shape[k].safeParse((from as Record<string, unknown> | null)?.[k]); return [k, r.success ? r.data : v] })) as T
  cached = { ...keep(usual, SettingsSchema.shape, saved), film: keep(usual.film, film.shape, saved.film), export: keep(usual.export, out.shape, saved.export) }
  return cached
}
export function saveSettings(patch: SettingsPatch): Settings {
  const now = settings()
  cached = SettingsSchema.parse({ ...now, ...patch, film: { ...now.film, ...patch.film }, export: { ...now.export, ...patch.export } })
  writeJson(userDir('settings.json'), cached)
  return cached
}

/** Write next to the file, then rename, so a crash never leaves half a project behind. */
export function writeFile(file: string, data: string | Buffer) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(tmp, data)
  fs.renameSync(tmp, file)
}
export const writeJson = (file: string, v: unknown) => writeFile(file, JSON.stringify(v, null, 2))

/** Resolve a project-relative path and refuse anything that lands outside, links included. */
export function inside(root: string, rel: string): string | null {
  const base = path.resolve(root)
  const full = path.resolve(base, rel)
  if (full !== base && !full.startsWith(base + path.sep)) return null
  try {
    const real = fs.realpathSync(full)
    const realBase = fs.realpathSync(base)
    return real === realBase || real.startsWith(realBase + path.sep) ? full : null
  } catch {
    return full
  }
}

const log: string[] = []
export const logLines = () => log
export function writeLog(line: string) {
  log.push(`${new Date().toISOString().slice(11, 19)}  ${line.slice(0, 1200)}`)
  if (log.length > 800) log.splice(0, 200)
}

export const run = (cmd: string, args: string[], opt: { timeout?: number; input?: string; cwd?: string; env?: NodeJS.ProcessEnv } = {}) =>
  new Promise<{ code: number; out: string; err: string }>((resolve) => {
    const c = execFile(cmd, args, { timeout: opt.timeout ?? 60000, maxBuffer: 1 << 28, cwd: opt.cwd, env: opt.env, windowsHide: true }, (e, out, err) =>
      resolve({ code: e ? (typeof e.code === 'number' ? e.code : 1) : 0, out: String(out), err: String(err) || (e ? e.message : '') }))
    c.stdin?.on('error', () => {})
    c.stdin?.end(opt.input ?? '')
  })
export const runBytes = (cmd: string, args: string[]) =>
  new Promise<Buffer>((resolve, reject) => execFile(cmd, args, { encoding: 'buffer', maxBuffer: 1 << 29, windowsHide: true }, (e, out) => (e ? reject(e) : resolve(out))))

export function killTree(c: ChildProcess) {
  if (c.exitCode !== null || !c.pid) return
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(c.pid), '/T', '/F'], { windowsHide: true })
  else {
    try { process.kill(-c.pid, 'SIGTERM') } catch { c.kill('SIGTERM') }
    setTimeout(() => { if (c.exitCode === null) try { process.kill(-c.pid!, 'SIGKILL') } catch { c.kill('SIGKILL') } }, 2500).unref()
  }
}
export const ffmpeg = () => process.env.REEL_FFMPEG || 'ffmpeg'
export const ffprobe = () => process.env.REEL_FFPROBE || 'ffprobe'
