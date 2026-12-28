// Collects the licence texts of everything that ships inside the app into one file.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
const root = path.join(import.meta.dirname, '..')
const parts = ['# Third-party notices\n\nFrame Studio is original work. The parts below are open source, ship inside it, and ask for their notice to be kept.\nThe page engine is part of the system and is not shipped with the app.\n']
for (const name of ['react', 'react-dom', 'scheduler', 'zustand', 'zod']) {
  const dir = path.join(root, 'node_modules', name)
  const file = fs.readdirSync(dir).find((f) => /^licen[cs]e/i.test(f))
  parts.push(`## ${name} ${JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version}\n\n\`\`\`\n${fs.readFileSync(path.join(dir, file), 'utf8').trim()}\n\`\`\`\n`)
}
for (const f of fs.readdirSync(path.join(root, 'resources/fonts')).filter((f) => f.endsWith('.LICENSE.txt'))) parts.push(`## Font file \`${f.replace('.LICENSE.txt', '.woff2')}\`\n\n\`\`\`\n${fs.readFileSync(path.join(root, 'resources/fonts', f), 'utf8').trim()}\n\`\`\`\n`)
parts.push(`## Recorded sounds in \`resources/takes\`\n\n\`\`\`\n${fs.readFileSync(path.join(root, 'resources/takes/SOURCES.txt'), 'utf8').trim()}\n\`\`\`\n`)
parts.push(`## Instruments in \`resources/band/band.sf2\`\n\n\`\`\`\n${fs.readFileSync(path.join(root, 'resources/band/LICENSE.txt'), 'utf8').trim()}\n\`\`\`\n`)
parts.push(`## Map data in \`resources/lib/earth.js\`\n\n\`\`\`\n${fs.readFileSync(path.join(root, 'resources/lib/earth.SOURCES.txt'), 'utf8').trim()}\n\`\`\`\n`)
// The engine is one program with its libraries built in. Libraries with the same text share it.
const meta = JSON.parse(execFileSync('cargo', ['metadata', '--format-version', '1', '--filter-platform', 'x86_64-unknown-linux-gnu', '--manifest-path', path.join(root, 'engine/Cargo.toml')], { encoding: 'utf8', maxBuffer: 1e9 }))
const used = new Set(execFileSync('cargo', ['tree', '--manifest-path', path.join(root, 'engine/Cargo.toml'), '--target', 'x86_64-unknown-linux-gnu', '-e', 'normal', '--prefix', 'none', '-f', '{p}'], { encoding: 'utf8' }).split('\n').map((l) => l.split(' ').slice(0, 2).join(' ').replace(' v', ' ')))
const texts = new Map()
const bare = []
for (const p of meta.packages.filter((p) => p.name !== 'reel-maker' && used.has(`${p.name} ${p.version}`)).sort((a, b) => a.name.localeCompare(b.name))) {
  const dir = path.dirname(p.manifest_path)
  const files = fs.readdirSync(dir).filter((f) => /^(licen[cs]e|copying|notice|unlicense)/i.test(f) && fs.statSync(path.join(dir, f)).isFile())
  // Where there is a choice, the MIT text is used.
  const mit = files.filter((f) => /mit/i.test(f))
  const own = (/\bMIT\b/.test(p.license ?? '') && !/ AND /.test(p.license ?? '') && mit.length ? mit : files).map((f) => fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r/g, '').trim())
  if (!own.length) { bare.push(`- ${p.name} ${p.version}: ${p.license}. ${p.repository ?? ''}${p.authors.length ? ` By ${p.authors.map((a) => a.replace(/ *<.*>/, '')).join(', ')}` : ''}`); continue }
  const text = own.join('\n\n')
  texts.set(text, [...(texts.get(text) ?? []), `${p.name} ${p.version}${/MPL/.test(p.license ?? '') ? ` (source: ${p.repository})` : ''}`])
}
for (const [text, names] of [...texts].sort((a, b) => b[1].length - a[1].length)) parts.push(`## ${names.join(', ')}\n\n\`\`\`\n${text}\n\`\`\`\n`)
if (bare.length) parts.push(`## Libraries that name their licence without adding its text\n\n${bare.join('\n')}\n`)
fs.writeFileSync(path.join(root, 'THIRD-PARTY-NOTICES.md'), parts.join('\n'))
console.log('THIRD-PARTY-NOTICES.md', parts.length - 1, 'notices')
