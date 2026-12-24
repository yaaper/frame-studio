// Draws the looks' own example scenes with the studio's exporter, for the Explore screen.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { call, launch, plant, root } from '../test/app.ts'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-looks-'))
const all = {
  'living-scrapbook': [7.4, 5.2, [[0.2, 2.6, 'The ticket says the suitcase is here.'], [3.4, 2.6, 'So where is it?']]],
  'paper-theatre': [6.4, 2.9, [[0.3, 2.2, 'There was a second cup.'], [2.9, 2.6, 'And it was still hot.']]],
  stickman: [6.2, 2.7, [[0.1, 2.9, 'You tripped once, twelve years ago.'], [3.2, 2.7, 'Your brain still has the tape.']]],
  'pencil-sketch': [6.8, 6.2, []],
  chalkboard: [6.4, 5.8, [[0.2, 2.6, 'For weeks, almost nothing happens.'], [3.2, 2.7, 'Then the board runs out of room.']]],
  'ink-line': [6, 4.6, []], silhouette: [6.5, 4.4, []], 'kinetic-type': [7, 6.4, []]
} as Record<string, [number, number, [number, number, string][]]>
// Name some looks to redraw only those.
const only = process.argv.slice(2)
const looks = Object.fromEntries(Object.entries(all).filter(([k]) => !only.length || only.includes(k)))
for (const [s, [d]] of Object.entries(looks)) plant(home, s, [d], { captions: looks[s][2].map(([start, duration, text], i) => ({ id: `c${i}`, text, sceneId: null, start, duration })) })
const { app, page } = await launch(home)
await page.evaluate(() => { const w = window as any; w.studio.on('export.state', (x: any) => (w.last = x)) })
for (const [s, [, at]] of Object.entries(looks)) {
  const id = `demo-${s}`
  await call(page, 'projects.open', { id })
  // Every look has a few seconds of music of its own, played by the same band that plays the films.
  fs.mkdirSync(path.join(home, 'videos/Projects', id, 'score'), { recursive: true })
  fs.copyFileSync(path.join(root, 'scripts/scores', `${s}.js`), path.join(home, 'videos/Projects', id, 'score/music.js'))
  await call(page, 'project.act', { id, action: { kind: 'fit' } })
  for (let k = 0; k < 100 && !(await call(page, 'projects.open', { id })).project.audio.length; k++) await page.waitForTimeout(200)
  const set = await call(page, 'settings.get')
  await page.evaluate(() => ((window as any).last = null))
  await call(page, 'export.start', { id, options: { height: 1080, fps: 30, quality: 'best', shape: 'film', sound: true, dir: set.exportDir, name: s } })
  await page.waitForFunction(() => ['done', 'failed'].includes((window as any).last?.stage), null, { timeout: 120000 })
  const r = await page.evaluate(() => (window as any).last)
  if (!r.file) throw new Error(r.error)
  const out = path.join(root, 'resources/styles', s)
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', r.file, '-an', '-vf', 'fps=20,scale=432:-2:flags=lanczos', '-c:v', 'libwebp_anim', '-q:v', '58', '-compression_level', '4', '-loop', '0', path.join(out, 'preview.webp')])
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', r.file, '-vn', '-c:a', 'libmp3lame', '-b:a', '96k', '-ar', '44100', path.join(out, 'preview.mp3')])
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(at), '-i', r.file, '-frames:v', '1', '-vf', 'scale=102:-2:flags=area', '-q:v', '3', path.join(out, 'thumb.jpg')])
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(at), '-i', r.file, '-frames:v', '1', '-vf', 'scale=540:-2', '-q:v', '3', path.join(out, 'poster.jpg')])
}
await app.close()
fs.rmSync(home, { recursive: true, force: true })
