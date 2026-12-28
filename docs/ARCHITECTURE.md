# Architecture

```
 window (React)                engine (Rust)                      outside
┌───────────────────┐ one     ┌──────────────────────────┐
│ All films, Looks… │ checked │ store      one project    │
│ Director │ Studio │ request │            state, saved   │
│   └ one store ┘   │────────▶│ production story → film   │──▶ Claude Code
│                   │◀────────│ checks     tries scenes   │──▶ drawing process
│ film page         │  events │ exporter   frames → MP4   │──▶ drawing processes ──▶ ffmpeg
│ (locked iframe)   │         │ serve      reel://        │
└───────────────────┘         └──────────────────────────┘
```

The window uses the page engine that comes with the system (WebKitGTK on Linux), through Tauri. Nothing of a browser is shipped with the app.

| Part of the engine (`engine/src`) | |
|---|---|
| `model`, `shape`, `ops`, `timing` | what a film is, what is allowed in it, every edit |
| `store`, `storage`, `files`, `settings` | saving, undo, versions, moving films to another disk |
| `film`, `serve` | the film page, and what a page may load |
| `production`, `stage`, `prompts`, `agent`, `claude` | working with Claude Code |
| `wishes` | the notes of the person, put into words for Claude |
| `speech`, `sketch` | where the words of a recording are and how loud it is; reference pictures |
| `sound`, `band` | the music and the noises made for a film; the band that plays |
| `variety`, `publish` | keeping a new film apart from the last ones; the words, cover and AI label for a post |
| `results` | how finished films did, and what the next plan learns from it |
| `study` | reads a script before it is locked |
| `ideas` | stories to choose from, for someone who has none |
| `watch` | looks at a scene twice a second, the way a viewer would |
| `lint`, `checks`, `draw`, `canvas_linux`, `picture` | trying scenes out and drawing exact frames |
| `exporter`, `encoder`, `mix`, `media` | MP4, the video chip, sound, voice, pictures, the library |
| `calls`, `app`, `bus`, `tone` | the requests of the window, the window itself, news for it, light and dark around it |

## A film is a web page that can be asked for any moment

Each scene is one HTML file: drawing, styles, and one call to `RM.scene(id, build)` that fills a timeline. Nothing in it runs on a clock. `seek(t)` sets every value for time `t`, so playing, scrubbing and exporting are the same operation and always give the same picture.

A scene can hold its drawings, `s.step(12)`, so that they move like drawings on paper. The time of the timeline then goes in steps, and only the camera is set for the real moment (`seek(t, only)` in `engine.js`).

- `resources/lib/engine.js`: timelines, easing, colour and path animation
- `resources/lib/kit.js`: figures, props, light, weather and type, shared by all looks
- `resources/lib/toon.js`: cartoon and stick people, their clothes and faces, and twelve animals
- `resources/lib/world.js`: small 3D sets with a moving camera, light, shadows and depth, drawn on canvas
- `resources/lib/hand.js`: pencil, chalk, marker and pen lines, paper and boards, about fifty small ready drawings
- `resources/lib/scrap.js`: the evidence page with its route and camera, brush ink, printed dots, close-up portraits, hands and comic figures
- `resources/lib/paper.js`: the paper theatre, cut layers, jointed puppets, lamp light
- `resources/lib/paint.js`: storybook paint, sprayed shadows and people in big coats. Only loaded for films that use it
- `resources/lib/model.js` and `things.js`: sets with real light, and the rooms, furniture, vehicles and people that stand in them. Only loaded for films that have such a set. `head.js`: invented faces from close up, only for films that call `m.head`
- `resources/lib/atlas.js` and `earth.js`: real maps, and the coasts, lakes, rivers and places of the world. Only loaded for films that have a map
- `resources/lib/drawn.js`: drawings that scenes share, and people drawn in parts who get a skeleton. Only loaded for films that have such drawings
- `resources/lib/score.js`: what music and sounds are written with
- `resources/lib/player.js`: puts scenes in order, adds transitions, captions, titles and hand edits, plays sound, answers the window

All of this was written for this project. `engine/src/film.rs` joins the scenes into one `film.html`. Each scene lives in its own shadow root, so styles cannot leak.

