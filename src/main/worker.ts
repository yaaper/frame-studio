// Export process: draws a run of frames and pipes them to the encoder. One process per slice, so
// drawing never slows the studio window and stopping an export is just ending the process.
import { app } from 'electron'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import { FrameSource } from './frames'
import { handleScheme } from './protocol'

export interface Job { url: string; width: number; height: number; out: { width: number; height: number }; fps: number; first: number; count: number; file: string; crf: number; preset: string; ffmpeg: string; profile: string }

/** Same shape: a plain resize. Another shape: the whole picture, on a soft dark copy of itself. */
export function fit({ width, height, out }: Pick<Job, 'width' | 'height' | 'out'>) {
  if (width === out.width && height === out.height) return ''
  if (Math.abs(width / height - out.width / out.height) < 0.01) return `scale=${out.width}:${out.height}:flags=lanczos,`
  const small = [out.width, out.height].map((v) => Math.round(v / 8) * 2).join(':')
  return `split[a][b];[a]scale=${small}:force_original_aspect_ratio=increase,crop=${small},gblur=sigma=14,eq=brightness=-0.14:saturation=0.8,scale=${out.width}:${out.height},format=bgra[back];[b]scale=${out.width}:${out.height}:force_original_aspect_ratio=decrease:flags=lanczos[film];[back][film]overlay=(W-w)/2:(H-h)/2,`
}
export function runWorker(file: string) {
  const job: Job = JSON.parse(fs.readFileSync(file, 'utf8'))
  app.setPath('sessionData', job.profile)
  const say = (m: object) => process.stdout.write(`${JSON.stringify(m)}\n`)
  app.whenReady().then(async () => {
    handleScheme()
    let code = 0
    try {
      const src = new FrameSource(job.width, job.height)
      const info = await src.open(job.url)
      if (info.errors.length) throw new Error(info.errors[0].message)
      const scale = fit(job)
      const enc = spawn(job.ffmpeg, [
        '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', `${job.width}x${job.height}`, '-r', String(job.fps), '-i', '-',
        '-vf', `${scale}scale=out_color_matrix=bt709:out_range=tv,format=yuv420p`, '-c:v', 'libx264', '-preset', job.preset, '-crf', String(job.crf), '-profile:v', 'high',
        '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-g', String(job.fps * 2), '-threads', '4', job.file
      ], { stdio: ['pipe', 'ignore', 'pipe'] })
      let err = ''
      enc.stderr.on('data', (d) => (err += d))
      enc.stdin.on('error', () => {})
      const ended = new Promise<number>((r) => enc.on('close', (c) => r(c ?? 1)))
      for (let i = 0; i < job.count; i++) {
        const img = await src.grab(job.first + i)
        if (!enc.stdin.write(img.toBitmap())) await Promise.race([new Promise((r) => enc.stdin.once('drain', r)), ended])
        if (enc.exitCode !== null) break
        say({ frame: i + 1 })
      }
      enc.stdin.end()
      if ((await ended) !== 0) throw new Error(err.trim() || 'The encoder stopped')
      src.close()
      say({ done: true })
    } catch (e) {
      say({ error: e instanceof Error ? e.message : String(e) })
      code = 1
    }
    app.exit(code)
  })
}
