// Settings: every choice is kept and does what it says.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { call, openFilm, plant, studio, until } from './helpers.ts'

let s: Awaited<ReturnType<typeof studio>>
before(async () => { s = await studio((h) => { plant(h, 'kinetic-type', [2, 2]); plant(h, 'silhouette', [3]) }) })
after(async () => { await s.close(); })

const saved = () => JSON.parse(fs.readFileSync(path.join(s.home, 'data/settings.json'), 'utf8'))
const answer = (p: string) => s.choose(p)
const open = async (tab: string) => { await s.page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Settings' }).click(); await s.page.getByRole('navigation', { name: 'Settings' }).getByRole('button', { name: tab, exact: true }).click() }
const ids = (dir: string) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => !f.startsWith('.')).sort() : [])
const change = async (title: string, to: string) => { await answer(to); await open('Storage'); await s.page.getByRole('button', { name: `Change the folder: ${title}` }).click() }

test('new films start with the chosen settings', async () => {
  await open('New films')
  await s.page.getByRole('combobox', { name: 'Look' }).selectOption('silhouette')
  await s.page.getByRole('combobox', { name: 'Shape' }).selectOption('16:9')
  await s.page.getByRole('radio', { name: 'Quick' }).click()
  await s.page.getByRole('combobox', { name: 'Music' }).selectOption('off')
  const length = s.page.getByRole('textbox', { name: 'Seconds' }); await length.fill('42'); await length.press('Enter')
  const words = s.page.getByRole('textbox', { name: 'Language on screen' }); await words.fill('Tamil'); await words.press('Enter')
  await s.page.getByRole('switch', { name: 'Sound effects' }).click()
  await until(() => saved().film?.sfx === false, 'the settings to be saved')
  assert.deepEqual(saved().film, { style: 'silhouette', aspect: '16:9', seconds: 42, pacing: 'quick', captions: 'auto', language: 'Tamil', music: 'off', sfx: false, pictures: false })
  await s.page.getByRole('button', { name: 'New film', exact: true }).click()
  assert.equal(await s.page.getByRole('combobox', { name: 'Shape' }).inputValue(), '16:9')
  assert.equal(await s.page.getByRole('textbox', { name: 'Language on screen' }).inputValue(), 'Tamil')
  assert.equal(await s.page.getByRole('textbox', { name: 'Seconds' }).inputValue(), '42')
  assert.ok(await s.page.getByRole('radio', { name: 'Silhouette' }).isChecked())
  assert.ok(!(await s.page.getByRole('switch', { name: 'Sound effects' }).isChecked()))
})
test('the programs for the voice and for pictures are kept, one under the other', async () => {
  await open('Voice and pictures')
  const field = s.page.getByRole('textbox', { name: 'Picture command' })
  await field.fill('draw {out} {from}'); await field.press('Enter')
  await until(() => saved().pictureCommand === 'draw {out} {from}', 'the picture command to be saved')
  const [a, b] = await s.page.evaluate(() => ['Voice', 'Reference pictures'].map((n) => { const r = document.querySelector(`section[aria-label="${n}"]`)!.getBoundingClientRect(); return [r.x, r.y, r.width] }))
  assert.ok(a[0] === b[0] && a[2] === b[2] && b[1] > a[1], `${a} / ${b}`)
  await field.fill(''); await field.press('Enter')
  await until(() => saved().pictureCommand === '', 'the picture command to be cleared')
})
test('exports and films open the way Settings says', async () => {
  await open('Export')
  await s.page.getByRole('radio', { name: '720p' }).click(); await s.page.getByRole('radio', { name: 'Quick draft' }).click()
  await s.page.getByRole('combobox', { name: 'Frames a second' }).selectOption('24')
  await open('Workspace')
  await s.page.getByRole('radio', { name: 'Editor' }).click(); await s.page.getByRole('radio', { name: 'Less' }).click()
  await until(() => saved().motion === 'less', 'the settings to be saved')
  assert.equal(await s.page.evaluate(() => document.documentElement.dataset.motion), 'less')
  await openFilm(s.page, 'kinetic-type')
  await s.page.locator('.editor').waitFor()
  await s.page.getByRole('button', { name: 'Export' }).click()
  assert.ok(await s.page.getByRole('radio', { name: '720p' }).isChecked()); assert.ok(await s.page.getByRole('radio', { name: 'Quick draft' }).isChecked())
  assert.equal(await s.page.getByRole('combobox', { name: 'Frames a second' }).inputValue(), '24')
  await s.page.keyboard.press('Escape')
  await s.page.getByRole('button', { name: 'Back to Projects' }).click()
  await open('Workspace'); await s.page.getByRole('radio', { name: 'Storyboard' }).click(); await s.page.getByRole('radio', { name: 'Director' }).click()
  await until(() => saved().openIn === 'director', 'the settings to be saved')
  await openFilm(s.page, 'silhouette').catch(() => {}); await s.page.locator('.desk').waitFor()
  await s.page.getByRole('button', { name: 'Back to Projects' }).click()
})
test('exported videos go to the chosen folder', async () => {
  const to = path.join(s.home, 'My videos'); fs.mkdirSync(to); fs.writeFileSync(path.join(to, 'holiday.mp4'), 'x')
  await change('Exported videos', to)
  await until(() => saved().exportDir === to, 'the folder to change')
  await s.page.locator('.folder code', { hasText: 'My videos' }).waitFor()
  await call(s.page, 'export.start', { id: 'demo-kinetic-type', options: { height: 720, fps: 24, quality: 'draft', shape: 'film', sound: true, dir: to, name: 'first' } })
  await until(() => fs.existsSync(path.join(to, 'first.mp4')), 'the video', 45000)
  await s.page.waitForFunction(() => (window as any).ex?.stage === 'done')
  assert.deepEqual(ids(to), ['first.mp4', 'holiday.mp4'])
})
test('reset keeps folders and films', async () => {
  const from = saved().projectsDir
  await open('Help'); await s.page.getByRole('button', { name: 'Reset settings' }).click(); await s.page.getByRole('dialog').getByRole('button', { name: 'Reset settings' }).click()
  await until(() => saved().film.aspect === '9:16', 'the reset')
  assert.equal(saved().projectsDir, from); assert.equal(saved().motion, 'system'); assert.match(saved().claudePath, /fake-claude/); assert.equal((await call(s.page, 'projects.list')).length, 2)
})
test('nothing went wrong in the window', () => assert.deepEqual(s.errors.filter((e) => !/404/.test(e)), []))