### Sets with real light

`s.model` draws solid shapes with a sun, up to eight lamps, soft shadows, contact shading, a lens and glow. The renderer is our own and needs no library. Four things about it are easy to break:

- **One context for the film.** A page may only keep about sixteen drawing contexts, and a film page holds every scene. With a context for each scene the first scenes of a long film go empty. So all sets draw into one hidden canvas and copy their picture out of it at once.
- **Exports never step down.** The preview measures its first frames. Without a graphics card it goes to a smaller picture and fewer shadow samples, down to 28%. With `export` in the address it always draws in full, slowly if it has to: about 4 frames a second on a processor with twelve threads.
- **Precision.** `precision highp sampler2D` has to be there. Without it some graphics chips read depth coarsely, and flat walls get stripes. Other chips hide the mistake.
- **Things are no elements.** A thing with a `name`, and every person, gets an empty frame on the page that lies where it is in the picture. Clicking, moving, turning and colouring by hand happen to that frame, and `byHand` does the same to the thing.

Bodies without a seam, such as organs, are sums of round pieces that melt into each other (`m.skin` in `things.js`). The skin is found once in a grid of cells and kept for the whole film, because that takes up to a second.

People can be made of four things (`BODIES` in `things.js`): the normal figure, clay, a turned wooden peg and a match. The globe (`m.earth`) and the raised coasts (`m.relief`) take their shapes from `atlas.js`, so a film with one of them loads the maps too.

`world: { print }` turns a set into a cut-out photograph in printed dots with a clear ground, which is what Collage desk is made of. `world: { cut }` saws things open.

### Adding a look

1. An entry in `src/shared/looks.json`, which the window and the engine both read: name, family, fonts, how captions look, whether a voice tells it
2. `resources/styles/<id>/scene.html` and `cast.json`: one finished scene. Claude reads it as the standard to reach
3. `resources/plugin/skills/style-<id>/SKILL.md`: the rules of the look, in one page
4. `node scripts/make-previews.ts <id>` draws the preview, the poster and the thumbnail

A few seconds of music for the preview go into `scripts/scores/<id>.js`. The unit tests fail if any of these is missing. A look that is not offered any more is marked `retired` and stays for the films made in it.

## One project, two views

`engine/src/model.rs` describes a project. Every change is one of the operations in `engine/src/ops.rs`, applied by a function that changes nothing else. The engine holds the truth: check the operation, apply it, save `project.json` atomically, rebuild the film page, tell the window. The window has the same operations in `src/shared/ops.ts`, to show an edit at once. `engine/tests/golden.rs` holds both to the same recorded answers. A new operation gets its steps in `scripts/record-edits.ts`, which writes the window's answers into `engine/tests/golden.json`.

The window lays an edit over every copy of the film that arrives, until the engine has confirmed it. So an edit has to give the same film when it is applied twice. Copying, cutting and trimming a scene would not, and only the engine knows what belongs to an earlier version of one. For these four, listed in `ANSWERED` in `src/shared/ops.ts`, the window waits for the engine's answer.

Director and Studio are two views of that same state, with the same player. Director is there to watch the film and say what should change, in one of three modes: Marked Script shows the film as a screenplay to mark, Cutting Room shows the scenes as strips of film to move and cut, and Point and Say shows the picture to click on. Studio is the full editor. A film opens in the view and the mode that Settings names, and after that the way it was left. A film that is still being drawn opens in Director.

There is one live film page. It lies on one stage that glides to the place each view keeps free for it (`useSpot`), and is never loaded again for a switch, so selection, playhead, playback and undo stay. When a film changes, the new page loads behind the old one and they swap at the same moment.

| Part of the window (`src/renderer/src`) | |
|---|---|
| `shell` | what is around every film: title bar, side bar with the films, Claude's progress, the band for what waits for the person, find anything |
| `film` | the one film page and where it lies, everything that plays it, the ruler, the menu of a scene |
| `modes` | the three modes of Director, and the notes they share |
| `studio` | the Studio: panels, inspector, timeline, menus, and the handles on the picture |
| `pages` | All films, New film, Looks, Library, Settings, Export |
| `lib` | the one store, every edit, the player, notes, chapters, the spoken words |
| `ui`, `styles` | buttons, fields and menus; colours, type and layout |

