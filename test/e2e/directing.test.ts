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
const say = async (text: string) => { await s.page.getByRole('textbox', { name: 'Your direction' }).fill(text); await s.page.keyboard.press('Enter') }

test('a direction goes to the selected scene, and what Claude does to others is not taken in', async () => {
  await s.page.locator('.nav button').nth(1).click()
  assert.ok(await s.page.getByRole('radio', { name: 'Selected scene' }).isChecked())
  await say('Reach too far and make it red')
  await s.page.locator('.say-line[data-tone=work]').waitFor()
  await until(() => revs()[1] === 2, 'the new version', 20000); await settled(s.page)
  assert.deepEqual(revs(), [1, 2, 1]); assert.match(prompts()[0], /selected scene-002/)
  assert.ok(s.project(id).scenes.every((x: any) => x.state === 'ready' || x.state === 'review'), 'nothing is left looking busy')
})
test('says what was done, and one press goes back to the drawing from before', async () => {
  await s.page.locator('.say-line[data-tone=done]').waitFor()
  await s.page.getByRole('button', { name: 'Go back to the earlier version' }).click(); await until(() => revs()[1] === 1, 'the earlier drawing')
  assert.equal((await call(s.page, 'project.versions', { id, sceneId: 'scene-002' })).length, 2, 'the newer one is kept too')
})
test('the whole film can be meant instead', async () => {
  await s.page.getByRole('radio', { name: 'Entire film' }).click(); await say('and said: calmer everywhere'); await until(() => prompts().length === 2, 'the request', 15000); await settled(s.page)
  assert.match(prompts()[1], /About the whole film/)
})
test('one selected part can be meant, and locked parts are left out of it', async () => {
  await view(s.page, 'Editor'); await s.page.locator('.scene-clip').first().click(); await s.page.getByRole('tab', { name: 'Layers' }).click()
  const rows = s.page.locator('.layer-row'); await rows.nth(1).hover(); await rows.nth(1).getByRole('button', { name: /^Lock/ }).click()
  await until(() => Object.values(s.project(id).scenes[0].marks).some((m: any) => m.locked), 'the lock')
  await rows.nth(0).locator('.layer-name').click(); await s.page.getByRole('button', { name: 'Direct this layer' }).click()
  assert.ok(await s.page.getByRole('radio', { name: 'Selected layer' }).isChecked())
  const n = prompts().length; await say('Twice as bold'); await until(() => prompts().length > n, 'the request', 15000); await settled(s.page)
  const p = prompts().at(-1)!; assert.match(p, /element id [a-z0-9-]+/); assert.match(p, /Change only that element/); assert.match(p, /have locked these elements/)
})
test('a question from Claude waits for an answer, and the film stays open meanwhile', async () => {
  await s.page.getByRole('radio', { name: 'Selected scene' }).click(); await say('Which square should move?')
  await s.page.getByRole('alertdialog').waitFor({ timeout: 15000 }); assert.match(await s.page.getByRole('alertdialog').innerText(), /Which square do you mean/)
  await view(s.page, 'Director'); await s.page.locator('.nav button').nth(2).click(); assert.match(await s.page.locator('.scene-line').innerText(), /Scene 03/)
  const n = prompts().length; await s.page.getByRole('button', { name: 'The yellow one' }).click(); await until(() => prompts().length > n, 'the answer to be sent', 15000); await settled(s.page)
  assert.match(prompts().at(-1)!, /The answer: The yellow one/); assert.equal(s.project(id).gen.ask, null)
})
test('a drawing that does not work never replaces the good one, and can be tried again', async () => {
  await s.page.locator('.nav button').nth(2).click(); await s.page.getByRole('radio', { name: 'Selected scene' }).click(); const before = revs()
  await say('and said: Break it'); await s.page.locator('.say-line[data-tone=bad]').waitFor({ timeout: 30000 }); await settled(s.page)
  assert.deepEqual(revs(), before); await until(() => s.project(id).scenes[2].state === 'ready', 'the scene to be ready again'); assert.ok(await s.page.getByRole('button', { name: 'Try again' }).isVisible())
  await s.page.locator('.say-line').getByRole('button', { name: 'Details' }).click(); await s.page.locator('.log pre').waitFor(); await s.page.getByRole('button', { name: 'Put this away' }).click()
})
test('pictures and notes can be attached, and only files of those kinds', async () => {
  const pic = path.join(s.home, 'ref.png'); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=red:s=80x80', '-frames:v', '1', pic])
  const choose = (f: string) => s.app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] }) }, f)
  await choose(pic); await s.page.getByRole('button', { name: 'Attach pictures or notes' }).click(); await s.page.locator('.files li').waitFor()
  const n = prompts().length; await say('and said: like this picture'); await until(() => prompts().length > n, 'the request', 15000); assert.match(prompts().at(-1)!, /They attached: .*\.(png|jpg)/); await settled(s.page)
  const bad = path.join(s.home, 'run.sh'); fs.writeFileSync(bad, 'echo'); await choose(bad); await assert.rejects(call(s.page, 'project.attach', { id }))
  await assert.rejects(call(s.page, 'project.act', { id, action: { kind: 'direct', sceneId: null, text: 'read this', files: ['../../../etc/passwd'] } }))
})
test('nothing went wrong in the window', () => assert.deepEqual(s.errors.filter((e) => !/404/.test(e)), []))
