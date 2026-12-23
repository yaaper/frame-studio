import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createInterface } from 'node:readline'
import type { ClaudeStatus } from '../shared/api'
import { streamParser, type AgentProvider, type AgentResult, type AgentRun, type AgentTask } from './agent'
import { killTree, resources, run, settings, writeLog } from './env'

const TOOLS = 'Read,Write,Edit,Glob,Grep,Skill'
const SILENCE = 5 * 60000
const NEEDS = ['--restricted', '--output-format', '--plugin-dir', '--tools', '--permission-prompts']

function env() {
  const e = { ...process.env }
  // The studio starts its own session even when it was launched from inside another one.
  delete e.CLAUDECODE
  delete e.CLAUDE_CODE_ENTRYPOINT
  delete e.ELECTRON_RUN_AS_NODE
  return e
}
export function findClaude(): string | null {
  const win = process.platform === 'win32'
  const names = win ? ['claude.exe', 'claude.cmd'] : ['claude']
  const dirs = [...(process.env.PATH ?? '').split(path.delimiter), path.join(os.homedir(), '.local/bin'), path.join(os.homedir(), '.claude/local'), '/usr/local/bin', '/opt/homebrew/bin']
  const list = settings().claudePath ? [settings().claudePath] : dirs.filter(Boolean).flatMap((d) => names.map((n) => path.join(d, n)))
  return list.find((f) => { try { fs.accessSync(f, fs.constants.X_OK); return fs.statSync(f).isFile() } catch { return false } }) ?? null
}
let tested: number | null = null
const base = (patch: Partial<ClaudeStatus>): ClaudeStatus => ({ state: 'error', path: null, version: null, plan: null, detail: '', tested, ...patch })

async function check(): Promise<ClaudeStatus> {
  const bin = findClaude()
  if (!bin) return base({ state: 'missing', detail: 'Claude Code was not found on this computer. Install it, or point to it in Settings.' })
  const [v, help, auth] = await Promise.all([run(bin, ['--version'], { env: env(), timeout: 20000 }), run(bin, ['--help'], { env: env(), timeout: 20000 }), run(bin, ['auth', 'status'], { env: env(), timeout: 20000 })])
  const version = /\d+\.\d+\.\d+/.exec(v.out)?.[0] ?? null
  if (!version) return base({ path: bin, detail: v.err.slice(0, 200) || 'Claude Code did not answer.' })
  const lacking = NEEDS.filter((f) => !help.out.includes(f))
  if (lacking.length) return base({ state: 'outdated', path: bin, version, detail: 'This version of Claude Code is too old for the studio. Update it with “claude update”.' })
  try {
    const a = JSON.parse(auth.out)
    if (!a.loggedIn) return base({ state: 'signed-out', path: bin, version, detail: 'Claude Code is installed but nobody is signed in.' })
    return base({ state: 'ready', path: bin, version, plan: a.subscriptionType ?? a.authMethod ?? null, detail: 'Signed in through Claude Code.' })
  } catch {
    return base({ path: bin, version, detail: 'Could not read the sign-in state from Claude Code.' })
  }
}

function start(task: AgentTask, tools = TOOLS): AgentRun {
  const bin = findClaude()
  if (!bin) return { done: Promise.resolve({ ok: false, text: 'Claude Code was not found.', session: null, reason: 'failed', denied: [] }), cancel() {} }
  const args = [
    '-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages',
    // File tools only, confined to this folder. No shell, no web, no personal settings or servers.
    '--restricted', '--strict-mcp-config', '--tools', tools, '--permission-mode', 'acceptEdits', '--permission-prompts', 'none', '--plugin-dir', resources('plugin')
  ]
  if (settings().model !== 'default') args.push('--model', settings().model)
  if (task.session) args.push('--resume', task.session)
  const c = spawn(bin, args, { cwd: task.cwd, env: env(), detached: process.platform !== 'win32', windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] })
  let cancelled = false
  let session = task.session
  let err = ''
  let limited = false
  // Claude streams something every few seconds, even while thinking. Minutes of silence mean it is stuck.
  let silent = false
  let quiet: NodeJS.Timeout
  const heard = () => { clearTimeout(quiet); quiet = setTimeout(() => { silent = true; killTree(c) }, SILENCE) }
  heard()
  let result: { ok: boolean; text: string; denied: string[] } | null = null
  const parse = streamParser()
  c.stdin.on('error', () => {})
  c.stdin.end(task.prompt)
  c.stderr.on('data', (d) => (err = (err + d).slice(-4000)))
  createInterface({ input: c.stdout }).on('line', (line) => {
    heard()
    if (!line.includes('"stream_event"')) task.onRaw?.(line)
    for (const e of parse(line)) {
      if (e.kind === 'session') session = e.id
      if (e.kind === 'limit') limited = true
      if (e.kind === 'result') result = e
      if (!cancelled) task.onEvent(e)
    }
  })
  const done = new Promise<AgentResult>((resolve) => {
    c.on('error', (e) => resolve({ ok: false, text: e.message, session, reason: 'failed', denied: [] }))
    c.on('close', (code) => {
      clearTimeout(quiet)
      const text = silent ? 'It went silent for five minutes. Continue to pick up where it left off.' : result?.text || err.trim()
      const reason: AgentResult['reason'] = cancelled ? 'cancelled'
        : result?.ok ? 'done'
          : /no conversation found/i.test(text + err) ? 'lost-session'
            : limited || /usage limit|limit reached|rate limit/i.test(text) ? 'limit'
              : /not logged in|please run \/login|authentication|invalid api key|oauth/i.test(text) ? 'signed-out' : 'failed'
      writeLog(`Claude ended: ${reason} (exit ${code})${reason === 'failed' ? ` ${text.slice(0, 300)}` : ''}`)
      resolve({ ok: reason === 'done', text, session, reason, denied: result?.denied ?? [] })
    })
  })
  return { done, cancel() { cancelled = true; killTree(c) } }
}

export const claude: AgentProvider = {
  id: 'claude-code',
  check,
  async test() {
    const s = await check()
    if (s.state !== 'ready') return s
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-test-'))
    const r = await start({ cwd: dir, prompt: 'Write a file named ready.txt containing the single word ready. Then stop.', session: null, onEvent: () => {} }).done
    const ok = r.ok && fs.existsSync(path.join(dir, 'ready.txt'))
    fs.rmSync(dir, { recursive: true, force: true })
    if (ok) tested = Date.now()
    return ok ? { ...s, tested, detail: 'Claude completed a small test task.' } : { ...s, state: r.reason === 'signed-out' ? 'signed-out' : 'error', detail: r.text.slice(0, 240) || 'The test task did not finish.' }
  },
  /** Starts Claude Code's own sign-in. The studio never sees the credentials. */
  async login() {
    const bin = findClaude()
    if (!bin) return { started: false, url: null, detail: 'Claude Code was not found.' }
    const c = spawn(bin, ['auth', 'login'], { env: env(), stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
    let text = ''
    c.stdout.on('data', (d) => (text += d))
    c.stderr.on('data', (d) => (text += d))
    setTimeout(() => c.exitCode === null && c.kill(), 10 * 60000).unref()
    await new Promise((r) => setTimeout(r, 2500))
    const url = /https:\/\/\S+/.exec(text)?.[0] ?? null
    return { started: c.exitCode === null || c.exitCode === 0, url, detail: url ? 'Finish signing in in your browser, then check again.' : 'Claude Code opened its sign-in page. Finish there, then check again.' }
  },
  run: (t) => start(t)
}
