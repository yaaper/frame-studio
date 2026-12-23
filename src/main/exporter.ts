import { app } from 'electron'
import { spawn, type ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createInterface } from 'node:readline'
import { outSize, type ExportOptions, type ExportState } from '../shared/api'
import { compile, mixList, type MixClip } from '../shared/compile'
import type { Project } from '../shared/model'
import { clock, totalDuration } from '../shared/timing'
import { ffmpeg, ffprobe, inside, killTree, run, settings, writeFile, writeJson, writeLog } from './env'
import { doc, projectDir, sources } from './store'
import type { Job } from './worker'

let state: ExportState | null = null
let current: { cancelled: boolean; kids: Set<ChildProcess> } | null = null
let emit: (s: ExportState) => void = () => {}
/** An export that was cut off by a crash or a power cut leaves its parts behind. A day later nobody needs them. */
function clearAbandoned() {
  for (const f of fs.readdirSync(os.tmpdir())) {
    if (!/^reel-export-\w{6}$/.test(f)) continue
    const dir = path.join(os.tmpdir(), f)
    try { const s = fs.lstatSync(dir); if (s.isDirectory() && s.uid === os.userInfo().uid && Date.now() - s.mtimeMs > 864e5) fs.rmSync(dir, { recursive: true, force: true }) } catch { /* not ours to touch */ }
  }
}

export const onExport = (fn: typeof emit) => (emit = fn)
export const lastExport = () => state
export const isExporting = () => current !== null

const CODEC = { draft: { crf: 27, preset: 'veryfast' }, good: { crf: 19, preset: 'veryfast' }, best: { crf: 15, preset: 'medium' } }
class Cancelled extends Error {}

/** Everything that would make a finished file wrong, found before a single frame is drawn. */
export function preflight(p: Project): string[] {
  const out: string[] = []
  if (!p.scenes.length) out.push('There are no scenes yet')
  for (const s of p.scenes) {
    if (s.rev === 0) out.push(`“${s.name}” has not been drawn yet`)
    else if (!sources(p)[s.id]) out.push(`The files for “${s.name}” are missing`)
  }
  const need = [...mixList(p).map((a) => a.file), ...p.layers.flatMap((l) => (l.file ? [l.file] : []))]
  for (const f of new Set(need)) { const full = inside(projectDir(p.id), f); if (!full || !fs.existsSync(full)) out.push(`Missing file: ${path.basename(f)}`) }
  return out
}

export function mixArgs(clips: MixClip[], dir: string, total: number, out: string): string[] {
  const inputs = clips.flatMap((c) => ['-ss', String(c.offset), '-t', String(c.duration), '-i', path.join(dir, c.file)])
  const chains = clips.map((c, i) => {
    const f = ['aresample=48000', 'aformat=sample_fmts=fltp:channel_layouts=stereo']
    if (c.fadeIn) f.push(`afade=t=in:st=0:d=${c.fadeIn}:curve=tri`)
    if (c.fadeOut) f.push(`afade=t=out:st=${Math.max(0, c.duration - c.fadeOut).toFixed(4)}:d=${c.fadeOut}:curve=tri`)
    f.push(`volume=${c.volume}`, `adelay=${Math.round(c.start * 1000)}:all=1`)
    return `[${i}:a]${f.join(',')}[a${i}]`
  })
  const all = clips.map((_, i) => `[a${i}]`).join('')
  return ['-v', 'error', '-y', ...inputs, '-filter_complex', `${chains.join(';')};${all}amix=inputs=${clips.length}:normalize=0:duration=longest,apad,atrim=0:${total}[m]`, '-map', '[m]', '-c:a', 'pcm_f32le', out]
}

