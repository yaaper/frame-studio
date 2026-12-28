# Checklist

`[x]` works and was tested. `[~]` built, but not fully tested. `[ ]` not done.

Go through it by hand before a release, in the installed app, started from the applications menu. The sections from the title bar to less motion are about the window. An item there gets its `[x]` when it was tried with two films: a tall short one, and a wide long one with chapters. The app cannot make chapters yet, so this command makes up both:

```sh
node -e "import('./test/stories.ts').then((m) => { m.plantStory('/tmp/films'); m.plantStory('/tmp/films', { wide: true }) })"
```

Take them in from `/tmp/films/videos/Projects` with **All films → Bring in a film folder**.

## Making films
- [x] Forty looks with playable previews, in families, with a search. The families Miniature sets, Maps, Charts and Cutaways are complete
- [~] Sets with real light: twenty-four of the looks, among them the cut-outs of Collage desk. Drawn and tested without Claude, not yet in a film that Claude made
- [x] Small 3D sets with a moving camera, cartoon people and animals
- [x] Lines redrawn by hand in pencil, chalk, marker and pen
- [x] Paper theatre: cut-paper sets, jointed puppets, captions on paper slips
- [x] Hands that reach the exact point they touch
- [x] Held drawings with a camera that moves smoothly
- [~] Real maps of any place in every look, with a route that follows the voice. Drawn and tested without Claude, not yet in a film that Claude made
- [x] Music written for each film and played by a sampled band, or a track of your own
- [x] Sounds built for each moment from real recordings
- [x] Captions that light up the word being said, timed by the pauses of the recording, and date chips
- [x] Scenes that wait for a word of the voice, and music that makes room for it
- [x] Reference pictures for Claude to draw from, with any picture program, never shown in the film
- [x] Looks told by a voice switch narration on by themselves
- [x] Storyboard first, then scenes appearing one by one
- [~] Stories to choose from, for someone who has none
- [~] A short idea is shown as a plan first. Notes change the plan alone, and nothing is drawn before **Draw the film**
- [~] A finished script keeps its words and is drawn at once
- [x] Every new film opens on a hook, or it is not drawn
- [~] A new film is compared with the last eight: title, first words, opening, story and ending. Too close goes back to Claude twice, then the film is made with a note. Tested with the stand-in, not with the real Claude
- [x] Automatic checks, up to two repair rounds, a review of real frames
- [x] Directions for one scene or the whole film, redraw, add a scene
- [x] Stop, continue, and recovery after a crash or a killed app
- [x] Clear message when the plan limit is reached
- [~] Whole-film directions: tested with the stand-in, not with the real Claude

## Title bar, on a real desktop

The hidden screen of the tests has no window manager. What is ticked here was tried with a made-up mouse on a hidden GNOME desktop with Wayland, the rest needs a person.

- [x] Dragging an empty place of the bar moves the window. A double click fills the screen, and the next one brings the window back
- [~] The window has its shadow, and can be resized at every edge and corner. Try each session that the login screen offers, because the app gets its edges in a different way in each
- [x] Minimise, fill the screen and close stand on the side where this computer has them
- [~] Closing asks first while Claude is drawing, an export is running or films are being moved
- [~] Full screen covers everything, and Esc brings the window back as it was
- [x] **Settings → Workspace → Title bar** gives the bar back to the computer, from the next start

## Around every film
- [x] The side bar shows each film with its picture and its length, or how far it is. Ctrl+B folds it to the pictures, its edge makes it wider, and in a narrow window it folds by itself
- [x] Claude's progress always stands in the lower left corner: what is being done and what is left. A press leads to the scene, **Details** shows the technical log, and **Stop** ends the work
- [x] After a scene was drawn again, the same corner says what was done, with **Undo**
- [x] A band above the film shows what waits for you: a plan, a question from Claude with its answers, or work that stopped
- [x] Find anything (Ctrl+K) finds scenes, spoken words, films and things to do
- [x] The menu of the film renames it, keeps a version, goes back to an earlier one, and shows everything said so far
- [x] Undo and redo take every edit back and forth
- [x] At 1080×680, 1366×768 and 1920×1080 nothing is cut off, and the film stays large

## Director
- [x] Going from mode to mode and to the Studio keeps the film, the scene, the moment and what is being written, and a film that plays goes on playing. The picture glides there in one piece
- [x] Each film opens the way it was left. A new one opens the way **Settings → Workspace** says, and one that is still being drawn opens in Director
- [x] Scenes that are planned, being drawn or failed look different from finished ones. A film without a voice shows what happens instead of what is said
- [x] The menu of a scene is the same in every mode: play, note, draw again, earlier versions, rename, what is said, duplicate, add a scene, cut, move, save to the library, bin, delete
- [x] Every mode has one row to play the film: the scene before and after, the time, only this scene, sound, full screen

