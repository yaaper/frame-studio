import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FONT_FILES, STYLES } from '../../src/shared/styles'
import { Project, RelPath, StoryboardFile } from '../../src/shared/model'
import { estimateBytes, outSize } from '../../src/shared/api'
import { applyOp, canSplit, nextSceneId, Op } from '../../src/shared/ops'
import { absStart, anchor, fitDurations, sceneAt, syncWarning, totalDuration } from '../../src/shared/timing'

const scene = (n: number, duration = 3, extra = {}) => ({ id: `scene-00${n}`, name: `S${n}`, description: 'x', duration, authored: duration, rev: 1, state: 'ready', ...extra })
const film = (extra = {}): Project => Project.parse({ schema: 1, id: 'test-film', name: 'T', brief: { story: 'A long enough story', style: 'ink-line' }, width: 1080, height: 1920, createdAt: 0, updatedAt: 0, scenes: [scene(1), scene(2, 4), scene(3, 5)], ...extra })
const sound = { id: 'a1', kind: 'sfx' as const, name: 'pop', file: 'audio/library/pop.mp3', sceneId: 'scene-002', start: 1, offset: 0, duration: 1, source: 1, volume: 1, fadeIn: 0, fadeOut: 0, muted: false }

describe('timing', () => {
  it('fits scene lengths to the exact frame count', () => {
    for (const [l, t, fps] of [[[4, 5, 3], 30, 30], [[1, 1, 1, 1, 1, 1, 1], 34, 30], [[2.2, 7.9, 0.6], 15, 24], [[10], 45, 60]] as const) {
      const out = fitDurations([...l], t, fps)
      expect(Math.round(out.reduce((a, b) => a + b, 0) * fps)).toBe(t * fps)
      for (const d of out) expect(Math.abs(d * fps - Math.round(d * fps))).toBeLessThan(1e-6)
    }
  })
  it('keeps sounds tied to their scene when scenes move', () => {
    const p = film({ audio: [sound] })
    expect(absStart(p, p.audio[0])).toBe(4)
    expect(absStart(applyOp(p, { type: 'scene.move', id: 'scene-002', to: 0 }), sound)).toBe(1)
    expect(anchor(p, 4.5, true)).toEqual({ sceneId: 'scene-002', start: 1.5 })
    expect(sceneAt(p, 99)?.id).toBe('scene-003')
  })
})
describe('edits', () => {
  it('never changes the project it was given', () => {
    const p = Object.freeze(film({ audio: [sound] }))
    const copy = structuredClone(p)
    applyOp(p, { type: 'scene.patch', id: 'scene-002', patch: { duration: 8 } })
    applyOp(p, { type: 'scene.override', id: 'scene-001', element: 'a', patch: { x: 4 } })
    expect(p).toEqual(copy)
  })
  it('stretches sounds with a stretched scene and leaves them when it holds', () => {
    const p = film({ audio: [sound] })
    expect(applyOp(p, { type: 'scene.patch', id: 'scene-002', patch: { duration: 8 } }).audio[0].start).toBe(2)
    expect(applyOp(p, { type: 'scene.patch', id: 'scene-002', patch: { duration: 8, fit: 'hold' } }).audio[0].start).toBe(1)
  })
  it('takes a scene’s sounds and captions away with it, and copies them with a copy', () => {
    const p = film({ audio: [sound], captions: [{ id: 'c', text: 'hi', sceneId: 'scene-002', start: 0, duration: 1 }] })
    const gone = applyOp(p, { type: 'scene.delete', id: 'scene-002' })
    expect([gone.audio.length, gone.captions.length, totalDuration(gone)]).toEqual([0, 0, 8])
    const two = applyOp(p, { type: 'scene.duplicate', id: 'scene-002', as: 'scene-004' })
    expect(two.scenes.map((s) => s.id)).toEqual(['scene-001', 'scene-002', 'scene-004', 'scene-003'])
    expect(two.audio.map((a) => a.sceneId)).toEqual(['scene-002', 'scene-004'])
    expect(() => Project.parse(two)).not.toThrow()
  })
  it('merges and clears manual changes', () => {
    let p = applyOp(film(), { type: 'scene.override', id: 'scene-001', element: 'a', patch: { x: 4, color: '#ffffff' } })
    p = applyOp(p, { type: 'scene.override', id: 'scene-001', element: 'a', patch: { y: 2, color: undefined } })
    expect(p.scenes[0].overrides).toEqual({ a: { x: 4, y: 2 } })
    expect(applyOp(p, { type: 'scene.override', id: 'scene-001', element: 'a', patch: null }).scenes[0].overrides).toEqual({})
  })
  it('refuses malformed edits', () => {
    for (const bad of [{ type: 'scene.patch', id: '../x', patch: {} }, { type: 'scene.patch', id: 'scene-001', patch: { duration: -1 } }, { type: 'audio.add', clip: { ...sound, file: '../../etc/passwd' } }, { type: 'nope' }, { type: 'scene.override', id: 'scene-001', element: 'a', patch: { color: 'red;}' } }]) expect(Op.safeParse(bad).success).toBe(false)
    expect(Op.parse({ type: 'audio.patch', id: 'a', patch: { file: 'audio/x.mp3', volume: 1 } })).toEqual({ type: 'audio.patch', id: 'a', patch: { volume: 1 } })
  })
  it('never reuses a scene id', () => expect(nextSceneId(['scene-002', 'scene-009'])).toBe('scene-010'))
})
describe('files from Claude', () => {
  it('accepts sloppy but usable storyboards', () => {
    const b = StoryboardFile.parse({ scenes: [{ id: 'scene-001', name: 'A', description: 'd'.repeat(3000), duration: 3, extra: 1, transition: { type: 'cut', duration: 0 }, sound: [{ sound: 'pop', at: -1, volume: 9 }] }] })
    expect(b.scenes[0].description.length).toBe(1200)
    expect(b.scenes[0].transition.duration).toBe(0.1)
    expect(b.scenes[0].sound[0]).toMatchObject({ at: 0, volume: 1.5 })
  })
  it('refuses unusable ones', () => { for (const s of [{ scenes: [] }, { scenes: [{ id: '../../x', name: 'a', description: 'b', duration: 2 }] }, { scenes: [{ id: 'scene-001', name: 'a', description: 'b' }] }]) expect(StoryboardFile.safeParse(s).success).toBe(false) })
  it('only takes paths inside the project', () => { for (const bad of ['/etc/passwd', '../x', 'a/../../b', 'a/./b', 'a\\b', 'https://x.y/z', '']) expect(RelPath.safeParse(bad).success, bad).toBe(false); expect(RelPath.safeParse('audio/music/my song (1).mp3').success).toBe(true) })
})
describe('cutting, locking and warnings', () => {
  const caption = { id: 'c1', text: 'one two three four', sceneId: 'scene-002', start: 0, duration: 2 }
  it('cuts a sound so the two pieces play exactly what the one did', () => {
    const p = applyOp(film({ audio: [{ ...sound, duration: 2, source: 3, offset: 0.5, fadeIn: 0.2, fadeOut: 0.3 }] }), { type: 'split', what: 'audio', id: 'a1', at: 4.75, as: 'a2' })
    const [a, b] = p.audio
    expect([a.duration, b.duration, b.offset, absStart(p, b)]).toEqual([0.75, 1.25, 1.25, 4.75])
    expect([a.fadeIn, a.fadeOut, b.fadeIn, b.fadeOut]).toEqual([0.2, 0, 0, 0.3])
  })
  it('shares the words of a cut caption, and refuses cuts at the very edge', () => {
    const p = film({ captions: [caption] })
    expect(applyOp(p, { type: 'split', what: 'caption', id: 'c1', at: 4, as: 'c2' }).captions.map((c) => c.text)).toEqual(['one two', 'three four'])
    for (const at of [3, 3.05, 4.95, 5, 90]) { expect(canSplit(p, 'caption', 'c1', at)).toBe(false); expect(applyOp(p, { type: 'split', what: 'caption', id: 'c1', at, as: 'c2' })).toEqual(p) }
  })
  it('keeps the moments of spoken words as long as they fit, like the engine does', () => {
    const p = film({ captions: [{ id: 'vo-1', text: 'one two three four', sceneId: 'scene-001', start: 1, duration: 2, at: [0, 0.4, 1.2, 1.6] }] })
    const after = (op: Op) => applyOp(p, op).captions.map((c) => [c.text, c.at?.map((t) => +t.toFixed(4)) ?? []])
    expect(after({ type: 'split', what: 'caption', id: 'vo-1', at: 2, as: 'new' })).toEqual([['one two', [0, 0.4]], ['three four', [0.2, 0.6]]])
    expect(after({ type: 'scene.patch', id: 'scene-001', patch: { duration: 6 } })).toEqual([['one two three four', [0, 0.8, 2.4, 3.2]]])
    expect(after({ type: 'caption.patch', id: 'vo-1', patch: { start: 2 } })[0][1]).toHaveLength(4)
    for (const patch of [{ text: 'one two three five' }, { duration: 1 }]) expect(after({ type: 'caption.patch', id: 'vo-1', patch })[0][1]).toEqual([])
    expect(Op.parse({ type: 'audio.patch', id: 'a', patch: { dip: 0.4, said: [] } })).toEqual({ type: 'audio.patch', id: 'a', patch: { dip: 0.4 } })
  })
  it('does the same once, even when a request arrives twice', () => {
    const op = { type: 'split', what: 'caption', id: 'c1', at: 4, as: 'c2' } as const
    const once = applyOp(film({ captions: [caption] }), op)
    expect(applyOp(once, op)).toEqual(once)
  })
  it('keeps hands off a locked part, but lets it be hidden', () => {
    const p = film({ scenes: [scene(1, 3, { marks: { hat: { locked: true } } })] })
    expect(applyOp(p, { type: 'scene.override', id: 'scene-001', element: 'hat', patch: { x: 9 } }).scenes[0].overrides).toEqual({})
    expect(applyOp(p, { type: 'scene.override', id: 'scene-001', element: 'hat', patch: { hidden: true } }).scenes[0].overrides.hat).toMatchObject({ hidden: true })
    expect(applyOp(p, { type: 'scene.override', id: 'scene-001', element: 'shoe', patch: { x: 9 } }).scenes[0].overrides.shoe).toMatchObject({ x: 9 })
  })
  it('warns only when a change really pulls voice and picture apart', () => {
    const voice = { ...sound, kind: 'narration' as const, name: 'Voice' }
    const swap = (p: Project) => syncWarning(p, applyOp(p, { type: 'scene.move', id: 'scene-003', to: 0 }))
    expect(swap(film({ audio: [voice] }))).toBeNull()
    expect(swap(film({ audio: [{ ...voice, sceneId: null, start: 5 }] }))).toMatch(/Voice.*stays at its place/)
    const p = film({ audio: [{ ...voice, start: 0, duration: 3.5, source: 3.5 }] })
    expect(syncWarning(p, applyOp(p, { type: 'scene.patch', id: 'scene-002', patch: { duration: 2, fit: 'hold' } }))).toMatch(/longer than the scene/)
    expect(syncWarning(p, applyOp(p, { type: 'scene.patch', id: 'scene-002', patch: { name: 'x' } }))).toBeNull()
  })
})
describe('export', () => {
  it('turns 1080p the way the film is turned', () => {
    const o = { height: 1080 as const, shape: 'film' as const }
    expect(outSize({ width: 1080, height: 1920 }, o)).toEqual({ width: 1080, height: 1920 })
    expect(outSize({ width: 1920, height: 1080 }, { ...o, height: 720 })).toEqual({ width: 1280, height: 720 })
    expect(outSize({ width: 1080, height: 1920 }, { ...o, shape: '4:5' })).toEqual({ width: 1080, height: 1350 })
  })
  it('guesses the size of the finished examples within its own range', () => {
    for (const d of fs.readdirSync('examples', { withFileTypes: true }).filter((e) => e.isDirectory())) {
      const p = Project.parse(JSON.parse(fs.readFileSync(`examples/${d.name}/project.json`, 'utf8')))
      const [low, high] = estimateBytes(p, totalDuration(p), { height: 1080, shape: 'film', fps: 30, quality: 'good', sound: true })
      const real = fs.statSync(`examples/${p.name}.mp4`).size
      expect(real, `${p.name}: ${low} to ${high}`).toBeGreaterThan(low); expect(real, `${p.name}: ${low} to ${high}`).toBeLessThan(high)
    }
  })
  it('guesses right for video chips too, whose files are bigger', () => {
    // Megabytes measured with two different chips.
    const good = { 'kindness-comes-full-circle': [10.5, 9.9], 'the-3-am-cringe-replay': [3.0, 3.4], 'the-cost-of-procrastination': [2.9, 2.3], 'the-last-train': [12.4, 7.7], 'the-strangest-marathon': [27.0, 26.2] }
    const rows = [...Object.entries(good).map(([d, mb]) => [d, 'good', mb] as const), ['the-last-train', 'draft', [5.2]] as const, ['the-last-train', 'best', [28.1]] as const]
    for (const [d, quality, sizes] of rows) {
      const p = Project.parse(JSON.parse(fs.readFileSync(`examples/${d}/project.json`, 'utf8')))
      const [low, high] = estimateBytes(p, totalDuration(p), { height: 1080, shape: 'film', fps: 30, quality, sound: true }, true)
      for (const mb of sizes) { expect(mb * 1e6, `${d} ${quality}`).toBeGreaterThan(low); expect(mb * 1e6, `${d} ${quality}`).toBeLessThan(high) }
    }
  })
})
describe('looks', () => {
  it('has everything each look needs', () => {
    for (const s of STYLES) {
      for (const f of ['scene.html', 'cast.json', 'preview.webp', 'preview.mp3', 'poster.jpg', 'thumb.jpg']) expect(fs.existsSync(`resources/styles/${s.id}/${f}`), `${s.id}/${f}`).toBe(true)
      const skill = fs.readFileSync(`resources/plugin/skills/style-${s.id}/SKILL.md`, 'utf8')
      expect(skill).toMatch(new RegExp(`^---\\nname: style-${s.id}\\ndescription: .+\\n---\\n`))
      for (const f of [s.captionFont, ...s.fonts.map((x) => x.family)]) expect(FONT_FILES).toHaveProperty([f])
    }
    expect(new Set(STYLES.map((s) => s.id)).size).toBe(STYLES.length)
  })
  it('names only drawings that exist in the guide Claude reads', () => {
    const hand = fs.readFileSync('resources/lib/hand.js', 'utf8')
    const known = [...hand.slice(hand.indexOf('DOODLES = {'), hand.indexOf('function doodle(')).matchAll(/^    ([a-z]+): \[\[/gm)].map((m) => m[1]).sort()
    const told = /Known: (arrow, [^.]+)\./.exec(fs.readFileSync('resources/reference/kit.md', 'utf8'))![1].split(', ').sort()
    expect(told).toEqual(known)
  })
})
