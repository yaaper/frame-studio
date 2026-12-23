// Writes down what the first engine answers, so the Rust engine can be held to it. Run once: npx vitest run --config test/golden.config.ts
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { it, vi } from 'vitest'
vi.mock('electron', () => ({ app: { isPackaged: false, getAppPath: () => process.cwd(), getPath: () => os.tmpdir() }, BrowserWindow: class {}, protocol: {} }))
import { streamParser } from '../src/main/agent'
import { staticProblems } from '../src/main/checks'
import { SettingsPatchShape } from '../src/main/env'
import { mixArgs } from '../src/main/exporter'
import * as P from '../src/main/prompts'
import { outSize } from '../src/shared/api'
import { compile, mixList } from '../src/shared/compile'
import { Direction, Project, Question, SceneFile, StoryboardFile, type Scene } from '../src/shared/model'
import { applyOp, canSplit, nextSceneId, Op } from '../src/shared/ops'
import { captionStyleOf, STYLES } from '../src/shared/styles'
import { anchor, clock, fitDurations, snap, thumbTime } from '../src/shared/timing'
import { plain } from '../src/shared/words'

const read = (f: string) => fs.readFileSync(f, 'utf8')
const issues = (r: any) => (r.success ? { ok: r.data } : { no: r.error.issues.slice(0, 8).map((i: any) => `${i.path.join('.') || 'file'}: ${i.message}`) })
const G: Record<string, any> = {}
const films = fs.readdirSync('examples').filter((d) => fs.existsSync(`examples/${d}/project.json`))
const load = (d: string) => Project.parse(JSON.parse(read(`examples/${d}/project.json`)))
const src = (d: string, p: Project) => Object.fromEntries(p.scenes.map((s) => [s.id, read(`examples/${d}/history/scenes/${s.id}/r${s.rev}.html`)]))
const page = (p: Project, s: Record<string, string>, q: number) => { const h = compile(p, s, q); const i = h.indexOf('Content-Security-Policy'); const j = h.indexOf('>', i); return h.slice(0, i) + h.slice(i, j).replaceAll("'self'", `reel://p-${p.id}`) + h.slice(j) }

