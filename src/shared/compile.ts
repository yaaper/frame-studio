import type { Project, Scene } from './model.ts'
import { FONT_FILES, styleById } from './styles.ts'
import { absStart, sceneStart, totalDuration } from './timing.ts'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const json = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, ' ')
const n = (v: number) => +v.toFixed(4)

/** No network, no plugins, nothing outside the project folder. Holds in preview and in export. */
export const SCENE_CSP =
  "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self'; connect-src 'self'; form-action 'none'; base-uri 'none'"

export const fontFaces = (prefix: string) =>
  Object.entries(FONT_FILES)
    .map(([family, f]) => `@font-face{font-family:"${family}";src:url("${prefix}${f.file}");font-weight:${f.weight};${f.stretch ? `font-stretch:${f.stretch};` : ''}font-display:block}`)
    .join('\n')

const sceneText = (s: Scene) => Object.fromEntries(Object.entries(s.overrides).filter(([, o]) => o.text != null).map(([k, o]) => [k, o.text]))

/** Split a scene file into artwork and script. */
export function splitScene(html: string): { art: string; script: string } {
  const scripts: string[] = []
  const art = html.replace(/<script\b[^>]*>([\s\S]*?)<\/script>/gi, (_, body: string) => (scripts.push(body), ''))
  return { art: art.trim(), script: scripts.join('\n;\n') }
}

/** One page holds the whole film. `?solo=scene-002` plays one scene, `?export` turns on frame marks. */
export function compile(p: Project, sources: Record<string, string>, quality = 1): string {
  const style = styleById(p.brief.style)
  const { width: W, height: H } = p
  const drawn = p.scenes.filter((s) => s.rev > 0 && sources[s.id])
  const total = Math.max(0.5, totalDuration(p))
  const cs = p.captionStyle
  const captionFont = cs.font ?? style.captionFont
  const words = !p.hiddenTracks.includes('text')
  const layers = p.layers.filter((l) => !l.hidden && (l.kind === 'text' ? words : !p.hiddenTracks.includes('visual')) && l.start < total)

  const order = drawn.map((s) => {
    const i = p.scenes.indexOf(s)
    const next = p.scenes[i + 1]
    // The outgoing scene stays up under the incoming one while a transition plays.
    const tail = next && next.rev > 0 && !['cut', 'dip'].includes(next.transition.type) ? Math.min(next.transition.duration, next.duration) : 0
    const enter = i === 0 ? { type: 'cut', duration: 0 } : { type: s.transition.type, duration: Math.min(s.transition.duration, s.duration) }
    return { id: s.id, start: n(sceneStart(p, s.id)), duration: n(s.duration), tail: n(tail), enter }
  })
  const data = {
    width: W, height: H, fps: p.fps, quality, duration: n(total), order,
    cast: p.direction?.cast ?? {},
    fonts: [...style.fonts, { family: captionFont, weight: String(cs.weight ?? (cs.look === 'spoken' ? 800 : 500)) }, ...layers.filter((l) => l.kind === 'text').map((l) => ({ family: l.font, weight: String(l.weight) })), ...drawn.flatMap((s) => Object.values(s.overrides).filter((o) => o.font).map((o) => ({ family: o.font!, weight: String(o.weight ?? 500) })))],
    scenes: Object.fromEntries(drawn.map((s) => [s.id, { duration: s.authored, slot: s.duration, fit: s.fit, overrides: s.overrides, text: sceneText(s) }])),
    layers: layers.map((l) => ({ ...l, duration: Math.min(l.duration, total - l.start) })),
    captionLook: cs.look, captionAccent: cs.accent, captionColor: cs.color,
    captions: (words ? p.captions : []).map((c) => ({ id: c.id, text: c.text.trim(), start: n(absStart(p, c)), duration: c.duration })).filter((c) => c.text && c.start < total),
    audio: mixList(p)
  }
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(cs.color.slice(i, i + 2), 16))
  const behind = r * 0.3 + g * 0.59 + b * 0.11 > 128 ? '#141615' : '#f5f1e6'
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(p.name)}</title>
<meta http-equiv="Content-Security-Policy" content="${SCENE_CSP}">
<style>
${fontFaces('assets/fonts/')}
html,body{margin:0;background:#000;overflow:hidden}
#stage{position:relative;width:${W}px;height:${H}px;overflow:hidden;background:#000}
.slot,.host{position:absolute;inset:0;overflow:hidden}
.dip{position:absolute;inset:0;background:#000;opacity:0;z-index:150}
.layer{position:absolute;text-align:center;text-wrap:balance}
.caption{position:absolute;inset:0;z-index:300}
.caption p{position:absolute;left:8%;right:8%;top:${n(cs.y * 100)}%;transform:translateY(-50%);margin:0;text-align:center;text-wrap:balance;font:${cs.weight ?? 500} ${n(cs.size)}px/1.24 "${captionFont}",sans-serif;color:${cs.color}}
.caption .plain,.caption .words{text-shadow:0 0 14px ${behind}cc,0 2px 4px ${behind}aa}
.caption .spoken{left:5%;right:5%;font-weight:${cs.weight ?? 800};line-height:1.14;letter-spacing:.012em;word-spacing:.1em;${style.captionCaps ? 'text-transform:uppercase;' : ''}-webkit-text-stroke:${n(cs.size * (style.captionCaps ? 0.2 : 0.16))}px ${behind};paint-order:stroke fill;${style.captionCaps ? `text-shadow:${n(cs.size * 0.05)}px ${n(cs.size * 0.07)}px 0 ${behind}` : ''}}
.caption .strip{width:fit-content;max-width:84%;left:0;right:0;margin:0 auto;padding:.22em .55em .28em;background:${behind};box-sizing:border-box}
${cs.align === 'center' ? '' : `.caption p.${cs.look}{text-align:${cs.align}${cs.look === 'strip' ? `;margin-${cs.align}:8%` : ''}}`}
</style>
<script>window.RM_DATA=${json(data)}</script>
<script src="assets/lib/engine.js"></script>
<script src="assets/lib/kit.js"></script>
<script src="assets/lib/toon.js"></script>
<script src="assets/lib/hand.js"></script>
<script src="assets/lib/world.js"></script>
</head>
<body>
<div id="stage"></div>
${drawn
  .map((s) => {
    const { art, script } = splitScene(sources[s.id])
    return `<template data-art="${s.id}">${art}</template>\n<script>${script}\n//# sourceURL=${s.id}.js\n</script>`
  })
  .join('\n')}
<script src="assets/lib/player.js"></script>
</body>
</html>
`
}

export interface MixClip { file: string; start: number; offset: number; duration: number; volume: number; fadeIn: number; fadeOut: number; kind: string }
/** Audible clips with absolute times, trimmed to the film. Preview and export both use this list. */
export function mixList(p: Project): MixClip[] {
  const total = totalDuration(p)
  return p.audio.flatMap((a) => {
    const start = absStart(p, a)
    if (a.muted || p.mutedTracks.includes(a.kind) || start >= total || a.volume <= 0) return []
    const duration = Math.min(a.duration, total - start, a.source > 0 ? a.source - a.offset : a.duration)
    if (duration <= 0.02) return []
    return [{ file: a.file, kind: a.kind, start: n(start), offset: n(a.offset), duration: n(duration), volume: a.volume, fadeIn: n(Math.min(a.fadeIn, duration / 2)), fadeOut: n(Math.min(a.fadeOut, duration / 2)) }]
  })
}