Everything else that shows the film uses the small stills every scene keeps of itself: the row of scenes, the script, the strips, the ruler, the timeline and the lists. The playhead, the clock and the words being said move by themselves, so playing does not draw the whole window again.

**Shortcuts.** `lib/keys.ts` lists all of them for the person. `shell/useKeys.ts` does them, except those of one thing on the screen, such as Alt and an arrow key on a strip or a clip.

**Title bar.** The app draws its own, which leaves more room for the film. Its buttons stand on the side where the system puts them. Settings can give the bar back to the system, and that counts from the next start.

**Colours.** `styles/tokens.css` holds every colour of the window in three layers: a palette, the roles that colours have, and a few values that belong to one component. The root of the page says which mode is on (`data-mode`) and whether it is light or dark (`data-tone`). Each of these eight versions gives the same roles their colours, so nothing else has to know which one is on. What lies on something that never changes keeps its colours in both: marks on the film, and everything on the light box of the Cutting Room. Each mode also has its own prefix for class names (`ps-`, `ms-`, `cr-`, `su-`), so it cannot change another one by accident. Older parts of the Studio, such as the timeline, still have names without one.

**Light or dark.** The setting `theme` is `system`, `light` or `dark`. With `system` the page goes by `prefers-color-scheme`, which the page engine hears from the desktop, also when it changes. `lib/store.ts` decides (`toneOf`) and puts it on the page (`wear`). The engine does what the page cannot do for itself (`tone.rs`): the ground of the window before there is a page (`ground`, held together with `tokens.css` by a test), both names on the root before the first script runs (`first_look`), and the lists and dialogs that the system draws. These follow the app, not the computer, also when the computer changes its mind or its theme is dark by name. `test/e2e/colours.test.ts` tries it with a stand-in for the desktop, on a private bus and a hidden screen, and films the start to see that no other colour flashes up.

`test/e2e/director.test.ts` and `studio.test.ts` try the views in the running app. `test/stories.ts` makes up the films for that: with a voice, tall or wide, as long as wanted.

Sounds and captions belong to a scene and are placed relative to it, so they follow when scenes move. A scene that is too short for its voice is made longer before it is drawn. When the words of the voice change, only those scenes are spoken and captioned again. The words of a single scene can also be typed by hand (`say`): they are spoken and captioned without Claude, music and sounds are fitted to the new length, and the picture stays as it is. This is refused where one recording speaks over several scenes.

## One list of notes (`wishes.rs`)

What a person wants changed is a note. In the project it is a *wish* (`Project.wishes` in `src/shared/model.ts`), because `notes` is the conversation with Claude. A wish is about one scene or the whole film. It can name a moment, a part, a place or an area in the picture, a line drawn around something, or words of the script. It has a text and up to six attached files.

All modes show the same list, each in its own way: pins on the picture, pencil marks on the script, tape on the strips, numbers on the ruler of the Studio. Notes are saved with the film while they are typed, also while Claude is working. Writing one is no step for undo, and undo leaves them alone.

They are sent together (`project.act` with `send`), and `production.rs` works through them (`send`, `next`, `go_on`, `hand_in`): first those about the whole film, then one scene after another. All that wait for the same scene are one request and one step for undo. `wishes.rs` tells Claude what was written and what it is about: the second in the time of the drawing, the part, the place, the words.

| When | What happens |
|---|---|
| It worked | The note keeps what Claude said and the versions before and after, so the change can be compared, taken back and put back |
| It failed | The note says why and can be sent again. The others go on |
| Claude asks something | Everything waits until the person answers, or puts the question away |
| Nobody is signed in, or the plan's limit is reached | What still waits is taken back, because it would fail as well |
| The person stops it | What still waits is taken back, and the scene in work stays as it was |
| The app is closed or crashes | Every note is still there. What was sent and not finished can be sent again |

Notes that are sent while Claude is busy get their turn when that work is done. `test/e2e/notes.test.ts` tries all of this in the running app.

## Cutting, the bin and chapters (`ops.rs`)

