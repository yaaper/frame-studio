import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
vi.mock('electron', () => ({ app: { isPackaged: false, getAppPath: () => process.cwd(), getPath: () => os.tmpdir() }, BrowserWindow: class {}, protocol: {} }))
import { streamParser } from '../../src/main/agent'
import { staticProblems } from '../../src/main/checks'
import { inside } from '../../src/main/env'
import { mixArgs } from '../../src/main/exporter'
import { plain } from '../../src/shared/words'
import { FONT_FILES, STYLES } from '../../src/shared/styles'

const ok = '<style>.frame{color:red}</style><div class="frame"></div><script>RM.scene("scene-001",(s)=>{ s.rand() })</script>'
describe('scene checks', () => {
  it('has everything each look needs', () => {
    for (const s of STYLES) {
      for (const f of ['scene.html', 'cast.json', 'preview.mp4', 'poster.jpg', 'thumb.jpg']) expect(fs.existsSync(`resources/styles/${s.id}/${f}`), `${s.id}/${f}`).toBe(true)
      const skill = fs.readFileSync(`resources/plugin/skills/style-${s.id}/SKILL.md`, 'utf8')
      expect(skill).toMatch(new RegExp(`^---\\nname: style-${s.id}\\ndescription: .+\\n---\\n`))
      for (const f of [s.captionFont, ...s.fonts.map((x) => x.family)]) expect(FONT_FILES).toHaveProperty([f])
    }
    expect(new Set(STYLES.map((s) => s.id)).size).toBe(STYLES.length)
  })
  it('names only drawings that exist in the guide Claude reads', () => {
    const hand = fs.readFileSync('resources/lib/hand.js', 'utf8')
    const known = [...hand.slice(hand.indexOf('DOODLES = {'), hand.indexOf('function doodle(')).matchAll(/^    ([a-z]+): \[\[/gm)].map((m) => m[1]).sort()
    const told = /Known: (arrow, [^.]+)\./.exec(fs.readFileSync('resources/reference/kit.md', 'utf8'))![1].split(', ').sort()
    expect(told).toEqual(known)
  })
  it('passes every example scene', () => { for (const s of STYLES.map((x) => x.id)) { const h = fs.readFileSync(`resources/styles/${s}/scene.html`, 'utf8'); expect(staticProblems(/RM\.scene\(\s*['"]([^'"]+)/.exec(h)![1], h)).toEqual([]) } })
  it('refuses scenes that reach outside or cannot repeat', () => {
    expect(staticProblems('scene-001', ok)).toEqual([])
    for (const bad of ['fetch("x")', 'new XMLHttpRequest()', 'eval("1")', 'setTimeout(()=>{},1)', 'Math.random()', 'Date.now()', 'new Date()', 'window.parent.x', 'localStorage.a', 'import("x")', 'new WebSocket("ws://a")']) expect(staticProblems('scene-001', ok.replace('s.rand()', bad)), bad).not.toEqual([])
    for (const bad of ['<iframe src="x"></iframe>', '<link rel="stylesheet" href="x">', '<img src="https://a.b/c.png">', '<script src="x.js"></script>']) expect(staticProblems('scene-001', ok + bad), bad).not.toEqual([])
    expect(staticProblems('scene-002', ok)).not.toEqual([])
  })
})
describe('paths', () => {
  it('stays inside, even through links', () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-unit-'))
    fs.mkdirSync(path.join(d, 'in')); fs.writeFileSync(path.join(d, 'secret'), 'x'); fs.symlinkSync(path.join(d, 'secret'), path.join(d, 'in/link')); fs.writeFileSync(path.join(d, 'in/a'), 'x')
    expect(inside(path.join(d, 'in'), 'a')).toBe(path.join(d, 'in/a'))
    for (const bad of ['../secret', '/etc/passwd', 'link', 'x/../../secret']) expect(inside(path.join(d, 'in'), bad), bad).toBeNull()
    fs.rmSync(d, { recursive: true })
  })
})
describe('Claude stream', () => {
  it('names the file being written before its body has arrived, and only once', () => {
    const parse = streamParser()
    const ev = (e: object) => parse(JSON.stringify({ type: 'stream_event', event: e }))
    expect(ev({ type: 'content_block_start', index: 1, content_block: { type: 'tool_use', id: 'a', name: 'Write' } })).toEqual([])
    expect(ev({ type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: '{"file_pa' } })).toEqual([])
    expect(ev({ type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: 'th": "/p/scenes/scene-001/scene.html", "con' } })).toMatchObject([{ kind: 'tool', phase: 'start', path: '/p/scenes/scene-001/scene.html' }])
    expect(parse(JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 'a', name: 'Write', input: { file_path: '/p/scenes/scene-001/scene.html' } }] } }))).toEqual([])
    expect(parse(JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'a', is_error: true }] } }))).toMatchObject([{ phase: 'end', ok: false, name: 'Write' }])
  })
  it('survives junk and reports refused actions', () => {
    const parse = streamParser()
    expect(parse('not json')).toEqual([])
    expect(parse('{"type":"mystery"}')).toEqual([])
    expect(parse(JSON.stringify({ type: 'result', subtype: 'success', result: 'hi', permission_denials: [{ tool_name: 'Read', tool_input: { file_path: '/etc/hostname' } }] }))).toMatchObject([{ kind: 'result', ok: true, denied: ['Read /etc/hostname'] }])
  })
  it('turns closing words into plain sentences', () => expect(plain('## Done\n- **Rain** is `softer`.\n- The end is slower.')).toBe('Done Rain is softer. The end is slower.'))
})
it('builds a mix with offsets, fades and delays', () => {
  const a = mixArgs([{ file: 'audio/a.mp3', kind: 'music', start: 1.5, offset: 2, duration: 4, volume: 0.5, fadeIn: 1, fadeOut: 1 }], '/p', 10, '/o.wav')
  expect(a.slice(3, 9)).toEqual(['-ss', '2', '-t', '4', '-i', '/p/audio/a.mp3'])
  expect(a.join(' ')).toContain('afade=t=out:st=3.0000:d=1')
  expect(a.join(' ')).toContain('adelay=1500:all=1')
  expect(a.join(' ')).toContain('atrim=0:10')
})
