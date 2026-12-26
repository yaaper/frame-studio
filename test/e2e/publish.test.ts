import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { brief, call, openFilm, plant, settled, studio, until } from './helpers.ts'

/** What Claude was asked, without the steps for music and sounds, which have a test of their own. */
const prompts = (f: string): string[] => fs.readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l).prompt).filter((x: string) => !/THIS STEP: the (music|sounds)/.test(x))
const make = async (s: Awaited<ReturnType<typeof studio>>, more = {}) => {
  const { id } = await call(s.page, 'projects.create', { ...brief, ...more })
  await s.page.evaluate(() => { (window as any).live = null })
  await call(s.page, 'projects.open', { id })
  await until(async () => { const g = s.project(id).gen.stage; return g === 'done' || g === 'failed' }, 'the film', 60000)
  await call(s.page, 'projects.open', { id }).then(() => until(async () => !(await call(s.page, 'projects.open', { id })).busy, 'the end of the work', 10000))
  return s.project(id)
}
test('a film built like an earlier one goes back to Claude, and one that stays so is made with a note', async (t) => {
  const s = await studio()
  t.after(() => s.close())
  const a = await make(s)
  assert.equal(a.gen.stage, 'done')
  assert.deepEqual(a.direction.arc, { kind: 'reversal', ending: 'answer' })
  assert.deepEqual(a.publish, { title: 'A square went for a walk', description: 'A yellow square crosses an empty frame.', tags: ['square', 'shortfilm', 'yellow'], question: 'Where would you have gone?' })
  const first = prompts(s.file(a.id, 'logs/fake-calls.jsonl'))
  assert.doesNotMatch(first[0], /THEIR RECENT FILMS/)
  assert.match(first[1], /Now draw the film/, 'a first film has nothing to be compared with')

  const b = await make(s)
  const said = prompts(s.file(b.id, 'logs/fake-calls.jsonl'))
  assert.match(said[0], /THEIR RECENT FILMS[\s\S]*“Test film”: opens on contradiction, story reversal, ending answer\. First words: “This is what the voice says”/)
  assert.match(said[1], /cannot use this plan yet[\s\S]*built like “Test film”[\s\S]*Begin with other words[\s\S]*ends like “Test film”/)
  assert.match(said[2], /Now draw the film/)
  assert.equal(b.name, 'Yellow, on foot')
  assert.ok(!b.notes.some((n: any) => /close to one you already made/.test(n.text)))

  const c = await make(s, { story: `A stubborn film. ${brief.story}` })
  assert.equal(c.gen.stage, 'done', 'being alike never stops a film')
  assert.equal(c.scenes.filter((x: any) => x.rev === 1).length, 3)
  assert.equal(prompts(s.file(c.id, 'logs/fake-calls.jsonl')).filter((p) => /cannot use this plan yet/.test(p)).length, 2)
  assert.ok(c.notes.some((n: any) => /close to one you already made: its title is built like “Test film”/.test(n.text)), JSON.stringify(c.notes))
})
test('a plan without words for the post is asked for them', async (t) => {
  const s = await studio(undefined, { fake: 'no-post' })
  t.after(() => s.close())
  const p = await make(s)
  assert.equal(p.gen.stage, 'done')
  assert.equal(p.publish.title, 'A square went for a walk')
  assert.match(prompts(s.file(p.id, 'logs/fake-calls.jsonl'))[1], /publish\.json is missing/)
})
test('an export brings its cover and words, and they follow every change', async (t) => {
  const s = await studio((h) => plant(h, 'kinetic-type', [2, 2]))
  t.after(() => s.close())
  const id = 'demo-kinetic-type'
  const { exportDir: dir } = await call(s.page, 'settings.get')
  fs.mkdirSync(dir, { recursive: true })
  // A file with the same name that is not ours stays as it is.
  fs.writeFileSync(path.join(dir, 'kinetic-type.txt'), 'mine')
  await openFilm(s.page, 'kinetic-type')
  await s.page.getByRole('button', { name: 'Export', exact: true }).click()
  // The cover and the words can be worked on before there is a video. Nothing is saved for them in the folder yet.
  await s.page.locator('.kit').getByRole('button', { name: 'Let Claude write the words' }).waitFor(); assert.ok(await s.page.getByRole('radio', { name: 'Scene 1, first frame' }).isChecked()); assert.deepEqual(fs.readdirSync(dir), ['kinetic-type.txt'])
  await s.page.getByRole('radio', { name: '720p' }).click(); await s.page.getByRole('radio', { name: 'Quick draft' }).click()
  await s.page.getByRole('button', { name: 'Export the film' }).click()
  await s.page.locator('.ex-run[data-stage=done]').waitFor({ timeout: 60000 })
  const has = (n: string) => fs.existsSync(path.join(dir, n))
  const read = () => fs.readFileSync(path.join(dir, 'kinetic-type 2.txt'), 'utf8')
  assert.ok(has('kinetic-type 2.mp4') && has('kinetic-type 2 cover.jpg'), fs.readdirSync(dir).join())
  assert.equal(fs.readFileSync(path.join(dir, 'kinetic-type.txt'), 'utf8'), 'mine')
  assert.ok(!has('kinetic-type 2.txt'), 'no words yet')
  const px = (args: string[]) => execFileSync('ffmpeg', ['-v', 'error', ...args, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'])
  const cover = () => px(['-i', path.join(dir, 'kinetic-type 2 cover.jpg'), '-vf', 'format=rgb24,scale=90:160'])
  const frame = (n: number) => px(['-i', path.join(dir, 'kinetic-type 2.mp4'), '-vf', `select='eq(n,${n})',scale=in_color_matrix=bt709:in_range=tv,format=rgb24,scale=90:160`])
  const gap = (a: Buffer, b: Buffer) => a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length
  assert.ok(gap(cover(), frame(0)) < 2, `the first frame differs by ${gap(cover(), frame(0)).toFixed(2)}`)

  await s.page.getByRole('button', { name: 'Let Claude write the words' }).click()
  await until(() => s.project(id).publish?.title === 'The square that left', 'the words', 20000)
  await until(() => has('kinetic-type 2.txt') && /TITLE\nThe square that left/.test(read()), 'the words on disk')
  assert.deepEqual(s.project(id).scenes.map((x: any) => x.rev), [1, 1], 'no scene was touched')
  assert.equal(s.project(id).gen.stage, 'done')

  const title = s.page.getByRole('textbox', { name: 'Title' })
  await title.fill('My own title'); await s.page.keyboard.press('Enter')
  await until(() => /TITLE\nMy own title/.test(read()), 'my title on disk')
  await s.page.getByRole('textbox', { name: 'Tags' }).fill('#sea sea, storm #night a b c'); await s.page.keyboard.press('Enter')
  await until(() => /#sea #storm #night #a #b\n/.test(read()), 'my tags on disk')
  await s.page.getByRole('radio', { name: 'Scene 2' }).click()
  await until(() => s.project(id).publish.cover?.sceneId === 'scene-002', 'the cover')
  const { fps } = s.project(id)
  const n = Math.round(2 * fps) + Math.floor((6.5 / 12) * Math.round(2 * fps))
  await until(() => { try { return gap(cover(), frame(n)) < 2 } catch { return false } }, 'the new cover on disk')
  await s.page.getByRole('button', { name: 'Copy the title' }).click()
  await until(async () => /Copied/.test(await s.page.evaluate(() => document.querySelector('.kit')?.textContent ?? '')), 'the copy')

  // Text that is still being typed is kept when the page is left, and the last export can be opened again.
  await s.page.getByRole('textbox', { name: 'First comment' }).fill('Did you see it?')
  await s.page.getByRole('button', { name: 'Back to the film' }).click(); await s.page.locator('.ps').waitFor()
  await until(() => /FIRST COMMENT\nDid you see it\?/.test(read()), 'the comment on disk')
  await s.page.getByRole('button', { name: 'Export', exact: true }).click()
  await s.page.getByRole('button', { name: 'Last export' }).click()
  await s.page.locator('.ex-run[data-stage=done]').waitFor(); assert.match(await s.page.locator('.ex-run').innerText(), /kinetic-type 2\.mp4/)
  assert.equal(await s.page.getByRole('textbox', { name: 'Title' }).inputValue(), 'My own title')
  // A cover is written beside its place and moved there when it is whole. After that nothing else is left in the folder.
  await until(() => !fs.readdirSync(dir).some((f) => f.includes('.part')), 'the cover to be written')
  assert.deepEqual(fs.readdirSync(dir).sort(), ['kinetic-type 2 cover.jpg', 'kinetic-type 2.mp4', 'kinetic-type 2.txt', 'kinetic-type.txt'])
})