A scene can be cut without drawing it again. `Scene.show` is the stretch of its drawing that a scene shows, in the time it was animated for. Without it, the scene shows all of it.

- **Cutting** (`scene.cut`) makes two scenes of one. Each has the whole drawing with all its versions, and shows its own stretch. Sounds and captions are divided between them, and what sounds across the cut is split there
- **Trimming** (`scene.trim`) takes seconds off the front of a scene, or gives them back
- **The bin** (`Project.bin`) holds scenes that are out of the film, with their sounds and captions. `scene.aside` puts one there, `scene.back` brings it back to its old place, and `bin.delete` throws it away
- **Chapters** (`Project.chapters`) have a name and the scene they begin with. When that scene goes somewhere else, the chapter begins with the one after it. A film without any is one chapter. The app shows them and keeps them right when scenes move, but it has no way to make them yet

A cut must not change the picture, so both halves remember the words that the drawing went by (`heard`). The small stills always cover the whole drawing, and `stillAt` in `src/shared/timing.ts` finds the one that belongs to a moment. When Claude draws such a scene again, the film goes on showing the same stretch of it, as long as the new drawing has the length of the old one. `test/e2e/cutting.test.ts` tries this in the running app.

## The voice leads (`speech.rs`)

The voice is recorded before a scene is drawn, and then listened to. `speech.rs` finds the stretches of speech and the pauses between them, and shares the words out so that long pauses fall on full stops and every stretch holds about as many words as fit into it. There is no speech model, so it works with any voice and any language that puts spaces between words, and takes a fraction of a second.

Measured on 338 captions of five narrated films whose word times are known (one voice, English):

| | Typical error | More than half a second off | Worst |
|---|---|---|---|
| Sharing the time by the length of the words, as before | 0.27 s | 28% | 2.0 s |
| Using the pauses | 0.07 s | 2% | 1.0 s |

The numbers in `odd` were chosen on these films. Chosen on four of them and tried on the fifth, 0 to 10% of the captions were more than half a second off.

The times are kept with the recording (`speech` and `said` in `project.json`), together with how loud it is, 25 times a second (`loud`). Four things use them:

- **Captions** appear with their first word, and the word being said is lit when it is said
- **Pictures.** Claude is told when each word begins. A scene asks for the moment with `s.said('ticket')`, so it stays right when the voice is recorded again. A word that nobody says is reported, and never breaks a scene
- **Mouths.** `fig.talk` opens a mouth as far as the voice is loud at that moment, and shuts it in the pauses. Without a recording it moves by itself, as before
- **Music** goes down 5 dB while someone speaks and comes back in the pauses. `Clip::duck` holds the curve, and preview and export both follow it. The level comes from measuring the voice and the track: 9.5 dB under the voice while it speaks, 4.5 dB in the pauses. The switch is in the Inspector, and films made before are left as they are

## Every film has its own sound (`sound.rs`, `band.rs`, `score.js`)

There is no shelf of loops and effects. Claude writes two scripts for each film, and they run in the same locked page that scenes run in.

- **`music.js`** writes notes for a small band. It is written after the voice is recorded, while the reference pictures are being made, so it costs no extra time then. `band.rs` plays it on sampled instruments: every player on a thread of their own, set to a level, put into one room, and onto a warm, old, clean or distant tape. The app sends music back that repeats its bars, ignores the cuts, or never stops
- **`sounds.js`** builds every noise for its moment. It is written last, when the scenes are final. The material is 336 real recordings in 64 families (`resources/takes`) and shaped layers, laid into the room of the place. Every noise is a clip of its own on the timeline, with a name that says what is heard

**Moments.** A scene marks what can be heard, `s.hit('cup lands on the table', 1.3)`. The app keeps these moments with the scene, and `sounds.js` asks for them by name. A noise is placed so that its loud part falls on the moment, however long it swells before. In the tests they are less than 60 ms apart.

**Following the cut.** Both scripts ask for scenes, words and moments instead of holding numbers. When Claude redraws a scene or the voice is recorded again, they are played again by themselves. After a change by hand, **Fit them to the cut again** does the same, without Claude. Only when a moment or a word is gone does Claude have to look at them.

