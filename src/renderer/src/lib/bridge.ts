import type { Calls, Events, StudioBridge } from '../../../shared/api'
import { toast } from './store'

declare global { interface Window { studio: StudioBridge } }
export const call: StudioBridge['call'] = (name, ...a) => window.studio.call(name, ...a)
export const on = <K extends keyof Events>(name: K, fn: (p: Events[K]) => void) => window.studio.on(name, fn)
/** Ask for something, and tell the person in plain words if it did not work. */
export async function attempt<K extends keyof Calls>(name: K, ...a: Calls[K][0] extends void ? [] : [Calls[K][0]]): Promise<Calls[K][1] | null> {
  try { return await window.studio.call(name, ...a) } catch (e) {
    toast((e as Error).message.replace(/^Error invoking remote method '[^']*': (Error: )?/, ''), 'error')
    return null
  }
}
