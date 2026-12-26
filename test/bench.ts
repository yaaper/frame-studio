// Measures what a person feels: preview, seeking, switching views, edits, memory and load, export speed.
// Build it first (npx tauri build --no-bundle). node test/bench.ts [export workers] [looks, or long]
// Naming a few looks measures only those and adds them to today's results.
// Without REEL_DISPLAY it runs on a hidden screen that has no graphics card. See docs/INSTALL.md for one that has.
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { STYLES } from '../src/shared/styles.ts'

process.env.REEL_APP ??= new URL('../engine/target/release/reel-maker', import.meta.url).pathname
const { allFilms, call, film, openFilm, plant, studio, until, view } = await import('./e2e/helpers.ts')
const [workers, only] = [Number(process.argv[2] ?? 3), process.argv[3]?.split(',')]
const rows: [string, string][] = []
const add = (k: string, v: string) => { rows.push([k, v]); console.log(`${k}: ${v}`) }
const mid = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]
const p95 = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length * 0.95)]
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const s = await studio((h) => {
  for (const k of STYLES.map((x) => x.id)) plant(h, k, [6, 6, 6])
  plant(h, 'silhouette', Array(15).fill(6), { id: 'demo-long', name: 'Ninety seconds' } as never)
})
await s.page.locator('h1').waitFor()

/** Processor share of the whole computer, and memory really in use, across every process of the app and its exporters. */
/** What each process has used so far. Kept after it ends, so short-lived helpers count too. */
const used = new Map<number, number>()
const tree = () => new Promise<{ mb: number; ticks: number }>((ok) => execFile('ps', ['-eo', 'pid,ppid'], (_e, out) => {
  const all = out.trim().split('\n').slice(1).map((l) => l.trim().split(/\s+/).map(Number))
  const mine = new Set([s.app.pid()]); for (let k = 0; k < 9; k++) for (const [p, pp] of all) if (mine.has(pp)) mine.add(p)
  let mb = 0
  for (const p of mine) try {
    mb += Number(/^Pss:\s+(\d+)/m.exec(fs.readFileSync(`/proc/${p}/smaps_rollup`, 'utf8'))?.[1] ?? 0) / 1024
    const f = fs.readFileSync(`/proc/${p}/stat`, 'utf8').split(') ')[1].split(' '); used.set(p, Number(f[11]) + Number(f[12]))
  } catch { /* it just ended */ }
  ok({ mb, ticks: [...used.values()].reduce((a, b) => a + b, 0) })
}))
const gpuNow = () => new Promise<number | null>((ok) => execFile('nvidia-smi', ['--query-gpu=utilization.gpu', '--format=csv,noheader,nounits'], (e, out) => ok(e ? null : Number(out))))
/** Watch the load while something runs. */
async function load(run: Promise<unknown>) {
  let on = true; void run.finally(() => (on = false)).catch(() => {})
  const a = await tree(); const began = Date.now(); let top = a.mb; const gpu: number[] = []; let last = a
  while (on) { await wait(400); last = await tree(); top = Math.max(top, last.mb); const g = await gpuNow(); if (g != null) gpu.push(g) }
  return { mb: Math.round(top), cpu: Math.round((last.ticks - a.ticks) / ((Date.now() - began) / 1000) / os.cpus().length), gpu: gpu.length ? Math.round(gpu.reduce((x, y) => x + y, 0) / gpu.length) : null }
}
const said = (l: Awaited<ReturnType<typeof load>>) => `${l.cpu}% of the processor, ${l.gpu == null ? 'graphics card not read' : `${l.gpu}% of the NVIDIA card`}, ${l.mb} MB`

