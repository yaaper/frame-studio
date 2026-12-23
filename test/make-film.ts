// Makes a film through the running app, exactly as the New video screen does, and logs what happens.
import fs from 'node:fs'
import path from 'node:path'
import { _electron } from 'playwright-core'
import { call, display, root, unseen, UNSEEN, UNSEEN_ARGS } from './app.ts'

const [home, briefFile, appDir = root] = process.argv.slice(2)
const env = { ...process.env, REEL_HOME: path.join(home, 'videos'), REEL_USER_DATA: path.join(home, 'data'), REEL_QUIET: '1', DISPLAY: await display(), ...(unseen ? UNSEEN : {}) } as Record<string, string>
fs.mkdirSync(home, { recursive: true })
const app = await _electron.launch({ executablePath: path.join(root, 'node_modules/electron/dist/electron'), args: [...(unseen ? UNSEEN_ARGS : []), '--no-sandbox', appDir], env, timeout: 60000 })
const page = await app.firstWindow()
await page.waitForFunction(() => 'studio' in window)
const t0 = Date.now()
const at = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(6)
await page.exposeFunction('logLine', (s: string) => console.log(at(), s))
await page.evaluate(() => {
  const w = window as any
  const was: Record<string, string> = {}
  w.studio.on('project.activity', (a: any) => w.logLine(a.activity.text))
  w.studio.on('toast', (a: any) => w.logLine(`! ${a.text}`))
  w.studio.on('project.changed', (l: any) => {
    w.live = l
    for (const s of l.project.scenes) { const k = `${s.state} r${s.rev}`; if (was[s.id] !== k) { was[s.id] = k; w.logLine(`   ${s.id} ${s.name}: ${k} ${s.duration.toFixed(2)}s ${s.problems.join(' | ')}`) } }
    if (was.stage !== l.project.gen.stage) { was.stage = l.project.gen.stage; w.logLine(`== ${l.project.gen.stage} ${l.project.gen.error ?? ''}`) }
  })
})
const brief = JSON.parse(fs.readFileSync(briefFile, 'utf8'))
const { id } = brief.id ? brief : await call(page, 'projects.create', brief)
if (brief.id) { await call(page, 'projects.open', { id }); await call(page, 'project.act', { id, action: brief.action }) }
console.log(at(), 'project', id)
await page.waitForFunction(() => { const l = (window as any).live; return l && !l.busy && ['done', 'failed', 'cancelled'].includes(l.project.gen.stage) }, null, { timeout: 40 * 60000, polling: 500 })
const live = await call(page, 'projects.open', { id })
for (const n of live.project.notes) console.log(`${n.from}: ${n.text}`)
if (live.project.gen.stage === 'done' && !process.env.NO_EXPORT) {
  const set = await call(page, 'settings.get')
  await page.evaluate(() => { const w = window as any; w.studio.on('export.state', (x: any) => (w.last = x)) })
  await call(page, 'export.start', { id, options: { height: 1080, fps: 30, quality: 'good', shape: 'film', sound: true, dir: set.exportDir, name: live.project.name } })
  await page.waitForFunction(() => ['done', 'failed', 'cancelled'].includes((window as any).last?.stage), null, { timeout: 600000 })
  console.log(at(), JSON.stringify(await page.evaluate(() => (window as any).last)))
}
const d = await call(page, 'app.diagnostics', { projectId: id })
console.log(d.log.join('\n'))
await app.close()
