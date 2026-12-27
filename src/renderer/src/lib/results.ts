const TIMES: Record<string, number> = { k: 1e3, m: 1e6, l: 1e5, lakh: 1e5, cr: 1e7, crore: 1e7 }
/** Numbers the way statistics pages write them: “1,234”, “1,23,456”, “1.2K”, “1.2 lakh”. Null for an empty field, undefined for something that is no number. */
export function readCount(s: string): number | null | undefined {
  const t = s.replace(/\s/g, '').toLowerCase()
  if (!t) return null
  // Before a K a comma or a point is a decimal sign. Without one it only sorts the digits into groups.
  const short = /^(\d+(?:[.,]\d{1,2})?)(k|m|lakh|l|crore|cr)$/.exec(t)
  if (short) return Math.round(Number(short[1].replace(',', '.')) * TIMES[short[2]])
  return /^\d{1,12}$|^\d{1,3}([.,]\d{3})+$|^\d{1,2}(,\d{2})*,\d{3}$/.test(t) ? Number(t.replace(/[.,]/g, '')) : undefined
}
/** A share of the viewers: “71.5%”, “71,5”, “71”. */
export function readShare(s: string, most: number): number | null | undefined {
  const t = s.replace(/[\s%]/g, '').replace(',', '.')
  if (!t) return null
  const n = /^\d+(\.\d+)?$/.test(t) ? Math.round(Number(t) * 10) / 10 : NaN
  return n <= most ? n : undefined
}
