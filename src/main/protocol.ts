import { protocol } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'
import { SCENE_CSP } from '../shared/compile'
import { inside, resources, settings, userDir } from './env'

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.flac': 'audio/flac', '.mp4': 'video/mp4'
}
const APP_CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' reel: data:; media-src reel:; font-src 'self' reel:; connect-src 'self'; frame-src reel:; base-uri 'none'; form-action 'none'"

export const registerScheme = () => protocol.registerSchemesAsPrivileged([{ scheme: 'reel', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } }])

/** Only these parts of a project are reachable from a page. Project data, history and logs are not. */
const OPEN = /^(film|film-export|film-check)\.html$|^(audio|assets|previews)\//

function locate(host: string, rel: string): string | null {
  if (host.startsWith('p-')) {
    const id = host.slice(2)
    if (!/^[a-z0-9-]{4,64}$/.test(id) || !OPEN.test(rel)) return null
    // Engine and fonts always come from the app, never from a copy a scene could have changed.
    if (rel.startsWith('assets/lib/')) return inside(resources('lib'), rel.slice(11))
    if (rel.startsWith('assets/fonts/')) return inside(resources('fonts'), rel.slice(13))
    return inside(path.join(settings().projectsDir, id), rel)
  }
  if (host === 'media') {
    const m = /^(styles|sounds|fonts|library)\/(.+)$/.exec(rel)
    if (!m) return null
    return inside(m[1] === 'library' ? userDir('library') : resources(m[1]), m[2])
  }
  if (host === 'app') return inside(path.join(import.meta.dirname, '../renderer'), rel || 'index.html')
  return null
}

export function handleScheme() {
  protocol.handle('reel', (req) => {
    const url = new URL(req.url)
    let rel = ''
    try { rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') } catch { return new Response(null, { status: 400 }) }
    const file = req.method === 'GET' ? locate(url.hostname, rel) : null
    let st: fs.Stats | null = null
    try { st = file ? fs.statSync(file) : null } catch { /* missing */ }
    if (!file || !st?.isFile()) return new Response(null, { status: 404 })
    const headers: Record<string, string> = {
      'content-type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
      'accept-ranges': 'bytes', 'access-control-allow-origin': '*', 'x-content-type-options': 'nosniff', 'cache-control': 'no-cache'
    }
    if (url.hostname.startsWith('p-')) headers['content-security-policy'] = SCENE_CSP
    if (url.hostname === 'app') headers['content-security-policy'] = APP_CSP
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') ?? '')
    let from = 0
    let to = st.size - 1
    if (range && (range[1] || range[2])) {
      if (range[1]) { from = Number(range[1]); if (range[2]) to = Math.min(to, Number(range[2])) } else from = Math.max(0, st.size - Number(range[2]))
      if (from > to) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${st.size}` } })
      headers['content-range'] = `bytes ${from}-${to}/${st.size}`
    }
    headers['content-length'] = String(st.size === 0 ? 0 : to - from + 1)
    const body = st.size === 0 ? null : (Readable.toWeb(fs.createReadStream(file, { start: from, end: to })) as ReadableStream)
    return new Response(body, { status: range ? 206 : 200, headers })
  })
}
