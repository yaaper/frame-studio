// @vitest-environment node
import fs from 'node:fs'
import vm from 'node:vm'
import { describe, expect, it } from 'vitest'

// A drawing that only keeps what was put into it.
const node = (tag: string, a: Record<string, any> = {}, parent?: any): any => {
  const n: any = { tagName: tag, a: { ...a }, children: [], style: {}, namespaceURI: 'http://www.w3.org/2000/svg', setAttribute: (k: string, v: any) => (n.a[k] = v), getAttribute: (k: string) => n.a[k] ?? null, get firstChild() { return n.children[0] } }
  parent?.children.push(n)
  return n
}
const window: any = { RM: { svg: node, extras: [], util: { lerp: (a: number, b: number, t: number) => a + (b - a) * t, clamp: (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)) } }, RM_DATA: { width: 1080, height: 1920 } }
const page = vm.createContext({ window, console })
for (const f of ['earth', 'atlas']) vm.runInContext(fs.readFileSync(`resources/lib/${f}.js`, 'utf8'), page)
function scene() {
  const frames: ((t: number) => void)[] = []; const moves: any[] = []
  const s: any = { id: 'x', $: () => node('g'), draw() {}, onFrame: (f: any) => frames.push(f), tl: { fromTo: (o: any, a: any, b: any, at: number) => moves.push({ o, a, b, at }) } }
  for (const add of window.RM.extras) add(s)
  // Straight from value to value: the easing is the engine's own business.
  const seek = (t: number) => { for (const { o, a, b, at } of [...moves].sort((x, y) => x.at - y.at)) if (t >= at || o.s === undefined) o.s = a.s + (b.s - a.s) * Math.min(1, Math.max(0, (t - at) / b.duration)); for (const f of frames) f(t) }
  return { s, seek }
}
const map = (o: any) => scene().s.atlas(node('g'), o)
/** How often the outlines go round a point. A page fills everything where this is not 0. */
const read = new Map<string, number[][][]>()
function inside(d: string, [x, y]: number[]) {
  let n = 0
  if (!read.has(d)) read.set(d, d.split('M').slice(1).map((part) => part.replace('Z', '').split('L').map((q) => q.split(' ').map(Number))))
  for (const p of read.get(d)!) {
    for (let i = 0; i < p.length; i++) { const [a, b] = [p[i], p[(i + 1) % p.length]]; if (a[1] <= y !== b[1] <= y && a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]) > x) n += b[1] > a[1] ? 1 : -1 }
  }
  return n !== 0
}
const on = (m: any, name: string, p: number[]) => { let g; try { g = m.part(name) } catch { return false } return g.children.length > 0 && inside(g.children[0].a.d, m.at(p)) }