it('writes the answers down', () => {
  // numbers and time
  G.fit = [[[3, 4, 5], 30, 30], [[1, 1, 1], 10, 24], [[4.5, 2.25, 6.1, 0.3], 15, 30], [[0.5, 0.5, 20], 6, 60], [[7], 33.3, 25], [[2, 3, 2, 3, 2, 3, 2], 31, 30]].map(([l, t, f]) => ({ in: [l, t, f], out: fitDurations(l as number[], t as number, f as number) }))
  G.time = [0, 0.01, 0.1, 1.2345, 2.5, 3.3333, 59.99, 60, 61.5, 125.49].map((t) => ({ t, snap: [24, 25, 30, 60].map((f) => snap(t, f)), clock: clock(t), thumbs: Array.from({ length: 12 }, (_, i) => thumbTime(Math.max(0.5, t), 30, i)) }))
  G.fixed = [0, 0.03125, 0.5, 1.5, 2.5, 1.005, 0.00005, 0.125, 1 / 3, 2 / 3, 12.34565, 99.99995, -1.5, -0.00005, 1e-7, 123456.789, 4].map((v) => ({ v, out: [0, 1, 2, 3, 4].map((d) => v.toFixed(d)), js: String(v) }))
  G.size = [[1080, 1920], [1920, 1080], [1080, 1080], [1080, 1350]].flatMap(([width, height]) => ([720, 1080] as const).flatMap((h) => (['film', '9:16', '4:5', '1:1', '16:9'] as const).map((shape) => ({ in: [width, height, h, shape], out: outSize({ width, height }, { height: h, shape }) }))))
  G.words = ['## Done\n- **Rain** is `softer`.\n- The end is slower.', 'plain', '1. one\n2. two\n\n> quote _x_', '# A\n\nB *c* d', ' \n '].map((t) => ({ in: t, out: plain(t) }))
  // films
  const p0 = load('the-strangest-marathon')
  G.pages = []
  for (const d of films) { const p = load(d); const s = src(d, p); for (const q of [0.6, 1]) G.pages.push({ film: d, quality: q, page: page(p, s, q), mix: mixList(p) }) }
  G.mix = [mixArgs(mixList(p0), '/films/x', 30, '/tmp/o.wav'), mixArgs([{ file: 'audio/a.mp3', kind: 'music', start: 1.5, offset: 2, duration: 4, volume: 0.5, fadeIn: 1, fadeOut: 1 }], '/p', 10.0333, '/o.wav')]
  // edits, one after another, on two films
  G.edits = []
  for (const d of ['the-strangest-marathon', 'the-3-am-cringe-replay']) {
    let p = load(d)
    const el = p.scenes[1].elements[0]?.id ?? 'x'
    const [a0, c0, s0, s1, s2] = [p.audio[1].id, p.captions[2].id, p.scenes[0].id, p.scenes[1].id, p.scenes[2].id]
    const ops: any[] = [
      { type: 'project.patch', patch: { name: 'New name', fps: 24 } }, { type: 'project.patch', patch: { normalize: false, bogus: 1 } }, { type: 'project.patch', patch: { fps: 29 } }, { type: 'project.patch', patch: { name: '' } },
      { type: 'scene.patch', id: s0, patch: { duration: 5.017, name: 'Longer' } }, { type: 'scene.patch', id: s1, patch: { fit: 'hold' } }, { type: 'scene.patch', id: s1, patch: { duration: 1 } }, { type: 'scene.patch', id: s1, patch: { duration: 0.1 } }, { type: 'scene.patch', id: s1, patch: { transition: { type: 'iris', duration: 0.7 } } }, { type: 'scene.patch', id: 'scene-999', patch: { name: 'x' } }, { type: 'scene.patch', id: 'nope', patch: {} },
      { type: 'scene.move', id: s2, to: 0 }, { type: 'scene.move', id: s2, to: 99 }, { type: 'scene.move', id: s2, to: -1 }, { type: 'scene.move', id: s2, to: 1.5 }, { type: 'scene.duplicate', id: s1, as: 'scene-050' }, { type: 'scene.delete', id: s0 }, { type: 'scene.rev', id: s1, rev: 1 },
      { type: 'scene.override', id: s1, element: el, patch: { x: 12.5, color: '#ff0000' } }, { type: 'scene.override', id: s1, element: el, patch: { y: -3, enter: 'rise', enterAt: 0.5 } }, { type: 'scene.override', id: s1, element: el, patch: { color: 'red' } }, { type: 'scene.mark', id: s1, element: el, patch: { name: 'Mine', locked: true } }, { type: 'scene.override', id: s1, element: el, patch: { x: 99 } }, { type: 'scene.override', id: s1, element: el, patch: { hidden: true } }, { type: 'scene.mark', id: s1, element: el, patch: { locked: false } }, { type: 'scene.mark', id: s1, element: el, patch: { name: null } }, { type: 'scene.override', id: s1, element: 'other', patch: { scale: 2 } }, { type: 'scene.override', id: s1, element: el, patch: null },
      { type: 'audio.add', clip: { id: 'n1', kind: 'sfx', name: 'Pop', file: 'audio/library/pop.mp3', start: 2, duration: 3, source: 3 } }, { type: 'audio.add', clip: { id: 'n1', kind: 'sfx', name: 'Again', file: 'audio/library/pop.mp3', start: 2, duration: 3, source: 3 } }, { type: 'audio.add', clip: { id: 'n2', kind: 'sfx', name: 'Bad', file: '../x.mp3', start: 2, duration: 3, source: 3 } }, { type: 'audio.patch', id: 'n1', patch: { volume: 0.4, fadeIn: 0.5, fadeOut: 0.25 } }, { type: 'audio.patch', id: a0, patch: { sceneId: null, start: 4 } }, { type: 'audio.patch', id: 'n1', patch: { file: 'audio/evil.mp3', speed: 2 } }, { type: 'audio.patch', id: 'n1', patch: { volume: 9 } },
      { type: 'split', what: 'audio', id: 'n1', at: 3.25, as: 'n1b' }, { type: 'split', what: 'audio', id: 'n1', at: 2.01, as: 'n1c' }, { type: 'split', what: 'caption', id: c0, at: 3, as: 'c9' }, { type: 'audio.delete', id: 'n1b' }, { type: 'track.mute', kind: 'music', muted: true }, { type: 'track.mute', kind: 'music', muted: true }, { type: 'track.hide', kind: 'text', hidden: true }, { type: 'track.hide', kind: 'text', hidden: false }, { type: 'track.mute', kind: 'noise', muted: true },
      { type: 'caption.add', caption: { id: 'cap1', text: 'One two three four five', start: 1, duration: 4 } }, { type: 'split', what: 'caption', id: 'cap1', at: 2.6, as: 'cap2' }, { type: 'caption.patch', id: 'cap1', patch: { text: 'Hi', sceneId: s2 } }, { type: 'caption.patch', id: 'cap1', patch: { sceneId: null } }, { type: 'caption.delete', id: 'cap2' }, { type: 'caption.style', patch: { look: 'strip', y: 0.3, font: 'Reel Serif' } }, { type: 'caption.style', patch: { font: null, align: 'left' } }, { type: 'caption.style', patch: { size: 5 } },
      { type: 'layer.add', layer: { id: 'l1', kind: 'text', name: 'Title', text: 'Hello there', start: 0.5, duration: 4, x: 540, y: 300 } }, { type: 'layer.add', layer: { id: 'l2', kind: 'text', name: 'Two', text: 'B', start: 0, duration: 2, x: 1, y: 2, background: '#102030', stroke: '#ffffff', enter: 'pop' } }, { type: 'layer.patch', id: 'l1', patch: { locked: true } }, { type: 'layer.patch', id: 'l1', patch: { x: 7 } }, { type: 'layer.patch', id: 'l1', patch: { hidden: true } }, { type: 'layer.delete', id: 'l1' }, { type: 'split', what: 'layer', id: 'l1', at: 2, as: 'l9' }, { type: 'layer.patch', id: 'l1', patch: { locked: false, hidden: false } }, { type: 'split', what: 'layer', id: 'l1', at: 2, as: 'l9' }, { type: 'layer.move', id: 'l1', to: 5 }, { type: 'layer.move', id: 'l9', to: 0 }, { type: 'layer.delete', id: 'l2' }, { type: 'nothing' }, { id: 'x' }, 7
    ]
    const steps = ops.map((o) => { const r = Op.safeParse(o); if (!r.success) return { op: o, no: r.error.issues[0].message }; const before = p; try { p = Project.parse(applyOp(p, r.data)) } catch (e: any) { return { op: o, broke: e.issues?.[0]?.message ?? 'x' } } return { op: o, same: JSON.stringify(before) === JSON.stringify(p), after: JSON.stringify(p) } })
    const s: Record<string, string> = src(d, load(d)); s['scene-050'] = (s[s1] ?? '').replaceAll(s1, 'scene-050')
    G.edits.push({ film: d, steps, page: page(p, s, 0.6), can: [canSplit(p, 'layer', 'l1', 1), canSplit(p, 'audio', 'zz', 1)], next: nextSceneId(p.scenes.map((x) => x.id)), anchors: [0, 3.2, 9.9, 500].flatMap((t) => [anchor(p, t, true), anchor(p, t, false)]) })
  }
  // files Claude writes
  const board = { title: 'T', music: { track: 'quiet-rooms', volume: 3 }, scenes: [{ id: 'scene-001', name: 'A', description: ['one', 'two'], duration: 3, sound: [{ sound: 'pop', at: -2 }], captions: [{ text: 'x'.repeat(300), at: 1, duration: 99 }], extra: 1 }] }
  const boards: any[] = [board, {}, { scenes: [] }, { scenes: 'x' }, { ...board, scenes: [{ ...board.scenes[0], id: 'one' }] }, { ...board, scenes: [{ ...board.scenes[0], duration: 'long', name: '' }] }, { ...board, music: null }, { ...board, music: { volume: 1 } }, { ...board, scenes: [{ ...board.scenes[0], transition: { type: 'spin', duration: 1 } }] }, { ...board, scenes: [{ ...board.scenes[0], transition: { type: 'cut', duration: 9 } }] }, { ...board, scenes: [{ id: 'scene-001' }] }, []]
  const directions: any[] = [{ title: 'T', logline: 'L' }, { title: 'T' }, { title: ['a', 'b'], logline: 'L', format: { odd: 1 }, palette: { a: '#fff' }, cast: { ann: { hair: 'red' } }, more: [1, 2] }, { title: 'T', logline: 'L', format: 'comedy', palette: { a: 1 } }, { title: 4, logline: 'L' }, 'x']
  const scenes: any[] = [{ id: 'scene-001', duration: 3, elements: [{ id: 'a', name: 'A', type: 'text' }] }, { id: 'scene-001', duration: 3 }, { id: 'scene-001', duration: 3, elements: [{ id: 'A!', name: '', type: 'blob' }] }, { duration: 1 }, { id: 'scene-001', duration: 0.2 }, { id: 'scene-001', duration: 3, elements: [{ id: 'a', name: 'A', type: 'text', props: ['x'] }] }]
  const questions: any[] = [{ text: 'Which one?', options: ['a', 'b'] }, { text: 'hm' }, { text: 'Which?' }, { text: 'Which?', options: ['1', '2', '3', '4', '5'] }, null]
  G.files = [['board', StoryboardFile, boards], ['direction', Direction, directions], ['scene', SceneFile, scenes], ['question', Question, questions]].flatMap(([kind, shape, list]: any) => list.map((v: any) => ({ kind, in: v, ...issues(shape.safeParse(v)) })))
  G.settings = [{ workers: 4 }, { workers: 99 }, { projectsDir: '/x' }, { film: { seconds: 40 } }, { film: { odd: 1 } }, { claudePath: '/bin/x' }, { claudePath: '' }, { export: { fps: 0, height: 720 } }, { export: { fps: 12 } }, { voiceCommand: 'say {out}' }, { nothing: 1 }].map((v) => ({ in: v, ...issues((SettingsPatchShape as any).safeParse(v)) }))
  const bare = { schema: 1, id: 'demo-one', name: 'N', brief: { story: 'A story that is long enough.', style: 'ink-line' }, width: 1080, height: 1920, scenes: [], createdAt: 1, updatedAt: 2 }
  G.projects = [bare, { ...bare, id: 'X' }, { ...bare, schema: 2 }, { ...bare, brief: { story: 'short', style: 'ink-line' } }, { ...bare, width: 10 }, { ...bare, fps: 31 }, { ...bare, junk: 1, notes: [{ id: 'a', at: 1, from: 'you', text: 'hi' }] }, { ...bare, scenes: [{ id: 'scene-001', name: 'a', description: 'b', duration: 2, authored: 2 }] }].map((v) => ({ in: v, ...issues(Project.safeParse(v)) }))
  // words for Claude
  const s = (p: Project, i: number) => p.scenes[i] as Scene | undefined
  G.prompts = []
  for (const d of films) for (const brief of [{}, { narration: true, captions: 'spoken', music: 'off', sfx: false, title: 'My title', message: 'Be kind', colors: 'warm', format: 'comedy', pacing: 'quick' }, { captions: 'off', music: 'something slow', pacing: 'calm', narration: false }] as any[]) {
    const p = Project.parse({ ...load(d), brief: { ...load(d).brief, ...brief } })
    p.scenes[0] = { ...p.scenes[0], marks: { hero: { name: 'Hero', locked: true } }, overrides: { hero: { x: 1 } } }
    const el = p.scenes[1].elements[0]?.id ?? 'q'
    G.prompts.push({ film: d, brief, out: [P.storyPrompt(p), P.scenesPrompt(p, p.scenes, true), P.scenesPrompt(p, p.scenes.slice(1, 3), false), P.reviewPrompt(p, []), P.reviewPrompt(p, [{ id: 'scene-001', list: ['a', 'b'] }]), P.repairPrompt('scene-002', ['x', 'y'.repeat(500)]), P.directScenePrompt(p, p.scenes[0], 'make it red', true, 'hero', ['attachments/a.png']), P.directScenePrompt(p, p.scenes[1], 'slower', false, el), P.directFilmPrompt(p, 'all of it', true), P.directFilmPrompt(p, 'all of it', false, ['attachments/a.md', 'attachments/b.png']), P.answered('a', 'b', 'c'), P.redrawPrompt(p, p.scenes[1], false), P.redrawPrompt(p, { ...p.scenes[1], rev: 0 }, true), P.addScenePrompt(p, p.scenes[1], s(p, 0), s(p, 2), true), P.addScenePrompt(p, p.scenes[0], undefined, undefined, false)] })
  }
  // what Claude Code says while it works
  const lines = ['not json', '{"type":"mystery"}', '{"type":"system","subtype":"init","session_id":"s1"}', { type: 'stream_event', event: { type: 'message_start' } }, { type: 'stream_event', event: { type: 'content_block_start', index: 0, content_block: { type: 'thinking' } } }, { type: 'stream_event', event: { type: 'content_block_start', index: 1, content_block: { type: 'tool_use', id: 'a', name: 'Write' } } }, { type: 'stream_event', event: { type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: '{"file_pa' } } }, { type: 'stream_event', event: { type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: 'th": "/p/sc\\u0065nes/a \\"b\\".html", "con' } } }, { type: 'stream_event', event: { type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: 'tent":"x"' } } }, { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'a', name: 'Write', input: { file_path: '/p/x' } }, { type: 'tool_use', id: 'b', name: 'Skill', input: { skill: 'reel:style-ink-line' } }, { type: 'text', text: ' ' }, { type: 'text', text: 'Hello' }] } }, { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'a', is_error: true }, { type: 'tool_result', tool_use_id: 'zz' }] } }, { type: 'user', message: { content: 'x' } }, { type: 'rate_limit_event', rate_limit_info: { status: 'allowed' } }, { type: 'rate_limit_event', rate_limit_info: { status: 'rejected' } }, { type: 'result', subtype: 'success', result: 'hi', permission_denials: [{ tool_name: 'Read', tool_input: { file_path: '/etc/hostname' } }, { tool_name: 'Bash', tool_input: {} }] }, { type: 'result', subtype: 'error_max_turns', is_error: true, errors: ['a', 'b'] }].map((l) => (typeof l === 'string' ? l : JSON.stringify(l)))
  const parse = streamParser()
  G.stream = lines.map((l) => ({ in: l, out: parse(l) }))
  // scene checks
  const good = '<style>.frame{color:red}</style><div class="frame"></div><script>RM.scene("scene-001",(s)=>{ s.rand() })</script>'
  const bad = ['fetch("x")', 'new XMLHttpRequest()', 'eval("1")', 'new Function("a")', 'setTimeout(()=>{},1)', 'requestAnimationFrame (x)', 'Math.random()', 'Date.now()', 'new Date()', 'performance.now()', 'window.parent.x', 'localStorage.a', 'postMessage(1)', 'import("x")', '\nimport a from "b"', 'new WebSocket("ws://a")', 'new Worker("a")', 'prefetch("x")', '"http://www.w3.org/2000/svg"', '"HTTPS://a.b"'].map((b) => good.replace('s.rand()', b))
  G.checks = [good, good + good, good.replace('class="frame"', 'class="fr"'), good.replace('scene-001', 'scene-002'), '', ...bad, ...['<iframe src="x"></iframe>', '<link rel="stylesheet" href="x">', '<img src="https://a.b/c.png">', '<script src="x.js"></script>', '<style>@import "a"</style>', '<BASE href="/">'].map((b) => good + b), ...STYLES.map((x) => read(`resources/styles/${x.id}/scene.html`))].map((h) => ({ in: h, out: staticProblems('scene-001', h) }))
  G.captions = STYLES.flatMap((x) => [1080, 720, 1920].map((w) => ({ in: [x.id, w], out: captionStyleOf(x.id, w) })))
  fs.writeFileSync(path.join('engine/tests/golden.json'), JSON.stringify(G))
})