### Point and Say
- [x] The film is as large as the window allows, with the line, the row of scenes and your notes around it
- [x] The part under the pointer shows its name. A click stops the film and opens a note there, and a drag marks an area
- [x] The note offers the parts that lie there to choose from, or just the spot
- [x] Pins come and go with their moment. They stand on the picture and on the line
- [x] In the wide film the row shows the names of the chapters

### Marked Script
- [x] Words are underlined as they are said, the page follows the film, and a click on a word goes to its moment
- [x] A drag across words marks them, and a line drawn on the picture marks what is inside it. The note stands in the margin beside it, and no note covers another
- [x] A scene that was changed is on a coloured page with a star
- [x] A word can be found (Ctrl+F), and the whole script copied
- [x] In the wide film, tabs lead to the chapters, and the scenes of the chapter lie under the film as prints. The ruler shows the film, the chapter or the scene

### Cutting Room
- [x] A strip is as long as its scene lasts. It swings when it is touched, and then hangs still
- [x] A click on a strip goes to that moment. A drag takes it to another place, to another chapter or into the bin
- [x] Scenes that are not drawn yet hang there as paper tags
- [x] In the wide film one chapter hangs there and the others are rolled up. A press opens one. The ruler shows the film, the chapter or the scene

## Notes, from writing to undo
- [x] A note can be about a place, an area, a part, words, a drawn line, a moment or the whole film. Written in one mode, it is there in the others and in the Studio
- [x] Quick wishes are added to the text. Pictures and texts can be attached, six at most
- [x] A note can be changed and deleted until it is sent, and one without words goes away
- [x] All notes are sent together, first the whole film, then scene by scene. More can be written and sent meanwhile
- [x] Each note says whether it waits, is being drawn, is done or did not work, with what Claude said or why
- [x] **Before** shows the earlier drawing as long as it is held. **Undo** brings it back, and **Put back** takes the new one again
- [x] **Ask again** opens a note once more, and **Clear** takes it off the list. The film stays as it is
- [x] A note that fails does not hold up the rest, and **Try again** sends it once more
- [x] Stop takes back what waits, and the scene in work stays as it was
- [~] A question from Claude holds up everything until it is answered or put away
- [x] After closing the app, and after killing it, every note is there, also a half-written one
- [x] Undo and redo leave the notes alone

## Cutting and the bin
- [x] A scene is cut with the scissors (C) in the Cutting Room, and at the playhead (S) there and in the Studio
- [x] Picture and voice run on over the cut as if there was none, also in the exported video. A caption that lies over the cut becomes two, each with the words of its half
- [x] Both halves show small pictures of their own stretch, and a note goes along with its half
- [x] In the Studio the beginning of a scene is trimmed at its left edge, or with **Skip from its beginning**, and can be given back
- [x] The bin takes a scene out of the film with its sounds: drop the strip on it, press Delete, or use the button. **Bring back** puts it in its old place
- [x] Deleting for good asks first, and even that can be undone while the film is open
- [x] A change that pulls the voice away from the picture says so, with a way back
- [x] Undo makes one scene of two again
- [x] A cut scene that Claude draws again still shows its own stretch

## Studio

### Timeline
- [x] Six tracks: scenes, visual layers, text and captions, narration, music, sound effects. Each has its name, icon and colour, and clips that overlap lie below each other
- [x] Scenes are dragged to another place, with a line where they land. Their length changes at the right edge
- [x] Sounds, captions, titles and pictures are moved, and made shorter or longer at both ends. They snap to other clips and to the playhead, and the switch for that is remembered
- [x] Split, duplicate, copy, paste and delete work with keys, in the menus and with a right click
- [x] Sounds show their real waves. The volume is a line on the clip, and the fades are handles at its corners
- [x] A double click on a caption or a title lets you type there
- [x] Every track but the scenes can be muted or hidden
- [x] Titles, captions, pictures, sounds, recordings and spoken lines are added at the playhead, and music at the beginning. Media from the library can also be dropped on the timeline
- [x] It zooms with Ctrl and the wheel, the slider and the buttons, and stays quick in the wide film. **Fit the whole film** goes back
- [x] The ruler and the playhead lead to any moment, and the ruler shows chapters and notes

### Inspector
- [x] It follows what is selected. A locked part can only be shown and hidden
- [x] Scene: name, length, what is skipped, slow down or hold the end, words, every transition, background, description, draw again, earlier versions
- [x] Part of a scene: words, font, weight, size, place, scale, rotation, opacity, colours, brightness, contrast, saturation, tint, entrance, and back to how it was drawn
- [x] Title or picture over the film: words, font, weight, size, alignment, place, width, rotation, opacity, colours, entrance, time
- [x] Sound: volume, fades, mute, room for the voice, start, end, what is skipped, follow the scene, speed, normalize, reduce noise
- [x] Caption: words, time, and the style of all captions
- [x] Film: frames a second, loudness
- [x] **Ask Claude** is about what is selected: the part, the scene, the film, the music or the sounds. What was typed stays when something else is selected

