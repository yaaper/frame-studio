import { create } from 'zustand'
import { MODES, type Activity, type ClaudeStatus, type DirectorMode, type ExportState, type FolderKind, type LiveProject, type MoveState, type Place, type ProjectCard, type Settings } from '../../../shared/api'
import type { Brief, Project } from '../../../shared/model'
import { ANSWERED, applyOp, type Op } from '../../../shared/ops'
import { styleById, STYLES } from '../../../shared/styles'
import { sceneAt } from '../../../shared/timing'
import { call } from './bridge'
import type { Checked } from './study'

export type Page = 'film' | 'films' | 'new' | 'looks' | 'library' | 'results' | 'settings' | 'export'
/** Director is simple and visual. Studio is the full editor. */
export type View = 'director' | 'studio'
export type Selection = { kind: 'scene' | 'audio' | 'caption' | 'layer'; id: string } | { kind: 'element'; id: string; sceneId: string }
export interface Toast { id: number; text: string; tone: 'info' | 'error'; action?: { label: string; run: () => void; /** It takes back what was done last, so it is gone as soon as something else is done. */ undo?: boolean } }
export type SettingsTab = 'storage' | 'film' | 'export' | 'workspace' | 'claude' | 'voice' | 'speed' | 'keys' | 'help'
/** What a direction in the Studio is about. */
export type Scope = 'part' | 'scene' | 'film'
export type PanelTab = 'scenes' | 'script' | 'media' | 'layers' | 'audio' | 'assets'
export type Draft = Omit<Brief, 'style'> & { style: string }
/** A film that Claude is working on, open or not. */
export interface Job { id: string; name: string; stage: Project['gen']['stage']; ready: number; scenes: number; notes: number; activity: Activity | null }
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
  /** The computer is set to dark. While Settings say light or dark, the page only hears its own choice here. */
  night: boolean
  settingsTab: SettingsTab
  places: Record<FolderKind, Place> | null
  move: MoveState | null
  draft: Draft
  /** The script of the new film while it is checked, and what the check is doing. It outlives a closed window, because it took minutes. */
  study: Checked | null
  studying: string | null
  /** Whether the check may search the web. */
  web: boolean
  live: LiveProject | null
  view: View
  /** The way of directing that is on. Remembered for each film on this computer. */
  mode: DirectorMode
  /** The side bar shows only pictures. */
  fold: boolean
  jobs: Record<string, Job>
  /** Films that were opened, for the tabs of the Studio. */
  tabs: { id: string; name: string }[]
  /** What Play plays. */
  playScope: 'scene' | 'film'
  scope: Scope
  /** The film alone on the whole screen. */
  cinema: boolean
  find: boolean
  tab: PanelTab
  /** Edits on their way to disk, and whether the last one failed. */
  saving: number
  unsaved: boolean
  sceneId: string | null
  sel: Selection | null
  exporting: ExportState | null
  /** The note that is being written now. */
  writing: string | null
  /** An earlier drawing of a scene that is held over the film, to compare. */
  before: { sceneId: string; rev: number } | null
  /** Where a film that was open before goes on. */
  resume: number | null
  /** The last message from Claude that was read and put away. */
  readNote: string | null
  toasts: Toast[]
  activity: Activity | null
}
const night = matchMedia('(prefers-color-scheme: dark)')
const isMode = (m: unknown): m is DirectorMode => MODES.includes(m as DirectorMode)
export const useStudio = create<State>(() => ({
  page: 'films', projects: null, draft: blankDraft(), study: null, studying: null, web: localStorage.getItem('web') !== 'off', live: null, view: 'director', mode: 'point', fold: localStorage.getItem('fold') === 'on', jobs: {}, tabs: [], playScope: 'film', scope: 'scene', cinema: false, find: false, tab: 'scenes', saving: 0, unsaved: false, sceneId: null, sel: null, exporting: null, writing: null, before: null, resume: null, readNote: null, toasts: [], activity: null, settings: null, night: night.matches, settingsTab: 'storage', places: null, move: null,
  claude: { state: 'checking', path: null, version: null, plan: null, detail: '', tested: null }
}))
export const set = useStudio.setState
export const get = useStudio.getState

