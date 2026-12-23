import { inspect } from './checks'
import { app, dialog, ipcMain, shell, type BrowserWindow } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { CALLS, SHAPES as FRAME_SHAPES, type Calls, type ClaudeStatus, type Events } from '../shared/api'
import { AUDIO_KINDS, Brief, SCENE_ID } from '../shared/model'
import { Op } from '../shared/ops'
import { STYLES } from '../shared/styles'
import { anchor } from '../shared/timing'
import { claude } from './claude'
import { inside, ffmpeg, logLines, run, saveSettings, settings, SettingsPatchShape, userDir, usualSettings, writeLog } from './env'
import { cancelExport, isExporting, lastExport, onExport, startExport } from './exporter'
import * as M from './media'
import { act, dismiss, isRunning, onActivity, produce, stop } from './production'
import * as Store from './storage'
import * as S from './store'

const pid = z.string().regex(/^[a-z0-9-]{4,64}$/)
const sid = z.string().regex(SCENE_ID)
const item = z.string().max(60)
const seconds = z.number().finite().min(0).max(3600)
const none = z.undefined()
const id = z.object({ id: pid })
const kind = z.object({ what: z.enum(['projectsDir', 'exportDir']) })

/** Every request is checked against its shape before anything happens. */
const SHAPES: { [K in keyof Calls]: z.ZodType } = {
  'window.full': z.object({ on: z.boolean() }),
  'app.info': none,
  'app.diagnostics': z.object({ projectId: pid.optional() }),
  'settings.get': none,
  'settings.set': SettingsPatchShape, 'settings.reset': none, 'settings.pick': z.object({ what: z.literal('claudePath') }),
  'storage.places': none, 'storage.stop': none, 'storage.choose': kind.extend({ usual: z.boolean().optional() }), 'storage.use': kind.extend({ dir: z.string().min(1).max(500), bring: z.boolean() }), 'storage.open': kind,
  'storage.usage': none, 'storage.clean': none, 'claude.check': none, 'claude.login': none, 'claude.test': none, 'projects.list': none,
  'projects.create': Brief.extend({ style: z.enum(STYLES.map((s) => s.id) as [string, ...string[]]) }),
  'projects.open': id, 'projects.rename': id.extend({ name: z.string().min(1).max(100) }), 'projects.duplicate': id, 'projects.delete': id, 'projects.import': none, 'projects.reveal': id,
  'project.op': id.extend({ op: Op, live: z.boolean().optional(), merge: z.string().max(80).optional() }),
  'project.undo': id, 'project.redo': id,
  'project.act': id.extend({
    action: z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('direct'), sceneId: sid.nullable(), element: item.nullable().optional(), text: z.string().min(1).max(4000), files: z.array(z.string().max(240).regex(/^assets\/notes\/[^/\\]+$/)).max(6).optional() }),
      z.object({ kind: z.literal('answer'), text: z.string().min(1).max(1000) }),
      z.object({ kind: z.literal('regenerate'), sceneId: sid }),
      z.object({ kind: z.literal('add'), after: sid.nullable(), text: z.string().min(1).max(1200), seconds: z.number().min(1).max(60) }),
      z.object({ kind: z.literal('resume') })
    ])
  }),
  'project.stop': id, 'project.dismiss': id, 'project.attach': id, 'project.snapshot': id.extend({ label: z.string().min(1).max(120) }), 'project.versions': id.extend({ sceneId: sid }), 'project.snapshots': id, 'project.restore': id.extend({ file: z.string().regex(/^\d+\.json$/) }),
  'audio.import': id.extend({ kind: z.enum(AUDIO_KINDS), at: seconds }), 'audio.use': id.extend({ item, at: seconds }), 'audio.peaks': id.extend({ file: z.string().max(240) }), 'audio.speak': id.extend({ text: z.string().min(1).max(3000), at: seconds }),
  'audio.treat': id.extend({ clip: item, patch: z.object({ speed: z.number().min(0.5).max(2), level: z.boolean(), clean: z.boolean() }).partial() }),
  'layer.image': id.extend({ at: seconds, item: item.optional() }),
  'library.list': none, 'library.import': z.object({ kind: z.enum(['music', 'sfx', 'narration', 'image']) }), 'library.delete': z.object({ item }), 'library.saveScene': id.extend({ sceneId: sid }), 'library.useScene': id.extend({ item }),
  'export.start': id.extend({ options: z.object({ height: z.union([z.literal(720), z.literal(1080)]), fps: z.union([z.literal(24), z.literal(25), z.literal(30), z.literal(50), z.literal(60)]), quality: z.enum(['draft', 'good', 'best']), shape: z.enum(Object.keys(FRAME_SHAPES) as [keyof typeof FRAME_SHAPES]), sound: z.boolean(), dir: z.string().min(1).max(500), name: z.string().min(1).max(120) }) }),
  'export.cancel': none, 'export.reveal': none, 'export.play': none, 'export.pickDir': z.object({ dir: z.string().max(500) })
}

