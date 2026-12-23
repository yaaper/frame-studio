# Results

Measured on 23 December 2026: Ubuntu 24.04, 13th Gen i5-13420H (12 threads), 31 GB memory.

## Tests

| | Result |
|---|---|
| Unit: timing, edits, cutting and locking, sound warnings, export size, compiling, scene checks, paths, engine | 33 of 33 |
| Director: filmstrip, smooth movement, storyboard, reordering, adding and deleting scenes, playing in a card | 13 of 13 |
| Directing: right scene, right part, attachments, questions, broken drawings, going back | 8 of 8 |
| Editor: play, scrub, drag, trim, split, undo, move, turn, lock, inspector, sound, titles | 16 of 16 |
| Story to film, single-scene changes, repair, stop and continue, plan limit, films told by a voice | 6 of 6 |
| The four newest looks: open, move, draw any moment the same twice, spoken captions, narration switch | 6 of 6 |
| Import, voice, library, versions, rename and delete, crash and kill recovery | 8 of 8 |
| Recolour, resize, reword, hide, every transition, pictures, clean-up, whole-film direction | 6 of 6 |
| Settings: every choice is kept and does what it says | 5 of 5 |
| Folders: same disk, other disk, stopped halfway, no room, drive not connected, folders that must be refused | 7 of 7 |
| Export sizes, rates and shapes, cancelling, security from inside a scene | 10 of 10 |
| Every screen at 1920×1080, 1366×768 and 1080×680: overflow, names, target size, contrast | No findings |
| The five examples imported, played and compared with their MP4 | Average difference 2 to 4 of 255 |
| The installed `.deb`: make a film, export it, with the system sandbox on | Works. Every page process has its own namespace and a system-call filter |

The other app tests run with the system sandbox off, and every other lock on. The app tests use a stand-in for Claude Code so that they repeat and cost nothing. The five example films and one single-scene change were made with the real one.

## Films made with the real Claude Code

| Film | Story to finished film | Frames | Export, 1080p |
|---|---|---|---|
| Kindness comes full circle, 34 s | 8 min 21 s | 1020 | 14.9 s |
| The cost of procrastination, 30 s | 7 min 4 s | 900 | 13.8 s |
| The last train, 45 s | 13 min 27 s | 1350 | 21.2 s |
| The Strangest Marathon, 30 s, Cartoon world | 15 min 40 s | 900 | 87.6 s |
| The 3 AM Cringe Replay, 15 s, Stickman | 7 min 27 s | 450 | 9.3 s |

In the first film the storyboard was ready after 99 s and the first scene after 5 min 29 s. The second and third film were made at the same time, and so were the last two. The two exports of those also overlapped.

## Speed

Drawn with the RTX 4050 in this laptop, without a screen. The app on your desktop may use the processor's own graphics instead, which was not measured.

| | |
|---|---|
| Start to a usable Home screen | 0.5 to 0.7 s |
| Opening a film | 0.2 to 0.9 s |
| Preview, Cartoon world | 39 to 48 frames a second. Films play at 30 |
| Preview, the other six looks, and a 90 s film with 15 scenes | 60 frames a second |
| Load while playing | 5 to 10% of the processor, 16 to 33% of the graphics card. Cartoon world 16% and 38% |
| Jumping to any moment | typically under 3 ms, 13 to 17 ms in Cartoon world |
| Next scene in the filmstrip | 60 frames a second, longest frame 17 ms |
| Director to Editor | one frame of 45 to 86 ms while the panels are built, then smooth |
| Editor to Director | 60 frames a second, longest frame 20 ms |
| Saving one edit in a 15-scene film | 3 ms |
| Memory with the 90 s film open | 530 to 640 MB, Cartoon world up to 970 MB |
| Export, 1080p, three side by side | 64 to 68 frames a second, 49% of the processor, 2.3 to 2.5 GB of memory. Cartoon world about 12, because its sets are painted anew for every frame |

`npm run bench` repeats this, opens nothing on the screen, and writes `docs/bench.json`.

## Known limits

**Not tested**

- **Windows and macOS.** Windows packaging is configured only
- **How it sounds.** Levels, lengths and peaks were measured. Nobody has listened to the music, the effects or a mix yet

**How it behaves**

- Drawing quality depends on Claude. Expect to redirect a scene or two. Hands, crowds and complicated machines are the weak spots
- A film takes minutes, and uses your Claude plan
- Cartoon world, Stickman and Chalkboard are written for a voice. Until you set one up or import a recording, the words appear on screen in time but nobody says them
- Claude is told to use only facts it is sure of. Check dates and names yourself before you publish
- Pencil sketch and Chalkboard were checked with their example scenes. No full film has been made with Claude in those two yet
- Speed and noise reduction change a copy of the sound, so the original can always come back
- One export at a time. One film is drawn at a time per project
- Hand edits work on the parts Claude named in a scene, not on every line in it
- Making a scene much longer slows its motion down. Use "hold the last frame", or redraw it
- No speaking voice is included. Narration appears as captions until you set one up
- Text on screen has been tried in English only
- The app needs `ffmpeg` on the computer
