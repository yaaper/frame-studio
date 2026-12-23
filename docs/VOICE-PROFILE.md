# Voice profile: Aiden

The voice chosen for narration. It runs on your own computer, with no account and no internet connection. It is not part of the app: it lives in its own folder, and the engine starts it through **Settings → Voice**.

Measured on 23 December 2026 by the Rust engine's own profiler: Ubuntu 24.04, 13th Gen i5-13420H, 31 GB memory, RTX 4050 Laptop with 6 GB, plugged in. Everyday programs were open, so an idle computer may be faster. Every run is in [voice-profile.json](voice-profile.json).

## In short

| | |
|---|---|
| Voice | Male, American English, 24 kHz, mono |
| A seven-scene, 40-second film, as the app records it | 1 minute 41 seconds |
| The same film in one recording | 49 to 53 seconds |
| Starting up, every time | About 8 seconds |
| Graphics memory | 4.3 to 4.9 GB for one recording, 5.6 GB at the highest moment of a film. The card has 6 GB |
| Disk | 4.3 GB for the voice, 4.4 GB for the software it needs |
| Licence | Apache 2.0 |

## Speed

The voice is started fresh for every recording, as `media::speak` does it, so starting up is counted.

| | Runs | Recordings | Speech | Time | Time per second of speech |
|---|---|---|---|---|---|
| One word | 2 | 1 | 0.4 s | 8.6 to 9.1 s | Almost all starting up |
| One scene, 13 words | 3 | 1 | 4.9 s | 11.8 to 13.1 s | 2.4 to 2.7 |
| Two scenes, 28 words | 2 | 1 | 12.4 s | 20.4 to 21.9 s | 1.7 to 1.8 |
| Whole film, 83 words | 2 | 1 | 39.8 s | 49.2 to 52.7 s | 1.2 to 1.3 |
| Whole film, scene by scene | 1 | 7 | 39.8 s | 101.1 s | 2.5 |

**What this says about the engine:** `production::voice_for` starts the voice once for each scene. For this film that costs about 50 seconds, half of the wait. Starting it once and keeping it for the whole film would win most of that back.

## Load on the computer

| | One scene | Whole film, one recording | Whole film, scene by scene |
|---|---|---|---|
| Graphics memory in use, highest | 4.3 GB | 4.9 GB | 5.6 GB |
| Graphics card busy, average | 22 to 33% | 45 to 51% | 29% |
| Power, average | 27 to 30 W | 35 to 37 W | 29 W |
| Hottest | 81 to 84 °C | 88 °C | 88 °C |
| Normal memory seen, highest | 3.8 GB | 3.4 GB | 3.9 GB |

- Graphics memory is for the whole card, and 0.1 GB of it was in use before the voice started
- Normal memory is looked at about twice a second, so a short peak can be missed. The highest seen in any run was 4.4 GB
- The runs followed each other without a rest, so the later ones began on a warm card

## Quality

Checked with a small speech recogniser, which writes down what it hears. It can mishear names, so listen to those yourself.

- The full Marathon script was followed from start to end, with no lines skipped, in the take used for the film
- "Lorz", "Carvajal" and "strychnine" were misheard in that take
- The recordings made for this profile were not checked for words
- With the same words and settings, repeated recordings came out the same length
- Six tones were recorded: excited, laughing, sad, suspense, angry and deadpan. The words were right in all six. Whether they sound right is for a person to judge

## Using it in the app

In **Settings → Voice**, enter this, with the full path of the voice's own folder:

```
/path/to/voice/say.sh /dev/stdin {out}
```

A tone can follow `{out}`, in quotes: `"Dry, flat, deadpan humour."`

The profiler runs this command with the engine's own code. A whole film made inside the app with this voice has not been tried yet.

## Limits

- One recording at a time. Two together do not fit on a 6 GB card, and other programs that use the card can leave too little room
- The engine stops a recording after 3 minutes. The longest one here took 53 seconds
- Pace and tone can shift between scenes, because each is recorded separately
- Only English was tested

## Measuring again

Close other programs that use the graphics card, then:

```sh
npm run profile:voice -- '/path/to/voice/say.sh /dev/stdin {out}' "$PWD/docs/voice-profile.json"
```

It takes about 5 minutes and works with any voice command. Without the second part it prints the numbers instead of saving them. The profiler is `engine/examples/voice_profile.rs`: it uses the engine's `run` and `media` modules and is not part of the shipped app. The card is read only if it is an NVIDIA one, and normal memory only on Linux.

The exact model and versions are in `MODEL.md` in the voice's folder.
