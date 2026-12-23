// Changing where the films are kept never puts one at risk.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { call, openFilm, plant, studio, until } from './helpers.ts'

let s: Awaited<ReturnType<typeof studio>>
const other = fs.mkdtempSync('/dev/shm/reel-test-')
before(async () => { s = await studio((h) => { plant(h, 'kinetic-type', [2, 2]); plant(h, 'silhouette', [3]) }) })
after(async () => { await s.close(); fs.rmSync(other, { recursive: true, force: true }) })

const usual = () => path.join(s.home, 'videos/Projects')
const saved = () => JSON.parse(fs.readFileSync(path.join(s.home, 'data/settings.json'), 'utf8'))
const answer = (p: string) => s.app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] }) }, p)
const open = async (tab: string) => { await s.page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Settings' }).click(); await s.page.getByRole('navigation', { name: 'Settings' }).getByRole('button', { name: tab, exact: true }).click() }
/** Everything in a folder, with its size, to compare before and after. The page the app rebuilds on opening is left out. */
const inside = (dir: string): string[] => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && !/^film.*\.html$/.test(e.name)).map((e) => { const f = path.join(e.parentPath, e.name); return `${path.relative(dir, f)} ${fs.statSync(f).size}` }).sort()
const ids = (dir: string) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => !f.startsWith('.')).sort() : [])
const change = async (title: string, to: string) => { await answer(to); await open('Storage'); await s.page.getByRole('button', { name: `Change the folder: ${title}` }).click() }
const both = ['demo-kinetic-type', 'demo-silhouette']