/** Times between the moments the film really drew while playing, as it reports them. */
const gapsFor = (ms: number) => s.page.evaluate((ms) => new Promise<number[]>((ok) => { const g: number[] = []; let last = performance.now(); const h = (e: MessageEvent) => { if (e.data?.type !== 'time' || !e.data.playing) return; const n = performance.now(); g.push(n - last); last = n }; addEventListener('message', h); setTimeout(() => { removeEventListener('message', h); ok(g) }, ms) }), ms)
for (const [name, label] of [...STYLES.map((x) => [x.id, x.name]), ['Ninety seconds', 'Silhouette, 15 scenes, 90 s']].filter(([k]) => !only || only.includes(k.replace('Ninety seconds', 'long')))) {
  const o = Date.now()
  await openFilm(s.page, name)
  await film(s.page).evaluate(() => (window as any).RM.film.ready)
  const open = Date.now() - o
  const id = name === 'Ninety seconds' ? 'demo-long' : `demo-${name}`
  await until(() => fs.readdirSync(s.file(id, 'history/scenes')).every((n) => fs.existsSync(s.file(id, `previews/${n}/r1/11.jpg`))), 'the stills', 60000)
  await wait(400)
  await s.page.keyboard.press('Home'); await s.page.keyboard.press('Space')
  const playing = gapsFor(2600)
  const l = await load(playing)
  const gaps = (await playing).slice(3)
  await s.page.keyboard.press('Space')
  const seeks: number[] = await film(s.page).evaluate(async () => { const R = (window as any).RM.film; const out: number[] = []; for (let i = 0; i < 60; i++) { const a = performance.now(); R.seek((i * 7.31) % R.total); out.push(performance.now() - a); if (i % 10 === 9) await new Promise((r) => requestAnimationFrame(r)) } return out })
  add(`${label}: open`, `${open} ms`)
  add(`${label}: preview`, `${(1000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length)).toFixed(0)} frames a second, slowest 5% of frames ${p95(gaps).toFixed(0)} ms`)
  add(`${label}: load while playing`, said(l))
  add(`${label}: seek`, `${mid(seeks).toFixed(1)} ms typical, ${p95(seeks).toFixed(1)} ms slow`)
  if (name === 'Ninety seconds') {
    // How even the movement is, counted in the window itself while it happens.
    const smooth = async (what: string, start: () => Promise<unknown>, ms: number) => {
      const watch = s.page.evaluate((ms) => new Promise<number[]>((ok) => { const g: number[] = []; let last = performance.now(); const end = last + ms; const f = () => { const n = performance.now(); g.push(n - last); last = n; if (n < end) requestAnimationFrame(f); else ok(g) }; requestAnimationFrame(f) }), ms)
      await start(); const g = await watch
      add(what, `${(1000 / (g.reduce((a, b) => a + b, 0) / g.length)).toFixed(0)} frames a second, longest frame ${Math.max(...g).toFixed(0)} ms`)
    }
    await smooth('Moving to the next scene', () => s.page.keyboard.press('ArrowRight'), 400)
    const turn = (n: string) => () => s.page.getByRole('radio', { name: n, exact: true }).click()
    await smooth('Point and Say to Marked Script', turn('Marked Script'), 500); await wait(400)
    await smooth('Marked Script to Cutting Room', turn('Cutting Room'), 500); await wait(400)
    await smooth('Cutting Room to Point and Say', turn('Point and Say'), 500); await wait(400)
    await smooth('Director to Studio', turn('Studio'), 500)
    await wait(600); add('Memory with a 90 s film in the Studio', `${Math.round((await tree()).mb)} MB`)
    await smooth('Studio to Director', turn('Director'), 500)
    for (const m of ['Marked Script', 'Cutting Room', 'Studio'] as const) {
      await view(s.page, m); await s.page.keyboard.press('Home'); await s.page.keyboard.press('Space')
      const g = (await gapsFor(1600)).slice(3); await s.page.keyboard.press('Space')
      add(`Playing in ${m === 'Studio' ? 'the Studio' : m === 'Cutting Room' ? 'the Cutting Room' : m}`, `${(1000 / (g.reduce((a, b) => a + b, 0) / g.length)).toFixed(0)} frames a second, slowest 5% of frames ${p95(g).toFixed(0)} ms`)
    }
    await view(s.page, 'Director'); await view(s.page, 'Point and Say')
  }
  await allFilms(s.page)
}
const saves: number[] = []
await call(s.page, 'projects.open', { id: 'demo-long' })
for (let i = 0; i < 20; i++) { const a = Date.now(); await call(s.page, 'project.op', { id: 'demo-long', op: { type: 'scene.override', id: 'scene-003', element: 'x', patch: { x: i } }, live: true }); saves.push(Date.now() - a) }
add('Saving one edit in a 15-scene film', `${mid(saves)} ms`)
if (workers) {
  await s.page.evaluate(() => ((window as any).ex = null))
  await call(s.page, 'settings.set', { workers })
  await call(s.page, 'export.start', { id: 'demo-silhouette', options: { height: 1080, fps: 30, quality: 'good', shape: 'film', sound: true, dir: (await call(s.page, 'settings.get')).exportDir, name: 'bench' } })
  const l = await load(s.page.waitForFunction(() => ['done', 'failed'].includes((window as any).ex?.stage), null, { timeout: 90000 }))
  const e = await s.page.evaluate(() => (window as any).ex)
  if (e.stage !== 'done') throw new Error(e.error)
  add(`Export 1080p, 18 s of Silhouette, ${workers} side by side`, `${e.elapsed.toFixed(1)} s, ${(e.frames / e.elapsed).toFixed(0)} frames a second`)
  add('Load while exporting', said(l))
}
await s.close()
// Parts of a measurement add up: a line that was measured again replaces the old one.
const to = path.join(import.meta.dirname, '../docs/bench.json')
const today = new Date().toISOString().slice(0, 10)
const was = fs.existsSync(to) ? JSON.parse(fs.readFileSync(to, 'utf8')) : null
const kept: [string, string][] = only && was?.engine === 'rust' && was.when === today ? was.rows.filter(([k]: [string, string]) => !rows.some(([n]) => n === k)) : []
fs.writeFileSync(to, `${JSON.stringify({ when: today, engine: 'rust', cpu: os.cpus()[0].model, threads: os.cpus().length, rows: [...kept, ...rows] }, null, 2)}\n`)
