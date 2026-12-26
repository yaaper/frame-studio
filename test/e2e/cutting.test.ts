import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { after, before } from 'node:test'
import { plantStory } from '../stories.ts'
import { call, newest, openFilm, settled, steps, studio, until, view } from './helpers.ts'

let s: Awaited<ReturnType<typeof studio>>
const id = 'short-story'
before(async () => {
  s = await studio((h) => {
    plantStory(h, { scenes: 5 }); plantStory(h, { id: 'long-story', name: 'The long one', wide: true, scenes: 15 })
    // A film in every state: one scene drawn, one being drawn, one planned, one that did not work.
    const p = plantStory(h, { id: 'half-story', name: 'Half drawn', scenes: 4, voice: false }); const f = path.join(h, 'videos/Projects', p, 'project.json'); const j = JSON.parse(fs.readFileSync(f, 'utf8'))
    j.scenes.slice(1).forEach((x: any) => Object.assign(x, { rev: 0, state: 'planned', plan: { picture: 'An empty chair in the rain', words: 'Nobody sat down that night.', beats: [], starts: '', ends: '' } })); Object.assign(j.scenes[3], { state: 'failed', problems: ['The drawing kept breaking.'] }); j.gen.stage = 'cancelled'
    fs.writeFileSync(f, JSON.stringify(j))
  })
  await openFilm(s.page, 'The dark suit'); await view(s.page, 'Cutting Room')
})
after(() => s.close())
const test = steps()
const film = () => s.project(id)
const names = () => film().scenes.map((x: any) => x.name)
const five = ['The gate', 'Two tickets', 'The window seat', 'A quiet note', 'The captain']
const box = async (q: string) => (await s.page.locator(q).boundingBox())!
/** A place on a strip: the share of its length, counted from the top. Strips that were moved need a moment to get there. */
const on = async (n: number, k: number) => { await s.page.waitForTimeout(700); const x = film().scenes[n - 1]; const h = await box(`.cr-hook[data-hang="${x.id}"]`); const b = await box('.cr-box'); const longest = Math.max(4.6, ...film().scenes.map((y: any) => y.duration)); return [h.x, h.y + k * x.duration * ((b.height - 38 - 34) / longest)] as const }
const drag = async (a: readonly [number, number], b: readonly [number, number]) => { await s.page.mouse.move(a[0], a[1]); await s.page.mouse.down(); await s.page.mouse.move(b[0], b[1], { steps: 8 }); await s.page.waitForTimeout(80); await s.page.mouse.up() }
const undo = async () => { await s.page.getByRole('button', { name: 'Undo', exact: true }).first().click() }
/** What the film shows now, as numbers. */
const pixels = () => s.page.film.evaluate(() => { const b = (window as any).RM.elements((document.querySelector('.scene-on, [data-scene]') as HTMLElement)?.dataset.scene); return b?.map((e: any) => [e.id, Math.round(e.x), Math.round(e.y)]) })
void pixels

