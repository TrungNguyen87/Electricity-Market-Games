# GridLock Live – Hosting, Deployment & Facilitation Guide

Players join on **their phones**; the facilitator ("master") runs the **host screen** on a laptop connected to a projector/TV and guides the session.

```
 phones (7–30)  ──┐                              ┌── Host screen  /host   (laptop → projector)
 http(s)://server/join/ABCD   ── Node server ─────┘      facilitator controls + script
                              (rules, timers, scores; WebSocket on /ws)
```

Everything lives in `gridlock-live/`. No build step, no database. Needs **Node ≥ 18**.

---

## 1. Quick start (2 minutes, this computer)

```bash
cd gridlock-live
npm install
npm start
```

The console prints the host URL and your LAN address(es), e.g. `Players (LAN): http://192.168.1.20:3000`.
Open **http://localhost:3000/host** on the laptop. The host screen shows a QR code and a 4‑letter room code. Phones scan the QR (or open the address and type the code).

Run the automated checks any time: `npm test` (unit tests, HEMS tests, jargon lint, reveal tests, wire tests, and a full 4‑level simulated game).

### Facilitator Controls at a Glance
- **🎭 Demo Roles:** Interactive phone simulator in the lobby to demonstrate Household, Producer, and Guardian live before Level 1.
- **CPU players:** Add computer-controlled players by role; households respond to prices and producers commit gas.
- **Auto-advance (off by default):** Unchecked by default so the host controls classroom pacing; toggle it on anytime for a hands-off flow.
- **Adaptive Scaling:** Afternoon sunshine covers every household's home and laundry, including CPU households. Additional EV or battery charging can exhaust it, dispatching committed gas or causing imports.
- **Replay & Inspect:** Replay any level (**↺ Replay level** / **🎭 Pick roles**) from Market Cleared or Results, and inspect **📊 Load & Prices**, **⚖️ Price Settlement**, and **👤 Inspect Players** after each round.

## 2. Choose a hosting option

| Option | Best for | Phones need | Effort | Notes |
|---|---|---|---|---|
| **A. Local network / phone hotspot** | Classroom, workshop, no internet needed | Same Wi‑Fi as the laptop | ★ | Cheapest, most reliable if Wi‑Fi allows device‑to‑device traffic |
| **B. Tunnel (Cloudflare Tunnel / ngrok)** | Quick public HTTPS link from your laptop | Any internet | ★★ | Laptop must stay on; good for hybrid/remote groups |
| **C. VPS + Docker + Caddy** | Recurring use, own domain, HTTPS | Any internet | ★★★ | Full control, a few € per month |
| **D. PaaS (Render / Fly.io / Railway)** | No server admin | Any internet | ★★ | Use a plan that does **not** sleep and **one** instance (see §7) |

### Option A – Local network (recommended for a live class)

1. Connect the laptop and all phones to the **same Wi‑Fi**. If venue/guest Wi‑Fi isolates devices ("client isolation"), use a **phone hotspot** instead: turn on a hotspot on a spare phone, connect the laptop and the players to it.
2. On the laptop: `npm start`. Note the `Players (LAN)` address.
3. Allow inbound connections to port 3000 if the OS asks (Windows Defender Firewall → "Allow access"; Linux: `sudo ufw allow 3000/tcp`).
4. Open `http://localhost:3000/host`. The QR code uses the LAN address automatically. If it picked the wrong network adapter, click **"Phones can't connect? Change the address"** and type the right one, or start with `PUBLIC_URL=http://192.168.1.20:3000 npm start`.
5. Limitation: plain `http` on a LAN means the browser can't hold a screen wake‑lock. Ask players to set **Auto‑lock = Never** during the game (phones that sleep reconnect automatically and keep their seat, but they miss live moments).

### Option B – Tunnel from your laptop

```bash
npm start                                     # terminal 1
cloudflared tunnel --url http://localhost:3000   # terminal 2 – prints https://<random>.trycloudflare.com
# or: ngrok http 3000

.\bin\cloudflared.exe tunnel --url http://localhost:3000
```

Start the server with the public address so the QR code is right:

```bash
PUBLIC_URL=https://<random>.trycloudflare.com npm start
```

WebSockets work through both tools. Open `https://<random>…/host` on the laptop.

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

## 3. Configuration (environment variables)

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | HTTP + WebSocket port (PaaS usually injects this) |
| `PUBLIC_URL` | – | Address phones use; drives the QR code. Required behind a tunnel/proxy |
| `HOST_KEY` | – | If set, only someone who knows it can open `/host` and create rooms. **Always set on a public server.** Open `/host?key=…` once; the browser remembers it |
| `MAX_ROOMS` | `60` | Simultaneous rooms |
| `MAX_PLAYERS` | `30` | Players per room |
| `ROOM_TTL_HOURS` | `8` | Idle empty rooms are deleted after this |

## 4. Before the session – checklist

