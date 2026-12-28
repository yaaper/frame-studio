import { execFileSync } from 'node:child_process'
import { call, launch, plant } from './app.ts'
const home = process.argv[2]
// Name looks after the folder to export only those.
const all: Record<string, number> = { 'living-scrapbook': 7.4, 'ink-line': 6, silhouette: 6.5, 'kinetic-type': 7, 'paper-theatre': 6.4, stickman: 6.2, 'pencil-sketch': 6.8, chalkboard: 6.4, 'miniature-set': 6.6, 'low-poly': 6.4, cutaway: 6.4, 'war-table': 6.6, 'one-line': 6.2, storybook: 6.6, 'collage-desk': 6.4, 'deep-space': 6.6, 'product-table': 6.6, 'old-newspaper': 7, engraving: 7, 'poster-portrait': 6.8, 'ink-portrait': 6.6, 'blob-folk': 6.8, 'comic-ink': 6.8, 'flat-people': 6.6, 'floating-phone': 7, 'pixel-diorama': 7, wireframe: 7, 'wet-neon': 7, glass: 7, 'light-and-smoke': 7, horizon: 7, 'flat-planets': 7, terminal: 7, 'swiss-poster': 6.5, 'torn-paper': 6.8, 'case-board': 6.8, 'inside-the-cell': 7, 'glass-body': 7, blueprint: 7, 'exploded-view': 7, 'big-and-small': 7, 'dot-crowd': 7, 'number-race': 7, 'pipes-and-flow': 6.8, scales: 6.8, 'data-skyline': 6.8, 'night-city': 6.6, 'paper-city': 6.6, dollhouse: 6.6, 'clay-village': 6.6, 'wooden-toys': 6.6, 'snow-globe': 6.6, matchstick: 6.6, 'old-parchment': 6.6, 'radar-room': 6.6, 'front-lines': 6.6, 'metro-map': 6.8, 'paper-globe': 6.8, flyover: 6.8 }
const films = Object.fromEntries(Object.entries(all).filter(([k]) => process.argv.length < 4 || process.argv.includes(k)))
for (const [s, d] of Object.entries(films)) plant(home, s, [d])
const { app, page, errors } = await launch(home)
for (const s of Object.keys(films)) {
  const id = `demo-${s}`
  await call(page, 'projects.open', { id })
  await call(page, 'audio.use', { id, item: 'bed-rain-1', at: 0 })
  await page.evaluate(() => { const w = window as any; w.last = null; w.studio.on('export.state', (x: any) => (w.last = x)) })
  const set = await call(page, 'settings.get')
  await call(page, 'export.start', { id, options: { height: 1080, fps: 30, quality: 'good', shape: 'film', sound: true, dir: set.exportDir, name: s } })
  await page.waitForFunction(() => ['done', 'failed', 'cancelled'].includes((window as any).last?.stage), null, { timeout: 180000 })
  const r = await page.evaluate(() => (window as any).last)
  console.log(JSON.stringify(r))
  if (r.file) execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', r.file, '-vf', 'fps=1,scale=180:-2,tile=7x1', '-frames:v', '1', `${home}/${s}.jpg`])
}
console.log('page errors', errors)
await app.close()
