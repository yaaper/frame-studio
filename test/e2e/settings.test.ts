// Settings: every choice is kept and does what it says.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { launch } from '../app.ts'
import { allFilms, call, openFilm, plant, studio, until } from './helpers.ts'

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
  assert.ok(await s.page.getByRole('radio', { name: 'Wide' }).isChecked())
  assert.equal(await s.page.getByRole('textbox', { name: 'Seconds' }).inputValue(), '42')
  assert.ok(await s.page.getByRole('radio', { name: 'Silhouette' }).isChecked())
  await s.page.getByRole('button', { name: 'More settings' }).click()
  assert.equal(await s.page.getByRole('textbox', { name: 'Language on screen' }).inputValue(), 'Tamil')
  assert.ok(await s.page.getByRole('radio', { name: 'Quick' }).isChecked()); assert.equal(await s.page.getByRole('combobox', { name: 'Music' }).inputValue(), 'off')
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
  await s.page.getByRole('radio', { name: 'Studio' }).click(); await s.page.getByRole('radio', { name: 'Dark', exact: true }).click(); await s.page.getByRole('radio', { name: 'Less' }).click()
  await until(() => saved().motion === 'less', 'the settings to be saved')
  await until(async () => (await s.page.evaluate(() => document.documentElement.dataset.motion)) === 'less', 'less movement in the window')
  await openFilm(s.page, 'kinetic-type')
  await s.page.locator('.studio').waitFor(); assert.equal(await s.page.evaluate(() => document.documentElement.dataset.tone), 'dark')
  await s.page.getByRole('button', { name: 'Export', exact: true }).click()
  assert.ok(await s.page.getByRole('radio', { name: '720p' }).isChecked()); assert.ok(await s.page.getByRole('radio', { name: 'Quick draft' }).isChecked())
  assert.equal(await s.page.getByRole('combobox', { name: 'Frames a second' }).inputValue(), '24')
  await s.page.keyboard.press('Escape'); await s.page.locator('.studio').waitFor()
  await allFilms(s.page)
  await open('Workspace'); await s.page.getByRole('combobox', { name: 'Way of directing' }).selectOption('script'); await s.page.getByRole('radio', { name: 'Director' }).click()
  await until(() => saved().openIn === 'director', 'the settings to be saved'); assert.equal(saved().mode, 'script')
  await openFilm(s.page, 'silhouette'); await s.page.locator('.ms').waitFor(); assert.ok(await s.page.getByRole('radio', { name: 'Marked Script' }).isChecked())
  await allFilms(s.page)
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
test('the next start draws the title bar the way Settings says, and still reads what an older version saved', async () => {
  const own = () => s.page.getByRole('button', { name: 'Close the window' }).count(); assert.equal(await own(), 1)
  await open('Workspace'); await s.page.getByRole('radio', { name: 'From my computer' }).click(); await until(() => saved().frame === 'system', 'the title bar to be saved'); assert.equal(await own(), 1, 'not before the next start')
  await s.app.close()
  // The Studio had another name, and Director had layouts.
  fs.writeFileSync(path.join(s.home, 'data/settings.json'), JSON.stringify({ ...saved(), openIn: 'editor', layout: 'storyboard' }))
  const next = await launch(s.home)
  try {
    await next.page.locator('.card-hit').nth(1).waitFor(); assert.equal(await next.page.getByRole('button', { name: 'Close the window' }).count(), 0)
    const now = await call(next.page, 'settings.get'); assert.equal(now.openIn, 'studio'); assert.equal(now.exportDir, saved().exportDir, 'nothing else is lost'); assert.ok(!('layout' in now))
  } finally { await next.app.close() }
})
test('nothing went wrong in the window', () => assert.deepEqual(s.errors.filter((e) => !/404/.test(e)), []))
