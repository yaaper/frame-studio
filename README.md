# Frame Studio

Write a story. Claude draws it as a short vertical film, scene by scene, on your own computer. Then direct it in plain words, or edit it by hand on a timeline, and export an MP4.

- **Research and check:** before anything is drawn, Claude reads your idea or script like a strict editor: the opening, the middle, the ending, whether the facts hold, and what people search for. You take the changes you like, then lock the script
- **Thirty looks** in ten families, from Living scrapbook, Chalkboard and Storybook to sets with real light and depth such as Miniature set, Night city, Clay village and Matchstick, and seven kinds of maps: War table, Front lines, Old parchment, Radar room, Metro map, Paper globe, Flyover
- **Director:** watch the film and say what should change, in one of three modes: Marked Script to mark words in the script, Cutting Room to move and cut the scenes as strips of film, Point and Say to click what bothers you in the picture. Claude works through all your notes, scene by scene
- **Studio:** the same film with layers, an inspector, a six-track timeline and handles on everything in the picture
- **Results:** type in how your finished films did, also the ones made elsewhere. The app shows which openings, stories and endings held people, and Claude learns from it when it plans the next film
- **Day and night:** every mode has a light and a dark version. The app goes with your computer, or with your own choice
- **Light:** the engine is written in Rust and uses the page engine your system already has
- **Local:** films are ordinary folders, kept where you choose, on an external drive too. The only thing that goes online is your own Claude Code. It searches the web only while it checks a script, and you can switch that off

## Install

You need Linux (built and tested on Ubuntu 24.04) and [Claude Code](https://code.claude.com/docs) signed in with your own account. To build it you also need Node.js 24, Rust, and `sudo apt install libwebkit2gtk-4.1-dev librsvg2-dev`.

```sh
git clone https://github.com/yaaper/frame-studio.git
cd frame-studio
npm install
npm run package:linux
sudo apt install "./engine/target/release/bundle/deb/Frame Studio_0.3.0_amd64.deb"
```

Then open **Frame Studio** from the applications menu. To run it from this folder instead, see [docs/INSTALL.md](docs/INSTALL.md): it can need one setup step first.

The command and the data folders keep their old names, `reel-maker` and `Reel Maker`, so an update finds every film.

## Look around

Five finished films are in [`examples/`](examples), each as an MP4 and as a project you can open: **All films → Bring in a film folder**.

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
- [CHECKLIST](docs/CHECKLIST.md): what is done and what is not, to go through before a release
- [Third-party notices](THIRD-PARTY-NOTICES.md): licences that have to travel with the app
