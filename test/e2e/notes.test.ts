import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { after, before } from 'node:test'
import { launch } from '../app.ts'
import { plantStory } from '../stories.ts'
import { call, newest, openFilm, steps, studio, until, view } from './helpers.ts'

let s: Awaited<ReturnType<typeof studio>>
const id = 'short-story'
before(async () => { s = await studio((h) => plantStory(h, { scenes: 4 }), { fake: 'slow' }); await openFilm(s.page, 'The dark suit') })
after(() => s.close())
const test = steps()
const wishes = (): any[] => s.project(id).wishes ?? []
const prompts = () => fs.readFileSync(s.file(id, 'logs/fake-calls.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l).prompt as string)
const rev = (n: number) => s.project(id).scenes[n - 1].rev
const box = async (q: string) => (await s.page.locator(q).boundingBox())!
const at = async (q: string, x: number, y: number) => { const b = await box(q); return [b.x + b.width * x, b.y + b.height * y] as const }
const scene = async (n: number) => { await s.page.locator(`.ps-scene button[aria-label^="Scene ${n},"]`).click(); await s.page.waitForTimeout(250) }
const write = async (q: string, text: string) => { await s.page.locator(q).fill(text); await s.page.keyboard.press('Enter'); await until(async () => !(await s.page.locator(q).count()), 'the field to close') }
const pressed = () => s.page.evaluate(() => [...document.querySelectorAll('.ps-bubble .chips [aria-pressed]')].map((e) => [e.textContent, e.getAttribute('aria-pressed') === 'true']))
/** A place on the man in the picture, wherever he walked to by now. */
const man = async () => { const m = await s.page.film.evaluate(() => (window as any).RM.elements('scene-001').find((e: any) => e.id === 'the-man')); const b = await box('.screen'); return [b.x + ((m.x + m.w / 2) / 1080) * b.width, b.y + ((m.y + m.h * 0.7) / 1920) * b.height] as const }

test('a click on the picture stops the film, names the part that lies there, and keeps what is written', async () => {
  await s.page.keyboard.press('Space'); await until(async () => /^0:01/.test(await s.page.locator('.clock').innerText()), 'the film to play')
  const [x, y] = await at('.ps-pins', 0.35, 0.68); await s.page.mouse.click(x, y); await s.page.locator('.ps-bubble').waitFor()
  assert.equal(await s.page.getByRole('button', { name: 'Play', exact: true }).count(), 1, 'the film stands still')
  await until(async () => (await pressed()).length > 1, 'the parts under the place')
  await s.page.keyboard.press('Escape'); await until(() => !wishes().length, 'a note without words to go away')
  const m = await man(); await s.page.mouse.click(m[0], m[1]); await until(async () => (await pressed()).length > 1, 'the parts')
  assert.deepEqual(await pressed(), [['the man', true], ['the hills', false], ['Just this spot', false]], 'the smallest thing first, and it is chosen')
  await write('.ps-bubble textarea', 'he looks back once')
  await until(() => wishes()[0]?.text === 'he looks back once', 'the note on disk')
  const w = wishes()[0]; assert.equal(w.element, 'the-man'); assert.equal(w.sceneId, 'scene-001'); assert.ok(w.t > 0.5 && w.spot.x > 0 && w.spot.w === 0); assert.equal(w.state, 'written')
  assert.equal(await s.page.locator('.ps-pin button').innerText(), '1'); assert.match(await s.page.locator('.ps-note').innerText(), /he looks back once\s*the man, 0:0\d/)
})
test('another part can be chosen, or only the spot, and a dragged area stays one', async () => {
  await s.page.locator('.ps-note').getByRole('button', { name: 'Change' }).click(); await s.page.locator('.ps-bubble').waitFor()
  await s.page.locator('.ps-bubble').getByRole('button', { name: 'the hills' }).click(); await until(() => wishes()[0].element === 'hills', 'the other part')
  await s.page.locator('.ps-bubble').getByRole('button', { name: 'Just this spot' }).click(); await until(() => wishes()[0].element === undefined, 'no part'); await s.page.waitForTimeout(200); assert.equal(wishes()[0].element, undefined, 'the choice stays')
  await s.page.getByRole('button', { name: 'Keep note' }).click()
  const [a, b] = await at('.ps-pins', 0.1, 0.1); const [c, d] = await at('.ps-pins', 0.6, 0.3); await s.page.mouse.move(a, b); await s.page.mouse.down(); await s.page.mouse.move(c, d, { steps: 4 }); await s.page.mouse.up()
  await write('.ps-bubble textarea', 'much more sky'); await until(() => wishes().length === 2 && wishes()[1].text === 'much more sky', 'the area')
  const { spot } = wishes()[1]; for (const [k, v] of [['x', 0.1], ['y', 0.1], ['w', 0.5], ['h', 0.2]] as const) assert.ok(Math.abs(spot[k] - v) < 0.01, `${k} ${spot[k]}`)
  await s.page.locator('.ps-note').nth(1).getByRole('button', { name: 'Delete' }).click(); await until(() => wishes().length === 1, 'the delete')
})
test('a moment and the whole film need no place, quick wishes are added, and pictures can go along', async () => {
  await scene(2); await s.page.keyboard.press('n'); await s.page.locator('.ps-bubble textarea').waitFor()
  for (const q of ['Closer', 'Slower']) await s.page.locator('.ps-bubble').getByRole('button', { name: q, exact: true }).click()
  assert.equal(await s.page.locator('.ps-bubble textarea').inputValue(), 'Closer, slower')
  const pic = path.join(s.home, 'ref.png'); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=red:s=80x80', '-frames:v', '1', pic])
  await s.choose(pic); await s.page.locator('.ps-bubble').getByRole('button', { name: 'Add pictures or a text' }).click(); await s.page.locator('.note-file img').waitFor()
  await s.page.getByRole('button', { name: 'Keep note' }).click()
  await s.page.getByRole('button', { name: 'Whole film' }).click(); await write('.ps-own textarea', 'calmer everywhere')
  await until(() => wishes().length === 3 && wishes()[2].text === 'calmer everywhere', 'both notes'); const [, a, b] = wishes()
  assert.equal(a.text, 'Closer, slower'); assert.equal(a.spot, undefined); assert.equal(a.files.length, 1); assert.equal(b.sceneId, null)
})
test('one list for all modes: each shows the notes in its own way', async () => {
  await view(s.page, 'Marked Script'); assert.deepEqual(await s.page.evaluate(() => [...document.querySelectorAll('.ms-mark .ms-hand')].map((e) => e.textContent)), ['he looks back once', 'Closer, slower', 'calmer everywhere'])
  assert.equal(await s.page.locator('.ms-mark .ms-little path').count(), 1, 'the pin is a ring on a print here')
  await view(s.page, 'Cutting Room'); assert.deepEqual(await s.page.evaluate(() => [...document.querySelectorAll('.cr-stuck')].map((e) => e.textContent)), ['he looks back once', 'Closer, slower'], 'tapes on their strips')
  assert.match(await s.page.locator('.cr-list').innerText(), /calmer everywhere\s*Whole film/)
  await view(s.page, 'Studio'); assert.equal(await s.page.locator('.su-pin').count(), 2); assert.match(await s.page.locator('.su-notes').innerText(), /Closer, slower/)
  await view(s.page, 'Point and Say'); assert.equal(await s.page.locator('.ps-dots button').count(), 2); assert.equal(await s.page.locator('.ps-note').count(), 3)
})
test('words are marked on the script with the mouse and with the keyboard, and the picture with a line', async () => {
  await scene(3); await view(s.page, 'Marked Script')
  const w = async (n: number) => { const b = (await s.page.locator('article[data-scene="scene-003"] .ms-said .w').nth(n).boundingBox())!; return [b.x + b.width / 2, b.y + b.height / 2] as const }
  const [a, b] = await w(1); const [c, d] = await w(3); await s.page.mouse.move(a, b); await s.page.mouse.down(); await s.page.mouse.move(c, d, { steps: 5 }); await s.page.mouse.up()
  await write('textarea.ms-hand', 'almost in a whisper'); await until(() => wishes().some((x) => x.words?.text === 'note was short,'), 'the marked words')
  const n = wishes().find((x) => x.words); assert.deepEqual([n.sceneId, n.words.from, n.words.to], ['scene-003', 1, 3]); assert.ok(await s.page.locator('.ms-ring path').first().getAttribute('d'))
  await s.page.locator('article[data-scene="scene-004"] .ms-act').focus(); for (const k of ['ArrowRight', 'ArrowRight', 'Shift+ArrowRight', 'n']) await s.page.keyboard.press(k)
  await write('textarea.ms-hand', 'not a word of this'); await until(() => wishes().some((x) => x.words?.act), 'words of the description'); assert.equal(wishes().find((x) => x.words?.act).words.text, 'quiet note.')
  const [e, f] = await at('.ms-film', 0.3, 0.3); await s.page.mouse.move(e, f); await s.page.mouse.down(); for (const [x, y] of [[0.5, 0.25], [0.7, 0.35], [0.6, 0.5], [0.4, 0.5], [0.3, 0.32]]) { const [p, q] = await at('.ms-film', x, y); await s.page.mouse.move(p, q, { steps: 3 }) } await s.page.mouse.up()
  await write('textarea.ms-hand', 'this should shake'); await until(() => wishes().some((x) => x.ink?.length > 9), 'the drawn line'); const l = wishes().find((x) => x.ink); assert.ok(l.spot.w > 0.3 && l.spot.h > 0.2)
  assert.match(await s.page.locator('.ms-count').innerText(), /^6 marks$/)
  await view(s.page, 'Point and Say'); assert.equal(await s.page.locator('.ps-note').count(), 6)
  for (const text of ['almost in a whisper', 'not a word of this', 'this should shake']) await s.page.locator('.ps-note').filter({ hasText: text }).getByRole('button', { name: 'Delete' }).click()
  await until(() => wishes().length === 3, 'the marks to go')
})
test('sends everything at once: the film first, then scene by scene, and more can be written meanwhile', async () => {
  await scene(2); await s.page.keyboard.press('n'); await write('.ps-bubble textarea', 'and rain')
  await s.page.getByRole('button', { name: 'Send 4 notes to Claude' }).click()
  await until(() => wishes().some((w) => w.state === 'working'), 'the work to begin'); assert.equal(wishes().find((w) => w.state === 'working').text, 'calmer everywhere'); assert.equal(wishes().filter((w) => w.state === 'waiting').length, 3)
  assert.match(await s.page.locator('.doing').innerText(), /4 notes left/)
  await scene(4); await s.page.keyboard.press('n'); await write('.ps-bubble textarea', 'end on black'); await s.page.keyboard.press('Control+Enter')
  await until(() => wishes().every((w) => w.state === 'done'), 'all of them', 60000)
  const p = prompts().filter((x) => /calmer|looks back|slower|end on/.test(x)); assert.equal(p.length, 4, 'one request for each scene and one for the film')
  assert.match(p[0], /About the whole film[\s\S]*calmer everywhere/); assert.match(p[1], /he looks back once/)
  assert.match(p[2], /They left 2 notes\. Do every one of them:\n1\. Closer, slower[\s\S]*2\. and rain/); assert.match(p[2], /They attached: /); assert.match(p[3], /end on black/)
  assert.ok(rev(2) >= 2 && rev(4) >= 2); await until(async () => /Done/.test(await s.page.locator('.ps-note').last().innerText()), 'the word for it')
})
test('the drawing from before is shown while the button is held, and a note is undone, put back and asked again', async () => {
  await newest(s.page); const now = rev(4); const note = s.page.locator('.ps-note').filter({ hasText: 'end on black' })
  const b = (await note.getByRole('button', { name: 'Before' }).boundingBox())!; await s.page.mouse.move(b.x + 8, b.y + 8); await s.page.mouse.down()
  await s.page.locator('.was').waitFor(); assert.match((await s.page.locator('.was img').getAttribute('src'))!, new RegExp(`/scene-004/r${now - 1}/`)); await s.page.mouse.up(); await until(async () => !(await s.page.locator('.was').count()), 'the new drawing again')
  await note.getByRole('button', { name: 'Undo' }).click(); await until(() => rev(4) === now - 1, 'the drawing from before'); await note.getByRole('button', { name: 'Put back' }).click(); await until(() => rev(4) === now, 'the new one')
  await note.getByRole('button', { name: 'Ask again' }).click(); await until(() => wishes().find((w) => w.text === 'end on black').state === 'written', 'the note to be open again'); await write('.ps-bubble textarea', 'end on black, at once')
  assert.equal(wishes().at(-1).text, 'end on black, at once'); await s.page.locator('.ps-note').filter({ hasText: 'at once' }).getByRole('button', { name: 'Delete' }).click()
  for (let i = 0; i < 4; i++) await s.page.locator('.ps-note').first().getByRole('button', { name: 'Clear' }).click(); await until(() => !wishes().length, 'a clean list')
})
test('stopping takes back what waits, and one that fails does not hold up the rest', async () => {
  const note = async (n: number, text: string) => { await scene(n); await s.page.keyboard.press('n'); await write('.ps-bubble textarea', text) }
  await note(1, 'first of two'); await note(3, 'second of two'); const before = [1, 2, 3, 4].map(rev)
  await s.page.keyboard.press('Control+Enter'); await until(() => wishes()[0].state === 'working', 'the first'); await s.page.locator('.doing').getByRole('button', { name: 'Stop' }).click()
  await until(async () => !(await call(s.page, 'projects.open', { id })).busy, 'the end', 20000); assert.equal(wishes()[1].state, 'written', 'the one that waited is only written again'); assert.ok(['written', 'failed'].includes(wishes()[0].state), wishes()[0].state); assert.deepEqual([1, 2, 3, 4].map(rev), before)
  await call(s.page, 'project.op', { id, op: { type: 'wish.patch', id: wishes()[0].id, patch: { text: 'and said: Break it' } } })
  await s.page.keyboard.press('Control+Enter'); await until(() => wishes()[1].state === 'done', 'the second', 60000)
  assert.equal(wishes()[0].state, 'failed'); assert.ok(wishes()[0].reply.length > 5, 'and says why'); assert.equal(rev(1), before[0]); assert.ok(rev(3) > before[2])
  const bad = s.page.locator('.ps-note').first(); await until(async () => /Did not work/.test(await bad.innerText()), 'the word for it')
  await call(s.page, 'project.op', { id, op: { type: 'wish.patch', id: wishes()[0].id, patch: { text: 'and said: gently' } } }); await s.page.keyboard.press('Control+Enter'); await until(() => wishes()[0].state === 'done', 'the second try', 40000)
})
test('notes survive the end of the app, also what is being typed and what was sent', async () => {
  for (let i = 0; i < 2; i++) await s.page.locator('.ps-note').first().getByRole('button', { name: 'Clear' }).click(); await until(() => !wishes().length, 'a clean list')
  await scene(1); await s.page.keyboard.press('n'); await write('.ps-bubble textarea', 'sent, and then the light goes out'); await scene(2); await s.page.keyboard.press('n'); await write('.ps-bubble textarea', 'this one waits'); await s.page.keyboard.press('Control+Enter'); await until(() => wishes().some((w) => w.state === 'working'), 'the work')
  await scene(3); await s.page.keyboard.press('n'); await s.page.locator('.ps-bubble textarea').fill('half a thought'); await until(() => wishes().some((w) => w.text === 'half a thought'), 'the words on disk without a press of any button')
  s.app.kill(); await new Promise((r) => setTimeout(r, 700))
  const again = await launch(s.home)
  try {
    await again.page.resize(1440, 900); await again.page.locator('.card-hit').first().click(); await again.page.locator('.ps-note').nth(2).waitFor()
    const l = await call(again.page, 'projects.open', { id }); assert.equal(l.busy, false)
    assert.deepEqual(l.project.wishes.map((w: any) => [w.state, w.text]), [['written', 'sent, and then the light goes out'], ['written', 'this one waits'], ['written', 'half a thought']]); assert.match(await again.page.locator('.ps-notes footer').innerText(), /Send 3 notes to Claude/)
  } finally { await again.app.close() }
})