/** Light or dark: what was chosen, or else what the computer says. */
export const toneOf = ({ settings, night }: Pick<State, 'settings' | 'night'>) => (!settings || settings.theme === 'system' ? (night ? 'dark' : 'light') : settings.theme)
/** The look of the whole window follows the mode and the tone. They are set on the page itself, so that every colour changes at once. */
function wear(s: State) {
  // Until the settings are here, the window keeps the colours it was opened with.
  if (!s.settings) return
  const d = document.documentElement.dataset
  const [mode, tone] = [s.view === 'studio' ? 'studio' : s.mode, toneOf(s)]
  if (d.mode !== mode) d.mode = mode
  // Kept for as long as the window is open, in case its page has to be loaded once more.
  if (d.tone !== tone || !sessionStorage.getItem('tone')) { d.tone = tone; sessionStorage.setItem('tone', tone) }
}
useStudio.subscribe(wear)
night.addEventListener('change', () => set({ night: night.matches }))
// However full screen ends, the window of the system goes along.
useStudio.subscribe((s, was) => { if (s.cinema !== was.cinema) void call('window.full', { on: s.cinema }).catch(() => {}) })

try {
  const kept = JSON.parse(localStorage.getItem('study') ?? 'null') as { study: Checked; draft: Draft } | null
  if (kept?.study?.data?.hooks && kept.draft?.story) set({ study: kept.study, draft: { ...blankDraft(), ...kept.draft } })
} catch { localStorage.removeItem('study') }
let keeping: ReturnType<typeof setTimeout> | undefined
useStudio.subscribe((s, was) => {
  if (s.study === was.study && (!s.study || s.draft === was.draft)) return
  clearTimeout(keeping)
  if (!s.study) return localStorage.removeItem('study')
  keeping = setTimeout(() => { const { study, draft } = get(); if (study) localStorage.setItem('study', JSON.stringify({ study, draft })) }, 300)
})
export const patchStudy = (f: (c: Checked) => Checked) => set((s) => (s.study ? { study: f(s.study) } : {}))
export const setWeb = (web: boolean) => { localStorage.setItem('web', web ? 'on' : 'off'); set({ web }) }

let toastId = 0
export const dropToast = (id: number) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
export function toast(text: string, tone: Toast['tone'] = 'info', action?: Toast['action']) {
  const id = ++toastId
  set((s) => ({ toasts: [...s.toasts.filter((t) => t.text !== text).slice(-2), { id, text, tone, action }] }))
  setTimeout(() => dropToast(id), tone === 'error' ? 9000 : action ? 7000 : 4200)
}
const oldNews = () => { if (get().toasts.some((t) => t.action?.undo)) set((s) => ({ toasts: s.toasts.filter((t) => !t.action?.undo) })) }
/** What has to be saved before the view changes, such as words that are still being typed. */
const leaving = new Set<() => void>()
export const onLeave = (fn: () => void) => { leaving.add(fn); return () => void leaving.delete(fn) }
const leave = () => { const a = document.activeElement; if (a instanceof HTMLElement && a.matches('textarea, input:not([type=radio], [type=checkbox], [type=range])')) a.blur(); leaving.forEach((f) => f()) }
export const go = (page: Page) => { leave(); set({ page, cinema: false }) }
export const goSettings = (settingsTab: SettingsTab) => { leave(); set({ page: 'settings', settingsTab }) }
export const setFold = (fold: boolean) => { localStorage.setItem('fold', fold ? 'on' : 'off'); set({ fold }) }

