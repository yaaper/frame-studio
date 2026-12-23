import book from './looks.json' with { type: 'json' }

export interface VideoStyle {
  id: string
  name: string
  blurb: string
  goodFor: string
  technique: string
  fonts: { family: string; weight: string }[]
  captionFont: string
  captionColor: string
  /** Height of the caption band, as a share of the frame. Scenes are composed around it. */
  captionY: number
  /** How this look shows words when the person leaves captions to the app. */
  captionLook: 'plain' | 'strip' | 'words' | 'spoken'
  /** Colour of the word being said, in the spoken look. */
  captionAccent: string
  captionSize: number
  /** Captions in capitals. */
  captionCaps: boolean
  /** This look is made to be told by a voice, so narration starts switched on. */
  narrated: boolean
  /** Sample brief shown as a starting point. */
  prompt: string
}
/** The looks and their fonts. The engine reads the same file. */
export const FONT_FILES: Record<string, { file: string; weight: string; stretch?: string }> = book.fonts
export const STYLES = book.looks as VideoStyle[]
export const styleById = (id: string) => STYLES.find((s) => s.id === id) ?? STYLES[0]
/** Captions the way this look draws them. */
export const captionStyleOf = (id: string, width: number) => { const s = styleById(id); return { look: s.captionLook, color: s.captionColor, accent: s.captionAccent, size: Math.round(s.captionSize * Math.min(1, width / 1080)), y: s.captionY, font: null, weight: null, align: 'center' as const } }
