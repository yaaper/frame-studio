import { create } from 'zustand'
import type { Activity, Attachment, ClaudeStatus, ExportState, FolderKind, LiveProject, MoveState, Place, ProjectCard, Settings } from '../../../shared/api'
import type { Brief, Project } from '../../../shared/model'
import { applyOp, type Op } from '../../../shared/ops'
import { styleById, STYLES } from '../../../shared/styles'
import { call } from './bridge'

export type Page = 'home' | 'explore' | 'new' | 'projects' | 'library' | 'settings' | 'studio'
export type Selection = { kind: 'scene' | 'audio' | 'caption' | 'layer'; id: string } | { kind: 'element'; id: string; sceneId: string }
export interface Toast { id: number; text: string; tone: 'info' | 'error'; action?: { label: string; run: () => void } }
export type SettingsTab = 'storage' | 'film' | 'export' | 'workspace' | 'claude' | 'voice' | 'speed' | 'keys' | 'help'
export type Layout = 'strip' | 'desk'
export type Scope = 'layer' | 'scene' | 'film'
export type PanelTab = 'media' | 'scenes' | 'layers' | 'audio' | 'assets'
export type Draft = Omit<Brief, 'style'> & { style: string }
/** A new film starts with what Settings says. Without a fixed look there, the one used last stays. */
export function blankDraft(last = STYLES[0].id, s?: Settings | null): Draft {
  const { style: fixed, ...film } = s?.film ?? { style: '', seconds: 30, aspect: '9:16' as const, captions: 'auto' as const, language: 'English', music: 'auto', sfx: true, pacing: 'balanced' as const, pictures: false }
  const style = fixed || last
  return { story: '', title: '', message: '', format: null, colors: '', narration: styleById(style).narrated, approve: true, ...film, style }
}

/** live.project is the film itself, and the only thing that is saved. Everything else here is about what is on screen. */
interface State {
  page: Page
  projects: ProjectCard[] | null
  claude: ClaudeStatus
  settings: Settings | null
  settingsTab: SettingsTab
  places: Record<FolderKind, Place> | null
  move: MoveState | null
  draft: Draft
  live: LiveProject | null
  view: 'director' | 'editor'
  /** How Director View is laid out. Remembered for each film on this computer. */
  layout: Layout
  /** What Play plays. */
  playScope: 'scene' | 'film'
  /** What a direction to Claude is about. */
  scope: Scope
  /** The film alone on the whole screen. */
  cinema: boolean
  drawer: boolean
  tab: PanelTab
  /** Edits on their way to disk, and whether the last one failed. */
  saving: number
  unsaved: boolean
  /** The saved frame each scene was last left on, so a still and the film show the same moment. */
  thumbs: Record<string, number>
  sceneId: string | null
  sel: Selection | null
  exportOpen: boolean
  exporting: ExportState | null
  /** What is being written to Claude. It stays when the view changes. */
  words: string
  files: Attachment[]
  /** The last note from the studio that was read and put away. */
  readNote: string | null
  toasts: Toast[]
  activity: Activity | null
}
export const useStudio = create<State>(() => ({
  page: 'home', projects: null, draft: blankDraft(), live: null, view: 'director', layout: 'strip', playScope: 'film', scope: 'scene', cinema: false, drawer: false, tab: 'media', saving: 0, unsaved: false, thumbs: {}, sceneId: null, sel: null, exportOpen: false, exporting: null, words: '', files: [], readNote: null, toasts: [], activity: null, settings: null, settingsTab: 'storage', places: null, move: null,
  claude: { state: 'checking', path: null, version: null, plan: null, detail: '', tested: null }
}))
export const set = useStudio.setState
export const get = useStudio.getState

