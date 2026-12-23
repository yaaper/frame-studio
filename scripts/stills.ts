// node scripts/stills.ts <projectDir | style id> <seconds> <out.jpg> [t1,t2,...]   Contact sheet of exact frames.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from 'playwright-core'
import { serve, writeStyle } from './harness.ts'

const [what, seconds, out, times] = process.argv.slice(2)
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-stills-'))
let dir = what
if (!fs.existsSync(path.join(what, 'film.html'))) writeStyle((dir = path.join(tmp, 'p')), what, Number(seconds))
const s = await serve(path.resolve(dir))
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' })
const page = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 0.3 })
page.on('console', (m) => m.type() === 'error' && console.log('console', m.text().slice(0, 300)))
page.on('pageerror', (e) => console.log('pageerror', e.message))
await page.goto(`${s.url}/film.html`)
await page.evaluate(() => (window as any).RM.film.ready)
console.log('errors', JSON.stringify(await page.evaluate(() => (window as any).RM.errors)), 'built', JSON.stringify(await page.evaluate(() => (window as any).RM.built)))
const ts = times ? times.split(',').map(Number) : Array.from({ length: 8 }, (_, i) => ((i + 0.5) / 8) * Number(seconds))
const shots: string[] = []
const t0 = Date.now()
for (const [i, t] of ts.entries()) {
  await page.evaluate((v) => (window as any).RM.film.seek(v), t)
  const f = path.join(tmp, `${i}.png`)
  await page.screenshot({ path: f })
  shots.push(f)
}
console.log(`${ts.length} frames in ${Date.now() - t0}ms`)
await b.close()
s.close()
execFileSync('ffmpeg', ['-v', 'error', '-y', ...shots.flatMap((f) => ['-i', f]), '-filter_complex', shots.length > 1 ? `hstack=inputs=${shots.length}` : 'null', '-q:v', '3', out])
fs.rmSync(tmp, { recursive: true, force: true })