A script that does not work goes back to Claude with the reason, twice at most. A film never fails because of its sound. A track of the person's own can take the place of the music: it is made as long as the film and laid under the voice.

## Reference pictures (`sketch.rs`)

Optional, for each film. Claude writes `pictures.json` next to the storyboard: up to six people, places, things or moments, each described on its own. The program from Settings draws them, three at a time, while the voice is recorded. Claude then reads them before it draws the scenes that need them. If its command contains `{from}`, the program is also asked to redraw people and things as SVG, with a group for each part. Those shapes may be used in a scene, because shapes are code.

A picture itself never gets into the film: a scene that links to one is refused (`lint.rs`). An SVG that holds anything but shapes is thrown away. A picture that fails is left out, and the film is made without it.

## Shared drawings (`stage.rs`, `drawn.js`)

A thing, a room or a person that several scenes show is drawn once, as `parts/<id>.svg` in Claude's folder. The app checks it like a reference drawing, keeps it in the film under the name of its content (`parts` in `project.json`), and puts it into the film page. A scene asks for it by name: `s.place('.things', 'suitcase', { … })`. So the thing stays the same thing, undo brings the old one back, and no scene holds a copy. When a drawing changes, every scene that shows it is tried out again. The drawing of a reference picture is a shared drawing from the start.

A person drawn in parts becomes a figure with `look: 'drawn'`. The joints come from marks in the drawing, or are found by slicing the limbs across. Head and body move as a whole. Arms and legs are redrawn for every frame: each point of the outline follows the two bones next to it, so limbs bend without a seam. The near arm is drawn a second time over the body and fades in while it crosses the chest. All poses, the walk, `reach` and `hold` are those of the kit.

## Maps (`atlas.js`, `earth.js`)

`s.atlas` draws any part of the world as plain shapes and hands them to the scissors, the chalk, the pencil or the brush of the look, so a map needs no look of its own. A route follows the shortest way over the globe, reaches each place at its own second, and can carry a drawing.

`earth.js` holds the shapes as text, 1.1 MB: 7,757 coasts, 1,092 lakes, 1,568 rivers and 7,342 places, exact to about half a kilometre. `scripts/make-atlas.mjs` packs it, and `earth.SOURCES.txt` says from what. `film.rs` adds both files to a film page only when a scene calls `atlas(`. The first map of a page takes about 0.4 s to work out, further ones about 0.05 s.

- **Seen from above.** Up to about 10,000 km across, the map is an equal-area picture from straight above its middle. A coast that holds the point on the other side of the globe comes out inside out there. It is found by counting how often it goes round the middle, and the land is then filled around the picture. What is wider is shown flat
- **No borders.** Many are disputed, and in some countries a wrong one is an offence. The skill tells Claude not to draw them either
- **Places by name.** The largest place of a name is meant, unless a region or a country follows. A name that is not known stops the scene with the choices there are, so Claude never guesses

`test/unit/atlas.test.ts` looks at known points of land and sea from 14 directions and at three widths. `engine/tests/drawing.rs` draws a map with every tool in the real page.

## Hand edits stay out of Claude's files

Moving or recolouring something in the Studio stores an *override* next to the scene. The player applies it on top. Claude can redraw a scene without erasing your edits, and you can remove them without touching the drawing. The Inspector offers only what a part really has. A locked part refuses hand edits, in the window and in the engine.

## Versions and undo

- Every drawing of a scene is kept as `history/scenes/<scene>/rN.html` and never overwritten
- Undo steps back through whole project states. A direction to Claude is one step, however many files it touched
- A snapshot is saved before each direction, and survives a restart

## From story to film (`production.rs`)

0. **Research and check** (`study.rs`, optional). Before a film exists, Claude reads the story in an empty temporary folder and writes `study.json`: what the opening, middle and ending do, three other openings, changes, searches, titles and facts. An idea is written out as a script. A finished script is never touched: every change names the exact words it is about, and the engine only passes on those that are in the script exactly once and do not overlap. What does not fit goes back to Claude, twice at most, then it is dropped. A fact counts as confirmed only with the address of a page, otherwise the app sets it to not checked. There are no scores. Lengths are counted by the app (`lib/study.ts`), not judged by Claude
   When the person locks it, what they chose goes into the brief (`locked`). The script then counts as finished, no plan is shown again, and the storyboard step hears how to stage it: the strongest moment first, something new to see every 2 to 4 seconds, no goodbye. The engine also checks that the words of the main search are in the title or the first two sentences of the description (`publish.rs`, `unfound`)
