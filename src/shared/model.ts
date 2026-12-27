import { z } from 'zod'

export const SCENE_ID = /^scene-\d{3}$/
export const ELEMENT_ID = /^[a-z0-9][a-z0-9-]{0,40}$/
/** Project-relative path with no traversal, no absolute paths and no odd characters. */
export const RelPath = z.string().min(1).max(240).regex(/^(?!\/)(?!.*(^|\/)\.\.?(\/|$))[\w\-./ ()]+$/, 'Not a path inside the project')
const num = (min: number, max: number) => z.number().finite().min(min).max(max)
const Color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a six-digit hex colour')

/** Files written by the AI are read generously: long text is shortened and odd numbers are pulled into range. */
const words = (max: number) => z.union([z.string(), z.array(z.string()).transform((a) => a.join('. '))]).transform((s) => s.slice(0, max))
const near = (min: number, max: number) => z.number().finite().transform((n) => Math.min(max, Math.max(min, n)))

export const PROPS = ['position', 'scale', 'rotation', 'opacity', 'visibility', 'color', 'stroke', 'text', 'font', 'fontSize', 'filter', 'entrance'] as const
export type Prop = (typeof PROPS)[number]
export const ENTRANCES = ['fade', 'rise', 'pop', 'wipe'] as const
export const EASES = ['smooth', 'soft', 'even', 'spring'] as const
export const ALIGNS = ['left', 'center', 'right'] as const

export const Override = z
  .object({
    x: num(-4000, 4000), y: num(-4000, 4000), scale: num(0.05, 10), rotation: num(-720, 720), opacity: num(0, 1),
    hidden: z.boolean(), color: Color, stroke: Color, text: z.string().max(400), font: z.string().max(60), fontSize: num(6, 900), weight: num(100, 900),
    brightness: num(0, 3), contrast: num(0, 3), saturation: num(0, 3), tint: Color, tintAmount: num(0, 1),
    /** enterFrom is where the entrance starts: pixels below for rise, size for pop, opacity for fade. */
    enter: z.enum(ENTRANCES), enterAt: num(0, 600), enterDur: num(0.05, 10), enterEase: z.enum(EASES), enterFrom: num(-3000, 3000)
  })
  .partial()
export type Override = z.infer<typeof Override>

export const ElementMeta = z.object({
  id: z.string().regex(ELEMENT_ID),
  name: z.string().min(1).max(60),
  type: z.enum(['text', 'figure', 'shape', 'group', 'background']),
  props: z.array(z.enum(PROPS)).optional()
})
export type ElementMeta = z.infer<typeof ElementMeta>
export const defaultProps = (type: ElementMeta['type']): Prop[] =>
  type === 'text'
    ? ['position', 'scale', 'rotation', 'opacity', 'visibility', 'color', 'stroke', 'text', 'font', 'fontSize', 'filter', 'entrance']
    : type === 'group'
      ? ['position', 'scale', 'rotation', 'opacity', 'visibility', 'filter', 'entrance']
      : type === 'background'
        ? ['opacity', 'visibility', 'color', 'filter']
        : ['position', 'scale', 'rotation', 'opacity', 'visibility', 'color', 'stroke', 'filter', 'entrance']

export const TRANSITIONS = ['cut', 'crossfade', 'dip', 'blur', 'wipe-left', 'wipe-up', 'iris', 'push'] as const
export const Transition = z.object({ type: z.enum(TRANSITIONS), duration: num(0.1, 2) })
export type Transition = z.infer<typeof Transition>

