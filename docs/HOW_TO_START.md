# How to start GridLock Live

From "I just got the code" to "everybody is in the room and I press Start" in about **10 minutes**.

After this page: **[the guides for every level](./tutorials/README.md)**, one for you and one for the players.

```
 phones of the players ──┐
 (4 to 30 people)        │      the same Wi-Fi
                         ├──►  your laptop runs the game  ──►  projector or TV shows THE BIG SCREEN
 you, the host ──────────┘      (npm start)
 (you lead the game from the big screen, from your own screen on the laptop, or from your phone)
```

## 0. What you need

| You need | Good to know |
|---|---|
| A laptop with **Node.js 18 or newer** | Check it with `node --version`. Windows, macOS and Linux all work. |
| A **projector or TV** | The big screen is made for 1920×1080. It also fits on 1366×768. |
| **Phones** for the players | Any modern browser. Nothing to install. Tested in Chromium; Safari and Firefox are not tested. |
| **One network** for the laptop and the phones | Classroom Wi-Fi. Test it before the lesson: not every school network works (see step 3). |
| **45 to 90 minutes** | There are five levels, and you choose which ones you play. 45 minutes is enough for three levels. All five take 65 to 75 minutes, or 75 to 90 with a break. See [how to plan your lesson](./tutorials/README.md#time). |

You need **at least 4 players**, and at most 30. All numbers in the game grow with the number of players. With 1 to 3 people, robots can take the empty chairs.

---

## Step 1: get the game (only once)

> **Never used a command window?** Ask a colleague from IT to do steps 1 and 2 once, on the laptop that you will use in the lesson. Or do it yourself, without `git`:
>
> 1. Install **Node.js** from [nodejs.org](https://nodejs.org). Choose the version with **LTS** behind it.
> 2. On the page of this game, press **Code**, then **Download ZIP**, and unpack that file.
> 3. Open a command window in the folder `gridlock-live`. *Windows:* open that folder, click on the address bar at the top, type `cmd`, and press Enter. *Mac:* open the program
>    **Terminal**, type `cd` and a space, drag the folder into that window, and press Enter.
> 4. Type `npm install`, and press Enter. After that you go on with step 2.

```bash
git clone <the address of this repository>
```

```bash
cd Electricity-Market-Games/gridlock-live
```

```bash
npm install
```

Do you already have the game? Then get the newest files with `git pull`, and run `npm install` again: the packages get repairs too.

## Step 2: start the game

```bash
npm start
```

You should see this:

```
  GridLock Live is running on port 3000
  Host screen : http://localhost:3000/host
  Players (LAN): http://192.168.1.20:3000
```

- **Keep this window open** until the lesson is over. A game lives in the memory of the laptop: close the window, and the game is gone.
- `Players (LAN)` is the address for the phones. Your number is different. You can see more than one line when your laptop has more than one network. The first one is the most likely.
- Is port 3000 in use? Take another one: `PORT=3100 npm start`. In Windows PowerShell: `$env:PORT=3100; npm start`.

> **Only want to try it, alone?** Open **http://localhost:3000/demo**. You see the big screen and two phones in one browser window (on a laptop one phone at a
> time: switch with the buttons above it). Tap *Join game* on both phones, press *Start the game*, and robots take the other seats. This is the only room where two people are
> enough.

## Step 3: put the laptop and the phones on one network

1. Connect the laptop and all phones to the **same Wi-Fi**. A phone on 4G or 5G cannot find your laptop.
2. Does your laptop ask if it may accept connections? (Windows Defender Firewall, macOS firewall.) Choose **Allow**. On Linux with `ufw`: `sudo ufw allow 3000/tcp`.
3. **Test it with your own phone.** Many school networks do not let phones and laptops talk to each other. Then the page does not open, and you have three ways out:
   - **A public address**, the easiest way for a class. Does your laptop have internet? Stop the game (Ctrl+C) and start it with the command below. Now the phones can use any
     network, also 4G and 5G. A complete game costs a phone less than 3 MB.
   - **Your own Wi-Fi router**, for example an old one from home. Connect the laptop and all phones to it. It needs no internet. A phone may warn you about that: stay connected.
   - **The hotspot of a phone**, only for a small group. An Android phone allows [about 10 devices](https://support.google.com/android/answer/9059108), and your laptop is one of
     them. For an iPhone it [depends on the phone and the provider](https://support.apple.com/en-us/111785).

```bash
npm run start:public
```

(`start:public` makes a tunnel with Cloudflare. How to install `cloudflared`, and other ways to play over the internet: [HOSTING_GUIDE.md](./HOSTING_GUIDE.md).)

4. Ask the players to switch **Auto-lock** off for this hour. A phone that falls asleep comes back by itself and keeps its seat, but it misses a part of the game.

**Do this test the day before, in the same classroom.** It is the only thing that can really stop your lesson.

## Step 4: open the big screen

On the laptop at the projector, open **http://localhost:3000/host**.

**Two screens, and you see more than the class.** Let the laptop and the projector show different pictures (Windows: press the **Windows key + P**, and choose **Extend**. Mac: **System Settings →
Displays**, and switch mirroring off). Then press **🖥️ Two screens on this computer** (9 in the picture). The big screen opens on the projector, and your laptop becomes your own **control screen**: all buttons,
what to say, and who is still busy. [How that works](./HOSTING_GUIDE.md#two-screens).

![Your laptop shows the control screen, and the projector shows the big screen](./tutorials/img/two-screens.webp)

Is that too much for the first time? Then use only the big screen: all buttons are on it too. Click on the button with the four corners at the top right (or press **F11**) for full screen.

![The room before the game starts](./tutorials/img/screen-lobby.webp)

| | What you see |
|---|---|
| 1 | The **room code** and the address for the phones. Is it the wrong address? Click **🔧 Other address**, and then on another address of your laptop. |
| 2 | The **QR code**. Click on it to make it big. |
| 3 | The three **roles**, and how many people have each one. With **🤖 +** you add extra robots. |
| 4 | The **levels of today**, and about how many minutes that is. Click on a level to leave it out, or choose **45 min**, **60 min** or **All**. |
| 5 | The **players**. Click on the picture of a role to give somebody another role. ✕ removes somebody. |
| 6 | The **settings** (step 6). |
| 7 | The **Game Master card**: what to say, what to ask, and a tip. It changes with every step of the game. |
| 8 | The **big button**. During the game this is the only button you really need. With fewer than four players it says how many are missing. |
| 9 | **🖥️ Two screens on this computer**: the big screen on the projector, and your own control screen on the laptop. [How that works](./HOSTING_GUIDE.md#two-screens). |
| 10 | **🎛️ Lead the game from my phone**: put the card and all buttons on your own phone or tablet, so you can walk around. [How that works](./HOSTING_GUIDE.md#control). |
| 11 | **🎭 Show a phone**: show on the big screen what a home, a producer or a Guardian sees. With two screens the button stays on the big screen. In the middle of a level it is only the mask 🎭 at the top. |

## Step 5: the players come in

1. **Scan the QR code** with the camera of the phone. Or open the address and type the four letters.
2. Type a **name** (at most 16 letters) and tap **Join game**.
3. Tap a **role**:

| Role | You have | You are responsible for |
|---|---|---|
| 🏠 **Smart Household** | a car, a washing machine and a battery | your own bill |
| ⚡ **Power Producer** | sun or wind, and a gas plant | your promise |
| 🛡️ **Grid Guardian** | nothing but the grid | the balance and the cables |

**How many of each?** The game gives everybody a role by itself, in good numbers: about six homes, three producers and one Guardian for every ten players.
Players can take another role, so have a look at the numbers before you start.

| Class | Homes | Producers | Guardians |
|---|---|---|---|
| 4 | 2 | 1 | 1 |
| 6 | 3 | 2 | 1 |
| 10 | 6 | 3 | 1 |
| 13 | 7 | 4 | 2 |
| 20 | 12 | 6 | 2 |
| 24 | 14 | 7 | 3 |
| 30 | 18 | 9 | 3 |

It does not have to be exact. Robots take the empty seats: there are always at least four homes, two producers and one Guardian. About two homes for every producer is
the most exciting. With more producers than homes there is enough power for everybody in the auction of Level 2, and then nobody has to fight for it. More than 30 people? Let some of
them share a phone and discuss.

**Fewer than four people?** Then the big button says how many are missing. Press **🤖 Robots take the empty chairs** next to it, and you can play.

## Step 6: the levels and the settings

**First choose the levels of today.** The big screen counts the minutes for you: with talking, with 5 minutes to come in, and with the podium.

| Button | Levels | About |
|---|---|---|
| **45 min** | 1 The Sunny Bargain, 2 The Blind Auction, 5 Rush Hour | 45 minutes |
| **60 min** | 1, 2, 4 The Fix-It Shop, 5 | 55 minutes |
| **All** | all five, also 3 The Broken Promise | 65 to 75 minutes, and 75 to 90 with a break |

Or click on the levels yourself. The game always plays them in this order.

The normal settings are good for a first lesson. This is what they do:

| Setting | What it does | When to change it |
|---|---|---|
| **Speed** | *Calm*: all clocks are 1.5 times longer. *Fast*: 0.7 times. | *Calm* for younger players, or when English is hard. |
| **🃏 Secret cards** | Players can play fair, play dirty, or bet on the dark. | Off: only the electricity market, without cheating. Also when you have less than 45 minutes. See [the secret cards](./tutorials/SECRET_CARDS.md#off). |
| **🏠 Level 1: everybody has a home** | Robots run the plants in Level 1, so everybody learns the prices first. | On when nobody knows anything about electricity yet. |
| **⏩ Go on by itself** | Off: the clock runs while players choose, and every result waits for you. | On when there is no teacher, for example on an open day. |
| **Most players** | How many phones can come in. | |

## Step 7: press **▶ Start the game**

The big screen and all phones now show Level 1. From here you follow the **[host guide of Level 1](./tutorials/level-1/HOST_GUIDE.md)**.

**The one rule you have to know:** *the clock runs while the players choose, and every result waits for you.* Only the first round of a level has no hurry. Under the big button you can always read who goes on:
"⏱ Goes on by itself when the time is up", or "🖐 The game waits for you".

The other buttons, for when you need them. They have the same names on the big screen and on a control screen:

| Button | What it does |
|---|---|
| **⏸ Pause** | Everything stands still, and nobody can play. Press **▶ Go on** to continue. |
| **+30 s**, **−10 s** | More or less time for this step. |
| **📱** and the address, at the top of the big screen | The QR code as big as the screen, for who comes in late. On a control screen: **⚙️ More controls → 📱 Show the QR code**. Your next step closes it. |
| **⚙️ More controls → 🏁 To the podium** | The bell rings soon? This shows at once who won, with all secret cards open. The levels that are ready count. The level that you are playing does not. |
| **⚙️ More controls → 📣 Announce** | Your message comes up on every phone: *"Phones down, look at the big screen"*. |
| **⚙️ More controls → ↺ Replay** | This level again, from the start. |
| **⚙️ More controls → 🚪 Back to the lobby** | The game stops. The screen asks who plays the next one: **👥 The same class** stays at the table. For **👋 Another class** you get an empty table and a new code. |
| **⚙️ More controls → 🎭 New roles** | Back to the lobby, to change roles or to let more people in. Then this level starts again. |
| **⚙️ More controls → L1 … L5** | Go to another level. What everybody earned in the other levels stays. |
| **⚙️ More controls → 🖥️ Two screens on this computer** | Your own control screen on the laptop, and the big screen on the projector. [How that works](./HOSTING_GUIDE.md#two-screens). |
| **⚙️ More controls → 🎛️ Lead the game from my phone** | The same, on your own phone or tablet. |
| **⚙️ More controls → ⏩ Go on by itself** | The same setting as in step 6. You can switch it on and off at any moment. |

---

**After the podium.** Is there time left? Press **L1 … L5** and play one more level: everybody keeps the money. A level that you did already is played again, and then only the new game counts.
Does the next class come in? Press the big button **↺ Back to the lobby**, and then **👋 Another class**. The table is empty, the code is new, and your screens and settings stay as they are.

---

## Five minutes before the lesson

- [ ] `npm start` runs, and the laptop is on power and does not go to sleep.
- [ ] Your own phone, on the network of the players, opens the address and gets into the room. (Remove yourself with ✕.)
- [ ] The big screen is on the projector, full screen, and the code can be read from the back of the room. Do you use two screens? Then try that button too.
- [ ] You have a plan B for the network: `npm run start:public`, or your own router (step 3).
- [ ] You have read the host guide of the first level.
- [ ] You have chosen the levels, and the minutes fit in your lesson.

## When something goes wrong

| Problem | What to do |
|---|---|
| No phone can open the page | Same Wi-Fi, not 4G? Is it the address after `Players (LAN)`, and not `localhost`? Firewall allowed? Then it is the school network: use `npm run start:public` or your own router (step 3). |
| One phone cannot open the page, and others can | Same Wi-Fi as the others? Is there a VPN on that phone? Switch it off. An iPhone with Chrome or Firefox needs permission: *Settings → Privacy & Security → Local Network*. Or open the page in Safari. |
| The QR code has the wrong address | Click **🔧 Other address**, and then on the next address in the list. Or start with the right address: `PUBLIC_URL=http://192.168.1.20:3000 npm start`. |
| You take the laptop to another room | Leave the page open. The big screen shows the new address within 10 seconds. |
| `No room "ABCD"` | A typing mistake, or the game was started again and has a new code. Look at the big screen. |
| The next class comes in, and the names of the class before are still on the list | Press **👋 Another class** in the lobby. The big screen asks it by itself when most phones of the list are off. Or during a game: **⚙️ More controls → 🚪 Back to the lobby → 👋 Another class**. |
| "This room is full" | The names of a class before take the places: press **👋 Another class**. Or put **Most players** higher in the lobby (30 is the most). |
| Somebody comes in late | Click on the address at the top of the big screen: there is the QR code again, as big as the screen. They can join at any time. Their phone says "Pull up a chair", and they play from the start of the next level. For every level that they missed they get €150, so they can still win. |
| A phone froze, or the battery is empty | Open the page again on the **same** phone: same seat, same money. On another phone you are a new player. When nobody can wait for that player, a robot plays on. But who is away for a whole level gets 30 points, however well the robot plays. |
| All phones lose the connection at the same moment | That is the Wi-Fi. Your control screen says *Not one phone has a connection*. Is a clock running? Press **⏸ Pause**. The game waits: no robot plays, and every phone comes back to its own seat by itself. |
| Somebody does nothing | The game goes on: homes keep their old plan, and the other roles get few points. But walk to this student. The **?** at the top of the phone shows the goal and a small exercise. With a control screen you read the names after 20 seconds: *🚶 Walk to Bram and Finn*. |
| The big screen was closed by accident | Open `/host` again **on the same laptop and in the same browser**. The game is still there. With a control screen: press **🖥️ Open the big screen again**. |
| With `npm run start:public` all phones lose the connection, and the big screen still works | The tunnel broke off. The game stays, and the command opens a new tunnel by itself. The new address comes up on the big screen as a QR code, and a clock that was running waits. Everybody scans it again and types **the same name**: then they get their own seat and money back. |
| **🖥️ Two screens on this computer**: no window opens | Your browser keeps new windows closed. Look for a small icon in the address bar, allow them for this page, and press the button again. |
| `npm start` was stopped | The game is gone, and the big screen makes a new room with a new code. First everybody scans again, or types the new code. Then press **▶ Start the game**, and after that **⚙️ More controls → L2 … L5** to go to the level where you were. Everybody starts with €1,000 again. |
| The big button is grey | You need four players. Wait for more people, or press **🤖 Robots take the empty chairs**. |
| `EADDRINUSE` | Another program uses port 3000: `PORT=3100 npm start`. |
| The page asks for a host key | The game was started with `HOST_KEY`. Open `/host?key=<your key>` once; the browser remembers it. |

## Settings for the command line

| Variable | Normal | What it is |
|---|---|---|
| `PORT` | `3000` | The port of the game. |
| `PUBLIC_URL` | | The address in the QR code. `APP_URL` does the same. |
| `HOST_KEY` | | A secret word that you need to open a room. Always use it on a public server. |
| `MAX_PLAYERS` | `30` | The most players in one room. |

More of them, and how to put the game on the internet: **[HOSTING_GUIDE.md](./HOSTING_GUIDE.md)**.
