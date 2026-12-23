# GridLock Live: show it, do not explain it

**What we learned:** long videos with a voice were hard to follow. Tapping yourself, plus short visual help, worked much better.
So the rule is: **show, do not lecture.** Show one minute, and then let the class play.

There are two ways to show it. Both use the real game.

---

## 1. "🎭 Show a phone" on the big screen

The best way when you like to explain it yourself. The button is in the top bar of the big screen, in every level. It opens a real phone with a
practice game behind it. Nobody in the real game notices it, and the clock stands still while it is open.

1. Click **🎭 Show a phone**. (Do you lead the game from a control screen? The button is still on the big screen, because the class has to see the phone. In the middle
   of a level it is only the mask 🎭 at the top.)
2. Pick a role (home, producer, Guardian) and a level.
3. Tap through one round while you say aloud what you do. Half a minute per role is enough.

| Role | Show this in Level 1 | What the class sees |
|---|---|---|
| 🏠 Home | Tap **Afternoon**, then the **car** and the **washing machine** | The price per part of the day, "3 left" or "full", and your own bill going down |
| 🏠 Home | Put too much in one part of the day | The fuse trips, it gets dark at home, and you switch the power on again |
| ⚡ Producer | Tap **+** until there is too much gas, then **−** until there is too little | Gas that nobody uses costs money. Too little gas means expensive power from abroad |
| 🛡️ Guardian | Plant the **flag** on the busiest part | That part gets €20 more expensive per brick, and homes start to move |

Every student also has help on the phone itself: the **?** at the top shows the goal, a small exercise to try, the money rules, and who does what.

## 2. The instruction video, one chapter at a time

**Where is the video?** It is a big file, so it is not in the repository. Ask the person who takes care of the game for `gridlock-live.mp4`, and put it on the laptop
of the lesson. Do you not have it? Then use **🎭 Show a phone**: that needs nothing.

**Making it again:** `npm run video` (in `gridlock-live/`) makes the video from the game as it is now, in `docs/videos/`. It takes about two times as long as the video
itself, and you can do something else meanwhile. What you need for it: [test/video/README.md](../gridlock-live/test/video/README.md).

**Do not show the complete video at the start of the lesson.** Nobody remembers level 5 after eight minutes. Show one chapter right before you
play that part:

| Chapter | About | Show it |
|---|---|---|
| Start | the big screen, the phone, the three roles, the money | while people join, or before the lesson |
| Level 1 · The Sunny Bargain | the last brick makes the price; car, gas and flag; the HEMS | at the briefing of level 1 |
| Level 2 · The Blind Auction | closed envelopes; one price for everybody; selling wind | at the briefing of level 2 |
| Level 3 · The Broken Promise | bricks are missing; the price of help goes up; lights out | at the briefing of level 3 |
| Level 4 · The Fix-It Shop | red and green bricks; buy and sell before the gate closes | at the briefing of level 4 |
| Level 5 · Rush Hour | one full cable, a few places, a price that goes up | at the briefing of level 5 |
| The secret cards | fair, dirty or the dark; the hunt; the podium | only when you play with the cards |
| For the game master | two screens on your own computer; what the class sees; to the podium at any moment; the next class | for you, not for the class |

Every line of the voice is also in the picture, so it works without sound. The subtitles (`.srt`) can be translated.

The names of the chapters do not say what the levels are called in the real market. That stays a surprise for after the level, on the big screen
and in the video.

## When the game changes

The story of the video is a script that plays the real game. `npm test` plays that script too. So when a button or a rule changes, the test says
which line of the video does not fit any more. Change that line in `gridlock-live/test/video/script.mjs`, and run `npm run video` again.
