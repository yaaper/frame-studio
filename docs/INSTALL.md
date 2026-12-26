# Install, develop, package

## What you need

| | |
|---|---|
| System | Linux, 64-bit. Built and tested on Ubuntu 24.04 with a normal desktop |
| Claude Code | Recent version, signed in with your own account. `claude --version` should answer. The app tells you if it is too old |
| ffmpeg | `sudo apt install ffmpeg`. The `.deb` asks for it by itself |
| For fast exports | The normal driver of your graphics card or graphics chip. The app finds the video chip by itself. **Settings → Help → Check this computer** says which one it uses. Without one it works too, only slower |
| To build | Node.js 24, Rust 1.90 or newer, and `sudo apt install libwebkit2gtk-4.1-dev librsvg2-dev` |

## Install the package

```sh
git clone https://github.com/yaaper/frame-studio.git
cd frame-studio
npm install
npm run package:linux
sudo apt install "./engine/target/release/bundle/deb/Frame Studio_0.3.0_amd64.deb"
```

The package is about 18 MB. It brings the rule Ubuntu needs to let the app lock scenes in, and replaces version 0.1.0 (`reel-maker`). Remove it with `sudo apt remove frame-studio`. Your films stay.

## Run from this folder

```sh
npm install
npm start
```

Ubuntu 24.04 lets a program lock its pages in only if a rule names it. If the app says so and does not start, set the rule for this folder once:

```sh
sed "s|/usr/bin/reel-maker|$PWD/engine/target/debug/reel-maker|; s|profile frame-studio|profile frame-studio-dev|" engine/linux/apparmor | sudo tee /etc/apparmor.d/frame-studio-dev
sudo apparmor_parser -r /etc/apparmor.d/frame-studio-dev
```

The app never starts without its lock, because films are code that Claude wrote.

## Where things are kept

| | |
|---|---|
| Exported videos | `~/Videos/Reel Maker/Exports` |
| Films | `~/Videos/Reel Maker/Projects`, one folder each. Copy or back them up like any folder |
| Settings, library, log | `~/.config/Reel Maker` |

Change the first two in **Settings → Storage**. An external drive works.

- **Exported videos:** new ones go to the new folder. Earlier ones stay where they are.
- **Films:** you choose whether they come along. To another disk they are copied and compared first, and the originals are removed only when every film has arrived. Stopping, a full disk or a crash leaves them where they were.
- **Raw material:** what a film was made from lies in its folder under `raw`. It takes the most room. **Settings → Storage → Raw material** shows how much, and deletes it for the films you choose. The films stay.
- If the folder already holds other files, the films get a folder of their own inside it.
- If the drive is not connected, the app says so and makes nothing new in its place.

## Voice (optional)

Any speech program on your computer works. In **Settings → Voice and pictures** enter its command, with `{out}` where the WAV file goes. The words arrive on standard input and are never run through a shell.

Captions, music and the drawings follow the pauses of the recording, so nothing else has to be set up for that.

## Reference pictures (optional)

Any program that can draw a picture from a description works. In **Settings → Voice and pictures** enter its command, with `{out}` where the PNG goes. The description arrives on standard input. If the program can also redraw a picture as SVG, add `{from}`: it is then called a second time for people and props, with `{out}` ending in `.svg` and `{from}` naming the PNG. Then switch on **Reference pictures** when you create a film, or for every new film under **Settings → New films**.

A program that uses an online service sends the descriptions there.

## Develop

```sh
npm run dev          # live reload
npm run typecheck
npm test             # window and engine, a few seconds after building
npm run test:draw    # scenes and exports in the real page engine
npm run test:app     # 93 tests that drive the real app
node test/ui-check.ts     # layout, names, target sizes and contrast on every screen
node test/examples.ts     # opens the examples and compares export with preview
node test/smoke.ts        # one full trip, and whether the pages are really locked in
npm run bench             # needs the optimised build: npx tauri build --no-bundle
```

App tests need `sudo apt install xvfb webkit2gtk-driver`. They open on an invisible display and have no way to a sound output, so they do not cover your screen, catch your typing, play anything, or change how loud other programs are. They use a stand-in for Claude Code and never spend your plan. `REEL_DISPLAY=real` shows the windows, and `REEL_APP=/usr/bin/reel-maker` tries the installed program.

The hidden display has no graphics card. To measure with yours, without anything on your screen, start a hidden desktop first:

```sh
export XDG_RUNTIME_DIR=$(mktemp -d)
dbus-run-session -- sh -c 'gnome-shell --headless --wayland --no-x11 --wayland-display=hidden --virtual-monitor 1920x2000 & sleep 4; REEL_DISPLAY=hidden npm run bench; kill $!'
```

`node test/make-film.ts <folder> <brief.json>` makes a film with the real Claude Code and prints every step. **That one uses your plan.**

## Remaking what ships with the app

`npm run assets` makes the music and sounds. `npm run previews` redraws the examples on the Looks page. `npm run notices` rewrites the licence file. `npx tauri icon src/renderer/public/icon.svg` draws the icons.

## Other systems

Only Linux works today. The engine is written so that one file, `engine/src/canvas_linux.rs`, has to be written again for another system: a page that is never shown and hands over exact frames.
