// Every mode has a light and a dark version. Settings choose one, or let the computer decide.
import assert from 'node:assert/strict'
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { after, before, describe, test } from 'node:test'
import { display, launch, program, surroundings, type Page } from '../app.ts'
import { allFilms, ask, openFilm, plant, root, studio, until, view } from './helpers.ts'

const line = (p: ChildProcess, re: RegExp) => new Promise<string>((ok, no) => { let s = ''; p.once('error', no); p.once('exit', () => no(new Error(`ended before it said ${re}`))); p.stdout!.on('data', (d) => { s += d; const m = re.exec(s); if (m) ok(m[0]) }) })
/** What the window wears, and the colour that can be seen behind everything. */
const worn = (page: Page) => page.evaluate(() => { const d = document.documentElement; return { mode: d.dataset.mode, tone: d.dataset.tone, ground: getComputedStyle(document.querySelector('.app')!).backgroundColor, scheme: getComputedStyle(d).colorScheme } })
/** What the lists, dialogs and hints that the system draws for this window look like. The page hears the same from the system. */
const around = (page: Page) => page.evaluate(() => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))
const wears = (page: Page, tone: string) => until(async () => (await worn(page)).tone === tone, `the window to be ${tone}`)
const drawn = (page: Page, tone: string) => until(async () => (await around(page)) === tone, `everything around the page to be ${tone}`)
const bright = (rgb: string) => { const [r, g, b] = rgb.startsWith('#') ? [1, 3, 5].map((i) => parseInt(rgb.slice(i, i + 2), 16)) : rgb.match(/[\d.]+/g)!.map(Number); return (r * 3 + g * 6 + b) / 10 }
const saved = (home: string) => JSON.parse(fs.readFileSync(path.join(home, 'data/settings.json'), 'utf8'))
const keep = (home: string, more: object) => { fs.mkdirSync(path.join(home, 'data'), { recursive: true }); fs.writeFileSync(path.join(home, 'data/settings.json'), JSON.stringify({ claudePath: path.join(root, 'test/fake-claude.mjs'), ...more })) }
const settings = async (page: Page) => { await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Settings', exact: true }).click(); await page.getByRole('navigation', { name: 'Settings' }).getByRole('button', { name: 'Workspace', exact: true }).click() }
const choose = (page: Page, name: 'System' | 'Light' | 'Dark') => page.getByRole('radio', { name, exact: true }).click()
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))
const MODES = ['Point and Say', 'Marked Script', 'Cutting Room', 'Studio'] as const
/** Films single spots of the hidden screen, and keeps every colour that was there. Black is where no window is. */
async function film(screen: string, ...spots: [number, number][]) {
  const n = spots.length
  const cut = `[0]split=${n}${spots.map((_, i) => `[a${i}]`).join('')};${spots.map(([x, y], i) => `[a${i}]crop=1:1:${x}:${y}[b${i}];`).join('')}${spots.map((_, i) => `[b${i}]`).join('')}hstack=inputs=${n}`
  const cam = spawn('ffmpeg', ['-v', 'error', '-f', 'x11grab', '-draw_mouse', '0', '-framerate', '60', '-video_size', '1920x1200', '-i', screen, '-filter_complex', cut, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { stdio: ['ignore', 'pipe', 'ignore'] })
  const seen = spots.map((): string[] => [])
  let rest = Buffer.alloc(0)
  let frames = 0
  cam.stdout.on('data', (d) => { rest = Buffer.concat([rest, d]); for (; rest.length >= 3 * n; rest = rest.subarray(3 * n)) { frames++; seen.forEach((l, i) => { const c = `#${rest.subarray(i * 3, i * 3 + 3).toString('hex')}`; if (c !== '#000000' && l.at(-1) !== c) l.push(c) }) } })
  await until(() => frames > 2, 'the camera', 8000)
  return { seen, end: () => { cam.kill(); return seen } }
}
/** Starts the app and films the side bar, which is bare ground, and the page beside it. */
async function opening(home: string) {
  const env = await surroundings(home)
  const cam = await film(env.DISPLAY, [100, 700], [1000, 880])
  const app = spawn(program(), [], { env, stdio: 'ignore' })
  try { await until(() => cam.seen[1].length > 1, 'the page', 20000); await pause(700) } finally { app.kill(); cam.end() }
  const [bar, page] = cam.seen
  return { bar, page }
}
const hidden = !process.env.REEL_DISPLAY

describe('a choice of light or dark', () => {
  let s: Awaited<ReturnType<typeof studio>>
  before(async () => { s = await studio((h) => { plant(h, 'kinetic-type', [1, 1]) }) })
  after(() => s.close())

  test('counts in all four modes and on the pages, and each of the eight versions is its own', async () => {
    const grounds = new Set<string>()
    for (const tone of ['Dark', 'Light'] as const) {
      await allFilms(s.page); await settings(s.page); await choose(s.page, tone); await wears(s.page, tone.toLowerCase())
      await openFilm(s.page, 'kinetic-type')
      for (const m of MODES) {
        await view(s.page, m); await s.page.waitForTimeout(250)
        const w = await worn(s.page); assert.equal(w.tone, tone.toLowerCase(), m); assert.equal(w.scheme, tone.toLowerCase(), `${m}: lists and bars of the system`)
        assert.ok(tone === 'Dark' ? bright(w.ground) < 60 : bright(w.ground) > 195, `${m}, ${tone}: ${w.ground}`)
        grounds.add(w.ground)
        if (m === 'Studio') await view(s.page, 'Director')
      }
    }
    // The light Studio has the ground of the light Point and Say. All others can be told apart by it.
    assert.equal(grounds.size, 7, [...grounds].join(' '))
    assert.equal(saved(s.home).theme, 'light')
  })
  test('can be made from the menu of the Studio and from Find', async () => {
    await view(s.page, 'Studio')
    const press = async (n: string) => { await s.page.getByRole('menuitem', { name: 'View', exact: true }).click(); const it = s.page.getByRole('menuitem', { name: n, exact: true }); const ticked = !!(await it.locator('svg').count()); await it.click(); return ticked }
    const theme = (t: string) => until(() => saved(s.home).theme === t, `the choice ${t}`)
    assert.equal(await press('Dark colours'), false, 'no tick while it is light'); await wears(s.page, 'dark'); await theme('dark')
    assert.equal(await press('Dark colours'), true, 'a tick while it is dark'); await wears(s.page, 'light'); await theme('light')
    assert.equal(await press('Colours like my computer'), false); await theme('system'); assert.equal(await press('Colours like my computer'), true); await until(() => saved(s.home).theme !== 'system', 'a choice of its own again')
    await s.page.keyboard.press('Control+k'); await s.page.locator('.find input').fill('dark col'); await s.page.keyboard.press('Enter'); await wears(s.page, 'dark'); await theme('dark')
  })
  test('is there after the next start, and stays when the page has to be loaded once more', async () => {
    await ask(s.page, 'settings.set', { openIn: 'director', mode: 'cutting' })
    await s.app.close()
    const next = await launch(s.home)
    try {
      await next.page.locator('.app').waitFor()
      const w = await worn(next.page); assert.deepEqual([w.mode, w.tone], ['cutting', 'dark'])
      await settings(next.page); await choose(next.page, 'Light'); await wears(next.page, 'light')
      assert.equal(await next.page.evaluate(() => sessionStorage.getItem('tone')), 'light', 'what the page would wear if it were loaded now')
    } finally { await next.app.close() }
  })
  test('is what the window opens with, without a flash of anything else', { skip: hidden ? false : 'needs a screen that can be filmed' }, async () => {
    for (const [theme, mode, ground] of [['dark', 'script', '#11191b'], ['light', 'cutting', '#d3dbdb']] as const) {
      const home = path.join(s.home, `opening-${theme}`); keep(home, { theme, mode })
      const o = await opening(home)
      assert.deepEqual(o.bar, [ground], `${theme} ${mode}: the side bar was ${o.bar.join(', then ')}`)
      for (const c of o.page) assert.ok(theme === 'dark' ? bright(c) < 60 : bright(c) > 195, `${theme} ${mode}: the page was ${o.page.join(', then ')}`)
    }
  })
})

const able = process.platform === 'linux' && hidden && !spawnSync('dbus-daemon', ['--version']).error && spawnSync('python3', ['-c', 'from gi.repository import Gio']).status === 0
describe('System', { skip: able ? false : 'needs a hidden screen, dbus-daemon and python3-gi' }, () => {
  let bus: ChildProcess, desktop: ChildProcess, s: Awaited<ReturnType<typeof studio>>, screen = ''
  const was = process.env.DBUS_SESSION_BUS_ADDRESS
  /** The computer says it first, and changes the name of its theme a moment later. Both have arrived when this is done. */
  const computer = async (k: 'dark' | 'light') => { desktop.stdin!.write(`${k}\n`); await pause(700) }
  before(async () => {
    screen = await display()
    bus = spawn('dbus-daemon', ['--session', '--nofork', '--print-address'], { stdio: ['ignore', 'pipe', 'ignore'] })
    process.env.DBUS_SESSION_BUS_ADDRESS = (await line(bus, /unix:\S+/))
    desktop = spawn('python3', [path.join(root, 'test/fake-desktop.py'), screen, 'dark'], { stdio: ['pipe', 'pipe', 'ignore'] })
    await line(desktop, /ready/)
    // Nothing about colours is in the settings, as in a new installation. The word that stood there before does no harm.
    s = await studio((h) => { plant(h, 'kinetic-type', [1]); keep(h, { studio: 'light', workers: 2 }) })
  })
  after(async () => { await s?.close(); desktop?.kill(); bus?.kill(); if (was) process.env.DBUS_SESSION_BUS_ADDRESS = was; else delete process.env.DBUS_SESSION_BUS_ADDRESS })

  test('is what a new installation has, and a dark computer opens a dark window', async () => {
    assert.equal((await ask(s.page, 'settings.get')).theme, 'system')
    await s.page.locator('.app').waitFor(); assert.equal((await worn(s.page)).tone, 'dark')
    const home = path.join(s.home, 'opening'); keep(home, { mode: 'point' }); const o = await opening(home)
    assert.deepEqual(o.bar, ['#161a23']); for (const c of o.page) assert.ok(bright(c) < 60, `the page was ${o.page.join(', then ')}`)
  })
  test('follows the computer while the app is open, in every mode', async () => {
    await openFilm(s.page, 'kinetic-type')
    for (const m of MODES) { await view(s.page, m); await computer('light'); assert.equal((await worn(s.page)).tone, 'light', m); await computer('dark'); assert.equal((await worn(s.page)).tone, 'dark', m); if (m === 'Studio') await view(s.page, 'Director') }
  })
  test('says what the computer is set to', async () => {
    await settings(s.page); const row = s.page.locator('.setting-row', { hasText: 'Colours' })
    assert.ok(await s.page.getByRole('radio', { name: 'System', exact: true }).isChecked()); assert.match(await row.innerText(), /set to dark right now/)
    await computer('light'); assert.match(await row.innerText(), /set to light right now/)
  })
  test('a choice stays when the computer changes, and System finds its way back', async () => {
    // The computer is light now. It goes dark and light again behind an app that wants to be dark.
    await choose(s.page, 'Dark'); await wears(s.page, 'dark'); await drawn(s.page, 'dark')
    for (const k of ['dark', 'light'] as const) { await computer(k); assert.equal((await worn(s.page)).tone, 'dark'); assert.equal(await around(s.page), 'dark') }
    await choose(s.page, 'System'); await wears(s.page, 'light'); await drawn(s.page, 'light')
    // An app that wants to be light keeps the lists of the system light as well, although the theme of the computer is dark by name.
    await choose(s.page, 'Light'); await computer('dark'); assert.equal((await worn(s.page)).tone, 'light'); assert.equal(await around(s.page), 'light')
    await choose(s.page, 'System'); await wears(s.page, 'dark'); await drawn(s.page, 'dark')
    assert.equal(saved(s.home).theme, 'system')
  })
})
