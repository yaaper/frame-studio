// Packs coasts, lakes, rivers and places of the whole world into resources/lib/earth.js, for the maps in films.
// node scripts/make-atlas.mjs <folder with the five files named below, as GeoJSON>. Where they come from: resources/lib/earth.SOURCES.txt
import fs from 'node:fs'
import path from 'node:path'
const [dir] = process.argv.slice(2)
const load = (f) => JSON.parse(fs.readFileSync(path.join(dir, `ne_10m_${f}.geojson`), 'utf8')).features.filter((x) => x.geometry)
const list = (x) => (x.geometry.type.startsWith('Multi') ? x.geometry.coordinates : [x.geometry.coordinates])
// Points stand on a grid of 0.002 degrees, and lines may be off by 0.005: about half a kilometre.
const GRID = 0.002
const OFF = 0.005
const LAKES = 8
const RIVERS = 7

/** Drops points that a straight line does not miss. */
function thin(p) {
  const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1
  const open = [[0, p.length - 1]]
  while (open.length) {
    const [a, b] = open.pop()
    const k = Math.cos((p[a][1] * Math.PI) / 180)
    const [dx, dy] = [(p[b][0] - p[a][0]) * k, p[b][1] - p[a][1]]
    const l = Math.hypot(dx, dy)
    let [most, at] = [OFF, -1]
    for (let i = a + 1; i < b; i++) { const [x, y] = [(p[i][0] - p[a][0]) * k, p[i][1] - p[a][1]]; const d = l > 1e-9 ? Math.abs(x * dy - y * dx) / l : Math.hypot(x, y); if (d > most) [most, at] = [d, i] }
    if (at > 0) { keep[at] = 1; open.push([a, at], [at, b]) }
  }
  return p.filter((_, i) => keep[i])
}
const area = (r) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1] }, 0) / 2
/** Land always lies on the left of its outline, and a hole on the right. So a fill comes out the same whichever way it is worked out. */
const turn = (r, hole) => (area(r) > 0 === !hole ? r : r.slice().reverse())

/** The source cuts land where the date changes and closes the south at the pole. Both cuts are taken out and the coasts joined again. */
function mend(rings) {
  const seam = (p) => Math.abs(Math.abs(p[0]) - 180) < 1e-6
  const cut = (p, q) => (seam(p) && seam(q) && p[0] === q[0]) || (p[1] < -89.9 && q[1] < -89.9) || (seam(p) && q[1] < -89.9) || (seam(q) && p[1] < -89.9)
  const whole = []; const ends = []
  for (const r of rings) {
    const p = r.slice(0, -1)
    if (!p.some(seam)) { whole.push(r); continue }
    const from = p.findIndex((a, i) => cut(a, p[(i + 1) % p.length]))
    let line = []
    for (let i = 1; i <= p.length; i++) { const [a, b] = [p[(from + i) % p.length], p[(from + i + 1) % p.length]]; line.push(a); if (cut(a, b)) { if (line.length > 1) ends.push(line); line = [] } }
    if (line.length > 1) ends.push(line)
  }
  // One coast goes on where another begins: at the same height, on the other side of the line.
  while (ends.length) {
    let line = ends.pop()
    for (;;) {
      const [x, y] = line[line.length - 1]
      const meets = (l) => Math.abs(l[0][1] - y) < 0.004 && Math.abs(Math.abs(l[0][0] - (x % 360)) % 360) < 1e-6
      if (meets(line)) break
      const i = ends.findIndex(meets)
      if (i < 0) throw new Error(`A coast ends at ${x} ${y}`)
      line = line.concat(ends.splice(i, 1)[0].slice(1))
    }
    whole.push(line)
  }
  return whole
}
/** Longitudes run on past 180 instead of jumping, so that a line never crosses the whole map. */
const onward = (r) => { let add = 0; return r.map(([x, y], i) => { if (i) { const d = x - r[i - 1][0]; if (d > 180) add -= 360; else if (d < -180) add += 360 } return [x + add, y] }) }

// Numbers as text: small ones take one letter, and nearly all steps from point to point are small.
const LETTERS = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i)).filter((c) => !'"\'\\<`$'.includes(c)).join('')
const B = LETTERS.length
const [ONE, TWO] = [58, B - 1]
const num = (v) => {
  let z = v < 0 ? -2 * v - 1 : 2 * v
  if (z < ONE) return LETTERS[z]
  z -= ONE
  if (z < (TWO - ONE) * B) return LETTERS[ONE + Math.floor(z / B)] + LETTERS[z % B]
  z -= (TWO - ONE) * B
  if (z >= B ** 3) throw new Error(`${v} is too large`)
  return LETTERS[TWO] + LETTERS[Math.floor(z / B / B)] + LETTERS[Math.floor(z / B) % B] + LETTERS[z % B]
}
function pack(lines, least) {
  let [out, n, points] = ['', 0, 0]
  for (const l of lines) {
    const grid = thin(onward(l)).map(([x, y]) => [Math.round(x / GRID), Math.round(y / GRID)]).filter((p, i, a) => !i || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1])
    if (grid.length < least) continue
    out += num(grid.length); n++; points += grid.length
    let [px, py] = [0, 0]
    for (const [x, y] of grid) { out += num(x - px) + num(y - py); [px, py] = [x, y] }
  }
  console.log(`${n} lines, ${points} points, ${Math.round(out.length / 1024)} KB`)
  return out
}
const land = [...load('land'), ...load('minor_islands')].flatMap(list).flatMap((p) => p.map((r, i) => turn(r, i > 0)))
const lakes = load('lakes').filter((x) => x.properties.scalerank <= LAKES).flatMap(list).flatMap((p) => p.map((r, i) => turn(r, i > 0)))
const rivers = Array.from({ length: RIVERS + 1 }, (_, k) => load('rivers_lake_centerlines').filter((x) => Math.round(x.properties.scalerank) === k).flatMap(list))
// The largest place comes first, so a name alone finds the one that most people mean.
const places = load('populated_places_simple').map((x) => x.properties).sort((a, b) => b.pop_max - a.pop_max)
const regions = [...new Set(places.map((p) => `${p.adm1name ?? ''}|${p.adm0name}|${p.iso_a2}`))]
const plain = (s) => String(s).replace(/[;|]/g, ' ')
const names = places.map((p) => [p.name, ...new Set([p.nameascii, p.namealt, p.namepar].filter((n) => n && n !== p.name))].map(plain).join('|')).join(';')
const spots = places.map((p) => num(Math.round(p.longitude / GRID)) + num(Math.round(p.latitude / GRID)) + num(regions.indexOf(`${p.adm1name ?? ''}|${p.adm0name}|${p.iso_a2}`))).join('')
const parts = { grid: GRID, letters: LETTERS, one: ONE, land: pack(mend(land), 4), lakes: pack(lakes, 4), rivers: rivers.map((r) => pack(r, 2)), names, regions: regions.join(';'), spots }
fs.writeFileSync(path.join(import.meta.dirname, '../resources/lib/earth.js'), `/* Coasts, lakes, rivers and places of the world, packed by scripts/make-atlas.mjs. atlas.js unpacks and draws them. */\nwindow.RM.earth = ${JSON.stringify(parts)}\n`)
console.log('places', places.length, 'file', Math.round(fs.statSync(path.join(import.meta.dirname, '../resources/lib/earth.js')).size / 1024), 'KB')
