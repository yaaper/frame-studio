import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { brief, call, film, openFilm, settled, studio, view } from './helpers.ts'

const prompts = (f: string) => fs.readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l).prompt as string)
const setUp = (home: string, more: object) => { const f = path.join(home, 'data/settings.json'); fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f, 'utf8')), ...more })) }
const program = (home: string, name: string, body: string) => { const f = path.join(home, name); fs.writeFileSync(f, `import fs from 'node:fs';import {execFileSync} from 'node:child_process';const words=fs.readFileSync(0,'utf8');const [out,from]=process.argv.slice(2);${body}`); return `"${process.execPath}" "${f}"` }

test('captions, music and pictures follow the pauses of the voice', async (t) => {
  const s = await studio((home) => {
    // Speaks for one second, waits for one, and speaks for two: “This is what the voice says in part 1, | and no more.” does not take equal time.
    const voice = program(home, 'voice.mjs', `execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i',"aevalsrc=0.3*sin(2*PI*300*t)*(between(t\\\\,0.5\\\\,2.5)+between(t\\\\,3.5\\\\,4.2)):d=4.4",out])`)
    setUp(home, { voiceCommand: `${voice} {out}` })
  })
  t.after(() => s.close())
  const { id } = await call(s.page, 'projects.create', { ...brief, seconds: 15, style: 'paper-theatre', narration: true })
  await call(s.page, 'projects.open', { id })
  await settled(s.page)
  const p = s.project(id)
  assert.equal(p.gen.stage, 'done')
  const voice = p.audio.find((a: any) => a.kind === 'narration')
  assert.equal(voice.speech.length, 2)
  assert.equal(voice.said.length, 12)
  assert.ok(Math.abs(voice.said.find((w: any) => w.text === 'and').at - 3.5) < 0.05, JSON.stringify(voice.said))
  const caps = p.captions.filter((c: any) => c.sceneId === 'scene-001')
  const last = caps.find((c: any) => c.text.includes('and no more'))
  const at = last.start + last.at[last.text.split(' ').indexOf('and')]
  assert.ok(Math.abs(at - 3.65) < 0.05, `the second part is captioned at ${at}`)
  for (const c of caps) { assert.equal(c.at.length, c.text.split(' ').length); assert.equal(c.at[0], 0) }
  const music = p.audio.find((a: any) => a.kind === 'music')
  assert.equal(music.dip, 0.44)
  assert.ok(music.volume >= 0.05 && music.volume <= 1)
  const told = prompts(s.file(id, 'logs/fake-calls.jsonl')).find((x) => x.includes('Now draw the film'))!
  assert.match(told, /- scene-001: 0\.6\d This/)
  assert.match(told, /3\.6\d and/)
  await openFilm(s.page, p.name)
  const data = await film(s.page).evaluate(() => { const w = window as any; const d = w.RM_DATA; return { said: d.scenes['scene-001'].said, duck: d.audio.find((a: any) => a.kind === 'music').duck, missing: w.RM.built['scene-001'].missing } })
  assert.equal(data.said.length, 12)
  assert.ok(data.duck.length >= 4 && data.duck.every((q: number[], i: number) => !i || q[0] >= data.duck[i - 1][0]))
  assert.deepEqual(data.missing, [])
  await call(s.page, 'project.op', { id, op: { type: 'audio.patch', id: music.id, patch: { dip: 0 } } })
  assert.equal(s.project(id).audio.find((a: any) => a.kind === 'music').dip, undefined)
})

const draw = `
  if (words.includes('of the wrong')) { console.error('no more pictures today'); process.exit(1) }
  if (out.endsWith('.svg')) { if (!fs.existsSync(from)) process.exit(1); fs.writeFileSync(out, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><g id="head"><circle cx="5" cy="5" r="4" fill="#222222"/></g></svg>') }
  else execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','color=#88aa66:s=64x96','-frames:v','1',out])`
test('reference pictures are made first, shown to Claude, and stay out of the film', async (t) => {
  const s = await studio((home) => setUp(home, { pictureCommand: `${program(home, 'draw.mjs', draw)} {out} {from}` }))
  t.after(() => s.close())
  const { id } = await call(s.page, 'projects.create', { ...brief, pictures: true })
  await call(s.page, 'projects.open', { id })
  await settled(s.page)
  const p = s.project(id)
  assert.equal(p.gen.stage, 'done')
  assert.deepEqual(p.pictures.map((r: any) => [r.id, r.file, r.drawing]), [['clerk', 'assets/pictures/clerk.png', 'assets/pictures/clerk.svg'], ['yard', 'assets/pictures/yard.png', undefined]])
  for (const f of ['pictures/clerk.png', 'pictures/clerk.svg', 'pictures/yard.png']) assert.ok(fs.existsSync(s.file(id, 'stage', f)), f)
  assert.ok(p.notes.some((n: any) => /1 of 3 reference pictures could not be made/.test(n.text)))
  const told = prompts(s.file(id, 'logs/fake-calls.jsonl'))
  assert.match(told[0], /Write four files/)
  assert.match(told.find((x) => x.includes('Now draw the film'))!, /pictures\/clerk\.png “The clerk”, a person, for scene-001\. As shapes you may copy from: pictures\/clerk\.svg/)
  assert.ok(!fs.readFileSync(s.file(id, 'film.html'), 'utf8').includes('pictures/'))
  await openFilm(s.page, p.name)
  await view(s.page, 'Editor')
  await s.page.getByRole('tab', { name: 'Assets' }).click()
  await s.page.locator('.tiles img[alt="The clerk"]').waitFor()
})
test('a film without a picture program, or without the wish for one, is made as before', async (t) => {
  const s = await studio()
  t.after(() => s.close())
  const { id } = await call(s.page, 'projects.create', { ...brief, pictures: true })
  await call(s.page, 'projects.open', { id })
  await settled(s.page)
  const p = s.project(id)
  assert.equal(p.gen.stage, 'done')
  assert.equal(p.pictures, undefined)
  assert.ok(p.notes.some((n: any) => /No picture program is set up/.test(n.text)))
  assert.match(prompts(s.file(id, 'logs/fake-calls.jsonl'))[0], /Write three files/)
})
