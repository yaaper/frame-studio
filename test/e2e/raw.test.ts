// Raw material lies with its film, moves with it, and goes only when a person says so.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { call, plant, studio, until } from './helpers.ts'

let s: Awaited<ReturnType<typeof studio>>
const other = fs.mkdtempSync('/dev/shm/reel-test-')
const film = 'demo-kinetic-type'; const shared = 'a-series'
const put = (f: string, bytes: number) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.alloc(bytes, 7)) }
before(async () => {
  s = await studio((h) => {
    plant(h, 'kinetic-type', [2, 2]); plant(h, 'silhouette', [3])
    const at = path.join(h, 'videos/Projects')
    put(path.join(at, film, 'raw/voice/take.wav'), 3e6)
    // Named like something the app would sweep away.
    put(path.join(at, film, 'raw/logs/day.jsonl'), 1000)
    put(path.join(at, shared, 'raw/drawings/ship.png'), 5e6)
    put(path.join(h, 'finished/video.mp4'), 2000)
    fs.symlinkSync(path.join(h, 'finished'), path.join(at, shared, 'raw/exports'))
  })
})
after(async () => { await s.close(); fs.rmSync(other, { recursive: true, force: true }) })
const at = (...p: string[]) => path.join(s.home, 'videos/Projects', ...p)

test('raw material is counted apart from films, is no film, and is no temporary file', async () => {
  assert.deepEqual((await call(s.page, 'storage.raw')).map((r: any) => [r.id, r.name, r.film, r.bytes]), [[shared, 'A series', false, 5e6], [film, 'kinetic-type', true, 3001000]])
  assert.equal((await call(s.page, 'storage.usage')).raw, 8001000)
  assert.equal((await call(s.page, 'projects.list')).length, 2)
  await call(s.page, 'storage.clean')
  assert.ok(fs.existsSync(at(film, 'raw/logs/day.jsonl')))
})
test('it comes along to another disk, links included', async () => {
  s.choose(other)
  const o = await call(s.page, 'storage.choose', { what: 'projectsDir' })
  assert.equal(o.moving, 2)
  const r = await call(s.page, 'storage.use', { what: 'projectsDir', dir: o.dir, bring: true })
  assert.equal(r.moved, 2)
  assert.equal(fs.statSync(path.join(o.dir, shared, 'raw/drawings/ship.png')).size, 5e6)
  assert.equal(fs.readlinkSync(path.join(o.dir, shared, 'raw/exports')), path.join(s.home, 'finished'))
  assert.ok(!fs.existsSync(at(shared)))
  await call(s.page, 'storage.choose', { what: 'projectsDir', usual: true })
  await call(s.page, 'storage.use', { what: 'projectsDir', dir: at().replace(/\/$/, ''), bring: true })
  assert.ok(fs.existsSync(at(film, 'raw/voice/take.wav')))
})
test('it is deleted only after a warning, only where chosen, and the films and finished videos stay', async () => {
  const saved = s.project(film)
  await s.page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Settings' }).click()
  await s.page.getByRole('navigation', { name: 'Settings' }).getByRole('button', { name: 'Storage', exact: true }).click()
  await s.page.getByRole('button', { name: 'Clear up to 8 MB…' }).click()
  const ask = s.page.getByRole('dialog', { name: 'Clear raw material' })
  await s.page.getByText('This cannot be undone').waitFor()
  assert.ok(await ask.getByRole('button', { name: 'Delete for good' }).isDisabled(), 'nothing is chosen beforehand')
  if (process.env.SHOOT) await s.shoot(process.env.SHOOT)
  await ask.locator('.raw-list input').nth(0).click()
  await ask.getByRole('button', { name: 'Delete 5 MB for good' }).click()
  await until(() => !fs.existsSync(at(shared)), 'the shared material to go')
  assert.ok(fs.existsSync(path.join(s.home, 'finished/video.mp4')), 'a link is removed, not what it points to')
  assert.ok(fs.existsSync(at(film, 'raw/voice/take.wav')), 'what was not chosen stays')
  assert.deepEqual(await call(s.page, 'storage.clearRaw', { ids: [film] }), { freed: 3001000 })
  assert.ok(!fs.existsSync(at(film, 'raw')))
  assert.deepEqual(s.project(film), saved)
  assert.deepEqual(await call(s.page, 'storage.raw'), [])
  await assert.rejects(call(s.page, 'storage.clearRaw', { ids: ['no-such-film'] }), /no longer there/)
  await assert.rejects(call(s.page, 'storage.clearRaw', { ids: ['../data'] }))
})
test('nothing went wrong in the window', () => assert.deepEqual(s.errors.filter((e) => !/404/.test(e)), []))
