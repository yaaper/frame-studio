# Claude Code

The app has one provider: the official, unmodified `claude` program on your computer, with your own sign-in and your own plan. `engine/src/claude.rs` starts it, and `agent.rs` reads what it says.

## How it is found

An app opened from the menu does not get the folders a terminal adds to `PATH`. So the app looks in `PATH`, then where installers usually put programs (npm, pnpm, Yarn, Bun, Volta, nvm, fnm, asdf, mise, Homebrew), and at last asks your own shell. **Settings → Claude → Choose** points to a program anywhere else.

## How it is started

```
claude -p --output-format stream-json --verbose --include-partial-messages
       --restricted --strict-mcp-config
       --tools Read,Write,Edit,Glob,Grep,Skill
       --permission-mode acceptEdits --permission-prompts none
       --plugin-dir <app>/plugin
       [--model …] [--resume <session>]
```

The instruction goes in on standard input. The working folder is `stage/` inside the project.

| Choice | Why |
|---|---|
| `--restricted` | File tools reach only the working folder. Personal settings, hooks and other plugins are not loaded |
| Tool list | It can read and write files. There is no shell and no web. One step is different: while a script is checked, `WebSearch` is added, unless **Research on the web** is off. That step runs in an empty temporary folder, sees no film, and cannot open pages, only search |
| `--strict-mcp-config` | None of your connected services take part |
| `acceptEdits` | Lets it write inside `stage/` without asking for each file |
| `--permission-prompts none` | Anything else is refused, not approved. The app never uses a bypass mode |

`stage/` is a working copy. Finished files are checked and copied into the film's history. Claude never writes to the film itself.

## What the app never does

It does not read, copy or store tokens or credential files. Signing in is Claude Code's own `auth login`. The app only asks for `auth status`, to show whether you are signed in and on which plan. There is no proxy, no shared account and no way around limits. When the plan's limit is reached, the app says so and keeps what is finished.

## What leaves the computer

What Claude Code sends when it works: the story, the directions, the files in `stage/`, and small sheets of rendered frames during review. When a new film is planned, also the titles, first words and story shapes of your last eight films, so that the new one can be different. The app itself contacts nothing. When a script is checked with **Research on the web** on, Claude's searches are made from the story. If you have typed in results, the titles, first words and numbers of up to twelve films are sent along for a check, a plan and ideas.

With reference pictures switched on, the descriptions Claude wrote for them go to the picture program you set up, and to whatever service that program uses. Claude Code then also reads the finished pictures.

## Following the work

`agent.rs` turns the program's output into plain events: which file is being written, when it is done, what was refused. The activity line comes only from these. There are no made-up percentages.

- **Stop** ends the whole process group. Finished scenes stay
- **Continue** draws only what is missing, in the same session if it still exists
- **Silence** of five minutes ends the run with a message. During normal work something arrives every few seconds
- **Raw output** is kept in the project's `logs/` folder and shown under **Details**, beside what Claude is doing

## Skills

`resources/plugin/` holds short guides that Claude reads as it needs them: storytelling, the hook, short-form pacing, the words for a post, creative direction, the rules for scene files, motion, sound, review, reference pictures, the check of a script, and one for each look.

## Cost

A film is one storyboard, one drawing run and one review. The examples took 7 to 14 minutes each. Turn off **Review every film before it is done** under **Settings → Claude** for a cheaper, rougher result. A direction for one scene is one short run.
