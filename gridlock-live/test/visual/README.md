# Look at the game, and play it in a real browser

Four tools. They start their own server on a free port and stop it at the end. They need Playwright with Chromium; the game itself does not.

| You want to | Command | Time |
|---|---|---|
| play a complete game with real taps, and see whether it works | `npm run play` | about 2 minutes |
| the same, one level | `npm run play -- --level 3` | under a minute |
| ten phones on a Wi-Fi that stands still again and again | `npm run wifi` | more than a minute |
| a picture of every screen, and a list of what does not fit | `npm run shoot` | about half a minute |
| the phone screens of one role in one level | `npm run shoot -- phones --only "L3.*home"` | seconds |
| the big screen with a class of 30 | `npm run shoot -- screen --class 18+9+3` | seconds |
| the pictures of the guides and the README files again | `npm run guide` | about a minute |

Pictures are written to `test/visual/out/` (not in git), or to `--out DIR`. Only `npm run guide` writes into `docs/`.

## `npm run play`: does it really work?

`play.mjs` opens one big screen and six phones: three homes, two producers and a Guardian. They join with the form. Every action is a real tap
on a button that must be visible, enabled and not covered, and the host really presses the big button. Two of the six play dirty, one bets on
the dark. It ends with an error when a page or the server reports an error, when a button cannot be tapped, when a button moves away from under
the finger (measured without the help that Chrome gives and Safari does not), or when a phase never comes.
At the end it shows how often every button was used, and how much money everybody has.

Options: `--level N` (only this level), `--pictures no`, `--out DIR`.

## `npm run wifi`: does everybody stay in the game?

`wifi.mjs` lets ten real phone pages play on a bad Wi-Fi. The network stands still at random, most of all when somebody taps on *Join*. The
students load the page again, lock and unlock their phone and tap on what they see. The host starts levels and removes players. In every round
the Wi-Fi becomes good again. Then every phone must be up to date by itself, with exactly one seat, and it must hear the answer to a tap.

Run it after every change in how phones and server talk to each other. Options: `--rounds N`, `--seconds N` (of trouble per round), `--phones N`,
`--seed N` (the same luck again: the number is in the result).

## `npm run shoot`: how does it look?

`shoot.mjs` draws about 250 situations without waiting for a clock, and looks at every one of them: text that is cut off, text or buttons that
are too small, things outside the screen, a page that is wider than the phone, errors in the page.

- `states.mjs` plays the situations with the rules of the server: `phones()` gives what a phone knows in about 180 situations, `bigScreen()`
  gives about 75 moments of one complete game.
- `draw.mjs` shows such a situation in the real page, and holds the checks (`lookAtPhone`, `lookAtScreen`).

```
npm run shoot -- --help
npm run shoot -- --list                                   the names of all pictures
npm run shoot -- phones --size 320x640,390x844            small and normal phones
npm run shoot -- phones --only "L2-.*guardian" --theme dark
npm run shoot -- screen --screen 1366x768,1920x1080
```

The rule for sizes: on phones text of at least 14 px and buttons of at least 44 px (42 px on a phone of 320 px wide); on the big screen text of at
least 18 px at 1920 x 1080.

A new screen? Add the situation to `states.mjs`, and it is checked from then on.

## The other files

- `lib.mjs`: helpers to open the big screen and phones in a browser. `play.mjs` and the video tool in `test/video/` use them.
- `hooks/`: small scripts for the previous version of `shoot.mjs` and of the game (before December 2026). Nothing uses them any more.
