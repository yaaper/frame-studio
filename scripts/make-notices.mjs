// Collects the licence texts of everything that ships inside the app into one file.
import fs from 'node:fs'
import path from 'node:path'
const root = path.join(import.meta.dirname, '..')
const parts = ['# Third-party notices\n\nFrame Studio is original work. The parts below are open source, ship inside it, and ask for their notice to be kept.\nThe desktop runtime adds its own notices next to the program, in `LICENSE.electron.txt` and `LICENSES.chromium.html`.\n']
for (const name of ['react', 'react-dom', 'scheduler', 'zustand', 'zod']) {
  const dir = path.join(root, 'node_modules', name)
  const file = fs.readdirSync(dir).find((f) => /^licen[cs]e/i.test(f))
  parts.push(`## ${name} ${JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version}\n\n\`\`\`\n${fs.readFileSync(path.join(dir, file), 'utf8').trim()}\n\`\`\`\n`)
}
for (const f of fs.readdirSync(path.join(root, 'resources/fonts')).filter((f) => f.endsWith('.LICENSE.txt'))) parts.push(`## Font file \`${f.replace('.LICENSE.txt', '.woff2')}\`\n\n\`\`\`\n${fs.readFileSync(path.join(root, 'resources/fonts', f), 'utf8').trim()}\n\`\`\`\n`)
fs.writeFileSync(path.join(root, 'THIRD-PARTY-NOTICES.md'), parts.join('\n'))
console.log('THIRD-PARTY-NOTICES.md', parts.length - 1, 'notices')
