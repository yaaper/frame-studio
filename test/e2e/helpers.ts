import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Page } from 'playwright-core'
import { call, launch, root, shoot } from '../app.ts'
export { call, plant, root } from '../app.ts'

export async function studio(before?: (home: string) => void, opt: { fake?: string } = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-e2e-'))
  // Even a test that fails halfway leaves nothing in the temporary folder.
  process.on('exit', () => { try { fs.rmSync(home, { recursive: true, force: true }) } catch { /* still in use */ } })
  fs.mkdirSync(path.join(home, 'data'), { recursive: true })
  // Automatic tests never spend a person's Claude plan.
  fs.writeFileSync(path.join(home, 'data/settings.json'), JSON.stringify({ claudePath: path.join(root, 'test/fake-claude.mjs'), workers: 2 }))
  process.env.FAKE_MODE = opt.fake ?? 'ok'
  before?.(home)
  const s = await launch(home)
  s.page.setDefaultTimeout(8000)
  await s.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1440, 900))
  await s.page.evaluate(() => { const w = window as any; w.log = []; w.studio.on('project.changed', (l: any) => (w.live = l)); w.studio.on('export.state', (x: any) => (w.ex = x)); w.studio.on('project.activity', (a: any) => w.log.push(a.activity.text)); w.studio.on('toast', (t: any) => w.log.push(`! ${t.text}`)) })
  const file = (id: string, ...p: string[]) => path.join(home, 'videos/Projects', id, ...p)
  return { ...s, home, file, shoot: (to: string, part?: string) => shoot(s.app, s.page, to, part), project: (id: string) => JSON.parse(fs.readFileSync(file(id, 'project.json'), 'utf8')), close: async () => { await s.app.close().catch(() => {}); fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } }
}
export const settled = (page: Page, timeout = 60000) => page.waitForFunction(() => { const l = (window as any).live; return l && !l.busy && !['story', 'scenes', 'review', 'edit', 'idle'].includes(l.project.gen.stage) }, null, { timeout })
export const openFilm = async (page: Page, name: string) => { await page.getByRole('navigation').getByRole('button', { name: 'Projects' }).click(); await page.locator(`.card-hit[aria-label="Open ${name}"]`).click(); await page.locator('.screen iframe[data-on]').waitFor() }
export const view = async (page: Page, name: 'Director' | 'Editor' | 'Filmstrip' | 'Storyboard') => { await page.getByRole('radio', { name, exact: true }).click(); await page.waitForTimeout(450) }
/** Stand on one exact frame, the way a person would with the keyboard in Editor View. */
export const seekFrame = async (page: Page, n: number, fps = 30) => {
  if (!(await page.locator('.editor').count())) await view(page, 'Editor')
  await page.keyboard.press('Home')
  for (let i = 0; i < Math.floor(n / fps); i++) await page.keyboard.press('Shift+ArrowRight')
  for (let i = 0; i < n % fps; i++) await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(150)
}
export const newest = (page: Page) => page.waitForFunction(() => { const l = (window as any).live; return !l || !!document.querySelector('.screen iframe[data-on]')?.getAttribute('src')?.endsWith(`v=${l.film}`) })
export const film = (page: Page) => page.frames().filter((f) => f.url().includes('/film.html')).at(-1)!
export const until = async (fn: () => boolean | Promise<boolean>, what: string, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return; await new Promise((r) => setTimeout(r, 50)) } throw new Error(`Never happened: ${what}`) }
export const brief = { story: 'A yellow square crosses an empty frame and says hello.', style: 'kinetic-type', seconds: 9 }
export { call as ask }
