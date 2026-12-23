// Finishes a generated film with the current build and stores it under examples/, without logs or anything personal.
// node test/collect-example.ts <home> <project id> <folder name> [caption height 0-1]
import fs from 'node:fs'
import path from 'node:path'
import { plain } from '../src/shared/words.ts'
import { call, launch, root } from './app.ts'
const [home, id, name, y] = process.argv.slice(2)
const { app, page, errors } = await launch(home)
await page.evaluate(() => (window as any).studio.on('export.state', (x: any) => ((window as any).ex = x)))
await call(page, 'settings.set', { workers: 2 })
await call(page, 'projects.open', { id })
if (y) await call(page, 'project.op', { id, op: { type: 'caption.style', patch: { y: Number(y) } } })
const from = path.join(home, 'videos/Projects', id)
const read = () => JSON.parse(fs.readFileSync(path.join(from, 'project.json'), 'utf8'))
const t = Date.now()
while (!read().scenes.every((s: any) => fs.existsSync(path.join(from, 'previews', s.id, `r${s.rev}`, '11.jpg')))) { if (Date.now() - t > 45000) throw new Error('frames missing'); await new Promise((r) => setTimeout(r, 200)) }
const live = await call(page, 'projects.open', { id })
await call(page, 'export.start', { id, options: { height: 1080, fps: 30, quality: 'good', shape: 'film', sound: true, dir: (await call(page, 'settings.get')).exportDir, name: live.project.name } })
await page.waitForFunction(() => ['done', 'failed'].includes((window as any).ex?.stage), null, { timeout: 100000 })
const ex = await page.evaluate(() => (window as any).ex)
if (ex.stage !== 'done') throw new Error(ex.error)
await app.close()
const to = path.join(root, 'examples', name)
fs.rmSync(to, { recursive: true, force: true })
const p = read()
for (const d of ['audio', 'assets', 'previews', 'history/scenes']) fs.cpSync(path.join(from, d), path.join(to, d), { recursive: true })
for (const s of p.scenes) for (const r of fs.readdirSync(path.join(to, 'previews', s.id))) if (r !== `r${s.rev}`) fs.rmSync(path.join(to, 'previews', s.id, r), { recursive: true })
p.gen = { ...p.gen, session: null }
for (const n of p.notes) if (n.from !== 'you') n.text = plain(n.text)
fs.writeFileSync(path.join(to, 'project.json'), `${JSON.stringify(p, null, 2)}\n`)
fs.copyFileSync(ex.file, path.join(root, 'examples', `${live.project.name}.mp4`))
console.log(name, ex.frames, 'frames', ex.elapsed.toFixed(1), 's', ex.checks.join('; '), errors.filter((e) => !/404/.test(e)))
