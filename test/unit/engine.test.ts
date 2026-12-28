// @vitest-environment node
import fs from 'node:fs'
import vm from 'node:vm'
import { describe, expect, it } from 'vitest'
const ctx = vm.createContext({ window: {}, console, document: { createElement: () => ({ getContext: () => ({}) }) }, Element: class {}, Node: class {}, NodeList: class {}, HTMLCollection: class {} })
vm.runInContext(fs.readFileSync('resources/lib/engine.js', 'utf8'), ctx)
const { Timeline, ease } = (ctx.window as any).RMEngine
describe('engine', () => {
  it('has easings that start at 0 and end at 1', () => { for (const e of ['none', 'sine.inOut', 'power1.out', 'power2.inOut', 'power3.out', 'power4.in', 'expo.out', 'back.out(1.7)', 'elastic.out(1, 0.4)', 'bounce.out', 'steps(5)']) { expect(ease(e)(0), e).toBeCloseTo(0, 2); expect(ease(e)(1), e).toBeCloseTo(1, 2) } })
  it('gives the same values in any order of seeking', () => {
    const run = (order: number[]) => { const o = { a: 0, b: 10 }; const tl = new Timeline(null); tl.to(o, { a: 100, duration: 2, ease: 'power2.inOut' }, 0); tl.to(o, { a: 40, duration: 1, ease: 'sine.out' }, 2.5); tl.fromTo(o, { b: 1 }, { b: 5, duration: 1, repeat: 2, yoyo: true }, 0.5); const seen: Record<number, string> = {}; for (const t of order) { tl.seek(t); seen[t] = `${o.a.toFixed(6)} ${o.b.toFixed(6)}` } return seen }
    const ts = [0, 0.3, 0.9, 1.7, 2.2, 2.6, 3.1, 4]
    const a = run(ts)
    expect(run([...ts].reverse())).toEqual(a)
    expect(run([3.1, 0.3, 2.6, 0, 4, 0.9, 2.2, 1.7])).toEqual(a)
  })
  it('moves one thing on by itself, as the camera does while drawings are held', () => {
    const [cam, box] = [{ x: 0 }, { x: 0 }]
    const tl = new Timeline(null); tl.to(cam, { x: 10, duration: 1, ease: 'none' }, 0); tl.to(box, { x: 10, duration: 1, ease: 'none' }, 0)
    tl.seek(0.5); tl.seek(0.55, cam)
    expect([cam.x, box.x]).toEqual([5.5, 5])
    tl.seek(0.5); expect(cam.x).toBe(5)
    expect(() => tl.seek(0.5, {})).not.toThrow()
  })
})