export async function startExport(id: string, o: ExportOptions) {
  if (current) throw new Error('An export is already running')
  const p = { ...doc(id).project, fps: o.fps }
  const stop = preflight(p)
  if (stop.length) throw new Error(stop.slice(0, 3).join('. '))
  const job = (current = { cancelled: false, kids: new Set() })
  const total = totalDuration(p)
  const frames = Math.round(total * o.fps)
  const began = Date.now()
  const drawn: number[] = []
  let drawBegan = 0
  const push = (patch: Partial<ExportState>) => {
    const frame = drawn.reduce((a, b) => a + b, 0)
    const spent = (Date.now() - drawBegan) / 1000
    state = { ...state!, frame, elapsed: (Date.now() - began) / 1000, eta: state!.stage === 'drawing' && frame > 20 ? (spent / frame) * (frames - frame) : null, ...patch }
    emit(state)
  }
  state = { projectId: id, stage: 'preparing', frame: 0, frames, elapsed: 0, eta: null, file: null, bytes: null, seconds: null, checks: [], error: null }
  emit(state)
  const tick = setInterval(() => push({}), 400)
  clearAbandoned()
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-export-'))
  const ok = () => { if (job.cancelled) throw new Cancelled() }
  const ff = async (args: string[], what: string) => {
    ok()
    const r = await new Promise<{ code: number; err: string }>((resolve) => {
      const c = spawn(ffmpeg(), args, { stdio: ['ignore', 'ignore', 'pipe'], detached: process.platform !== 'win32', windowsHide: true })
      job.kids.add(c)
      let err = ''
      c.stderr.on('data', (d) => (err = (err + d).slice(-20000)))
      c.on('error', (e) => resolve({ code: 1, err: e.message }))
      c.on('close', (code) => { job.kids.delete(c); resolve({ code: code ?? 1, err }) })
    })
    ok()
    if (r.code) throw new Error(`${what} failed. ${r.err.trim().slice(-300)}`)
    return r.err
  }
  try {
    // A page of its own, so edits made during the export cannot change the film halfway through.
    writeFile(projectDir(id, 'film-export.html'), compile(p, sources(p), 1))
    const size = outSize(p, o)
    const n = Math.max(1, Math.min(settings().workers, Math.ceil(frames / 60)))
    push({ stage: 'drawing' })
    drawBegan = Date.now()
    const parts = await Promise.all(Array.from({ length: n }, async (_, i) => {
      const first = Math.floor((i * frames) / n)
      const count = Math.floor(((i + 1) * frames) / n) - first
      drawn[i] = 0
      const out = path.join(tmp, `part-${i}.mp4`)
      const profile = path.join(tmp, `profile-${i}`)
      fs.mkdirSync(profile)
      const spec: Job = { url: `reel://p-${id}/film-export.html?export&v=${began}`, width: p.width, height: p.height, out: size, fps: o.fps, first, count, file: out, ...CODEC[o.quality], ffmpeg: ffmpeg(), profile }
      const file = path.join(tmp, `job-${i}.json`)
      writeJson(file, spec)
      await new Promise<void>((resolve, reject) => {
        const args = [...(app.isPackaged ? [] : [app.getAppPath()]), `--draw-frames=${file}`, ...(app.commandLine.hasSwitch('no-sandbox') ? ['--no-sandbox'] : []), ...['ozone-platform', 'use-angle'].flatMap((k) => (app.commandLine.getSwitchValue(k) ? [`--${k}=${app.commandLine.getSwitchValue(k)}`] : []))]
        const env = { ...process.env }
        delete env.ELECTRON_RUN_AS_NODE
        const c = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32', windowsHide: true, env })
        job.kids.add(c)
        let why = ''
        let finished = false
        let noise = ''
        c.stderr.on('data', (d) => (noise = (noise + d).slice(-2000)))
        createInterface({ input: c.stdout }).on('line', (l) => {
          try {
            const m = JSON.parse(l)
            if (m.frame) drawn[i] = m.frame
            if (m.done) finished = true
            if (m.error) why = m.error
          } catch { /* other output */ }
        })
        c.on('error', reject)
        c.on('close', () => { job.kids.delete(c); if (job.cancelled) reject(new Cancelled()); else if (finished) resolve(); else reject(new Error(why || `Drawing stopped early. ${noise.slice(-200)}`)) })
      })
      return out
    }))
    push({ stage: 'sound', eta: null })
    const clips = o.sound ? mixList(p) : []
    const checks: string[] = []
    let sound: string[] = []
    if (clips.length) {
      const wav = path.join(tmp, 'mix.wav')
      await ff(mixArgs(clips, projectDir(id), total, wav), 'Mixing the sound')
      const meter = await ff(['-hide_banner', '-nostats', '-i', wav, '-af', 'ebur128=peak=true', '-f', 'null', '-'], 'Measuring the sound')
      const loud = Number(/I:\s+(-?[\d.]+) LUFS(?![\s\S]*I:\s+-?[\d.]+ LUFS)/.exec(meter)?.[1] ?? -70)
      const peak = Number(/Peak:\s+(-?[\d.]+) dBFS(?![\s\S]*Peak:)/.exec(meter)?.[1] ?? -99)
      // One steady gain for the whole film. Quiet scenes stay quiet next to loud ones.
      const gain = p.normalize && loud > -60 ? Math.max(-14, Math.min(14, -14 - loud)) : 0
      checks.push(p.normalize ? `Loudness set to −14 LUFS (${gain >= 0 ? '+' : '−'}${Math.abs(gain).toFixed(1)} dB)` : `Loudness ${loud.toFixed(1)} LUFS, left as mixed`)
      if (peak + gain > -1) checks.push('Peaks above −1 dB were limited, so nothing clips')
      sound = ['-i', wav, '-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=0.891:level=false`, '-c:a', 'aac', '-b:a', o.quality === 'draft' ? '128k' : '192k', '-ar', '48000']
    }
    push({ stage: 'finishing' })
    const listing = path.join(tmp, 'parts.txt')
    fs.writeFileSync(listing, parts.map((f) => `file '${f}'`).join('\n'))
    fs.mkdirSync(o.dir, { recursive: true })
    const clean = o.name.replace(/[<>:"/\\|?*\u0000-\u001f]+/g, '').replace(/^\.+/, '').trim().slice(0, 80) || 'film'
    let file = path.join(o.dir, `${clean}.mp4`)
    for (let k = 2; fs.existsSync(file); k++) file = path.join(o.dir, `${clean} ${k}.mp4`)
    const half = path.join(o.dir, `.${path.basename(file)}.part`)
    try {
      await ff(['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', listing, ...sound, '-c:v', 'copy', '-movflags', '+faststart', '-metadata', `title=${p.name}`, '-f', 'mp4', half], 'Writing the file')
      const probe = await run(ffprobe(), ['-v', 'error', '-count_packets', '-show_entries', 'stream=codec_type,width,height,nb_read_packets:format=duration', '-of', 'json', half])
      const info = JSON.parse(probe.out)
      const v = info.streams.find((s: { codec_type: string }) => s.codec_type === 'video')
      const got = Number(v?.nb_read_packets)
      if (got !== frames) throw new Error(`The file has ${got} frames and should have ${frames}`)
      if (v.width !== size.width || v.height !== size.height) throw new Error(`The file is ${v.width} × ${v.height} and should be ${size.width} × ${size.height}`)
      checks.unshift(`${v.width} × ${v.height}, ${frames} of ${frames} frames`)
      if (clips.length && !info.streams.some((s: { codec_type: string }) => s.codec_type === 'audio')) throw new Error('The sound is missing from the file')
      const black = await ff(['-hide_banner', '-nostats', '-i', half, '-vf', 'scale=160:-2,blackdetect=d=0.8:pic_th=0.995', '-an', '-f', 'null', '-'], 'Checking the picture')
      const gaps = [...black.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)].filter((m) => Number(m[2]) < total - 0.2)
      checks.push(gaps.length ? `Black picture around ${gaps.map((m) => clock(Number(m[1]))).join(', ')}. Worth a look.` : 'No empty stretches in the picture')
      fs.renameSync(half, file)
      push({ stage: 'done', frame: frames, eta: null, file, bytes: fs.statSync(file).size, seconds: Number(info.format.duration), checks })
      writeLog(`Exported ${frames} frames in ${((Date.now() - began) / 1000).toFixed(1)} s`)
    } finally {
      fs.rmSync(half, { force: true })
    }
  } catch (e) {
    job.kids.forEach(killTree)
    if (!(e instanceof Cancelled)) writeLog(`Export failed: ${(e as Error).message}`)
    push(e instanceof Cancelled || job.cancelled ? { stage: 'cancelled', eta: null } : { stage: 'failed', eta: null, error: (e as Error).message })
  } finally {
    clearInterval(tick)
    fs.rmSync(projectDir(id, 'film-export.html'), { force: true })
    // Stopped helpers need a moment to let go of their folders.
    await Promise.all([...job.kids].map((c) => new Promise((r) => (c.exitCode !== null || c.signalCode ? r(0) : c.once('close', r)))))
    await fs.promises.rm(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {})
    current = null
  }
}
export function cancelExport() {
  if (!current) return
  current.cancelled = true
  current.kids.forEach(killTree)
}
