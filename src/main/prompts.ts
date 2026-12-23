import { NAME } from '../shared/brand'
import type { Project, Scene } from '../shared/model'
import { STYLES, styleById } from '../shared/styles'

const quote = (s: string) => `<<<\n${s.trim()}\n>>>`
const pace = { calm: 'Calm. Longer holds, fewer cuts.', balanced: 'Balanced.', quick: 'Quick. Short scenes, tight holds.' }

export function briefText(p: Project) {
  const b = p.brief
  const s = styleById(b.style)
  const voice = s.narrated ? 'Yes, and it leads the film. The voice runs from the first second to the last with only short breaths: 2.2 to 2.5 words for each second of a scene. Write it per scene in `narration`, in short spoken sentences. Each scene shows what is being said at that moment' : 'Yes. Write it per scene in `narration`'
  const captions = b.captions === 'off' ? 'No captions.' : b.narration ? 'The app makes captions from the narration. Leave `captions` empty.' : b.captions === 'auto' ? (b.style === 'kinetic-type' ? 'No captions: the type is the film.' : 'Captions only if the film needs words the picture cannot carry. Zero to four short lines in the whole film.') : 'Write short captions where words help.'
  return `THE BRIEF
What the person wants (their words, follow them):
${quote(b.story)}
${b.message ? `Core message:\n${quote(b.message)}\n` : ''}${b.title ? `Title: ${b.title}\n` : 'Title: suggest one, under six words.\n'}Length: ${b.seconds} seconds. Frame: ${p.width}×${p.height} at ${p.fps} fps.
Look: ${s.name} (style id ${s.id}).
Kind of story: ${b.format ?? 'choose what fits the brief'}.
Language of every word on screen${b.narration ? ' and of the narration' : ''}: ${b.language}.
Pacing: ${pace[b.pacing]}
${b.colors ? `Colour wishes: ${b.colors}\n` : ''}Narration: ${b.narration ? `${voice}.` : 'None. Leave `narration` empty.'}
Captions: ${captions}
Music: ${b.music === 'off' ? 'none, set `music` to null' : b.music === 'auto' ? 'choose the track that fits' : `the person asked for: ${b.music}`}.
Sound effects: ${b.sfx ? 'yes, sparingly' : 'none'}.`
}
const FINISH = 'When everything is written, reply with one or two short plain sentences for the person who asked. Talk about the film, not about files, code or checks, and never say what you could not see or test, or that something still has to be rendered or checked: the app does that. No lists, no headings, no bold.'

export const storyPrompt = (p: Project) => `You are the director and animator inside ${NAME}, a studio that turns a written story into a short animated film. You work only with the files in this folder.

First load these skills with the Skill tool: reel:storytelling, reel:short-form-video, reel:creative-direction, reel:sound-design, reel:style-${p.brief.style}.

${briefText(p)}

THIS STEP: story and storyboard only. Write two files and no scenes.

1. creative-direction.json with title, logline, format, tone, palette (names to hex), cast (id to kit cast fields, see the Figures part of reference/kit.md${p.brief.style === 'kinetic-type' ? '; an empty object is fine for this look' : ''}), environment, motion, sound.

2. storyboard.json:
{
  "title": "…",
  "music": { "track": "<id from reference/sounds.json>", "volume": 0.5 } or null,
  "scenes": [
    {
      "id": "scene-001",
      "name": "Two to four plain words",
      "description": "What we see happen, in one or two sentences anyone can picture",
      "purpose": "What this scene does for the story",
      "duration": 4.5,
      "elements": ["what has to be drawn"],
      "action": "who does what, in order, with rough times",
      "camera": "framing and movement, or still",
      "sound": [{ "sound": "<id>", "at": 0.4, "volume": 0.6 }],
      "captions": [{ "text": "…", "at": 0.5, "duration": 2 }],
      "narration": "",
      "transition": { "type": "cut", "duration": 0.4 }
    }
  ]
}
Ids run scene-001, scene-002 and so on in story order. Durations add up to ${p.brief.seconds}. transition is how the scene arrives: cut, crossfade, dip, blur, wipe-left, wipe-up, iris or push. The first scene is a cut.

${FINISH}`

export const scenesPrompt = (p: Project, todo: Scene[], fresh: boolean) => `${fresh ? `You are the director and animator inside ${NAME}. You work only with the files in this folder. This film is already planned: read creative-direction.json and storyboard.json first, and load reel:style-${p.brief.style}.\n\n${briefText(p)}\n\n` : ''}Now draw the film.

Load the skills reel:scene-contract and reel:motion-design. Read reference/kit.md and reference/example.html.

The app adjusted the lengths so they fit the film exactly. Use these, not the ones you wrote:
${todo.map((s) => `- ${s.id} “${s.name}”: ${s.duration.toFixed(3)} s`).join('\n')}

Make each scene in that order. For each: write scenes/<id>/scene.html, then scenes/<id>/scene.json, then go on. The person watches scenes appear one by one, so finish one before the next.

Frame size is ${p.width}×${p.height}. ${p.captions.length ? `This film has captions. The app draws them across the band from ${Math.round((p.captionStyle.y - 0.06) * 100)}% to ${Math.round((p.captionStyle.y + 0.06) * 100)}% of the height. ${p.captionStyle.look === 'spoken' ? 'They are large and outlined, so legs, ground and furniture may pass behind them. Keep faces, hands that act, key props and lettering out of that band.' : 'Compose every captioned scene so that band holds nothing but background: no faces, bodies, props or lettering.'}` : ''}

Hold yourself to the example's level: a composed first frame, a clear subject, real acting, light or line that belongs to the look, and something happening in the last third of every scene. Do not repeat a composition from one scene to the next.

${FINISH}`