### Picture and panels
- [~] Handles move, size and turn a part. Shift keeps it straight or turns it in steps, and the arrow keys move it
- [x] Outlines, safe area guides, zoom, moving the picture, exact time, speed
- [x] Panels for scenes, script, media, layers, audio and assets. Layers are renamed, locked and hidden, and those over the film change their order
- [x] New music and new sounds, and **Fit them to the cut again**
- [x] Panels resize and fold, and stay that way
- [x] Each film that was opened has a tab, and comes back at the moment it was left
- [x] Dark colours, and colours like the computer, can also be switched on and off in the **View** menu

## Pages
- [x] All films: a card for each film with how far it is. Moving over it goes through its pictures, a right click opens its menu, and deleting asks first
- [x] All films says so when the drive with the films is not connected, and finds them again
- [x] New film: story, look, length and shape on one page, more settings folded away. It is the first page when there is no film yet, and says so when Claude Code is missing or nobody is signed in
- [~] Looks: every example moves and can be heard, and **Use this look** begins a film with it
- [~] Library: music, sound effects, recordings and pictures can be taken in, and sounds can be heard. Saved scenes are there too. What is your own is removed after a question
- [x] Settings: every choice on its nine pages is kept and does what it says. Those under **Workspace** say where films open, the way of directing, and whether the app is light or dark
- [x] Raw material is listed by project under **Settings → Storage**, and deleted only after a warning
- [x] Export: the film, all choices, and beside them the words and the cover for the post, which can be changed. Then the real progress, and the result with its checks. A long folder name stays inside the page, and the film can be edited meanwhile
- [x] Every page can be read in the light and in the dark colours of each mode

## Light and dark
- [x] All four modes have a light and a dark version, and moving between them never changes from one to the other
- [x] **Settings → Workspace → Colours** is System, Light or Dark. System follows the computer, also while the app is open, and says what the computer is set to
- [x] Light stays light on a dark computer, and dark stays dark on a light one, also the lists and dialogs that the system draws
- [x] The window opens in its own colours, without a flash of the others

## Keyboard only
- [x] Tab reaches everything on the screen, and shows where it is
- [~] Every shortcut under **Settings → Shortcuts** does what it says there. While you type, the keys belong to the text
- [x] Point and Say: N writes a note for this moment, and its menu names the part it is about
- [x] Marked Script: the arrow keys choose words, Shift takes more of them, N marks them
- [x] Cutting Room: Tab goes from strip to strip, Alt and an arrow key moves one, Delete puts it into the bin
- [~] Studio: Alt and an arrow key moves a clip by a frame, with Shift by half a second. Arrow keys also move the edges of the panels
- [x] Esc closes what is open, and the keyboard goes on where it was

## Less motion
- [x] With **Settings → Workspace → Movement in the app → Less**, or when the computer asks for it, the film is in its new place at once, strips hang still, and the examples of the looks wait for a press on play
- [~] The films themselves keep all their motion
- [~] Nothing in the app moves while its window cannot be seen

## Sound
- [x] 336 real recordings in the library, to place by hand
- [x] Import WAV, MP3, M4A, OGG
- [x] Volume, fades, speed, noise reduction, mute, waveforms, steady loudness on export
- [x] Voice through any local program
- [x] Other words for the voice of one scene, spoken and captioned again without Claude. The scene gets longer if they need it, and one undo takes it all back
- [ ] Listening to it all with human ears

## Export
- [x] 1080p and 720p, 24, 30 and 60 frames a second, tall, wide and square, or another shape than the film was made in
- [x] A size estimate for each look, checked against the five example films
- [x] Real progress, cancel, clean-up, never overwrites
- [x] Cover and words for the post next to the video, with a reminder about the AI label
- [~] The words themselves: written by the stand-in so far, not by the real Claude
- [x] Frame count, length and picture checked after every export
- [x] Encoding with the device's video chip, tried before every export, with a way on when it fails: NVIDIA and Intel on Linux
- [~] Other chips: AMD, small ARM boards, Windows and Mac. Written from the documentation, none of them tried
- [~] 25 and 50 frames a second, 4:5

## Projects and settings
- [x] Save, reopen, rename, duplicate, delete after asking, import
- [x] Library of music, effects, voice, pictures and scenes
- [x] Settings for storage, new films, export, workspace, Claude, voice and performance, plus shortcuts and help
- [x] Choose where exported videos and films are kept, and bring the films along safely
- [~] Signing in to Claude Code from Settings: built, not tried, because this computer was already signed in

## Safety
- [x] No shell or web for Claude, confined to its folder, no bypass mode
- [x] Scenes cannot reach the network, Node, files, other films or the window
- [x] Every request checked for sender and shape
- [x] Pages locked in by the system: always on, checked in the packaged program

## Shipping
- [x] `.deb` built, packaged program tested
- [~] Installing the new `.deb`: unpacked and run, not installed yet
- [ ] Windows, macOS, automatic updates, signing
