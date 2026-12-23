import assert from 'node:assert/strict'
import fs from 'node:fs'
import { after, before, test } from 'node:test'
import { call, openFilm, plant, settled, studio, until, view } from './helpers.ts'

let s: Awaited<ReturnType<typeof studio>>
const id = 'demo-kinetic-type'
before(async () => { s = await studio((h) => { plant(h, 'kinetic-type', [3, 3, 3, 3]); plant(h, 'ink-line', [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2]) }); await openFilm(s.page, 'kinetic-type') })
after(() => s.close())
const names = () => s.project(id).scenes.map((x: any) => x.name)
const line = () => s.page.locator('.scene-line').innerText()
const clock = () => s.page.locator('.play-row .timecode').innerText()
const box = async (q: string) => (await s.page.locator(q).boundingBox())!
/** Something that would be gone if the page of the film were made again. */
const mark = () => s.page.evaluate(() => { const f = document.querySelector<HTMLIFrameElement>('.screen iframe[data-on]')!; f.dataset.mark = 'same' })
const marked = () => s.page.evaluate(() => document.querySelector<HTMLIFrameElement>('.screen iframe[data-on]')?.dataset.mark === 'same')

test('opens on the filmstrip, with the film in the middle and smaller, dimmer neighbours', async () => {
  assert.ok(await s.page.getByRole('radio', { name: 'Director' }).isChecked()); assert.ok(await s.page.getByRole('radio', { name: 'Filmstrip' }).isChecked())
  assert.match(await line(), /Scene 01[\s\S]*Scene 1[\s\S]*00:00–00:03/)
  assert.ok(await s.page.getByRole('button', { name: 'Previous scene', exact: true }).isDisabled())
  await s.page.getByRole('button', { name: 'Next scene', exact: true }).click(); await s.page.waitForTimeout(400)
  assert.match(await line(), /Scene 02[\s\S]*00:03–00:06/)
  const mid = await box('.screen'); const l = await box('.strip-card[data-near][data-at="-1"]'); const r = await box('.strip-card[data-near][data-at="1"]')
  assert.ok(Math.abs(mid.width / mid.height - 9 / 16) < 0.005, 'never stretched')
  for (const n of [l, r]) assert.ok(Math.abs(n.height / mid.height - 0.7) < 0.01, `${n.height / mid.height}`)
  assert.ok(Math.abs(mid.x + mid.width / 2 - (l.x + l.width / 2) - (r.x + r.width / 2 - (mid.x + mid.width / 2))) < 2, 'the same distance on both sides')
  await until(async () => (await s.page.locator('.strip-card[data-near]').first().evaluate((e) => getComputedStyle(e).opacity)) === '0.5', 'the neighbours to be dimmed by half')
  assert.equal(await s.page.locator('iframe').count(), 1, 'one live preview')
})
test('moves by arrow keys, neighbours, the indicator and a swipe, and stops at both ends', async () => {
  const at = () => s.page.locator('.nav button[aria-current]').getAttribute('aria-label')
  await s.page.keyboard.press('ArrowRight'); assert.match((await at())!, /Scene 3$/)
  await s.page.waitForTimeout(350); await s.page.locator('.strip-card[data-at="1"][data-near] .strip-hit').click(); assert.match((await at())!, /Scene 4$/)
  assert.ok(await s.page.getByRole('button', { name: 'Next scene', exact: true }).isDisabled())
  await s.page.keyboard.press('ArrowRight'); assert.match((await at())!, /Scene 4$/)
  await s.page.locator('.nav button').first().click(); assert.match((await at())!, /Scene 1$/)
  const m = await box('.screen'); await s.page.mouse.move(m.x + 60, m.y + 90); await s.page.mouse.wheel(90, 0); await until(async () => /Scene 2$/.test((await at())!), 'the swipe')
  await s.page.locator('.composer textarea').focus(); await s.page.keyboard.press('ArrowRight'); assert.match((await at())!, /Scene 2$/, 'keys belong to the text field while writing'); await s.page.locator('.composer textarea').blur()
})
test('a step is one smooth move, without a jump or an empty moment', async () => {
  await until(() => ['001', '002', '003', '004'].every((n) => fs.existsSync(s.file(id, `previews/scene-${n}/r1/11.jpg`))), 'the stills', 20000); await s.page.waitForTimeout(1800)
  const run = await s.page.evaluate(() => new Promise<{ t: number; x: number; w: number; seen: boolean }[]>((ok) => {
    const next = document.querySelector<HTMLElement>('.strip-card[data-at="1"][data-near]')!
    const out: { t: number; x: number; w: number; seen: boolean }[] = []
    document.querySelector<HTMLElement>('[aria-label="Next scene"]')!.click()
    const t0 = performance.now()
    const f = () => { const r = next.getBoundingClientRect(); const img = next.querySelector('img'); out.push({ t: performance.now() - t0, x: r.x + r.width / 2, w: r.width, seen: !!img?.complete && img.naturalWidth > 0 }); if (performance.now() - t0 < 520) requestAnimationFrame(f); else ok(out) }
    requestAnimationFrame(f)
  }))
  const far = run[0].x - run.at(-1)!.x
  assert.ok(far > 100)
  for (let i = 1; i < run.length; i++) { assert.ok(run[i].x <= run[i - 1].x + 0.5 && run[i].w >= run[i - 1].w - 0.5, 'never moves back'); assert.ok(run[i].seen) }
  const end = run.find((p) => Math.abs(p.x - run.at(-1)!.x) < 1)!.t
  assert.ok(end > 180 && end < 420, `settles after ${end.toFixed(0)} ms`)
})
test('plays the scene or the film, and the clock, the selection and the picture agree', async () => {
  await s.page.locator('.nav button').nth(1).click(); await s.page.waitForTimeout(350)
  await s.page.getByRole('radio', { name: 'Scene', exact: true }).click()
  assert.match(await clock(), /\/ 00:03/)
  await s.page.keyboard.press('Space'); await until(async () => (await s.page.getByRole('button', { name: 'Pause', exact: true }).count()) > 0, 'playing')
  await until(async () => (await s.page.getByRole('button', { name: 'Play', exact: true }).count()) > 0, 'the end of the scene', 6000)
  assert.match(await line(), /Scene 02/, 'stops where the scene stops')
  await s.page.getByRole('radio', { name: 'Film', exact: true }).click(); assert.match(await clock(), /\/ 00:12/)
  await s.page.locator('.nav button').nth(1).click(); await s.page.keyboard.press('Space')
  await until(async () => /Scene 03/.test(await line()), 'the film to go on into the next scene', 6000)
  await s.page.keyboard.press('Space')
})
test('changing views keeps the same live film, the scene and the time', async () => {
  await s.page.locator('.nav button').nth(2).click(); await s.page.waitForTimeout(400); await mark()
  const t = await s.page.locator('.play-row .timecode').innerText()
  await view(s.page, 'Editor')
  assert.ok(await marked(), 'the page of the film is the same one')
  assert.match(await s.page.locator('.ed-bar .timecode').innerText(), new RegExp(`^${t.slice(0, 5)}`))
  assert.match((await s.page.locator('.scene-clip[data-on]').getAttribute('aria-label'))!, /^Scene 3/)
  assert.equal(await s.page.getByRole('textbox', { name: 'Scene name' }).inputValue(), 'Scene 3')
  await view(s.page, 'Director'); assert.ok(await marked()); assert.match(await line(), /Scene 03/)
  await view(s.page, 'Storyboard'); assert.ok(await marked()); await view(s.page, 'Filmstrip'); assert.ok(await marked())
})
test('the film glides between the views in one piece', async () => {
  const run = await s.page.evaluate(() => new Promise<{ t: number; h: number; on: boolean }[]>((ok) => {
    const e = document.querySelector<HTMLElement>('.screen')!
    const out: { t: number; h: number; on: boolean }[] = []
    ;[...document.querySelectorAll<HTMLInputElement>('.view-switch input')][1].click()
    const t0 = performance.now()
    const f = () => { out.push({ t: performance.now() - t0, h: e.getBoundingClientRect().height, on: getComputedStyle(e).visibility === 'visible' }); if (performance.now() - t0 < 600) requestAnimationFrame(f); else ok(out) }
    requestAnimationFrame(f)
  }))
  const [a, b] = [run[0].h, run.at(-1)!.h]
  assert.ok(Math.abs(a - b) > 20, 'the preview changes size'); assert.ok(run.every((r) => r.on), 'and is never hidden')
  const steps = run.slice(1).map((r, i) => Math.sign(b - a) * (r.h - run[i].h)); assert.ok(steps.every((d) => d > -0.6), 'one direction')
  const end = run.find((r) => Math.abs(r.h - b) < 1)!.t; assert.ok(end > 150 && end < 480, `${end.toFixed(0)} ms`)
  await view(s.page, 'Director')
})
test('the storyboard shows every scene in order, and reorders by dragging', async () => {
  await view(s.page, 'Storyboard')
  const cards = s.page.locator('.scene-card')
  assert.equal(await cards.count(), 4)
  await cards.nth(3).dragTo(cards.nth(0), { targetPosition: { x: 12, y: 80 } })
  await until(() => names()[0] === 'Scene 4', 'the last scene to come first')
  assert.deepEqual(names(), ['Scene 4', 'Scene 1', 'Scene 2', 'Scene 3'])
  await s.page.getByRole('button', { name: 'Undo', exact: true }).click(); await until(() => names()[0] === 'Scene 1', 'undo')
  await s.page.getByRole('button', { name: 'Redo', exact: true }).click(); await until(() => names()[0] === 'Scene 4', 'redo')
  await s.page.getByRole('button', { name: 'Undo', exact: true }).click(); await until(() => names()[0] === 'Scene 1', 'undo again')
  await s.page.locator('.scene-card').nth(1).locator('.card-cover').focus(); await s.page.keyboard.press('Alt+ArrowRight'); await until(() => names()[2] === 'Scene 2', 'the keyboard to move a scene')
  await s.page.keyboard.press('Control+z'); await until(() => names()[1] === 'Scene 2', 'undo')
})
test('renames, retimes, duplicates and deletes from the cards', async () => {
  const menu = async (n: string, item: string) => { await s.page.getByRole('button', { name: `Actions for ${n}`, exact: true }).click(); await s.page.getByRole('menuitem', { name: item, exact: true }).click() }
  await menu('Scene 2', 'Rename'); await s.page.getByRole('textbox', { name: 'Scene name' }).fill('The turn'); await s.page.keyboard.press('Enter'); await until(() => names()[1] === 'The turn', 'the name')
  await s.page.locator('.scene-card').nth(1).getByTitle('Change the length').click(); await s.page.locator('.scene-card-foot .input').fill('4.5'); await s.page.keyboard.press('Enter'); await until(() => s.project(id).scenes[1].duration === 4.5, 'the length')
  await menu('The turn', 'Duplicate'); await until(() => names().length === 5, 'the copy'); assert.equal(names()[2], 'The turn copy')
  await menu('The turn copy', 'Delete'); await until(() => names().length === 4, 'the delete')
  await s.page.locator('.toast').getByRole('button', { name: 'Undo' }).click(); await until(() => names().length === 5, 'the way back')
  await menu('The turn copy', 'Delete'); await until(() => names().length === 4, 'the delete')
})
test('adds a scene between two others', async () => {
  await s.page.getByRole('button', { name: 'Add a scene between Scene 1 and The turn' }).click({ force: true })
  await s.page.getByRole('textbox', { name: 'What happens in it?' }).fill('A red square falls asleep'); await s.page.getByRole('button', { name: 'Create scene' }).click()
  await until(() => s.project(id).scenes.length === 5 && s.project(id).scenes[1].rev === 1, 'the new scene to be drawn', 25000)
  assert.deepEqual(names().filter((_: string, i: number) => i !== 1), ['Scene 1', 'The turn', 'Scene 3', 'Scene 4']); await settled(s.page)
})
test('a double click opens that scene in the filmstrip, and the layout is remembered for each film', async () => {
  await s.page.locator('.scene-card').nth(3).locator('.card-cover').dblclick(); await s.page.waitForTimeout(450)
  assert.ok(await s.page.getByRole('radio', { name: 'Filmstrip' }).isChecked()); assert.match(await line(), /Scene 04/)
  await view(s.page, 'Storyboard'); assert.match((await s.page.locator('.scene-card[data-on] .card-cover').getAttribute('aria-label'))!, /^Scene 4,/)
  await s.page.getByRole('button', { name: 'Back to projects' }).click(); await openFilm(s.page, 'ink-line').catch(() => {})
  assert.ok(await s.page.getByRole('radio', { name: 'Filmstrip' }).isChecked(), 'another film keeps its own layout')
  await until(async () => (await s.page.locator('.nav-row[data-many]').count()) === 1, 'the compact navigator'); assert.match(await s.page.locator('.nav-count').innerText(), /1 of 20/)
  await s.page.getByRole('button', { name: 'All scenes' }).click(); assert.equal(await s.page.locator('.scene-card').count(), 20)
  await s.page.locator('.desk').evaluate((e) => (e.scrollTop = 240)); await s.page.waitForTimeout(100); await view(s.page, 'Editor'); await view(s.page, 'Director')
  assert.ok(await s.page.getByRole('radio', { name: 'Storyboard' }).isChecked())
  await s.page.getByRole('button', { name: 'Back to projects' }).click(); await s.page.locator('.card-hit[aria-label="Open kinetic-type"]').click(); await s.page.locator('.scene-card').first().waitFor()
})
test('plays a scene inside its card, and only there', async () => {
  await s.page.locator('.scene-card').nth(0).hover(); await s.page.getByRole('button', { name: 'Play Scene 1', exact: true }).click()
  await until(() => s.page.locator('.screen[data-show]').count().then((n) => n === 1), 'the film to show in the card')
  const a = await box('.screen'); const b = await box('.scene-card[data-on] .cel'); for (const k of ['x', 'y', 'width'] as const) assert.ok(Math.abs(a[k] - b[k]) < 2, `${k} ${a[k]} ${b[k]}`)
  await s.page.keyboard.press('Space'); await until(() => s.page.locator('.screen[data-show]').count().then((n) => n === 0), 'the card to rest')
})
test('full screen shows only the film, and Escape comes back to the same place', async () => {
  await view(s.page, 'Filmstrip'); await mark(); const before = await line()
  await s.page.getByRole('button', { name: 'Full screen' }).click(); await s.page.waitForTimeout(700)
  assert.ok(await marked()); assert.ok(!(await s.page.locator('.composer').isVisible())); assert.ok(await s.page.locator('.cinema-bar').isVisible())
  await s.page.keyboard.press('Escape'); await until(async () => (await s.page.locator('.cinema').count()) === 0, 'the way back'); await s.page.waitForTimeout(400); assert.equal(await line(), before); assert.ok(await marked())
})
test('nothing went wrong in the window', () => assert.deepEqual(s.errors.filter((e) => !/404/.test(e)), []))
void call
