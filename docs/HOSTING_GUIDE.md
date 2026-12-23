# Hosting GridLock Live

Where does the game run, and how do phones find it? This page is for the person who installs the game. The teacher only needs
**[HOW_TO_START.md](./HOW_TO_START.md)** and the **[guides per level](./tutorials/README.md)**.

```
 phones of the players (4 to 30)  ──┐                     ┌──  the big screen          /host       (laptop → projector)
 http(s)://server/join/ABCD         ├── one Node server ──┼──  the control screen      /control    (for you: the same laptop, or your phone)
                                    │                     └──  one more big screen     /screen     (only to look at, if you like)
                                    └── rules, clocks, points; WebSocket on /ws
```

Everything is in `gridlock-live/`. No build step, no database. It needs **Node 18 or newer**.

---

## 1. Quick start (2 minutes, this computer)

```bash
cd gridlock-live
npm install
npm start
```

The console prints the host URL and your LAN address(es), e.g. `Players (LAN): http://192.168.1.20:3000`.
Open **http://localhost:3000/host** on the laptop. The host screen shows a QR code and a 4‑letter room code. Phones scan the QR (or open the address and type the code).
You need at least four players. Fewer? Press **🤖 Robots take the empty chairs**.

Does everything work? `npm test` runs all tests in less than a minute. `npm run play` plays a complete game in real browsers (it needs Playwright with Chromium).

## 2. Choose a hosting option

| Option | Best for | Phones need | Effort | Notes |
|---|---|---|---|---|
| **A. Local network** | Classroom, workshop, no internet needed | Same Wi‑Fi as the laptop | ★ | Cheapest, most reliable if Wi‑Fi allows device‑to‑device traffic |
| **B. Tunnel (Cloudflare Tunnel / ngrok)** | Quick public HTTPS link from your laptop | Any internet | ★★ | Laptop must stay on; good for hybrid/remote groups |
| **C. VPS + Docker + Caddy** | Recurring use, own domain, HTTPS | Any internet | ★★★ | Full control, a few € per month |
| **D. PaaS (Render / Fly.io / Railway)** | No server admin | Any internet | ★★ | Use a plan that does **not** sleep and **one** instance (see §7) |

**How much network does it need?** Not much. A phone loads 0.4 MB when it opens the page, and about 2 MB during a complete game. A class of 30 needs less than 2 Mbit/s for all phones
together. A phone with a weak signal skips a few updates, and always shows the newest state of the game.

### Option A – Local network (recommended for a live class)