0. **An idea or a script** (`prompts.rs`, `is_script`). Text with scene numbers, times or speakers, or with enough words to fill the film, is a finished script: its events, order and words stay, and Claude only stages it. An idea is worked out first: the rule that causes everything, and what is different after each scene. With **Show me the plan first**, an idea waits as a plan (`gen.stage` is `plan`): nothing is recorded or drawn until the person says so, and every request changes the plan alone
1. **Storyboard.** Claude writes a creative direction and a storyboard. Both are checked. Lengths are fitted to the exact number of frames.
   **Every film needs a hook**: what the first frame shows, the question it opens, and the later scene that pays it off. With narration, the hook is also the first words. A plan without one goes back to Claude with what is missing, at most twice, and no scene is drawn before it has one. The hook is kept in the creative direction (`stage.rs`, `hook_problems`), so later requests know it too
   **No two films alike** (`variety.rs`). Claude gets the titles, first words and story shapes of the last eight films, and names the shape and ending of this one (`arc`). The engine then compares: a title of the same form, the same first words, the same opening, story and ending together, or one kind of opening three times in a row. What is too close goes back, at most twice. After that the film is made anyway, with a note. The look is never compared, and what the person wrote themselves is never held against them. Films made before `arc` existed are compared by title, and by their hook if they have one
   **The words for the post** are written in the same step, into `publish.json`, so they cost no extra run
   **Handover.** Every scene is planned with one sentence that works without sound, two to four beats, and the state of its first and last frame: who is where, holding what, what is open or gone. The end of one is the start of the next
2. **Scenes.** The first scene is drawn alone, with everything the scenes share. The rest is drawn by two or three branches of the same conversation at once (`--fork-session`), neighbours together. Asked for the whole film in one go, Claude thought it all through before the first line, which took nine minutes in a film of six scenes. Each finished file is checked at once and appears in the film
3. **Checks** (`lint.rs`, `checks.rs`). First the text: no network, timers, clock, randomness or outside code. Then the scene is really drawn at 12 moments, looking for errors, empty frames, things outside the picture, and motion longer than the scene. `watch.rs` looks twice a second and names stretches over 2.5 s in which nothing happens, faces and words that the buttons of a phone app or the captions would cover, and text on text. Exact errors go back to Claude, at most twice
4. **Review.** Claude looks at real frames and fixes what is wrong. A scene names its own moments, `s.check('her hand is on the lock', 2.4)`, and the sheet shows exactly those, with what should be seen and what the voice says there. Another sheet shows the two sides of every cut

A change to one scene only hands over that scene, and only that scene is taken back, whatever else was touched. If something fails, the last good version stays in the film. When Claude has to ask something, the question appears above the film in every mode, and nothing changes until you answer.

## Moving the films (`storage.rs`)

On the same disk a film folder is renamed, and all go back if one cannot. To another disk everything is first copied into `.arriving` and compared, then the setting changes, then the originals go. At every moment one complete set exists and the setting points at it. No film can be changed while this runs.

## Raw material (`storage.rs`)

Everything a film was made from, but does not need to play, to be edited or to be exported, lies in `raw/` inside the folder of that film. The app puts its reference pictures there (`raw/pictures`). Anything made for a film outside the app belongs there too: drawings, recordings, 3D files, scripts, research. What several films share gets a folder of its own beside them, with a `raw/` and no `project.json`: it never shows up as a film. The folder with the exported videos holds finished videos only.

Raw material moves along when the films move, links included, and is never swept away as a temporary file. **Settings → Storage → Raw material** lists it by project and deletes what is chosen, after a warning. Links are removed, never what they point to.

A copy of this repository can hold its films itself, in `projects/`: git ignores that folder. Choose it in Settings.

## What goes with a video (`publish.rs`)

