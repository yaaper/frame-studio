# Results

Measured on 23 and 24 December 2026, and everything about the window again on 26 December 2026, late in the evening: Ubuntu 24.04, 13th Gen i5-13420H (12 threads), 31 GB memory.

## Tests

| | Result |
|---|---|
| Engine: film model, edits, checks and mixing against recorded answers; files, pictures, addresses, Claude's messages; choosing an encoder, black stretches, hooks, films that are alike, words for a post; the colours that the engine and the window have to share | 49 of 49 |
| Engine: scenes tried out and exported in the real page engine, also with stand-ins for a video chip that dies halfway, shows a wrong picture, or has room for three films only, and with a full disk; cuts that change no frame and no sound; undo, earlier drawings and sounds after a cut | 15 of 15 |
| Window: timing, edits, cuts, captions, looks, moving parts | 37 of 37 |
| Director: the three ways of directing, switching without losing anything, playing, the row of scenes, full screen, Find, the side bar | 18 of 18 |
| Notes: written in every mode, one list, sent together, before and after, undo, failures, stop, the end of the app | 9 of 9 |
| Light and dark: every mode and page in both, System follows the computer while the app is open, a choice of one's own stays, no flash of the other colour at the start | 8 of 8 |
| Cutting Room: strips, scissors, the bin, chapters, a cut scene that is drawn again, films that are half drawn | 12 of 12 |
| What was typed, chosen and selected is what is kept; finding words in the script, less motion, everything without a mouse | 18 of 18 |
| Directing: right scene, right part, attachments, questions, broken drawings, going back | 9 of 9 |
| Studio: writing on the timeline, volume and fades on the clip, copy and paste, menus, tabs, asking Claude, other words | 8 of 8 |
| Studio, one by one: every control of the inspector, every track, moving, cutting, snapping, zoom, handles | 13 of 13 |
| Studio: play, scrub, drag, trim, split, undo, move, turn, lock, sound, titles, panels | 16 of 16 |
| Story to film, single-scene changes, repair, stop and continue, plan limit, films told by a voice, hooks | 8 of 8 |
| Plans to read first, finished scripts, ideas | 3 of 3 |
| Films that are too much alike, the words and cover for a post, changing them after the export | 3 of 3 |
| Looks: open, move, draw any moment the same twice, spoken captions, narration switch, leaving Looks quickly | 11 of 11 |
| Import, voice, library, versions, rename and delete, crash and kill recovery | 11 of 11 |
| Own music and sounds, a track of your own | 3 of 3 |
| Recolour, resize, reword, hide, every transition, pictures, clean-up, whole-film direction | 6 of 6 |
| Settings: every choice is kept and does what it says | 7 of 7 |
| Folders and raw material: same disk, other disk, stopped halfway, no room, drive not connected, folders that must be refused | 11 of 11 |
| Export sizes, rates and shapes, the result, cancelling, security from inside a scene | 11 of 11 |
| Every screen at 1920×1080, 1366×768 and 1080×680, in light and in dark, and the pages in the colours of all four modes, 666 looks: overflow, names, target size, contrast, things that are cut off or covered | No findings |
| System on a real GNOME desktop, hidden: its switch between light and dark flipped five times | The app followed within half a second |
| Desktops that have no such switch, and only a theme that is dark by name or in its settings file | The app goes with them |
| The five examples imported, played and compared with their MP4 | Average difference 3 to 5 of 255 |
| The packaged program, unpacked and started with nothing but what the menu of the desktop gives it: find Claude Code, make a film, export it | Works. Every page process has its own process space and a system-call filter |

All app tests run with the system's page lock on. They use a stand-in for Claude Code so that they repeat and cost nothing. The five example films and one single-scene change were made with the real one.

## Films made with the real Claude Code

| Film | Story to finished film | Frames |
|---|---|---|
| Kindness comes full circle, 34 s | 8 min 21 s | 1020 |
| The cost of procrastination, 30 s | 7 min 4 s | 900 |
| The last train, 45 s | 13 min 27 s | 1350 |
| The Strangest Marathon, 30 s, Cartoon world | 15 min 40 s | 900 |
| The 3 AM Cringe Replay, 15 s, Stickman | 7 min 27 s | 450 |

These were made with version 0.1.0. The prompts have not changed since, but no film has been made with the real Claude Code since then. In the first film the storyboard was ready after 99 s and the first scene after 5 min 29 s. The second and third film were made at the same time, and so were the last two.

## Speed

Measured on a hidden desktop with this laptop's own graphics. The NVIDIA card was not used, except by the exports that say so.

