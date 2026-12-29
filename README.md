# Project Handoff: `rift-table` (SpellTable for Riftbound)

## 1. Project Overview

`rift-table` is a free, zero-maintenance, ephemeral webcam tabletop web app for playing **Riftbound TCG** with friends via Discord. Players type `/table` in Discord, click the generated link button, and join a peer-to-peer room with live webcams, Victory Point tracking, and synced Riftbound Battlefields. Discord handles voice chat; the web app handles video and tabletop UI.

---

## 2. Architecture & Tech Stack

* **Frontend:** React + TypeScript + Vite (`src/`).
* **P2P Video & State Sync:** `trystero` (WebRTC peer-to-peer using default Nostr signaling relays—no database or WebSocket server). Rooms are keyed by URL hash (`/#<roomId>`) and disappear when all tabs close.
* **Hosting & Serverless API:** Cloudflare Workers using `@cloudflare/vite-plugin` and the **`cf` CLI** (`cloudflare.config.ts`). Deployed via `npm run build && npx cf deploy`.
* **Discord Integration:** Discord HTTP Interactions (`discord-interactions`) hosted inside the same Worker at `POST /api/discord`. No always-on bot process.
* **Card Data:** Proxied via `GET /api/battlefields` in the Worker from `[https://api.riftcodex.com/cards?type=Battlefield&size=100](https://api.riftcodex.com/cards?type=Battlefield&size=100)` (24h edge cache) with a static fallback list in the frontend.

---

## 3. Requirements & Design Decisions

* **$0 Hosting & Ephemeral Rooms:** No backend server or matchmaking. Anyone can launch a temporary room via `/table` in Discord.
* **Audio:** Explicitly disabled (`audio: false`) in `getUserMedia` because players use Discord Voice Channels.
* **Layout (Locked `100dvh`, Dark Theme):**
* **1v1:** Opponent on top, **Battlefield Strip** in the middle, You on the bottom.
* **3–4 Players:** Split into top/bottom rows around the center Battlefield Strip.
* **Focus Mode:** Clicking **Focus** or double-clicking a tile enlarges it with other feeds in a side strip (`Esc` exits).


* **Camera Controls:** Live camera switcher dropdown (for swapping between webcams and overhead phone mounts like DroidCam/Camo without dropping P2P), plus per-tile hover controls for **180° Rotate**, **Mirror**, **Fit/Fill (`contain`/`cover`)**, and **Focus**.
* **Player Identity & Spectator Mode:**
* Join modal lets users set Display Name + Color (saved in `localStorage` under `rift-table-profile-v2`) and choose **Join as Player** or **Join as Spectator**.
* Spectators do not request camera permissions, do not occupy video tiles, and are shown as a `watching` count in the top bar.
* Each player tile displays their color dot, name, and a synced `- [VP] +` counter in the bottom-right corner.


* **Battlefield Strip:**
* 2 Battlefield dropdowns by default, with a `+ 3rd BF` / `− 3rd BF` toggle (for 3-player Skirmish).
* Dropdowns are grouped by set and display a clickable art thumbnail next to each selector that opens a full-size zoom modal (`Esc` to close).


* **Explicitly Removed / Not Needed:** Priority Hold banner and Battlefield controller/contested status toggles were removed per user request.

---

## 4. Current File Structure & Implementation State

| File | Status | Purpose |
| --- | --- | --- |
| `cloudflare.config.ts` | Live | Configures Worker `rift-table`, `entrypoint: './worker/index.ts'`, `notFoundHandling: 'single-page-application'`, and `runWorkerFirst: ['/api/*']`. |
| `worker/index.ts` | Live | Handles `POST /api/discord` (Ed25519 verification, `PING`, `/table` slash command returning a 6-char `#roomId` link button) and `GET /api/battlefields` (Riftcodex proxy + dedupe + 24h cache). |
| `src/useRiftTable.ts` | Live | Trystero hook syncing `TableState` (`{ vp, battlefields }`) and `PlayerProfile` (`{ name, color, role }`), managing streams, late-joiner sync, `selfId`, and `replaceVideoTrack`. |
| `src/VideoTile.tsx` | Live | Video tile with `srcObject` ref, hover controls (`180°`, `Mirror`, `Fit/Fill`, `Focus`), bottom-left player badge, and bottom-right VP counter. |
| `src/battlefields.ts` | Live | `BattlefieldCard` type, static `BATTLEFIELD_GROUPS` fallback (Origins, Spiritforged, Unleashed, Vendetta, Radiance), and `fetchBattlefields()`. |
| `src/App.tsx` | Live | Full UI: Join/Settings modal, camera enumeration/switching, 1v1 & multi-player split layout, Focus mode, Battlefield Strip with thumbnails, and zoomed card modal. |
| `src/index.css` | Live | Full-viewport `100dvh` dark theme, responsive grid/split layouts, tile overlays, modals, and thumbnail/zoom styles. |

**Discord Setup Status:** App created in Discord Developer Portal, `Interactions Endpoint URL` verified at `https://<worker-url>/api/discord`, `/table` slash command registered globally, and app invited to the user's server (`applications.commands` scope).

---

## 5. Important Technical Quirks (Do Not Regress)

1. **Cloudflare CLI:** This project uses `@cloudflare/vite-plugin` + **`cf` CLI** (`cloudflare.config.ts`), **not** `wrangler.jsonc` / `wrangler deploy`. Always build and deploy with `npm run build && npx cf deploy`.
2. **Trystero API Version:** The installed `trystero` version:
* Passes context objects (`{ peerId }`) to `onPeerJoin`, `onPeerLeave`, `onPeerStream`, and `onMessage`—**not** raw `peerId` strings.
* Does **not** export a top-level `selfId`; use `await room.getSelf()` to get `{ peerId }`.
* Uses `room.makeAction<T>(name)` returning `{ send, onMessage }` (not array destructuring), with `{ target: peerId }` for targeted sends/streams.


3. **Discord API via PowerShell:** Registering slash commands from Windows PowerShell requires a custom `-UserAgent "DiscordBot (...)"` header to avoid Cloudflare error `40333`.

---

## 6. Suggested Next Steps

* **Verify `/api/battlefields` live artwork:** Confirm Riftcodex's response fields (`media.image_url` / `set.label`) map cleanly on the deployed Worker.
* **Card Spotlight Drawer (`Ctrl+K`):** Add a searchable Riftbound card drawer (proxied via `/api/cards` or bundled JSON) so any player can pin a high-res card image + text to the table for everyone when a webcam is blurry.
* **Optional Polish:** Add a free-tier TURN relay fallback in Trystero's WebRTC config if friends on strict mobile/university NATs ever fail to connect P2P.