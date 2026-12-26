/** Lines the way a hand draws them. */
export type Point = readonly [number, number]
/** Numbers that look like chance and are the same every time, so a ring never changes its shape. */
export function chance(seed: string) {
  let a = 7
  for (const c of seed) a = (Math.imul(a, 31) + c.charCodeAt(0)) | 0
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
export function curve(p: Point[]): string {
  if (!p.length) return ''
  const n = (v: number) => v.toFixed(1)
  let d = `M${n(p[0][0])} ${n(p[0][1])}`
  for (let i = 0; i < p.length - 1; i++) { const a = p[i - 1] ?? p[i]; const b = p[i]; const c = p[i + 1]; const e = p[i + 2] ?? c; d += `C${n(b[0] + (c[0] - a[0]) / 6)} ${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (e[0] - b[0]) / 6)} ${n(c[1] - (e[1] - b[1]) / 6)} ${n(c[0])} ${n(c[1])}` }
  return d
}
/** A ring starts early, runs past its start and never closes quite right. */
export function ring(x: number, y: number, w: number, h: number, r: () => number): string {
  const p: Point[] = []
  const start = -2.5 - r() * 0.4
  for (let i = 0; i <= 13; i++) { const q = i / 13; const a = start + q * (Math.PI * 2 + 0.55); const k = 1 + (r() - 0.5) * 0.05 + (q - 0.5) * 0.07; p.push([x + w / 2 + Math.cos(a) * (w / 2) * k, y + h / 2 + Math.sin(a) * (h / 2) * (k + (r() - 0.5) * 0.08)]) }
  return curve(p)
}
export const pairs = (l: number[], w: number, h: number): Point[] => Array.from({ length: Math.floor(l.length / 2) }, (_, i) => [l[i * 2] * w, l[i * 2 + 1] * h] as const)