| | |
|---|---|
| Start to a usable first screen | 0.9 s, including the test driver |
| Opening a film | 0.2 to 1.4 s |
| Preview, the first seven looks, and a 90 s film with 15 scenes | 58 to 61 frames a second. Films play at 30 |
| Load while playing | 4 to 17% of the processor |
| Jumping to any moment | typically under 3 ms, 6 to 10 ms in Cartoon world |
| Next scene | 64 frames a second, longest frame 22 ms |
| From one way of directing to another | the film glides at 47 to 64 frames a second, longest frame 62 ms while strips or pages are built |
| Playing in the Marked Script, the Cutting Room and the Studio | 59 to 61 frames a second |
| Director to Studio | one frame of 51 ms while the panels are built, then smooth |
| Studio to Director | 62 frames a second, longest frame 26 ms |
| Saving one edit in a 15-scene film | 9 ms |
| Memory with all films on the screen | 180 MB |
| Memory with a film open and resting | 197 MB |
| Memory while playing, after opening several films | 400 to 520 MB |
| Memory with a 90 s film in the Studio, after every mode was open | 522 MB |

### Exports

Whole exports, from pressing the button to the checked file, 1080p, 30 frames a second. The same laptop, four parts drawn side by side unless it says otherwise.

| Film | Processor | NVIDIA chip | Intel chip |
|---|---|---|---|
| The D.B. Cooper Files 2, 74.5 s of finished pictures, Best | 129 s, two side by side, version before | 27 s | 25 s |
| The last train, 45 s, Silhouette, Best | 29 s | 20 s | |
| The last train, Good | | 21 s | 19 s |
| The Strangest Marathon, 30 s, Cartoon world, Good | 76 s, version before | 78 s | 69 s |
| Kindness comes full circle, 34 s, Good | | 11 s | 10 s |
| The cost of procrastination, 30 s, Good | | 8 s | 7 s |
| The 3 AM Cringe Replay, 15 s, Stickman, Good | | 6 s | 5 s |

- Encoding alone, 600 frames in Best: 49 s with the processor, 2.7 s with the NVIDIA chip, 1.5 s with the Intel chip
- During the first film the processor was busy with 7.6 of its 12 threads before, and with 4.2 now
- All 2,235 frames of the first film were compared with the pictures they should show, for both chips. Every one is right, and the average difference is 0.93 of 255, against 0.95 with the processor
- Cartoon world gains nothing. Drawing its sets takes the time, and one heavy scene can keep a single part busy long after the others are done

`npm run bench` repeats most of this, opens nothing on the screen, and writes `docs/bench.json`.

## A film with a voice and reference pictures

Made on 24 December 2026 by the packaged program with the real Claude Code, a voice on the same laptop and a picture program, in a hidden window: Cartoon world, 25 s, six scenes.

| Step | Time |
|---|---|
| Story, storyboard, words for the post | 1 min 51 s |
| Voice for six scenes, 75 s, while the pictures were made | |
| Five reference pictures, three of them also redrawn as SVG | 5 min 5 s |
| Six scenes, nine minutes of it before the first one | 12 min 53 s |
| Review, three scenes improved | 1 min 53 s |
| Export, 1080p | 52 s |

- Every scene asked for the moment of at least one word, 15 in all
- An independent speech recogniser agreed with the word times, apart from its own habit of being 0.2 s early, except for one word of 53 that was half a second late
- No scene links to a picture. The suitcase and the clerk can be recognised from theirs, though people stay the simple figures of the look

## A film with its own music and sounds

Made on 24 December 2026 by the packaged program with the real Claude Code and a voice on the same laptop: Paper theatre, 16 s, four scenes, no reference pictures. Ready after 13 min 42 s, export another 18 s. Writing and playing the music took about a minute, making the sounds as well. The film has five players in its band and 23 sounds of its own. Both scripts ran at the first try.

## Known limits

**Not tested**

- **Video chips other than NVIDIA and Intel.** Those of AMD, Apple, Windows devices and small ARM boards are called the way their documentation says. What happens when one fails was tested with stand-ins
- **Windows and macOS.** Only Linux works. The part that draws exact frames has to be written for each system
- **Word times with other voices and languages.** Measured with one English voice. In languages without spaces between words, captions fall back to sharing the time by length
- **The new package, installed.** It was unpacked and run, not installed
- **How it sounds.** Levels, lengths, moments and peaks are measured. Whether a score is good can only be heard

**How it behaves**

- Drawing quality depends on Claude. Expect to redirect a scene or two. Hands, crowds and complicated machines are the weak spots
- A film takes minutes, and uses your Claude plan
- Cartoon world, Stickman and Chalkboard are written for a voice. Until you set one up or import a recording, the words appear on screen in time but nobody says them
- Claude is told to use only facts it is sure of. Check dates and names yourself before you publish
- Living scrapbook was made with one finished 59 s film, drawn by hand for the look. Claude has not made a film in it yet
- Pencil sketch and Chalkboard were checked with their example scenes. No full film has been made with Claude in those two yet
- Speed and noise reduction change a copy of the sound, so the original can always come back
- One export at a time. One film is drawn at a time per project
- Hand edits work on the parts Claude named in a scene, not on every line in it
- Making a scene much longer slows its motion down. Use "hold the last frame", or redraw it
- No speaking voice is included. Narration appears as captions until you set one up
- Text on screen has been tried in English only
- The app needs `ffmpeg` on the computer
