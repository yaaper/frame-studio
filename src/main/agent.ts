import type { ClaudeStatus } from '../shared/api'

/** What the studio needs from an AI provider. Claude Code is the first one. */
export type AgentEvent =
  | { kind: 'session'; id: string }
  | { kind: 'tool'; phase: 'start' | 'end'; id: string; name: string; path: string | null; ok: boolean }
  | { kind: 'text'; text: string }
  | { kind: 'thinking' }
  | { kind: 'result'; ok: boolean; text: string; denied: string[]; reason: string }
  | { kind: 'limit'; text: string }
export interface AgentTask { cwd: string; prompt: string; session: string | null; onEvent: (e: AgentEvent) => void; onRaw?: (line: string) => void }
export interface AgentResult { ok: boolean; text: string; session: string | null; reason: 'done' | 'cancelled' | 'signed-out' | 'limit' | 'lost-session' | 'failed'; denied: string[] }
export interface AgentRun { done: Promise<AgentResult>; cancel(): void }
export interface AgentProvider {
  id: string
  check(): Promise<ClaudeStatus>
  test(): Promise<ClaudeStatus>
  login(): Promise<{ started: boolean; url: string | null; detail: string }>
  run(task: AgentTask): AgentRun
}

type Json = Record<string, any>
/** Turns the CLI's stream-json lines into the few events the studio cares about. */
export function streamParser() {
  const blocks = new Map<number, { id: string; name: string; json: string; sent: boolean }>()
  const known = new Map<string, { name: string; path: string | null }>()
  const start = (id: string, name: string, path: string | null): AgentEvent[] => {
    if (known.has(id)) return []
    known.set(id, { name, path })
    return [{ kind: 'tool', phase: 'start', id, name, path, ok: true }]
  }
  const pathOf = (input: Json) => (typeof input?.file_path === 'string' ? input.file_path : typeof input?.skill === 'string' ? input.skill : typeof input?.path === 'string' ? input.path : null)
  return (line: string): AgentEvent[] => {
    let m: Json
    try { m = JSON.parse(line) } catch { return [] }
    if (m.type === 'system' && m.subtype === 'init') return [{ kind: 'session', id: m.session_id }]
    if (m.type === 'stream_event') {
      const e = m.event
      if (e?.type === 'message_start') blocks.clear()
      if (e?.type === 'content_block_start') {
        if (e.content_block?.type === 'tool_use') blocks.set(e.index, { id: e.content_block.id, name: e.content_block.name, json: '', sent: false })
        if (e.content_block?.type === 'thinking') return [{ kind: 'thinking' }]
      }
      if (e?.type === 'content_block_delta' && e.delta?.type === 'input_json_delta') {
        const b = blocks.get(e.index)
        if (!b || b.sent) return []
        b.json += e.delta.partial_json
        // The path arrives long before the file body, so the scene can show as "being drawn" at once.
        const p = /"file_path"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(b.json)
        if (p) { b.sent = true; return start(b.id, b.name, JSON.parse(`"${p[1]}"`)) }
      }
      return []
    }
    if (m.type === 'assistant') return (m.message?.content ?? []).flatMap((c: Json): AgentEvent[] => (c.type === 'tool_use' ? start(c.id, c.name, pathOf(c.input)) : c.type === 'text' && c.text?.trim() ? [{ kind: 'text', text: c.text }] : []))
    if (m.type === 'user' && Array.isArray(m.message?.content))
      return m.message.content.flatMap((c: Json): AgentEvent[] => (c.type === 'tool_result' ? [{ kind: 'tool', phase: 'end', id: c.tool_use_id, name: known.get(c.tool_use_id)?.name ?? '', path: known.get(c.tool_use_id)?.path ?? null, ok: !c.is_error }] : []))
    if (m.type === 'rate_limit_event' && m.rate_limit_info?.status === 'rejected') return [{ kind: 'limit', text: 'Your Claude plan has reached its usage limit for now.' }]
    if (m.type === 'result') return [{ kind: 'result', ok: m.subtype === 'success' && !m.is_error, text: String(m.result ?? m.errors?.join?.('\n') ?? ''), reason: String(m.subtype), denied: (m.permission_denials ?? []).map((d: Json) => `${d.tool_name} ${pathOf(d.tool_input) ?? ''}`.trim()) }]
    return []
  }
}
