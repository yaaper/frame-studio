import { create } from 'zustand'

/** The panels of the Studio. Their sizes are shares of the window, so they keep their proportions on any screen. */
export type Side = 'left' | 'right' | 'tall'
export const LIMIT: Record<Side, [number, number, number]> = { left: [0.16, 0.21, 0.34], right: [0.17, 0.22, 0.34], tall: [0.24, 0.4, 0.62] }
interface Sizes { left: number; right: number; tall: number; shut: Side[] }
const usual: Sizes = { left: LIMIT.left[1], right: LIMIT.right[1], tall: LIMIT.tall[1], shut: [] }
const saved = (): Sizes => { try { return { ...usual, ...JSON.parse(localStorage.getItem('panels') ?? '{}') } } catch { return usual } }
export const usePanels = create<Sizes>(saved)
export const keepPanels = (patch: Partial<Sizes>) => { usePanels.setState(patch); const { left, right, tall, shut } = usePanels.getState(); localStorage.setItem('panels', JSON.stringify({ left, right, tall, shut })) }
export const flipPanel = (k: Side) => { const { shut } = usePanels.getState(); keepPanels({ shut: shut.includes(k) ? shut.filter((x) => x !== k) : [...shut, k] }) }
export const openPanel = (k: Side) => { if (usePanels.getState().shut.includes(k)) flipPanel(k) }