export function wire(win: BrowserWindow, trusted: (url: string) => boolean) {
  const send = <K extends keyof Events>(name: K, payload: Events[K]) => { if (!win.isDestroyed()) win.webContents.send('studio-event', name, payload) }
  const files = async (name: string, extensions: string[], many = true) => (await dialog.showOpenDialog(win, { properties: many ? ['openFile', 'multiSelections'] : ['openFile'], filters: [{ name, extensions }] })).filePaths
  const folder = async (at: string, title?: string) => (await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'], defaultPath: at, title })).filePaths[0]
  const stills = new Set<Promise<void>>()
  const reachable = () => { const why = Store.trouble('projectsDir'); if (why) throw new Error(`Your films folder is not there. ${why}`) }
  const status = async (p: Promise<ClaudeStatus>) => { const s = await p; send('claude.status', s); return s }
  const background = (p: Promise<unknown>) => void p.catch((e: Error) => { writeLog(e.stack ?? e.message); send('toast', { text: e.message, tone: 'error' }) })
  const add = (projectId: string, op: Op) => S.op(projectId, op)
  const exportDirs = new Set<string>([settings().exportDir])

  S.onChange((l) => send('project.changed', l))
  onActivity((projectId, activity) => send('project.activity', { id: projectId, activity }))
  let shown: string | null = null
  onExport((s) => {
    send('export.state', s)
    if (s.stage !== 'done' || !s.file || s.file === shown) return
    shown = s.file
    if (settings().export.after === 'folder') shell.showItemInFolder(s.file)
    if (settings().export.after === 'play') void shell.openPath(s.file)
  })
  win.on('leave-full-screen', () => send('window.full', { on: false }))

  const isCache = (f: string) => /[\\/]logs[\\/][^\\/]+\.jsonl$|[\\/]previews[\\/]peaks-|[\\/]incoming[\\/]|[\\/]film-(check|export)\.html$|[\\/]stage[\\/]review[\\/]/.test(f)

  const H: { [K in keyof Calls]: (a: Calls[K][0]) => Calls[K][1] | Promise<Calls[K][1]> } = {
    'window.full': ({ on }) => { if (win.isFullScreen() !== on) win.setFullScreen(on) },
    'app.info': () => ({ version: app.getVersion(), styles: STYLES.map((s) => s.id) }),
    'app.diagnostics': async ({ projectId }) => {
      const [c, f] = await Promise.all([claude.check(), run(ffmpeg(), ['-version'])])
      const disk = await fs.promises.statfs(fs.existsSync(settings().projectsDir) ? settings().projectsDir : app.getPath('home')).catch(() => null)
      const free = disk ? (disk.bavail * disk.bsize) / 1e9 : null
      const p = projectId ? S.doc(projectId).project : null
      return {
        rows: [
          { name: 'Claude Code', ok: c.state === 'ready', value: c.version ? `${c.version}, ${c.detail}` : c.detail },
          { name: 'Video encoder', ok: f.code === 0, value: f.code === 0 ? (/version (\S+)/.exec(f.out)?.[1] ?? 'found') : 'ffmpeg was not found. Install it to export films.' },
          { name: 'Protected preview', ok: !app.commandLine.hasSwitch('no-sandbox'), value: app.commandLine.hasSwitch('no-sandbox') ? 'The system sandbox is off for this run' : 'On' },
          { name: 'Free disk space', ok: free == null || free > 2, value: free == null ? 'unknown' : `${free.toFixed(1)} GB` },
          ...(p ? [{ name: 'Scenes with problems', ok: !p.scenes.some((s) => s.problems.length), value: p.scenes.filter((s) => s.problems.length).map((s) => `${s.name}: ${s.problems.join('. ')}`).join(' / ') || 'none' }] : [])
        ],
        log: logLines().slice(-200)
      }
    },
    'settings.get': () => settings(),
    'settings.set': (patch) => saveSettings(patch),
    'settings.reset': () => { const { projectsDir, exportDir, claudePath, voiceCommand, ...rest } = usualSettings(); return saveSettings(rest) },
    'settings.pick': async () => {
      const got = (await dialog.showOpenDialog(win, { properties: ['openFile'], title: 'Choose the Claude Code program' })).filePaths[0]
      if (!got) return settings()
      const next = saveSettings({ claudePath: got })
      void status(claude.check())
      return next
    },
    'storage.places': async () => ({ projectsDir: await Store.place('projectsDir'), exportDir: await Store.place('exportDir') }),
    'storage.choose': async ({ what, usual }) => { const got = usual ? usualSettings()[what] : await folder(settings()[what], what === 'exportDir' ? 'Choose where exported videos are saved' : 'Choose where your films are kept'); return got ? Store.offer(what, got) : null },
    'storage.use': async ({ what, dir, bring }) => {
      if (what === 'projectsDir' && (S.isBusy() || isExporting())) throw new Error('Wait until the current work is finished, then change the folder')
      if (what === 'projectsDir') await Promise.allSettled(stills)
      const r = await Store.use(what, dir, bring, (m) => send('storage.move', m))
      if (what === 'exportDir') exportDirs.add(dir)
      return r
    },
    'storage.stop': () => Store.stopMoving(),
    'storage.open': async ({ what }) => { const why = Store.trouble(what); if (why) throw new Error(why); fs.mkdirSync(settings()[what], { recursive: true }); const e = await shell.openPath(settings()[what]); if (e) throw new Error(e) },
    'storage.usage': () => { const all = Store.sizeOf(settings().projectsDir); const caches = Store.sizeOf(settings().projectsDir, isCache); return { projects: all - caches, caches, exports: Store.sizeOf(settings().exportDir) } },
    'storage.clean': () => {
      const freed = Store.sizeOf(settings().projectsDir, isCache)
      const sweep = (dir: string) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) sweep(f); else if (e.isFile() && isCache(f)) fs.rmSync(f, { force: true }) } }
      if (S.isBusy() || isExporting()) throw new Error('Wait until the current work is finished')
      if (fs.existsSync(settings().projectsDir)) sweep(settings().projectsDir)
      return { freed }
    },
    'claude.check': () => status(claude.check()),
    'claude.test': () => status(claude.test()),
    'claude.login': async () => {
      const r = await claude.login()
      if (r.url && /^https:\/\/([a-z0-9-]+\.)*(claude\.ai|claude\.com|anthropic\.com)\//.test(r.url)) void shell.openExternal(r.url)
      return r
    },
    'projects.list': () => S.list(),
    'projects.create': (brief) => { reachable(); const p = S.create(brief); background(produce(p)); return { id: p } },
    'projects.open': ({ id }) => { const job = refill(id); stills.add(job); background(job.finally(() => stills.delete(job))); return S.live(id) },
    'projects.rename': ({ id, name }) => S.rename(id, name),
    'projects.duplicate': ({ id }) => ({ id: S.duplicate(id) }),
    'projects.delete': ({ id }) => { if (isExporting() && lastExport()?.projectId === id) throw new Error('Stop the export before deleting this film'); S.remove(id) },
    'projects.import': async () => { reachable(); const dir = await folder(app.getPath('home')); return dir ? { id: S.importFrom(dir) } : null },
    'projects.reveal': ({ id }) => { void shell.openPath(S.projectDir(id)) },
    'project.op': ({ id, op, live, merge }) => {
      if (isRunning(id) && !['audio.patch', 'track.mute', 'track.hide', 'caption.style', 'project.patch'].includes(op.type)) throw new Error('Claude is changing this film. Your edit was not applied. Wait a moment, or stop Claude first.')
      S.op(id, op, live, merge)
    },
    'project.undo': ({ id }) => S.step(id, true),
    'project.redo': ({ id }) => S.step(id, false),
    'project.act': ({ id, action }) => { if (isRunning(id)) throw new Error('Claude is still working on this film. Wait for it to finish, or stop it.'); background(act(id, action)) },
    'project.stop': ({ id }) => stop(id),
    'project.dismiss': ({ id }) => dismiss(id),
    'project.attach': async ({ id }) => { const list = await files('Pictures and notes', [...M.IMAGE_EXT, ...M.NOTE_EXT]); return Promise.all(list.slice(0, 6).map((f) => M.attach(id, f))) },
    'project.snapshot': ({ id, label }) => S.snapshot(id, label),
    'project.versions': ({ id, sceneId }) => S.versions(id, sceneId),
    'project.snapshots': ({ id }) => S.snapshots(id),
    'project.restore': ({ id, file }) => S.restore(id, file),
    'audio.import': async ({ id, kind, at }) => {
      const list = await files('Sound', [...M.AUDIO_EXT, 'mp4', 'mov', 'webm'])
      for (const f of list) {
        const a = await M.importAudio(id, f, kind)
        add(id, { type: 'audio.add', clip: M.clip({ kind, name: a.name, file: a.file, source: a.duration, ...anchor(S.doc(id).project, at, kind !== 'music') }) })
        at += a.duration
      }
      return { added: list.length }
    },
    'audio.use': async ({ id, item, at }) => {
      const a = await M.takeSound(id, item)
      const p = S.doc(id).project
      const left = p.scenes.reduce((n, s) => n + s.duration, 0) - at
      add(id, { type: 'audio.add', clip: M.clip({ kind: a.kind, name: a.name, file: a.file, source: a.duration, duration: a.kind === 'music' && left > 1 ? Math.min(a.duration, left) : a.duration, volume: a.kind === 'music' ? 0.5 : 0.8, fadeOut: a.kind === 'music' ? 1.5 : 0, ...anchor(p, at, a.kind !== 'music') }) })
    },
    'audio.peaks': async ({ id, file }) => {
      const full = /^audio\//.test(file) ? inside(S.projectDir(id), file) : null
      if (!full || !fs.existsSync(full)) throw new Error('That sound is missing from the project')
      return M.peaks(full, S.projectDir(id, 'previews'))
    },
    'audio.treat': async ({ id, clip, patch }) => {
      if (isRunning(id)) throw new Error('Claude is changing this film. Wait a moment, or stop Claude first.')
      const a = S.doc(id).project.audio.find((x) => x.id === clip)
      if (!a) throw new Error('That sound is no longer in the film')
      const next = await M.treat(id, a, patch)
      S.update(id, (p) => ({ ...p, audio: p.audio.map((x) => (x.id === clip ? { ...x, ...next } : x)) }), { undo: true })
    },
    'audio.speak': async ({ id, text, at }) => { const v = await M.speak(id, text); add(id, { type: 'audio.add', clip: M.clip({ kind: 'narration', name: `Voice: ${text}`.slice(0, 80), file: v.file, source: v.duration, ...anchor(S.doc(id).project, at, true) }) }) },
    'layer.image': async ({ id, at, item }) => {
      const own = item ? M.saved().find((s) => s.id === item && s.kind === 'image') : null
      const list = own ? [userDir('library', own.file)] : await files('Pictures', M.IMAGE_EXT)
      const p = S.doc(id).project
      const total = p.scenes.reduce((n, s) => n + s.duration, 0)
      for (const f of list) { const g = await M.importImage(id, f); add(id, { type: 'layer.add', layer: { id: S.uid(5), kind: 'image', name: own?.name ?? g.name, text: '', file: g.file, start: Math.min(at, Math.max(0, total - 1)), duration: Math.min(4, Math.max(1, total - at)), x: p.width / 2, y: p.height / 2, width: Math.round(p.width * 0.5), fontSize: 96, font: 'Reel Wide', color: '#ffffff', rotation: 0, opacity: 1, enter: 'fade', weight: 700, align: 'center', stroke: null, strokeWidth: 8, background: null, hidden: false, locked: false } }) }
      return { added: list.length }
    },
    'library.list': () => M.library(),
    'library.import': async ({ kind }) => { const list = await files(kind === 'image' ? 'Pictures' : 'Sound', kind === 'image' ? M.IMAGE_EXT : M.AUDIO_EXT); for (const f of list) await M.addToLibrary(kind, f); return { added: list.length } },
    'library.delete': ({ item }) => M.removeFromLibrary(item),
    'library.saveScene': ({ id, sceneId }) => {
      const p = S.doc(id).project
      const s = p.scenes.find((x) => x.id === sceneId)
      const html = s && S.revSource(id, s.id, s.rev)
      if (!s || !html) throw new Error('Draw this scene before saving it')
      const frame = S.projectDir(id, 'previews', s.id, `r${s.rev}`, '06.jpg')
      M.saveScene(s.name, s.duration, p.brief.style, { html, json: JSON.stringify({ id: s.id, duration: s.authored, elements: s.elements, description: s.description }), frame: fs.existsSync(frame) ? frame : null, cast: p.direction?.cast ?? {} })
    },
    'library.useScene': async ({ id, item }) => { await insertScene(id, item) },
    'export.start': ({ id, options }) => {
      if (!exportDirs.has(options.dir)) throw new Error('Choose the folder again before exporting')
      if (isRunning(id)) throw new Error('Claude is still working on this film. Export when it is done.')
      if (isExporting()) throw new Error('An export is already running')
      if (options.dir === settings().exportDir) { const why = Store.trouble('exportDir'); if (why) throw new Error(why) }
      background(startExport(id, options))
    },
    'export.cancel': () => cancelExport(),
    'export.reveal': () => { const f = lastExport()?.file; if (f && fs.existsSync(f)) shell.showItemInFolder(f) },
    'export.play': () => { const f = lastExport()?.file; if (f && fs.existsSync(f)) void shell.openPath(f) },
    'export.pickDir': async ({ dir }) => { const got = await folder(dir); if (got) { exportDirs.add(got); return { dir: got } } return { dir } }
  }

  const known = new Set<string>(CALLS)
  ipcMain.handle('studio', async (e, name: unknown, payload: unknown) => {
    try {
      if (e.sender !== win.webContents || e.senderFrame !== win.webContents.mainFrame || !trusted(e.senderFrame.url)) throw new Error('Not allowed')
      if (typeof name !== 'string' || !known.has(name)) throw new Error('Unknown request')
      const k = name as keyof Calls
      const r = SHAPES[k].safeParse(payload)
      if (!r.success) throw new Error(r.error.issues[0]?.message ?? 'That request was not valid')
      if (Store.isMoving() && /^(projects?|audio|layer|export)\./.test(k)) throw new Error('Your films are being moved. Wait until that is done.')
      return { ok: true, value: await (H[k] as (a: unknown) => unknown)(r.data) }
    } catch (err) {
      const message = err instanceof z.ZodError ? 'This project file is damaged or from another version' : (err as Error).message
      writeLog(`${String(name)}: ${(err as Error).message.slice(0, 400)}`)
      return { ok: false, error: message }
    }
  })
}

