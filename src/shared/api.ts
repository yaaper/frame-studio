import type { AudioClip, Brief, Project } from './model.ts'
import type { Op } from './ops.ts'

/** The three ways to direct a film. */
export const MODES = ['point', 'script', 'cutting'] as const
export type DirectorMode = (typeof MODES)[number]
/** What a new film starts with. The look can also be “the one used last”, which is an empty string. */
export type FilmDefaults = Pick<Brief, 'aspect' | 'seconds' | 'pacing' | 'captions' | 'language' | 'music' | 'sfx'> & { style: string; pictures: boolean }
export interface ExportDefaults {
  height: 720 | 1080
  /** Zero keeps the film's own frame rate. */
  fps: 0 | 24 | 25 | 30 | 50 | 60
  quality: 'draft' | 'good' | 'best'
  sound: boolean
  /** Save the cover and the words for the post next to the video. */
  kit: boolean
  after: 'nothing' | 'folder' | 'play'
}
export interface Settings {
  film: FilmDefaults
  export: ExportDefaults
  /** Where a film opens, and the Director mode of a film that has none of its own yet. */
  openIn: 'director' | 'studio'
  mode: DirectorMode | 'last'
  /** Light or dark, in every mode and on every page. With system, the app goes with the computer, also when that changes. */
  theme: 'system' | 'light' | 'dark'
  /** Who draws the title bar. Counts from the next start. */
  frame: 'own' | 'system'
  motion: 'system' | 'less'
  claudePath: string
  model: 'default' | 'sonnet' | 'opus' | 'haiku'
  projectsDir: string
  exportDir: string
  /** Export processes that draw frames side by side. */
  workers: number
  previewQuality: number
  reviewPass: boolean
  /** Command that reads text on stdin and writes a WAV to {out}. Empty means no voice. */
  voiceCommand: string
  /** Command that reads a description on stdin and draws a picture to {out}. {from} is a picture to redraw as shapes. Empty means no pictures. */
  pictureCommand: string
}
export type SettingsPatch = Partial<Omit<Settings, 'film' | 'export'>> & { film?: Partial<FilmDefaults>; export?: Partial<ExportDefaults> }
export type FolderKind = 'projectsDir' | 'exportDir'
export interface Place {
  dir: string
  usual: boolean
  /** Why the folder cannot be used right now, in words for the person. */
  problem: string | null
  free: number | null
  films: number
}
/** A folder the person picked, with what switching to it would mean. */
export interface Offer extends Place { same: boolean; moving: number; bytes: number; sameDisk: boolean; room: boolean }
export interface MoveState { done: number; total: number; name: string }
export interface ClaudeStatus {
  state: 'checking' | 'missing' | 'outdated' | 'signed-out' | 'ready' | 'error'
  path: string | null
  version: string | null
  plan: string | null
  detail: string
  tested: number | null
}
export interface ProjectCard {
  id: string; name: string; style: string; width: number; height: number; seconds: number; scenes: number; ready: number
  createdAt: number; updatedAt: number; stage: Project['gen']['stage']; frames: string[]
}
export interface Activity { at: number; text: string; sceneId: string | null; tone: 'work' | 'done' | 'warn' }
export interface LiveProject {
  project: Project
  /** Changes when the preview page has to be loaded again. */
  film: number
  canUndo: boolean
  canRedo: boolean
  busy: boolean
  activity: Activity | null
}
export interface SceneVersion { rev: number; at: number; note: string; frame: string | null }
export interface Snapshot { file: string; at: number; label: string }
/** film keeps the shape the scenes were drawn for. Other shapes show the whole picture on a soft copy of itself. */
export const SHAPES = { film: null, '9:16': [9, 16], '4:5': [4, 5], '1:1': [1, 1], '16:9': [16, 9] } as const
export type Shape = keyof typeof SHAPES
export interface ExportOptions { height: 720 | 1080; fps: 24 | 25 | 30 | 50 | 60; quality: 'draft' | 'good' | 'best'; shape: Shape; sound: boolean; kit?: boolean; dir: string; name: string }
/** “1080p” is the short side, whichever way the picture is turned. */
export function outSize(p: { width: number; height: number }, o: Pick<ExportOptions, 'height' | 'shape'>) {
  const [a, b] = SHAPES[o.shape] ?? [p.width, p.height]
  const even = (v: number) => Math.round(v / 2) * 2
  return { width: even((a * o.height) / Math.min(a, b)), height: even((b * o.height) / Math.min(a, b)) }
}
/** Bits per pixel measured on finished films: flat drawings sit at the low end, busy ones at the high end. */
const BITS: Record<string, number> = { 'living-scrapbook': 0.068, 'cartoon-world': 0.059, 'paper-theatre': 0.075, stickman: 0.013, 'ink-line': 0.027, 'pencil-sketch': 0.11, chalkboard: 0.047, silhouette: 0.019, 'kinetic-type': 0.0066 }
const FINER = { draft: 0.42, good: 1, best: 1.5 } as const
/** The same for video chips. They are quick, not thrifty. */
const FINER_CHIP = { draft: 0.65, good: 1.5, best: 3.4 } as const
export function estimateBytes(p: { width: number; height: number; brief: { style: string } }, seconds: number, o: Pick<ExportOptions, 'height' | 'shape' | 'fps' | 'quality' | 'sound'>, chip = false): [number, number] {
  const { width, height } = outSize(p, o)
  const audio = o.sound ? (o.quality === 'draft' ? 128000 : 192000) : 0
  // Twice the frames is not twice the size, because neighbours are more alike.
  const bits = width * height * 30 * (o.fps / 30) ** 0.6 * (BITS[p.brief.style] ?? 0.04) * (chip ? FINER_CHIP : FINER)[o.quality]
  return [0.65, 1.45].map((k) => ((bits * k + audio) * seconds) / 8) as [number, number]
}
export interface ExportState {
  projectId: string
  stage: 'preparing' | 'drawing' | 'sound' | 'finishing' | 'done' | 'failed' | 'cancelled'
  frame: number; frames: number; elapsed: number; eta: number | null
  file: string | null; bytes: number | null; seconds: number | null; checks: string[]; error: string | null
}
export interface RawMaterial { id: string; name: string; film: boolean; bytes: number }
export interface Idea { title: string; hook: string; story: string }
export interface StudyPart { ok: boolean; says: string }
export interface StudyFact { says: string; state: 'confirmed' | 'disputed' | 'wrong' | 'unsure'; note: string; source: string }
/** What Claude found in a script before it is locked. Every fix is tied to words that are in the script exactly once. */
export interface Study {
  /** The person's own script, untouched, or one written from their idea. */
  script: string; written: boolean
  strongest: string; opening: StudyPart; middle: StudyPart; ending: StudyPart
  /** The words a new opening takes the place of. With keep, it goes in front of them. */
  first: { quote: string; keep: boolean }
  hooks: { line: string; picture: string; why: string }[]
  fixes: { part: 'opening' | 'middle' | 'ending'; quote: string; instead: string; why: string }[]
  loop: string; searches: string[]; titles: string[]; told: string; gap: string; facts: StudyFact[]
  /** The web was searched for it. */
  web: boolean
}
type Part = 'opening' | 'story' | 'ending'
/** How one film did. The numbers are typed in by the person, and null while nobody did. */
export interface ResultRow {
  id: string; title: string; seconds: number; opening: string; line: string; story: string; ending: string
  views: number | null; stayed: number | null; watched: number | null; shares: number | null; made: number
  /** Still in the app. Other rows are films made elsewhere, or deleted ones whose numbers were kept. */
  film: boolean
  /** What the film itself knows, so nobody has to say it. */
  knows: Part[]
  typed: boolean
  /** Enough people saw it to compare it. */
  counts: boolean
}
export type ResultPatch = Partial<Pick<ResultRow, 'title' | 'seconds' | 'line' | Part | 'views' | 'stayed' | 'watched' | 'shares'>>
/** A kind that is ahead of the others: how far, and how many films that is based on. */
export interface ResultLead { part: Part; kind: string; points: number; films: number; others: number }
export interface Results { films: ResultRow[]; counted: number; stayed: number | null; watched: number | null; leads: ResultLead[] }
export interface LibraryItem {
  id: string; kind: 'music' | 'sfx' | 'narration' | 'image' | 'scene'
  name: string; note: string; url: string; duration: number; builtIn: boolean; source: string; style?: string
}
export interface Diagnostics { rows: { name: string; ok: boolean; value: string }[]; log: string[] }

