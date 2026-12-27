// Opens every screen at the usual and the smallest window size, in the light and in the dark version, and measures what goes wrong
// most often: content past the edge or cut off, controls under something else, unnamed buttons, targets that are too small, weak
// contrast, repeated ids. The pages without a film are looked at in the colours of all four modes.
// node test/ui-check.ts [folder for pictures] [1920x1080,1366x768,1080x680] [light,dark]
import fs from 'node:fs'
import path from 'node:path'
import { allFilms, call, openFilm, plant, studio, view, type Mode } from './e2e/helpers.ts'
import { plantResults, plantStory } from './stories.ts'

const [tall, wide, plan, small] = ['The dark suit', 'The man who jumped', 'Only a plan', 'kinetic-type']
const change = (home: string, id: string, fn: (p: any) => object) => { const f = path.join(home, 'videos/Projects', id, 'project.json'); const p = JSON.parse(fs.readFileSync(f, 'utf8')); fs.writeFileSync(f, JSON.stringify({ ...p, ...fn(p) })) }
const note = (id: string, sceneId: string | null, text: string, more = {}) => ({ id, at: 1, sceneId, text, state: 'written', ...more })
// The input method of the desktop would swallow some of the keys that are pressed here.
process.env.GTK_IM_MODULE = 'gtk-im-context-simple'
const s = await studio((h) => {
  // Notes in every state they can rest in, a title over the film, a scene that needs a look, and one in the bin.
  const a = plantStory(h, { scenes: 9, more: {
    wishes: [note('w1', 'scene-001', 'he should look back once', { t: 1, element: 'the-man', spot: { x: 0.47, y: 0.6, w: 0, h: 0 } }), note('w2', 'scene-001', 'almost in a whisper', { t: 0.5, words: { from: 1, to: 3, text: 'looked twice at' } }), note('w3', 'scene-002', 'closer, and a little darker', { t: 0.8, state: 'done', reply: 'The camera stands closer to him now, and the light is lower.', changes: [{ sceneId: 'scene-002', from: 1, to: 2 }] }), note('w4', 'scene-003', 'more rain', { state: 'failed', reply: 'The new drawing did not work, so it was not used.' }), note('w5', null, 'a little slower everywhere')] as never,
    layers: [{ id: 'title', kind: 'text', name: 'Title', text: 'Your title', file: null, start: 0, duration: 3, x: 540, y: 340, width: 900, fontSize: 96, font: 'Reel Wide', color: '#ffffff', rotation: 0, opacity: 1, enter: 'rise', weight: 700, align: 'center', stroke: null, strokeWidth: 8, background: null, hidden: false, locked: false }] as never } })
  const [rest, last] = [(l: any[]) => l.filter((x) => x.sceneId !== 'scene-009'), 8]
  // Scenes that were changed, once to four times, so that every colour of the script's pages is there.
  const revs = [1, 2, 3, 4, 5]
  for (const [i, rev] of revs.entries()) for (let r = 2; r <= rev; r++) for (const e of ['html', 'json']) { const at = path.join(h, 'videos/Projects', a, 'history/scenes', `scene-00${i + 1}`); fs.copyFileSync(path.join(at, `r1.${e}`), path.join(at, `r${r}.${e}`)) }
  change(h, a, (p) => ({ scenes: p.scenes.slice(0, last).map((x: any, i: number) => ({ ...x, rev: revs[i] ?? 1, ...(i === 3 ? { state: 'review', problems: ['The title is close to the edge'] } : {}) })), bin: [{ scene: p.scenes[last], home: last }], audio: rest(p.audio), captions: rest(p.captions) }))
  plantStory(h, { wide: true, scenes: 15 })
  change(h, plantStory(h, { id: 'only-a-plan', name: plan, scenes: 5, voice: false }), (p) => ({ gen: { ...p.gen, stage: 'plan' }, scenes: p.scenes.map((x: any, i: number) => ({ ...x, rev: 0, elements: [], ...(i === 2 ? { state: 'failed', problems: ['The drawing did not hold together.'] } : { state: 'planned' }) })) }))
  plantResults(h)
  plant(h, 'kinetic-type', [1, 1], { publish: { title: 'A square went for a walk', description: 'A yellow square crosses an empty frame.', tags: ['square', 'yellow'], question: 'Where would you have gone?' } })
})
const page = s.page
page.setDefaultTimeout(4000)
const nav = (n: string) => () => page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: n, exact: true }).click()
const press = (n: string) => page.getByRole('button', { name: n, exact: true }).click()
const radio = (n: string) => page.getByRole('radio', { name: n, exact: true }).click()
const mode = (n: Mode | 'Studio') => () => view(page, n)
const tab = async (n: string) => { const t = page.getByRole('tab', { name: n, exact: true }); if ((await t.getAttribute('aria-selected')) !== 'true') await t.click() }
const item = async (menu: string, n: string) => { await page.locator('.su-menus > button', { hasText: menu }).click(); await page.getByRole('menuitem', { name: n, exact: true }).click() }
const away = () => page.keyboard.press('Escape')
/** The same story is not checked twice, so every round brings another one. */
let round = 0
type View = [string, () => Promise<unknown>]
const directing = (name: string): View[] => (['Point and Say', 'Marked Script', 'Cutting Room'] as const).map((m): View => [`${m}, ${name}`, mode(m)])
const settings = async (t: string) => { await nav('Settings')(); await page.getByRole('navigation', { name: 'Settings' }).getByRole('button', { name: t, exact: true }).click() }
/** The pages wear the colours of the mode the last film was in. The Studio has no side bar, so they are reached through Find there. */
const pages = (m: Mode | 'Studio'): View[] => ([
  ['All films', async () => { await allFilms(page); await openFilm(page, tall); await view(page, m); await allFilms(page) }],
  ['New film', async () => { await page.evaluate(() => localStorage.setItem('more', 'off')); await nav('New film')() }], ['New film, more settings', () => press('More settings')],
  ['Research and check', async () => { await nav('New film')(); await page.locator('.story').fill('Scene 1: A yellow square stands at a door.\nNarrator: Hello and welcome. Nobody had opened it for years, and everybody in the village knew why. As I said, it was a square.\nScene 2: It knocks.\nNarrator: It was at that point in time that it knocked.\nNarrator: So yeah, that\'s it.\nScene 3: Round ' + ++round); await press('Research and check'); await page.locator('.chk').waitFor() }], ['Research and check, with changes', async () => { await press('Use all 3 changes'); await radio('What is there now').catch(() => {}); await page.locator('.chk-hooks input').nth(2).click() }], ['Research and check, the end', () => page.locator('.chk-found').evaluate((e) => { e.scrollTop = 9999; return true })], ['New film, checked', () => press('Back to the story')],
  ['Looks', nav('Looks')], ['Results', nav('Results')], ['Results, what the kinds mean', () => page.locator('.results summary').click()], ['Results, a film made elsewhere', () => press('Add a film made elsewhere')], ['Results, closed again', () => press('Cancel')], ['Library', nav('Library')], ...['Sound effects', 'Voice', 'Pictures', 'Scenes'].map((k): View => [`Library, ${k}`, () => radio(k)]),
  ...['Storage', 'New films', 'Export', 'Workspace', 'Claude', 'Voice and pictures', 'Performance', 'Shortcuts', 'Help'].map((t): View => [`Settings, ${t}`, () => settings(t)])
] as View[]).map(([n, open]) => [`${n} (${m})`, open])
const views: View[] = [
  ...(['Marked Script', 'Cutting Room', 'Studio', 'Point and Say'] as const).flatMap(pages),
  ['Point and Say', async () => { await openFilm(page, tall); await view(page, 'Point and Say') }],
  ['Point and Say, writing a note', async () => { const b = await page.locator('.ps-pins').boundingBox(); await page.mouse.click(b.x + b.width * 0.7, b.y + b.height * 0.72); await page.locator('.ps-bubble').waitFor() }],
  ['Point and Say, the menu of a scene', async () => { await away(); await page.locator('.ps-scene').nth(1).hover(); await press('Actions for Two tickets'); await page.locator('.menu-list').waitFor() }],
  ['Find anything', async () => { await away(); await page.keyboard.press('Control+k'); await page.locator('.find').waitFor() }],
  ['Marked Script', async () => { await away(); await view(page, 'Marked Script') }], ['Marked Script, a word that was found', async () => { await page.locator('.ms-find input').fill('the'); await page.locator('.w[data-hit=now]').waitFor() }],
  ...[2, 3, 4, 5].map((n): View => [`Marked Script, a page of colour ${n - 1}`, () => page.locator(`article[data-scene=scene-00${n}]`).evaluate((e) => { e.scrollIntoView({ block: 'center' }); return true })]),
  ['Marked Script, writing a mark', async () => { await page.locator('.ms-find input').fill(''); await press('This moment') }],
  ['Cutting Room', mode('Cutting Room')], ['Cutting Room, writing on tape', () => page.keyboard.press('n')], ['Cutting Room, the bin', async () => { await away(); await page.locator('.cr-bin').click(); await page.locator('.cr-binlist li').waitFor() }],
  ['Cutting Room, deleting for good', async () => { await press('Delete A smile for good'); await page.getByRole('dialog', { name: /for good/ }).waitFor() }],
  ['Studio, Scenes', async () => { await away(); await view(page, 'Studio'); await tab('Scenes') }], ...['Script', 'Media', 'Audio', 'Assets', 'Layers'].map((t): View => [`Studio, ${t}`, () => tab(t)]),
  ['Studio, a title', () => page.locator('.layer-name').first().click()], ['Studio, a part', () => page.locator('.layer-row', { hasText: 'briefcase' }).locator('.layer-name').click()],
  ['Studio, a sound', () => page.locator('.clip[data-tone=narration]').first().click()],
  ['Studio, the whole film', () => press('Select nothing')], ['Studio, a menu', async () => { await page.locator('.su-menus > button', { hasText: 'Scene' }).click(); await page.locator('.menu-list').waitFor() }],
  ['Export', async () => { await away(); await press('Export') }],
  ['Export, done', async () => { await press('Back to the film'); await openFilm(page, small); await press('Export'); await press('Last export'); await page.locator('.ex-run[data-stage=done]').waitFor() }],
  ['Wide film', async () => { await press('Back to the film'); await openFilm(page, wide) }], ...directing('wide'), ['Studio, wide', mode('Studio')], ['Export, wide', () => press('Export')],
  ['Plan', async () => { await press('Back to the film'); await allFilms(page); await press(`Open ${plan}`); await page.locator('.band').waitFor() }], ...directing('only a plan'),
  ['Renaming a film', async () => { await press(`${plan}, film menu`); await page.getByRole('menuitem', { name: 'Rename' }).click(); await page.getByRole('dialog').waitFor() }]
]
const measure = () => page.evaluate(() => {
  const out: string[] = []
  const [W, H] = [innerWidth, innerHeight]
  const css = (e: Element) => getComputedStyle(e)
  const line = (e: Element | null) => { const l: Element[] = []; for (; e; e = e.parentElement) l.push(e); return l }
  /** How much of an element is left when everything around it fades it. */
  const solid = (e: Element) => line(e).reduce((n, x) => n * Number(css(x).opacity), 1)
  const seen = (e: Element) => { const r = e.getBoundingClientRect(); const c = css(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && Number(c.opacity) > 0.05 && r.bottom > 0 && r.top < H && !e.closest('.sr, [inert]') }
  const say = (e: Element) => `${e.tagName.toLowerCase()}${typeof e.className === 'string' && e.className ? `.${e.className.split(' ')[0]}` : ''} “${(e.getAttribute('aria-label') ?? e.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 34)}”`
  const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  const rgba = (c: string) => { g.clearRect(0, 0, 1, 1); g.fillStyle = '#010203'; g.fillStyle = c; if (g.fillStyle === '#010203') out.push(`a colour that cannot be read: ${c}`); g.fillRect(0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255] }
  const lum = (c: number[]) => { const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]) }
  const over = (top: number[], at: number[]) => at.map((v, i) => v * (1 - top[3]) + top[i] * top[3])
  /** Every colour that can lie behind an element. A gradient counts with each of its colours, and nothing is known about a picture. */
  const behind = (e: Element | null) => {
    const stack: number[][][] = []
    for (const x of line(e)) { const c = css(x); if (c.backgroundImage !== 'none') { if (!c.backgroundImage.includes('gradient')) return null; stack.push((c.backgroundImage.match(/(?:rgba?|hsla?|okl\w+|la?b|lch|color)\([^()]*\)|#[0-9a-f]{3,8}\b/gi) ?? []).map(rgba)) } const b = rgba(c.backgroundColor); if (b[3] > 0) stack.push([b]); if (b[3] === 1) break }
    let at = [[255, 255, 255]]
    for (const l of stack.reverse()) at = [...new Map(at.flatMap((b) => l.map((c) => over(c, b))).map((c) => [c.map(Math.round).join(), c])).values()]
    return at
  }
  const contrast = (e: Element, color: string) => { const grounds = behind(e); if (!grounds) return 21; const f = rgba(color); f[3] *= solid(e); return Math.min(...grounds.map((b) => { const [x, y] = [lum(over(f, b)), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) })) }
  /** What is left of an element after every box around it has cut it, and whether something is lost that nobody can scroll to. */
  const room = (e: Element) => {
    const r = e.getBoundingClientRect(); const v = [r.left, r.top, r.right, r.bottom]; let lost = ''; let pos = css(e).position
    for (let p = e.parentElement; p && p !== document.body && pos !== 'fixed'; p = p.parentElement) {
      const c = css(p); if (pos === 'absolute' && c.position === 'static' && c.transform === 'none') continue
      pos = c.position; const b = p.getBoundingClientRect(); const [x, y] = [b.left + p.clientLeft, b.top + p.clientTop]; const edge = [x, y, x + p.clientWidth, y + p.clientHeight]
      for (const [i, how, can] of [[0, c.overflowX, p.scrollWidth > p.clientWidth + 1], [1, c.overflowY, p.scrollHeight > p.clientHeight + 1]] as const) {
        if (how === 'visible') continue
        if (!(can && /auto|scroll/.test(how)) && (v[i] < edge[i] - 2 || v[i + 2] > edge[i + 2] + 2)) lost ||= `cut off by ${say(p)}`
        v[i] = Math.max(v[i], edge[i]); v[i + 2] = Math.min(v[i + 2], edge[i + 2])
      }
    }
    if (v[2] <= v[0] || v[3] <= v[1]) return { lost, v: null }
    if (v[0] < -1 || v[1] < -1 || v[2] > W + 1 || v[3] > H + 1) lost ||= 'past the edge'
    return { lost, v }
  }
  /** What lies over a point of an element. Something that was opened on top of the page may do so, and so may a bar that the page scrolls under. */
  const cover = (e: Element, x: number, y: number) => {
    const hit = document.elementFromPoint(x, y); if (!hit || e.contains(hit) || hit.contains(e) || hit.closest('.menu-list, .ps-bubble, .cr-binlist, .toasts, .ms-find')) return null
    const above = line(hit); return above.some((p) => css(p).position === 'sticky' && !p.contains(e)) ? null : { hit, above: above.slice(0, above.findIndex((p) => p.contains(e))) }
  }
  if (document.documentElement.scrollWidth > W + 1) out.push(`page is ${document.documentElement.scrollWidth - W}px too wide`)
  const top = document.querySelector('dialog[open]') ?? document.body
  for (const e of top.querySelectorAll('button, a, input, select, textarea, summary, [role=radio], [role=slider]')) {
    if (!seen(e)) continue
    const r = e.getBoundingClientRect(); const { lost, v } = room(e)
    if (lost) out.push(`${lost}: ${say(e)}`)
    const labels = [...((e as HTMLInputElement).labels ?? [])]
    // A word that is hidden in a small window is no name any more.
    const words = (e as HTMLElement).innerText?.trim()
    if (!(e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || labels.length || words || e.getAttribute('title'))) out.push(`no name: ${say(e)} ${e.outerHTML.slice(0, 110)}`)
    if (/BUTTON|^A$/.test(e.tagName) && !e.matches('.box, p .text-btn') && (r.width < 24 || r.height < 20)) out.push(`small target ${Math.round(r.width)}×${Math.round(r.height)}: ${say(e)}`)
    const off = e.closest('[disabled], [aria-disabled=true]')
    if (!off && e.matches('button') && !words && e.querySelector('svg') && solid(e) > 0.05 && contrast(e, css(e).color) < 3) out.push(`contrast ${contrast(e, css(e).color).toFixed(1)} of a picture button: ${say(e)}`)
    if (!off && e.matches('select, textarea, input:not([type]), input[type=text], input[type=search]')) { const f = e as HTMLInputElement; const c = f.value ? css(e).color : f.placeholder ? getComputedStyle(e, '::placeholder').color : ''; if (c && contrast(e, c) < 4.5) out.push(`contrast ${contrast(e, c).toFixed(1)} ${f.value ? 'in' : 'of the example in'} a field: ${say(e)}`) }
    // What a person opened on top of the page may lie over it, and so may the buttons of a note that can be pressed as a whole.
    if (!v || solid(e) < 0.05 || css(e).pointerEvents === 'none' || e.matches('.ps-go') || (v[2] - v[0]) * (v[3] - v[1]) < r.width * r.height * 0.6) continue
    const c = cover(e, (Math.max(0, v[0]) + Math.min(W, v[2])) / 2, (Math.max(0, v[1]) + Math.min(H, v[3])) / 2)
    if (c && !labels.some((l) => l.contains(c.hit))) out.push(`under ${say(c.hit)}: ${say(e)}`)
  }
  // A list goes up and down. When it can also be pushed sideways, something in it is too wide. The timeline is meant to do both.
  for (const e of top.querySelectorAll('*')) { const by = e.scrollWidth - e.clientWidth; if (by > 1 && !e.matches('.tl-scroll, textarea, pre, select') && /auto|scroll/.test(css(e).overflowX) && /auto|scroll/.test(css(e).overflowY) && seen(e) && e.scrollHeight > e.clientHeight + 1) out.push(`${by}px too wide inside: ${say(e)}`) }
  const walk = document.createTreeWalker(top, NodeFilter.SHOW_TEXT)
  const done = new Set<Element>()
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const e = n.parentElement!
    if (!n.textContent!.trim() || done.has(e) || !seen(e) || solid(e) < 0.05 || e.closest('[disabled], [aria-disabled=true], [data-off], option, svg, .scene-clip')) continue
    done.add(e)
    const c = css(e); const ratio = contrast(e, c.color); const px = parseFloat(c.fontSize)
    if (ratio < (px >= 24 || (px >= 18.66 && Number(c.fontWeight) >= 700) ? 3 : 4.5)) out.push(`contrast ${ratio.toFixed(1)}: ${say(e)}`)
    // The name on a clip ends where the clip ends.
    if (c.display === 'inline' || e.closest('.clip')) continue
    const { lost, v } = room(e); if (lost) out.push(`text ${lost}: ${say(e)}`)
    // Each line of the text is looked at in six places. Only what cannot be seen through hides it.
    const words = document.createRange(); words.selectNodeContents(e)
    const hides = (p: Element, x: number, y: number) => { const b = p.getBoundingClientRect(); return x > b.left && x < b.right && y > b.top && y < b.bottom && solid(p) > 0.2 && (rgba(css(p).backgroundColor)[3] > 0.2 || css(p).backgroundImage !== 'none' || /IMG|CANVAS|IFRAME/.test(p.tagName)) }
    const hidden = v && !e.matches('button') && [...words.getClientRects()].flatMap((q) => [0.1, 0.5, 0.9].flatMap((k) => [0.3, 0.7].map((j) => [q.left + q.width * k, q.top + q.height * j]))).filter(([x, y]) => x > v[0] && x < v[2] && y > v[1] && y < v[3]).map(([x, y]) => { const c = cover(e, x, y); return c?.above.some((p) => hides(p, x, y)) ? c : null }).find(Boolean)
    if (hidden) out.push(`text under ${say(hidden.hit)}: ${say(e)}`)
    const [x, y] = [e.scrollWidth > e.clientWidth + 2, e.scrollHeight > e.clientHeight + 4]
    if ((x && c.overflowX === 'visible' && e.getBoundingClientRect().left + e.scrollWidth > W) || (x && /hidden|clip/.test(c.overflowX) && c.textOverflow !== 'ellipsis') || (y && /hidden|clip/.test(c.overflowY) && c.getPropertyValue('-webkit-line-clamp') === 'none')) out.push(`text cut: ${say(e)}`)
  }
  const ids = [...document.querySelectorAll('[id]')].map((e) => e.id); for (const i of new Set(ids.filter((x, k) => ids.indexOf(x) !== k))) out.push(`id used twice: ${i}`)
  return [...new Set(out)]
})
// The checker first has to catch faults planted on purpose.
await page.locator('.card-hit').first().waitFor()
await page.evaluate(() => { const at = 'position:fixed;left:300px;z-index:99;'; const d = document.createElement('div'); d.id = 'planted'; d.innerHTML = `<p style="${at}top:80px;color:#4a4d50;background:#242628">Too faint</p><p style="${at}top:100px;color:#8a8d90;background:linear-gradient(#111111, #ffffff)">Faint at one end</p><button style="${at}top:120px;width:12px;height:12px;padding:0;min-height:0"></button><button style="${at}top:160px;left:calc(100vw - 20px);width:90px">Beyond</button><button style="${at}top:calc(100vh - 10px);height:40px">Below</button><button style="${at}top:200px;width:80px;height:30px">Hidden</button><i style="${at}top:195px;width:90px;height:40px;background:#fff"></i><div style="${at}top:250px;width:50px;height:30px;overflow:hidden"><button style="width:120px">Too long</button></div><div style="${at}top:290px;width:50px;height:20px;overflow:hidden"><p style="width:200px">Words that go on</p></div><p style="${at}top:330px;width:90px">Half of it is lost</p><i style="${at}top:325px;left:350px;width:90px;height:40px;background:#fff"></i><section style="${at}top:370px;width:60px;height:40px;overflow:auto"><p style="width:70px;height:90px">Wide</p></section><button style="${at}top:420px;width:40px;height:30px"><span style="display:none">Unsaid</span></button>`; document.body.append(d) })
const caught = (await measure()).join('\n')
for (const k of [/contrast .*Too faint/, /contrast .*Faint at one end/, /no name/, /small target/, /past the edge: .*Beyond/, /past the edge: .*Below/, /under i.*Hidden/, /cut off by div.*Too long/, /text cut off by div.*Words/, /text under i.*Half/, /too wide inside: section/, /no name: .*Unsaid/]) if (!k.test(caught)) throw new Error(`The checker missed a planted fault: ${k}\n${caught}`)
await page.evaluate(() => document.getElementById('planted')!.remove())
console.log('checker catches all twelve planted faults')
await call(page, 'export.start', { id: 'demo-kinetic-type', options: { height: 720, fps: 24, quality: 'draft', shape: 'film', sound: true, dir: (await call(page, 'settings.get')).exportDir, name: 'checked' } })
await page.waitForFunction(() => (window as any).ex?.stage === 'done', null, { timeout: 60000 })
let bad = 0
const sizes = (process.argv[3] ?? '1920x1080,1366x768,1080x680').split(',').map((x) => x.split('x').map(Number))
if (process.argv[2]) fs.mkdirSync(process.argv[2], { recursive: true })
for (const tone of (process.argv[4] ?? 'light,dark').split(',')) for (const [w, h] of sizes) {
  await page.resize(w, h)
  await allFilms(page); await settings('Workspace'); await radio(tone === 'dark' ? 'Dark' : 'Light'); await page.waitForFunction((t) => document.documentElement.dataset.tone === t, tone)
  // A fault in the side bar is on every screen, and is told once.
  const told = new Set<string>()
  for (const [name, open] of views) {
    try { await open() } catch (e) { bad++; console.log(`${w}×${h} ${tone} ${name}: could not be opened. ${(e as Error).message.slice(0, 300)}`); continue }
    await page.waitForTimeout(420)
    const r = (await measure()).filter((x) => !told.has(x)); bad += r.length
    console.log(`${w}×${h} ${tone} ${name}: ${r.length ? '' : 'clean'}`); for (const x of r) { told.add(x); console.log(`   ${x}`) }
    if (process.argv[2]) await s.shoot(`${process.argv[2]}/${w}-${tone}-${name.toLowerCase().replaceAll(/[ ,()]+/g, '-').replace(/-$/, '')}.png`)
  }
  await away()
}
console.log(bad ? `${bad} findings` : 'no findings', '| console errors:', s.errors.filter((e) => !/404/.test(e)).length)
await s.close()