export const reviewPrompt = (p: Project, problems: { id: string; list: string[] }[]) => `The app rendered your film. Load the skill reel:quality-review.

Look at each sheet with Read. Each shows one scene at five moments from left to right:
${p.scenes.filter((s) => s.rev > 0).map((s) => `- review/${s.id}.jpg “${s.name}”`).join('\n')}
${problems.length ? `\nAutomatic checks found:\n${problems.map((x) => `- ${x.id}: ${x.list.join('. ')}`).join('\n')}\n` : ''}
Fix what is really wrong, worst first, at most three scenes unless something is broken. Edit scene files in place. Leave good scenes alone. Keep durations and element ids.

${FINISH}`

export const repairPrompt = (id: string, errors: string[]) => `scenes/${id}/scene.html does not work yet. The app reported:
${errors.slice(0, 6).map((e) => `- ${e.slice(0, 400)}`).join('\n')}

Find the cause and fix that file. Keep the picture, the duration and the element ids. Reply with one short sentence.`

function editContext(p: Project, fresh: boolean) {
  return `${fresh ? `You are the director and animator inside ${NAME}. You work only with the files in this folder. This is a finished film: read creative-direction.json and storyboard.json first. Load reel:scene-contract, reel:motion-design and reel:style-${p.brief.style}, and read reference/kit.md.\n\n` : ''}storyboard.json is up to date with the edits the person made by hand (order, lengths, captions, sounds).`
}
const RULES = `Rules:
- Touch as little as possible. Do not rewrite scenes that are not affected.
- Keep element ids. The person's own adjustments are stored against them.
- Order, lengths, transitions, captions, music, sounds and narration live in storyboard.json. Pictures and motion live in the scene files. If a scene's length changes, its scene.json and motion change too.
- A new scene gets the next free id and its own folder, and is listed in storyboard.json where it belongs.
- Palette or cast changes go in creative-direction.json, then into the scenes that use them.
- If the request cannot be done with these files, change nothing and say so plainly.
- If the request can mean two very different things and a wrong guess would waste the person's time, change nothing and write question.json: { "text": "one short question", "options": ["two to four short answers"] }. Do this rarely. When there is a sensible reading, take it.`
const shown = (files: string[]) => (files.length ? `\nThey attached: ${files.join(', ')}. Read each one first. They are references: do not link to them from a scene.\n` : '')
const labelled = (s: Scene, el: string) => { const e = s.elements.find((x) => x.id === el); return `“${s.marks[el]?.name ?? e?.name ?? el}” (element id ${el}${e ? `, ${e.type}` : ''})` }

export const directScenePrompt = (p: Project, s: Scene, text: string, fresh: boolean, element: string | null = null, files: string[] = []) => `${editContext(p, fresh)}

The person selected ${s.id} “${s.name}” (${s.duration.toFixed(3)} s)${element ? `, and in it ${labelled(s, element)},` : ''} and said:
${quote(text)}
${shown(files)}
${element ? `Change only that element in scenes/${s.id}/scene.html: how it looks, moves or reads. Leave everything else in the scene exactly as it is.` : `Change only this scene: scenes/${s.id}/, and its entry in storyboard.json if needed. Files of other scenes will not be taken in.`}
${Object.values(s.marks).some((m) => m.locked) ? `They have locked these elements, so leave them alone: ${Object.entries(s.marks).filter(([, m]) => m.locked).map(([k]) => k).join(', ')}.\n` : ''}${Object.keys(s.overrides).length ? `They have adjusted these elements by hand: ${Object.keys(s.overrides).join(', ')}. Those adjustments are added on top of your drawing, so keep the elements in place unless the request is about them.\n` : ''}
${RULES}

${FINISH}`

export const directFilmPrompt = (p: Project, text: string, fresh: boolean, files: string[] = []) => `${editContext(p, fresh)}

About the whole film, the person said:
${quote(text)}
${shown(files)}
Scenes now: ${p.scenes.map((s) => `${s.id} “${s.name}” ${s.duration.toFixed(2)} s`).join('; ')}.

${RULES}

${FINISH}`

/** The first request again, now with the answer to Claude's question. */
export const answered = (request: string, question: string, answer: string) => `${request}

You asked: ${question}
The answer: ${answer}`

export const redrawPrompt = (p: Project, s: Scene, fresh: boolean) => `${editContext(p, fresh)}

Draw ${s.id} “${s.name}” again from nothing, ${s.duration.toFixed(3)} s long, for this description:
${quote(s.description)}

${s.rev > 0 ? 'The person wants a different take, so choose another composition and another way to play the moment. ' : ''}Write scenes/${s.id}/scene.html and scenes/${s.id}/scene.json. Keep the same cast and palette. Change nothing else.

${FINISH}`

export const addScenePrompt = (p: Project, s: Scene, before: Scene | undefined, after: Scene | undefined, fresh: boolean) => `${editContext(p, fresh)}

Add a new scene, ${s.id}, ${s.duration.toFixed(3)} s long, ${before ? `right after ${before.id} “${before.name}”` : 'at the very start'}${after ? ` and before ${after.id} “${after.name}”` : ''}. The person described it:
${quote(s.description)}

Write scenes/${s.id}/scene.html and scenes/${s.id}/scene.json, and improve this scene's name, description, sound and transition in storyboard.json. Change no other scene.

${FINISH}`

export const STYLE_IDS = STYLES.map((s) => s.id)
