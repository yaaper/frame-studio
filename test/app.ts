import { _electron, type ElectronApplication, type Page } from 'playwright-core'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { Project, type Scene } from '../src/shared/model.ts'
import { captionStyleOf } from '../src/shared/styles.ts'

export const root = path.resolve(import.meta.dirname, '..')
let hidden: Promise<string> | null = null
export const unseen = process.platform === 'linux' && process.env.REEL_DISPLAY !== 'real'
export const UNSEEN = { WAYLAND_DISPLAY: 'none', XDG_SESSION_TYPE: 'x11', ELECTRON_OZONE_PLATFORM_HINT: 'x11' }
export const UNSEEN_ARGS = ['--ozone-platform=x11', '--mute-audio']
/** Test windows open on a private, invisible display, so they never cover or catch what a person is doing. */
export function display(): Promise<string> {
  if (process.platform !== 'linux' || process.env.REEL_DISPLAY === 'real') return Promise.resolve(process.env.DISPLAY ?? '')
  return (hidden ??= new Promise((ok, no) => {
    const x = spawn('Xvfb', ['-displayfd', '3', '-screen', '0', '1920x1200x24', '-nolisten', 'tcp'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe'] })
    process.on('exit', () => x.kill())
    x.once('error', () => no(new Error('Tests need Xvfb (sudo apt install xvfb), or REEL_DISPLAY=real to use the real screen')))
    x.stdio[3]!.once('data', (d: Buffer) => { ok(`:${String(d).trim()}`); x.unref(); (x.stdio[3] as unknown as { unref(): void }).unref() })
  }))
}
/** Takes a picture with the app's own capture. The test tool's screenshot call sometimes never returns while a film page is being swapped. */
export async function shoot(app: ElectronApplication, page: Page, file: string, part?: string) {
  const r = part ? await page.locator(part).evaluate((e) => { const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) } }) : null
  // The film paints in its own process, so both pages have to have shown their latest frame.
  const painted = () => new Promise<void>((ok) => { requestAnimationFrame(() => requestAnimationFrame(() => ok())); setTimeout(ok, 1000) })
  await Promise.all(page.frames().map((f) => f.evaluate(painted).catch(() => {})))
  await page.waitForTimeout(60)
  const url = page.url()
  for (let k = 0; k < 4; k++) {
    const png = await app.evaluate(async ({ BrowserWindow }, [r, url]) => {
      const shot = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL() === url)!.webContents.capturePage(r ?? undefined).then((i) => (i.isEmpty() ? '' : i.toPNG().toString('base64')))
      return Promise.race([shot, new Promise<string>((ok) => setTimeout(() => ok(''), 2500))])
    }, [r, url] as const)
    if (png) { fs.writeFileSync(file, Buffer.from(png, 'base64')); return file }
  }
  throw new Error('The window could not be captured')
}
export async function launch(home: string): Promise<{ app: ElectronApplication; page: Page; errors: string[] }> {
  fs.mkdirSync(home, { recursive: true })
  // REEL_GPU=1 draws with the real graphics card and no screen at all, for measuring.
  const gpu = !!process.env.REEL_GPU
  const env = { ...process.env, REEL_HOME: path.join(home, 'videos'), REEL_USER_DATA: path.join(home, 'data'), REEL_QUIET: '1', DISPLAY: gpu ? '' : await display() } as Record<string, string>
  delete env.ELECTRON_RUN_AS_NODE
  // On a Wayland desktop the app finds the real screen by itself, whatever DISPLAY says. So the way there is closed:
  // X11 only, a Wayland name that does not exist, and no sound out of the speakers.
  if (unseen) Object.assign(env, UNSEEN)
  // Without the one-time setup step an unpacked build has no sandbox helper, so tests run without it.
  // REEL_SANDBOX=1 turns it on. REEL_APP=<program> tests a packaged build.
  const box = process.env.REEL_SANDBOX
  const packed = process.env.REEL_APP
  const app = await _electron.launch({ executablePath: packed ?? path.join(root, 'node_modules/electron/dist/electron'), args: [...(gpu ? ['--ozone-platform=headless', '--use-angle=gl-egl', '--ignore-gpu-blocklist', '--mute-audio'] : unseen ? UNSEEN_ARGS : []), ...(box ? [] : ['--no-sandbox']), ...(packed ? [] : [root])], chromiumSandbox: !!box, env, timeout: 60000 })
  const page = await app.firstWindow()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.waitForFunction(() => 'studio' in window)
  return { app, page, errors }
}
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