test('every scene hangs there, as long as it lasts, and rests completely', async () => {
  await until(() => film().scenes.every((x: any) => fs.existsSync(s.file(id, `previews/${x.id}/r1/11.jpg`))), 'the small pictures of every scene', 30000); await s.page.waitForTimeout(1600); assert.equal(await s.page.locator('.cr-hook').count(), 5)
  const x = await s.page.evaluate(() => [...document.querySelectorAll('.cr-hook')].map((e) => e.getBoundingClientRect().x)); assert.ok(x.every((v, i) => !i || v > x[i - 1] + 30), 'side by side, in order')
  await s.page.evaluate(() => { const w = window as any; w.drawn = 0; const was = CanvasRenderingContext2D.prototype.clearRect; CanvasRenderingContext2D.prototype.clearRect = function (...a) { w.drawn++; return was.apply(this, a) } })
  const drawn = () => s.page.evaluate(() => (window as any).drawn as number)
  const [a, b] = await on(2, 0.5); await s.page.mouse.move(a - 40, b); await s.page.mouse.move(a + 30, b, { steps: 3 }); await s.page.waitForTimeout(300); assert.ok((await drawn()) > 5, 'it swings when it is touched')
  await s.page.mouse.move(700, 720); let n = -1; await until(async () => { const was = n; n = await drawn(); await s.page.waitForTimeout(700); return was === n && n === (await drawn()) }, 'nothing to be drawn any more once it hangs still', 15000)
  await s.page.keyboard.press('Home'); await s.page.keyboard.press('Space'); await s.page.waitForTimeout(700); await s.page.keyboard.press('Space'); assert.ok((await drawn()) - n < 8, 'playing does not draw the strips again')
})
test('a click on a strip goes to that moment, and a drag moves it to another place', async () => {
  const [a, b] = await on(3, 0.5); await s.page.mouse.click(a, b); await until(async () => /The window seat/.test(await s.page.locator('.cr-card h2').innerText()), 'the strip'); const t = film().scenes.slice(0, 2).reduce((n: number, x: any) => n + x.duration, 0) + film().scenes[2].duration / 2
  await until(async () => Math.abs(Number(/:(\d+)/.exec(await s.page.locator('.clock').innerText())![1]) - Math.floor(t)) <= 1, 'the moment')
  const from = await on(5, 0.3); const to = await on(1, 0.3); await drag(from, [to[0] - 20, to[1]]); await until(() => names()[0] === 'The captain', 'the last strip to come first'); assert.deepEqual(names(), ['The captain', ...five.slice(0, 4)])
  await undo(); await until(() => names()[0] === 'The gate', 'undo')
})
test('buttons and keys do the same without dragging', async () => {
  await s.page.locator('.cr-box .sr button').nth(1).focus(); await s.page.keyboard.press('Alt+ArrowRight'); await until(() => names()[2] === 'Two tickets', 'the keyboard'); await undo(); await until(() => names()[1] === 'Two tickets', 'undo')
  // On a busy computer the strip may still swing back to its place, and a click beside it chooses nothing.
  const [a, b] = await on(2, 0.4); await until(async () => { await s.page.mouse.click(a, b); return /Two tickets/.test(await s.page.locator('.cr-card h2').innerText()) }, 'the strip to be chosen'); await s.page.getByRole('button', { name: 'Move this strip later' }).click(); await until(() => names()[2] === 'Two tickets', 'the button'); await s.page.getByRole('button', { name: 'Move this strip earlier' }).click(); await until(() => names()[1] === 'Two tickets', 'and back')
})
test('the bin takes a scene out of the film with its sounds, keeps it, and gives it back', async () => {
  const mine = (p: any) => p.audio.filter((x: any) => x.sceneId === 'scene-002').length + p.captions.filter((x: any) => x.sceneId === 'scene-002').length; const n = mine(film()); assert.ok(n > 1)
  const b = await box('.cr-bin'); await drag(await on(2, 0.4), [b.x + b.width / 2, b.y + b.height / 2]); await until(() => names().length === 4, 'the scene to leave the film')
  assert.equal(film().bin[0].scene.id, 'scene-002'); assert.equal(mine(film()), 0); assert.match(await s.page.locator('.cr-bin').innerText(), /Bin, 1/)
  await s.page.locator('.cr-bin').click(); await s.page.locator('.cr-binlist').getByRole('button', { name: 'Bring back' }).click(); await until(() => names()[1] === 'Two tickets', 'the scene at its old place'); assert.equal(mine(film()), n); assert.equal(film().bin, undefined)
  await s.page.locator('.cr-box .sr button').nth(4).focus(); await s.page.keyboard.press('Delete'); await until(() => names().length === 4, 'the key'); await s.page.locator('.toast').getByRole('button', { name: 'Undo' }).click(); await until(() => names().length === 5, 'the way back from the message')
  await s.page.getByRole('button', { name: 'Put this strip into the bin' }).click(); await until(() => names().length === 4, 'the button'); if (!(await s.page.locator('.cr-binlist').count())) await s.page.locator('.cr-bin').click(); await s.page.locator('.cr-binlist').getByRole('button', { name: /^Delete .* for good$/ }).click(); await s.page.getByRole('button', { name: 'Delete it' }).click(); await until(() => !film().bin, 'an empty bin'); await undo(); await until(() => film().bin?.length === 1, 'even that can be undone'); await undo(); await until(() => names().length === 5, 'the whole film')
  await s.page.locator('.cr-bin').click().catch(() => {})
})
test('scissors cut a strip where it is clicked, and both halves go on showing the same drawing', async () => {
  const was = film().scenes[0]; const cuts = film().captions.filter((c: any) => c.sceneId === was.id).map((c: any) => c.text).join(' ')
  await s.page.keyboard.press('c'); assert.equal(await s.page.getByRole('button', { name: 'Scissors' }).getAttribute('aria-pressed'), 'true')
  const [a, b] = await on(1, 0.55); await s.page.mouse.click(a, b); await until(() => names().length === 6, 'two scenes'); assert.equal(await s.page.getByRole('button', { name: 'Scissors' }).getAttribute('aria-pressed'), 'false', 'the scissors are put down')
  const [x, y] = film().scenes; assert.equal(y.name, 'The gate, part 2'); assert.ok(Math.abs(x.duration + y.duration - was.duration) < 0.001); assert.ok(Math.abs(x.duration / was.duration - 0.55) < 0.05, `${x.duration}`)
  assert.equal(x.show.from, 0); assert.equal(x.show.to, y.show.from); assert.equal(y.show.to, was.duration); assert.equal(film().captions.filter((c: any) => [x.id, y.id].includes(c.sceneId)).map((c: any) => c.text).join(' '), cuts)
  assert.equal(film().audio.filter((c: any) => [x.id, y.id].includes(c.sceneId) && c.kind === 'narration').length, 2); assert.ok(fs.existsSync(s.file(id, `previews/${y.id}/r1/00.jpg`)) || fs.existsSync(s.file(id, `history/scenes/${y.id}/r1.html`)), 'the second half has a drawing of its own to go on with')
  await newest(s.page); const at = async (t: number) => s.page.film.evaluate((v) => { const w = window as any; w.RM.seek?.(v); return w.RM.elements(document.querySelector('[data-scene]') ? undefined : undefined) }, t).catch(() => null); void at
})
test('the picture runs on over a cut as if there was none', async () => {
  // The man walks through the whole first scene. Where he is just before and just after the cut has to fit together.
  const [x] = film().scenes; const pos = async (t: number) => { await call(s.page, 'app.info'); await s.page.evaluate((v) => { const f = document.querySelector<HTMLIFrameElement>('.screen iframe[data-on]')!; f.contentWindow!.postMessage({ rm: 1, type: 'seek', t: v }, '*') }, t); await s.page.waitForTimeout(160); return s.page.film.evaluate((v) => { const w = window as any; const e = ['scene-001', ...Array.from({ length: 9 }, (_, i) => `scene-00${i + 2}`)].map((k) => { try { return w.RM.elements(k) } catch { return [] } }).flat().filter((b: any) => b.id === 'the-man' && b.w > 0); void v; return e.map((b: any) => Math.round(b.x)) }, t) }
  const before = await pos(x.duration - 0.05); const behind = await pos(x.duration + 0.05); assert.ok(before.length && behind.length)
  const close = before.some((a: number) => behind.some((b: number) => b >= a - 3 && b - a < 40)); assert.ok(close, `${before} then ${behind}`)
})
test('S cuts at the playhead, the ruler shows it, and undo makes one scene of two', async () => {
  await undo(); await until(() => names().length === 5, 'one scene again'); await s.page.keyboard.press('Home'); assert.ok(await s.page.getByRole('button', { name: 'Cut here' }).isDisabled(), 'there is nothing to cut at the very beginning')
  const l = await box('.cr-film'); const total = film().scenes.reduce((n: number, x: any) => n + x.duration, 0); await s.page.mouse.click(l.x + l.width * ((film().scenes[0].duration + film().scenes[1].duration / 2) / total), l.y + 50)
  await until(async () => !(await s.page.getByRole('button', { name: 'Cut here' }).isDisabled()), 'a place to cut'); await s.page.keyboard.press('s'); await until(() => names()[2] === 'Two tickets, part 2', 'the cut'); assert.equal(await s.page.locator('.ruler-scene').count(), 6)
  await until(async () => /part 2/.test(await s.page.locator('.cr-card h2').innerText()), 'the playhead stays, and the half under it is selected'); await undo(); await until(() => names().length === 5, 'undo')
})
test('in the Studio a scene is cut with S and trimmed at its left edge', async () => {
  await view(s.page, 'Studio'); const clip = await box('.scene-clip[aria-label^="Scene 2"]'); await s.page.locator('.scene-clip[aria-label^="Scene 2"]').click(); const was = film().scenes[1]
  const gx = clip.x + 3; const gy = clip.y + 40; const px = (clip.width + 1) / was.duration; await drag([gx, gy], [gx + px, gy]); await until(() => film().scenes[1].duration < was.duration - 0.5, 'the shorter scene')
  const now = film().scenes[1]; assert.ok(Math.abs(was.duration - now.duration - now.show.from) < 0.01, 'what is gone is its beginning'); assert.ok(film().audio.find((x: any) => x.sceneId === now.id).offset > 0.4, 'and the beginning of its voice')
  const skip = s.page.getByRole('textbox', { name: 'Skip from its beginning' }); await until(async () => Math.abs(Number(await skip.inputValue()) - now.show.from) < 0.02, 'the same number in the inspector'); await skip.fill('0'); await skip.blur(); await until(() => Math.abs(film().scenes[1].duration - was.duration) < 0.02, 'all of it again')
  const c = await box('.scene-clip[aria-label^="Scene 3"]'); const r = await box('.ruler'); await s.page.mouse.click(c.x + c.width / 2, r.y + 10); await s.page.locator('.tl-scroll').click({ force: true }).catch(() => {}); await s.page.keyboard.press('s'); await until(() => names().length === 6, 'the cut'); await s.page.keyboard.press('Control+z'); await until(() => names().length === 5, 'undo'); await view(s.page, 'Cutting Room')
})
test('a cut scene that Claude draws again is drawn for what is seen, and the earlier drawing comes back with its cut', async () => {
  const from = film().scenes[0].duration; await call(s.page, 'project.op', { id, op: { type: 'scene.cut', id: 'scene-002', at: from + film().scenes[1].duration / 2 } }); await until(() => names().length === 6, 'the cut'); const half = film().scenes[2]; assert.equal(half.of, 'scene-002'); assert.ok(half.heard.length, 'it knows the words it was drawn for')
  await until(async () => (await s.page.locator('.cr-hook').count()) === 6, 'the strip'); const [a, b] = await on(3, 0.5); await s.page.mouse.click(a, b); await s.page.getByRole('button', { name: `Actions for ${half.name}` }).click(); await s.page.getByRole('menuitem', { name: 'Draw again' }).click(); await until(() => film().scenes[2].rev === 2, 'the new drawing', 20000); await settled(s.page)
  const now = film().scenes[2]; assert.equal(now.show, undefined, 'all of the new drawing is seen'); assert.ok(Math.abs(now.authored - half.duration) < 0.01 && Math.abs(now.duration - half.duration) < 0.01); assert.equal(film().scenes[1].rev, 1, 'the other half is left alone')
  await s.page.getByRole('button', { name: `Actions for ${half.name}` }).click(); await s.page.getByRole('menuitem', { name: 'Earlier versions' }).click(); await s.page.getByRole('button', { name: 'Use this one' }).click(); await until(() => film().scenes[2].rev === 1, 'the earlier drawing'); assert.deepEqual(film().scenes[2].show, half.show)
})
test('a long film hangs there chapter by chapter, and a strip can go into another one', async () => {
  await openFilm(s.page, 'The long one'); await view(s.page, 'Cutting Room'); const l = () => s.project('long-story'); const each = () => l().chapters.map((c: any, i: number) => { const a = l().scenes.findIndex((x: any) => x.id === c.scene); const z = l().chapters[i + 1] ? l().scenes.findIndex((x: any) => x.id === l().chapters[i + 1].scene) : l().scenes.length; return z - a })
  assert.deepEqual(each(), [3, 3, 3, 3, 3]); assert.equal(await s.page.locator('.cr-reel').count(), 4); assert.equal(await s.page.locator('.cr-hook').count(), 3)
  await s.page.getByRole('button', { name: /^Open chapter 3/ }).click(); await until(async () => /The briefcase/.test(await s.page.locator('.cr-card h2').innerText()), 'the third chapter'); assert.equal(await s.page.locator('.cr-reel').count(), 4)
  const h = await box('.cr-hook[data-hang="scene-008"]'); const r = await box('.cr-reel[data-chapter="0"] > i'); await drag([h.x, h.y + 60], [r.x + r.width / 2, r.y + r.height / 2]); await until(() => each()[0] === 4, 'the strip in the first chapter'); assert.deepEqual(each(), [4, 3, 2, 3, 3]); await undo(); await until(() => each()[0] === 3, 'undo')
  await s.page.getByRole('radio', { name: 'Chapter' }).click(); await until(async () => (await s.page.locator('.ruler-scene').count()) === 3, 'only this chapter on the ruler')
  await view(s.page, 'Marked Script'); await s.page.locator('.ms-tabs').getByRole('button', { name: /^Chapter 5/ }).click(); await until(async () => (await s.page.locator('article[data-on]').getAttribute('data-scene')) === 'scene-013', 'the fifth chapter'); await view(s.page, 'Cutting Room')
})
test('a film that is only half drawn is shown as it is, in every mode', async () => {
  await openFilm(s.page, 'Half drawn'); assert.match(await s.page.locator('.band').innerText(), /Stopped with 3 scenes left to draw[\s\S]*Continue/)
  await view(s.page, 'Cutting Room'); assert.equal(await s.page.locator('.cr-tag').count(), 3); assert.equal(await s.page.locator('.cr-tag[data-state="failed"]').count(), 1); await s.page.locator('.cr-tag').first().click(); await until(async () => /Nobody sat down that night/.test(await s.page.locator('.cr-card').innerText()), 'its words')
  assert.match(await s.page.locator('.waiting').innerText(), /Two tickets[\s\S]*An empty chair in the rain/)
  await view(s.page, 'Marked Script'); assert.match(await s.page.locator('article[data-scene="scene-002"]').innerText(), /An empty chair in the rain[\s\S]*Nobody sat down that night/); assert.match(await s.page.locator('article[data-scene="scene-004"]').innerText(), /Not drawn[\s\S]*The drawing kept breaking/)
  await view(s.page, 'Point and Say'); await s.page.locator('.ps-scene button[aria-label^="Scene 4"]').click(); assert.match(await s.page.locator('.waiting').innerText(), /This scene could not be drawn[\s\S]*The drawing kept breaking[\s\S]*Try again/); assert.ok(await s.page.getByRole('button', { name: 'Export', exact: true }).isDisabled())
  // A plan can be talked about before anything is drawn.
  await s.page.keyboard.press('n'); await s.page.locator('.ps-bubble textarea').fill('a wet chair'); await s.page.keyboard.press('Enter'); await until(() => s.project('half-story').wishes?.[0]?.sceneId === 'scene-004', 'a note about the plan')
})
test('nothing went wrong in the window', () => assert.deepEqual(s.errors.filter((e) => !/404/.test(e)), []))
