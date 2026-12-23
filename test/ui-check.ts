// Opens every screen at the usual and the smallest window size and measures what goes wrong most often:
// content past the edge, unnamed buttons, targets that are too small, weak contrast, repeated ids.
import { call, openFilm, plant, studio } from './e2e/helpers.ts'

const s = await studio((h) => { plant(h, 'ink-line', [3, 3, 3]); plant(h, 'kinetic-type', [3, 3]) })
const nav = (n: string) => async () => { await s.page.getByRole('navigation').getByRole('button', { name: n }).click() }
const back = async () => { const b = s.page.getByRole('button', { name: 'Back to projects' }); if (await b.count()) await b.click() }
const radio = (n: string) => s.page.getByRole('radio', { name: n, exact: true }).click()
const tab = (n: string) => async () => { await s.page.getByRole('tab', { name: n }).click() }
const views: [string, () => Promise<void>][] = [
  ['Home', nav('Home')], ['Looks', nav('Looks')], ['Projects', nav('Projects')], ['Library', nav('Library')], ['Settings', nav('Settings')], ...['New films', 'Export', 'Workspace', 'Claude', 'Voice', 'Performance', 'Shortcuts', 'Help'].map((t) => [`Settings ${t}`, () => s.page.getByRole('navigation', { name: 'Settings' }).getByRole('button', { name: t, exact: true }).click()] as [string, () => Promise<void>]),
  ['New film', async () => { await s.page.getByRole('button', { name: 'New film', exact: true }).click() }],
  ['Filmstrip', async () => { await openFilm(s.page, 'ink-line') }],
  ['Storyboard', async () => { await radio('Storyboard') }],
  ['Editor', async () => { await radio('Filmstrip'); await radio('Editor') }],
  ['Editor scenes', tab('Scenes')], ['Editor layers', async () => { await tab('Layers')(); await s.page.locator('.layer-name').first().click() }], ['Editor audio', tab('Audio')], ['Editor assets', tab('Assets')],
  ['Editor drawer', async () => { await s.page.locator('.direct-btn').click() }],
  ['Export', async () => { await s.page.getByRole('button', { name: 'Export', exact: true }).click(); await s.page.getByRole('dialog').waitFor() }]
]
const measure = () => s.page.evaluate(() => {
  const out: string[] = []
  const W = innerWidth
  const seen = (e: Element) => { const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && Number(c.opacity) > 0.05 && r.bottom > 0 && r.top < innerHeight }
  const say = (e: Element) => `${e.tagName.toLowerCase()}${typeof e.className === 'string' && e.className ? `.${e.className.split(' ')[0]}` : ''} “${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 34)}”`
  const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  const rgba = (c: string) => { g.clearRect(0, 0, 1, 1); g.fillStyle = c; g.fillRect(0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255] }
  const lum = (c: number[]) => { const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]) }
  const behind = (e: Element | null) => { const stack: number[][] = []; for (; e; e = e.parentElement) { const c = getComputedStyle(e); if (c.backgroundImage !== 'none' && !c.backgroundImage.includes('gradient')) return null; const b = rgba(c.backgroundColor); if (b[3] > 0) stack.push(b); if (b[3] === 1) break } let at = [23, 25, 27]; for (const b of stack.reverse()) at = at.map((v, i) => v * (1 - b[3]) + b[i] * b[3]); return at }
  if (document.documentElement.scrollWidth > W + 1) out.push(`page is ${document.documentElement.scrollWidth - W}px too wide`)
  const top = document.querySelector('dialog[open]') ?? document.body
  for (const e of top.querySelectorAll('button, a, input, select, textarea, [role=radio], [role=slider]')) {
    if (!seen(e)) continue
    const r = e.getBoundingClientRect()
    const scroller = (() => { for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1) return true; return false })()
    if (!scroller && (r.right > W + 1 || r.left < -1)) out.push(`past the edge: ${say(e)}`)
    const name = e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || (e as HTMLInputElement).labels?.length || e.textContent?.trim() || e.getAttribute('title')
    if (!name) out.push(`no name: ${say(e)} ${e.outerHTML.slice(0, 110)}`)
    if (/BUTTON|^A$/.test(e.tagName) && !e.matches('.box, p .text-btn') && (r.width < 24 || r.height < 20)) out.push(`small target ${Math.round(r.width)}×${Math.round(r.height)}: ${say(e)}`)
  }
  const walk = document.createTreeWalker(top, NodeFilter.SHOW_TEXT)
  const done = new Set<Element>()
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const e = n.parentElement!
    if (!n.textContent!.trim() || done.has(e) || !seen(e) || e.closest('[disabled], [aria-disabled=true], option, svg, .clip, .scene-clip')) continue
    done.add(e)
    const c = getComputedStyle(e); const bg = behind(e); if (!bg) continue
    const f = rgba(c.color); const fg = f.slice(0, 3).map((v, i) => v * f[3] + bg[i] * (1 - f[3]))
    const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x); const ratio = (a + 0.05) / (b + 0.05)
    const big = parseFloat(c.fontSize) >= 24
    if (ratio < (big ? 3 : 4.5)) out.push(`contrast ${ratio.toFixed(1)}: ${say(e)}`)
    if (e.scrollWidth > e.clientWidth + 2 && c.overflowX === 'visible' && c.display !== 'inline' && e.getBoundingClientRect().left + e.scrollWidth > W) out.push(`text cut: ${say(e)}`)
  }
  const ids = [...document.querySelectorAll('[id]')].map((e) => e.id); for (const i of new Set(ids.filter((x, k) => ids.indexOf(x) !== k))) out.push(`id used twice: ${i}`)
  return [...new Set(out)]
})
// The checker first has to catch faults planted on purpose.
await s.page.evaluate(() => { const d = document.createElement('div'); d.id = 'planted'; d.innerHTML = '<p style="position:fixed;top:80px;left:300px;z-index:99;color:#4a4d50;background:#242628">Too faint</p><button style="position:fixed;top:120px;left:300px;z-index:99;width:12px;height:12px;padding:0;min-height:0"></button><button style="position:fixed;top:160px;left:calc(100vw - 20px);z-index:99;width:90px">Beyond</button>'; document.body.append(d) })
const caught = (await measure()).join('\n')
for (const k of ['contrast', 'no name', 'small target', 'past the edge']) if (!caught.includes(k)) throw new Error(`The checker missed a planted fault: ${k}\n${caught}`)
await s.page.evaluate(() => document.getElementById('planted')!.remove())
console.log('checker catches all four planted faults')
let bad = 0
const sizes = (process.argv[3] ?? '1920x1080,1366x768,1080x680').split(',').map((x) => x.split('x').map(Number))
for (const [w, h] of sizes) {
  await s.app.evaluate(({ BrowserWindow }, z) => BrowserWindow.getAllWindows()[0].setContentSize(z[0], z[1]), [w, h])
  await back()
  for (const [name, open] of views) {
    await open(); await s.page.waitForTimeout(420)
    const r = await measure(); bad += r.length
    console.log(`${w}×${h} ${name}: ${r.length ? '' : 'clean'}`); for (const x of r) console.log(`   ${x}`)
    if (process.argv[2] && w === 1080) await s.shoot(`${process.argv[2]}/small-${name.toLowerCase().replaceAll(' ', '-')}.png`)
  }
  await s.page.keyboard.press('Escape')
  await s.page.locator('.direct-btn').click()
}
console.log(bad ? `${bad} findings` : 'no findings', '| console errors:', s.errors.filter((e) => !/404/.test(e)).length)
void call
await s.close()
