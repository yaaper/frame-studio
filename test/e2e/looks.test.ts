import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { findLooks, styleById } from '../../src/shared/styles.ts'
import { allFilms, call, film, openFilm, plant, studio } from './helpers.ts'

let s: Awaited<ReturnType<typeof studio>>
const NEW = ['living-scrapbook', 'paper-theatre', 'cartoon-world', 'stickman', 'pencil-sketch', 'chalkboard', 'miniature-set', 'collage-desk', 'storybook', 'one-line']
const line = 'Sailors loved almost any cargo. But never, ever bananas.'
before(async () => { s = await studio((h) => { for (const k of NEW) plant(h, k, [6, 3], { captions: [{ id: 'c1', text: line, sceneId: null, start: 0.5, duration: 4 }] }) }) })
after(() => s.close())
/** The window puts a film that was just opened on its moment, with a message. A test that is quicker than that message would be moved back again. */
const open = async (k: string) => { await openFilm(s.page, k); await film(s.page).evaluate(() => new Promise<void>((ok) => { addEventListener('message', (e) => { if (e.data === 'placed') ok() }); postMessage('placed', '*') })) }
const at = (t: number) => film(s.page).evaluate(async (t) => { await (window as any).RM.film.ready; (window as any).RM.film.seek(t); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))) }, t)
const pixels = async () => { const f = path.join(s.home, 'x.png'); await s.shoot(f, '.screen'); return execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-vf', 'scale=108:192:flags=area', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']) }
const gap = (a: Buffer, b: Buffer) => a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length
const caption = () => film(s.page).evaluate(() => {
  const p = [...document.querySelectorAll<HTMLElement>('.caption')].find((e) => getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none' && Number(getComputedStyle(e).opacity) > 0)?.querySelector('p')
  if (!p) return null
  const r = p.getBoundingClientRect()
  return { text: p.textContent, words: [...p.querySelectorAll('span')].map((e) => [e.textContent, getComputedStyle(e).color]), left: r.left, right: r.right, wide: innerWidth, rest: getComputedStyle(p).color }
})
const hex = (c: string) => `rgb(${[1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)).join(', ')})`

for (const k of NEW) test(`${styleById(k).name} opens, moves, and draws any moment the same way twice`, async () => {
  await open(k)
  await at(3); const a = await pixels()
  await at(0.4); const b = await pixels()
  await at(5.2); await at(3); const again = await pixels()
  assert.ok(gap(a, b) > 0.4, `barely moves (${gap(a, b).toFixed(2)})`)
  assert.ok(gap(a, again) < 0.35, `differs after seeking (${gap(a, again).toFixed(2)})`)
  const els = await film(s.page).evaluate(() => (window as any).RM.elements('scene-001').map((e: any) => e.id))
  assert.ok(els.length >= 2, `only ${els} can be picked`)
  assert.deepEqual(s.errors.filter((e) => !/404/.test(e)), [])
  await allFilms(s.page)
})
test('spoken captions show a few words, light the one being said, and say all of them in order', async () => {
  await open('cartoon-world')
  const lit: string[] = []
  for (let t = 0.52; t < 4.48; t += 0.06) {
    await film(s.page).evaluate((t) => (window as any).RM.film.seek(t), t)
    const c = (await caption())!
    assert.ok(c.words.length <= 4 && c.left >= 0 && c.right <= c.wide, JSON.stringify(c))
    const on = c.words.filter((w) => w[1] === hex(styleById('cartoon-world').captionAccent))
    assert.equal(on.length, 1, `one word at ${t.toFixed(2)}: ${JSON.stringify(c)}`)
    if (lit.at(-1) !== on[0][0]) lit.push(on[0][0]!)
  }
  assert.equal(lit.join(' '), line)
  await film(s.page).evaluate(() => (window as any).RM.film.seek(5))
  assert.equal(await caption(), null)
  await call(s.page, 'project.op', { id: 'demo-cartoon-world', op: { type: 'caption.style', patch: { accent: '#00ff88' } } })
  await s.page.waitForFunction(() => document.querySelector('.screen iframe[data-on]')?.getAttribute('src')?.endsWith(`v=${(window as any).live?.film}`))
  await at(1); assert.ok((await caption())!.words.some((w) => w[1] === 'rgb(0, 255, 136)'))
  await allFilms(s.page)
})
test('paper captions lay down one slip for each word as it is said', async () => {
  await open('paper-theatre')
  const slips = () => film(s.page).evaluate(() => { const p = [...document.querySelectorAll<HTMLElement>('.caption')].find((e) => getComputedStyle(e).display !== 'none')?.querySelector('p'); return [...(p?.querySelectorAll('span') ?? [])].map((e) => [e.textContent, Number(getComputedStyle(e).opacity) > 0, getComputedStyle(e).backgroundColor] as const) })
  let most = 0; const said: string[] = []
  for (let t = 0.52; t < 4.48; t += 0.06) {
    await film(s.page).evaluate((t) => (window as any).RM.film.seek(t), t)
    const l = await slips(); const on = l.filter((x) => x[2] === hex(styleById('paper-theatre').captionAccent))
    assert.equal(on.length, 1, JSON.stringify(l)); assert.ok(on[0][1], 'the word being said is on the table')
    most = Math.max(most, l.filter((x) => !x[1]).length)
    if (said.at(-1) !== on[0][0]) said.push(on[0][0]!)
  }
  assert.equal(said.join(' '), line); assert.ok(most > 0, 'words that are not said yet wait')
  await allFilms(s.page)
})
test('a hand that reaches is where it should be, however the body moves', async () => {
  await open('paper-theatre')
  // The point his hand goes to, and the joint that belongs to it, straight from the figure.
  const off = await film(s.page).evaluate(() => { const RM = (window as any).RM; const g = RM.live.get('scene-001').host.querySelector('[data-el="keeper"]').__fig; return [3.0, 3.05, 3.1].map((t) => { RM.film.seek(t); const [x, y] = g.joints.handR; return Math.hypot(x - 634, y - 1086) }) })
  for (const d of off) assert.ok(d < 3, `the hand is ${off.map((x: number) => x.toFixed(1))} px from the cup`)
  await allFilms(s.page)
})
test('picking a look told by a voice turns narration on, and never overrules the person', async () => {
  await s.page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'New film', exact: true }).click()
  await s.page.getByRole('button', { name: 'More settings' }).click()
  const voice = s.page.getByRole('switch', { name: /Narration/ })
  const look = (n: string) => s.page.getByRole('radio', { name: n, exact: true }).click({ force: true })
  const on = () => voice.isChecked()
  await look('Ink line'); assert.equal(await on(), false)
  await look('Stickman'); assert.equal(await on(), true)
  await voice.click(); assert.equal(await on(), false)
  await look('Paper theatre'); assert.equal(await on(), false)
  assert.equal(await s.page.getByRole('radio', { name: 'Cartoon world', exact: true }).count(), 0, 'a retired look is not offered')
})
test('the looks of one kind can be picked for a new film', async () => {
  await s.page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'New film', exact: true }).click()
  await s.page.locator('.look-line select').selectOption('Miniature sets')
  await s.page.waitForFunction((n) => document.querySelectorAll('.looks .look').length === n, findLooks('', 'Miniature sets').length)
  await s.page.getByRole('radio', { name: 'Miniature set', exact: true }).click()
  await s.page.locator('.look-line select').selectOption('')
  // The list is long. It shows the one that was picked, and the page does not grow with it.
  const seen = await s.page.evaluate(() => { const b = document.querySelector('.looks')!.getBoundingClientRect(); const o = document.querySelector('.look[data-on]')!.getBoundingClientRect(); return { on: document.querySelector('.look[data-on] span')!.textContent, inside: o.top >= b.top - 2 && o.top < b.bottom, high: b.height } })
  assert.deepEqual([seen.on, seen.inside, seen.high < 320], ['Miniature set', true, true]); await allFilms(s.page)
})
test('the Looks page finds a look by words and by kind', async () => {
  await s.page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Looks', exact: true }).click()
  const cards = () => s.page.evaluate(() => [...document.querySelectorAll('.look-card h2')].map((e) => e.textContent!))
  const all = (await cards()).length
  await s.page.locator('[aria-label="Find a look"]').fill('journey map')
  await s.page.waitForFunction(() => document.querySelectorAll('.look-card').length < 5)
  assert.ok((await cards()).includes('War table'))
  await s.page.locator('[aria-label="Find a look"]').fill('zzz'); await s.page.waitForFunction(() => !document.querySelector('.look-card'))
  await s.page.locator('[aria-label="Find a look"]').fill('')
  await s.page.locator('[aria-label="Kind of look"]').selectOption('Maps'); await s.page.waitForFunction((n) => document.querySelectorAll('.look-card').length === n, findLooks('', 'Maps').length)
  await s.page.locator('[aria-label="Kind of look"]').selectOption(''); await s.page.waitForFunction((n) => document.querySelectorAll('.look-card').length === n, all)
  await allFilms(s.page)
})
test('things in a set with real light can be clicked and changed', async () => {
  await open('miniature-set'); await at(3.7)
  const box = () => film(s.page).evaluate(() => (window as any).RM.elements('scene-001').find((e: any) => e.id === 'safe'))
  const was = await box(); assert.ok(was.w > 100 && was.h > 100, JSON.stringify(was))
  const a = await pixels()
  await film(s.page).evaluate(() => { const w = window as any; w.RM.override('scene-001', 'safe', { x: 300 }); w.RM.film.seek(w.RM.film.time) })
  const now = await box(); assert.ok(Math.abs(now.x - was.x - 300) < 4, `${was.x} ${now.x}`); assert.ok(gap(a, await pixels()) > 0.5)
  await allFilms(s.page)
})
test('leaving the Looks page while its examples still load never freezes the window', async () => {
  const go = (n: string) => s.page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: n, exact: true }).click()
  await allFilms(s.page)
  for (const stay of [0, 150, 400, 600]) { await go('Looks'); await s.page.waitForTimeout(stay); await go('New film') }
  await go('Looks'); await s.page.waitForTimeout(500)
  // Video players made the page engine hang here. The examples are moving pictures instead.
  assert.equal(await s.page.locator('video').count(), 0)
  assert.ok(await s.page.locator('.look-card img').first().evaluate((e) => e.complete && e.naturalWidth > 0))
})
