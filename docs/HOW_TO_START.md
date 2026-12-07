# How to start GridLock Live

**Goal:** from "I just got the code" to "everybody is in the lobby and I press START" in about **10 minutes**.

> 🎬 Prefer to watch? **[Video 01 – Start the game](./videos/01-setup/01-start-the-game.mp4)** shows every step below (≈ 100 s, with spoken narration & captions).
> Next step after this page: **[Gameplay tutorial](./GAMEPLAY_TUTORIAL.md)** (what the Game Master and each role do).

```
 players' phones  ──┐
 (1 – 30 people)    │      the same Wi-Fi / hotspot
                    ├──►  your laptop runs the game server  ──►  projector / TV shows the HOST SCREEN
 Game Master ───────┘      (npm start)                           (you, the Game Master, press the buttons)
```

## 0. What you need

| You need | Notes |
|---|---|
| A laptop with **Node.js 18 or newer** | check with `node --version`. Windows, macOS and Linux all work. |
| A **projector or TV** (or a shared screen) | the host screen is designed for **1366×768 up to 1920×1080**. |
| **Phones** for the players | any modern browser, nothing to install (tested in Chromium; Safari and Firefox are untested). |
| A **network the phones and laptop share** | classroom Wi-Fi, or a hotspot from a spare phone (see step 3). Internet is **not** needed. |
| **60 – 90 minutes** | four levels of ≈ 10–18 minutes plus the short story cards in between. 2 players can play a single level in 15 minutes. |

Best group: about **3 Households : 3 Producers : 1 Grid Guardian** (7 players). Any number from **1 to 30** works — missing roles are played by robots 🤖.

---

## Step 1 — Get the game and install it (once)

```bash
git clone <your repository url>
cd Electricity-Market-Games/gridlock-live
npm install
```

## Step 2 — Start the server

```bash
npm start
```

After two header lines from npm, you should see:

```
  GridLock Live is running on port 3000
  Host screen : http://localhost:3000/host
  Players (LAN): http://192.168.1.20:3000
```