test('moves the films on the same disk, and they still open and undo', async () => {
  await call(s.page, 'projects.open', { id: both[0] })
  await call(s.page, 'project.op', { id: both[0], op: { type: 'project.patch', patch: { normalize: false } } })
  await until(() => fs.existsSync(path.join(usual(), both[0], 'previews/scene-002/r1/11.jpg')), 'the stills', 20000); await s.page.waitForTimeout(300)
  const was = both.map((f) => inside(path.join(usual(), f)))
  const to = path.join(s.home, 'Films'); fs.mkdirSync(to)
  await change('Your films', to)
  await s.page.getByRole('dialog', { name: 'Bring your 2 films along?' }).getByRole('button', { name: 'Move my films' }).click()
  await until(() => saved().projectsDir === to, 'the move')
  await s.page.getByText('2 films moved').waitFor()
  assert.deepEqual(both.map((f) => inside(path.join(to, f))), was); assert.deepEqual(ids(usual()), [])
  await openFilm(s.page, 'kinetic-type')
  assert.ok((await call(s.page, 'projects.open', { id: both[0] })).canUndo)
  await s.page.getByRole('button', { name: 'Back to Projects' }).click()
})
test('among other files the films get a folder of their own on the other disk, and the originals go last', async () => {
  fs.writeFileSync(path.join(other, 'notes.txt'), 'mine')
  const from = path.join(s.home, 'Films'); const to = path.join(other, 'Frame Studio films')
  assert.notEqual(fs.statSync(other).dev, fs.statSync(from).dev, 'this test needs two disks')
  const was = both.map((f) => inside(path.join(from, f)))
  await change('Your films', other)
  const ask = s.page.getByRole('dialog', { name: 'Bring your 2 films along?' }); await ask.locator('.path', { hasText: to }).waitFor(); assert.equal(saved().projectsDir, from, 'nothing happens before the answer')
  await ask.getByRole('button', { name: 'Move my films' }).click()
  await until(() => saved().projectsDir === to, 'the move', 20000); await s.page.getByText('2 films moved').last().waitFor()
  assert.deepEqual(both.map((f) => inside(path.join(to, f))), was); assert.deepEqual(ids(from), []); assert.deepEqual(fs.readdirSync(to).sort(), both)
  assert.equal(fs.readFileSync(path.join(other, 'notes.txt'), 'utf8'), 'mine')
  assert.deepEqual((await call(s.page, 'projects.list')).map((p: any) => p.id).sort(), both)
})
test('a move that is stopped, or has no room, leaves every film where it was', async () => {
  const from = path.join(other, 'Frame Studio films'); const to = path.join(s.home, 'Later'); fs.mkdirSync(to)
  const big = path.join(from, both[1], 'assets/large.bin'); fs.writeFileSync(big, Buffer.alloc(60e6, 7))
  for (let k = 0; k < 300; k++) fs.writeFileSync(path.join(from, both[0], `assets/small-${k}.bin`), 'x'.repeat(2000))
  const was = both.map((f) => inside(path.join(from, f)))
  await answer(to); await call(s.page, 'storage.choose', { what: 'projectsDir' })
  const going = s.page.evaluate((dir) => (window as any).studio.call('storage.use', { what: 'projectsDir', dir, bring: true }).then(() => 'moved', (e: Error) => e.message), to)
  await until(() => fs.existsSync(path.join(to, '.arriving')), 'the copying to start')
  await assert.rejects(call(s.page, 'projects.rename', { id: both[0], name: 'x' }), /being moved/)
  await call(s.page, 'storage.stop')
  assert.match(await going, /Stopped.*still where they were/)
  assert.deepEqual(both.map((f) => inside(path.join(from, f))), was); assert.deepEqual(fs.readdirSync(to), []); assert.equal(saved().projectsDir, from)
  await s.app.evaluate(() => { const f = process.getBuiltinModule('node:fs').promises as any; f.kept = f.statfs; f.statfs = async () => ({ bavail: 50, bsize: 1e6 }) })
  await change('Your films', to)
  await s.page.getByText('There is not enough room there').waitFor(); assert.ok(await s.page.getByRole('button', { name: 'Move my films' }).isDisabled())
  await s.page.getByRole('button', { name: 'Cancel' }).click()
  await s.app.evaluate(() => { const f = process.getBuiltinModule('node:fs').promises as any; f.statfs = f.kept })
  assert.equal(saved().projectsDir, from)
})
test('can start fresh in another folder, and come back', async () => {
  const from = path.join(other, 'Frame Studio films'); const to = path.join(s.home, 'Later')
  await change('Your films', to); await s.page.getByRole('button', { name: 'Leave them there' }).click()
  await until(() => saved().projectsDir === to, 'the change'); assert.deepEqual(await call(s.page, 'projects.list'), []); assert.deepEqual(ids(from), both)
  await change('Your films', from); await until(() => saved().projectsDir === from, 'the change back')
  assert.equal((await call(s.page, 'projects.list')).length, 2)
})
test('refuses folders that would not work', async () => {
  const from = path.join(other, 'Frame Studio films')
  const locked = path.join(s.home, 'locked'); fs.mkdirSync(locked); fs.chmodSync(locked, 0o555)
  for (const [dir, why] of [[path.join(from, both[0]), /one film/], [path.join(from, both[0], 'assets'), /inside your films folder/], [locked, /not allowed to write/], [path.join(s.home, 'data'), /belongs to the app/]] as const) { await answer(dir); await assert.rejects(call(s.page, 'storage.choose', { what: 'projectsDir' }), why) }
  await assert.rejects(call(s.page, 'storage.use', { what: 'exportDir', dir: '/etc', bring: false }), /Choose the folder again/)
  for (const patch of [{ projectsDir: '/etc' }, { exportDir: '/etc' }, { claudePath: '/bin/sh' }, { film: { seconds: 99999 } }]) await assert.rejects(call(s.page, 'settings.set', patch))
  assert.equal(saved().projectsDir, from)
})
test('says so when the drive with the films is not connected, and finds them again', async () => {
  const from = path.join(other, 'Frame Studio films'); const away = path.join(other, 'unplugged')
  fs.renameSync(from, away)
  await s.page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Projects' }).click()
  await s.page.getByRole('heading', { name: 'Your films folder is not there' }).waitFor()
  await assert.rejects(call(s.page, 'projects.create', { story: 'A yellow square crosses an empty frame.', style: 'kinetic-type', seconds: 9 }), /folder is not there/)
  assert.ok(!fs.existsSync(from), 'nothing is made in its place')
  fs.renameSync(away, from)
  await s.page.getByRole('button', { name: 'Look again' }).click(); await s.page.locator('.card-hit').nth(1).waitFor()
})
test('nothing went wrong in the window', () => assert.deepEqual(s.errors.filter((e) => !/404/.test(e)), []))
