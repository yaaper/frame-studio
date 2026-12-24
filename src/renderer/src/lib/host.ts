import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { CALLS, EVENTS, type StudioBridge } from '../../../shared/api'

/** Where the engine serves films, looks and sounds. Windows gives every app address a web form. */
const web = navigator.userAgent.includes('Windows')
export const reel = (host: string, path: string) => (web ? `http://reel.${host}/${path}` : `reel://${host}/${path}`)

const calls = new Set<string>(CALLS)
const events = new Set<string>(EVENTS)
const heard = new Map<string, Set<(what: never) => void>>()
const bridge: StudioBridge = {
  async call(name, ...args) {
    if (!calls.has(name)) throw new Error('Unknown request')
    // The engine says null when it is done and has nothing to tell. In the window, null means that a request failed.
    try { return (await invoke('studio', { name, payload: args[0] ?? null })) ?? undefined } catch (e) { throw new Error(typeof e === 'string' ? e : (e as Error).message) }
  },
  on(name, fn) {
    if (!events.has(name)) throw new Error('Unknown event')
    const all = heard.get(name) ?? new Set()
    heard.set(name, all.add(fn as never))
    return () => void all.delete(fn as never)
  }
}
/** Connects the window to the engine. The page starts once this is done, so no news is missed. */
export async function connect() {
  await listen<{ name: string; what: never }>('studio', (e) => heard.get(e.payload.name)?.forEach((fn) => fn(e.payload.what)))
  Object.defineProperty(window, 'studio', { value: Object.freeze(bridge) })
}

const kept = new Map<string, Promise<string>>()
/** Not every system can play sound straight from the engine's own address, so the file is fetched first. */
export function playable(url: string): Promise<string> {
  let p = kept.get(url)
  if (!p) {
    p = fetch(url).then((r) => (r.ok ? r.blob() : Promise.reject(new Error('That file could not be opened')))).then((b) => URL.createObjectURL(b))
    p.catch(() => kept.delete(url))
    kept.set(url, p)
    // Only the last few stay in memory.
    if (kept.size > 24) { const [old, was] = kept.entries().next().value!; kept.delete(old); void was.then((u) => setTimeout(() => URL.revokeObjectURL(u), 60000), () => {}) }
  }
  return p
}
