# Electricity Market Games – GridLock

Games that let people **discover how the Dutch electricity market works by playing it**.

<p align="center">
  <img src="docs/screenshots/host-lobby.jpg" alt="GridLock Live host screen: room code, QR code and the player roster" width="100%">
</p>

## ⚡ GridLock Live — the multiplayer classroom game  (`gridlock-live/`)

Players on **phones**, a Game Master on a **projector**, one shared electricity system. Pick a role — 🏠 Smart Household, ⚡ Power Producer
or 🛡️ Grid Guardian — and play four short levels. Each level adds exactly one new market, so the game gets harder as the group gets
better: the daily price auction → the live 50 Hz grid → the fix-it bazaar → the east–west cable. After every level a story card reveals
what you just discovered and what the real market calls it.

```bash
cd gridlock-live
npm install
npm start            # then open http://localhost:3000/host and let players scan the QR code
```

| I want to… | Read |
|---|---|
| **browse all guides & videos by category** | [docs/tutorials/README.md](docs/tutorials/README.md) |
| **run a session** (setup, player cap & per-role CPUs) | [docs/HOW_TO_START.md](docs/HOW_TO_START.md) |
| **learn the roles** — Game Master, Household, Producer, Guardian | [docs/GAMEPLAY_TUTORIAL.md](docs/GAMEPLAY_TUTORIAL.md) |
| **read level-by-level Host & Player guides** (Levels 1–4) | [Level 1](docs/tutorials/level-1/HOST_GUIDE.md) · [Level 2](docs/tutorials/level-2/HOST_GUIDE.md) · [Level 3](docs/tutorials/level-3/HOST_GUIDE.md) · [Level 4](docs/tutorials/level-4/HOST_GUIDE.md) |
| **watch** narrated tutorial videos (with spoken audio & captions) | [docs/VIDEO_GUIDE.md](docs/VIDEO_GUIDE.md) |
| host it online (tunnel, Docker, Render, Fly.io) | [docs/HOSTING_GUIDE.md](docs/HOSTING_GUIDE.md) |
| see the full project README (features, scripts, layout) | [gridlock-live/README.md](gridlock-live/README.md) |
| understand the design | [docs/BOARD_GAME_UI_SPEC.md](docs/BOARD_GAME_UI_SPEC.md) · [docs/BOARD_GAME_UI_IMPLEMENTATION.md](docs/BOARD_GAME_UI_IMPLEMENTATION.md) · [docs/GAME_DESIGN_REVIEW.md](docs/GAME_DESIGN_REVIEW.md) |
| contribute to the UI | [docs/UI_V2_ARCHITECTURE.md](docs/UI_V2_ARCHITECTURE.md) |

<p align="center">
  <img src="docs/screenshots/host-live-seesaw.jpg" alt="Live grid: a brass seesaw keeps the frequency at 50 Hz" width="49%">
  <img src="docs/screenshots/host-east-west-cable.jpg" alt="Level 4: the east-west cable is overloaded and needs a pair of actions" width="49%">
</p>

## Repository map

| Path | What it is |
|---|---|
| `gridlock-live/` | the multiplayer game: Node server (`server/`), phone + host web apps (`public/`), tests (`test/`) |
| `docs/` | guides, design spec, reference art (`docs/art/`), screenshots, tutorial videos (`docs/videos/`) |
| `src/`, `server.ts` | the earlier React prototype with its own small Express/WebSocket server (not connected to `gridlock-live`) |
