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
export const FONT_FILES: Record<string, { file: string; weight: string; stretch?: string }> = {
  'Reel Hand': { file: 'hand.woff2', weight: '300 800' },
  'Reel Serif': { file: 'serif.woff2', weight: '400' },
  'Reel Wide': { file: 'wide.woff2', weight: '100 900', stretch: '62% 125%' },
  'Reel Poster': { file: 'poster.woff2', weight: '400' },
  'Reel Text': { file: 'text.woff2', weight: '200 800' }
}
export const STYLES: VideoStyle[] = [
  {
    id: 'cartoon-world',
    name: 'Cartoon world',
    blurb: 'Outlined cartoon people in small places with real depth. One moving camera per shot, a date in the corner and every spoken word lit up.',
    goodFor: 'True stories told by a voice: history, science, how things came to be',
    technique: 'Built sets, moving camera, spoken captions',
    fonts: [{ family: 'Reel Text', weight: '800' }],
    captionFont: 'Reel Text',
    captionColor: '#ffffff',
    captionY: 0.71,
    captionLook: 'spoken', captionAccent: '#ffd84a', captionSize: 76, captionCaps: true, narrated: true,
    prompt: 'The strangest marathon ever run. St. Louis, 1904. One runner takes a ride in a car. One stops for apples and falls asleep. The winner is kept going with brandy. Tell it year by year and end with the marathon today.'
  },
  {
    id: 'stickman',
    name: 'Stickman',
    blurb: 'Bold stick people on plain white. Quick cuts, big reactions, and colour only on the thing that matters.',
    goodFor: 'Psychology, money, what if questions, jokes with a point',
    technique: 'Marker-thick figures, ready-drawn props, spoken captions',
    fonts: [{ family: 'Reel Text', weight: '800' }],
    captionFont: 'Reel Text',
    captionColor: '#ffffff',
    captionY: 0.74,
    captionLook: 'spoken', captionAccent: '#ffd23f', captionSize: 76, captionCaps: true, narrated: true,
    prompt: 'Why do you replay embarrassing moments at night? Your brain thinks it is protecting you. Everyone else forgot within a day. End on one trick that stops the replay.'
  },
  {
    id: 'ink-line',
    name: 'Ink line',
    blurb: 'Stick figures drawn in one ink on paper, with a single colour that carries the meaning.',
    goodFor: 'Small human stories, life lessons, quiet endings',
    technique: 'Hand-inked figures, one accent colour',
    fonts: [{ family: 'Reel Hand', weight: '500' }],
    captionFont: 'Reel Hand',
    captionColor: '#1d1f1e',
    captionY: 0.2,
    captionLook: 'plain', captionAccent: '#d9532c', captionSize: 58, captionCaps: false, narrated: false,
    prompt: 'A girl gives her umbrella to a stranger at a bus stop. Years later she is caught in the rain, and someone holds an umbrella over her.'
  },
  {
    id: 'pencil-sketch',
    name: 'Pencil sketch',
    blurb: 'Graphite on paper that redraws itself as you watch, with hatching for shade and one coloured pencil.',
    goodFor: 'Memories, letters, small true stories, tender or bittersweet endings',
    technique: 'Wandering pencil lines, hatching, paper grain',
    fonts: [{ family: 'Reel Hand', weight: '700' }, { family: 'Reel Hand', weight: '500' }],
    captionFont: 'Reel Hand',
    captionColor: '#2f2b28',
    captionY: 0.74,
    captionLook: 'spoken', captionAccent: '#c8402f', captionSize: 72, captionCaps: false, narrated: false,
    prompt: 'A grandfather teaches a child to fold a paper boat. Years later the child, now grown, finds the boat in a coat pocket and folds one for their own daughter.'
  },
  {
    id: 'chalkboard',
    name: 'Chalkboard',
    blurb: 'An idea drawn out in chalk, stroke by stroke, until the whole board makes sense.',
    goodFor: 'Explaining one idea: science, habits, money, history in a minute',
    technique: 'Chalk that draws itself, dust, one or two coloured chalks',
    fonts: [{ family: 'Reel Hand', weight: '700' }, { family: 'Reel Hand', weight: '500' }],
    captionFont: 'Reel Hand',
    captionColor: '#fbf7e9',
    captionY: 0.74,
    captionLook: 'spoken', captionAccent: '#ffd76a', captionSize: 72, captionCaps: false, narrated: true,
    prompt: 'Why a penny that doubles every day beats a million today. Draw day one, day ten, day twenty, then day thirty, and let the board run out of room.'
  },
  {
    id: 'silhouette',
    name: 'Silhouette',
    blurb: 'Dark figures against lit air. Light, weather and slow camera moves do the acting.',
    goodFor: 'Mystery, suspense, memory, anything set at night',
    technique: 'Layered SVG depth, canvas weather, parallax camera',
    fonts: [{ family: 'Reel Serif', weight: '400' }],
    captionFont: 'Reel Serif',
    captionColor: '#f6ead2',
    captionY: 0.84,
    captionLook: 'plain', captionAccent: '#ffc98a', captionSize: 58, captionCaps: false, narrated: false,
    prompt: 'The last train pulls into an empty station. One passenger steps off, and the platform clock starts running backwards.'
  },
  {
    id: 'kinetic-type',
    name: 'Kinetic type',
    blurb: 'Words are the actors. They stretch, collide and leave on the beat.',
    goodFor: 'Motivation, a single argument, facts with a punchline',
    technique: 'Variable-width type, beat-timed cuts, flat colour',
    fonts: [{ family: 'Reel Wide', weight: '900' }, { family: 'Reel Wide', weight: '500' }],
    captionFont: 'Reel Wide',
    captionColor: '#ffffff',
    captionY: 0.84,
    captionLook: 'plain', captionAccent: '#ffd84a', captionSize: 58, captionCaps: false, narrated: false,
    prompt: 'Procrastination does not cost you today. It costs you the person you would have been in a year. End on one thing to do right now.'
  }
]
export const styleById = (id: string) => STYLES.find((s) => s.id === id) ?? STYLES[0]
/** Captions the way this look draws them. */
export const captionStyleOf = (id: string, width: number) => { const s = styleById(id); return { look: s.captionLook, color: s.captionColor, accent: s.captionAccent, size: Math.round(s.captionSize * Math.min(1, width / 1080)), y: s.captionY, font: null, weight: null, align: 'center' as const } }
