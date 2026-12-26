import assert from 'node:assert/strict'
import { after, before } from 'node:test'
import { plantStory } from '../stories.ts'
import { allFilms, call, newest, openFilm, plant, settled, steps, studio, until, view, type Mode } from './helpers.ts'

let s: Awaited<ReturnType<typeof studio>>
const id = 'demo-kinetic-type'
const MODES: Mode[] = ['Point and Say', 'Marked Script', 'Cutting Room']
before(async () => { s = await studio((h) => { plant(h, 'kinetic-type', [3, 3, 3, 3]); plantStory(h, { id: 'long-story', name: 'The long one', wide: true, scenes: 15 }) }); await openFilm(s.page, 'kinetic-type') })
after(() => s.close())
const test = steps()
const names = () => s.project(id).scenes.map((x: any) => x.name)
const clock = () => s.page.locator('.clock').innerText()
const box = async (q: string) => (await s.page.locator(q).boundingBox())!
/** Something that would be gone if the page of the film were made again. */
const mark = () => s.page.evaluate(() => { const f = document.querySelector<HTMLIFrameElement>('.screen iframe[data-on]')!; f.dataset.mark = 'same' })
const marked = () => s.page.evaluate(() => document.querySelector<HTMLIFrameElement>('.screen iframe[data-on]')?.dataset.mark === 'same')
/** The scene that every part of the window says is the selected one. */
const here = () => s.page.evaluate(() => { const on = [...document.querySelectorAll('.ps-scene[data-on] button, .ms-sheet article[data-on] .ms-no, .cr-box .sr [aria-current], .scene-clip[data-on]')].map((e) => /Scene (\d+)|scene (\d+)/.exec(e.getAttribute('aria-label') ?? '')?.slice(1).find(Boolean)).filter(Boolean); return [...new Set(on)].join() })
const menu = async (n: string, item: string) => { await s.page.locator('.ps-scene').filter({ hasText: n }).first().hover(); await s.page.getByRole('button', { name: `Actions for ${n}`, exact: true }).click(); await s.page.getByRole('menuitem', { name: item, exact: true }).click() }