export const AUDIO_KINDS = ['narration', 'music', 'sfx'] as const
export type AudioKind = (typeof AUDIO_KINDS)[number]
export const AudioClip = z.object({
  id: z.string().max(40),
  kind: z.enum(AUDIO_KINDS),
  name: z.string().max(80),
  file: RelPath,
  /** When set, start is measured from that scene, so the clip follows it when scenes move. */
  sceneId: z.string().regex(SCENE_ID).nullable().default(null),
  start: num(0, 3600),
  offset: num(0, 36000).default(0),
  duration: num(0.05, 3600),
  source: num(0, 36000),
  volume: num(0, 2).default(1),
  fadeIn: num(0, 30).default(0),
  fadeOut: num(0, 30).default(0),
  muted: z.boolean().default(false),
  /** The untouched recording, when file is a cleaned, levelled or re-timed copy of it. */
  raw: RelPath.nullable().default(null),
  speed: num(0.5, 2).default(1),
  level: z.boolean().default(false),
  clean: z.boolean().default(false),
  /** How much softer music gets while someone speaks. Left out means not at all. */
  dip: num(0, 1).optional(),
  /** Only for a voice: where it speaks, and when each word begins, in seconds of the file. */
  speech: z.array(z.object({ from: num(0, 36000), to: num(0, 36000) })).max(2000).optional(),
  said: z.array(z.object({ text: z.string().max(80), at: num(0, 36000) })).max(6000).optional(),
  /** How loud the voice is, 25 letters for each second of the file, 0 to z. Mouths follow it. */
  loud: z.string().max(200000).optional()
})
export type AudioClip = z.infer<typeof AudioClip>

export const Caption = z.object({
  id: z.string().max(40),
  text: z.string().max(240),
  sceneId: z.string().regex(SCENE_ID).nullable().default(null),
  start: num(0, 3600),
  duration: num(0.1, 60),
  /** When each word is said, counted from the start of the caption. */
  at: z.array(num(0, 60)).max(240).optional()
})
export type Caption = z.infer<typeof Caption>

/** The most scenes a film can have, also after cutting. */
export const MAX_SCENES = 60
export const SCENE_STATES = ['planned', 'generating', 'ready', 'review', 'failed'] as const
export const Scene = z.object({
  id: z.string().regex(SCENE_ID),
  name: z.string().max(80),
  description: z.string().max(1200),
  purpose: z.string().max(400).default(''),
  camera: z.string().max(400).default(''),
  /** Slot on the timeline, in seconds. */
  duration: num(0.5, 120),
  /** Length the scene was animated for. A different slot either stretches it or holds the last frame. */
  authored: num(0.5, 120),
  fit: z.enum(['stretch', 'hold']).default('stretch'),
  transition: Transition.default({ type: 'cut', duration: 0.4 }),
  state: z.enum(SCENE_STATES).default('planned'),
  problems: z.array(z.string()).default([]),
  /** Revision of the scene files. 0 means nothing has been drawn yet. */
  rev: z.number().int().min(0).default(0),
  elements: z.array(ElementMeta).default([]),
  /** What can be heard in the scene, and when, in the time it was animated for. */
  hits: z.array(z.object({ text: z.string().max(80), at: num(0, 600) })).max(80).optional(),
  /** What has to be right at which moment. The review looks at exactly these. */
  sights: z.array(z.object({ text: z.string().max(120), at: num(0, 600) })).max(12).optional(),
  /** How the scene was planned: its one picture, how it takes over from the last scene, and what happens in it. */
  plan: z.object({ picture: z.string().max(400).default(''), starts: z.string().max(400).default(''), ends: z.string().max(400).default(''), beats: z.array(z.object({ text: z.string().max(240), at: num(0, 600) })).max(12).default([]), words: z.string().max(1200).optional() }).optional(),
  /** The stretch of the drawing that is shown, in the time it was animated for. Left out, all of it. */
  show: z.object({ from: num(0, 120), to: num(0, 120) }).optional(),
  /** The words the drawing went by when it was cut, in its own time. A cut must not change the picture. */
  heard: z.array(z.object({ text: z.string().max(80), at: num(0, 600) })).max(2000).optional(),
  /** What was taken off its front, so it can be given back: how many seconds, and the sounds and captions as they were, counted from the old front. */
  front: z.object({ by: num(0, 600), audio: z.array(AudioClip).max(300).default([]), captions: z.array(Caption).max(400).default([]) }).optional(),
  /** The scene this one was cut from. Sounds made for a moment of that scene are found here too. */
  of: z.string().regex(SCENE_ID).optional(),
  overrides: z.record(z.string(), Override).default({}),
  /** Your own name for a part of the scene, and whether it is locked. Neither changes the picture. */
  marks: z.record(z.string(), z.object({ name: z.string().min(1).max(60), locked: z.boolean() }).partial()).default({})
})
export type Scene = z.infer<typeof Scene>