export interface Attachment { file: string; name: string; url: string | null }
export type AudioTreatment = Partial<Pick<AudioClip, 'speed' | 'level' | 'clean'>>
export type SceneAction =
  /** sceneId null means the whole film. element narrows the request to one part of that scene. */
  | { kind: 'direct'; sceneId: string | null; element?: string | null; text: string; files?: string[] }
  /** Hands notes over, all together. They are worked through scene by scene, also when Claude is busy now. */
  | { kind: 'send'; ids: string[] }
  /** Other words for the voice of one scene. Spoken and captioned again, without Claude. */
  | { kind: 'say'; sceneId: string; text: string }
  /** Answers the question Claude stopped on. */
  | { kind: 'answer'; text: string }
  | { kind: 'regenerate'; sceneId: string }
  | { kind: 'add'; after: string | null; text: string; seconds: number }
  /** The words for the post. */
  | { kind: 'publish' }
  /** New music or new sounds, with a wish or without one. */
  | { kind: 'score'; what: 'music' | 'sounds'; text: string }
  /** Plays music and sounds again for the cut as it is now. No Claude needed. */
  | { kind: 'fit' }
  | { kind: 'resume' }

/** Everything the window may ask for. Each name is checked against this list in the preload and again in main. */
export interface Calls {
  /** The film alone on the whole screen. */
  'window.full': [{ on: boolean }, void]
  /** What the buttons of a title bar do, when the app draws its own. */
  'window.frame': [{ act: 'drag' | 'minimize' | 'maximize' | 'close' }, void]
  /** buttons says what this computer puts on which side of a title bar, for example “:minimize,maximize,close”. */
  'app.info': [void, { version: string; styles: string[]; ownFrame: boolean; buttons: string }]
  'app.diagnostics': [{ projectId?: string }, Diagnostics]
  'settings.get': [void, Settings]
  'settings.set': [SettingsPatch, Settings]
  /** Everything back to usual, except folders, the voice and the Claude program. */
  'settings.reset': [void, Settings]
  'settings.pick': [{ what: 'claudePath' }, Settings]
  'storage.places': [void, Record<FolderKind, Place>]
  'storage.choose': [{ what: FolderKind; usual?: boolean }, Offer | null]
  'storage.use': [{ what: FolderKind; dir: string; bring: boolean }, { settings: Settings; moved: number; stayed: number }]
  'storage.stop': [void, void]
  'storage.open': [{ what: FolderKind }, void]
  'storage.usage': [void, { projects: number; raw: number; caches: number; exports: number }]
  'storage.clean': [void, { freed: number }]
  /** What films were made from. film is false for a folder that holds nothing else. */
  'storage.raw': [void, RawMaterial[]]
  /** Deletes the raw material of these projects for good. The films stay. */
  'storage.clearRaw': [{ ids: string[] }, { freed: number }]
  'claude.check': [void, ClaudeStatus]
  'claude.login': [void, { started: boolean; url: string | null; detail: string }]
  'claude.test': [void, ClaudeStatus]
  /** A few stories to choose from, for someone who has none. wish is what they typed so far. */
  'claude.ideas': [{ style: string; seconds: number; wish: string }, Idea[]]
  /** Reads an idea or a script before the film is made. Null when it was stopped. */
  'claude.study': [{ brief: Brief; web: boolean }, Study | null]
  'claude.unstudy': [void, void]
  /** Opens a page that Claude found for a fact, in the person's own browser. */
  'app.source': [{ url: string }, void]
  'projects.list': [void, ProjectCard[]]
  'projects.create': [Brief, { id: string }]
  'projects.open': [{ id: string }, LiveProject]
  'projects.rename': [{ id: string; name: string }, void]
  'projects.duplicate': [{ id: string }, { id: string }]
  'projects.delete': [{ id: string }, void]
  'projects.import': [void, { id: string } | null]
  'projects.reveal': [{ id: string }, void]
  'project.op': [{ id: string; op: Op; live?: boolean; merge?: string }, void]
  'project.undo': [{ id: string }, void]
  'project.redo': [{ id: string }, void]
  'project.act': [{ id: string; action: SceneAction }, void]
  'project.stop': [{ id: string }, void]
  /** Forget the question Claude asked, and keep the film as it is. */
  'project.dismiss': [{ id: string }, void]
  'project.attach': [{ id: string }, Attachment[]]
  'project.snapshot': [{ id: string; label: string }, void]
  'project.versions': [{ id: string; sceneId: string }, SceneVersion[]]
  'project.snapshots': [{ id: string }, Snapshot[]]
  'project.restore': [{ id: string; file: string }, void]
  'audio.import': [{ id: string; kind: 'narration' | 'music' | 'sfx'; at: number }, { added: number }]
  'audio.use': [{ id: string; item: string; at: number }, void]
  'audio.peaks': [{ id: string; file: string }, { peaks: number[]; perSecond: number }]
  'audio.treat': [{ id: string; clip: string; patch: AudioTreatment }, void]
  'audio.speak': [{ id: string; text: string; at: number }, void]
  'layer.image': [{ id: string; at: number; item?: string }, { added: number }]
  /** How finished films did, what is usual, and what stands out. */
  'results.list': [void, Results]
  /** Only what was changed. An empty id adds a film that was made elsewhere. */
  'results.save': [{ id: string; patch: ResultPatch }, { id: string }]
  'results.forget': [{ id: string }, void]
  'library.list': [void, LibraryItem[]]
  'library.import': [{ kind: 'music' | 'sfx' | 'narration' | 'image' }, { added: number }]
  'library.delete': [{ item: string }, void]
  'library.saveScene': [{ id: string; sceneId: string }, void]
  'library.useScene': [{ id: string; item: string }, void]
  'export.start': [{ id: string; options: ExportOptions }, void]
  'export.cancel': [void, void]
  'export.reveal': [void, void]
  'export.play': [void, void]
  'export.pickDir': [{ dir: string }, { dir: string }]
  /** What would encode this film now, and whether that is a video chip or the processor. */
  'export.encoder': [{ id: string; options: ExportOptions }, { place: string; chip: boolean }]
  /** Brings the cover and the words beside the last video up to date, and says whether the film needs the AI label. */
  'export.kit': [{ id: string }, { label: { needed: boolean; text: string }; files: string[] }]
}
export const CALLS = [
  'window.full', 'window.frame', 'app.info', 'app.diagnostics', 'settings.get', 'settings.set', 'settings.reset', 'settings.pick', 'storage.places', 'storage.choose', 'storage.use', 'storage.stop', 'storage.open', 'storage.usage', 'storage.clean', 'storage.raw', 'storage.clearRaw', 'claude.check', 'claude.login', 'claude.test', 'claude.ideas',
  'claude.study', 'claude.unstudy', 'app.source', 'projects.list', 'projects.create', 'projects.open', 'projects.rename', 'projects.duplicate', 'projects.delete', 'projects.import', 'projects.reveal',
  'project.op', 'project.undo', 'project.redo', 'project.act', 'project.stop', 'project.dismiss', 'project.attach', 'project.snapshot', 'project.versions', 'project.snapshots', 'project.restore',
  'results.list', 'results.save', 'results.forget',
  'audio.import', 'audio.use', 'audio.peaks', 'audio.treat', 'audio.speak', 'layer.image', 'library.list', 'library.import', 'library.delete', 'library.saveScene', 'library.useScene',
  'export.start', 'export.cancel', 'export.reveal', 'export.play', 'export.pickDir', 'export.encoder', 'export.kit'
] as const satisfies readonly (keyof Calls)[]

export interface Events {
  'project.changed': LiveProject
  'project.activity': { id: string; activity: Activity }
  'claude.status': ClaudeStatus
  'export.state': ExportState
  'storage.move': MoveState | null
  /** What the check of a script is doing now. */
  'study.state': { text: string }
  'toast': { text: string; tone: 'info' | 'error' }
  'window.full': { on: boolean }
  /** The window fills the screen, or no longer does. */
  'window.large': { on: boolean }
}
export const EVENTS = ['project.changed', 'project.activity', 'claude.status', 'export.state', 'storage.move', 'study.state', 'toast', 'window.full', 'window.large'] as const satisfies readonly (keyof Events)[]

export interface StudioBridge {
  call<K extends keyof Calls>(name: K, ...args: Calls[K][0] extends void ? [] : [Calls[K][0]]): Promise<Calls[K][1]>
  on<K extends keyof Events>(name: K, fn: (payload: Events[K]) => void): () => void
}
