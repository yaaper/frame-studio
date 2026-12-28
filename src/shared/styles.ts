import book from './looks.json' with { type: 'json' }

export interface VideoStyle {
  id: string
  name: string
  /** Looks that are made alike stand together on the Looks page. */
  family: string
  blurb: string
  goodFor: string
  technique: string
  fonts: { family: string; weight: string }[]
  captionFont: string
  captionColor: string
  /** Height of the caption band, as a share of the frame. Scenes are composed around it. */
  captionY: number
  /** How this look shows words when the person leaves captions to the app. */
  captionLook: 'plain' | 'strip' | 'words' | 'spoken' | 'paper'
  /** Colour of the word being said, in the spoken look. */
  captionAccent: string
  captionSize: number
  /** What the captions of new films look like, where that changed. Films made before keep theirs. */
  captionFresh?: { font: string; caps: boolean }
  /** Captions in capitals. */
  captionCaps: boolean
  /** This look is made to be told by a voice, so narration starts switched on. */
  narrated: boolean
  /** Built from sets with real light, so Claude reads the guide to them. */
  light?: boolean
  /** Kept for films that were made in it. New films cannot choose it. */
  retired?: boolean
  /** Sample brief shown as a starting point. */
  prompt: string
}
/** The looks and their fonts. The engine reads the same file. */
export const FONT_FILES: Record<string, { file: string; weight: string; stretch?: string }> = book.fonts
const ALL = book.looks as VideoStyle[]
/** The looks a new film can have. */
export const STYLES = ALL.filter((s) => !s.retired)
export const FAMILIES = [...new Set(STYLES.map((s) => s.family))]
/** Looks for a few words, in any order: "map journey" finds the one that is good for journeys on maps. */
export const findLooks = (words: string, family = '') => { const want = words.toLowerCase().split(/\s+/).filter(Boolean); return STYLES.filter((s) => (!family || s.family === family) && want.every((w) => `${s.name} ${s.family} ${s.blurb} ${s.goodFor} ${s.technique}`.toLowerCase().includes(w))) }
export const styleById = (id: string) => ALL.find((s) => s.id === id) ?? ALL[0]
/** Captions the way this look draws them. */
export const captionStyleOf = (id: string, width: number) => { const s = styleById(id); return { look: s.captionLook, color: s.captionColor, accent: s.captionAccent, size: Math.round(s.captionSize * Math.min(1, width / 1080)), y: s.captionY, font: s.captionFresh?.font ?? null, weight: null, align: 'center' as const, ...(s.captionFresh && { caps: s.captionFresh.caps }) } }
