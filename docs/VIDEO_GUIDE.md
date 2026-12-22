# GridLock Live: show it, do not explain it

**What we learned:** long videos with a voice were hard to follow. Tapping yourself, plus short visual help, worked much better.
So the rule is: **show, do not lecture.** Show a phone on the big screen for half a minute, and then let the class play.

> The recorded videos (`npm run record`, scenes in `gridlock-live/test/video/scenes/`) show the game **before** the redesign of December 2026.
> Do not use them with the new game. Nothing is lost for a class: everything below works without a video.

---

## The best way: "🎭 Show a phone" on the big screen

The button is in the top bar of the big screen, in every level. It opens a real phone with a practice game behind it. Nobody in the real game
notices it, and the clock stands still while it is open.

1. Click **🎭 Show a phone**.
2. Pick a role (home, producer, Guardian) and a level.
3. Tap through one round while you say aloud what you do. Half a minute per role is enough.

| Role | Show this in Level 1 | What the class sees |
|---|---|---|
| 🏠 Home | Tap **Afternoon**, then the **car** and the **washing machine** | The price per part of the day, "3 left" or "full", and your own bill going down |
| 🏠 Home | Put too much in one part of the day | The fuse trips, it gets dark at home, and you switch the power on again |
| ⚡ Producer | Tap **+** until there is too much gas, then **−** until there is too little | Gas that nobody uses costs money. Too little gas means expensive power from abroad |
| 🛡️ Guardian | Plant the **flag** on the busiest part | That part gets €20 more expensive per brick, and homes start to move |

Every student also has help on the phone itself: the **?** at the top shows the goal, a small exercise to try, the money rules, and who does what.

## If you still want to record a clip

Keep it under 45 seconds, one action and one result per clip, and readable without sound.

| Clip | Length | Show | Words on the screen |
|---|---|---|---|
| Home | 35 s | Afternoon → car and laundry → "full" → battery in the evening | `Cheap, until it is full` · `Never more than 3 bricks` |
| Producer | 30 s | The town needs gas → more gas ready → sold; one too many → not used | `Sold +€20` · `Not used −€20` |
| Guardian | 30 s | Busiest part → flag → the crowd moves → flag moves too | `Follow the crowd` |
| Secret card | 40 s | Choose "Play dirty" → use the trick → the hunt → caught | `One cheat gets rich` · `Too many: lights out` |

Checklist:
1. Phone and big screen next to each other, so that everybody sees what one tap does.
2. Make every tap visible.
3. Use the words of the game (bricks, fuse, flag, promise, gate, cable), and no market terms. Those come after the level, behind the curtain.
4. Use the real game, with the texts of this moment: `npm run play` shows how a script can tap through a complete game.