- [ ] Server running; `http(s)://…/healthz` answers.
- [ ] Open `/host` on the projector laptop; browser full‑screen (F11), zoom 100–125 %.
- [ ] Test with your own phone: scan the QR, join, then remove yourself with ✕ on the host screen.
- [ ] Laptop on power, sleep disabled, notifications off.
- [ ] Decide timings (lobby → ⏱ Timings): defaults are 90 s planning, 60 s intraday, 40 s congestion, 15 s per live slot. Add ~30 s per phase for first‑time groups.
- [ ] Plan the team: about **3 Households : 3 Producers : 1 Guardian**. Smaller groups are fine: robots play missing roles.
- [ ] Do **not** open the game on two host screens for the same room; refresh is fine (the host reconnects with its stored token).

## 5. Run of show (≈ 60–75 min for 4 levels)

| Time | Step | Facilitator does |
|---|---|---|
| 0–5 | **Lobby** | Show QR + code. Wait for green dots. Click role chips to balance the team. Read the lobby script in the side panel. **START GAME** |
| each level | **Briefing** | Read the level script aloud; players read their own role card. **Start level** when phones show the briefing |
| 5–8 | **Plan (day‑ahead)** | Narrate bucket prices moving. Use **+30 s** if needed. Early finish: when everyone shows 🔒 the phase advances |
| 2 | **Market result** | Ask the script's question: *"Who set the price?"* Celebrate savings, point at idle gas |
| L3+ 3–4 | **Intraday** | Read the radar alert. Encourage price competition between sellers |
| L4 3 | **Grid congestion** | Ask the Guardian to explain the bounty; watch pipes turn from red to green |
| L2+ 2–3 | **Live delivery** | Don't talk over it. Read the ticker out loud after each slot |
| 5 | **Results** | Debrief with the script question, then the next level |
| 5 | **Final podium** | Key take‑aways, **Back to lobby** to replay with swapped roles |

Controls (right panel): **Next/Skip** (phase action), **Pause/Resume**, **+30 s / −10 s**, **Announce** (message in the ticker), **Replay level**, **Level 1‑4 jump**, **Auto‑advance** (turn off for fully manual pacing). Below the controls the **Facilitator** card changes with every phase: *say / ask / tip*.

Tips: keep the first level slow – it teaches the one idea everything else builds on (*the last brick sets the price*). Ask Households to talk to each other during planning; the herd effect (everyone moves to the sunny slot) is the lesson. In Level 2 do **not** warn about the cloud.

## 6. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Phone says "No room XXXX" | Wrong code, or server restarted (rooms are in memory). Restart the room from `/host`, players re‑scan |
| QR opens `localhost` or a wrong IP | Start with `PUBLIC_URL=…` or use **Change the address** on the host lobby |
| Phones can't reach the laptop on Wi‑Fi | Client isolation → use a hotspot; or firewall blocks port 3000 |
| "Reconnecting…" banner | Weak network. The phone retries automatically and keeps its seat |
| Works on laptop, WebSocket fails on the public site | Proxy lacks WebSocket upgrade (see nginx snippet); Cloudflare/Caddy/Render/Fly pass it through |
| Game vanished mid‑session | Process restarted or free PaaS instance slept. Use an always‑on plan; restart policy `always` |
| Host screen asks for a key | `HOST_KEY` is set. Open `/host?key=<your key>` |
| Player closed the tab | Opening the same link on the same phone restores their seat. A new phone/browser = new player; remove the old one with ✕ in the lobby |
| Late player | Held as "pending", joins at the next level |
| Someone is slow | **+30 s** or **Skip**; unlocked plans are used as they stand |

## 7. Capacity, scaling and security

- One Node process comfortably serves dozens of players; state messages are a few KB and only sent when something changes. Test result: 7 simulated phones through all 4 levels, plus 300+ rapid taps in Level 4, without issue.
- **Scale = more rooms, not more servers.** Rooms live in one process's memory, so do not run multiple replicas or load‑balance one room across instances. For many parallel classes use a bigger single instance (`MAX_ROOMS`).
- Rooms are deleted after `ROOM_TTL_HOURS` when empty. No personal data is stored: only a chosen display name, kept in memory.
- Public deployment: set `HOST_KEY`, serve over HTTPS (Caddy, Render, Fly do this automatically), keep dependencies updated (`npm audit`).
- Inputs are length‑limited (4 KB frames, name 16 chars) and rate‑limited per connection; all game actions are validated server‑side, so modified clients can't cheat.

## 8. Developing / changing the game

| Want to change | Edit |
|---|---|
| Prices, fleet sizes, star thresholds, frequency slope, weather events | top of `server/engine.js` (`COST`, `FLEET`, `HZ_*`, `levelEvents`) |
| Facilitator script and phone coach tips | `public/js/common.js` (`GL.SCRIPT`, `GL.COACH`) |
| Phone screens / host screens | `public/js/player.js`, `public/js/host.js` |
| Look and feel | `public/css/style.css` |

Run `npm test` after every change; `npm run dev` restarts the server on file changes (this ends running rooms).
