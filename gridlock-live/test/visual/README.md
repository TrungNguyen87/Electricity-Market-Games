# Visual QA harness

Starts a throw-away GridLock Live server, a host page and a roster of phones (default **3 Household + 2 Producer + 1 Guardian**),
plays the game forward and writes screenshots + a console report. It exists so every engineer can *look* at their screen in
seconds. No dependencies beyond the preinstalled Playwright + Chromium and the `ws` package already in `node_modules`.

```
cd gridlock-live
node test/visual/shoot.mjs --level 1 --out /tmp/mine/l1          # whole level 1, dark, ~7 s
node test/visual/shoot.mjs --level 3 --phase INTRADAY --role HOUSEHOLD --out /tmp/mine/bazaar     # ~4 s
```

**Always pass your own `--out`** when several people work in parallel (the default is a fresh
`test/visual/out/<timestamp>-<pid>/`, git-ignored). The server port is random (4300-4899) and the server is killed on exit,
on Ctrl-C and when the process dies.

## Flags

| flag | meaning |
|---|---|
| `--out DIR` | output directory |
| `--level 1..4` / `all` | level to play (default 1). With `--phase` and no `--level` the lowest level that has that phase is used (`--phase LIVE` -> 2, `INTRADAY` -> 3, `GOPACS` -> 4). `all` plays 1-4 and FINAL (~40 s, ~130 PNGs) |
| `--phase P` | photograph only this phase: `LOBBY BRIEF PLAN CLEARING INTRADAY GOPACS LIVE RESULTS FINAL`. Earlier phases are still played through (hook runs, no PNGs) |
| `--role R[,R]` | what to photograph: `HOUSEHOLD PRODUCER GUARDIAN host` (default: host + one phone per role) |
| `--roles LIST` | the roster, e.g. `HOUSEHOLD,HOUSEHOLD,PRODUCER,GUARDIAN` or `3H,2P,1G` or `HOUSEHOLD*3,GUARDIAN` |
| `--theme dark\|light` | sets `colorScheme` **and** `<html data-theme>` |
| `--viewport V` | `phone` 390x844 (mobile + touch) · `tablet` 820x1180 · `host` 1920x1080 · `WxH`. Applies to the phones (and to the host when `--role host`) |
| `--host-viewport V` | force the host page size (e.g. `tablet` to check the projector layout on an iPad) |
| `--scale 1\|2` | `deviceScaleFactor` (use 2 for polish checks) |
| `--reduced-motion` | `prefers-reduced-motion: reduce`; files get the `-rm` suffix |
| `--hook FILE.mjs` | run your code at every phase, before the screenshots (below) |
| `--full-page` | full scroll height instead of the visible viewport |
| `--audit` | report-only a11y spot checks per screenshot: tap targets < 44 px (phones), text < 14 px (phones) / < 18 px (host), horizontal overflow. Details in `console.json -> shots[].audit` |
| `--lenient` | ignore 404s of `/assets/*` and `*.js` / `*.css` (placeholders that do not exist yet) |
| `--settle MS` | wait before every screenshot (default 800, 250 with `--reduced-motion`). On top of that the harness waits for fonts, images and *finite* CSS animations/transitions (infinite ambient loops are ignored) |
| `--settle-for P=MS,..` | per-phase override for long JS-driven reveals, e.g. `CLEARING=6000,RESULTS=22000` |
| `--anim-cap MS` | longest wait for finite animations (default 5000) |
| `--slots 0,1,2,3` | which LIVE slots to photograph (default all four) |
| `--freeze` | Playwright `animations:'disabled'` (finish finite / cancel infinite animations) for pixel-stable PNGs |
| `--timeout SEC` | hard limit for the whole run (150; 420 for `--level all`) |
| `--port N` / `--quiet` / `--help` | fixed port / only the final summary / usage |

## Output

`L{level}-{PHASE}-{role|host}-{theme}[-rm].png` - roles are **lower case**: `L1-PLAN-household-dark.png`,
`L3-INTRADAY-host-light-rm.png`. Notes:

* the lobby is level 0 (`L0-LOBBY-host-dark.png`), and is photographed by default only for level 1 (or `--level all`);
* LIVE has four slots: slot 0 uses the plain name (`L3-LIVE-household-dark.png`), later slots add `-s1 -s2 -s3`
  (`L3-LIVE-s2-host-dark.png`);
* `FINAL` is reported as level 4 (`L4-FINAL-host-dark.png`);
* a phase the engine skips (GOPACS opens only when a cable is overloaded) produces no PNG and a `NOT REACHED` line.

`console.json`: `exitCode`, `counts`, `failures`, `warnings`, every console `entries[]` (pageerror, console.error/warning,
requestfailed, HTTP >= 400, websocket errors, dialogs), `steps[]` (phases played, with timing), `notes[]` and `shots[]`
(file, level, phase, slot, target, plus `meta`: applied theme, DOM node count, horizontal overflow, current state, `warnings[]`
such as "blank screen", "a view threw", "phone shows another phase/role", "horizontal overflow").

### Exit codes

| code | meaning |
|---|---|
| 0 | clean |
| 1 | any `pageerror`, `console.error`, failed request, HTTP >= 400 (404s of `/assets/*`, `*.js`, `*.css` are tolerated with `--lenient`; `/favicon.ico` always), WebSocket error, server-side `handler error`/`tick error`, or a hook that threw. Warnings (`console.warning`, alerts) never fail |
| 2 | harness problem: bad arguments, server did not start, a phase transition timed out, hard timeout |
| 3 | an explicitly requested `--phase` was never reached |

