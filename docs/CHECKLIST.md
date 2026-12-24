# Checklist

`[x]` works and was tested. `[~]` built, but not fully tested. `[ ]` not done.

## Making films
- [x] Story form with length, and extra settings folded away
- [x] Eight looks with playable previews
- [x] Small 3D sets with a moving camera, cartoon people and animals
- [x] Lines redrawn by hand in pencil, chalk, marker and pen
- [x] Paper theatre: cut-paper sets, jointed puppets, captions on paper slips
- [x] Hands that reach the exact point they touch
- [x] Music written for each film and played by a sampled band, or a track of your own
- [x] Sounds built for each moment from real recordings
- [x] Captions that light up the word being said, timed by the pauses of the recording, and date chips
- [x] Scenes that wait for a word of the voice, and music that makes room for it
- [x] Reference pictures for Claude to draw from, with any picture program, never shown in the film
- [x] Looks told by a voice switch narration on by themselves
- [x] Storyboard first, then scenes appearing one by one
- [x] Every new film opens on a hook, or it is not drawn
- [~] A new film is compared with the last eight: title, first words, opening, story and ending. Too close goes back to Claude twice, then the film is made with a note. Tested with the stand-in, not with the real Claude
- [x] Automatic checks, up to two repair rounds, a review of real frames
- [x] Directions for one scene or the whole film, redraw, add a scene
- [x] Stop, continue, and recovery after a crash or a killed app
- [x] Clear message when the plan limit is reached
- [~] Whole-film directions: tested with the stand-in, not with the real Claude

## Editing
- [x] Director and Editor on one state, keeping selection and playhead, without loading the film again
- [x] Living filmstrip: live scene in the middle, neighbours dimmed, arrows, keys, swipe, segments, many scenes
- [x] Storyboard: reorder, add between, rename, duplicate, length, delete with undo, remembered for each film
- [x] Directions for a part, a scene or the film, with attachments, questions from Claude, and a way back
- [x] Editor panels that resize and fold away, an inspector that follows the selection, six tracks
- [x] Split, snap, lock, hide, rotate, guides, zoom, full screen
- [x] Reorder, trim, duplicate, delete, transitions
- [x] Move, resize, recolour and hide parts of a scene
- [x] Titles, captions, pictures
- [x] Undo, redo, scene versions, earlier versions of the film

## Sound
- [x] 22 original sounds and three music tracks
- [x] Import WAV, MP3, M4A, OGG
- [x] Volume, fades, speed, noise reduction, mute, waveforms, steady loudness on export
- [x] Voice through any local program
- [ ] Listening to it all with human ears

## Export
- [x] 1080p and 720p, 24, 30 and 60 frames a second, tall, wide and square, or another shape than the film was made in
- [x] A size estimate for each look, checked against the five example films
- [x] Real progress, cancel, clean-up, never overwrites
- [x] Cover and words for the post next to the video, changed in the export window, with a reminder about the AI label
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
