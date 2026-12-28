import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FAMILIES, findLooks, FONT_FILES, STYLES } from '../../src/shared/styles'
import { Project, RelPath, StoryboardFile, type Scene } from '../../src/shared/model'
import { estimateBytes, outSize } from '../../src/shared/api'
import { ANSWERED, applyOp, canCut, canSplit, nextSceneId, Op } from '../../src/shared/ops'
import { readCount, readShare } from '../../src/renderer/src/lib/results'
import { begin, fits, hookFits, lockedOf, measure, scriptOf, spokenOf, typed } from '../../src/renderer/src/lib/study'
import { absStart, anchor, drawnAt, fitDurations, sceneAt, sceneStart, stillAt, syncWarning, totalDuration } from '../../src/shared/timing'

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
describe('cutting scenes, the bin, chapters and notes', () => {
  const p0 = () => film({ audio: [sound], captions: [{ id: 'c1', text: 'one two three four', sceneId: 'scene-002', start: 0, duration: 3 }] })
  const run = (p: Project, ...ops: object[]) => ops.reduce<Project>((q, o) => Project.parse(applyOp(q, Op.parse(o))), p)
  it('gives the answers that the engine is held to', () => {
    for (const g of JSON.parse(fs.readFileSync('engine/tests/golden.json', 'utf8')).cuts) {
      let p = Project.parse(JSON.parse(g.first))
      for (const s of g.steps) { if (s.no) { expect(Op.safeParse(s.op).success).toBe(false); continue } p = run(p, s.op); expect(JSON.stringify(p), JSON.stringify(s.op)).toBe(s.after) }
    }
  })
  it('cuts a scene without changing one frame or one second of the film', () => {
    const p = p0()
    const q = run(p, { type: 'scene.cut', id: 'scene-002', at: 4.5, as: 'scene-009' })
    expect(q.scenes.map((s) => [s.id, s.name, s.duration])).toEqual([['scene-001', 'S1', 3], ['scene-002', 'S2', 1.5], ['scene-009', 'S2, part 2', 2.5], ['scene-003', 'S3', 5]])
    expect(totalDuration(q)).toBe(totalDuration(p))
    // The same moment of the drawing is seen at every moment of the film.
    for (let t = 3; t < 7; t += 0.1) { const a = sceneAt(p, t)!; const b = sceneAt(q, t)!; expect(drawnAt(b, t - sceneStart(q, b.id))).toBeCloseTo(drawnAt(a, t - sceneStart(p, a.id)), 3) }
    // The sound plays through the cut, and every word is still there.
    expect(q.audio.map((a) => [a.sceneId, absStart(q, a), a.offset, a.duration])).toEqual([['scene-002', 4, 0, 0.5], ['scene-009', 4.5, 0.5, 0.5]])
    expect(q.captions.map((c) => c.text).join(' ')).toBe('one two three four')
    expect(run(q, { type: 'scene.cut', id: 'scene-009', at: 6, as: 'scene-010' }).scenes[3].name).toBe('S2, part 3')
  })
  it('refuses to cut where nothing is drawn, or too close to an end', () => {
    const p = p0()
    for (const at of [3, 3.3, 6.7, 7, 99]) expect(canCut(p, 'scene-002', at)).toBe(false)
    expect(canCut(film({ scenes: [scene(1, 4, { rev: 0 })] }), 'scene-001', 2)).toBe(false)
  })
  it('trims the front of a scene and gives it back', () => {
    const p = p0()
    const q = run(p, { type: 'scene.trim', id: 'scene-002', by: 1.5 })
    expect([q.scenes[1].duration, q.scenes[1].show]).toEqual([2.5, { from: 1.5, to: 4 }])
    expect(q.audio.map((a) => [a.start, a.offset, a.duration])).toEqual([[0, 0.5, 0.5]])
    const back = run(q, { type: 'scene.trim', id: 'scene-002', by: -9 })
    expect([back.scenes[1].duration, back.scenes[1].show]).toEqual([4, undefined])
  })
  // A voice that is cut into, a door that is gone with the front, and words that belong to both.
  const heard = () => film({
    audio: [{ ...sound, id: 'v', kind: 'narration', start: 0.15, offset: 0.2, duration: 3, source: 9, fadeIn: 0.1 }, { ...sound, id: 'door', start: 0.1, duration: 0.4 }, sound, { ...sound, id: 'else', sceneId: 'scene-003' }],
    captions: [{ id: 'vo-1', text: 'one two three four', sceneId: 'scene-002', start: 0.15, duration: 2, at: [0, 0.5, 1, 1.5] }, { id: 'vo-2', text: 'five', sceneId: 'scene-002', start: 2.2, duration: 1, at: [0] }]
  })
  const sorted = (p: Project) => ({ ...p, audio: [...p.audio].sort((a, b) => a.id.localeCompare(b.id)), captions: [...p.captions].sort((a, b) => a.id.localeCompare(b.id)) })
  it('gives back everything that was heard and read at a trimmed front, in however many steps', () => {
    for (const steps of [[1], [0.4, 0.4, 0.4], [2.5, -1, 0.5, -0.3], [0.1, 3, -2.9], [3.5]]) {
      const cut = run(heard(), ...steps.map((by) => ({ type: 'scene.trim', id: 'scene-002', by })))
      expect(cut.scenes[1].front, String(steps)).toBeDefined()
      const back = run(cut, { type: 'scene.trim', id: 'scene-002', by: -99 })
      expect(sorted(back), String(steps)).toEqual(sorted(heard()))
    }
  })
  it('gives nothing back that was moved, thrown away or changed in the meantime', () => {
    const p = run(heard(), { type: 'scene.trim', id: 'scene-002', by: 1 }, { type: 'audio.delete', id: 'door' }, { type: 'audio.patch', id: 'v', patch: { start: 0.5, volume: 0.4 } }, { type: 'caption.patch', id: 'vo-1', patch: { text: 'uno dos' } }, { type: 'scene.trim', id: 'scene-002', by: -9 })
    expect(p.audio.map((a) => [a.id, a.start, a.offset, a.volume])).toEqual([['v', 1.5, 1.05, 0.4], ['a1', 1, 0, 1], ['else', 1, 0, 1]])
    expect(p.captions[0]).toMatchObject({ text: 'uno dos', start: 0.15, duration: 2 })
  })
  it('finds the lost sound again after the scene was made longer or cut', () => {
    const longer = run(heard(), { type: 'scene.trim', id: 'scene-002', by: 1 }, { type: 'scene.patch', id: 'scene-002', patch: { duration: 6 } }, { type: 'scene.trim', id: 'scene-002', by: -99 })
    expect(longer.scenes[1]).toMatchObject({ duration: 8 })
    expect(longer.scenes[1].front).toBeUndefined()
    expect(longer.audio.find((a) => a.id === 'v')).toMatchObject({ start: 1.15, offset: 0.2, duration: 3 })
    expect(longer.audio.some((a) => a.id === 'door')).toBe(true)
    const halves = run(heard(), { type: 'scene.trim', id: 'scene-002', by: 1 }, { type: 'scene.cut', id: 'scene-002', at: 4, as: 'scene-009' }, { type: 'scene.trim', id: 'scene-002', by: -9 })
    expect(halves.audio.filter((a) => a.id.startsWith('v')).map((a) => [a.sceneId, a.start, a.offset, a.duration])).toEqual([['scene-002', 0.15, 0.2, 1.85], ['scene-009', 0, 2.05, 1.15]])
    expect(totalDuration(halves)).toBe(totalDuration(heard()))
  })
  it('names copies after what made them, and never twice the same', () => {
    const p = film({ audio: [{ ...sound, id: 'fx-12345678' }, { ...sound, id: 'fx-12345678-scene-002' }, { ...sound, id: 'x'.repeat(40) }] })
    const q = run(p, { type: 'scene.duplicate', id: 'scene-002', as: 'scene-008' }, { type: 'scene.duplicate', id: 'scene-008', as: 'scene-009' })
    expect(q.audio.map((a) => a.id)).toEqual(['fx-12345678', 'fx-12345678-scene-002', 'x'.repeat(40), 'fx-12345678-scene-008', 'fx-12345678-scene-008-2', `${'x'.repeat(30)}-scene-008`, 'fx-12345678-scene-009', 'fx-12345678-scene-009-2', `${'x'.repeat(30)}-scene-009`])
    expect(q.audio.every((a) => a.id.length <= 40)).toBe(true)
  })
  it('gives each half the part of the plan that happens in it', () => {
    const plan = { picture: 'P', starts: 'S', ends: 'E', beats: [{ text: 'a', at: 0 }, { text: 'b', at: 3 }], words: 'one two three four' }
    const [, a, b] = run(film({ scenes: [scene(1), scene(2, 4, { plan }), scene(3, 5)] }), { type: 'scene.cut', id: 'scene-002', at: 5, as: 'scene-009' }).scenes
    expect([a.plan, b.plan]).toEqual([{ ...plan, ends: '', beats: [plan.beats[0]], words: 'one two' }, { ...plan, starts: '', beats: [plan.beats[1]], words: 'three four' }])
    expect([a.of, b.of]).toEqual([undefined, 'scene-002'])
    // What was recorded is in the recording.
    const spoken = run(film({ scenes: [scene(1), scene(2, 4, { plan }), scene(3, 5)], audio: [{ ...sound, kind: 'narration' }] }), { type: 'scene.cut', id: 'scene-002', at: 5, as: 'scene-009' }).scenes
    expect(spoken.slice(1, 3).map((s) => s.plan!.words)).toEqual([undefined, undefined])
  })
  it('shows small frames of the stretch that is seen', () => {
    const s = run(p0(), { type: 'scene.cut', id: 'scene-002', at: 5, as: 'scene-009' }).scenes
    expect([stillAt(s[1], 0), stillAt(s[1], 1.99), stillAt(s[2], 0), stillAt(s[2], 1.99)]).toEqual([0, 5, 6, 11])
    expect(stillAt(scene(1, 6, { fit: 'stretch', show: undefined }) as Scene, 3)).toBe(6)
  })
  it('sets a scene aside with its sound and brings it back', () => {
    const p = p0()
    const q = run(p, { type: 'scene.aside', id: 'scene-002' })
    expect([q.scenes.length, q.audio.length, q.captions.length, q.bin?.length]).toEqual([2, 0, 0, 1])
    expect(run(q, { type: 'scene.back', id: 'scene-002' })).toEqual(p)
    expect(run(film({ scenes: [scene(1)] }), { type: 'scene.aside', id: 'scene-001' }).scenes.length, 'the last scene stays').toBe(1)
    const twin = { ...q, scenes: [...q.scenes, scene(2)] as Scene[] }
    expect(applyOp(twin, { type: 'scene.back', id: 'scene-002' }), 'never two of one name').toBe(twin)
  })
  it('gives the same film when an edit that is shown at once is applied twice', () => {
    const golden = JSON.parse(fs.readFileSync('engine/tests/golden.json', 'utf8')) as { edits: Film[]; cuts: Film[] }
    interface Film { film: string; first?: string; steps: { op: unknown; no?: unknown; after?: string }[] }
    let n = 0
    for (const f of [...golden.edits, ...golden.cuts]) {
      let p = Project.parse(JSON.parse(f.first ?? fs.readFileSync(`examples/${f.film}/project.json`, 'utf8')))
      for (const s of f.steps) {
        const op = Op.safeParse(s.op)
        if (!op.success || s.no) continue
        const once = applyOp(p, op.data)
        if (!ANSWERED.has(op.data.type)) { expect(applyOp(once, op.data), JSON.stringify(op.data).slice(0, 200)).toEqual(once); n++ }
        p = once
      }
    }
    expect(n).toBeGreaterThan(60)
  })
  it('keeps notes out of what is sent before, and takes a waiting one back', () => {
    const wish = { id: 'w', at: 1, sceneId: 'scene-001', text: 'closer' }
    const q = run(film(), { type: 'wish.add', wish: { ...wish, state: 'done', reply: 'x' } })
    expect(q.wishes).toEqual([{ ...wish, state: 'written' }])
    const at = (state: string) => film({ wishes: [{ ...wish, state }] })
    expect(run(at('waiting'), { type: 'wish.patch', id: 'w', patch: {} }).wishes![0].state).toBe('written')
    expect(run(at('working'), { type: 'wish.patch', id: 'w', patch: { text: 'no' } }).wishes![0].text).toBe('closer')
    expect(run(at('working'), { type: 'wish.delete', id: 'w' }).wishes?.length).toBe(1)
    expect(run(at('done'), { type: 'wish.delete', id: 'w' }).wishes).toBeUndefined()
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
describe('numbers from a statistics page', () => {
  it('reads what people copy, and nothing else', () => {
    for (const [s, n] of [['', null], ['  ', null], ['0', 0], ['1234', 1234], ['1,234', 1234], ['1.234', 1234], ['1,234,567', 1234567], ['1,23,456', 123456], ['1.2K', 1200], ['1,2k', 1200], ['3M', 3e6], ['1.2 lakh', 120000], ['2L', 200000], ['1.5 crore', 15e6]] as const) expect(readCount(s), s).toBe(n)
    for (const s of ['many', '1.5', '-3', '1,2', '1,234K', '12 34a', '1e5']) expect(readCount(s), s).toBeUndefined()
    for (const [s, n] of [['', null], ['71', 71], ['71.5%', 71.5], ['71,55 %', 71.6], ['100', 100]] as const) expect(readShare(s, 100), s).toBe(n)
    for (const s of ['101', '-1', 'x', '7.', '1.2.3']) expect(readShare(s, 100), s).toBeUndefined()
    expect(readShare('140%', 1000)).toBe(140)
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
  it('finds looks by what a story needs', () => {
    expect(findLooks('')).toHaveLength(STYLES.length)
    expect(findLooks('journey MAP').map((s) => s.id)).toContain('war-table')
    expect(findLooks('nothing like this')).toEqual([])
    for (const f of FAMILIES) { expect(f).toBeTruthy(); expect(findLooks('', f).length).toBeGreaterThan(0) }
  })
  it('names only things of the 3D kit that exist in the guide Claude reads', () => {
    const [model, things, head, guide] = ['lib/model.js', 'lib/things.js', 'lib/head.js', 'reference/model.md'].map((f) => fs.readFileSync(`resources/${f}`, 'utf8'))
    const list = (start: string, from = guide) => new RegExp(`${start}([^\\n]+?)\\.`).exec(from)![1].replace(/`/g, '').split(/, | /).filter(Boolean)
    for (const s of list('`stuff`: ')) expect(model, s).toMatch(new RegExp(`\\b${s}: \\[`))
    for (const s of list('`light`: ')) expect(model, s).toMatch(new RegExp(`\\b${s}: \\{ sun`))
    for (const s of list('\\{ at, dur \\}\\)`: ')) expect(things, s).toMatch(new RegExp(`\\b${s}: \\{`))
    for (const s of [...list('Inside: `'), ...list('Lamps: `').slice(0, 3)]) expect(things, s).toMatch(new RegExp(`\\bm\\.${s} = `))
    for (const [, s] of guide.matchAll(/`(?:const \w+ = )?m\.(\w+)\(/g)) expect(model + things + head, s).toMatch(new RegExp(`\\b${s}(: \\(| = \\()`))
    for (const [, what, l] of guide.matchAll(/^- `(hair|beard|hat|collar)`: (.+)$/gm)) for (const s of l.split(', ')) expect(head, `${what} ${s}`).toMatch(new RegExp(`${what.toUpperCase()} = \\[.*'${s}'`))
  })
  it('names only drawings that exist in the guide Claude reads', () => {
    const hand = fs.readFileSync('resources/lib/hand.js', 'utf8')
    const known = [...hand.slice(hand.indexOf('DOODLES = {'), hand.indexOf('function doodle(')).matchAll(/^    ([a-z]+): \[\[/gm)].map((m) => m[1]).sort()
    const told = /Known: (arrow, [^.]+)\./.exec(fs.readFileSync('resources/reference/kit.md', 'utf8'))![1].split(', ').sort()
    expect(told).toEqual(known)
  })
})
describe('checking a script', () => {
  const base = "Scene 1: A door.\nNarrator: Hello. It was cold. As I said, cold.\nScene 2: It opens.\nNarrator: So yeah, that's it.\nScene 3: Dark."
  const fix = (quote: string, instead = '') => ({ part: 'middle' as const, quote, instead, why: 'x' })
  const data = { script: base, first: { quote: 'Hello.', keep: false }, hooks: [{ line: 'Nobody closed it.', picture: 'An open door', why: '' }], fixes: [fix('As I said, cold.'), fix('It opens.', 'It opens by itself.'), fix("So yeah, that's it.")], loop: 'The door again', searches: ['door'], titles: ['The Door'], facts: [{ says: 'It was 1951', state: 'disputed', note: 'Two dates.', source: '' }] } as any
  const c = begin('asked', data)
  it('puts proposals in and takes them out again', () => {
    expect(scriptOf(c)).toBe(base)
    expect(scriptOf({ ...c, used: [2, 0, 1], hook: 0 })).toBe('Scene 1: A door.\nNarrator: Nobody closed it. It was cold.\nScene 2: It opens by itself.\nScene 3: Dark.')
    expect(scriptOf({ ...c, used: [1] })).toBe(base.replace('It opens.', 'It opens by itself.'))
    expect(scriptOf({ ...c, hook: 0, data: { ...data, first: { quote: 'Hello.', keep: true } } })).toContain('Narrator: Nobody closed it. Hello. It was cold.')
    expect(scriptOf({ ...c, base: 'One. Two. Three.', used: [0, 1], data: { ...data, fixes: [fix('Three.'), fix('One.')] } })).toBe('Two.')
  })
  it('keeps what somebody typed', () => {
    const t = typed({ ...c, used: [0], hook: 0 }, 'My own words. It opens.')
    expect(scriptOf(t)).toBe('My own words. It opens.')
    expect([t.past, t.used, t.hookPast, hookFits(t)]).toEqual([[0], [], 0, false])
    expect([fits(t, 0), fits(t, 1), fits(t, 2)]).toEqual([false, true, false])
  })
  it('measures only what is spoken', () => {
    expect(spokenOf(base)).toBe("Hello. It was cold. As I said, cold.\nSo yeah, that's it.")
    expect(measure('Scene 1: a door.\nScene 2: it opens.')).toBeNull()
    expect(measure('I sold the Eiffel Tower. It wasn’t mine.')).toEqual({ words: 8, quick: 3, calm: 4, first: 2 })
  })
  it('hands on what was chosen', () => {
    expect(lockedOf({ ...c, hook: 0, loop: true })).toEqual({ searches: ['door'], title: 'The Door', picture: 'An open door', loop: 'The door again', facts: ['It was 1951: sources disagree. Two dates.'] })
    expect(lockedOf({ ...c, title: -1 })).toMatchObject({ title: '', picture: '', loop: '' })
  })
})
