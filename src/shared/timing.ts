import type { AudioClip, Caption, Project, Scene } from './model.ts'

export const snap = (t: number, fps: number) => Math.round(t * fps) / fps
export const sceneStart = (p: Pick<Project, 'scenes'>, id: string) => {
  let t = 0
  for (const s of p.scenes) {
    if (s.id === id) return t
    t += s.duration
  }
  return 0
}
export const totalDuration = (p: Pick<Project, 'scenes'>) => p.scenes.reduce((n, s) => n + s.duration, 0)
export const sceneAt = (p: Pick<Project, 'scenes'>, t: number): Scene | null => {
  let end = 0
  for (const s of p.scenes) {
    end += s.duration
    if (t < end - 1e-6) return s
  }
  return p.scenes[p.scenes.length - 1] ?? null
}
export const absStart = (p: Pick<Project, 'scenes'>, c: Pick<AudioClip | Caption, 'sceneId' | 'start'>) =>
  c.sceneId && p.scenes.some((s) => s.id === c.sceneId) ? sceneStart(p, c.sceneId) + c.start : c.start

/** The stretch of its drawing that a scene shows, in the seconds it was animated for. */
export const shown = (s: Pick<Scene, 'show' | 'authored'>) => s.show ?? { from: 0, to: s.authored }
/** How many seconds of the drawing pass in one second of the film. */
export const pace = (s: Pick<Scene, 'show' | 'authored' | 'fit' | 'duration'>) => (s.fit === 'hold' ? 1 : (shown(s).to - shown(s).from) / s.duration)
/** The moment of the drawing that is seen t seconds into the scene. */
export const drawnAt = (s: Pick<Scene, 'show' | 'authored' | 'fit' | 'duration'>, t: number) => { const { from, to } = shown(s); return Math.min(to, Math.max(from, from + t * pace(s))) }

/** Re-anchor an absolute time to the scene underneath it, so the clip follows that scene. */
export const anchor = (p: Pick<Project, 'scenes'>, abs: number, follow: boolean) => {
  const s = follow ? sceneAt(p, abs) : null
  return s ? { sceneId: s.id, start: Math.max(0, abs - sceneStart(p, s.id)) } : { sceneId: null, start: Math.max(0, abs) }
}

/** Scale planned scene lengths so they add up to the requested length on exact frames. */
export function fitDurations(lengths: number[], target: number, fps: number): number[] {
  const total = lengths.reduce((a, b) => a + b, 0) || 1
  const frames = Math.round(target * fps)
  const raw = lengths.map((l) => (l / total) * frames)
  const out = raw.map((r) => Math.max(Math.round(fps / 2), Math.floor(r)))
  let left = frames - out.reduce((a, b) => a + b, 0)
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0])
  for (let k = 0; left !== 0 && k < 10000; k++) {
    const i = order[k % order.length][1]
    if (left > 0) { out[i]++; left-- } else if (out[i] > fps / 2) { out[i]--; left++ }
  }
  return out.map((f) => f / fps)
}
export const clock = (t: number) => {
  const s = Math.max(0, t)
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
}
export const timecode = (t: number, fps: number) => {
  const f = Math.round(Math.max(0, t) * fps)
  return `${String(Math.floor(f / fps / 60)).padStart(2, '0')}:${String(Math.floor(f / fps) % 60).padStart(2, '0')}:${String(f % fps).padStart(2, '0')}`
}
/** 00:08, the way a time reads next to a scene. */
export const mmss = (t: number) => {
  const s = Math.round(Math.max(0, t))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}
/** Every scene keeps this many small frames of itself. */
export const THUMBS = 12
/** The small frame that shows what is seen t seconds into a scene. The frames cover the whole drawing, also when a scene shows only a stretch of it. */
export const stillAt = (s: Pick<Scene, 'show' | 'authored' | 'fit' | 'duration'>, t: number) => thumbAt(s.show ? s.authored : s.duration, s.show ? drawnAt(s, t) : t)
export const thumbAt = (duration: number, local: number) => Math.min(THUMBS - 1, Math.max(0, Math.floor((local / Math.max(0.01, duration)) * THUMBS)))

const quoted = (l: string[]) => l.slice(0, 2).map((n) => `“${n}”`).join(' and ') + (l.length > 2 ? ` and ${l.length - 2} more` : '')
/** What a change to the order or length of scenes does to sound that does not move with them. */
export function syncWarning(before: Project, after: Project): string | null {
  const place = (p: Project) => p.scenes.map((s) => `${s.id}@${sceneStart(p, s.id).toFixed(3)}+${s.duration.toFixed(3)}`).join()
  if (place(before) === place(after)) return null
  const cut = after.audio.filter((a) => {
    const s = a.kind === 'narration' && a.sceneId ? after.scenes.find((x) => x.id === a.sceneId) : null
    const was = s && before.scenes.find((x) => x.id === s.id)
    return s && was && a.start + a.duration > s.duration + 0.05 && a.start + a.duration <= was.duration + 0.05
  })
  if (cut.length) return `The voice in ${quoted([...new Set(cut.map((a) => after.scenes.find((s) => s.id === a.sceneId)!.name))])} is now longer than the scene`
  const loose = after.audio.filter((a) => a.kind === 'narration' && !a.sceneId && a.start > 0.05)
  if (loose.length) return `${quoted(loose.map((a) => a.name))} stays at its place in the film, so it may no longer match the picture`
  return null
}