* **Keep this terminal window open** for the whole session — closing it ends the game (rooms live in the server's memory).
* The `Players (LAN)` line is the address your phones will use. Your number will differ. If the laptop has several network cards you may see several lines.
* Port 3000 in use? Start on another one: `PORT=3100 npm start` (Windows PowerShell: `$env:PORT=3100; npm start`).

> **Just trying it out alone?** Skip the phones: open **http://localhost:3000/demo**. The *split view* shows the host screen and **two phones side by side in one browser tab** (pre-named Sanne and Bram). Copy the 4-letter room code from the host into both phones and join. The two phones are independent players even though they share one browser. (The links *Player join* and *Split preview* also appear at the top of the host lobby, and under the join form on a phone.)

## Step 3 — Put laptop and phones on the same network

1. Connect the **laptop and every phone to the same Wi-Fi**.
2. Some school and guest networks block devices from talking to each other ("client isolation"). If a phone cannot open the page, use a **hotspot**: switch on the hotspot of a spare phone, connect the laptop and all players to it. This is the most reliable option.
3. If your laptop asks whether to allow incoming connections (Windows Defender Firewall, macOS firewall), choose **Allow**. On Linux with `ufw`: `sudo ufw allow 3000/tcp`.
4. Ask players to set **Auto-lock → Never** for the session. A phone that falls asleep reconnects by itself and keeps its seat, but misses live moments.

Playing across the internet (remote or hybrid group)? See **[HOSTING_GUIDE.md](./HOSTING_GUIDE.md)** (tunnel, Docker + HTTPS, Render, Fly.io).

## Step 4 — Open the host screen

On the laptop that is connected to the projector, open **http://localhost:3000/host** and press **F11** (full screen).

You will see the **lobby**:

* a big **QR code**,
* the **4-letter room code** (for example `R Y R U`) and the join address,
* a roster of players that fills up as people join,
* a **Timings** plate and an **Auto-advance** checkbox,
* on the right, the **Game Master card** (what to say) and the big **START GAME** button.

If the join address under the code is wrong (a different network adapter), click **🔧 Phones can't connect? Change the address** and type the right one, for example `http://192.168.1.20:3000`. You can also start the server with the right address built in: `PUBLIC_URL=http://192.168.1.20:3000 npm start`.

## Step 5 — Players join (30 seconds each)

Tell the players:

1. **Scan the QR code** with the phone camera — *or* open the address and type the 4-letter code.
2. Type **your name** (up to 16 characters) and tap **Join game →**.
3. You are given a role automatically (its card says **Your role**). Tap another **role card** if you want to swap:

| Card | You are… | You play with… |
|---|---|---|
| 🏠 **Smart Household** | a home with an electric car, laundry and a battery | the cutaway house, the Meterkast fuse box and the HEMS autopilot |
| ⚡ **Power Producer** | an owner of solar, wind and gas plants | the power-park yard and the brass gas lever |
| 🛡️ **Grid Guardian** | the guard of the national 50 Hz grid | the control desk, the reserve vault and the frequency dial |

Each player appears on the host screen as a coloured **meeple** (blue = Household, orange = Producer, green = Guardian) with a green dot while connected.

A phone that reloads, locks or loses signal **rejoins automatically** and keeps its role, plan and money.

## Step 6 — Balance roles, players & CPUs (optional, 1 minute)

Look at the three role cards above the roster (`🏠 Smart Household`, `⚡ Power Producer`, `🛡️ Grid Guardian`).

* Aim for roughly **3 : 3 : 1** (Households : Producers : Guardians). With a small group, 1 : 1 : 1 is fine.
* **Add CPUs per role independently:** Use the **🤖 CPU − / +** buttons directly on each role card to add or remove CPU players alongside human players (for example, 2 human Households + 2 CPU Households, or adding a CPU Guardian).
* **Cap maximum human players:** Use **👥 Max players** in the **Setup & Timings** panel (`0–30`) to control how many phones can join the room.
* **Change a human player's role:** **Tap the role chip next to their name** on the host screen — it cycles Household → Producer → Guardian. Players can also pick another card themselves while the lobby is open.
* **✕** removes a player.
* **Auto-fill fallback:** If any required role is completely empty (`0` humans and `0` CPUs), the game automatically adds 1 robot 🤖 when starting — and you can even run a full game with CPUs alone (`0` phones)! A second Guardian (human or CPU) becomes a co-Guardian who helps manage the grid.

## Step 7 — Check the timings (optional, 30 seconds)

On the **Timings** plate use **−** / **+** (10-second steps; 3-second steps for the live slot). On a narrow window the names are shortened to Planning / Bazaar / Cable / Live slot.

| Setting | Default | Make it shorter when… | Make it longer when… |
|---|---|---|---|
| Planning | 90 s | the group is experienced | people are new (try 120 s in Level 1) |
| Fix-It Bazaar | 60 s | you are short on time | many people trade |
| Cable crunch | 40 s | — | Level 4 is new to everyone |
| Live grid per slot | 15 s | experienced group | new group (20–25 s) |

**Auto-advance** (on by default) moves on when the timer ends *or when every player has locked in* (the 🔒 button on the phone). It also moves on by itself about 20 s after the market clears. Turn it **off** if you want to step through the phases yourself with the big button (the four live-grid slots of Levels 2–4 still run on their own timer; use **Pause** to hold them). You can always add time with **+30 s** during a phase.

## Step 8 — Press **▶ START GAME**

(The button needs at least one player in the roster.) The host screen and every phone show the **Level 1 briefing card**. From here the Game Master presses the big button on the right to move on. Everything the Game Master needs to say is on the **Game Master card**.

➡ Continue with the **[Gameplay tutorial](./GAMEPLAY_TUTORIAL.md)**.

---

## Before a real session — 5-minute checklist

- [ ] `node --version` shows 18 or newer; `npm install` finished without errors.
- [ ] `npm test` passes (≈ 1 minute: unit tests plus a complete simulated 4-level game).
- [ ] Laptop and a test phone are on the **same network**; the phone can open the join address.
- [ ] The projector shows the lobby at full screen; the room code is readable from the back row.
- [ ] Phone volume is on if you want the clicks and the fuse **CLACK!** (there is a 🔊 button in the host's top bar and in every phone's header to mute).
- [ ] A spare hotspot is ready in case the venue network blocks device-to-device traffic.

## Troubleshooting

| Problem | What to do |
|---|---|
| A phone cannot open the page | Same network? Try the hotspot. Check the firewall prompt. Use the address printed as `Players (LAN)`, not `localhost`. |
| The QR code opens the wrong address | Click **Phones can't connect? Change the address**, or restart with `PUBLIC_URL=http://<laptop-ip>:3000 npm start`. |
| `No room "ABCD"` on the phone | The code is typed wrong, **or the server was restarted** (rooms live in memory). Check the code on the host screen: after a restart it is a new one. |
| The server was restarted while the host screen was open | The host screen opens a fresh lobby with a **new room code** by itself (or reload `/host`). Phones have to join again with the new code. |
| A player joined **after** the game started | Their phone says "You are in! Pull up a chair", the host roster shows "(next level)", and they enter at the start of the next level. |
| Everything froze on a phone | Pull down to reload — the phone rejoins with its old role and money. |
| `EADDRINUSE` / port already in use | Another program uses port 3000: start with `PORT=3100 npm start`. |
| Host key prompt appears | The server was started with `HOST_KEY=…`. Open `/host?key=<your key>` once; the browser remembers it. |
| The host screen looks cramped | The host UI adapts down to smaller laptop/tablet screens; for full side-by-side projector view, use **1280 px+** (F11). |
| Want to explain roles before starting | Click **🎭 Demo Roles** in the lobby to open the interactive phone simulator on the projector. |
| Start over or switch roles | Press **↺ Replay level** or **🎭 Pick roles** from Market Cleared / Results, or **↺ Back to lobby** on the Final Podium. |

## Useful settings (environment variables)

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | port of the server |
| `PUBLIC_URL` | – | the address printed in the QR code (needed behind a tunnel/proxy). `APP_URL` is accepted as an alias when `PUBLIC_URL` is not set |
| `HOST_KEY` | – | secret needed to open `/host` and create rooms (set it on any public server) |
| `MAX_PLAYERS` | `30` | players per room |

More options (rooms, TTL, Docker): **[HOSTING_GUIDE.md](./HOSTING_GUIDE.md)**.