export const Layer = z.object({
  id: z.string().max(40),
  kind: z.enum(['text', 'image']),
  name: z.string().max(80),
  text: z.string().max(400).default(''),
  file: RelPath.nullable().default(null),
  start: num(0, 3600),
  duration: num(0.1, 3600),
  x: num(-4000, 4000), y: num(-4000, 4000),
  width: num(10, 4000).default(800),
  fontSize: num(6, 600).default(96),
  font: z.string().max(60).default('Reel Wide'),
  color: Color.default('#ffffff'),
  rotation: num(-720, 720).default(0),
  opacity: num(0, 1).default(1),
  enter: z.enum(['none', ...ENTRANCES]).default('fade'),
  weight: num(100, 900).default(700),
  align: z.enum(ALIGNS).default('center'),
  stroke: Color.nullable().default(null),
  strokeWidth: num(0, 60).default(8),
  background: Color.nullable().default(null),
  hidden: z.boolean().default(false),
  locked: z.boolean().default(false)
})
export type Layer = z.infer<typeof Layer>

export const CAPTION_LOOKS = ['plain', 'strip', 'words', 'spoken', 'paper'] as const
export const CaptionStyle = z.object({
  look: z.enum(CAPTION_LOOKS).default('plain'),
  size: num(24, 140).default(58),
  y: num(0.1, 0.95).default(0.68),
  color: Color.default('#ffffff'),
  /** The word being said, in the spoken look. */
  accent: Color.default('#ffd84a'),
  /** Null follows the look of the film. */
  font: z.string().max(60).nullable().default(null),
  weight: num(100, 900).nullable().default(null),
  align: z.enum(ALIGNS).default('center'),
  /** Capitals or not. Left out, the look decides. */
  caps: z.boolean().optional()
})
export type CaptionStyle = z.infer<typeof CaptionStyle>

export const FORMATS = ['emotional', 'motivational', 'educational', 'comedy', 'horror', 'mystery', 'historical', 'fiction', 'life lesson'] as const
export const ASPECTS = { '9:16': [1080, 1920], '4:5': [1080, 1350], '1:1': [1080, 1080], '16:9': [1920, 1080] } as const
export const MIN_SECONDS = 6
export const MAX_SECONDS = 180

export const Brief = z.object({
  story: z.string().min(12, 'Describe what happens in a sentence or two').max(8000),
  title: z.string().max(100).default(''),
  message: z.string().max(400).default(''),
  seconds: num(MIN_SECONDS, MAX_SECONDS).default(30),
  style: z.string().max(40),
  format: z.enum(FORMATS).nullable().default(null),
  aspect: z.enum(['9:16', '4:5', '1:1', '16:9']).default('9:16'),
  narration: z.boolean().default(false),
  captions: z.enum(['auto', 'off', ...CAPTION_LOOKS]).default('auto'),
  language: z.string().max(60).default('English'),
  music: z.string().max(120).default('auto'),
  sfx: z.boolean().default(true),
  pacing: z.enum(['calm', 'balanced', 'quick']).default('balanced'),
  colors: z.string().max(200).default(''),
  /** Have reference pictures made before the scenes are drawn. */
  pictures: z.boolean().optional(),
  /** Show the plan and wait before anything is drawn. Only for an idea: a finished script needs no planning. */
  approve: z.boolean().optional(),
  /** The script was checked and locked by the person. This is what was found and chosen then. */
  locked: z.object({ searches: z.array(z.string().max(80)).max(5), title: z.string().max(100), picture: z.string().max(400), loop: z.string().max(400), facts: z.array(z.string().max(800)).max(20) }).optional()
})
export type Brief = z.infer<typeof Brief>

export const Direction = z
  .object({
    title: words(100),
    logline: words(400),
    format: z.unknown().transform((v) => (typeof v === 'string' ? v.slice(0, 40) : undefined)).optional(),
    tone: words(400).default(''),
    palette: z.record(z.string(), z.string().max(40)).default({}),
    environment: words(1600).default(''),
    motion: words(1600).default(''),
    sound: words(1200).default(''),
    cast: z.record(z.string(), z.record(z.string(), z.unknown())).default({})
  })
  .loose()
