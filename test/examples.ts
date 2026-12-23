// Imports every example into an empty studio, plays it, and compares exported colours with the drawn ones.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { film, openFilm, root, studio, until, view } from './e2e/helpers.ts'
const s = await studio()
const dir = path.join(root, 'examples')
for (const d of fs.readdirSync(dir).filter((f) => fs.existsSync(path.join(dir, f, 'project.json')))) {
  await s.app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] }) }, path.join(dir, d))
  await s.page.getByRole('navigation').getByRole('button', { name: 'Projects' }).click()
  await s.page.getByRole('button', { name: 'Import a project folder' }).click()
  const name = JSON.parse(fs.readFileSync(path.join(dir, d, 'project.json'), 'utf8')).name
  await until(async () => (await s.page.locator(`.card-hit[aria-label="Open ${name}"], .project-name`).count()) > 0, `${name} to appear`)
  if (!(await s.page.locator('.project-name').count())) await openFilm(s.page, name)
  await s.page.locator('.screen iframe[data-on]').waitFor()
  await film(s.page).evaluate(() => (window as any).RM.film.ready)
  // The same moment, drawn live and read back from the finished file.
  const mp4 = path.join(dir, `${name}.mp4`)
  const dur = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp4], { encoding: 'utf8' }))
  const n = Math.round(dur * 30 * 0.22)
  await view(s.page, 'Editor')
  await film(s.page).evaluate((t) => (window as any).RM.film.seek(t), n / 30)
  const a = path.join(s.home, 'a.png'); await s.shoot(a, '.screen')
  const px = (args: string[]) => execFileSync('ffmpeg', ['-v', 'error', ...args, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 })
  const live = px(['-i', a, '-vf', 'scale=54:96:flags=area']); const out = px(['-i', mp4, '-vf', `select='eq(n,${n})',scale=54:96:flags=area`])
  let sum = 0; const chan = [0, 0, 0]; for (let i = 0; i < live.length; i++) { const e = out[i] - live[i]; sum += Math.abs(e); chan[i % 3] += e }
  const mean = sum / live.length
  console.log(`${name}: average difference ${mean.toFixed(1)} of 255, shift by colour ${chan.map((c) => (c / (live.length / 3)).toFixed(1)).join(' ')}`)
  assert.ok(mean < 6, 'the export does not look like the preview')
  await s.page.getByRole('button', { name: 'Back to projects' }).click()
}
assert.deepEqual(s.errors, [])
console.log('all examples open, no errors')
await s.close()
