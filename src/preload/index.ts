import { contextBridge, ipcRenderer } from 'electron'
import { CALLS, EVENTS, type StudioBridge } from '../shared/api'

const calls = new Set<string>(CALLS)
const events = new Set<string>(EVENTS)

const bridge: StudioBridge = {
  async call(name, ...args) {
    if (!calls.has(name)) throw new Error('Unknown request')
    const r = await ipcRenderer.invoke('studio', name, args[0])
    if (!r.ok) throw new Error(r.error)
    return r.value
  },
  on(name, fn) {
    if (!events.has(name)) throw new Error('Unknown event')
    const h = (_: unknown, ...a: unknown[]) => { if (a[0] === name) fn(a[1] as never) }
    ipcRenderer.on('studio-event', h)
    return () => ipcRenderer.removeListener('studio-event', h)
  }
}
contextBridge.exposeInMainWorld('studio', bridge)