export type Direction = z.infer<typeof Direction>

export const Note = z.object({
  id: z.string(), at: z.number(), from: z.enum(['you', 'studio']), text: z.string().max(4000),
  sceneId: z.string().nullable().default(null),
  status: z.enum(['queued', 'working', 'done', 'failed', 'cancelled']).default('done'),
  /** Scenes this request drew again, with the version before and after, so each can be put back. */
  changes: z.array(z.object({ sceneId: z.string(), from: z.number(), to: z.number() })).default([]),
  /** The request that this line answers. */
  to: z.string().optional()
})
export type Note = z.infer<typeof Note>

export const WISH_STATES = ['written', 'waiting', 'working', 'done', 'failed'] as const
/** Something the person wants changed: a mark on the script, a piece of tape on a strip, a pin on the picture. It is kept with the film until it is sent. */
export const Wish = z.object({
  id: z.string().min(1).max(40),
  at: z.number(),
  /** Null means the whole film. */
  sceneId: z.string().regex(SCENE_ID).nullable().default(null),
  /** The moment it is about, in seconds from the start of its scene. */
  t: num(0, 3600).optional(),
  element: z.string().max(60).optional(),
  /** Where in the picture, as shares of its width and height. Without a size it is a point. */
  spot: z.object({ x: num(0, 1), y: num(0, 1), w: num(0, 1).default(0), h: num(0, 1).default(0) }).optional(),
  /** The line a pencil drew around it: x and y by turns, as shares of the picture. */
  ink: z.array(num(-1, 2)).max(240).optional(),
  /** The spoken words it is about, counted from the first one of the scene, and how they read. act means words of the description. */
  words: z.object({ from: z.number().int().min(0).max(6000), to: z.number().int().min(0).max(6000), text: z.string().max(400), act: z.boolean().optional() }).optional(),
  text: z.string().max(1000).default(''),
  files: z.array(RelPath).max(6).optional(),
  state: z.enum(WISH_STATES).default('written'),
  /** What Claude said about it, or why it did not work. */
  reply: z.string().max(600).optional(),
  /** What it changed, with the drawing before and after. */
  changes: z.array(z.object({ sceneId: z.string(), from: z.number(), to: z.number() })).optional(),
  /** The note it was sent as, in the conversation with Claude. */
  note: z.string().max(40).optional()
})
export type Wish = z.infer<typeof Wish>

/** Something Claude has to know before it can go on. */
export const Question = z.object({ text: words(400).pipe(z.string().min(3)), options: z.array(words(90)).max(4).default([]) })
export type Question = z.infer<typeof Question>
export const HIDEABLE = ['visual', 'text'] as const

