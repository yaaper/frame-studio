// Music and sounds are written for each film, played by the engine, and follow the cut.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { brief, call, settled, studio, until } from './helpers.ts'

const prompts = (f: string) => fs.readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l).prompt as string)
/** The loudest moment of a sound, in seconds, and how loud it is. */
const loudest = (f: string) => { const b = execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-ac', '1', '-ar', '8000', '-f', 's16le', '-']); let [at, top] = [0, 0]; for (let i = 0; i < b.length; i += 2) { const v = Math.abs(b.readInt16LE(i)); if (v > top) [at, top] = [i / 2 / 8000, v] } return { at, top } }
const film = async (s: Awaited<ReturnType<typeof studio>>, more = {}) => { const { id } = await call(s.page, 'projects.create', { ...brief, seconds: 9, ...more }); await call(s.page, 'projects.open', { id }); await settled(s.page); return { id, p: s.project(id) } }
const kinds = (p: any, k: string) => p.audio.filter((a: any) => a.kind === k)

test('a film gets its own music and its own sounds, and both follow a new cut without Claude', async (t) => {
  const s = await studio()
  t.after(() => s.close())
  const { id, p } = await film(s)
  assert.equal(p.gen.stage, 'done')
  assert.deepEqual(p.scenes.map((x: any) => x.hits.map((h: any) => h.text)), [['square stops'], ['square stops'], ['square stops']])
  const [music] = kinds(p, 'music')
  assert.equal(music.name, 'A square goes for a walk')
  assert.ok(Math.abs(music.duration - 9) < 0.01, `the music lasts ${music.duration} s`)
  assert.ok(loudest(s.file(id, music.file)).top > 3000)
  const stops = kinds(p, 'sfx').filter((a: any) => a.name === 'the square stops')
  assert.equal(stops.length, 3)
  for (const [i, a] of stops.entries()) {
    const x = p.scenes[i]
    assert.equal(a.sceneId, x.id)
    const heard = a.start - a.offset + loudest(s.file(id, a.file)).at
    assert.ok(Math.abs(heard - x.hits[0].at) < 0.06, `heard at ${heard}, drawn at ${x.hits[0].at}`)
  }
  assert.equal(new Set(stops.map((a: any) => a.file)).size, 3)
  assert.equal(kinds(p, 'sfx').filter((a: any) => a.sceneId === null).length, 1, 'one bed under the whole film')
  const told = prompts(s.file(id, 'logs/fake-calls.jsonl'))
  assert.match(told.find((x) => x.includes('THIS STEP: the sounds'))!, /Moments: 1\.\d+ square stops/)
  // A longer scene: the third one starts later, and so does its music and its sound.
  const calls = told.length
  await call(s.page, 'project.op', { id, op: { type: 'scene.patch', id: 'scene-001', patch: { duration: p.scenes[0].duration + 2 } } })
  await call(s.page, 'project.act', { id, action: { kind: 'fit' } })
  await until(() => Math.abs(kinds(s.project(id), 'music')[0].duration - 11) < 0.01, 'the longer music', 20000)
  await until(() => kinds(s.project(id), 'sfx').some((a: any) => a.sceneId === null && a.duration > 10.5), 'the longer bed', 20000)
  assert.equal(prompts(s.file(id, 'logs/fake-calls.jsonl')).length, calls, 'Claude was not asked')
  // Other music on request. The picture and the sounds stay.
  await call(s.page, 'project.act', { id, action: { kind: 'score', what: 'music', text: 'slower please' } })
  await until(() => kinds(s.project(id), 'music')[0]?.name === 'A square goes slowly', 'the new music', 20000)
  await settled(s.page)
  assert.equal(kinds(s.project(id), 'music').length, 1)
  assert.deepEqual(s.project(id).scenes.map((x: any) => x.rev), p.scenes.map((x: any) => x.rev))
  await call(s.page, 'project.undo', { id })
  assert.equal(kinds(s.project(id), 'music')[0].name, 'A square goes for a walk')
})
test('scripts that do not work go back to Claude with the reason, and never stop a film', async (t) => {
  const s = await studio((home) => { fs.mkdirSync(path.join(home, 'videos'), { recursive: true }) }, { fake: 'bad-sound' })
  t.after(() => s.close())
  const { id, p } = await film(s)
  assert.equal(p.gen.stage, 'done')
  const told = prompts(s.file(id, 'logs/fake-calls.jsonl'))
  assert.ok(told.some((x) => /^The app played music\.js/.test(x) && /Nobody here plays “kazoo”/.test(x)))
  assert.ok(told.some((x) => /^The app played sounds\.js/.test(x) && /no recording called “trumpets”/.test(x)))
  assert.equal(kinds(p, 'music').length, 1)
  assert.equal(kinds(p, 'sfx').length, 4)
})
test('a track of your own is used instead, as long as the film and under the voice', async (t) => {
  const s = await studio((home) => { const f = path.join(home, 'my song.mp3'); fs.mkdirSync(home, { recursive: true }); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=220:d=5', f]) })
  t.after(() => s.close())
  s.choose(path.join(s.home, 'my song.mp3'))
  assert.equal((await call(s.page, 'library.import', { kind: 'music' })).added, 1)
  const mine = (await call(s.page, 'library.list')).find((i: any) => i.kind === 'music')
  const { id, p } = await film(s, { music: `item:${mine.id}`, sfx: false })
  assert.equal(p.gen.stage, 'done')
  const l = kinds(p, 'music')
  assert.ok(l.length >= 2 && l.every((a: any) => a.name === 'my song'))
  assert.ok(Math.abs(l.at(-1).start + l.at(-1).duration - 9) < 0.05)
  assert.equal(kinds(p, 'sfx').length, 0)
  assert.ok(!prompts(s.file(id, 'logs/fake-calls.jsonl')).some((x) => /THIS STEP: the (music|sounds)/.test(x)))
})