let toastId = 0
export const dropToast = (id: number) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
export function toast(text: string, tone: Toast['tone'] = 'info', action?: Toast['action']) {
  const id = ++toastId
  set((s) => ({ toasts: [...s.toasts.filter((t) => t.text !== text).slice(-2), { id, text, tone, action }] }))
  setTimeout(() => dropToast(id), tone === 'error' ? 9000 : action ? 7000 : 4200)
}
export const go = (page: Page) => set({ page })
export const goSettings = (settingsTab: SettingsTab) => set({ page: 'settings', settingsTab })
/** Settings take effect at once, also in a new film nobody has started writing. */
export function takeSettings(settings: Settings) {
  document.documentElement.dataset.motion = settings.motion
  const { draft, settings: was } = get()
  const fresh = !draft.story.trim() && !draft.title && JSON.stringify(was?.film) !== JSON.stringify(settings.film)
  set({ settings, ...(fresh ? { draft: blankDraft(draft.style, settings) } : {}) })
}
export const refreshPlaces = async () => set({ places: await call('storage.places') })
/** Looks told by a voice turn narration on, unless the person already chose otherwise. */
export const pickLook = (id: string) => set((s) => ({ draft: { ...s.draft, style: id, narration: s.draft.narration === styleById(s.draft.style).narrated ? styleById(id).narrated : s.draft.narration } }))
export const setDraft = (patch: Partial<Draft>) => set((s) => ({ draft: { ...s.draft, ...patch } }))
export const refreshProjects = async () => set({ projects: await call('projects.list') })

export async function openProject(id: string) {
  const live = await call('projects.open', { id })
  const first = live.project.scenes[0]?.id ?? null
  const kept = localStorage.getItem(`layout:${id}`)
  const s = get().settings
  const layout = kept === 'desk' || kept === 'strip' ? kept : (s?.layout ?? 'strip')
  // A film that is still being drawn has nothing to edit yet, so it opens where it can be watched.
  const drawn = first && live.project.scenes.every((x) => x.rev > 0) && !live.busy
  set({ live, page: 'studio', view: drawn ? (s?.openIn ?? 'director') : 'director', layout, cinema: false, drawer: false, scope: 'scene', thumbs: {}, saving: 0, unsaved: false, words: '', files: [], readNote: live.project.notes.filter((n) => n.from === 'studio').at(-1)?.id ?? null, sceneId: first, sel: first ? { kind: 'scene', id: first } : null, activity: live.activity })
}
export function setLayout(layout: Layout) {
  const id = get().live?.project.id
  if (id) localStorage.setItem(`layout:${id}`, layout)
  set({ layout })
}
export function takeLive(live: LiveProject) {
  const s = get()
  if (s.live?.project.id !== live.project.id) return
  const ids = live.project.scenes.map((x) => x.id)
  const sceneId = s.sceneId && ids.includes(s.sceneId) ? s.sceneId : (ids[0] ?? null)
  if (waiting.length) live = { ...live, project: waiting.reduce(applyOp, live.project) }
  const p = live.project
  const alive = !s.sel || (s.sel.kind === 'scene' ? ids.includes(s.sel.id) : s.sel.kind === 'element' ? ids.includes(s.sel.sceneId) : s.sel.kind === 'audio' ? p.audio.some((a) => a.id === s.sel!.id) : s.sel.kind === 'caption' ? p.captions.some((a) => a.id === s.sel!.id) : p.layers.some((a) => a.id === s.sel!.id))
  set({ live, sceneId, activity: live.activity ?? (live.busy ? s.activity : null), sel: alive ? s.sel : sceneId ? { kind: 'scene', id: sceneId } : null })
}
/** Edits sent but not yet confirmed. They are laid over every copy that arrives, so a quick series of edits never flickers. */
let waiting: Op[] = []
/** Show an edit at once. The saved project follows from the main process a moment later. */
export const draftOp = (op: Op) => set((s) => (s.live ? { live: { ...s.live, project: applyOp(s.live.project, op) } } : {}))
export async function edit(op: Op, opt: { live?: boolean; merge?: string } = {}) {
  const live = get().live
  if (!live) return
  if (op.type !== 'scene.duplicate' && op.type !== 'scene.rev') draftOp(op)
  set((s) => ({ saving: s.saving + 1 }))
  const shown = op.type !== 'scene.duplicate' && op.type !== 'scene.rev'
  if (shown) waiting.push(op)
  try { await call('project.op', { id: live.project.id, op, ...opt }); set({ unsaved: false }) } catch (e) {
    waiting = waiting.filter((o) => o !== op)
    toast((e as Error).message, 'error')
    set({ unsaved: true })
    // Show what is really on disk again.
    await call('projects.open', { id: live.project.id }).then((l) => { if (get().live?.project.id === l.project.id) set({ live: l, unsaved: false }) }, () => {})
  } finally { waiting = waiting.filter((o) => o !== op); set((s) => ({ saving: Math.max(0, s.saving - 1) })) }
}
export const useProject = (): Project => useStudio((s) => s.live!.project)
export const lookName = (id: string) => styleById(id).name
