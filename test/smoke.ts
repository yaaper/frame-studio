// One full trip through a build: start, make a film with the stand-in, export it, check the locks.
// REEL_APP=/usr/bin/reel-maker node test/smoke.ts tries the installed one.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { brief, call, film, settled, studio } from './e2e/helpers.ts'
const s = await studio()
try {
  const { id } = await call(s.page, 'projects.create', brief)
  await call(s.page, 'projects.open', { id })
  await settled(s.page)
  assert.equal(s.project(id).gen.stage, 'done')
  await s.page.evaluate(() => ((window as any).ex = null))
  await call(s.page, 'export.start', { id, options: { height: 1080, fps: 30, quality: 'draft', shape: 'film', sound: true, dir: (await call(s.page, 'settings.get')).exportDir, name: 'smoke' } })
  await s.page.waitForFunction(() => ['done', 'failed'].includes((window as any).ex?.stage), null, { timeout: 60000 })
  const e = await s.page.evaluate(() => (window as any).ex)
  assert.equal(e.stage, 'done', e.error)
  console.log('made and exported', e.frames, 'frames in', e.elapsed.toFixed(1), 's;', execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,width,height', '-of', 'csv=p=0', e.file], { encoding: 'utf8' }).trim().replace('\n', ' + '))
  // Every page has to run behind a system-call filter and in a process space of its own.
  const family = (pid: number): number[] => [pid, ...fs.readFileSync(`/proc/${pid}/task/${pid}/children`, 'utf8').trim().split(/\s+/).filter(Boolean).flatMap((c) => family(Number(c)))]
  const pages = family(s.app.pid()).filter((p) => { try { return /WebKitWebProcess/.test(fs.readFileSync(`/proc/${p}/cmdline`, 'utf8')) && !/bwrap/.test(fs.readFileSync(`/proc/${p}/comm`, 'utf8')) } catch { return false } })
  assert.ok(pages.length > 0, 'no page process was found')
  for (const p of pages) {
    const st = fs.readFileSync(`/proc/${p}/status`, 'utf8')
    const v = (k: string) => new RegExp(`^${k}:\\s*(.+)$`, 'm').exec(st)?.[1]
    console.log(`page process: system-call filter ${v('Seccomp') === '2' ? 'on' : 'off'}, own process space ${(v('NSpid') ?? '').split(/\s+/).length > 1 ? 'yes' : 'no'}`)
    if (!process.env.REEL_OPEN) { assert.equal(v('Seccomp'), '2'); assert.ok((v('NSpid') ?? '').split(/\s+/).length > 1) }
  }
  void film
  assert.deepEqual(s.errors.filter((x) => !/404/.test(x)), [])
  console.log('ok')
} finally { await s.close() }
