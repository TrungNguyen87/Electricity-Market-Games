# Look at the game, and play it in a real browser

Five tools. They start their own server on a free port and stop it at the end. They need Playwright with Chromium; the game itself does not.

| You want to | Command | Time |
|---|---|---|
| play a complete game with real taps, and see whether it works | `npm run play` | about 3 minutes |
| the same, one level | `npm run play -- --level trade` | under a minute |
| ten phones on a Wi-Fi that stands still again and again | `npm run wifi` | more than a minute |
| the two screens of the game master on one computer | `npm run windows` | half a minute |
| a picture of every screen, and a list of what does not fit | `npm run shoot` | about a minute |
| the phone screens of one role in one level | `npm run shoot -- phones --only "trade.*home"` | seconds |
| the big screen with a class of 30 | `npm run shoot -- screen --class 18+9+3` | seconds |
| the big screen for every class from 4 to 30 people | `npm run shoot -- screen --class all` | about 4 minutes |
| the screen of the game master | `npm run shoot -- control` | seconds |
| the pictures of the guides and the README files again | `npm run guide` | about a minute |

Pictures are written to `test/visual/out/` (not in git), or to `--out DIR`. Only `npm run guide` writes into `docs/`.

## `npm run play`: does it really work?

`play.mjs` opens one big screen and six phones: three homes, two producers and a Guardian. They join with the form. Every action is a real tap
on a button that must be visible, enabled and not covered, and the host really presses the big button. The first two levels are led from the big
screen. Then the game master connects an own phone (`/control`) and leads the rest of the game with it. Two of the six play dirty, one bets on
the dark. It ends with an error when a page or the server reports an error, when a button cannot be tapped, when a button moves away from under
the finger (measured without the help that Chrome gives and Safari does not), or when a phase never comes.
At the end it shows how often every button was used, and how much money everybody has.

Options: `--class 2+1+1` (homes + producers + Guardians, at most 6+3+2), `--level NAME` (only this level, for example `trade`; its number is good
too), `--master screen|phone|both` (who presses the big button), `--pictures no`, `--out DIR`.

## `npm run wifi`: does everybody stay in the game?

`wifi.mjs` lets ten real phone pages play on a bad Wi-Fi. The network stands still at random, most of all when somebody taps on *Join*. The
students load the page again, lock and unlock their phone and tap on what they see. The host starts levels and removes players. In every round
the Wi-Fi becomes good again. Then every phone must be up to date by itself, with exactly one seat, and it must hear the answer to a tap.

Run it after every change in how phones and server talk to each other. Options: `--rounds N`, `--seconds N` (of trouble per round), `--phones N`,
`--seed N` (the same luck again: the number is in the result).

## `npm run windows`: two screens on one computer

`windows.mjs` opens the game in a browser that thinks it has two displays: a laptop of 1440 x 900 and a projector of 1920 x 1080. It presses **🖥️ Two screens on this
computer**, looks on which display every window really opens, leads the game from the laptop, closes a window and opens it again, and lets a second class come in. It does that in ten situations, for
example in a browser that cannot place windows (like Firefox and Safari), when somebody does not choose *Allow*, when new windows are blocked, and when the laptop and the
projector show the same picture. It also opens a copy of the big screen on the laptop, and looks if the projector keeps its picture. It asks nobody to type a number. `--pictures DIR` also makes pictures of the windows. The same rules, faster and without a browser:
`test/windows.test.js`.

## `npm run shoot`: how does it look?

`shoot.mjs` draws about 470 situations without waiting for a clock, and looks at every one of them: text that is cut off, text or buttons that
are too small, things outside the screen, text that sticks out of its button, a page that is wider than the phone, errors in the page.

- `states.mjs` plays the situations with the rules of the server: `phones()` gives what a phone knows in about 270 situations, `bigScreen()`
  gives about 100 moments of one complete game. The screen of the game master is drawn at the same moments.
- `draw.mjs` shows such a situation in the real page, and holds the checks (`lookAtPhone`, `lookAtScreen`).

```
npm run shoot -- --help
npm run shoot -- --list                                   the names of all pictures
npm run shoot -- phones --size 320x640,390x844            small and normal phones
npm run shoot -- phones --only "balance-.*guardian" --theme dark
npm run shoot -- screen --screen 1366x768,1920x1080
npm run shoot -- screen --class all                       every class from 4 to 30 people. Do this after a change of a layout
npm run shoot -- --names long                             every name has 16 letters, the most that the game allows
npm run shoot -- control --control 390x844,820x1180      a phone and a tablet as control screen
```

The rule for sizes: on phones text of at least 14 px and buttons of at least 44 px (42 px on a phone of 320 px wide); on the big screen text of at
least 18 px at 1920 x 1080.

A new screen? Add the situation to `states.mjs`, and it is checked from then on.

## The other files

- `lib.mjs`: starts Chromium, opens the big screen, connects a control screen and lets a phone join. All tools here and the video tool in
  `test/video/` use it.
- `fingers.mjs`: the simulated students of `play.mjs` and of the instruction video. They only know what their own phone knows, and it says which
  button they tap now.
- `guide.mjs`: which picture belongs in which guide, and which parts get a number.
