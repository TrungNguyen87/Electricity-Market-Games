# Tutorial video director

> **The scenes in `scenes/` show the game as it was before the redesign of December 2026** (Levels 2, 3 and 4 were completely different, and
> there were no secret cards). The tool itself still works; a new video needs new scenes. Start with `scenes/_template.mjs`, and look at
> `test/visual/play.mjs` for the buttons of the new game. For a class, "🎭 Show a phone" on the big screen and the tutorials in
> `docs/tutorials/` do the same job.

Records the six captioned tutorial videos of GridLock Live (`docs/videos/`). It plays the **real game**: a real server, real
Chromium pages and a few hidden WebSocket players, filmed as one 1920x1080 "stage" page. There is no text-to-speech on the build
machine, so every video carries **burned-in captions**; an `.srt` per video and `docs/videos/narration.md` (one spoken sentence or
two per chapter) are written next to it so a human can add a voice-over later.

```
cd gridlock-live
npm run record                          # all six videos -> docs/videos/   (about 3 minutes of real time per minute of video)
npm run record -- --only 03             # one scene (id, slug or "03-household"); several: --only 01,03
npm run record -- --only 03 --fast      # dry run: no video, every pause 5x shorter; checks that the scene script still works (~40 s)
node test/video/record.mjs --help
```

**Record ONE thing at a time.** Filming is real time and the machine has few CPUs: a second browser or a test run in parallel makes
frames stutter. (`record.mjs` prints the frames per second it really received; the five-second windows should stay above ~25.)

## Options

| option | meaning |
|---|---|
| `--only 01,03` | scenes to record (ids, slugs, `smoke` = `scenes/_template.mjs`) |
| `--out DIR` | output folder (default `docs/videos`) |
| `--size 1920x1080` | encoded size. The stage is always filmed at 1920x1080; `1600x900` makes smaller files but also smaller UI text |
| `--crf 29`, `--preset slow`, `--fps 25` | x264 settings (the defaults keep every file around 4-9 MB with readable 14 px phone text) |
| `--recorder cdp\|playwright` | `cdp` (default): Chrome screencast, JPEG q90 frames encoded offline at a constant 25 fps. `playwright`: `context.recordVideo` (VP8, about 1 Mbit/s, noticeably blurrier); with it `--keep-webm` keeps the `.webm` beside the mp4 |
| `--keep-frames` | keep the JPEG frames in the scratch folder |
| `--snaps` | `d.snap('name')` in a scene saves a PNG of the whole stage (debugging, mostly with `--fast`) |
| `--scratch DIR` | scratch folder (default `$TMPDIR/gridlock-video-scratch`) |
| `--port N` | fixed server port (default random 4300-4899) |

Outputs per scene `NN-slug`: `.mp4` (H.264, yuv420p, +faststart), `.srt`, `-poster.jpg`, and one shared `manifest.json`
(`[{file, title, durationSec, sizeMB, chapters:[{t, caption, narration}], ...}]`) and `narration.md`. Re-recording one scene only
replaces that scene's entry.

## How it works

```
record.mjs     CLI. For every scene: start a throw-away server, open a browser context, run the scene, encode, write srt/poster/manifest
director.mjs   The Director API a scene is written against (below), the screencast recorder, ffmpeg/ffprobe, srt writer
stage.mjs      The stage page (HTML string): backdrop, name chip, caption bar, title/end cards, iframes for the app, panels, terminal, finger
inject.mjs     Helpers injected into EVERY frame: tap ripple, spotlight ring, "trouble" watchdog (Reconnecting banner, error cards)
layouts.mjs    host(...) / phone(...) device boxes + a safe-area check (the caption bar owns the bottom 150 px)
align.mjs      After encoding: snaps every chapter / .srt cue to the caption change that is really in the mp4 (also a CLI: node test/video/align.mjs [--check])
manifest.mjs   manifest.json + narration.md writer (shared by record.mjs and align.mjs)
kit.mjs        Scene toolbox: freezeTimers, press, joinPhone, quickJoin, addBots, quietTo, keepLive, captureNpmStart ...
bots.mjs       Hidden players: plain `ws` clients that speak the game protocol (plans, gas, offers, buys, assists ...)
scenes/*.mjs   One file per video
```

* **Every phone is on its own origin** (`127.0.0.2`, `.3`, ...; the host is `127.0.0.1`) so each phone has its own `localStorage`
  identity. The server listens on `0.0.0.0`, so all of them resolve to the same process. The server runs with
  `PUBLIC_URL=http://192.168.1.20:3000`, so the host screen and the QR code show a realistic classroom address; the phones' fake
  address bar says the same.
* **The Game Master really presses the host's buttons** (`[data-act="next"]`, `+30 s`, Pause, the Level buttons ...) with a real
  mouse click, so what you see is what the game does. Between the interesting presses a scene may use `quietTo()` /
  `hostSend()` (raw protocol messages) to get to the next state quickly: say so in the caption only when it matters.
* **Timing is deterministic.** `freezeTimers()` turns auto-advance off and makes every timer long; `keepLive()` keeps pushing a
  LIVE slot's deadline out (a slot with a shortage lasts 60 s, a balanced one only 4 s). Scenes wait on real state
  (`d.phase()`, `d.until()`), never on fixed sleeps, and then add a deliberate reading pause (`d.beat()`).
* **Host dialogs are in-page** (`#gl-modal`: "Jump to Level n?", "Back to lobby?", the Announce text box). They render on screen, so a scene
  films them for real: press the button, then `kit.confirmDialog(d)` (or `d.tap('host', '#gl-modal-ok')`); for Announce first
  `d.type('host', '#gl-modal-in', text)`. `kit.quietLevel(d, n)` jumps level and confirms in the same tick so the dialog is never filmed.
