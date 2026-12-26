import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { Project, type Scene } from '../src/shared/model.ts'
import { captionStyleOf } from '../src/shared/styles.ts'
import { open, type App, type Page } from './window.ts'
export type { App, Page } from './window.ts'

export const root = path.resolve(import.meta.dirname, '..')
let hidden: Promise<string> | null = null
/** Test windows open on a private, invisible display, so they never cover or catch what a person is doing. */
export function display(): Promise<string> {
    return (hidden ??= new Promise((ok, no) => {
    const x = spawn('Xvfb', ['-displayfd', '3', '-screen', '0', '1920x1200x24', '-nolisten', 'tcp'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe'] })
    process.on('exit', () => x.kill())
    x.once('error', () => no(new Error('Tests need Xvfb (sudo apt install xvfb), or REEL_DISPLAY=real to use the real screen')))
    x.stdio[3]!.once('data', (d: Buffer) => { ok(`:${String(d).trim()}`); x.unref(); (x.stdio[3] as unknown as { unref(): void }).unref() })
  }))
}
/** Takes a picture of the window, or of one part of it. */
export async function shoot(page: Page, file: string, part?: string) {
  const painted = () => new Promise<void>((ok) => { requestAnimationFrame(() => requestAnimationFrame(() => ok())); setTimeout(ok, 1000) })
  await page.evaluate(painted)
  await page.film.evaluate(painted).catch(() => {})
  await page.waitForTimeout(60)
  await page.picture(file)
  if (part) {
    const b = await page.locator(part).boundingBox()
    const [w, h] = await page.evaluate(() => [innerWidth, innerHeight])
    const x = Math.max(0, Math.round(b.x)); const y = Math.max(0, Math.round(b.y))
    const cut = `${file}.cut.png`
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', file, '-vf', `crop=${Math.min(Math.round(b.width), w - x)}:${Math.min(Math.round(b.height), h - y)}:${x}:${y}`, '-frames:v', '1', cut])
    fs.renameSync(cut, file)
  }
  return file
}
/** The program under test: this repository's own build, or REEL_APP=<program> for an installed one. */
export const program = () => process.env.REEL_APP ?? path.join(root, 'engine/target/debug/reel-maker')
/** What a start of the app needs around it to be silent, out of sight and apart from the person's own films. */
export async function surroundings(home: string): Promise<Record<string, string>> {
  fs.mkdirSync(home, { recursive: true })
  const env = { ...process.env, REEL_HOME: path.join(home, 'videos'), REEL_USER_DATA: path.join(home, 'data'), REEL_QUIET: '1', REEL_MUTE: '1', /* The input method of the desktop swallows some keys in a window that is not on it. */ GTK_IM_MODULE: 'gtk-im-context-simple' } as Record<string, string>
  // The way to the real screen is closed. REEL_DISPLAY=real opens it, and REEL_DISPLAY=<name> uses a hidden desktop that has the graphics card.
  if (process.env.REEL_DISPLAY && process.env.REEL_DISPLAY !== 'real') Object.assign(env, { WAYLAND_DISPLAY: process.env.REEL_DISPLAY, GDK_BACKEND: 'wayland' })
  else if (process.env.REEL_DISPLAY !== 'real') { Object.assign(env, { DISPLAY: await display(), GDK_BACKEND: 'x11' }); delete env.WAYLAND_DISPLAY }
  return env
}
export const launch = async (home: string): Promise<{ app: App; page: Page; errors: string[] }> => open(program(), await surroundings(home))
/** Answers the next questions of the system's file dialogs. */
export const choose = (home: string, files: string[]) => fs.writeFileSync(path.join(home, 'data/picks.json'), JSON.stringify(files))
/** Lay a finished one-look film into the projects folder, the way the app itself stores it. */
export function plant(home: string, style: string, seconds: number[], extra: Partial<Project> = {}): string {
  const src = path.join(root, 'resources/styles', style)
  const html = fs.readFileSync(path.join(src, 'scene.html'), 'utf8')
  const id = extra.id ?? `demo-${style}`
  const dir = path.join(home, 'videos/Projects', id)
  const from = /RM\.scene\(\s*['"]([^'"]+)/.exec(html)![1]
  const els = [...html.matchAll(/data-el="([a-z0-9-]+)"/g)].map((m) => m[1])
  const scenes = seconds.map((duration, i): Scene => {
    const sid = `scene-${String(i + 1).padStart(3, '0')}`
    const h = path.join(dir, 'history/scenes', sid)
    fs.mkdirSync(h, { recursive: true })
    const elements = [...new Set(els)].map((e) => ({ id: e, name: e.replace(/-/g, ' '), type: 'text' as const }))
    fs.writeFileSync(path.join(h, 'r1.html'), html.replaceAll(from, sid))
    fs.writeFileSync(path.join(h, 'r1.json'), JSON.stringify({ duration, elements, at: Date.now(), note: 'First drawing' }))
    return { id: sid, name: `Scene ${i + 1}`, description: 'A test scene', purpose: '', camera: '', duration, authored: duration, fit: 'stretch', transition: { type: i ? 'crossfade' : 'cut', duration: 0.5 }, state: 'ready', problems: [], rev: 1, elements, overrides: {}, marks: {} }
  })
  for (const d of ['stage/scenes', 'audio', 'assets', 'previews', 'logs']) fs.mkdirSync(path.join(dir, d), { recursive: true })
  const now = Date.now()
  const p = Project.parse({ schema: 1, id, name: style, brief: { story: 'A test film for the studio.', style, seconds: 6 }, direction: { title: style, logline: 'Test', cast: JSON.parse(fs.readFileSync(path.join(src, 'cast.json'), 'utf8')) }, width: 1080, height: 1920, captionStyle: captionStyleOf(style, 1080), scenes, gen: { stage: 'done', session: null, error: null }, createdAt: now, updatedAt: now, ...extra })
  fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify(p))
  return id
}
export const call = (page: Page, name: string, arg?: unknown) => page.evaluate(([n, a]) => (window as never as { studio: { call(n: string, a?: unknown): Promise<unknown> } }).studio.call(n as string, a), [name, arg] as const) as Promise<any>
