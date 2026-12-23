# Frame Studio

Write a story. Claude draws it as a short vertical film, scene by scene, on your own computer. Then direct it in plain words, or edit it by hand on a timeline, and export an MP4.

- **Seven looks:** Cartoon world, Stickman, Ink line, Pencil sketch, Chalkboard, Silhouette, Kinetic type
- **Director:** watch the film as a living filmstrip, or lay the whole of it out on a storyboard, and say what should change
- **Editor:** the same film with layers, an inspector, a six-track timeline and handles on everything in the picture
- **Local:** films are ordinary folders, kept where you choose, on an external drive too. The only thing that goes online is your own Claude Code

## Install

You need Linux (built and tested on Ubuntu 24.04), [Claude Code](https://code.claude.com/docs) signed in with your own account, and `ffmpeg`.

```sh
git clone https://github.com/yaaper/frame-studio.git
cd frame-studio
npm install
npm run package:linux
sudo apt install ./release/reel-maker_0.1.0_amd64.deb
```

Then open **Frame Studio** from the applications menu. To run it from this folder instead, see [docs/INSTALL.md](docs/INSTALL.md): it needs one setup step first.

The package, its command and its data folders keep the name `reel-maker`, so an update replaces the earlier version and finds every film.

## Look around

Five finished films are in [`examples/`](examples), each as an MP4 and as a project you can open: **Projects → Import a project folder**.

| Film | Look | Length |
|---|---|---|
| Kindness comes full circle | Ink line | 34 s |
| The cost of procrastination | Kinetic type | 30 s |
| The last train | Silhouette | 45 s |
| The Strangest Marathon | Cartoon world | 30 s |
| The 3 AM Cringe Replay | Stickman | 15 s |

All five were made by the app from a written story. One scene of the first film was then changed with a single direction, and its caption was moved.

## Documents

- [INSTALL](docs/INSTALL.md): running, developing, packaging, setting up a voice
- [ARCHITECTURE](docs/ARCHITECTURE.md): how the parts fit, and how scenes are kept locked in
- [CLAUDE-INTEGRATION](docs/CLAUDE-INTEGRATION.md): exactly how Claude Code is started and what it can reach
- [RESULTS](docs/RESULTS.md): tests, measurements and known limits
- [CHECKLIST](docs/CHECKLIST.md): what is done and what is not
- [Third-party notices](THIRD-PARTY-NOTICES.md): licences that have to travel with the app