let started = false
/** Settings take effect at once, also in a new film nobody has started writing. */
export function takeSettings(settings: Settings) {
  document.documentElement.dataset.motion = settings.motion
  const { draft, settings: was, live } = get()
  const fresh = !draft.story.trim() && !draft.title && JSON.stringify(was?.film) !== JSON.stringify(settings.film)
  // Without a film open, the window looks the way the next film will open.
  const first = !started || (!live && (was?.openIn !== settings.openIn || was?.mode !== settings.mode))
  started = true
  set({ settings, ...(fresh ? { draft: blankDraft(draft.style, settings) } : {}), ...(first ? { view: settings.openIn, mode: usualMode(settings) } : {}) })
}
const usualMode = (s: Settings | null): DirectorMode => { const last = localStorage.getItem('mode'); return s?.mode === 'last' ? (isMode(last) ? last : 'point') : isMode(s?.mode) ? s.mode : 'point' }
export const refreshPlaces = async () => set({ places: await call('storage.places') })
/** Looks told by a voice turn narration on, unless the person already chose otherwise. */
export const pickLook = (id: string) => set((s) => ({ draft: { ...s.draft, style: id, narration: s.draft.narration === styleById(s.draft.style).narrated ? styleById(id).narrated : s.draft.narration } }))
export const setDraft = (patch: Partial<Draft>) => set((s) => ({ draft: { ...s.draft, ...patch } }))
/** The list keeps its order while the app is open, so that no film moves away under the pointer. New ones come first. */
export async function refreshProjects() {
  const now = await call('projects.list')
  const order = new Map((get().projects ?? []).map((p, i) => [p.id, i]))
  set({ projects: [...now].sort((a, b) => (order.get(a.id) ?? -1) - (order.get(b.id) ?? -1)) })
}

// ---- the open film ----------------------------------------------------------------------
/** Where each film was left while the app is open. */
const spots = new Map<string, { sceneId: string | null; t: number; view: View; mode: DirectorMode }>()
let where: () => number = () => 0
/** The player tells where the film stands, so that a film can be opened again at the same moment. */
export const tellWhere = (fn: () => number) => { where = fn }
const jobOf = (l: LiveProject): Job => ({ id: l.project.id, name: l.project.name, stage: l.project.gen.stage, ready: l.project.scenes.filter((s) => s.rev > 0).length, scenes: l.project.scenes.length, notes: (l.project.wishes ?? []).filter((w) => w.state === 'waiting' || w.state === 'working').length, activity: l.activity })
const withJob = (jobs: State['jobs'], l: LiveProject): State['jobs'] => {
  const { [l.project.id]: was, ...rest } = jobs
  return l.busy ? { ...rest, [l.project.id]: { ...jobOf(l), activity: l.activity ?? was?.activity ?? null } } : was ? rest : jobs
}
export async function openProject(id: string, at?: { view?: View; mode?: DirectorMode }): Promise<boolean> {
  leave()
  const s = get()
  if (s.live?.project.id === id) { set({ page: 'film', ...at }); return true }
  const live = await call('projects.open', { id }).catch((e: Error) => { toast(e.message, 'error'); return null })
  if (!live) return false
  if (s.live) spots.set(s.live.project.id, { sceneId: s.sceneId, t: where(), view: s.view, mode: s.mode })
  oldNews()
  const p = live.project
  const was = spots.get(id)
  const kept = JSON.parse(localStorage.getItem(`film:${id}`) ?? '{}') as { view?: View; mode?: DirectorMode }
  const sceneId = p.scenes.some((x) => x.id === was?.sceneId) ? was!.sceneId : (p.scenes[0]?.id ?? null)
  // A film that is still being drawn has nothing to edit yet, so it opens where it can be watched.
  const drawn = p.scenes.length > 0 && p.scenes.every((x) => x.rev > 0) && !live.busy
  const view = at?.view ?? (drawn ? (was?.view ?? (kept.view === 'studio' || kept.view === 'director' ? kept.view : (s.settings?.openIn ?? 'director'))) : 'director')
  const mode = at?.mode ?? (isMode(kept.mode) ? kept.mode : usualMode(s.settings))
  waiting = []
  set((x) => ({
    live, page: 'film', view, mode, cinema: false, scope: 'scene', saving: 0, unsaved: false, writing: null, before: null, resume: was?.t ?? null, readNote: p.notes.filter((n) => n.from === 'studio').at(-1)?.id ?? null, sceneId, sel: sceneId ? { kind: 'scene', id: sceneId } : null, activity: live.activity,
    jobs: withJob(x.jobs, live), tabs: x.tabs.some((t) => t.id === id) ? x.tabs.map((t) => (t.id === id ? { id, name: p.name } : t)) : [...x.tabs, { id, name: p.name }].slice(-8)
  }))
  return true
}
/** Nothing is open any more, for example because the film was deleted or the folder changed. */
export const closeProject = (id?: string) => set((s) => ({ tabs: id ? s.tabs.filter((t) => t.id !== id) : [], ...(!id || s.live?.project.id === id ? { live: null, writing: null, sel: null, sceneId: null, page: s.page === 'film' || s.page === 'export' ? 'films' : s.page } : {}) }))
const remember = () => { const { live, view, mode } = get(); if (live) localStorage.setItem(`film:${live.project.id}`, JSON.stringify({ view, mode })); localStorage.setItem('mode', mode) }
export function setMode(mode: DirectorMode) { leave(); set({ mode, view: 'director', page: get().live ? 'film' : get().page }); remember() }
export function setView(view: View) { leave(); set({ view, page: get().live ? 'film' : get().page }); remember() }

