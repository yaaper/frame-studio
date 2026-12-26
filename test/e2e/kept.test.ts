import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { after, before } from 'node:test'
import { plantStory } from '../stories.ts'
import { call, newest, openFilm, settled, steps, studio, until, view } from './helpers.ts'

/** What was typed, chosen and selected is what is kept. Every test here is about something that once got lost. */
let s: Awaited<ReturnType<typeof studio>>
const id = 'short-story'
before(async () => {
  s = await studio((h) => {
    plantStory(h, { scenes: 8 }); plantStory(h, { id: 'gone-story', name: 'Gone tomorrow', scenes: 2, voice: false })
    // The second chapter has a single scene.
    const f = path.join(h, 'videos/Projects', id, 'project.json'); const j = JSON.parse(fs.readFileSync(f, 'utf8')); j.chapters = [{ name: 'One', scene: 'scene-001' }, { name: 'Two', scene: 'scene-005' }, { name: 'Three', scene: 'scene-006' }]; fs.writeFileSync(f, JSON.stringify(j))
  })
  await openFilm(s.page, 'The dark suit')
})
after(() => s.close())
const test = steps()
const film = () => s.project(id)
const names = (): string[] => film().scenes.map((x: any) => x.name)
const op = (o: object) => call(s.page, 'project.op', { id, op: o })
const box = async (q: string) => (await s.page.locator(q).first().boundingBox())!
const key = (k: string) => s.page.keyboard.press(k)
const clock = async () => { const [, m, x] = /(\d+):(\d+)/.exec(await s.page.locator('.clock').innerText())!; return Number(m) * 60 + Number(x) }
const start = (n: number) => film().scenes.slice(0, n).reduce((t: number, x: any) => t + x.duration, 0)
const undo = () => s.page.getByRole('button', { name: 'Undo', exact: true }).first().click()

