// Makes a film through the running app, exactly as the New video screen does, and logs what happens.
import fs from 'node:fs'
import { call, launch } from './app.ts'

const [home, briefFile] = process.argv.slice(2)
const { app, page } = await launch(home)
const t0 = Date.now()
const at = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(6)
await page.evaluate(() => {
  const w = window as any
  w.lines = []; w.logLine = (s: string) => w.lines.push(s)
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
for (;;) {
  const { lines, over } = await page.evaluate(() => { const w = window as any; const l = w.live; return { lines: w.lines.splice(0) as string[], over: l && !l.busy && ['done', 'failed', 'cancelled'].includes(l.project.gen.stage) } })
  for (const l of lines) console.log(at(), l)
  if (over) break
  if (Date.now() - t0 > 40 * 60000) throw new Error('It took longer than 40 minutes')
  await page.waitForTimeout(500)
}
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
