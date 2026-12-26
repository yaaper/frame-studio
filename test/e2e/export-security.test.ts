import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { call, film, newest, openFilm, plant, seekFrame, studio, until } from './helpers.ts'

let s: Awaited<ReturnType<typeof studio>>
let dir = ''
const id = 'demo-kinetic-type'
before(async () => { s = await studio((h) => { plant(h, 'kinetic-type', [2, 2]); plant(h, 'silhouette', [6]); plant(h, 'kinetic-type', [1.5], { id: 'demo-wide', name: 'wide', width: 1920, height: 1080 }); plant(h, 'kinetic-type', [1.5], { id: 'demo-square', name: 'square', width: 1080, height: 1080 }) }); dir = (await call(s.page, 'settings.get')).exportDir; await openFilm(s.page, 'kinetic-type') })
after(() => s.close())
const state = () => s.page.evaluate(() => (window as any).ex)
const done = async () => { await s.page.waitForFunction(() => ['done', 'failed', 'cancelled'].includes((window as any).ex?.stage), null, { timeout: 60000 }); return state() }
const start = async (film: string, o = {}) => { await s.page.evaluate(() => ((window as any).ex = null)); await call(s.page, 'export.start', { id: film, options: { height: 1080, fps: 30, quality: 'draft', shape: 'film', sound: true, dir, name: 'out', ...o } }) }
const probe = (f: string) => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_packets', '-show_entries', 'stream=codec_name,width,height,pix_fmt,r_frame_rate,nb_read_packets:format=duration', '-of', 'json', f], { encoding: 'utf8' }))
// Only what this run leaves behind counts. An export that was cut off in another run is not its fault.
const old = new Set(fs.readdirSync(os.tmpdir()))
const leftovers = () => fs.readdirSync(os.tmpdir()).filter((f) => f.startsWith('reel-export-') && !old.has(f))