describe('maps', () => {
  it('finds places by name and says which ones it knows', () => {
    const { find, km } = window.RM.atlas
    expect(find('Portland')[1]).toBeLessThan(-122)
    expect(find('Portland, Maine')[1]).toBeGreaterThan(-71)
    expect(find('vancouver, Canada')[0]).toBeCloseTo(49.27, 1)
    expect(find('Saint Louis, USA')[0]).toBeCloseTo(38.63, 1)
    expect(find('Zurich')).toEqual(find('Zürich'))
    expect(find([37.8, -122.4])).toEqual([37.8, -122.4])
    expect(() => find('Portland, France')).toThrow(/only in Oregon, United States of America; Maine/)
    expect(() => find('Atlantis')).toThrow(/latitude, longitude/)
    expect(() => find([-122.4, 37.8])).toThrow(/is no place/)
    // Known distances over the globe.
    expect(km('New York', 'London')).toBeGreaterThan(5540); expect(km('New York', 'London')).toBeLessThan(5600)
    expect(km([0, 0], [0, 180])).toBeCloseTo(Math.PI * 6371, 0)
  })
  it('keeps the places it shows inside their box, and distances true', () => {
    for (const show of [['Portland, Oregon', 'Seattle'], ['Mumbai', 'Chennai', 'Kolkata', 'Delhi'], ['Wellington', 'Auckland'], ['Lisbon', 'Moscow', 'Oslo']]) {
      const m = map({ show, box: [200, 400, 900, 1100] })
      for (const p of show) { const [x, y] = m.at(p); expect(x).toBeGreaterThan(199); expect(x).toBeLessThan(901); expect(y).toBeGreaterThan(399); expect(y).toBeLessThan(1101) }
      const [a, b] = show.map((p) => m.at(p)); const far = m.km(show[0], show[1])
      expect(Math.hypot(a[0] - b[0], a[1] - b[1]) / m.px(far)).toBeGreaterThan(0.96)
      expect(Math.hypot(a[0] - b[0], a[1] - b[1]) / m.px(far)).toBeLessThan(1.04)
    }
    expect(map({ show: ['Seattle'], across: 400 }).across).toBe(400)
    // North is up and east is right.
    const m = map({ show: ['Portland, Oregon', 'Seattle'] })
    expect(m.at('Seattle')[1]).toBeLessThan(m.at('Portland, Oregon')[1]); expect(m.at([46, -120])[0]).toBeGreaterThan(m.at([46, -123])[0])
  })
  it('fills land and leaves the sea free, wherever one looks from', () => {
    const land = [[48.8, 2.3], [21.1, 79.1], [-23.7, 133.9], [39.7, -105], [-39.2, 175.6], [64.5, -19], [-80, 90], [66, 179], [66.8, -177], [-15, -55], [36.2, 138.1], [0.3, 37]]
    const sea = [[30, -40], [0, -140], [-40, 100], [-60, 0], [58, -150], [85, 0], [35, 18], [10, 88], [-55, -120], [40, 180], [43, 34], [42, 51]]
    const views: any[] = ['world', ...[[0, 0], [40, -5], [-39, 175], [90, 0], [-89, 0], [21, 79], [46, -122], [0, 180], [66, 179], [-23, -46], [42, 51], [-15, 125], [38, -4], [-33, -65]].map((p) => [p])]
    let tried = 0
    for (const show of views) for (const across of show === 'world' ? [0] : [900, 4000, 12000]) {
      const m = map({ show, across, rivers: false })
      const seen = (p: number[]) => { const [x, y] = m.at(p); return x > -250 && x < 1330 && y > -250 && y < 2170 }
      for (const p of land.filter(seen)) { tried++; expect(on(m, 'land', p), `${p} is land, seen from ${show} at ${across} km`).toBe(true) }
      for (const p of sea.filter(seen)) { tried++; expect(on(m, 'land', p), `${p} is sea, seen from ${show} at ${across} km`).toBe(false) }
      for (const p of [...land, ...sea].filter(seen)) expect(on(m, 'lakes', p), `${p} is no lake, seen from ${show} at ${across} km`).toBe(false)
    }
    expect(tried).toBeGreaterThan(200)
    // Places too far apart to be seen from above are shown flat, and still all of them.
    const far = map({ show: ['London', 'Tokyo', 'Sydney', 'Los Angeles'] })
    for (const p of ['London', 'Tokyo', 'Sydney', 'Los Angeles']) { const [x, y] = far.at(p); expect(x > 0 && x < 1080 && y > 0 && y < 1300, `${p} ${x} ${y}`).toBe(true) }
    expect(on(map({ show: ['Chicago', 'Detroit'] }), 'lakes', [44, -87])).toBe(true)
  }, 30000)
  it('leads a route from place to place, each at its own second', () => {
    const { s, seek } = scene()
    const m = s.atlas(node('g'), { show: ['Tokyo', 'San Francisco', 'Auckland'] }); const plane = node('g')
    const stops = ['Tokyo', 'San Francisco', 'Auckland']; const times = [0.5, 1.5, 3.2]
    const r = m.route(node('g'), stops, { times }).carry(plane)
    const at = () => plane.a.transform.match(/translate\(([-\d.]+) ([-\d.]+)\)/).slice(1).map(Number)
    times.forEach((t, i) => { seek(t); const [x, y] = m.at(stops[i]); expect(Math.hypot(at()[0] - x, at()[1] - y), stops[i]).toBeLessThan(1) })
    seek(0.2); expect(r.node.a.opacity).toBe(0)
    expect(r.end).toBe(3.2)
    // Going back in time gives the same picture.
    seek(1.1); const was = at(); seek(3); seek(1.1); expect(at()).toEqual(was)
    expect(() => m.route(node('g'), stops, { times: [1, 2] })).toThrow(/one time for each/)
    expect(() => m.route(node('g'), ['Tokyo'])).toThrow(/two places/)
    expect(() => s.atlas(node('g'), {})).toThrow(/what the map shows/)
    expect(() => s.atlas(node('g'), { show: 'world', as: 'oil' })).toThrow(/Known: plain/)
  })
  it('tells Claude about every way to draw one', () => {
    const told = fs.readFileSync('resources/plugin/skills/maps/SKILL.md', 'utf8')
    for (const w of window.RM.atlas.ways) expect(told).toContain(`\`${w}\``)
  })
})
