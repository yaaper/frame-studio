import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { after, before } from 'node:test'
import { plantStory } from '../stories.ts'
import { call, openFilm, plant, settled, steps, studio, until, view } from './helpers.ts'

let s: Awaited<ReturnType<typeof studio>>
const id = 'short-story'
before(async () => {
  s = await studio((h) => {
    plantStory(h, { scenes: 4 }); plant(h, 'kinetic-type', [3, 3])
    // One recording that speaks over the whole film.
    const f = path.join(h, 'videos/Projects', plantStory(h, { id: 'one-voice', name: 'One recording', scenes: 2 }), 'project.json'); const j = JSON.parse(fs.readFileSync(f, 'utf8')); const a = j.audio.find((x: any) => x.kind === 'narration'); j.audio = [{ ...a, sceneId: null, start: 0, duration: 5, source: 5 }]; j.captions = j.captions.map((c: any) => ({ ...c, sceneId: null })); fs.writeFileSync(f, JSON.stringify(j))
    const voice = path.join(h, 'voice.mjs'); fs.writeFileSync(voice, `import fs from 'node:fs';import {execFileSync} from 'node:child_process';fs.appendFileSync(${JSON.stringify(path.join(h, 'said'))},fs.readFileSync(0,'utf8')+'\\n');execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','sine=300:d=5.5',process.argv[2]])`)
    const f2 = path.join(h, 'data/settings.json'); fs.writeFileSync(f2, JSON.stringify({ ...JSON.parse(fs.readFileSync(f2, 'utf8')), voiceCommand: `"${process.execPath}" "${voice}" {out}` }))
  })
  await openFilm(s.page, 'The dark suit'); await view(s.page, 'Studio')
})
after(() => s.close())
const test = steps()
const film = () => s.project(id)
const box = async (q: string) => (await s.page.locator(q).boundingBox())!
const drag = async (a: readonly [number, number], b: readonly [number, number]) => { await s.page.mouse.move(a[0], a[1]); await s.page.mouse.down(); await s.page.mouse.move(b[0], b[1], { steps: 6 }); await s.page.mouse.up() }
const voice = () => film().audio.find((a: any) => a.id === 'vo-1')
const music = () => film().audio.find((a: any) => a.kind === 'music')

