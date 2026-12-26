// Writes down what the edits in src/shared/ops.ts do to real films, so that the engine can be held to the same answers.
// Only for edits that were added after the engine was ported. node scripts/record-edits.ts, then read the difference.
import fs from 'node:fs'
import { Project } from '../src/shared/model.ts'
import { applyOp, Op } from '../src/shared/ops.ts'

const file = 'engine/tests/golden.json'
const clip = (id: string, kind: string, sceneId: string | null, start: number, duration: number, more = {}) => ({ type: 'audio.add', clip: { id, kind, name: id, file: `audio/${id}.wav`, sceneId, start, offset: 0.3, duration, source: 30, volume: 0.8, fadeIn: 0.2, fadeOut: 0.4, muted: false, ...more } })
const caption = (id: string, text: string, start: number, duration: number, at?: number[]) => ({ type: 'caption.add', caption: { id, text, sceneId: 'scene-002', start, duration, ...(at && { at }) } })
const wish = (id: string, more = {}) => ({ type: 'wish.add', wish: { id, at: 5, sceneId: 'scene-002', text: 'closer', ...more } })
const steps: object[] = [
  wish('w1', { t: 0.4 }), wish('w2', { t: 1.9, spot: { x: 0.4, y: 0.2, w: 0.3, h: 0.1 }, ink: [0.4, 0.2, 0.7, 0.3], words: { from: 2, to: 4, text: 'two three four' } }), wish('w3', { sceneId: null, state: 'done', reply: 'Hello', note: 'n1' }), wish('w1', { text: 'twice' }), { type: 'wish.add', wish: { id: '', at: 1, text: 'x' } },
  { type: 'wish.patch', id: 'w1', patch: { text: 'closer, slower', element: 'hat' } }, { type: 'wish.patch', id: 'w1', patch: { element: null, files: ['assets/notes/a.png'] } }, { type: 'wish.patch', id: 'nobody', patch: { text: 'x' } }, { type: 'wish.patch', id: 'w1', patch: { text: 'x'.repeat(1001) } },
  clip('v1', 'narration', 'scene-002', 0.15, 1.9), clip('s1', 'sfx', 'scene-002', 1.3, 0.4), clip('s2', 'sfx', 'scene-002', 0.96, 0.5), clip('s3', 'sfx', 'scene-002', 0.2, 0.3), clip('m1', 'music', null, 0, 20),
  caption('c1', 'one two three four five', 0.15, 1.8, [0, 0.4, 0.8, 1.1, 1.5]), caption('c2', 'alone', 0.5, 1), caption('c3', 'late words', 1.7, 0.5), caption('c4', 'early', 0, 0.4, [0]),
  { type: 'scene.cut', id: 'scene-002', at: 0.2, as: 'scene-040' }, { type: 'scene.cut', id: 'scene-002', at: 'S2+1', as: 'scene-040' }, { type: 'scene.cut', id: 'scene-002', at: 'S2+0.6', as: 'scene-040' }, { type: 'scene.cut', id: 'scene-002', at: 'S2+0.6' }, { type: 'scene.cut', id: 'scene-099', at: 3, as: 'scene-041' },
  { type: 'scene.cut', id: 'scene-040', at: 'S40+0.7', as: 'scene-041' }, { type: 'scene.patch', id: 'scene-040', patch: { duration: 2 } }, { type: 'scene.trim', id: 'scene-040', by: 0.4 }, { type: 'scene.trim', id: 'scene-040', by: -0.21 }, { type: 'scene.trim', id: 'scene-040', by: 0 }, { type: 'scene.trim', id: 'scene-040', by: -50 }, { type: 'scene.trim', id: 'scene-002', by: 99 }, { type: 'scene.trim', id: 'scene-002', by: -50 },
  { type: 'scene.patch', id: 'scene-003', patch: { fit: 'hold', duration: 9 } }, { type: 'scene.cut', id: 'scene-003', at: 'S3+8', as: 'scene-042' }, { type: 'scene.trim', id: 'scene-003', by: 0.5 }, { type: 'scene.trim', id: 'scene-042', by: 0.3 }, { type: 'scene.trim', id: 'scene-003', by: 1000 },
  { type: 'scene.move', id: 'scene-040', to: 0 }, { type: 'scene.move', id: 'scene-041', to: 50 }, { type: 'scene.move', id: 'scene-040', to: 3 }, { type: 'scene.duplicate', id: 'scene-002', as: 'scene-043' },
  { type: 'scene.aside', id: 'scene-002' }, { type: 'scene.aside', id: 'scene-003' }, { type: 'scene.aside', id: 'scene-099' }, { type: 'scene.back', id: 'scene-003' }, { type: 'scene.back', id: 'scene-003' }, { type: 'scene.back', id: 'scene-002', to: 0 }, { type: 'scene.aside', id: 'scene-001' }, { type: 'bin.delete', id: 'scene-001' }, { type: 'bin.delete', id: 'scene-001' }, { type: 'scene.delete', id: 'scene-002' }, { type: 'scene.delete', id: 'scene-003' },
  { type: 'wish.delete', id: 'w2' }, { type: 'wish.delete', id: 'w2' }, { type: 'wish.delete', id: 'w1' }, { type: 'wish.delete', id: 'w3' },
  // Taking one property of a part back, and the last one with it.
  { type: 'scene.override', id: 'scene-004', element: 'hat', patch: { hidden: true, x: 12, color: '#ff0000' } }, { type: 'scene.override', id: 'scene-004', element: 'hat', patch: { hidden: null, color: null, y: null } }, { type: 'scene.override', id: 'scene-004', element: 'hat', patch: { x: null } }, { type: 'scene.override', id: 'scene-004', element: 'hat', patch: { x: 'left' } },
  // What a trim takes, giving the front back returns: what lost its beginning, what was gone, and nothing that was moved or thrown away since.
  clip('t1', 'narration', 'scene-004', 0.15, 2.2, { said: [{ text: 'one', at: 0.4 }, { text: 'two', at: 1.1 }] }), clip('t2', 'sfx', 'scene-004', 0.2, 0.3), clip('t3', 'sfx', 'scene-004', 0.5, 0.9), clip('t4', 'sfx', 'scene-004', 0.1, 0.2), clip('t5', 'sfx', 'scene-004', 1.4, 0.4),
  { ...caption('vo-t', 'one two three four', 0.15, 1.6, [0, 0.4, 0.8, 1.1]), caption: { id: 'vo-t', text: 'one two three four', sceneId: 'scene-004', start: 0.15, duration: 1.6, at: [0, 0.4, 0.8, 1.1] } }, { type: 'caption.add', caption: { id: 'vo-u', text: 'gone', sceneId: 'scene-004', start: 0, duration: 0.3 } },
  { type: 'scene.trim', id: 'scene-004', by: 0.4 }, { type: 'scene.trim', id: 'scene-004', by: 0.3 }, { type: 'scene.trim', id: 'scene-004', by: -0.5 }, { type: 'scene.trim', id: 'scene-004', by: -9 },
  { type: 'scene.trim', id: 'scene-004', by: 0.8 }, { type: 'audio.patch', id: 't3', patch: { start: 0.4 } }, { type: 'audio.patch', id: 't1', patch: { volume: 0.5 } }, { type: 'audio.delete', id: 't4' }, { type: 'caption.delete', id: 'vo-u' }, { type: 'caption.patch', id: 'vo-t', patch: { text: 'other words' } },
  { type: 'scene.duplicate', id: 'scene-004', as: 'scene-044' }, { type: 'scene.patch', id: 'scene-004', patch: { duration: 4 } }, { type: 'scene.trim', id: 'scene-004', by: -0.3 }, { type: 'scene.cut', id: 'scene-004', at: 'S4+1.1', as: 'scene-045' }, { type: 'scene.trim', id: 'scene-004', by: -9 }, { type: 'scene.trim', id: 'scene-044', by: -9 },
  // A copy of a copy, and two clips whose ids would come out the same.
  { type: 'scene.cut', id: 'scene-045', at: 'S45+0.6', as: 'scene-046' }, clip('t1-scene-046', 'sfx', 'scene-046', 0.1, 0.4), clip('t1', 'sfx', 'scene-046', 0.1, 0.4), { type: 'scene.duplicate', id: 'scene-046', as: 'scene-047' }, { type: 'audio.patch', id: 't5', patch: { sceneId: 'scene-047' } }, { type: 'scene.duplicate', id: 'scene-047', as: 'scene-048' },
  { type: 'scene.aside', id: 'scene-048' }, { type: 'scene.duplicate', id: 'scene-044', as: 'scene-048' }, { type: 'scene.back', id: 'scene-048' }, { type: 'bin.delete', id: 'scene-048' }
]
const golden = JSON.parse(fs.readFileSync(file, 'utf8'))
golden.cuts = ['the-3-am-cringe-replay', 'the-strangest-marathon'].map((film) => {
  const raw = JSON.parse(fs.readFileSync(`examples/${film}/project.json`, 'utf8'))
  let p = Project.parse({ ...raw, chapters: [{ name: 'One', scene: 'scene-001' }, { name: 'Two', scene: 'scene-003' }, { name: 'Three', scene: 'scene-004' }] })
  const first = JSON.stringify(p)
  return {
    film, first, steps: steps.map((s) => {
      // “S2+1” is one second after the start of scene-002, wherever that is by now.
      const m = /^S(\d+)\+([\d.]+)$/.exec(String((s as { at?: unknown }).at))
      let t = 0
      if (m) for (const x of p.scenes) { if (Number(x.id.slice(6)) === Number(m[1])) break; t += x.duration }
      const op = m ? { ...s, at: +(t + Number(m[2])).toFixed(4) } : s
      const r = Op.safeParse(op)
      if (!r.success) return { op, no: true }
      p = Project.parse(applyOp(p, r.data))
      return { op, after: JSON.stringify(p) }
    })
  }
})
// A request nobody knows is answered with the list of those that are known.
for (const e of golden.edits) for (const s of e.steps) if (/^Invalid discriminator/.test(s.no)) s.no = Op.safeParse(s.op).error!.issues[0].message
fs.writeFileSync(file, JSON.stringify(golden))
console.log(golden.cuts.map((c: { film: string; steps: unknown[] }) => `${c.film}: ${c.steps.length} edits`).join('\n'))