An export also saves a cover and a text file with title, description, tags, first comment and the AI label reminder, named like the video. The cover is a frame of that very video, the first one unless another was picked. Changes on the Export page are saved in the film (`publish` in `project.json`) and written again beside the last video. A file that was there before is never overwritten: the video, the cover and the words take the next free name together.

The reminder is based on what the app knows: a voice it made itself needs the label. It cannot know where an imported recording came from, and says so.

## Learning from results (`results.rs`)

The person types in views, how many stayed, how much was watched, and shares. Nothing is fetched and no account is connected. The rows are in `results.json` beside the settings, not in the films, so they outlive a deleted film and can hold films made elsewhere. What a film knows about itself (opening, first words, story shape, ending) goes over what was typed. A file that cannot be read is never written over.

A film counts from 100 views on. Openings are compared by how many stayed, stories and endings by how much was watched, and there only among films of about the same length, because short films are watched further. A kind is named when it has three films, there are three others, it wins four of five comparisons, and it leads by five points or more in the middle. That can still be luck, so the page and the prompt both call it a hint.

With three films that count, `lesson` goes into the prompt for a new story and for ideas. It is left out when the person brings a finished script. The check for films that are too alike stays as strict as before, so a good result never leads to the same film again.

## Export (`exporter.rs`, `draw.rs`, `encoder.rs`)

The film page is frozen first, so you can keep editing. The frames are shared between drawing processes: copies of the program, started with `--draw`, that open the film in a window which is never put on the screen. Each asks its page for a frame and reads it back together with a small strip of black and white cells that spells the frame number. A frame with the wrong number is asked for again, never written. The parts are joined, the sound is mixed at a steady level, and the result is measured: size, frame count, length, empty stretches. Progress is the count of frames written. Cancelling stops the processes and removes the temporary files.

**The device's video chip encodes, not the processor.** `encoder.rs` knows the chips that each system can have, best picture first. It cannot know which of them are there and work, so it tries: a candidate encodes twelve moving test frames in the size of the film, with the options of the export, and the result is compared with what it should show. The first one that passes does the export. This takes about half a second and is done again for every export, because chips come and go with drivers, docks and other programs.

| When | What happens |
|---|---|
| A chip fails in the middle of a film | The film starts over with the next encoder. The log says why |
| An old driver allows only three films at once | The same chip goes on with three parts at a time |
| A chip leaves frames out or writes something that cannot be played | Every part is counted and opened at its key frames, and the next encoder takes over |
| The disk is full | The export stops and says so |
| No chip answers | The processor encodes, and the result says that |

The steps Draft, Good and Best were matched by measuring, so a film looks the same whichever encoder makes it. Files from a chip are bigger: about half as big again in Good, nearly three times in Best with flat drawings. `REEL_ENCODER=nvenc`, `vaapi`, `qsv`, `amf`, `mf`, `videotoolbox`, `v4l2` or `processor` allows only that one, for comparing.

Empty stretches are counted while drawing, when every picture is at hand. The finished film does not have to be decoded for it.

Checks use one such process, which stays ready for twenty seconds. So a scene never runs inside the engine.

## Keeping scenes locked in

Scenes are treated as untrusted code.

| Layer | What it does |
|---|---|
| Text check | Refuses scenes that mention network, storage, timers, or outside scripts |
| Content policy | `default-src 'none'`. Only files of the same film load |
| Sandboxed frame | The page has no origin, no access to the window, no storage, no pop-ups |
| `reel://` | Serves only the film page, sounds, pictures and previews of that one project. History and project data are refused. Real paths are checked, links included |
| Process | Pages run in processes of their own, behind the system's sandbox: a system-call filter, their own process space, and only a few folders in sight. If the system will not lock them in, the app does not start |

The window can send one request, `studio`, with a name from `src/shared/api.ts`. The engine checks that it comes from the main window and that the data has exactly the right shape. A scene cannot send it: the key for it only exists in the window's own page. No request takes a command, and folders can only be chosen in the system's own dialog: a folder that was not picked there is refused.

`test/e2e/export-security.test.ts` tries each of these from inside a running scene.

One limit: the preview shares a page process with the window, because the system's engine does not give embedded pages a process of their own. The policy and the locked frame keep them apart, not the operating system. Checks and exports do run in separate processes.