test('a caption and a title are written in place on the timeline', async () => {
  await s.page.locator('.clip[data-tone="text"]').first().dblclick(); await s.page.locator('.su-type input').fill('Nobody saw'); await s.page.keyboard.press('Enter'); await until(() => film().captions.some((c: any) => c.text === 'Nobody saw'), 'the words'); assert.equal(await s.page.locator('.su-type').count(), 0)
  await s.page.locator('.clip[data-tone="text"][data-on]').focus(); await s.page.keyboard.press('Enter'); await s.page.locator('.su-type input').fill('Not this'); await s.page.keyboard.press('Escape'); await s.page.waitForTimeout(200); assert.ok(!film().captions.some((c: any) => c.text === 'Not this'), 'Escape keeps the old words')
  await s.page.keyboard.press('Home'); await s.page.getByRole('button', { name: 'Add to the film' }).click(); await s.page.getByRole('menuitem', { name: 'Title' }).click(); await until(() => film().layers.length === 1, 'the title')
  await s.page.locator('.clip[data-tone="text"]').filter({ hasText: 'Title' }).dblclick(); await s.page.locator('.su-type input').fill('The end begins'); await s.page.keyboard.press('Enter'); await until(() => film().layers[0].text === 'The end begins', 'the words of the title')
})
test('the volume is a line to drag, and the fades are handles at the corners', async () => {
  const c = await box('.clip[data-tone="music"]'); assert.equal(music().volume, 0.4); const l = await box('.clip[data-tone="music"] .su-vol')
  await drag([l.x + 200, l.y + 4], [l.x + 200, l.y - 8]); await until(() => music().volume > 0.65, 'louder'); assert.ok(music().volume < 1.1, `${music().volume}`); assert.equal(film().audio.length, 5)
  const f = await box('.clip[data-tone="music"] .su-fade'); await drag([f.x + 6, f.y + 6], [f.x + 86, f.y + 6]); await until(() => music().fadeIn > 1.5, 'a longer fade'); assert.equal(music().start, 0, 'the sound itself did not move'); assert.ok(Math.abs((await box('.clip[data-tone="music"]')).x - c.x) < 1)
})
test('copies, pastes and duplicates, from the keyboard and from a right click', async () => {
  const n = () => film().audio.filter((a: any) => a.kind === 'narration').length; assert.equal(n(), 4)
  const v = await box('.clip[data-tone="narration"]'); await s.page.mouse.click(v.x + 20, v.y + 30); await s.page.keyboard.press('Control+c'); const r = await box('.ruler'); await s.page.mouse.click(r.x + 700, r.y + 10); await s.page.keyboard.press('Control+v'); await until(() => n() === 5, 'the pasted sound')
  const p = film().audio.at(-1); assert.equal(p.file, voice().file); assert.notEqual(p.id, voice().id); assert.notEqual(p.sceneId, 'scene-001', 'it belongs to the scene under the playhead')
  await s.page.keyboard.press('Control+d'); await until(() => n() === 6, 'the copy'); await s.page.keyboard.press('Delete'); await until(() => n() === 5, 'the delete'); await s.page.keyboard.press('Control+z'); await s.page.keyboard.press('Control+z'); await s.page.keyboard.press('Control+z'); await until(() => n() === 4, 'all of it back')
  await s.page.locator('.clip[data-tone="text"]').nth(1).evaluate((e) => { const b = e.getBoundingClientRect(); e.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: b.x + 4, clientY: b.y + 4 })); return true }); const was = film().captions.length; await s.page.getByRole('menuitem', { name: 'Duplicate' }).click(); await until(() => film().captions.length === was + 1, 'the caption twice'); await s.page.keyboard.press('Control+z'); await until(() => film().captions.length === was, 'undo')
})
test('the menus open with the mouse, move on with the arrow keys, and do what they say', async () => {
  await s.page.getByRole('menuitem', { name: 'File', exact: true }).click(); await s.page.getByRole('menu', { name: 'File' }).waitFor(); await s.page.keyboard.press('ArrowRight'); await s.page.getByRole('menu', { name: 'Edit' }).waitFor(); await s.page.keyboard.press('ArrowRight'); await s.page.getByRole('menuitem', { name: 'Outline every part' }).click(); assert.ok(await s.page.locator('.box[data-shown]').count())
  await s.page.getByRole('menuitem', { name: 'View', exact: true }).click(); await s.page.getByRole('menuitem', { name: 'Outline every part' }).click(); assert.equal(await s.page.locator('.box[data-shown]').count(), 0)
  await s.page.getByRole('menuitem', { name: 'View', exact: true }).click(); await s.page.getByRole('menuitem', { name: 'Light colours' }).click(); await until(async () => (await s.page.evaluate(() => document.documentElement.dataset.tone)) === 'light', 'the light colours'); assert.equal((await call(s.page, 'settings.get')).studio, 'light')
  await s.page.getByRole('menuitem', { name: 'View', exact: true }).click(); await s.page.getByRole('menuitem', { name: 'Light colours' }).click(); await until(async () => (await s.page.evaluate(() => document.documentElement.dataset.tone ?? 'dark')) === 'dark', 'the dark ones')
})
test('films stay open as tabs, each at the place it was left', async () => {
  await s.page.locator('.scene-clip[aria-label^="Scene 3"]').click(); await openFilm(s.page, 'kinetic-type'); assert.equal(await s.page.getByRole('tab', { name: 'kinetic-type' }).count(), 0, 'a film of its own opens in Director'); await view(s.page, 'Studio')
  assert.equal(await s.page.locator('.su-tab').count(), 2); await s.page.locator('.su-tab').first().getByRole('tab').click(); await until(async () => /^Scene 3/.test((await s.page.locator('.scene-clip[data-on]').getAttribute('aria-label')) ?? ''), 'the scene it was left at')
  await s.page.getByRole('button', { name: 'Close kinetic-type' }).click(); assert.equal(await s.page.locator('.su-tab').count(), 1)
})
test('asks Claude about the very thing that is selected', async () => {
  const prompts = () => { try { return fs.readFileSync(s.file(id, 'logs/fake-calls.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l).prompt as string) } catch { return [] } }
  await s.page.getByRole('tab', { name: 'Layers' }).click(); await s.page.locator('.layer-name').filter({ hasText: 'the briefcase' }).click(); assert.ok(await s.page.getByRole('radio', { name: 'This part' }).isChecked())
  await s.page.getByRole('textbox', { name: 'Your direction' }).fill('and said: twice as big'); await s.page.keyboard.press('Enter'); await until(() => prompts().length === 1, 'the request', 15000); await settled(s.page); assert.match(prompts()[0], /element id briefcase/)
  await until(() => film().wishes?.[0]?.state === 'done', 'the answer'); await s.page.locator('.scene-clip[data-on]').click(); assert.match(await s.page.locator('.su-notes').innerText(), /twice as big[\s\S]*Done/)
  const m = await box('.clip[data-tone="music"]'); await s.page.mouse.click(m.x + 60, m.y + 30); assert.ok(await s.page.getByRole('radio', { name: 'The music' }).isChecked(), 'music is written anew as a whole')
})
test('other words are spoken again for one scene only, without Claude', async () => {
  const asked = () => fs.readFileSync(s.file(id, 'logs/fake-calls.jsonl'), 'utf8').trim().split('\n').length; const n = asked(); const words = (k: number) => film().captions.filter((c: any) => c.sceneId === `scene-00${k}`).sort((a: any, b: any) => a.start - b.start).map((c: any) => c.text).join(' '); const [one, was] = [words(1), film().scenes[1]]
  await s.page.getByRole('tab', { name: 'Script' }).click(); await s.page.locator('.su-script article').nth(1).hover(); await s.page.getByRole('button', { name: 'Change what is said in Two tickets' }).click()
  assert.equal(await s.page.getByRole('textbox', { name: 'Words of this scene' }).inputValue(), 'He paid in cash, and he said thank you.'); await s.page.getByRole('textbox', { name: 'Words of this scene' }).fill('He paid with a smile, and nobody asked for his name.'); await s.page.getByRole('button', { name: 'Speak it again' }).click()
  await until(() => words(2) === 'He paid with a smile, and nobody asked for his name.', 'the new words', 20000); await settled(s.page); assert.equal(words(1), one, 'nothing else was touched'); assert.equal(asked(), n, 'and Claude was not asked'); assert.equal(fs.readFileSync(path.join(s.home, 'said'), 'utf8').trim(), 'He paid with a smile, and nobody asked for his name.')
  assert.ok(film().scenes[1].duration > was.duration + 1, 'the scene has room for the new voice'); assert.equal(film().scenes[1].rev, was.rev, 'the drawing is the same'); await until(async () => /smile/.test(await s.page.locator('.su-script article').nth(1).innerText()), 'the script')
  await s.page.keyboard.press('Control+z'); await until(() => words(2) === 'He paid in cash, and he said thank you.' && film().scenes[1].duration === was.duration, 'one step back')
  await openFilm(s.page, 'One recording'); await view(s.page, 'Studio'); assert.match(await s.page.locator('.su-script').innerText(), /Nobody looked twice/, 'its words are found by their moment'); assert.ok(await s.page.getByRole('button', { name: 'Change what is said in The gate' }).isDisabled(), 'one recording over all scenes cannot be changed for one')
})
test('nothing went wrong in the window', () => assert.deepEqual(s.errors.filter((e) => !/404/.test(e)), []))
