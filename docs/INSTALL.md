# Install, develop, package

## What you need

| | |
|---|---|
| System | Linux, 64-bit. Built and tested on Ubuntu 24.04 with a normal desktop |
| Claude Code | Recent version, signed in with your own account. `claude --version` should answer. The app tells you if it is too old |
| ffmpeg | `sudo apt install ffmpeg`. The `.deb` asks for it by itself |
| Node.js | 24 or newer, only to build or develop |

## Install the package

```sh
git clone https://github.com/yaaper/frame-studio.git
cd frame-studio
npm install
npm run package:linux
sudo apt install ./release/reel-maker_0.1.0_amd64.deb
```

The package is about 112 MB and also installs the rule Ubuntu needs to let the app lock scenes in. Remove it with `sudo apt remove reel-maker`. Your films stay.

## Run from this folder

```sh
npm install
npm run build
npm start
```

Ubuntu 24.04 lets a program lock its pages in only if one helper file belongs to the system. `npm start` checks for this, and if it is missing prints the exact command and stops:

```sh
sudo chown root:root node_modules/electron/dist/chrome-sandbox
sudo chmod 4755 node_modules/electron/dist/chrome-sandbox
```

You need this once, and again after `npm install` replaces the runtime. The app is never started without its lock on your behalf, because films are code that Claude wrote.

## Where things are kept

| | |
|---|---|
| Exported videos | `~/Videos/Reel Maker/Exports` |
| Films | `~/Videos/Reel Maker/Projects`, one folder each. Copy or back them up like any folder |
| Settings, library, log | `~/.config/Reel Maker` |

Change the first two in **Settings → Storage**. An external drive works.

- **Exported videos:** new ones go to the new folder. Earlier ones stay where they are.
- **Films:** you choose whether they come along. To another disk they are copied and compared first, and the originals are removed only when every film has arrived. Stopping, a full disk or a crash leaves them where they were.
- If the folder already holds other files, the films get a folder of their own inside it.
- If the drive is not connected, the app says so and makes nothing new in its place.

## Voice (optional)

Any speech program on your computer works. In **Settings → Voice** enter its command, with `{out}` where the WAV file goes. The words arrive on standard input and are never run through a shell.

## Develop

```sh
npm run dev          # live reload; needs the same setup step
npm run typecheck
npm test             # 33 unit tests, under a second
npm run test:app     # 85 tests that drive the real app
node test/ui-check.ts     # layout, names, target sizes and contrast on every screen
node test/examples.ts     # opens the examples and compares export with preview
npm run bench
```

App tests open on an invisible display (`sudo apt install xvfb`) with the sound off, so they do not cover your screen, catch your typing or play anything. The benchmark uses the real graphics card without any screen. They use a stand-in for Claude Code and never spend your plan. `REEL_DISPLAY=real` shows the windows.

`node test/make-film.ts <folder> <brief.json>` makes a film with the real Claude Code and prints every step. **That one uses your plan.**

After the setup step you can test a packaged build with the system lock on:

```sh
REEL_SANDBOX=1 REEL_APP=$PWD/release/linux-unpacked/reel-maker node test/smoke.ts
```

(For the unpacked build, apply the two commands above to `release/linux-unpacked/chrome-sandbox`.)

## Remaking what ships with the app

`npm run assets` makes the music and sounds. `npm run previews` redraws the examples on the Looks page. `npm run notices` rewrites the licence file. `scripts/make-icons.mjs` draws the icon.

## Windows

`npm run package:win` is configured but has never been run.
