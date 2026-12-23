# The instruction video

`npm run video` makes the instruction video: eight chapters of about one minute, with a voice, subtitles and chapter marks. It starts the real
game, taps on real buttons and films that. So after a change in the game you make the video again with one command.

| You want | Command (in `gridlock-live/`) |
|---|---|
| everything, in `docs/videos/` | `npm run video` |
| only some chapters, and the complete video again | `npm run video -- --only auction,race` |
| a quick look at a change: one picture of every line, no film | `npm run video -- --check` |
| no voice, only the words in the picture | `npm run video -- --voice no` |
| another voice, or a slower one | `npm run video -- --voice en_US-ljspeech-high --speed 1.3` |

You get `gridlock-live.mp4` (the complete video) and one file per chapter, all with subtitles in a file with the same name (`.srt`). `docs/videos/`
is not in git, because the files are big.

## What you need, once

1. Playwright with Chromium, as for all tools in [test/visual](../visual/README.md).
2. For the voice, and for `ffmpeg` if your computer does not have it: a folder `.venv-video` in the root of the repository.

```bash
python -m venv .venv-video
```

```bash
.venv-video/bin/python -m pip install piper-tts imageio-ffmpeg
```

On Windows the second command starts with `.venv-video\Scripts\python`. The first time, the voice itself is downloaded (about 110 MB). After that
everything works without the internet: no text of yours goes to a website. Without this folder you get a video without a voice.

## The story is in one file

`script.mjs` is the only file that you change for other words or another chapter. One line of the story looks like this:

```js
await f.see('screen', 'sanne');                                        // the big screen and the phone of Sanne are in the picture
await f.say('She writes a lower number, and closes her **envelope**.', async () => {   // the words, and what happens meanwhile
  await f.tap('sanne', on('auction:write'));
});
```

- One line = one thing that you see. At most 112 letters. Words between `**` are gold.
- Numbers come from `server/rules.js`, and names of levels from the game. Never type them.
- What the players need only later is behind a title card: `f.card({ title: 'The second evening' }, async () => { ... })`. Nobody sees that work.
- A story needs a certain situation, for example *Bram misses bricks in the Night*. `fits` in `f.room({ level, fits })` says that, and the tool
  looks for a game that starts like that.

**The story can not get old without anybody noticing.** `npm test` plays it on the real game in less than a second, without a browser
(`test/video.test.js`). When a button has another name, a level gets another rule or a new level has no chapter, that test fails.

## The files

| | |
|---|---|
| `script.mjs` | the story: eight chapters |
| `film.mjs` | the words of the story: `see`, `say`, `tap`, `ring`, `press`, `card` ... |
| `camera.mjs` | plays the story in Chromium, and films it |
| `dry.mjs` | plays the story without a browser, for the test and before every filming |
| `stage.html` | the page around the game: devices, words, finger, ring, title cards |
| `voice.mjs`, `voice.py` | the voice (Piper), and the sound track |
| `make.mjs` | the command |

How the camera works: Chromium gives a picture for every change on the page, with its time (about 50 per second when something moves). The class
plays along with the scripted people of `test/people.js`. The time behind a title card is cut out. The sounds of the game are written down at the
moment that they play, and are put under the voice later.

The voice is *Cori* of [Piper](https://github.com/OHF-Voice/piper1-gpl), made from recordings in the public domain. `READ` in `voice.mjs` has the
words that an English voice reads in a wrong way, such as the name *Sanne*.
