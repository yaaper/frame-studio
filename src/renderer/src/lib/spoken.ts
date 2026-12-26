import { useLayoutEffect, type RefObject } from 'react'
import { usePlayer } from './player'

/**
 * Lights the words of the scene on screen that were said already. The words carry data-at, the second of the film they begin at,
 * and stand inside something with data-scene. Nothing is drawn again for it: only the marks on the words change.
 */
export function useSpoken(ref: RefObject<HTMLElement | null>, deps: unknown[], onWord?: (el: HTMLElement) => void) {
  useLayoutEffect(() => {
    const words = [...(ref.current?.querySelectorAll<HTMLElement>('[data-at]') ?? [])].map((e) => ({ e, at: Number(e.dataset.at), scene: e.closest<HTMLElement>('[data-scene]')?.dataset }))
    const ends = words.map((w) => Number(w.scene?.until ?? Infinity))
    let last = -2
    let lit: HTMLElement[] = []
    const show = () => {
      const t = usePlayer.getState().t + 0.03
      let a = 0
      let b = words.length
      while (a < b) { const m = (a + b) >> 1; if (words[m].at <= t) a = m + 1; else b = m }
      const k = a && t < ends[a - 1] + 0.03 ? a - 1 : -1
      if (k === last) return
      last = k
      const next: HTMLElement[] = []
      if (k >= 0) for (let i = k; i >= 0 && words[i].scene === words[k].scene; i--) next.push(words[i].e)
      const now = new Set(next)
      for (const e of lit) if (!now.has(e)) delete e.dataset.said
      for (const e of next) e.dataset.said = ''
      lit = next
      if (k >= 0) onWord?.(words[k].e)
    }
    show()
    const off = usePlayer.subscribe(show)
    return () => { off(); for (const e of lit) delete e.dataset.said }
  }, deps)
}