test('opens in Point and Say, with the film as large as it can be and never stretched', async () => {
  assert.ok(await s.page.getByRole('radio', { name: 'Director' }).isChecked()); assert.ok(await s.page.getByRole('radio', { name: 'Point and Say' }).isChecked())
  const film = await box('.screen'); const room = await box('.ps-film > div')
  assert.ok(Math.abs(film.width / film.height - 9 / 16) < 0.005, 'never stretched')
  assert.ok(Math.abs(film.height - room.height) < 2, 'as high as the room'); assert.ok(Math.abs(film.x + film.width / 2 - room.x - room.width / 2) < 2, 'in the middle')
  assert.equal(await s.page.locator('.screen iframe').count(), 1, 'one live preview'); assert.equal(await here(), '1')
  assert.equal(await s.page.locator('.ps-scene').count(), 4)
})
test('moves by arrow keys, the row of scenes and the line, and stops at both ends', async () => {
  assert.ok(await s.page.getByRole('button', { name: 'Previous scene' }).isDisabled())
  await s.page.keyboard.press('ArrowRight'); assert.equal(await here(), '2'); assert.match(await clock(), /^0:03 \/ 0:12/)
  await s.page.locator('.ps-scene button[aria-label^="Scene 4"]').click(); assert.equal(await here(), '4')
  assert.ok(await s.page.getByRole('button', { name: 'Next scene' }).isDisabled())
  await s.page.keyboard.press('ArrowRight'); assert.equal(await here(), '4')
  const l = await box('.line'); await s.page.mouse.click(l.x + l.width * 0.4, l.y + l.height / 2); await until(async () => (await here()) === '2', 'the scene under the line'); assert.match(await clock(), /^0:04/)
  await s.page.keyboard.press('Home'); assert.equal(await here(), '1')
  await s.page.getByRole('button', { name: 'Whole film' }).click(); await s.page.locator('.ps-own textarea').waitFor(); await s.page.keyboard.press('ArrowRight'); assert.equal(await here(), '1', 'keys belong to the text field while writing'); await s.page.keyboard.press('Escape')
  await until(async () => !(await s.page.locator('.ps-note').count()), 'a note without words to go away')
})
test('a step shows the next scene at once, without an empty moment', async () => {
  await s.page.keyboard.press('Home'); await s.page.waitForTimeout(300)
  const run = await s.page.evaluate(() => new Promise<{ on: boolean; h: number }[]>((ok) => {
    const e = document.querySelector<HTMLElement>('.screen')!
    const out: { on: boolean; h: number }[] = []
    document.querySelector<HTMLElement>('[aria-label="Next scene"]')!.click()
    const t0 = performance.now()
    const f = () => { out.push({ on: getComputedStyle(e).visibility === 'visible' && !!e.querySelector('iframe[data-on]'), h: e.getBoundingClientRect().height }); if (performance.now() - t0 < 400) requestAnimationFrame(f); else ok(out) }
    requestAnimationFrame(f)
  }))
  assert.ok(run.length > 5 && run.every((r) => r.on && Math.abs(r.h - run[0].h) < 0.5)); assert.equal(await here(), '2')
})
test('plays the scene or the film, and the clock, the selection and the picture agree', async () => {
  await s.page.locator('.ps-scene button[aria-label^="Scene 2"]').click(); await s.page.waitForTimeout(200)
  await s.page.getByRole('button', { name: 'Play only the selected scene' }).click()
  await s.page.keyboard.press('Space'); await until(async () => (await s.page.getByRole('button', { name: 'Pause', exact: true }).count()) > 0, 'playing')
  await until(async () => (await s.page.getByRole('button', { name: 'Play', exact: true }).count()) > 0, 'the end of the scene', 6000)
  assert.equal(await here(), '2', 'stops where the scene stops')
  await s.page.getByRole('button', { name: 'Play only the selected scene' }).click()
  await s.page.locator('.ps-scene button[aria-label^="Scene 2"]').click(); await s.page.keyboard.press('Space')
  await until(async () => (await here()) === '3', 'the film to go on into the next scene', 6000)
  await s.page.keyboard.press('Space'); assert.equal(await s.page.getByRole('button', { name: 'Play', exact: true }).count(), 1)
})
test('switching keeps the same live film, the scene, the time and what was written, in every mode and the Studio', async () => {
  await s.page.locator('.ps-scene button[aria-label^="Scene 3"]').click(); const l = await box('.line'); await s.page.mouse.click(l.x + l.width * 0.62, l.y + l.height / 2); await s.page.waitForTimeout(200); await mark()
  const t = (await clock()).split(' ')[0]; assert.equal(t, '0:07')
  await s.page.keyboard.press('n'); await s.page.locator('.ps-bubble textarea').fill('a little darker here')
  for (const [m, what] of [['Marked Script', '.ms-mark'], ['Cutting Room', '.cr-note'], ['Studio', '.su-notes li'], ['Director', '.cr-note'], ['Point and Say', '.ps-note']] as const) {
    await view(s.page, m)
    assert.ok(await marked(), `${m}: the page of the film is the same one`); assert.equal(await here(), '3', m); assert.match(await clock(), m === 'Studio' ? /^00:07:/ : /^0:07/, m)
    await until(async () => /a little darker here/.test(await s.page.locator(what).first().innerText()), `the note in ${m}`)
  }
  await until(() => s.project(id).wishes?.[0]?.text === 'a little darker here', 'the note on disk'); assert.equal(s.project(id).wishes[0].sceneId, 'scene-003'); assert.ok(Math.abs(s.project(id).wishes[0].t - 1.44) < 0.2)
  await s.page.getByRole('button', { name: 'Delete', exact: true }).click(); await until(() => !s.project(id).wishes, 'the note to go')
})
test('playing goes on through a switch', async () => {
  await s.page.keyboard.press('Home'); await s.page.keyboard.press('Space'); await until(async () => /^0:01/.test(await clock()), 'the film to play')
  await view(s.page, 'Cutting Room'); assert.equal(await s.page.getByRole('button', { name: 'Pause', exact: true }).count(), 1); await until(async () => /^0:0[2-4]/.test(await clock()), 'it to go on'); await s.page.keyboard.press('Space'); await view(s.page, 'Point and Say')
})
test('the film glides between the views in one piece, and keyboard shortcuts lead to each', async () => {
  const run = await s.page.evaluate(() => new Promise<{ t: number; h: number; on: boolean }[]>((ok) => {
    const e = document.querySelector<HTMLElement>('.screen')!
    const out: { t: number; h: number; on: boolean }[] = []
    ;[...document.querySelectorAll<HTMLInputElement>('.sides input')][1].click()
    const t0 = performance.now()
    const f = () => { out.push({ t: performance.now() - t0, h: e.getBoundingClientRect().height, on: getComputedStyle(e).visibility === 'visible' }); if (performance.now() - t0 < 700) requestAnimationFrame(f); else ok(out) }
    requestAnimationFrame(f)
  }))
  const [a, b] = [run[0].h, run.at(-1)!.h]
  assert.ok(Math.abs(a - b) > 20, 'the preview changes size'); assert.ok(run.every((r) => r.on), 'and is never hidden')
  const steps = run.slice(1).map((r, i) => Math.sign(b - a) * (r.h - run[i].h)); assert.ok(steps.every((d) => d > -0.6), 'one direction')
  const end = run.find((r) => Math.abs(r.h - b) < 1)!.t; assert.ok(end > 120 && end < 520, `${end.toFixed(0)} ms`)
  for (const [k, m] of [['1', 'Marked Script'], ['2', 'Cutting Room'], ['4', 'Studio'], ['3', 'Point and Say']]) { await s.page.keyboard.press(`Control+${k}`); await until(() => s.page.getByRole('radio', { name: m }).isChecked(), m) }
})
test('the mode is remembered for each film, and a new one opens the way Settings says', async () => {
  await view(s.page, 'Cutting Room'); await openFilm(s.page, 'The long one')
  assert.ok(await s.page.getByRole('radio', { name: 'Point and Say' }).isChecked(), 'another film keeps its own mode')
  await view(s.page, 'Marked Script'); await openFilm(s.page, 'kinetic-type'); assert.ok(await s.page.getByRole('radio', { name: 'Cutting Room' }).isChecked())
  await openFilm(s.page, 'The long one'); assert.ok(await s.page.getByRole('radio', { name: 'Marked Script' }).isChecked())
  await openFilm(s.page, 'kinetic-type'); await view(s.page, 'Point and Say')
})
test('a film comes back at the moment it was left', async () => {
  await s.page.locator('.ps-scene button[aria-label^="Scene 3"]').click(); await allFilms(s.page); await s.page.locator('.side-film[data-film="long-story"]').click(); await s.page.locator('.screen iframe[data-on]').waitFor()
  await s.page.locator(`.side-film[data-film="${id}"]`).click(); await until(async () => (await here()) === '3', 'the scene it was left at'); await until(async () => /^0:06/.test(await clock()), 'the moment')
})
test('renames, duplicates and deletes a scene, with a way back', async () => {
  await menu('Scene 2', 'Rename'); await s.page.getByRole('textbox', { name: 'Scene name' }).fill('The turn'); await s.page.keyboard.press('Enter'); await until(() => names()[1] === 'The turn', 'the name')
  await menu('The turn', 'Duplicate'); await until(() => names().length === 5, 'the copy'); assert.equal(names()[2], 'The turn copy')
  await menu('The turn copy', 'Delete'); await until(() => names().length === 4, 'the delete')
  await s.page.locator('.toast').getByRole('button', { name: 'Undo' }).click(); await until(() => names().length === 5, 'the way back')
  await menu('The turn copy', 'Delete'); await until(() => names().length === 4, 'the delete')
})
test('moves a scene with the keyboard and from its menu, and undo and redo take it back and forth', async () => {
  await s.page.locator('.ps-scene button[aria-label^="Scene 2"]').focus(); await s.page.keyboard.press('Alt+ArrowRight'); await until(() => names()[2] === 'The turn', 'the keyboard to move a scene')
  await s.page.getByRole('button', { name: 'Undo', exact: true }).click(); await until(() => names()[1] === 'The turn', 'undo')
  await s.page.getByRole('button', { name: 'Redo', exact: true }).click(); await until(() => names()[2] === 'The turn', 'redo')
  await menu('The turn', 'Move earlier'); await until(() => names()[1] === 'The turn', 'the menu')
})
test('adds a scene between two others', async () => {
  await menu('Scene 1', 'Add a scene after')
  await s.page.getByRole('textbox', { name: 'What happens in it?' }).fill('A red square falls asleep'); await s.page.getByRole('button', { name: 'Create scene' }).click()
  await until(() => s.project(id).scenes.length === 5 && s.project(id).scenes[1].rev === 1, 'the new scene to be drawn', 25000)
  assert.deepEqual(names().filter((_: string, i: number) => i !== 1), ['Scene 1', 'The turn', 'Scene 3', 'Scene 4']); await settled(s.page)
})
test('full screen shows only the film, and Escape comes back to the same place', async () => {
  await newest(s.page); await mark(); const [at, t] = [await here(), await clock()]
  await s.page.getByRole('button', { name: 'Full screen' }).click(); await s.page.waitForTimeout(700)
  assert.ok(await marked()); assert.ok(!(await s.page.locator('.ps-notes').isVisible())); assert.ok(await s.page.locator('.cinema-bar').isVisible())
  const f = await box('.screen'); const [W, H] = await s.page.evaluate(() => [innerWidth, innerHeight]); assert.ok(Math.abs(f.height - H) < 2 || Math.abs(f.width - W) < 2, 'the film fills it')
  await s.page.keyboard.press('Escape'); await until(async () => (await s.page.locator('.cinema').count()) === 0, 'the way back'); await s.page.waitForTimeout(400); assert.equal(await here(), at); assert.equal(await clock(), t); assert.ok(await marked())
})
test('small windows begin in their field, and a question begins with the safe answer', async () => {
  const kept = async () => (await call(s.page, 'project.snapshots', { id })).length; const n = await kept()
  await s.page.locator('.film-name').click(); await s.page.getByRole('menuitem', { name: 'Keep this version' }).click(); await s.page.getByRole('dialog').waitFor(); await s.page.keyboard.press('Enter'); await until(async () => (await kept()) === n + 1, 'the version')
  await allFilms(s.page); await s.page.locator('.card').first().hover(); await s.page.locator('.card').first().getByRole('button', { name: /^Actions/ }).click(); await s.page.getByRole('menuitem', { name: 'Delete' }).click(); await s.page.getByRole('dialog').waitFor()
  assert.equal(await s.page.evaluate(() => document.activeElement?.textContent), 'Keep it'); await s.page.keyboard.press('Enter'); await until(async () => !(await s.page.getByRole('dialog').count()), 'the window to close'); assert.equal(await s.page.locator('.card').count(), 2); await openFilm(s.page, 'kinetic-type')
})
test('finds scenes, words, films and actions by typing', async () => {
  await openFilm(s.page, 'The long one'); await view(s.page, 'Point and Say')
  const find = async (q: string) => { await s.page.keyboard.press('Control+k'); await s.page.locator('.find input').fill(q); await s.page.waitForTimeout(80) }
  await find('captain'); await s.page.keyboard.press('Enter'); await until(async () => (await here()) === '5', 'the scene')
  await find('battery'); assert.match(await s.page.locator('.find li').first().innerText(), /Red sticks, a battery[\s\S]*Said/); await s.page.locator('.find li').first().click(); await until(async () => (await here()) === '8', 'the words')
  await find('cutting'); await s.page.keyboard.press('Enter'); await until(() => s.page.getByRole('radio', { name: 'Cutting Room' }).isChecked(), 'the action')
  await find('kinetic'); await s.page.keyboard.press('Enter'); await until(async () => /kinetic-type/.test(await s.page.locator('.film-name').innerText()), 'the film')
  await find('zzz'); assert.match(await s.page.locator('.find-none').innerText(), /Nothing here is called “zzz”/); await s.page.keyboard.press('Escape'); assert.equal(await s.page.locator('.find').count(), 0)
})
test('the side bar folds, resizes and stays that way', async () => {
  const wide = async () => Math.round((await box('.side')).width)
  const w = await wide(); await s.page.keyboard.press('Control+b'); await until(async () => (await wide()) === 60, 'only pictures'); assert.equal(await s.page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'All films', exact: true }).count(), 1, 'the names are still there for a reader')
  await s.page.getByRole('button', { name: 'Open the side bar' }).click(); assert.equal(await wide(), w)
  const p = await box('.side .pull'); await s.page.mouse.move(p.x + 4, p.y + 300); await s.page.mouse.down(); await s.page.mouse.move(p.x + 64, p.y + 300, { steps: 4 }); await s.page.mouse.up(); assert.equal(await wide(), w + 60)
  await s.page.getByRole('separator', { name: 'Side bar width' }).focus(); await s.page.keyboard.press('ArrowLeft'); assert.equal(await wide(), w + 48)
  await s.page.evaluate(() => localStorage.setItem('side', '212')); await s.page.evaluate(() => document.documentElement.style.setProperty('--side-w', '212px'))
})
test('every mode shows the same film with a film without a voice', async () => {
  await openFilm(s.page, 'kinetic-type')
  for (const m of MODES) { await view(s.page, m); await s.page.keyboard.press('Home'); await s.page.keyboard.press('ArrowRight'); assert.equal(await here(), '2', m) }
  await view(s.page, 'Marked Script'); assert.match(await s.page.locator('.ms-sheet article').first().innerText(), /Scene 1\s*A test scene/i, 'what happens stands there instead of words')
  await view(s.page, 'Cutting Room'); assert.match(await s.page.locator('.cr-words').innerText(), /Nobody speaks here/); await view(s.page, 'Point and Say')
})
test('nothing went wrong in the window', () => assert.deepEqual(s.errors.filter((e) => !/404/.test(e)), []))