1. Connect the laptop and all phones to the **same Wi‑Fi**. Many school and guest networks keep devices apart ("client isolation"). Then use option B, or bring your own Wi‑Fi router (it needs no internet). The hotspot of a phone is only for a small group: Android allows [about 10 devices](https://support.google.com/android/answer/9059108), and for an iPhone it [depends on the phone and the provider](https://support.apple.com/en-us/111785).
2. On the laptop: `npm start`. Note the `Players (LAN)` address.
3. Allow inbound connections to port 3000 if the OS asks (Windows Defender Firewall → "Allow access"; Linux: `sudo ufw allow 3000/tcp`).
4. Open `http://localhost:3000/host`. The QR code uses the LAN address by itself. Is it the wrong network? Click **🔧 Other address**: it lists all addresses of the laptop, the most likely one first (Wi-Fi, then a cable, and at the end WSL, VirtualBox, Docker and VPNs). Or start with `PUBLIC_URL=http://192.168.1.20:3000 npm start`.
5. Plain `http` on a local network means that the page cannot keep the phone awake. Ask players to switch **Auto-lock** off during the game. A phone that fell asleep comes back by itself, about three seconds after you unlock it, and keeps its seat.

### Option B – Tunnel from your laptop

One command makes a public address, starts the game with that address in the QR code, and checks that it really works:

```bash
npm run start:public
```

It uses `cloudflared` ([how to install it](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/)). The program may also stand in the folder `bin/` of this
repository. Without it, or when Cloudflare does not answer, the command tries a tunnel over `ssh` with tunnl.gg. `TUNNEL=tunnl` goes there at once.

You (the host) open `http://localhost:3000/host` on the laptop; the phones use the public address, on any network. The laptop has to stay on. For a fixed address of your own:
`CLOUDFLARE_TUNNEL_TOKEN=… PUBLIC_URL=https://game.example.com npm run start:public`.

**The tunnel breaks off during the lesson?** The game goes on, because it runs on your laptop, and `/host` on `localhost` does not need the tunnel. The command opens a new tunnel by itself. A free tunnel
of Cloudflare or tunnl.gg gets a **new address** every time. Then the big screen shows the new QR code, and a clock that was running waits. Everybody scans it again and types **the same name**: then
they get their own seat back. With a fixed address (`CLOUDFLARE_TUNNEL_TOKEN`) every phone comes back by itself.

By hand it works too, for example with ngrok: start the tunnel first, and then the game with `PUBLIC_URL=https://<your address> npm start`.

### Option C – VPS with Docker + Caddy (HTTPS, own domain)

Prereqs: a Linux VPS (1 vCPU / 512 MB is enough for ~30 players), a domain with an `A` record pointing at the VPS, ports 80/443 open.

```bash
# on the VPS
git clone <your repo> && cd Electricity-Market-Games/gridlock-live
docker build -t gridlock-live .
docker run -d --name gridlock --restart unless-stopped \
  -p 127.0.0.1:3000:3000 \
  -e PUBLIC_URL=https://game.example.com \
  -e HOST_KEY='choose-a-long-random-secret' \
  gridlock-live
```

Caddy (automatic HTTPS and WebSocket support) – `/etc/caddy/Caddyfile`:

```
game.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

`sudo systemctl reload caddy`. Check: `curl https://game.example.com/healthz` → `{"ok":true,...}`.

Using nginx instead? WebSockets need the upgrade headers and a long read timeout:

```
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_read_timeout 3600s;
}
```

Without Docker: `npm ci --omit=dev`, then run `node server/server.js` under systemd (`Restart=always`, `Environment=PORT=3000 HOST_KEY=… PUBLIC_URL=…`).

### Option D – Platform as a service

Common rules: **one instance only** (rooms live in that process's memory), **never sleeping/scaling to zero**, health check path `/healthz`, set `HOST_KEY` and `PUBLIC_URL`.

- **Render:** *New → Blueprint* and select this repo (`gridlock-live/render.yaml`), or *New → Web Service → Docker* with root directory `gridlock-live`. Use a paid plan; free instances sleep and a sleeping server loses the running room. After the first deploy, set `PUBLIC_URL` to the service URL.
- **Fly.io:** `cd gridlock-live`, edit the app name in `fly.toml`, then `fly launch --no-deploy --copy-config`, `fly secrets set HOST_KEY=… PUBLIC_URL=https://<app>.fly.dev`, `fly deploy`, and `fly scale count 1`.
- **Railway / others:** deploy the `gridlock-live` directory (Dockerfile detected), expose port 3000, add the variables below.
- **Google AI Studio:** `server.ts` in the root of the repository starts the same game, and the preview opens the demo page. *Publish* makes a Cloud Run service. Set its maximum number of instances to 1, otherwise some phones end up in a copy that does not know your room. And set the request timeout to 3600 seconds: Cloud Run [cuts every connection](https://docs.cloud.google.com/run/docs/triggering/websockets) after that time, which is 5 minutes if you change nothing. The phones do come back by themselves. (The same commands are tested, but not in AI Studio itself.)

## 3. Configuration (environment variables)

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | HTTP + WebSocket port (PaaS usually injects this) |
| `PUBLIC_URL` | – | Address phones use; drives the QR code. Required behind a tunnel/proxy |
| `HOST_KEY` | – | If set, only someone who knows it can open `/host` and create rooms. **Always set on a public server.** Open `/host?key=…` once; the browser remembers it |
| `MAX_ROOMS` | `60` | Simultaneous rooms |
| `MAX_PLAYERS` | `30` | Players per room |
| `ROOM_TTL_HOURS` | `8` | Idle empty rooms are deleted after this |

## 4. The lesson itself

Everything about the lesson is somewhere else, so it is written down only once:

| | |
|---|---|
| Phones into the game, roles, settings, checklist | [HOW_TO_START.md](./HOW_TO_START.md) |
| How long it takes, what to skip, all levels in one table | [tutorials/README.md](./tutorials/README.md) |
| What to say and do in every step | the host guide of [Level 1](./tutorials/level-1/HOST_GUIDE.md), [2](./tutorials/level-2/HOST_GUIDE.md), [3](./tutorials/level-3/HOST_GUIDE.md), [4](./tutorials/level-4/HOST_GUIDE.md) and [5](./tutorials/level-5/HOST_GUIDE.md) |
| Cheating, the hunt and the fines | [tutorials/SECRET_CARDS.md](./tutorials/SECRET_CARDS.md) |
| The instruction video | [VIDEO_GUIDE.md](./VIDEO_GUIDE.md) |

Open `/host` on **one** big screen only. Reloading that page is fine: it comes back in the same room. Do you want a second big screen? Then use `/screen` (see section 5).

<a id="control"></a>

## 5. Two screens: one for the class, and one for you

The class looks at **the big screen**. You can have your own **control screen**, with all buttons, what you can say, who is still busy, and whom to ask something. Then the big screen shows only the game. You can also
play without a control screen: then all buttons are on the big screen.

![Your laptop shows the control screen, and the projector shows the big screen](./tutorials/img/two-screens.webp)

<a id="two-screens"></a>

### Both on your own computer

1. Connect the projector. **The laptop and the projector have to show different pictures.** Windows: press the **Windows key + P**, and choose **Extend**. Mac: open **System Settings → Displays**, and switch
   mirroring off.
2. Open **http://localhost:3000/host** on your laptop, and press **🖥️ Two screens on this computer**. (During the game you find it in **⚙️ More controls**.)
3. Does your browser ask if this page may manage windows on all your displays? Choose **Allow**. Now the big screen opens on the projector, and the window on your laptop becomes the control screen.
4. On the projector, click on **Full screen**. That click also switches the sound on.

Nobody types a number, and you need no second device.

| What you see | What to do |
|---|---|
| **Chrome or Edge** | Every window opens in the right place. For that, the address must begin with `http://localhost` or with `https` |
| **Firefox or Safari**, or you did not choose *Allow* | The control screen opens next to the big screen, as small as a phone. Drag the big screen to the projector |
| **No window opens** | Your browser keeps new windows closed. Allow them for this page (look for a small icon in the address bar), and press the button again |
| **You closed the big screen** | Press **🖥️ Open the big screen again** on the control screen. The game goes on |
| **You closed the control screen** | The big screen has all buttons again. Press **🖥️ Two screens on this computer** once more |

You can also begin with the control screen: open **http://localhost:3000/control**, and press **🖥️ Open the big screen**.

### From your phone or tablet

So you can walk around in the classroom. Connect it once. It stays connected, also when the next class comes in:

1. On the big screen, press **🎛️ Lead the game from my phone**. (During the game you find it in **⚙️ More controls**.)
2. Scan the QR code in that window with your phone. The phone shows a number of four digits.
3. Type that number on the big screen, and press **Connect**.

Every student can see the address of the control screen on the projector, and can open it. That is why there is a number: a phone gets the buttons only when *you* type its number. A wrong number does no harm: you simply
try again.

### What is on the control screen

![The control screen on a laptop during Level 1, with numbers 1 to 6](./tutorials/img/control-laptop.webp)

1. **What happens now**, and who needs you. When a step takes longer than 20 seconds, you read which students did not touch their phone yet: *🚶 Walk to Sanne and Fatima*. A phone without connection stands here too.
2. **What you can say**, a question for the class, and a tip. It changes with every step.
3. **What the class sees on the big screen**, in words: the prices, the news, the tips about who plays dirty. After a level it is the text of every page, so you can read it aloud. You do not have to turn around.
4. **The players**, and who is ready. Tap on the picture of a role to give somebody another role. ✕ removes somebody.
5. **What the big button does or costs** at this moment.
6. **The big button**, the same one as on the big screen. Next to it: pause, more time, less time.

With every result comes **🙋 Ask one of these**: names of players with something to tell, for example who paid the most, and who just missed it.

Lower on the page you find:

* **🖥️ Show the big screen as a picture**, and on a computer also **🖥️ Open a copy on this computer**: the same picture in a window of its own. The projector stays as it is.
* **⚙️ More controls**: the other buttons of the big screen, with the same names. Two of them are for the start of a lesson: **📱 Show the QR code** for who comes in late, and **🚪 Back to the lobby → 👋 Another class** for the next class. Another one is **🏁 To the podium**, for when the bell rings. The levels that are ready count, the level that you are playing does not.

**On a phone** the same cards stand below each other:

| | |
|---|---|
| ![The control screen in the lobby, with numbers 1 to 3](./tutorials/img/control-lobby.webp) | **Before the game**<br>1. Who is in, the roles, and about how many minutes it takes.<br>2. The levels of today.<br>3. The big button. |
| ![The control screen during the Blind Auction, with numbers 1 to 5](./tutorials/img/control-write.webp) | **During the game**<br>1. What happens now, and who is still busy.<br>2. In the Blind Auction only: a quick look in the closed envelopes. After a few seconds they close again, because people walk by.<br>3. What you can say, a question for the class, and a tip.<br>4. What the big button does or costs at this moment.<br>5. The same big button as on the big screen. |
| ![The control screen during Rush Hour, with numbers 1 to 3](./tutorials/img/control-race.webp) | **Before a race**<br>1. The forecast, the bricks that are left, and the heat of the cable.<br>2. What you can say.<br>3. Start the race. While a race runs, *Pause* is the big button. |

### Which one for your room?

| Your room | What works best |
|---|---|
| **A laptop and a projector**, or a fixed computer with a monitor and a projector | Both screens on that computer |
| **You want to walk around** | Your phone or a tablet |
| **The projector can only show the same picture as the computer** | Your phone. Or no control screen: then all buttons are on the big screen |
| **Your own laptop next to the computer of the classroom** | Exactly like a phone: the same Wi-Fi, and type the number once |
| **Two rooms, or an online class** | Open `/screen/ABCD` (with your room code) on every extra computer. That page shows the same big screen without buttons. Nobody can press anything there |

* **Both: the laptop and a phone?** That works. First open the two screens on the computer. Then press **🎛️** at the top of the big screen: its buttons come back for a moment. There you press **🎛️ Lead the game from my phone**, and type the number. All your screens show the same, and all of them have the buttons.
* Your phone locks itself? No problem. Wake it up, and you are still the game master. Until then the big screen shows 🎛️ in grey. Press on it to get the buttons back on the big screen for a moment.
* Take the buttons back for good: **⚙️ More controls → 🎛️ Stop the other control screen**, or *Stop leading from this screen* on the control screen.
* Do you want to play along yourself? Use another phone, or another browser. One page is either a player or the game master.

## 6. When something goes wrong

| What you see | Why, and what to do |
|---|---|
| `No room "ABCD"` on a phone | A wrong code, or the host pressed **👋 Another class**, or the server was started again (rooms live in memory). The code on the big screen is the right one. |
| The QR code shows `localhost` or a wrong address | Start with `PUBLIC_URL=…`, or use **🔧 Other address** in the lobby. |
| All phones lost the connection, and the game was started with `npm run start:public` | The tunnel broke off. Look at the window of the command: it opens a new one, and tells the address. |
| Phones cannot reach the laptop | The network keeps devices apart: use option B or your own router. Or a firewall blocks port 3000. |
| "Reconnecting…" on a phone | A weak network, or the server is gone. The phone keeps trying and keeps its seat. It notices a dead connection by itself: every 8 seconds it asks the server for an answer. Is it on every phone? Then look at the laptop and its Wi‑Fi. |
| A phone suddenly shows the form to join, with "The host removed you from the room" | Somebody clicked on ✕ at that name in the lobby. Tap **Join game** again: that is a new player. |
| It works on the laptop, but the phones never get past the first page on the public site | The proxy does not let WebSockets through (see the nginx example). Cloudflare, Caddy, Render and Fly do. |
| The game is gone in the middle of a lesson | The process was started again, or a free server fell asleep. Use a plan that is always on. |
| `/host` asks for a key | `HOST_KEY` is set. Open `/host?key=<your key>`. |
| Somebody closed the page | The same phone and browser get the same seat back. A new phone is a new player. |
| The control screen says *Not connected*, or asks *Which room?* | Somebody took the buttons back, or the server was started again. Press **Connect again**. Does it ask for a room? Then type the four new letters from the big screen. Is there a number after that? Type it on the big screen, like the first time. |
| The big screen has no buttons | A control screen is connected. Press 🎛️ at the top right to see the buttons here too. |

## 7. How big, how safe

- One Node process is enough for many classes at the same time. A message is a few kilobytes, and it is only sent when something changes.
- **More classes = more rooms, not more servers.** A room lives in the memory of one process, so never run two copies behind a load balancer. `MAX_ROOMS` sets the limit.
- A room without anybody in it is deleted after `ROOM_TTL_HOURS`. The game stores no personal data: only the name that somebody typed, in memory, until the room is gone.
- On a public server: set `HOST_KEY`, use HTTPS (Caddy, Render and Fly do that by themselves), and run `npm audit` now and then.
- The server checks every action: messages are at most 4 KB and 30 per second, names at most 16 characters, and all rules run on the server. A changed phone page cannot cheat.
  (Playing dirty is something else. That is a [card](./tutorials/SECRET_CARDS.md).)

## 8. Changing the game

| You want to change | Look in |
|---|---|
| Prices, clocks, limits, fines, points | `server/rules.js`. Every number of the game is in this one file |
| Which levels there are, and in which order | `LEVELS` in `server/engine.js`, and `GL.ORDER` in `public/js/content.js`. A test watches that they are the same |
| How a level works | `server/engine.js` and `server/market.js` (Level 1), `server/auction.js` (Level 2), `server/balance.js` (Level 3), `server/trade.js` (Level 4), `server/race.js` (Level 5) |
| The secret cards and the hunt | `server/cards.js` |
| The HEMS | `server/hems.js` |
| How points and results are made | `server/results.js` |
| Every text on the screens, and the Game Master card | `public/js/content.js`; the pages after a level: `public/js/host/reveal.js` |
| The phones | `public/js/views/` |
| The big screen | `public/js/host/` |
| The control screen | `public/js/control.js`; what it says about every step: `public/js/host/desk.js` and `monitor.js` |
| Two windows on one computer | `public/js/host/windows.js`; a phone as control screen: `remote.js` |

How everything is calculated is in **[ALGORITHMS.md](./ALGORITHMS.md)**. Run `npm test` after every change: the tests also check that the amounts in the texts are the same as
in `rules.js`. `npm run dev` starts the server again after every change (and that ends all running games).
