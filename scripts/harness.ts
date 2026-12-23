// Shared by the build scripts and tests: turns a scene file into a small standalone project folder.
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { compile } from '../src/shared/compile.ts'
import { Project } from '../src/shared/model.ts'

export const ROOT = path.resolve(import.meta.dirname, '..')
const MIME: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.jpg': 'image/jpeg', '.png': 'image/png' }

export function installLib(dir: string) {
  fs.mkdirSync(path.join(dir, 'assets/lib'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'assets/fonts'), { recursive: true })
  for (const f of fs.readdirSync(path.join(ROOT, 'resources/lib'))) fs.copyFileSync(path.join(ROOT, 'resources/lib', f), path.join(dir, 'assets/lib', f))
  for (const f of fs.readdirSync(path.join(ROOT, 'resources/fonts'))) if (f.endsWith('.woff2')) fs.copyFileSync(path.join(ROOT, 'resources/fonts', f), path.join(dir, 'assets/fonts', f))
}
export function styleProject(styleId: string, seconds: number): Project {
  const src = path.join(ROOT, 'resources/styles', styleId)
  return Project.parse({
    schema: 1, id: `style-${styleId}`, name: styleId, brief: { story: 'Style example scene', style: styleId },
    direction: { title: styleId, logline: 'x', cast: JSON.parse(fs.readFileSync(path.join(src, 'cast.json'), 'utf8')) },
    width: 1080, height: 1920, createdAt: 0, updatedAt: 0,
    scenes: [{ id: 'scene-001', name: 'Example', description: 'x', duration: seconds, authored: seconds, rev: 1, state: 'ready' }]
  })
}
export function writeStyle(dir: string, styleId: string, seconds: number) {
  installLib(dir)
  const html = fs.readFileSync(path.join(ROOT, 'resources/styles', styleId, 'scene.html'), 'utf8')
  fs.writeFileSync(path.join(dir, 'film.html'), compile(styleProject(styleId, seconds), { 'scene-001': html }))
}
export function serve(dir: string) {
  const srv = http.createServer((q, r) => {
    const f = path.join(dir, decodeURIComponent((q.url ?? '/').split('?')[0]))
    if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end() }
    r.writeHead(200, { 'content-type': MIME[path.extname(f)] ?? 'application/octet-stream' })
    r.end(fs.readFileSync(f))
  })
  return new Promise<{ url: string; close: () => void }>((res) => srv.listen(0, () => res({ url: `http://localhost:${(srv.address() as { port: number }).port}`, close: () => srv.close() })))
}
