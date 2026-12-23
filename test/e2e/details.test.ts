import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { TRANSITIONS } from '../../src/shared/model.ts'
import { call, film, openFilm, plant, settled, studio, until } from './helpers.ts'

let s: Awaited<ReturnType<typeof studio>>
const id = 'demo-ink-line'
before(async () => { s = await studio((h) => plant(h, 'ink-line', [6, 6])); await openFilm(s.page, 'ink-line') })
after(() => s.close())
const op = async (o: object) => { await call(s.page, 'project.op', { id, op: o }); await s.page.waitForFunction(() => document.querySelector('.screen iframe[data-on]')?.getAttribute('src')?.endsWith(`v=${(window as any).live?.film}`)); await s.page.waitForTimeout(80) }
const at = (t: number) => film(s.page).evaluate((t) => (window as any).RM.film.seek(t), t)
const title = () => film(s.page).evaluate(() => {
  for (const h of document.querySelectorAll('.host') as any) {
    const e = h.shadowRoot?.querySelector('[data-el="title"]') as HTMLElement | null
    if (!e) continue
    let shown = 1; let gone = false; let filter = ''
    for (let n: any = e; n; n = n.parentElement) { const c = getComputedStyle(n); shown *= Number(c.opacity); gone ||= c.visibility === 'hidden' || c.display === 'none'; if (c.filter !== 'none') filter += c.filter }
    const r = e.getBoundingClientRect(); const c = getComputedStyle(e)
    return { w: r.width, x: r.x, color: c.color, text: e.textContent, shown, gone, filter }
  }
  return null
})
const shot = async (n: string) => { const f = path.join(s.home, `${n}.png`); return s.shoot(f, '.screen') }
const pixels = (f: string) => execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-vf', 'scale=54:96:flags=area', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'])
const gap = (a: Buffer, b: Buffer) => a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length

test('recolours, resizes, rewords, dims and hides a part of a scene, and takes it all back', async () => {
  const set = async (patch: object | null) => { await op({ type: 'scene.override', id: 'scene-001', element: 'title', patch }); await at(5.6); return (await title())! }
  const plain = await set({ x: 0 })
  assert.equal((await set({ color: '#ff0000' })).color, 'rgb(255, 0, 0)')
  const big = await set({ scale: 1.5 }); assert.ok(Math.abs(big.w / plain.w - 1.5) < 0.05, `${big.w} ${plain.w}`)
  assert.equal((await set({ scale: 1, text: 'New <i>words</i>' })).text?.trim(), 'New <i>words</i>')
  assert.match((await set({ opacity: 0.5 })).filter, /opacity\(0\.5\)/)
  assert.match((await set({ brightness: 1.4 })).filter, /brightness/)
  const h = await set({ hidden: true }); assert.ok(h.gone || h.shown === 0)
  const back = await set(null)
  assert.deepEqual([back.color, back.text, Math.round(back.w), back.gone], [plain.color, plain.text, Math.round(plain.w), false])
})
test('every transition really mixes the two scenes', async () => {
  await op({ type: 'scene.patch', id: 'scene-002', patch: { transition: { type: 'cut', duration: 1 } } })
  const total: number = await film(s.page).evaluate(() => (window as any).RM.film.total)
  await at(5.9); const before = pixels(await shot('a')); await at(6.6); const later = pixels(await shot('b'))
  assert.ok(gap(before, later) > 0.5, 'the two scenes differ')
  for (const type of TRANSITIONS.filter((t) => t !== 'cut')) {
    await op({ type: 'scene.patch', id: 'scene-002', patch: { transition: { type, duration: 1 } } })
    assert.equal(await film(s.page).evaluate(() => (window as any).RM.film.total), total, `${type} keeps the length of the film`)
    let mixed = 0
    for (const t of [5.6, 5.9, 6.1, 6.4]) { await at(t); const p = pixels(await shot('c')); mixed = Math.max(mixed, Math.min(gap(p, before), gap(p, later))) }
    assert.ok(mixed > 0.3, `${type} looks like a plain cut (${mixed.toFixed(2)})`)
  }
})
test('adds a picture from the computer, and refuses one that is not a picture', async () => {
  const pic = path.join(s.home, 'my pic.png')
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=blue:s=300x200', '-frames:v', '1', pic])
  const choose = (f: string) => s.app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] }) }, f)
  await choose(pic)
  assert.equal((await call(s.page, 'layer.image', { id, at: 0 })).added, 1)
  await until(async () => film(s.page).evaluate(() => { const i = document.querySelector('.layer img, img.layer') as HTMLImageElement | null; return !!i && i.complete && i.naturalWidth === 300 }).catch(() => false), 'the picture to load in the film')
  const bad = path.join(s.home, 'bad.png'); fs.writeFileSync(bad, '<script>alert(1)</script>')
  await choose(bad)
  await assert.rejects(call(s.page, 'layer.image', { id, at: 0 }))
  await assert.rejects(call(s.page, 'library.import', { kind: 'image' }), /not a picture/)
  assert.equal(s.project(id).layers.length, 1)
})
test('frees space without touching the films', async () => {
  const saved = s.project(id)
  const was = await call(s.page, 'storage.usage')
  const { freed } = await call(s.page, 'storage.clean')
  assert.ok(freed >= 0 && (await call(s.page, 'storage.usage')).projects <= was.projects)
  assert.deepEqual(s.project(id), saved)
  assert.ok(fs.existsSync(s.file(id, 'history/scenes/scene-001/r1.html')))
})
test('a direction for the whole film is one step that undo takes back', async () => {
  const before = s.project(id).scenes.map((x: any) => x.rev)
  await call(s.page, 'project.act', { id, action: { kind: 'direct', sceneId: null, text: 'Make it calmer' } })
  await until(() => s.project(id).scenes.some((x: any, i: number) => x.rev > before[i]), 'a changed scene', 25000)
  await settled(s.page)
  await call(s.page, 'project.undo', { id })
  assert.deepEqual(s.project(id).scenes.map((x: any) => x.rev), before)
})
test('nothing went wrong in the window', () => assert.deepEqual(s.errors.filter((e) => !/404/.test(e)), []))
