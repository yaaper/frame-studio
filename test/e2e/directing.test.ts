import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { call, openFilm, plant, settled, studio, until, view } from './helpers.ts'

let s: Awaited<ReturnType<typeof studio>>
const id = 'demo-kinetic-type'
before(async () => { s = await studio((h) => plant(h, 'kinetic-type', [3, 3, 3])); await openFilm(s.page, 'kinetic-type') })
after(() => s.close())
const revs = () => s.project(id).scenes.map((x: any) => x.rev)
const prompts = () => fs.readFileSync(s.file(id, 'logs/fake-calls.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l).prompt as string)
const scene = (n: number) => s.page.locator(`.ps-scene button[aria-label^="Scene ${n},"]`).click()
const send = async (field: string, text: string) => { await s.page.locator(field).fill(text); await s.page.keyboard.press('Enter'); await s.page.getByRole('button', { name: 'Send 1 note to Claude' }).click() }
/** Writes a note about the scene and the moment on screen, the way it is done in Director, and hands it over at once. */
const say = async (text: string) => { await s.page.getByRole('button', { name: 'This moment' }).click(); await send('.ps-bubble textarea', text) }
/** Asks for something in the Studio, in the form on top of the inspector. */
const direct = async (text: string) => { await s.page.getByRole('textbox', { name: 'Your direction' }).fill(text); await s.page.keyboard.press('Enter') }
const note = (text: string) => s.page.locator('.ps-note').filter({ hasText: text })
const said = (text: string, what: RegExp, ms?: number) => until(async () => what.test(await note(text).innerText()), `${what} at the note “${text}”`, ms)

test('a direction goes to the selected scene, and what Claude does to others is not taken in', async () => {
  await scene(2); await say('Reach too far and make it red')
  await said('Reach too far', /Scene 2, 0:03/)
  await s.page.locator('.doing[data-on]').waitFor()
  await until(() => revs()[1] === 2, 'the new version', 20000); await settled(s.page)
  assert.deepEqual(revs(), [1, 2, 1]); assert.match(prompts()[0], /selected scene-002/)
  assert.ok(s.project(id).scenes.every((x: any) => x.state === 'ready' || x.state === 'review'), 'nothing is left looking busy')
})
test('says what was done, and one press goes back to the drawing from before', async () => {
  await said('Reach too far', /Drawn\.[\s\S]*Done/)
  await note('Reach too far').getByRole('button', { name: 'Undo' }).click(); await until(() => revs()[1] === 1, 'the earlier drawing')
  assert.equal((await call(s.page, 'project.versions', { id, sceneId: 'scene-002' })).length, 2, 'the newer one is kept too')
})
test('what was asked for without a note is answered in the corner, also when a note was answered with the same words', async () => {
  await s.page.locator('.ps-scene[data-scene="scene-002"]').hover(); await s.page.getByRole('button', { name: 'Actions for Scene 2' }).click(); await s.page.getByRole('menuitem', { name: 'Draw again' }).click()
  await until(() => revs()[1] === 3, 'the new version', 20000); await settled(s.page)
  const corner = s.page.locator('.doing[data-tone=done]'); await corner.waitFor(); assert.match(await corner.innerText(), /Drawn\./)
  await corner.getByRole('button', { name: 'Undo' }).click(); await until(() => revs()[1] === 1, 'the earlier drawing'); await until(async () => !(await corner.count()), 'the message to be put away')
})
test('the whole film can be meant instead', async () => {
  const n = prompts().length; await s.page.getByRole('button', { name: 'Whole film' }).click(); await send('.ps-own textarea', 'and said: calmer everywhere'); await until(() => prompts().length === n + 1, 'the request', 15000); await settled(s.page)
  assert.match(prompts().at(-1)!, /About the whole film/); await said('calmer everywhere', /The whole film[\s\S]*Done/)
})
test('one selected part can be meant, and locked parts are left out of it', async () => {
  await view(s.page, 'Studio'); await s.page.locator('.scene-clip').first().click(); await s.page.getByRole('tab', { name: 'Layers' }).click()
  assert.ok(await s.page.getByRole('radio', { name: 'This scene' }).isChecked()); assert.equal(await s.page.getByRole('radio', { name: 'This part' }).count(), 0)
  const rows = s.page.locator('.layer-row'); await rows.nth(1).hover(); await rows.nth(1).getByRole('button', { name: /^Lock/ }).click()
  await until(() => Object.values(s.project(id).scenes[0].marks).some((m: any) => m.locked), 'the lock')
  await rows.nth(0).locator('.layer-name').click()
  await until(() => s.page.getByRole('radio', { name: 'This part' }).isChecked(), 'the form to be about the part')
  const n = prompts().length; await direct('Twice as bold'); await until(() => prompts().length > n, 'the request', 15000); await settled(s.page)
  const p = prompts().at(-1)!; assert.match(p, /element id [a-z0-9-]+/); assert.match(p, /Change only that element/); assert.match(p, /have locked these elements/)
})
test('a question from Claude waits for an answer, and the film stays open meanwhile', async () => {
  await s.page.getByRole('radio', { name: 'This scene' }).click(); await direct('Which square should move?')
  await s.page.getByRole('alertdialog').waitFor({ timeout: 15000 }); assert.match(await s.page.getByRole('alertdialog').innerText(), /Which square do you mean/)
  await view(s.page, 'Director'); await scene(3); assert.equal(await s.page.locator('.ps-scene[data-on]').getAttribute('data-scene'), 'scene-003')
  const n = prompts().length; await s.page.getByRole('button', { name: 'The yellow one' }).click(); await until(() => prompts().length > n, 'the answer to be sent', 15000); await settled(s.page)
  assert.match(prompts().at(-1)!, /The answer: The yellow one/); assert.equal(s.project(id).gen.ask, null); await said('Which square', /Done/)
})
test('a drawing that does not work never replaces the good one, and can be tried again', async () => {
  await scene(3); const before = revs()
  await say('and said: Break it'); await s.page.locator('.doing').getByRole('button', { name: 'Details' }).click(); await until(async () => /Claude/.test(await s.page.locator('.log pre').innerText()), 'the technical log')
  await s.page.getByRole('dialog', { name: 'What is going on' }).getByRole('button', { name: 'Close' }).click()
  await said('Break it', /The new drawing did not work, so it was not used\.[\s\S]*Did not work/, 30000); await settled(s.page)
  assert.deepEqual(revs(), before); await until(() => s.project(id).scenes[2].state === 'ready', 'the scene to be ready again')
  const n = prompts().length; await note('Break it').getByRole('button', { name: 'Try again' }).click(); await until(() => prompts().length > n, 'the second try', 15000); assert.match(prompts()[n], /selected scene-003[\s\S]*Break it/)
  await said('Break it', /Did not work/, 30000); await settled(s.page); assert.deepEqual(revs(), before)
  await note('Break it').getByRole('button', { name: 'Delete' }).click(); await until(async () => !(await note('Break it').count()), 'the note to be put away')
})
test('pictures and notes can be attached, and only files of those kinds', async () => {
  const pic = path.join(s.home, 'ref.png'); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=red:s=80x80', '-frames:v', '1', pic])
  const choose = (f: string) => s.choose(f)
  await view(s.page, 'Studio'); await choose(pic); await s.page.getByRole('button', { name: 'Attach pictures or notes' }).click(); await s.page.locator('.su-ask .note-file img').waitFor()
  const n = prompts().length; await direct('and said: like this picture'); await until(() => prompts().length > n, 'the request', 15000); assert.match(prompts().at(-1)!, /They attached: .*\.(png|jpg)/); await settled(s.page)
  assert.equal(await s.page.locator('.su-ask .note-file').count(), 0, 'the next one starts without it')
  const bad = path.join(s.home, 'run.sh'); fs.writeFileSync(bad, 'echo'); await choose(bad); await assert.rejects(call(s.page, 'project.attach', { id }))
  await assert.rejects(call(s.page, 'project.act', { id, action: { kind: 'direct', sceneId: null, text: 'read this', files: ['../../../etc/passwd'] } }))
})
test('nothing went wrong in the window', () => assert.deepEqual(s.errors.filter((e) => !/404/.test(e)), []))
