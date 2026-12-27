// How films did: typed in by hand, kept beside the settings, compared, and told to Claude before the next plan.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { allFilms, brief, call, plant, studio, until } from './helpers.ts'

type S = Awaited<ReturnType<typeof studio>>
const file = (s: S) => path.join(s.home, 'data/results.json')
const kept = (s: S): any[] => (fs.existsSync(file(s)) ? JSON.parse(fs.readFileSync(file(s), 'utf8')) : [])
const open = (s: S) => s.page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Results', exact: true }).click()
const add = (s: S, title: string, opening: string, stayed: number, more = {}) => call(s.page, 'results.save', { id: '', patch: { title, opening, seconds: 40, views: 5000, stayed, watched: 60, ...more } })

test('numbers are typed in, checked, and kept when the film is gone', async (t) => {
  const s = await studio((h) => plant(h, 'kinetic-type', [2, 2]))
  t.after(() => s.close())
  const id = 'demo-kinetic-type'
  await open(s)
  const field = (n: string, film = 'kinetic-type') => s.page.getByRole('textbox', { name: `${n}, ${film}` })
  const type = async (n: string, v: string, film?: string) => { await field(n, film).fill(v); await s.page.keyboard.press('Enter') }
  await field('Views').waitFor()
  assert.match(await s.page.locator('.res-told').innerText(), /Three films with 100 views or more/)
  await type('Views', '1.2K'); await type('Stayed', '71.5%'); await type('Shares', '1,204')
  await s.page.getByRole('combobox', { name: 'Opening, kinetic-type' }).selectOption('confession')
  await until(() => { const r = kept(s)[0]; return r?.views === 1200 && r.stayed === 71.5 && r.shares === 1204 && r.opening === 'confession' }, 'everything to be kept')
  assert.equal(kept(s)[0].id, id)
  await type('Stayed', '140')
  await s.page.locator('.toast', { hasText: 'between 0 and 100' }).waitFor()
  await until(async () => (await field('Stayed').inputValue()) === '71.5%', 'the old number to come back')
  await type('Shares', '')
  await until(() => kept(s)[0].shares === null, 'the number to be cleared')

  await s.page.getByRole('button', { name: 'Add a film made elsewhere' }).click()
  await s.page.getByRole('textbox', { name: 'Title' }).fill('Made by hand'); await s.page.getByRole('textbox', { name: 'First words' }).fill('It was me.')
  await s.page.getByRole('button', { name: 'Add it' }).click()
  await field('Views', 'Made by hand').waitFor()
  assert.deepEqual(kept(s).map((r) => [r.title, r.line, r.seconds]).at(-1), ['Made by hand', 'It was me.', 45])

  await call(s.page, 'projects.delete', { id })
  await allFilms(s.page); await open(s)
  await s.page.locator('tr', { hasText: 'kinetic-type' }).locator('small', { hasText: 'not in the app' }).waitFor()
  assert.equal(await field('Stayed').inputValue(), '71.5%')
  await s.page.getByRole('button', { name: 'Actions for Made by hand' }).click(); await s.page.getByRole('menuitem', { name: 'Remove' }).click(); await s.page.getByRole('button', { name: 'Remove it' }).click()
  await until(() => kept(s).length === 1, 'the row to go')

  // The numbers exist nowhere else, so a file that cannot be read stays as it is.
  fs.writeFileSync(file(s), '[{"id": 4}]')
  await assert.rejects(add(s, 'One more', 'confession', 80), /cannot be read/)
  assert.equal(fs.readFileSync(file(s), 'utf8'), '[{"id": 4}]')
})
test('what stands out is shown, and Claude hears it before it plans an idea', async (t) => {
  const s = await studio()
  t.after(() => s.close())
  const asked = async (story: string) => {
    const { id } = await call(s.page, 'projects.create', { ...brief, story })
    const log = s.file(id, 'logs/fake-calls.jsonl')
    await until(() => fs.existsSync(log), 'the first question', 30000)
    await until(() => ['done', 'failed'].includes(s.project(id).gen.stage), 'the film', 60000)
    return JSON.parse(fs.readFileSync(log, 'utf8').split('\n')[0]).prompt as string
  }
  await add(s, 'One', 'confession', 82, { line: 'I took it.' }); await add(s, 'Two', 'confession', 79)
  assert.doesNotMatch(await asked(brief.story), /HOW THEIR FILMS DID/, 'two films are nothing to compare')
  await add(s, 'Three', 'confession', 85)
  for (const [i, v] of [70, 66, 72].entries()) await add(s, `Other ${i}`, 'challenge', v)
  await open(s)
  await s.page.locator('.res-told li', { hasText: 'open on “confession” kept 13 more of every 100 viewers' }).waitFor()
  const told = await asked(`Another day. ${brief.story}`)
  assert.match(told, /HOW THEIR FILMS DID[\s\S]*“One”, 40 s: opens on confession\. First words: “I took it\.”\. 82% stayed[\s\S]*What stands out:\n- Films that open on “confession” kept 13 more[\s\S]*a hint and not a rule[\s\S]*THEIR TEXT IS AN IDEA/)
  const script = 'Scene 1: a yellow square stands in an empty frame.\nScene 2: it crosses the frame and says hello.'
  const own = await asked(script)
  assert.match(own, /FINISHED SCRIPT/); assert.doesNotMatch(own, /HOW THEIR FILMS DID/, 'a finished script is not questioned')
})
