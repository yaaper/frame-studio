// Starts the built app, or the live-reloading one with "dev".
// First makes sure the operating system can lock scenes in, because films are code that Claude wrote.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const root = path.join(import.meta.dirname, '..')
const helper = path.join(root, 'node_modules/electron/dist/chrome-sandbox')
if (process.platform === 'linux') {
  const read = (f) => { try { return fs.readFileSync(f, 'utf8').trim() } catch { return '' } }
  const locked = read('/proc/sys/kernel/apparmor_restrict_unprivileged_userns') === '1' || read('/proc/sys/kernel/unprivileged_userns_clone') === '0'
  const s = fs.existsSync(helper) ? fs.statSync(helper) : null
  if (locked && !(s?.uid === 0 && s.mode & 0o4000)) {
    console.error(`This system only lets the app lock scenes in after one setup step. Run it once, then start again:\n\n  sudo chown root:root "${helper}" && sudo chmod 4755 "${helper}"\n\nThe installed .deb package does not need this.`)
    process.exit(1)
  }
}
const dev = process.argv[2] === 'dev'
if (!dev && !fs.existsSync(path.join(root, 'out/main/index.js'))) { console.error('Build it first: npm run build'); process.exit(1) }
const r = spawnSync(process.execPath, [path.join(root, 'node_modules/electron-vite/bin/electron-vite.js'), dev ? 'dev' : 'preview', ...(dev ? [] : ['--skipBuild'])], { cwd: root, stdio: 'inherit' })
process.exit(r.status ?? 1)