* **Captions** are shown at least 3 s (about 1 s + 1 s per 18 characters, max 8 s). `**word**` is highlighted gold, `==word==`
  green. Start times are recorded relative to the first frame and become the `.srt` and the chapter list.
* **`npm start` is real**: `captureNpmStart()` runs the genuine `npm start` on a free port, grabs its output, and only rewrites the
  port and the LAN address to `3000` / `192.168.1.20` before typing it into the terminal panel.

## Director API (what a scene calls)

```js
export default {
  id: '07', slug: 'my-scene', title: '...', subtitle: '...', chip: 'Tutorial 07 · ...', next: 'name of the next video',
  steps: 12,            // how many numbered captions the scene shows (checked: a mismatch is reported)
  posterAt: 30,         // second used for the poster JPG
  intro: '...', outro: '...',   // narration of the title card and the end card
  async run(d) { ... }
};
```

| call | what it does |
|---|---|
| `d.layout([host(x, y, 'mid', scale, label), phone('p1', x, y, scale, label, {bar:'<b>192.168.1.20:3000</b>', hidden:true})])` | place devices (viewport size x scale); calling it again slides them to the new place |
| `d.title({ setup })` | 3 s title card; `setup()` runs behind it (start the server, load pages, hidden players) |
| `d.startServer()`, `d.load('host', '/host')`, `d.load('p1', '/')` | the throw-away server and the app frames |
| `d.caption(text, { narration, min })` | next numbered caption. The previous one always stays long enough to be read |
| `d.tap(id, selector, { caption, narration, pre, post })` | scroll into view, spotlight ring, finger glides over, real click, ripple |
| `d.type(id, selector, text)` / `d.slide(id, selector, value)` / `d.drag(...)` | typing like a person / dragging a range input |
| `d.spot(id, selector, {ms})` / `d.spotArea(id, selector, {ms})` | ring around an element / around the union of the elements (an area) |
| `d.phase('PLAN', {level})`, `d.until(id, fn, arg)`, `d.hostPub()`, `d.phoneState(id)` | wait on / read real game state |
| `d.show(id, bool)`, `d.tag(id, text)`, `d.hideCoach('p1')`, `d.panel(...)`, `d.beat(sec)`, `d.interval(ms, fn)`, `d.snap(name)` | stage helpers |
| `d.bot(name, role)` / `kit.addBots(d, [[name, role], ...])` | hidden players (`bot.send({t:'sched', ...})`, `bot.S.pub`, `bot.S.me`) |
| `d.end()` | 3 s end card with "Next: ..." |

Protocol messages the bots can send (see `server/server.js`): `sched` (`ev0 ev1 laundry bat[4] hems`), `gas` (`slot n`), `autofit`,
`predict`, `lock`, `list` (`slot price`), `buy` (`id`), `prebuy`, `bounty` (`v`), `gop` (`slot`), `assist`, `reserve`.

## Adding a scene

1. Copy `scenes/_template.mjs` to `scenes/07-my-scene.mjs` (files are loaded in name order; `id` decides the title-card dots, and
   the number of dots is the number of non-`_` scenes).
2. Pick a layout from `layouts.mjs`. Keep everything above y = 926 (the director reports a device that leaves the safe area).
3. Start the room behind the title card (`d.title({ setup })`), put the camera moves in `run()`.
4. `node test/video/record.mjs --only 07 --fast --snaps --scratch /tmp/x` until it passes, look at the PNGs in `/tmp/x/07-*/`,
   then record it for real and look at frames with ffmpeg:
   `ffmpeg -ss 42 -i docs/videos/07-my-scene.mp4 -frames:v 1 f.png`.
5. Update the "next" line of the previous scene so the end cards chain.

## Things to know

* **Chapter times are measured on the finished video.** The director notes a chapter time with `Date.now()`, but the encoded timeline comes from the
  screencast frame stamps; on a loaded machine the two drift apart (up to ~1 s per 2 minutes). So `Director.encode()` runs `align.mjs`
  (looks at the caption bar of the mp4, finds every caption change, snaps each chapter to it) before it writes the `.srt` and the manifest.
  `node test/video/align.mjs --check` prints the corrections still needed for the videos in `docs/videos` (about 0 after a recording; drop `--check` to fix older files in place).
* **Known game-side name leaks, hidden in the filmed frames only.** `server/engine.js` logs "Day-ahead cleared." and uses the real grid operator
  name (`TenneT`) as the speaker of every live-grid line in the news tape and the cause-and-effect list; the in-play jargon lint only reads client
  string literals, so it does not see them. `inject.mjs` rewrites them to "cleared." / "Grid desk" in every app frame (never inside the reveal
  card, where real names belong). Fix it in the engine and the rewrite becomes a no-op.
* The Game Master card scrolls inside its frame (the tip is below the fold in the briefing); the videos hide scrollbars, so scenes scroll it
  explicitly and say so in the caption.

* Region (East/West) alternates with the player index (0 = East). In the cable scenes the hidden players are chosen so that a
  West producer curtails and East households inject; see `scenes/05-guardian.mjs` and `06-...`.
* Level 4 always adds robot households and producers if fewer than 2 humans play those roles.
* The recorder only films what changes; a very static scene shows low "delivered fps" in the report. That is not a problem: the
  encoder re-times the frames to a constant 25 fps.
* A scene that fails writes `snap-failure.png` (only with `--snaps`) and the run exits with code 1; issues found by the watchdog
  ("Reconnecting...", error cards, console errors, a click that had to bypass a covering element) are listed per scene.
