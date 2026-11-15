# Electricity Market Games – GridLock NL

- **`gridlock-live/`** – the multiplayer classroom game: players on phones, facilitator on a big screen, server‑authoritative market rules (Day‑ahead → Imbalance → Intraday → Grid congestion). Start here: `cd gridlock-live && npm install && npm start`, open `http://localhost:3000/host`.
- **`docs/GAME_DESIGN_REVIEW.md`** – review of the step‑by‑step design: bugs found and how the new game fixes them.
- **`docs/HOSTING_GUIDE.md`** – how to host/deploy (LAN, tunnel, VPS, Render/Fly) and how to facilitate a session.
- `src/`, `server.ts` – the earlier single‑browser React simulator (not connected to `gridlock-live`).
