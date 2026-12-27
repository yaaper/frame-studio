// Before a film is made: the story is read, proposals are taken or not, and only then the script is locked.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { call, studio, until } from './helpers.ts'

type S = Awaited<ReturnType<typeof studio>>
const story = 'Scene 1: A yellow square stands at a door.\nNarrator: Hello and welcome. Nobody had opened it for years. As I said, it was a square.\nScene 2: It knocks.\nNarrator: It was at that point in time that it knocked.\nNarrator: So yeah, that\'s it.'
const press = (s: S, name: string) => s.page.getByRole('button', { name, exact: true }).click()
const script = (s: S) => s.page.getByRole('textbox', { name: 'The script' }).inputValue()
const open = async (s: S, text: string, more: () => Promise<unknown> = async () => {}) => { await press(s, 'New film'); await s.page.locator('.story').fill(text); await s.page.locator('.fold-btn').click(); await more(); await press(s, 'Research and check') }
const newest = async (s: S) => { const l = await call(s.page, 'projects.list'); return l.sort((a: any, b: any) => b.createdAt - a.createdAt)[0]?.id as string }
const log = (s: S, id: string): any[] => fs.readFileSync(s.file(id, 'logs/fake-calls.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))

test('a script is changed only where the person says so, then locked and made', async (t) => {
  const s = await studio()
  t.after(() => s.close())
  await open(s, story, () => s.page.getByRole('switch', { name: 'Narration' }).click().then(async () => { if (!(await s.page.evaluate(() => [...document.querySelectorAll<HTMLInputElement>('.switch input')].find((e) => /Narration/.test(e.closest('label')!.textContent!))!.checked))) await s.page.getByRole('switch', { name: 'Narration' }).click() }))
  await s.page.locator('.chk').waitFor()
  assert.equal(await script(s), story, 'nothing is changed by the check itself')
  assert.match(await s.page.locator('.chk-text').innerText(), /\d+ to \d+ s of speech, from a quick voice to a calm one, for a film of 30 s\. That leaves long silences/)
  // Words that are not in the script were sent back to Claude once, and only what fits is offered.
  await s.page.getByRole('button', { name: 'Cut it' }).nth(0).click()
  await until(async () => (await script(s)) === story.replace(' As I said, it was a square.', ''), 'the cut')
  await press(s, 'Take it back')
  await until(async () => (await script(s)) === story, 'the words to come back')
  await press(s, 'Use all 3 changes')
  await s.page.getByRole('radio', { name: /Nobody drew me/ }).click()
  const changed = 'Scene 1: A yellow square stands at a door.\nNarrator: Nobody drew me. Nobody had opened it for years.\nScene 2: It knocks.\nNarrator: It knocked.'
  await until(async () => (await script(s)) === changed, 'all changes')
  await s.page.getByRole('switch', { name: /Let the end run into the beginning/ }).click()
  const facts = await s.page.locator('.chk-facts').innerText()
  assert.match(facts, /Confirmed\s+Squares have four corners/, 'the web could be searched'); assert.match(facts, /Not checked\s+This one is the oldest/, 'without a page nothing is confirmed')
  await press(s, 'example.org')
  await assert.rejects(call(s.page, 'app.source', { url: 'file:///etc/passwd' }), /not a page/)
  // What somebody types is theirs. The proposals that are in it stay, and it all outlives the window.
  await s.page.getByRole('textbox', { name: 'The script' }).fill(`${changed}\nScene 3: Dark.`)
  await until(async () => (await s.page.locator('.chk-fixes .now').count()) === 3, 'the changes to be part of the text')
  await until(async () => /Scene 3: Dark/.test((await s.page.evaluate(() => localStorage.getItem('study'))) ?? ''), 'the check to be kept')
  await press(s, 'Back to the story'); await press(s, 'Go on with the check')
  assert.equal(await script(s), `${changed}\nScene 3: Dark.`)

  await press(s, 'Lock the script and create the film')
  await until(async () => !!(await newest(s)), 'the film')
  const id = await newest(s)
  await until(() => ['done', 'failed', 'plan'].includes(s.project(id).gen.stage), 'the end of the work', 60000)
  const p = s.project(id)
  assert.equal(p.gen.stage, 'done', 'a locked script does not wait as a plan')
  assert.equal(p.brief.story, `${changed}\nScene 3: Dark.`)
  assert.deepEqual(p.brief.locked, { searches: ['yellow square mystery', 'who knocked'], title: 'The Yellow Square Mystery', picture: 'An empty frame with one yellow square', loop: 'The knock at the end is the first sound of the film', facts: ['Squares have four corners: confirmed. An encyclopedia says so.', 'This one is the oldest: not checked. Claimed without a page.'] })
  assert.equal(p.publish.title, 'The Yellow Square Mystery')
  const said = log(s, id)
  assert.match(said[0].prompt, /FINISHED SCRIPT[\s\S]*CHECKED AND LOCKED[\s\S]*Frame 0 shows: An empty frame[\s\S]*without a seam: The knock[\s\S]*not checked[\s\S]*“yellow square mystery”/)
  assert.ok(said.every((x) => !x.args.join().includes('WebSearch')), 'the film itself is made without the web')
  assert.equal(await s.page.evaluate(() => localStorage.getItem('study')), null)
})
test('an idea becomes a script, the web can stay off, and a post holds the words people type', async (t) => {
  const s = await studio()
  t.after(() => s.close())
  await open(s, 'A yellow square finds out that somebody is outside its picture.', () => s.page.getByRole('switch', { name: 'Research on the web' }).click())
  await s.page.locator('.chk').waitFor()
  assert.match(await script(s), /^Scene 1: A yellow square stands in an empty frame\.\nNarrator: Hello and welcome\./)
  assert.equal(await s.page.locator('.chk-facts li[data-state=confirmed]').count(), 0); assert.match(await s.page.locator('.chk-found').innerText(), /Nothing was looked up/)
  await s.page.getByRole('radio', { name: /Claude writes it with the film/ }).click()
  await press(s, 'Lock the script and create the film')
  await until(async () => !!(await newest(s)), 'the film')
  const id = await newest(s)
  await until(() => s.project(id).gen.stage === 'done', 'the film to be done', 60000)
  assert.ok(log(s, id).some((x) => /cannot use this plan yet[\s\S]*somebody who types “yellow square mystery” does not find this film[\s\S]*“mystery”/.test(x.prompt)))
})
test('a check can be stopped, and a film can be made without one', async (t) => {
  const s = await studio()
  t.after(() => s.close())
  await open(s, 'This is a slow check of a yellow square.')
  await press(s, 'Stop')
  await until(async () => (await s.page.getByRole('button', { name: 'Stop', exact: true }).count()) === 0, 'the check to stop', 10000)
  assert.equal(await s.page.locator('.chk').count(), 0); assert.equal(await s.page.locator('.toast[data-tone=error]').count(), 0)
  await press(s, 'Create film')
  await until(async () => !!(await newest(s)), 'the film')
  assert.equal(s.project(await newest(s)).brief.locked, undefined)
})