test('after a scene is gone, the one on screen is the selected one', async () => {
  await s.page.locator('.ps-scene button[aria-label^="Scene 3,"]').click(); await view(s.page, 'Cutting Room'); const title = () => s.page.locator('.cr-card h2').innerText(); const was = names()
  assert.equal(await title(), was[2]); await key('Delete'); await until(() => names().length === 7, 'the bin'); await until(async () => (await title()) === was[3], 'the scene that took its place')
  assert.ok(Math.abs((await clock()) - start(2)) <= 1, 'and it is the one on screen'); await key('Delete'); await until(() => names().length === 6, 'the next'); assert.deepEqual(names(), was.filter((_, i) => i !== 2 && i !== 3))
  await undo(); await undo(); await until(() => names().length === 8, 'both back'); assert.deepEqual(names(), was)
})
test('Alt and an arrow move the scene that was clicked, and the only strip of a chapter stays where it is', async () => {
  const was = names(); await s.page.locator('.cr-reel[data-chapter="0"]').click(); await s.page.waitForTimeout(700); const c = await box('.cr-hook[data-hang="scene-002"]'); await s.page.mouse.click(c.x, c.y + 60); await key('Alt+ArrowRight'); await until(() => names()[2] === was[1], 'the move'); await undo(); await until(() => names()[1] === was[1], 'back')
  await s.page.locator('.cr-reel[data-chapter="1"]').click(); await until(async () => (await s.page.locator('.cr-hook').count()) === 1, 'the chapter with one strip'); await s.page.waitForTimeout(700)
  const h = await box('.cr-hook'); await s.page.mouse.move(h.x, h.y + 60); await s.page.mouse.down(); await s.page.mouse.move(h.x + 70, h.y + 90, { steps: 6 }); await s.page.mouse.move(h.x + 4, h.y + 62, { steps: 6 }); await s.page.mouse.up(); await s.page.waitForTimeout(400)
  assert.deepEqual(names(), was); assert.equal(film().chapters.length, 3)
})
test('in the bin the Delete key means the bin, and the keyboard comes back out of it', async () => {
  await op({ type: 'scene.aside', id: 'scene-007' }); await until(() => names().length === 7, 'the bin'); await s.page.locator('.cr-bin').focus(); await key('Enter'); await s.page.locator('.cr-binlist').waitFor(); await key('Tab'); await key('Tab'); await key('Delete'); await s.page.waitForTimeout(300)
  assert.equal(names().length, 7, 'nothing else goes into the bin'); await key('Escape'); await until(async () => !(await s.page.locator('.cr-binlist').count()), 'the bin to close'); assert.ok(await s.page.evaluate(() => document.activeElement?.classList.contains('cr-bin')))
})
test('notes of a scene in the bin wait there, and the pin of a waiting note only leads to it', async () => {
  const note = (n: string, sceneId: string) => op({ type: 'wish.add', wish: { id: n, at: 1, sceneId, t: 0.5, spot: { x: 0.4, y: 0.4, w: 0, h: 0 }, text: `note ${n}` } })
  await op({ type: 'scene.back', id: 'scene-007' }); await note('n7', 'scene-007'); await note('n1', 'scene-008'); await op({ type: 'scene.aside', id: 'scene-007' }); await view(s.page, 'Point and Say')
  await s.page.getByRole('button', { name: 'Send 1 note to Claude' }).click(); const state = (n: string) => film().wishes.find((w: any) => w.id === n).state
  await until(() => state('n1') === 'done', 'the note of the scene in the film', 20000); assert.equal(state('n7'), 'written'); await settled(s.page); await op({ type: 'scene.back', id: 'scene-007' }); await op({ type: 'wish.delete', id: 'n1' })
  // A question keeps the line waiting for as long as this takes.
  await s.page.evaluate(() => 0); const p = film(); assert.equal(p.gen.ask, null)
})
test('a spot stays a spot in every mode', async () => {
  await s.page.locator('.ps-scene button[aria-label^="Scene 1,"]').click(); await s.page.waitForTimeout(300)
  const m = await s.page.film.evaluate(() => (window as any).RM.elements('scene-001').find((e: any) => e.id === 'the-man')); const b = await box('.screen'); await s.page.mouse.click(b.x + ((m.x + m.w / 2) / 1080) * b.width, b.y + ((m.y + m.h * 0.7) / 1920) * b.height); await s.page.locator('.ps-bubble').waitFor()
  await s.page.locator('.ps-bubble').getByRole('button', { name: 'Just this spot' }).click(); await s.page.locator('.ps-bubble textarea').fill('darker here'); await s.page.getByRole('button', { name: 'Keep note' }).click()
  const mine = () => film().wishes.find((w: any) => w.text === 'darker here'); await until(() => !!mine(), 'the note'); const w = { ...mine() }; assert.equal(w.element, undefined)
  await view(s.page, 'Marked Script'); await s.page.waitForTimeout(500); const r = await box('.ms-ruler .ruler-row'); await s.page.mouse.click(r.x + 30, r.y + 20); await s.page.waitForTimeout(500); assert.equal(mine().element, undefined, 'nobody chose anything else')
  await op({ type: 'wish.delete', id: w.id }); await op({ type: 'wish.delete', id: 'n7' })
})
test('a hidden part can be shown again, and a colour is kept until it is cleared', async () => {
  await view(s.page, 'Studio'); await s.page.getByRole('tab', { name: 'Layers' }).click(); await s.page.locator('.scene-clip').first().click(); const own = () => film().scenes[0].overrides['the-man']
  await s.page.getByRole('button', { name: 'Hide the man' }).click(); await until(() => own()?.hidden === true, 'hidden'); await s.page.getByRole('button', { name: 'Show the man' }).click(); await until(() => own() === undefined, 'as it was drawn')
  const sky = () => film().scenes[0].overrides.moon; await s.page.locator('.layer-name').filter({ hasText: 'moon' }).click(); const fill = s.page.locator('.inspect input[type=color][aria-label="Fill"]'); await fill.waitFor()
  await fill.evaluate((e) => { const i = e as HTMLInputElement; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!; for (const c of ['#aa0000', '#cc2200']) { set.call(i, c); i.dispatchEvent(new Event('input', { bubbles: true })) } i.dispatchEvent(new Event('change', { bubbles: true })); return true })
  await until(() => sky()?.color === '#cc2200', 'the colour on disk'); const clear = s.page.getByRole('button', { name: 'Clear fill' }); await clear.evaluate((e) => { e.scrollIntoView({ block: 'center' }); return true }); await clear.click(); await until(() => sky() === undefined, 'the drawn colour')
})
test('the outline of a part goes where the part goes', async () => {
  await newest(s.page); const at = async () => { const b = await box('.box[aria-label="Select the man"]'); const f = await box('.screen'); return ((b.x - f.x) / f.width) * 1080 }
  await s.page.locator('.box[aria-label="Select the man"]').waitFor(); const x = await at(); await op({ type: 'scene.override', id: 'scene-001', element: 'the-man', patch: { x: 240 } }); await newest(s.page)
  await until(async () => Math.abs((await at()) - x - 240) < 3, 'the outline at the new place'); await op({ type: 'scene.override', id: 'scene-001', element: 'the-man', patch: null }); await newest(s.page)
})
test('what is typed is kept when something else is pressed, or when the form goes away', async () => {
  const clips = s.page.locator('.clip[data-tone="text"]'); const text = (i: number) => film().captions[i].text
  await clips.nth(0).click(); await s.page.locator('.inspect textarea.words').fill('Nobody saw a thing'); await clips.nth(2).click(); await until(() => text(0) === 'Nobody saw a thing', 'the words of the first caption'); assert.notEqual(text(2), text(0))
  await clips.nth(1).click(); await s.page.locator('.inspect textarea.words').fill('Not one of them'); const l = await box('.track[data-tone="music"] .track-lane'); await s.page.mouse.click(l.x + l.width - 6, l.y + 6); await until(() => text(1) === 'Not one of them', 'the words, after a press on nothing')
  await s.page.locator('.scene-clip').nth(1).click(); const d = s.page.locator('.inspect input[aria-label="Duration"]').first(); const was = film().scenes[1].duration; await d.fill(String(was + 0.5)); await s.page.locator('.scene-clip').nth(3).click(); await until(() => Math.abs(film().scenes[1].duration - was - 0.5) < 0.05, 'the length'); await undo()
})
test('a menu lies over everything, knows where the film stands, and closes with a second press', async () => {
  await s.page.getByRole('tab', { name: 'Scenes' }).click(); await key('Home'); for (let i = 0; i < 4; i++) await key('Shift+ArrowRight'); await s.page.mouse.move(10, 400)
  const row = s.page.locator('.scene-rows li').nth(4); await row.hover(); const more = row.getByRole('button', { name: /^Actions for/ }); await more.click()
  const hidden = await s.page.evaluate(() => [...document.querySelectorAll('.menu-list button')].filter((b) => { const r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !e || !b.contains(e) }).map((b) => b.textContent)); assert.deepEqual(hidden, [], 'every entry can be pressed')
  await more.click(); await s.page.waitForTimeout(150); assert.equal(await s.page.locator('.menu-list').count(), 0, 'closed, and not open again')
  const second = s.page.locator('.scene-rows li').nth(1); await second.hover(); await second.getByRole('button', { name: /^Actions for/ }).click(); assert.equal(await s.page.getByRole('menuitem', { name: 'Cut at the playhead' }).evaluate((e) => (e as HTMLButtonElement).disabled), false); await s.page.getByRole('menuitem', { name: 'Cut at the playhead' }).click()
  await until(() => names().length === 9, 'the cut'); assert.ok(Math.abs(start(2) - 4) < 0.05, 'at the playhead of now'); await undo(); await until(() => names().length === 8, 'undo')
})
test('a clip that is put down where it came from rests, and Delete works after a press on the picture', async () => {
  const c = await box('.clip[data-tone="music"]'); await s.page.mouse.move(c.x + 60, c.y + c.height - 5); await s.page.mouse.down(); await s.page.mouse.move(c.x + 65, c.y + c.height - 5); await s.page.mouse.up(); await s.page.waitForTimeout(400); assert.equal(await s.page.locator('.clip[data-moving]').count(), 0)
  await key('Home'); await s.page.getByRole('button', { name: 'Add to the film' }).click(); await s.page.getByRole('menuitem', { name: 'Title' }).click(); await until(() => film().layers.length === 1, 'the title'); await newest(s.page); await s.page.waitForTimeout(300)
  const t = await box('.box[aria-label^="Select Title"]'); await s.page.mouse.click(t.x + t.width / 2, t.y + t.height / 2); await key('Delete'); await until(() => film().layers.length === 0, 'the title to go')
})
test('the line of time works from the keyboard, and in full screen nothing under the film can be reached', async () => {
  await view(s.page, 'Point and Say'); const t = () => s.page.film.evaluate(() => (window as any).RM.film.time as number)
  await s.page.locator('.ps-scene button[aria-label^="Scene 2,"]').click(); await s.page.locator('.time-grip').focus(); const a = await t(); await key('ArrowRight'); await until(async () => Math.abs((await t()) - a - 0.5) < 0.02, 'half a second'); await key('Shift+ArrowLeft'); await until(async () => Math.abs((await t()) - a - 0.5 + 1 / 30) < 0.02, 'one frame'); await key('Home'); await until(async () => (await t()) < 0.02, 'the beginning')
  await s.page.evaluate(() => (document.activeElement as HTMLElement).blur()); await key('f'); await s.page.locator('.cinema').waitFor(); assert.equal(await s.page.locator('.bar[inert]').count(), 1); assert.equal(await s.page.locator('.side[inert]').count(), 1); await key('Control+n'); await until(async () => !(await s.page.locator('.cinema').count()) && !(await s.page.locator('.bar[inert]').count()), 'full screen to end'); await openFilm(s.page, 'The dark suit')
})
test('Escape in a field of the export page stays on the page, and messages are seen over a dialog', async () => {
  await key('Control+e'); const name = s.page.locator('.export-page input').first(); await name.focus(); await key('Escape'); await s.page.waitForTimeout(150); assert.equal(await s.page.locator('.export-page').count(), 1); await key('Escape'); await until(async () => !(await s.page.locator('.export-page').count()), 'the second Escape')
  await s.page.locator('.ps-scene').first().hover(); await s.page.locator('.ps-scene').first().getByRole('button', { name: /^Actions for/ }).click(); await s.page.getByRole('menuitem', { name: 'Rename' }).click(); await s.page.locator('.dialog').waitFor()
  await call(s.page, 'project.act', { id, action: { kind: 'fit' } }); await s.page.locator('.dialog .toast').waitFor(); assert.match(await s.page.locator('.dialog .toast').innerText(), /already fit/); await key('Escape')
})
test('without a voice program the recording stays, and only the captions change', async () => {
  await settled(s.page); const voice = () => film().audio.filter((a: any) => a.kind === 'narration' && a.sceneId === 'scene-002').map((a: any) => [a.id, a.file]); const was = voice(); assert.equal(was.length, 1); const words = () => film().captions.filter((c: any) => c.sceneId === 'scene-002').map((c: any) => c.text).join(' ')
  await call(s.page, 'project.act', { id, action: { kind: 'say', sceneId: 'scene-002', text: 'He said nothing at all, and he left.' } }); await until(() => words() === 'He said nothing at all, and he left.', 'the captions', 15000); await settled(s.page); assert.deepEqual(voice(), was, 'the recording is still there')
  await until(async () => /still says the old ones/.test(await s.page.evaluate(() => document.querySelector('.toasts')!.textContent ?? '')), 'that is said'); await undo(); await until(() => words() !== 'He said nothing at all, and he left.', 'undo')
})
test('everything can be done without a mouse', async () => {
  await key('Control+3'); await until(async () => (await s.page.evaluate(() => document.documentElement.dataset.mode)) === 'point', 'Point and Say'); await s.page.locator('.side-film[data-film="short-story"]').focus(); await key('Enter'); await s.page.evaluate(() => (document.activeElement as HTMLElement).blur())
  await key('Home'); await key('ArrowRight'); await until(async () => /^Scene 2,/.test((await s.page.locator('.ps-scene [aria-current]').getAttribute('aria-label')) ?? ''), 'the second scene'); await key('n'); await s.page.locator('.ps-bubble textarea').waitFor(); assert.equal(await s.page.evaluate(() => document.activeElement?.tagName), 'TEXTAREA', 'the keyboard is in the note'); await s.page.locator('.ps-bubble textarea').fill('from the keyboard'); await key('Enter')
  const mine = () => film().wishes?.find((w: any) => w.text === 'from the keyboard'); await until(() => !!mine(), 'the note'); assert.equal(mine().sceneId, 'scene-002')
  // After a note the space bar belongs to the film again.
  await key('Space'); await until(async () => (await s.page.getByRole('button', { name: 'Pause', exact: true }).count()) === 1, 'the film to play'); await key('Space'); await key('Control+Enter'); await until(() => mine().state === 'done', 'Claude to be done', 20000); await settled(s.page)
  const was = names(); await key('Control+2'); await until(async () => (await s.page.evaluate(() => document.documentElement.dataset.mode)) === 'cutting', 'the Cutting Room'); await key('Alt+ArrowRight'); await until(() => names().join() !== was.join(), 'the scene to move'); await key('Control+z'); await until(() => names().join() === was.join(), 'undo')
  await key('Control+4'); await until(async () => (await s.page.locator('.studio').count()) === 1, 'the Studio'); await key('Home'); for (let i = 0; i < 4; i++) await key('Shift+ArrowRight'); await key('s'); await until(() => names().length === was.length + 1, 'the cut'); await key('Control+z'); await until(() => names().length === was.length, 'one scene again'); await key('Control+k'); await s.page.locator('.find').waitFor(); await key('Escape'); await key('Control+3')
})
test('the script finds a word, is copied, and shows a changed scene on a coloured page', async () => {
  await view(s.page, 'Marked Script'); assert.equal(await s.page.locator('article[data-scene="scene-002"]').getAttribute('data-paper'), 'blue'); assert.equal(await s.page.locator('article[data-scene="scene-002"] .ms-star').count(), 1); assert.equal(await s.page.locator('article[data-scene="scene-003"]').getAttribute('data-paper'), null)
  await key('Control+f'); assert.equal(await s.page.evaluate(() => (document.activeElement as HTMLInputElement).type), 'search'); await s.page.locator('.ms-find input').fill('phone'); await until(async () => /1 of 1/.test(await s.page.locator('.ms-find').innerText()), 'the word'); await key('Enter'); await until(async () => (await s.page.locator('article[data-on]').getAttribute('data-scene')) === 'scene-004', 'its scene'); await s.page.locator('.ms-find input').fill('nowhere'); await until(async () => /Not in the script/.test(await s.page.locator('.ms-find').innerText()), 'the honest answer'); await key('Escape')
  await s.page.evaluate(() => { (window as any).copied = ''; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t: string) => { (window as any).copied = t; return Promise.resolve() } } }) }); await s.page.getByRole('button', { name: 'Copy the script' }).click(); await until(async () => /^1\. The gate/.test(await s.page.evaluate(() => (window as any).copied)), 'the script'); assert.match(await s.page.evaluate(() => (window as any).copied), /She thought it was his phone number/)
})
test('with less motion the film is in its new place at once, and strips hang still', async () => {
  await call(s.page, 'settings.set', { motion: 'less' }); await s.page.evaluate(() => { document.documentElement.dataset.motion = 'less' }); await view(s.page, 'Point and Say'); await s.page.waitForTimeout(400)
  await s.page.evaluate(() => { (window as any).glides = 0; new MutationObserver(() => { if (document.querySelector('.screen[data-glide]')) (window as any).glides++ }).observe(document.querySelector('.stage')!, { attributes: true, subtree: true }) })
  await view(s.page, 'Cutting Room'); await s.page.waitForTimeout(500); assert.equal(await s.page.evaluate(() => (window as any).glides), 0, 'nothing glides'); const a = await s.page.evaluate(() => (document.querySelector('.cr-now') as HTMLElement).style.transform); const h = await box('.cr-hook'); await s.page.mouse.move(h.x - 40, h.y + 80); await s.page.mouse.move(h.x + 40, h.y + 80, { steps: 3 }); await s.page.waitForTimeout(200); assert.match(a, /rotate\(-?0(\.0+)?rad\)/); assert.match(await s.page.evaluate(() => (document.querySelector('.cr-now') as HTMLElement).style.transform), /rotate\(-?0(\.0+)?rad\)/)
  await call(s.page, 'settings.set', { motion: 'system' }); await s.page.evaluate(() => { document.documentElement.dataset.motion = 'system' }); await view(s.page, 'Point and Say')
})
test('a film that cannot be opened says so, and the open one stays', async () => {
  await s.page.waitForTimeout(600); fs.rmSync(s.file('gone-story'), { recursive: true }); await s.page.locator('.side-film[data-film="gone-story"]').click(); await s.page.locator('.toast[data-tone="error"]').waitFor(); assert.equal(await s.page.locator('.bar .film-name').innerText().then((t) => /The dark suit/.test(t)), true)
})
test('nothing went wrong in the window', () => assert.deepEqual(s.errors, []))