/** The words and the cover a film is posted with. A cover is one of the twelve small frames of a scene. */
export const Publish = z.object({
  title: z.string().max(100).default(''),
  description: z.string().max(2000).default(''),
  tags: z.array(z.string().max(40).regex(/^[^\s#,]+$/)).max(5).default([]),
  question: z.string().max(200).default(''),
  cover: z.object({ sceneId: z.string().regex(SCENE_ID), frame: z.number().int().min(0).max(11) }).nullable().optional()
})
export type Publish = z.infer<typeof Publish>
/** A picture Claude looks at while it draws. It is never part of the film. drawing is the same subject as shapes. */
export const Reference = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,30}$/),
  kind: z.enum(['person', 'place', 'thing', 'moment']),
  name: z.string().max(60),
  prompt: z.string().max(2000),
  scenes: z.array(z.string().regex(SCENE_ID)).max(30).default([]),
  file: RelPath,
  drawing: RelPath.optional()
})
export type Reference = z.infer<typeof Reference>
/** A scene that was set aside. It is kept with its sounds and captions, and not played. */
export const Aside = z.object({ scene: Scene, home: z.number().int().min(0).max(100), audio: z.array(AudioClip).max(300).default([]), captions: z.array(Caption).max(400).default([]) })
export type Aside = z.infer<typeof Aside>
/** A chapter begins with this scene and goes on until the next one begins. A film without any is one chapter. */
export const Chapter = z.object({ name: z.string().max(80), scene: z.string().regex(SCENE_ID) })
export type Chapter = z.infer<typeof Chapter>
export const GEN_STAGES = ['idle', 'story', 'plan', 'scenes', 'review', 'edit', 'done', 'failed', 'cancelled'] as const
export const Project = z.object({
  schema: z.literal(1),
  id: z.string().regex(/^[a-z0-9-]{4,64}$/),
  name: z.string().min(1).max(100),
  brief: Brief,
  direction: Direction.nullable().default(null),
  width: z.number().int().min(240).max(3840),
  height: z.number().int().min(240).max(3840),
  fps: z.union([z.literal(24), z.literal(25), z.literal(30), z.literal(50), z.literal(60)]).default(30),
  scenes: z.array(Scene).max(MAX_SCENES),
  audio: z.array(AudioClip).max(300).default([]),
  captions: z.array(Caption).max(400).default([]),
  captionStyle: CaptionStyle.default({ look: 'plain', size: 58, y: 0.68, color: '#ffffff', accent: '#ffd84a', font: null, weight: null, align: 'center' }),
  layers: z.array(Layer).max(100).default([]),
  mutedTracks: z.array(z.enum(AUDIO_KINDS)).default([]),
  hiddenTracks: z.array(z.enum(HIDEABLE)).default([]),
  normalize: z.boolean().default(true),
  notes: z.array(Note).default([]),
  gen: z
    .object({
      stage: z.enum(GEN_STAGES), session: z.string().nullable(), error: z.string().nullable(),
      ask: Question.extend({ noteId: z.string(), sceneId: z.string().nullable(), element: z.string().nullable() }).nullable().default(null)
    })
    .default({ stage: 'idle', session: null, error: null, ask: null }),
  publish: Publish.nullable().optional(),
  pictures: z.array(Reference).max(12).optional(),
  /** Drawings that scenes share: a thing, a room or a person, kept once for the film. */
  parts: z.array(z.object({ id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,30}$/), file: RelPath })).max(24).optional(),
  /** What the person wants changed, sent or not. Undo leaves it alone. */
  wishes: z.array(Wish).max(300).optional(),
  bin: z.array(Aside).max(60).optional(),
  chapters: z.array(Chapter).max(60).optional(),
  createdAt: z.number(),
  updatedAt: z.number(),
  version: z.number().int().default(1)
})
export type Project = z.infer<typeof Project>

/** What Claude writes for the storyboard stage. */
export const StoryboardFile = z.object({
  title: words(100).optional(),
  music: z.object({ track: z.string().max(60), volume: near(0, 1).default(0.5) }).nullable().optional(),
  scenes: z
    .array(
      z.object({
        id: z.string().regex(SCENE_ID),
        name: words(80).pipe(z.string().min(1)),
        description: words(1200).pipe(z.string().min(1)),
        purpose: words(400).default(''),
        duration: num(0.5, 60),
        camera: words(400).default(''),
        sound: z.array(z.object({ sound: z.string().max(60), at: near(0, 60), volume: near(0, 1.5).default(0.8), duration: near(0.05, 60).optional() })).default([]),
        captions: z.array(z.object({ text: words(240).pipe(z.string().min(1)), at: near(0, 60), duration: near(0.2, 30) })).default([]),
        narration: words(1200).default(''),
        transition: z.object({ type: z.enum(TRANSITIONS), duration: near(0.1, 2).default(0.4) }).default({ type: 'cut', duration: 0.4 }),
        picture: words(400).optional(),
        starts: words(400).optional(),
        ends: words(400).optional(),
        beats: z.array(z.object({ text: words(240).pipe(z.string().min(1)), at: near(0, 60) })).max(12).optional()
      })
    )
    .min(1)
    .max(MAX_SCENES)
})
export type StoryboardFile = z.infer<typeof StoryboardFile>

/** What Claude writes next to every scene. */
export const SceneFile = z.object({ id: z.string().regex(SCENE_ID), duration: num(0.5, 120), elements: z.array(ElementMeta).max(40).default([]) })
