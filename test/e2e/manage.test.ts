import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { launch } from '../app.ts'
import { brief, call, openFilm, plant, settled, studio, until } from './helpers.ts'

let s: Awaited<ReturnType<typeof studio>>
const id = 'demo-ink-line'
before(async () => { s = await studio((h) => { plant(h, 'ink-line', [3, 3]); plant(h, 'kinetic-type', [3]) }); await openFilm(s.page, 'ink-line') })
after(() => s.close())
const choose = (f: string[]) => s.app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: p }) }, f)
const names = async () => (await call(s.page, 'projects.list')).map((p: any) => p.name).sort()

test('imports recordings in common formats, and explains a file it cannot use', async () => {
  const f = (n: string) => path.join(s.home, n)
  for (const [n, codec] of [['a voice.wav', 'pcm_s16le'], ['song.mp3', 'libmp3lame'], ['tone.m4a', 'aac'], ['bell.ogg', 'libvorbis']]) execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=440:d=2', '-c:a', codec, f(n)])
  await choose(['a voice.wav', 'song.mp3', 'tone.m4a', 'bell.ogg'].map(f))
  assert.equal((await call(s.page, 'audio.import', { id, kind: 'narration', at: 0.5 })).added, 4)
  const a = s.project(id).audio
  assert.equal(a.length, 4)
  for (const c of a) { assert.ok(Math.abs(c.source - 2) < 0.1, `${c.name} ${c.source}`); assert.ok(fs.existsSync(s.file(id, c.file))) }
  const w = await call(s.page, 'audio.peaks', { id, file: a[0].file })
  assert.ok(w.peaks.some((p: number) => p > 0.05))
  fs.writeFileSync(f('fake.mp3'), 'this is not sound')
  await choose([f('fake.mp3')])
  await assert.rejects(call(s.page, 'audio.import', { id, kind: 'music', at: 0 }))
  assert.equal(s.project(id).audio.length, 4)
})
test('speaks with a local program, and says what is wrong without one', async () => {
  await assert.rejects(call(s.page, 'audio.speak', { id, text: 'Hello', at: 0 }), /No voice is set up/)
  const voice = path.join(s.home, 'voice.mjs')
  fs.writeFileSync(voice, `import fs from 'node:fs';import {execFileSync} from 'node:child_process';const t=fs.readFileSync(0,'utf8');fs.writeFileSync(${JSON.stringify(path.join(s.home, 'said'))},t);execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','sine=300:d=1.5',process.argv[2]])`)
  await call(s.page, 'settings.set', { voiceCommand: `"${process.execPath}" "${voice}" {out}` })
  const n = s.project(id).audio.length
  await call(s.page, 'audio.speak', { id, text: 'Hello; rm -rf $(x) "there"', at: 1 })
  assert.equal(s.project(id).audio.length, n + 1)
  assert.equal(fs.readFileSync(path.join(s.home, 'said'), 'utf8'), 'Hello; rm -rf $(x) "there"', 'words reach the program as words, never as a command')
})
test('keeps a scene in the library and uses it in another film', async () => {
  await call(s.page, 'library.saveScene', { id, sceneId: 'scene-001' })
  const item = (await call(s.page, 'library.list')).find((i: any) => i.kind === 'scene')
  await call(s.page, 'projects.open', { id: 'demo-kinetic-type' })
  await call(s.page, 'library.useScene', { id: 'demo-kinetic-type', item: item.id })
  await until(() => { const x = s.project('demo-kinetic-type').scenes; return x.length === 2 && x[1].rev === 1 }, 'the scene to join', 15000)
  // The planted scene moves for longer than its slot. The studio should notice, not hide it.
  assert.equal(s.project('demo-kinetic-type').scenes[1].state, 'review')
  assert.match(s.project('demo-kinetic-type').scenes[1].problems[0], /end is cut off/)
  await call(s.page, 'library.delete', { item: item.id })
  assert.ok(!(await call(s.page, 'library.list')).some((i: any) => i.kind === 'scene'))
})
test('goes back to an earlier version of a scene, and of the whole film', async () => {
  await call(s.page, 'projects.open', { id })
  await call(s.page, 'project.act', { id, action: { kind: 'direct', sceneId: 'scene-001', text: 'and said: slower' } })
  await until(() => s.project(id).scenes[0].rev === 2, 'a second version', 20000)
  await settled(s.page)
  assert.deepEqual((await call(s.page, 'project.versions', { id, sceneId: 'scene-001' })).map((v: any) => v.rev).sort(), [1, 2])
  await call(s.page, 'project.op', { id, op: { type: 'scene.rev', id: 'scene-001', rev: 1 } })
  assert.equal(s.project(id).scenes[0].rev, 1)
  await assert.rejects(call(s.page, 'project.op', { id, op: { type: 'scene.rev', id: 'scene-001', rev: 9 } }), /no longer/)
  await call(s.page, 'project.op', { id, op: { type: 'scene.delete', id: 'scene-002' } })
  const snap = (await call(s.page, 'project.snapshots', { id }))[0]
  assert.match(snap.label, /^Before “/)
  await call(s.page, 'project.restore', { id, file: snap.file })
  assert.equal(s.project(id).scenes.length, 2)
  await call(s.page, 'project.undo', { id })
  assert.equal(s.project(id).scenes.length, 1, 'going back can itself be undone')
})
test('renames, copies and deletes a film, asking first', async () => {
  await s.page.getByRole('button', { name: 'Back to projects' }).click()
  const menu = (n: string) => s.page.getByRole('button', { name: `Actions for ${n}`, exact: true }).click()
  await menu('kinetic-type'); await s.page.getByRole('menuitem', { name: 'Rename' }).click()
  await s.page.getByRole('textbox', { name: 'Name' }).fill('My <b>film</b> / 2'); await s.page.getByRole('button', { name: 'Save name' }).click()
  await until(async () => (await names()).includes('My <b>film</b> / 2'), 'the new name')
  await menu('My <b>film</b> / 2'); await s.page.getByRole('menuitem', { name: 'Duplicate' }).click()
  await until(async () => (await names()).length === 3, 'the copy')
  const copy = (await names()).find((n: string) => /copy/i.test(n))
  await menu(copy); await s.page.getByRole('menuitem', { name: 'Delete' }).click()
  await s.page.getByRole('button', { name: 'Keep it' }).click()
  assert.equal((await names()).length, 3, 'nothing goes without a yes')
  await menu(copy); await s.page.getByRole('menuitem', { name: 'Delete' }).click()
  await s.page.getByRole('button', { name: 'Delete the project' }).click()
  await until(async () => (await names()).length === 2, 'the delete')
  assert.ok(fs.existsSync(s.file('demo-kinetic-type', 'project.json')), 'the original stays')
})
test('keeps finished scenes when Claude crashes, and continues from there', async (t) => {
  const c = await studio(undefined, { fake: 'crash' })
  t.after(() => c.close())
  const { id } = await call(c.page, 'projects.create', brief)
  await call(c.page, 'projects.open', { id })
  for (let k = 1; k <= 3; k++) {
    await settled(c.page)
    assert.equal(c.project(id).scenes.filter((x: any) => x.rev === 1).length, k)
    if (k === 3) break
    assert.equal(c.project(id).gen.stage, 'failed')
    await call(c.page, 'project.act', { id, action: { kind: 'resume' } })
    await until(() => c.project(id).scenes.filter((x: any) => x.rev === 1).length > k, 'one more scene', 20000)
  }
  assert.equal(c.project(id).gen.stage, 'done')
})
test('opens cleanly after the app was killed halfway', async (t) => {
  const c = await studio(undefined, { fake: 'slow' })
  let again: Awaited<ReturnType<typeof launch>> | null = null
  t.after(async () => { await again?.app.close().catch(() => {}); await c.close() })
  const { id } = await call(c.page, 'projects.create', brief)
  await call(c.page, 'projects.open', { id })
  await until(() => c.project(id).scenes[0]?.rev === 1, 'the first scene', 30000)
  c.app.process().kill('SIGKILL')
  await new Promise((r) => setTimeout(r, 600))
  again = await launch(c.home)
  const l = await call(again.page, 'projects.open', { id })
  assert.equal(l.busy, false)
  assert.equal(l.project.scenes[0].rev, 1)
  assert.ok(!l.project.scenes.some((x: any) => x.state === 'generating'))
  assert.ok(['cancelled', 'failed'].includes(l.project.gen.stage), l.project.gen.stage)
})
test('nothing went wrong in the window', () => assert.deepEqual(s.errors.filter((e) => !/404/.test(e)), []))
