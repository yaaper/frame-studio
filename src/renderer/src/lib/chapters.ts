import type { Project, Scene } from '../../../shared/model'

export interface ChapterView { i: number; name: string; scenes: Scene[]; start: number; seconds: number }
/** A film is a list of chapters. A short film simply has one. */
export function chaptersOf(p: Pick<Project, 'scenes' | 'chapters' | 'name'>): ChapterView[] {
  const names = new Map((p.chapters ?? []).map((c) => [c.scene, c.name]))
  const out: ChapterView[] = []
  let t = 0
  for (const s of p.scenes) {
    if (!out.length || names.has(s.id)) out.push({ i: out.length, name: names.get(s.id) ?? p.name, scenes: [], start: t, seconds: 0 })
    const c = out[out.length - 1]
    c.scenes.push(s)
    c.seconds += s.duration
    t += s.duration
  }
  return out
}
export const chapterOf = (p: Project, sceneId: string | null) => chaptersOf(p).find((c) => c.scenes.some((s) => s.id === sceneId)) ?? null
