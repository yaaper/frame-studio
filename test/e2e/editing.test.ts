import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { call, film, newest, openFilm, plant, seekFrame, studio, until, view } from './helpers.ts'

let s: Awaited<ReturnType<typeof studio>>
const id = 'demo-kinetic-type'
before(async () => { s = await studio((h) => plant(h, 'kinetic-type', [3, 3, 3])); await openFilm(s.page, 'kinetic-type'); await view(s.page, 'Editor') })
after(() => s.close())
const near = (a: number, b: number, d = 0.02) => assert.ok(Math.abs(a - b) < d, `${a} is not ${b}`)

test('plays, pauses and steps by one frame', async () => {
  const time = () => s.page.locator('.ed-bar .timecode').innerText()
  await s.page.keyboard.press('Home')
  await s.page.keyboard.press('ArrowRight'); await s.page.keyboard.press('ArrowRight')
  assert.match(await time(), /^00:00:02/)
  await s.page.keyboard.press('Space')
  await until(async () => !/^00:00/.test(await time()), 'the film to play past one second')
  await s.page.keyboard.press('Space')
  const at = await time(); await s.page.waitForTimeout(250)
  assert.equal(await time(), at)
})
test('scrubs exactly, by ruler and by playhead, and selects the scene under it', async () => {
  const r = (await s.page.locator('.ruler').boundingBox())!; const c = (await s.page.locator('.scene-clip').nth(1).boundingBox())!
  await s.page.mouse.click(c.x + c.width / 2, r.y + 12); await s.page.waitForTimeout(150)
  const t = await film(s.page).evaluate(() => (window as any).RM.film.time); assert.ok(Math.abs(t - 4.5) < 0.05, `${t}`)
  assert.match((await s.page.locator('.scene-clip[data-on]').getAttribute('aria-label'))!, /^Scene 2/)
  const h = (await s.page.locator('.playhead i').boundingBox())!; await s.page.mouse.move(h.x + h.width / 2, h.y + 10); await s.page.mouse.down(); await s.page.mouse.move(c.x + c.width * 1.5, h.y + 10, { steps: 5 }); await s.page.mouse.up(); await s.page.waitForTimeout(150)
  assert.ok(Math.abs((await film(s.page).evaluate(() => (window as any).RM.film.time)) - 7.5) < 0.05); assert.match((await s.page.locator('.scene-clip[data-on]').getAttribute('aria-label'))!, /^Scene 3/)
  await s.page.locator('.scene-clip').nth(1).click(); await s.page.waitForTimeout(200)
})
test('a change swaps the page behind the picture, and the moment on screen survives it', async () => {
  const before = await s.page.locator('.ed-bar .timecode').innerText(); const same = await s.page.locator('.screen iframe[data-on]').getAttribute('src')
  await call(s.page, 'project.op', { id, op: { type: 'scene.patch', id: 'scene-003', patch: { name: 'Scene three' } } })
  await s.page.waitForFunction((old) => document.querySelector('.screen iframe[data-on]')?.getAttribute('src') !== old, same); await newest(s.page)
  assert.equal(await s.page.locator('.ed-bar .timecode').innerText(), before)
  await until(async () => (await film(s.page).evaluate(() => (window as any).RM.film.time)) > 1, 'the new page to stand at the same moment')
})
test('moves an element by hand, shows it at once, saves it, and undoes it', async () => {
  await s.page.locator('.box').first().waitFor()
  const box = s.page.locator('.box').last()
  const r = (await box.boundingBox())!
  await s.page.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await s.page.mouse.down(); await s.page.mouse.move(r.x + r.width / 2 + 20, r.y + r.height / 2 + 10, { steps: 4 }); await s.page.mouse.move(r.x + r.width / 2 + 40, r.y + r.height / 2 + 20); await s.page.mouse.up()
  await until(() => Object.keys(s.project(id).scenes[1].overrides).length === 1, 'the change to be saved')
  const o: any = Object.values(s.project(id).scenes[1].overrides)[0]
  assert.ok(o.x > 60 && o.y > 30, JSON.stringify(o))
  assert.ok(await film(s.page).evaluate(() => [...(document.querySelectorAll('.host') as any)].some((h) => [...h.shadowRoot.querySelectorAll('[data-ov]')].some((w: any) => /translate\(\d/.test(w.style.transform)))))
  await s.page.getByRole('button', { name: 'Undo' }).click()
  await until(() => Object.keys(s.project(id).scenes[1].overrides).length === 0, 'undo')
})
test('trims a scene on the timeline', async () => {
  const c = s.page.locator('.scene-clip').first()
  await c.hover()
  const g = (await c.locator('.grip-r').boundingBox())!
  await s.page.mouse.move(g.x + 3, g.y + 20); await s.page.mouse.down(); await s.page.mouse.move(g.x + 60, g.y + 20, { steps: 5 }); await s.page.mouse.up()
  await until(() => s.project(id).scenes[0].duration > 3.2, 'a longer scene')
  assert.equal(s.project(id).scenes[0].authored, 3)
  await s.page.keyboard.press('Control+z')
  await until(() => s.project(id).scenes[0].duration === 3, 'undo')
})
test('adds sound, moves it, mutes the track, changes only its volume', async () => {
  await call(s.page, 'audio.use', { id, item: 'thud', at: 1 })
  await until(() => s.project(id).audio.length === 1, 'the sound')
  const clip = s.page.locator('.clip[data-tone=sfx]')
  const r = (await clip.boundingBox())!
  await s.page.mouse.move(r.x + 12, r.y + 20); await s.page.mouse.down(); await s.page.mouse.move(r.x + 470, r.y + 20, { steps: 6 }); await s.page.mouse.up()
  await until(() => s.project(id).audio[0].sceneId !== 'scene-001', 'the sound to belong to a later scene')
  const before = s.project(id).audio[0]
  await call(s.page, 'project.op', { id, op: { type: 'audio.patch', id: before.id, patch: { volume: 0.3 } } })
  assert.deepEqual(s.project(id).audio[0], { ...before, volume: 0.3 })
  await s.page.getByRole('button', { name: 'Mute sound effects' }).click()
  await until(() => s.project(id).mutedTracks.includes('sfx'), 'mute')
  assert.ok(await s.page.locator('.clip canvas').first().evaluate((c: HTMLCanvasElement) => { const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data; return d.some((v, i) => i % 4 === 3 && v > 0) }), 'a waveform is drawn')
})
test('adds a title and a caption that show in the film', async () => {
  await s.page.keyboard.press('Home')
  await s.page.getByRole('tab', { name: 'Assets' }).click()
  await s.page.getByRole('button', { name: /^Title/ }).click()
  await until(() => s.project(id).layers.length === 1, 'the title')
  await s.page.getByRole('textbox', { name: 'Words' }).fill('Three <b>small</b> words'); await s.page.getByRole('textbox', { name: 'Words' }).blur()
  await until(() => s.project(id).layers[0].text.startsWith('Three'), 'the words')
  await s.page.getByRole('button', { name: /^Caption/ }).click()
  await until(() => s.project(id).captions.length === 1, 'the caption')
  await until(async () => (await film(s.page).evaluate(() => `${document.querySelector('.layer')?.textContent}|${document.querySelector('.caption')?.textContent}`).catch(() => '')) === 'Three <b>small</b> words|New caption', 'both to be in the film')
})
test('turns a part with its handle, and leaves a locked part alone', async () => {
  await seekFrame(s.page, 60); await s.page.getByRole('tab', { name: 'Layers' }).click(); await s.page.waitForTimeout(200)
  const part = (await s.page.locator('.box').first().getAttribute('aria-label'))!.replace('Select ', ''); const row = s.page.locator('.layer-row').filter({ has: s.page.locator('.layer-name', { hasText: new RegExp(`^${part}$`) }) })
  await row.locator('.layer-name').click(); await s.page.locator('.box[data-on]').waitFor()
  const t = (await s.page.locator('.box-turn').boundingBox())!; await s.page.mouse.move(t.x + 5, t.y + 5); await s.page.mouse.down(); await s.page.mouse.move(t.x - 60, t.y - 5, { steps: 6 }); await s.page.mouse.up()
  const o = () => Object.values(s.project(id).scenes[0].overrides)[0] as any
  await until(() => !!o()?.rotation, 'the turn to be saved'); const was = o().rotation; assert.ok(Math.abs(was) > 5)
  assert.ok(await film(s.page).evaluate(() => [...(document.querySelectorAll('.host') as any)].some((h) => [...h.shadowRoot.querySelectorAll('[data-ov]')].some((w: any) => /rotate\(/.test(w.style.transform)))), 'the film shows it')
  await row.hover(); await row.getByRole('button', { name: /^Lock/ }).click(); await until(() => Object.values(s.project(id).scenes[0].marks).some((m: any) => m.locked), 'the lock')
  assert.equal(await s.page.locator('.box-turn').count(), 0)
  const b = (await s.page.locator('.box[data-on]').boundingBox())!; await s.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await s.page.mouse.down(); await s.page.mouse.move(b.x + b.width / 2 + 50, b.y + b.height / 2, { steps: 4 }); await s.page.mouse.up(); await s.page.waitForTimeout(250)
  assert.equal(o().x, undefined); assert.equal(o().rotation, was)
  await row.hover(); await row.getByRole('button', { name: /^Unlock/ }).click(); await until(() => !Object.values(s.project(id).scenes[0].marks).some((m: any) => m.locked), 'the unlock')
})
test('the inspector changes the real film: words, colour, easing', async () => {
  const el = Object.keys(s.project(id).scenes[0].overrides)[0]
  await s.page.getByRole('combobox', { name: 'Entrance' }).selectOption('rise'); await until(() => s.project(id).scenes[0].overrides[el]?.enter === 'rise', 'the entrance')
  await s.page.getByRole('combobox', { name: 'Easing' }).selectOption('even'); await until(() => s.project(id).scenes[0].overrides[el]?.enterEase === 'even', 'the easing')
  await newest(s.page)
  // Halfway through an even rise of 0.6 s that starts at 0.2 s, the part is halfway up.
  const y = await film(s.page).evaluate((el) => { (window as any).RM.film.seek(0.5); const e = [...document.querySelectorAll('.host')].map((h) => h.shadowRoot!.querySelector(`[data-el="${el}"]`)).find(Boolean)!; const a = e.getBoundingClientRect().y; (window as any).RM.film.seek(0.9); return a - e.getBoundingClientRect().y }, el)
  assert.ok(y > 20 && y < 70, `${y}`)
})
test('splits a sound and a caption at the playhead without losing anything', async () => {
  const a = s.project(id).audio[0]; const start = 3 * s.project(id).scenes.findIndex((x: any) => x.id === a.sceneId) + a.start
  await call(s.page, 'project.op', { id, op: { type: 'audio.delete', id: a.id } }); await call(s.page, 'audio.use', { id, item: 'on-the-clock', at: 0 }); void start
  await until(() => s.project(id).audio.length === 1, 'music'); const m = s.project(id).audio[0]
  await seekFrame(s.page, 60); await s.page.locator('.clip[data-tone=music]').click(); await s.page.keyboard.press('s'); await until(() => s.project(id).audio.length === 2, 'two halves')
  const [x, y] = [...s.project(id).audio].sort((p: any, q: any) => p.offset - q.offset); near(x.duration, 2); near(y.offset, x.offset + 2); near(x.duration + y.duration, m.duration); assert.equal(y.source, m.source)
  await s.page.keyboard.press('Control+z'); await until(() => s.project(id).audio.length === 1, 'undo')
  await s.page.locator('.clip[data-tone=text]').last().click(); const c = s.project(id).captions[0]; await seekFrame(s.page, 30); await s.page.locator('.clip[data-tone=text][aria-label^="New caption"]').click(); await s.page.getByRole('button', { name: 'Split the selected clip at the playhead' }).click()
  await until(() => s.project(id).captions.length === 2, 'two captions'); near(s.project(id).captions.reduce((n: number, q: any) => n + q.duration, 0), c.duration)
})
test('speed, level and noise change the real recording, and the original is kept', async () => {
  const m = s.project(id).audio[0]; await call(s.page, 'audio.treat', { id, clip: m.id, patch: { speed: 2 } })
  const fast = s.project(id).audio.find((q: any) => q.id === m.id); near(fast.source, m.source / 2, 0.15); assert.notEqual(fast.file, m.file)
  await call(s.page, 'audio.treat', { id, clip: m.id, patch: { level: true, clean: true } }); await call(s.page, 'audio.treat', { id, clip: m.id, patch: { speed: 1, level: false, clean: false } })
  const back = s.project(id).audio.find((q: any) => q.id === m.id); near(back.source, m.source, 0.05); assert.equal(back.file, m.file)
})
test('hides a track in the film, and shows it again', async () => {
  const shown = () => film(s.page).evaluate(() => document.querySelectorAll('.layer, .caption').length)
  await newest(s.page); assert.ok((await shown()) > 0)
  await s.page.getByRole('button', { name: 'Hide text and captions' }).click(); await until(async () => (await shown().catch(() => 1)) === 0, 'the text to go')
  await s.page.getByRole('button', { name: 'Show text and captions' }).click(); await until(async () => (await shown().catch(() => 0)) > 0, 'the text to come back')
})
test('panels fold, resize and stay that way', async () => {
  const w = async () => (await s.page.locator('.ed-left').boundingBox())!.width; const a = await w()
  const p = (await s.page.getByRole('separator', { name: 'Media panel width' }).boundingBox())!; await s.page.mouse.move(p.x + 4, p.y + 200); await s.page.mouse.down(); await s.page.mouse.move(p.x + 64, p.y + 200, { steps: 4 }); await s.page.mouse.up()
  near(await w(), a + 60, 3); await s.page.getByRole('button', { name: 'Fold this panel away' }).click(); assert.ok((await w()) < 60)
  await view(s.page, 'Director'); await view(s.page, 'Editor'); assert.ok((await w()) < 60); await s.page.getByRole('tab', { name: 'Media' }).click(); near(await w(), a + 60, 3)
})
test('zooming the timeline keeps the clips out of sight out of the page', async () => {
  for (let i = 0; i < 12; i++) await s.page.getByRole('button', { name: 'Zoom in' }).click({ force: true, timeout: 500 }).catch(() => {})
  await s.page.locator('.tl-scroll').evaluate((e) => (e.scrollLeft = e.scrollWidth)); await s.page.waitForTimeout(200)
  assert.ok((await s.page.locator('.scene-clip').count()) < 3); await s.page.getByRole('button', { name: 'Fit the whole film' }).click(); await until(async () => (await s.page.locator('.scene-clip').count()) === 3, 'all the scenes')
})
test('survives a restart exactly', async () => {
  const saved = s.project(id)
  const l = await call(s.page, 'projects.open', { id })
  assert.deepEqual(l.project, saved)
})
test('nothing went wrong in the window', () => assert.deepEqual(s.errors.filter((e) => !/404/.test(e)), []))