/** Flip frames can be missing in imported or cleaned projects. Draw them again, quietly. */
async function refill(id: string) {
  if (isRunning(id)) return
  for (const s of S.doc(id).project.scenes) {
    const dir = S.projectDir(id, 'previews', s.id, `r${s.rev}`)
    const html = s.rev > 0 && !fs.existsSync(path.join(dir, '11.jpg')) ? S.revSource(id, s.id, s.rev) : null
    if (html) await inspect(S.doc(id).project, s, html, dir)
  }
}
/** A saved scene joins the end of a film and is checked like any other scene. */
async function insertScene(id: string, itemId: string) {
  const { inspect } = await import('./checks')
  const saved = M.savedScene(itemId)
  const p = S.doc(id).project
  const as = S.freshSceneId(id)
  const html = saved.html.replaceAll(saved.meta.id, as)
  const scene = { id: as, name: saved.name, description: saved.meta.description || saved.name, purpose: '', camera: '', duration: saved.meta.duration, authored: saved.meta.duration, fit: 'stretch' as const, transition: { type: 'cut' as const, duration: 0.4 }, state: 'ready' as const, problems: [] as string[], rev: 0, elements: saved.meta.elements, overrides: {}, marks: {} }
  const direction = p.direction ? { ...p.direction, cast: { ...saved.cast, ...p.direction.cast } } : { title: p.name, logline: '', tone: '', palette: {}, environment: '', motion: '', sound: '', cast: saved.cast }
  const tmp = S.projectDir(id, 'previews', as, 'r1')
  const seen = await inspect({ ...p, direction }, scene, html, tmp)
  if (seen.errors.length) { fs.rmSync(S.projectDir(id, 'previews', as), { recursive: true, force: true }); throw new Error(`That scene does not work here: ${seen.errors[0]}`) }
  const rev = S.saveRev(id, as, html, { duration: scene.authored, elements: scene.elements }, 'From the library')
  S.update(id, (x) => ({ ...x, direction, scenes: [...x.scenes, { ...scene, rev, state: seen.warnings.length ? 'review' : 'ready', problems: seen.warnings }] }), { undo: true })
}