/** What stays selected in another copy of the film. When the scene on screen is gone, it is the one that is seen there now. */
function selected({ sceneId: was, sel }: State, p: Project): Pick<State, 'sceneId' | 'sel'> {
  const has = (l: { id: string }[], id: string | null) => l.some((x) => x.id === id)
  const sceneId = has(p.scenes, was) ? was : (sceneAt(p, where())?.id ?? null)
  const alive = !sel || (sel.kind === 'element' ? has(p.scenes, sel.sceneId) : has(sel.kind === 'scene' ? p.scenes : sel.kind === 'audio' ? p.audio : sel.kind === 'caption' ? p.captions : p.layers, sel.id))
  return { sceneId, sel: alive ? sel : sceneId ? { kind: 'scene', id: sceneId } : null }
}
export function takeLive(live: LiveProject) {
  const s = get()
  if (s.live?.project.id !== live.project.id) { set({ jobs: withJob(s.jobs, live) }); return }
  if (waiting.length) live = { ...live, project: waiting.reduce(applyOp, live.project) }
  const p = live.project
  set({ live, ...selected(s, p), activity: live.activity ?? (live.busy ? s.activity : null), jobs: withJob(s.jobs, live), ...(s.live.project.name !== p.name ? { tabs: s.tabs.map((t) => (t.id === p.id ? { ...t, name: p.name } : t)) } : {}) })
}
export function takeActivity(id: string, activity: Activity) {
  set((s) => ({ ...(s.live?.project.id === id ? { activity } : {}), ...(s.jobs[id] ? { jobs: { ...s.jobs, [id]: { ...s.jobs[id], activity } } } : {}) }))
}
/** Edits sent but not yet confirmed. They are laid over every copy that arrives, so a quick series of edits never flickers. */
let waiting: Op[] = []
/** Show an edit at once. The saved project follows from the main process a moment later. */
export const draftOp = (op: Op) => set((s) => { if (!s.live) return {}; const project = applyOp(s.live.project, op); return { live: { ...s.live, project }, ...selected(s, project) } })
export async function edit(op: Op, opt: { live?: boolean; merge?: string } = {}): Promise<boolean> {
  const live = get().live
  if (!live) return false
  const shown = !ANSWERED.has(op.type)
  if (!op.type.startsWith('wish.')) oldNews()
  if (shown) { draftOp(op); waiting.push(op) }
  set((s) => ({ saving: s.saving + 1 }))
  try { await call('project.op', { id: live.project.id, op, ...opt }); set({ unsaved: false }); return true } catch (e) {
    waiting = waiting.filter((o) => o !== op)
    toast((e as Error).message, 'error')
    set({ unsaved: true })
    // Show what is really on disk again.
    await call('projects.open', { id: live.project.id }).then((l) => { if (get().live?.project.id === l.project.id) { takeLive(l); set({ unsaved: false }) } }, () => {})
    return false
  } finally { waiting = waiting.filter((o) => o !== op); set((s) => ({ saving: Math.max(0, s.saving - 1) })) }
}
export const useProject = (): Project => useStudio((s) => s.live!.project)
