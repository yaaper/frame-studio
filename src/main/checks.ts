import fs from 'node:fs'
import path from 'node:path'
import type { NativeImage } from 'electron'
import { compile } from '../shared/compile'
import type { Project, Scene } from '../shared/model'
import { THUMBS, thumbTime } from '../shared/timing'
import { FrameSource } from './frames'
import { ffmpeg, run, writeFile } from './env'
import { projectDir } from './store'

const BANNED: [RegExp, string][] = [
  [/https?:\/\/(?!www\.w3\.org\/)/i, 'uses an outside web address'],
  [/\b(fetch|importScripts|XMLHttpRequest|WebSocket|EventSource|sendBeacon)\s*\(|\bnew\s+(XMLHttpRequest|WebSocket|EventSource|Worker)\b/, 'tries to use the network'],
  [/\b(eval|Function)\s*\(|\bimport\s*\(|^\s*import\s/m, 'runs or imports outside code'],
  [/\bDate\.now\b|\bnew\s+Date\b|\bperformance\.now\b|\bMath\.random\b/, 'uses the clock or true randomness, so frames would not repeat'],
  [/\b(setTimeout|setInterval|requestAnimationFrame)\s*\(/, 'uses timers instead of the timeline'],
  [/\b(localStorage|sessionStorage|indexedDB|document\.cookie|postMessage|window\.parent|window\.top)\b/, 'reaches outside the scene'],
  [/<(iframe|object|embed|link|meta|base|form)\b|<script[^>]+\bsrc\s*=/i, 'contains a tag that is not allowed'],
  [/@import\b/i, 'imports outside styles']
]
export function staticProblems(sceneId: string, html: string): string[] {
  const out: string[] = []
  if (html.length > 700_000) out.push('The scene file is too large')
  if (!/class\s*=\s*["'][^"']*\bframe\b/.test(html)) out.push('There is no <div class="frame">')
  const calls = [...html.matchAll(/\bRM\.scene\(\s*['"`]([^'"`]+)/g)].map((m) => m[1])
  if (calls.length !== 1) out.push(`RM.scene must be called once, and it is called ${calls.length} times`)
  else if (calls[0] !== sceneId) out.push(`RM.scene is called with "${calls[0]}" instead of "${sceneId}"`)
  for (const [re, why] of BANNED) if (re.test(html)) out.push(`The scene ${why} (${re.exec(html)![0].trim().slice(0, 40)})`)
  return out
}

let source: { s: FrameSource; key: string } | null = null
let idle: NodeJS.Timeout | null = null
let queue: Promise<unknown> = Promise.resolve()
const inTurn = <T>(fn: () => Promise<T>): Promise<T> => {
  const next = queue.then(fn, fn)
  queue = next.catch(() => {})
  return next
}
function openSource(w: number, h: number) {
  if (idle) clearTimeout(idle)
  if (source?.key !== `${w}x${h}`) { source?.s.close(); source = { s: new FrameSource(w, h), key: `${w}x${h}` } }
  return source.s
}
const release = () => { idle = setTimeout(() => { source?.s.close(); source = null }, 20000) }
export function closeChecks() { source?.s.close(); source = null }

const small = (img: NativeImage) => {
  const px = img.resize({ width: 48, quality: 'good' }).toBitmap()
  return Float32Array.from({ length: px.length / 4 }, (_, i) => px[i * 4] * 0.11 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.3)
}
const spread = (a: Float32Array) => { const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length) }
const diff = (a: Float32Array, b: Float32Array) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length

export interface Inspection { errors: string[]; warnings: string[] }
/** Loads one scene on its own, draws twelve frames of it, and reports what is wrong with them. */
export const inspect = (p: Project, scene: Scene, html: string, outDir: string): Promise<Inspection> =>
  inTurn(async () => {
    const errors = staticProblems(scene.id, html)
    const warnings: string[] = []
    if (errors.length) return { errors, warnings }
    const trial: Project = { ...p, scenes: [{ ...scene, rev: Math.max(1, scene.rev) }] }
    writeFile(projectDir(p.id, 'film-check.html'), compile(trial, { [scene.id]: html }, 1))
    const s = openSource(p.width, p.height)
    try {
      const info = await s.open(`reel://p-${p.id}/film-check.html?solo=${scene.id}&export&v=${Date.now()}`)
      errors.push(...info.errors.map((e) => e.message))
      const built = info.built[scene.id]
      if (!built && !errors.length) errors.push('The scene did not start')
      if (errors.length) return { errors, warnings }
      if (built.natural > built.authored + 0.12) warnings.push(`Its motion lasts ${built.natural.toFixed(1)} s but the scene is ${built.authored.toFixed(1)} s, so the end is cut off`)
      const frames = Math.max(1, Math.round(scene.duration * p.fps))
      const looks: Float32Array[] = []
      const cut = new Map<string, number>()
      fs.mkdirSync(outDir, { recursive: true })
      for (let i = 0; i < THUMBS; i++) {
        const img = await s.grab(Math.round(thumbTime(scene.duration, p.fps, i) * p.fps))
        looks.push(small(img))
        fs.writeFileSync(path.join(outDir, `${String(i).padStart(2, '0')}.jpg`), img.resize({ width: Math.round(p.width * 0.3), quality: 'best' }).toJPEG(80))
        if (p.brief.style !== 'kinetic-type' && i > 3) {
          const els = await s.eval<{ id: string; x: number; y: number; w: number; h: number; text: string | null }[]>(`RM.elements(${JSON.stringify(scene.id)})`)
          for (const e of els) if (e.text?.trim() && e.w > 0 && (e.x < -6 || e.y < -6 || e.x + e.w > p.width + 6 || e.y + e.h > p.height + 6)) cut.set(e.id, (cut.get(e.id) ?? 0) + 1)
        }
      }
      const blank = looks.filter((l) => spread(l) < 1.2).length
      if (blank === THUMBS) errors.push('Every frame is blank')
      else if (blank > THUMBS / 2) warnings.push('More than half of the scene is an empty frame')
      else if (spread(looks[0]) < 1.2) warnings.push('The first frame is empty')
      if (blank < THUMBS && Math.max(...looks.slice(1).map((l, i) => diff(l, looks[i]))) < 0.25) warnings.push('Almost nothing moves')
      for (const [id, n] of cut) if (n >= 4) warnings.push(`The text “${id}” runs outside the frame`)
      if (s.errors.length) warnings.push(...new Set(s.errors.filter((e) => !/favicon/.test(e)).slice(0, 3)))
      return { errors, warnings }
    } catch (e) {
      errors.push((e as Error).message)
      return { errors, warnings }
    } finally {
      release()
    }
  })

/** Five moments of a scene side by side, for Claude to look at. */
export async function reviewSheet(p: Project, s: Scene, out: string) {
  const dir = projectDir(p.id, 'previews', s.id, `r${s.rev}`)
  const pick = [0, 3, 6, 9, 11].map((i) => path.join(dir, `${String(i).padStart(2, '0')}.jpg`))
  fs.mkdirSync(path.dirname(out), { recursive: true })
  await run(ffmpeg(), ['-v', 'error', '-y', ...pick.flatMap((f) => ['-i', f]), '-filter_complex', 'hstack=inputs=5', '-q:v', '3', out])
}
