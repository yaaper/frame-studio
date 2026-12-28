// Draws the looks' own example scenes with the studio's exporter, for the Explore screen.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { call, launch, plant, root } from '../test/app.ts'

// Video and pictures count colours by different tables. Without this, reds get dark.
const colours = 'in_color_matrix=bt709:in_range=tv:out_color_matrix=bt601'
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-looks-'))
const all = {
  'living-scrapbook': [7.4, 5.2, [[0.2, 2.6, 'The ticket says the suitcase is here.'], [3.4, 2.6, 'So where is it?']]],
  'paper-theatre': [6.4, 2.9, [[0.3, 2.2, 'There was a second cup.'], [2.9, 2.6, 'And it was still hot.']]],
  stickman: [6.2, 2.7, [[0.1, 2.9, 'You tripped once, twelve years ago.'], [3.2, 2.7, 'Your brain still has the tape.']]],
  'pencil-sketch': [6.8, 6.2, []],
  chalkboard: [6.4, 5.8, [[0.2, 2.6, 'For weeks, almost nothing happens.'], [3.2, 2.7, 'Then the board runs out of room.']]],
  'miniature-set': [6.6, 5.4, [[0.3, 2.3, 'Nothing was broken.'], [3.0, 2.6, 'Because I had the key.']]],
  'low-poly': [6.4, 4.1, [[0.3, 2.5, 'Every night at three, it came back.'], [3.2, 2.7, 'Nobody was ever inside.']]],
  cutaway: [6.4, 3.8, [[0.3, 2.3, 'A key lifts five small pins.'], [2.8, 2.4, 'All of them have to end here.']]],
  'war-table': [6.6, 4.5, [[0.2, 1.7, 'Rome had the stronger fleet.'], [2.3, 2.9, 'So he took the elephants over the Alps.']]],
  'one-line': [6.2, 5.6, []],
  storybook: [6.6, 5.2, [[0.3, 2.2, 'Every evening she lit one lamp.'], [3.0, 2.8, 'That night the hills answered.']]],
  'collage-desk': [6.4, 4.8, [[0.3, 2.2, 'He finished the marathon first.'], [3.3, 2.6, 'He had taken a car.']]],
  'deep-space': [6.6, 5.6, [[0.4, 1.9, 'It left in 1977.'], [3.1, 2.6, 'It is still flying.']]],
  'product-table': [6.6, 5.6, []],
  'night-city': [6.8, 6.4, [[2, 1.9, "The whole town went dark."], [4.5, 2.1, "One window did not."]]],
  'paper-city': [6.8, 6.2, [[0.3, 2.4, "The plan was one straight road."], [4.3, 2.3, "Then somebody stood in the way."]]],
  dollhouse: [6.9, 6.6, [[0.2, 1.8, "Four people live in this house."], [2.3, 2.1, "Breakfast is laid for five."]]],
  'clay-village': [6.6, 5.9, [[0.2, 2, "The well had been dry for years."], [2.4, 1.7, "Ada asked it once more."]]],
  'wooden-toys': [6.6, 5.4, [[0.2, 1.7, "One of them brakes a little."], [3.6, 2.6, "The jam runs backwards."]]],
  'snow-globe': [6.8, 6.6, [[0.15, 1.7, "She kept one winter in a glass."], [4.9, 1.8, "The one when he turned around."]]],
  matchstick: [6.6, 4.1, [[0.2, 2.3, "Otto had one bright idea in his life."], [3.65, 1.5, "This is it."]]],
  'old-parchment': [6.8, 6.4, [[0.1, 1.5, "Five ships left Spain in 1519."], [4.1, 2.6, "Only one sailed all the way around the world."]]],
  'radar-room': [7, 6.25, [[0.3, 2.9, "One sweep. Nine contacts."], [4.6, 2.3, "The next sweep. Ten."]]],
  'front-lines': [7, 2.9, [[0.2, 3.3, "In 1914 the front raced across France."], [4.35, 2.6, "Then it hardly moved for three years."]]],
  'metro-map': [6.8, 6.1, [[0.2, 2.1, "I had my whole line planned."], [4.3, 2.4, "Everything I love is on the wrong train."]]],
  'paper-globe': [6.8, 6.3, [[0.3, 2.5, "This T-shirt began in a field."], [4.6, 2.1, "33,000 km later, it came home."]]],
  flyover: [6.8, 4.5, [[0.2, 2.3, "In 1875 a man swam to France."], [4.2, 2.4, "The tide made it almost twice as far."]]],
  'data-skyline': [6.8, 5.8, [[0.25, 2.2, "Five months in Mumbai: eight millimetres of rain."], [3.5, 2.9, "Then the monsoon comes."]]],
  scales: [6.8, 5.9, [[0.2, 2.5, "Every wild bird and mammal on Earth."], [3.7, 2.8, "And every ant."]]],
  'pipes-and-flow': [6.8, 3.7, [[0.25, 2.3, "My salary comes in on the first."], [4.7, 2, "One leak I never looked at."]]],
  'number-race': [7, 6.8, [[1.65, 1.6, "The slower ones start earlier."], [3.4, 1.7, "The cheetah needs 5.95 seconds."]]],
  'dot-crowd': [7, 6.6, [[0.15, 1.7, "23 people in one room."], [2, 2, "Do two share a birthday?"]]],
  'big-and-small': [7, 6.85, [[3.75, 1.3, "Nothing alive is taller."], [5.8, 1.2, "And this fell from the sky."]]],
  'exploded-view': [7, 2.6, [[0.7, 2.1, "All this for one click."], [3.85, 1, "None of it writes without this."]]],
  blueprint: [7, 6.6, [[0.2, 2.2, "The plan was perfect."], [3, 1.35, "Except for one sum."], [5, 2, "It ends under the guard's chair."]]],
  'glass-body': [7, 2.8, [[0.15, 1.2, "It is quiet. Then a door slams."], [4.75, 2.1, "It was only the wind. Your heart doesn't know that yet."]]],
  'inside-the-cell': [7, 5.6, [[0.2, 2, "Two feet. Eight nanometres a step."], [2.4, 1.7, "In you it takes a hundred a second."], [4.8, 2, "And look what it is carrying."]]],
  'case-board': [6.8, 6.5, [[0.15, 2.5, "I followed a yellow pencil for six years."], [5.65, 1.1, "It was mine."]]],
  'torn-paper': [6.8, 5.9, [[0.2, 2.4, "That is what the captain wrote."], [4.75, 1.95, "There had been two ships."]]],
  'swiss-poster': [6.5, 6.2, [[0.1, 2.3, "Every morning, the same line."], [2.65, 1.6, "One of them is late."]]],
  terminal: [7, 6.6, []],
  'flat-planets': [7, 6.4, [[0.1, 1.5, "Venus hardly turns at all."], [5, 1.8, "The year is over. The turn is not."]]],
  horizon: [7, 6.4, [[0.15, 1.9, "They planted it the day they moved in."], [5.3, 1.5, "It is still here."]]],
  'light-and-smoke': [7, 5.1, [[0.15, 1.6, "Every night, one match."], [4.1, 2, "For the ship that never came back."]]],
  glass: [7, 3.75, []],
  'wet-neon': [7, 5.7, [[1.55, 2, "Somebody was following me."], [5.1, 1.5, "With my parcel."]]],
  wireframe: [7, 5.6, [[0.35, 2.1, "Nobody had ever been down here."], [4.75, 1.9, "Then the echo drew stairs."]]],
  'pixel-diorama': [7, 4.4, [[0.2, 1.6, "He said: wait here."], [3.6, 1.5, "So I waited."]]],
  'floating-phone': [7, 3.9, []],
  'flat-people': [6.6, 6.4, [[0.25, 2.9, "Eleven years in the same lift."], [5.45, 1.15, "They had never met."]]],
  'comic-ink': [6.8, 3.3, [[0.15, 1.8, "I know every roof in town."], [5.3, 1.45, "There was no fifth panel."]]],
  'blob-folk': [6.8, 4.2, [[0.2, 2, "Everybody looks the same way."], [4.75, 1.9, "With two, it is easier."]]],
  'ink-portrait': [6.6, 6.2, [[0.9, 1.7, "“I never saw that man.”"], [4.75, 1.75, "His ear remembered."]]],
  'poster-portrait': [6.8, 5.35, [[0.15, 1.9, "They told her how to sing."], [4.35, 2.3, "She sang it her way."]]],
  engraving: [7, 2.3, [[0.2, 3.1, "The flying machine of Mr. Pell, 1880."], [4.45, 2.45, "The same, a moment later."]]],
  'old-newspaper': [7, 6.3, [[0.5, 1.75, "On Tuesday, the bridge was safe."], [5, 1.9, "On Wednesday, it was not."]]],
  'ink-line': [6, 4.6, []], silhouette: [6.5, 4.4, []], 'kinetic-type': [7, 6.4, []]
} as Record<string, [number, number, [number, number, string][]]>
// Name some looks to redraw only those.
const only = process.argv.slice(2)
const looks = Object.fromEntries(Object.entries(all).filter(([k]) => !only.length || only.includes(k)))
// Fitting replaces music that is there. A clip that only holds the place gives it something to replace.
const place = (d: number) => [{ id: 'mu-0', kind: 'music', name: 'Music', file: 'audio/none.wav', sceneId: null, start: 0, offset: 0, duration: d, source: d }]
for (const [s, [d]] of Object.entries(looks)) plant(home, s, [d], { audio: place(d) as never, captions: looks[s][2].map(([start, duration, text], i) => ({ id: `c${i}`, text, sceneId: null, start, duration })) })
const { app, page } = await launch(home)
await page.evaluate(() => { const w = window as any; w.studio.on('export.state', (x: any) => (w.last = x)) })
for (const [s, [, at]] of Object.entries(looks)) {
  const id = `demo-${s}`
  await call(page, 'projects.open', { id })
  // Every look has a few seconds of music of its own, played by the same band that plays the films.
  fs.mkdirSync(path.join(home, 'videos/Projects', id, 'score'), { recursive: true })
  fs.copyFileSync(path.join(root, 'scripts/scores', `${s}.js`), path.join(home, 'videos/Projects', id, 'score/music.js'))
  await call(page, 'project.act', { id, action: { kind: 'fit' } })
  for (let k = 0; ; k++) { const a = (await call(page, 'projects.open', { id })).project.audio[0]; if (a && a.file !== 'audio/none.wav') break; if (k > 100) throw new Error(`The music of ${s} was not played`); await page.waitForTimeout(200) }
  const set = await call(page, 'settings.get')
  await page.evaluate(() => ((window as any).last = null))
  await call(page, 'export.start', { id, options: { height: 1080, fps: 30, quality: 'best', shape: 'film', sound: true, dir: set.exportDir, name: s } })
  await page.waitForFunction(() => ['done', 'failed'].includes((window as any).last?.stage), null, { timeout: 120000 })
  const r = await page.evaluate(() => (window as any).last)
  if (!r.file) throw new Error(r.error)
  const out = path.join(root, 'resources/styles', s)
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', r.file, '-an', '-vf', `fps=20,scale=432:-2:flags=lanczos:${colours}:out_range=tv,format=yuv420p`, '-c:v', 'libwebp_anim', '-q:v', '58', '-compression_level', '4', '-loop', '0', path.join(out, 'preview.webp')])
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', r.file, '-vn', '-c:a', 'libmp3lame', '-b:a', '96k', '-ar', '44100', path.join(out, 'preview.mp3')])
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(at), '-i', r.file, '-frames:v', '1', '-vf', `scale=102:-2:flags=area:${colours}:out_range=pc`, '-q:v', '3', path.join(out, 'thumb.jpg')])
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(at), '-i', r.file, '-frames:v', '1', '-vf', `scale=540:-2:${colours}:out_range=pc`, '-q:v', '3', path.join(out, 'poster.jpg')])
}
await app.close()
fs.rmSync(home, { recursive: true, force: true })