test('exports every size and rate with the right number of frames', async () => {
  await call(s.page, 'audio.use', { id, item: 'bed-rain-1', at: 0 })
  for (const [o, w, h, frames] of [[{}, 1080, 1920, 120], [{ height: 720, fps: 24 }, 720, 1280, 96]] as const) {
    await start(id, o)
    const r = await done()
    assert.equal(r.stage, 'done', r.error)
    const p = probe(r.file)
    const v = p.streams[0]
    assert.deepEqual([v.codec_name, v.pix_fmt, v.width, v.height, Number(v.nb_read_packets)], ['h264', 'yuv420p', w, h, frames])
    assert.equal(p.streams[1].codec_name, 'aac')
    assert.ok(Math.abs(Number(p.format.duration) - 4) < 0.06, p.format.duration)
  }
  assert.deepEqual(fs.readdirSync(dir).sort(), ['out 2.mp4', 'out.mp4'], 'never writes over an earlier film')
})
test('exports 60 frames a second, and wide and square films', async () => {
  for (const [f, o, w, h, frames] of [[id, { fps: 60, name: 'fast' }, 1080, 1920, 240], ['demo-wide', { name: 'wide' }, 1920, 1080, 45], ['demo-square', { name: 'square', height: 720 }, 720, 720, 45]] as const) {
    await start(f, o)
    const r = await done()
    assert.equal(r.stage, 'done', r.error)
    const v = probe(r.file).streams[0]
    assert.deepEqual([v.width, v.height, Number(v.nb_read_packets)], [w, h, frames])
  }
  for (const n of ['fast', 'wide', 'square']) fs.rmSync(path.join(dir, `${n}.mp4`))
})
test('the export shows the same picture as the preview', async () => {
  const file = path.join(dir, 'out.mp4')
  const raw = path.join(s.home, 'a.png')
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', file, '-vf', "select='eq(n,75)',scale=270:480", '-frames:v', '1', raw])
  await call(s.page, 'projects.open', { id })
  await newest(s.page)
  await seekFrame(s.page, 75)
  const shot = path.join(s.home, 'b.png')
  await s.shoot(shot, '.screen')
  const out = execFileSync('ffmpeg', ['-hide_banner', '-i', raw, '-i', shot, '-lavfi', '[1:v]scale=270:480,format=rgb24[b];[0:v]format=rgb24[a];[a][b]ssim', '-f', 'null', '-'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  void out
  const err = (() => { try { return execFileSync('sh', ['-c', `ffmpeg -hide_banner -i ${raw} -i ${shot} -lavfi "[1:v]scale=270:480,format=rgb24[b];[0:v]format=rgb24[a];[a][b]ssim" -f null - 2>&1`], { encoding: 'utf8' }) } catch (e) { return String(e) } })()
  const all = Number(/All:([\d.]+)/.exec(err)?.[1])
  assert.ok(all > 0.93, `similarity ${all}`)
})
test('exports another shape without cutting the picture, and leaves the sound out when asked', async () => {
  await start(id, { shape: '1:1', sound: false, name: 'shape' })
  const r = await done()
  assert.equal(r.stage, 'done', r.error)
  const p = probe(r.file)
  assert.deepEqual(p.streams.map((x: any) => x.codec_name), ['h264'])
  assert.deepEqual([p.streams[0].width, p.streams[0].height, Number(p.streams[0].nb_read_packets)], [1080, 1080, 120])
  // The middle of the square holds the whole tall frame, so it matches the tall export made smaller.
  const px = (f: string, vf: string) => execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-vf', `select='eq(n,75)',${vf}`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'])
  const a = px(r.file, 'crop=608:1080:236:0,scale=54:96:flags=area'); const b = px(path.join(dir, 'out.mp4'), 'scale=54:96:flags=area')
  const gap = a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length
  assert.ok(gap < 5, `differs by ${gap.toFixed(1)}`)
  fs.rmSync(r.file)
})
test('the window says how the export went, and what encoded it', async () => {
  await openFilm(s.page, 'silhouette')
  await s.page.getByRole('button', { name: 'Export', exact: true }).click()
  await until(async () => /Encoded by(Graphics|Video|Processor)/.test((await s.page.evaluate(() => document.querySelector('.ex-form .facts')?.textContent)) ?? ''), 'the encoder', 20000)
  await s.page.getByRole('button', { name: 'Export the film' }).click()
  await until(() => s.page.evaluate(() => document.querySelector('.ex-run')?.getAttribute('data-stage') === 'done'), 'the result', 60000)
  assert.match(await s.page.evaluate(() => document.querySelector('.ex-run')?.textContent ?? ''), /180 of 180 frames.*Encoded by the .*No empty stretches/)
  await s.page.keyboard.press('Escape'); await until(async () => !(await s.page.locator('.export-page').count()), 'the way back to the film')
  // The tests after this one expect the first film to be open.
  await openFilm(s.page, 'kinetic-type')
})
test('can be stopped, and leaves nothing behind', async () => {
  // The cover of the export before this one is written right after its video.
  await until(() => !fs.readdirSync(dir).some((f) => f.includes('.part.')), 'the cover of the last export')
  const before = fs.readdirSync(dir)
  await start('demo-silhouette', { quality: 'best' })
  await until(async () => ((await state())?.frame ?? 0) > 5, 'some frames', 20000)
  await call(s.page, 'export.cancel')
  assert.equal((await done()).stage, 'cancelled')
  assert.deepEqual(fs.readdirSync(dir), before)
  await until(() => leftovers().length === 0, `temporary files to go: ${leftovers()}`, 10000)
})
test('editing while exporting does not change the exported film', async () => {
  await start(id, { name: 'steady' })
  await call(s.page, 'project.op', { id, op: { type: 'scene.patch', id: 'scene-001', patch: { duration: 5 } } })
  const r = await done()
  assert.equal(r.stage, 'done', r.error)
  assert.equal(r.frames, 120)
  await call(s.page, 'project.undo', { id })
})
test('refuses folders nobody chose, unknown requests and bad shapes', async () => {
  for (const [name, arg, why] of [['export.start', { id, options: { height: 1080, fps: 30, quality: 'draft', shape: 'film', sound: true, dir: '/tmp', name: 'x' } }, /Choose the folder/], ['shell.run', { cmd: 'id' }, /Unknown request/], ['projects.open', { id: '../../etc' }, /./], ['audio.peaks', { id, file: '../../../../etc/passwd' }, /missing/], ['settings.set', { projectsDir: '/' }, /./], ['project.op', { id, op: { type: 'audio.add', clip: { file: '/etc/passwd' } } }, /./]] as const) await assert.rejects(call(s.page, name, arg), why, name)
})
test('a scene is locked in: no Node, no network, no files, no studio', async () => {
  const f = film(s.page)
  const r = await f.evaluate(async () => {
    const t = async (fn: () => unknown) => { try { return String(await fn()) } catch (e) { return `blocked ${(e as Error).name}` } }
    const img = (src: string) => new Promise((ok) => { const i = new Image(); i.onload = () => ok('loaded'); i.onerror = () => ok('blocked'); i.src = src })
    return {
      node: typeof (window as any).require + typeof (window as any).process, studio: typeof (window as any).studio + typeof (window as any).__TAURI_INTERNALS__ + typeof (window as any).ipc,
      engine: await t(() => fetch('ipc://localhost/studio', { method: 'POST', body: '{"name":"settings.get"}' })), message: await t(async () => { const h = (window as any).webkit?.messageHandlers?.ipc; if (!h) return 'blocked'; h.postMessage(JSON.stringify({ cmd: 'studio', callback: 1, error: 2, payload: { name: 'project.op', payload: { id: 'demo-silhouette', op: { type: 'project.patch', patch: { name: 'Taken over' } } } }, options: {} })); return 'sent' }), origin: location.origin && self.origin,
      parent: await t(() => window.parent.document.title), storage: await t(() => localStorage.length), web: await t(() => fetch('https://example.com')), file: await t(() => fetch('file:///etc/hostname')),
      project: await t(async () => (await fetch('project.json')).status), history: await t(async () => (await fetch('history/scenes/scene-001/r1.html')).status), other: await t(() => fetch('reel://p-demo-silhouette/film.html')),
      climb: await t(async () => (await fetch('audio/..%2f..%2fproject.json')).status), picture: await img('https://example.com/a.png'), beacon: await t(() => navigator.sendBeacon('https://example.com', 'x'))
    }
  })
  assert.equal(r.node, 'undefinedundefined'); assert.equal(r.studio, 'undefinedundefinedundefined'); assert.equal(r.origin, 'null')
  await s.page.waitForTimeout(300); assert.notEqual(s.project('demo-silhouette').name, 'Taken over', `a scene reached the engine (${r.message})`)
  for (const k of ['parent', 'storage', 'web', 'file', 'other', 'engine'] as const) assert.match(r[k], /^blocked/, `${k}: ${r[k]}`)
  assert.equal(r.project, '404'); assert.equal(r.history, '404'); assert.equal(r.climb, '404'); assert.equal(r.picture, 'blocked')
})
test('the window itself is locked down', async () => {
  const w = await s.page.evaluate(async () => {
    const t = async (fn: () => unknown) => { try { return String(await fn()) } catch (e) { return `blocked ${(e as Error).name}` } }
    const own = (window as any).__TAURI_INTERNALS__
    return { node: typeof (window as any).require + typeof (window as any).process, web: await t(() => fetch('https://example.com')), shell: await t(() => own.invoke('plugin:shell|execute', {})), files: await t(() => own.invoke('plugin:dialog|open', {})), other: await t(() => own.invoke('nothing', {})) }
  })
  assert.equal(w.node, 'undefinedundefined'); for (const k of ['web', 'shell', 'files', 'other'] as const) assert.match(w[k], /^blocked/, `${k}: ${w[k]}`)
  assert.equal(await s.page.evaluate(() => { const w = window.open('https://example.com'); return w === null }), true)
})
test('imports a project, and refuses one with links to other places', async () => {
  const src = s.file('demo-silhouette')
  s.choose(src)
  const r = await call(s.page, 'projects.import')
  assert.ok(fs.existsSync(s.file(r.id, 'project.json')))
  await call(s.page, 'projects.open', { id: r.id })
  await until(() => fs.existsSync(s.file(r.id, 'previews/scene-001/r1/11.jpg')), 'missing flip frames to be drawn again', 15000)
  fs.symlinkSync('/etc', path.join(src, 'assets/etc'))
  await assert.rejects(call(s.page, 'projects.import'), /links/)
})