## Making timing deterministic

After the lobby has been photographed (with the real default timers) the harness turns **auto-advance off** and sets long
timers (`planSec` 600, `intradaySec` 300, `gopacsSec` 300, `liveSlotSec` 60) through `h:setting`, so no phase times out under
the camera. A balanced LIVE slot lasts only 4 s on the server, so on every LIVE slot the harness sends `h:time +120`
immediately. It walks forward by pressing the host's `[data-act="next"]` (a plain DOM click, so it never scrolls the side
panel) and falls back to the protocol message if the button is missing. Each time it waits until the host (via
`GL.hostApp.H.pub`, falling back to the top-bar step list) **and every phone** (via `GL.player.S`, optional) show the new phase.

## Hooks

```js
// my-hook.mjs  ->  node test/visual/shoot.mjs --level 1 --phase PLAN --hook my-hook.mjs
export async function onStart(ctx) {}            // optional: once, phones joined, still in the lobby
export async function onPhase(ctx) {             // required: at EVERY phase, right after it is reached, BEFORE the screenshots
  const { level, phase, slot, capture, host, phones, byRole, shot, send, sleep, url, code } = ctx;
  if (phase !== 'PLAN') return;
  await byRole.HOUSEHOLD[0].send({ t: 'sched', ev0: 2, ev1: 3, laundry: 2, bat: [0, 0, 0, 0], hems: null });
}
```

`ctx`:

* `level`, `phase`, `slot` (LIVE only, 0-3; the hook runs once per LIVE slot), `capture` (will this phase be photographed?
  `false` = passing through, still the place to set up state for a later phase), `theme`, `scale`, `outDir`, `roster`
* `host` - the Playwright `Page` of the host; `phones` - `[{role, name, idx, page, send(msg, waitMs=300), tap(selector), eval(fn,arg), shot(name)}]`;
  `byRole.HOUSEHOLD | PRODUCER | GUARDIAN` (also `byRole.household`) - the same objects grouped by role
* `shot(target, 'name', {fullPage})` - extra PNG into the output directory; target = phone object, Playwright page, `'host'`, `'HOUSEHOLD'`, `'PRODUCER#2'`
* `send(target, msg, {wait})` - raw protocol message as the first phone of that role (`'HOUSEHOLD'`, `'GUARDIAN#2'`) or as `'host'`
  (`send('host', {t:'h:pause', v:true})`). Uses `window.GL.player.send` / `GL.hostApp.send` and falls back to a second WebSocket.
  Waits 300 ms afterwards so the state echo reaches the pages before the screenshot.
* `sleep(ms)`, `url`, `code`, `browser`, `lib` (everything exported by `lib.mjs`), `log(...)`

A hook that throws is reported (`hook-error`, exit 1) but the run continues. `window.__GL_HARNESS === true` in every harness page.

Ready-made examples in `test/visual/hooks/`:

```
node test/visual/shoot.mjs --level 1 --phase PLAN --role HOUSEHOLD --hook test/visual/hooks/household-plan.mjs --out /tmp/mine/plan
node test/visual/shoot.mjs --level 2 --phase CLEARING --hook test/visual/hooks/fuse-trip.mjs --out /tmp/mine/fuse      # 4/3 CLACK
node test/visual/shoot.mjs --level 1 --phase CLEARING --hook test/visual/hooks/herd.mjs --out /tmp/mine/herd         # blind herding
node test/visual/shoot.mjs --level 2 --hook test/visual/hooks/workshop-levels.mjs --out /tmp/mine/workshop  # workshop state, fuel and rank checks
HEMS=trader node test/visual/shoot.mjs --level 3 --phase PLAN --hook test/visual/hooks/hems-preset.mjs --out /tmp/mine/hems
```

## Using the helpers in your own script

```js
import * as H from './test/visual/lib.mjs';
const srv = await H.startServer();                       // { url, stop() }  - random port, waits for /healthz
const browser = await H.launchBrowser();
const host = await H.openHost(browser, srv.url, { theme: 'light' });
const code = await H.getRoomCode(host);
const phone = await H.joinPhone(browser, srv.url, code, { name: 'Sanne', role: 'HOUSEHOLD' });
await H.advance(host);                                   // lobby -> BRIEF
await H.jumpToLevel(host, 3);                            // confirm() auto-accepted, lands at BRIEF
await H.waitPhase(host, 'BRIEF', { level: 3 });
await H.shot(phone, '/tmp/mine/x.png');
await browser.close(); await srv.stop();
```

Exports: `startServer, launchBrowser, openHost, joinPhone, pickRole, getRoomCode, collectConsole, classify, advance, jumpToLevel,
waitPhase, readPhase, waitPhone, freezeTimers, extendLive, hostSend, playerSend, settle, shot, pageMeta, auditPage, sleep,
resolveViewport`. Every page returned by `openHost`/`joinPhone` carries `page.glLog` (its console entries) and isolated storage
(one browser context per page = one identity).

## Selectors the harness relies on (keep them)

join `#code`, `#name`, `[data-act="join"]` · lobby `[data-act="role"][data-role]` · host `[data-act="next"]`,
`[data-act="level"][data-level]` · `#root #stage #top #side` · optional `GL.hostApp.H.pub`, `GL.player.S/send`.
