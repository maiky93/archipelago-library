# Archipelago Library — Self-Hosting Roadmap & Agent Notes

This document captures the current project setup and planned additions for running **Archipelago Library** on a self-hosted Linux games server. It is written to be handed directly to local coding agents.

---

## Current State Summary

Already implemented and working:

- **Full-stack Node + React app** (`server/` modules + Vite SPA, React 19, Tailwind v4, TypeScript).
- **Live Google Sheets ingestion** (`GET /api/catalog`) combining CSV export (accurate row values & `18+ / Unrated` flags) with all `<tbody>` sections of `htmlview` (extracting clickable download, setup guide, and Discord thread links across 900+ worlds).
- **Server-side snapshot history** (`POST /api/catalog/snapshot`, stored in `data/catalog-history.json`) with baseline tracking, field-level change detection, `Newly Added` / `Updated` filters, and `Recently Added` / `Recently Updated` sorts.
- **Cover art & metadata proxy** (`POST /api/metadata`) using **IGDB v4** (Twitch Client Credentials, throttled to ≤ 4 req/s) with key-less **Steam Store Search** fallback and styled typographic poster fallbacks. Metadata JSON cached in `data/metadata-cache.json`.
- **Steam-inspired Library UI**: collapsible filter sidebar, resizable **Grid / List** views with continuous size slider, slide-over detail drawer, 18+ / After Dark toggle (hidden by default), **Collections** manager with JSON backup import/export, **Guide & FAQ**, and a multi-tab **YAML Editor** with real-time validation and two-way Player Inspector.
- **Docker deployment**: multi-stage `Dockerfile` (Node 24 slim, drops to `PUID:PGID`), GitHub Actions publishing `ghcr.io/maiky93/archipelago-library` (amd64 + arm64) on every push to `main`, production compose in `deploy/` (with optional `cloudflared` tunnel service) and `deploy/update.sh` for one-command updates. See `DEPLOY.md`.
- **Modular server** in `server/` (catalog, metadata, routes, storage with atomic writes), bundled with esbuild to `dist-server/server.mjs`.

---

## Planned Additions

### 1. Local Thumbnail & Cover Art Image Cache

**Goal:** Download cover art images onto the Linux server disk instead of loading them from Steam/IGDB CDNs on every browser visit, making grid scrolling dramatically faster and resilient to external CDN hiccups.

- **Storage location:** Store downloaded images inside `data/covers/` (already inside the persisted Docker volume `/app/data`).
  - Example naming: `data/covers/<game-id>-cover.jpg`, `data/covers/<game-id>-thumb.jpg`, and optional `data/covers/<game-id>-banner.jpg`.
  - Use strict `path.basename` + `path.resolve` boundary checks (`resolved.startsWith(COVERS_DIR + path.sep)`) whenever writing or serving files.
- **Backend changes (`server/metadata/`):**
  - When `resolveMetadata` finds a `coverUrl` (IGDB or Steam), download it server-side (validate `https:` and allowlisted hosts `images.igdb.com` / `cdn.cloudflare.steamstatic.com`, enforce a max byte limit e.g. 5 MB and timeout).
  - Save the image to `data/covers/` and store local paths (e.g. `/api/covers/<id>-cover.jpg`) in `GameMetadata` while keeping the original external URL as `remoteCoverUrl` fallback.
  - Serve cached images via `GET /api/covers/:file` with `Cache-Control: public, max-age=604800, immutable` and proper `Content-Type`.
  - Optional: add `sharp` to generate a small WebP thumbnail (`~300px` wide) for fast **Grid** and **List** views, keeping the full-res image for the **Detail Drawer**.
  - Optional: add an admin-only **"Warm Cover Cache"** endpoint/button that crawls uncached games in the background while honoring IGDB's 4 req/s rate limit (and shows simple progress).
- **Frontend changes:**
  - Zero major rework needed — `GameCover` already accepts `coverUrl` and `coverFallbackUrl`, so falling back to `remoteCoverUrl` or the styled typographic poster works automatically.
- **Checklist:**
  - [ ] Create `data/covers/` helper with path-confinement validation
  - [ ] Download & validate cover images (host allowlist, content-type, size cap)
  - [ ] Add `GET /api/covers/:file` route with long cache headers
  - [ ] Optional: generate resized WebP thumbnails with `sharp`
  - [ ] Optional: add background cache warm-up route & button (skip already-cached files)

---

### 2. Simple User Accounts (Username + Password)

**Goal:** Lightweight per-user accounts for a small group of friends on a self-hosted server so everyone has their own persistent favorites, played tracker, notes, custom collections, and YAML drafts across browsers/devices.

- **Security baseline (simple, dependency-free):**
  - Hash passwords with Node's built-in `crypto.scryptSync` + per-user random salt (`crypto.randomBytes(16)`), verified with `crypto.timingSafeEqual` (never store plaintext passwords).
  - Issue random session tokens (`crypto.randomBytes(32).toString('hex')`) stored server-side and sent via `HttpOnly; SameSite=Lax` cookies (or `Authorization: Bearer` header). Add `Secure` automatically when served over HTTPS.
  - Add a simple `isAdmin` boolean on users (first registered account becomes admin, or configured via env var) to gate server-wide actions like **Save Snapshot**, **Warm Cover Cache**, and future **Room Hosting / `.apworld` uploads**.
  - No email verification or OAuth needed — just username + password.
- **Data storage:**
  - Store users, sessions, and per-user library state inside `data/` — either **SQLite** (`better-sqlite3` or Node 22 built-in `node:sqlite`) for clean atomic updates, or simple JSON files under `data/users/` for zero extra dependencies.
  - Keep the catalog read-only and viewable even when logged out; require login only to sync personal lists/YAMLs or access host controls.
- **Suggested API endpoints:**
  - `POST /api/auth/register` — creates account (username rules: 2–32 chars, safe charset; password min length; optional invite code via `INVITE_CODE` env var if desired).
  - `POST /api/auth/login` — verifies password, starts session.
  - `POST /api/auth/logout` — clears session.
  - `GET /api/auth/me` — returns `{ user }` or `{ user: null }`.
  - `GET /api/user/library` & `PUT /api/user/library` — loads/saves `{ favorites, played, collections, preferences }`.
  - `GET /api/user/yamls` & `PUT /api/user/yamls` — syncs YAML editor drafts.
- **Migration UX:**
  - On first sign-in, if the browser already has data in `localStorage` (`archipelago_library_state_v1` / `archipelago_yaml_drafts_v1`), offer a one-click **"Import Local Data to Account"** prompt so nothing is lost.
- **Checklist:**
  - [ ] Choose storage backend (SQLite recommended for multi-user writes, or per-user JSON)
  - [ ] Implement `scrypt` password hashing & session management
  - [ ] Add auth & per-user library/YAML routes
  - [ ] Add Login / Register / Account menu in `TopBar`
  - [ ] Add optional `localStorage` → account migration prompt
  - [ ] Gate admin actions (`snapshot`, cache warm-up, room hosting) behind `isAdmin`

---

### 3. Self-Hosted Archipelago Rooms & Live Trackers

**Goal:** Turn the server into a control panel to generate seeds from the YAML Editor, launch/manage Archipelago multiworld rooms, and monitor live player progress and trackers from the same webpage.

> **Important Security Note:** Custom `.apworld` files run arbitrary Python code during world generation and hosting. Run Archipelago inside a **separate, unprivileged Docker container** (never inside the Node container with root access), restrict room creation and `.apworld` uploads to admin accounts, and keep the instance private to trusted friends.

> **Decision (2026-12-25): Engine abstraction.** Start with Archipelago's **official WebHost** (`WebHost.py`) as the companion container, because it already provides generation, room hosting, web trackers and a room console. All Node code talks to it through an `ArchipelagoEngine` interface (`generate()`, `getSeedStatus()`, `listRooms()`, `getRoom()`, `getTracker()`, `sendCommand()`, `listWorlds()`, `uploadWorld()`…) with a `WebHostEngine` implementation. A future `CustomSidecarEngine` (our own FastAPI helper wrapping `Generate.py` / `MultiServer.py` for full control: live stdin console, custom trackers, per-room settings) can then replace or sit beside it without touching UI/routes. The UI must only use our own `/api/rooms/*` routes, never call WebHost directly.

> **Deployment target:** Linux games server (Linux Mint / Cinnamon) running Docker Compose, exposed via **Cloudflare Tunnel** at `archipelago.maikyy.org`. Consequences:
> - Trust proxy headers (`app.set('trust proxy', …)`), always `Secure` cookies, use `CF-Connecting-IP` for rate limiting login.
> - The web UI goes through the tunnel; **Archipelago game connections are WebSockets on per-room ports** and need a spike: either (a) route via the tunnel on 443 (per-room hostnames or a path-based WS proxy in Node, clients connect with `wss://…:443`), or (b) port-forward a small game port range (e.g. `38281-38290`) on the router with a DNS-only (grey-cloud) record like `play.maikyy.org`. Option (b) is the most compatible with all AP clients.
> - Optionally put **Cloudflare Access** in front of admin routes as defense in depth.

#### Phase A — Read-Only Rooms & Live Tracker Tab *(lowest risk, fastest win)*
- Add a **Rooms** tab to `TopBar` that connects to already-running Archipelago rooms.
- Store configured rooms (name, host, port, password optional, tracker URL) in `data/rooms.json` or SQLite.
- Use Archipelago's documented WebSocket protocol (JSON packet stream over `ws://` / `wss://`) to display:
  - Room online/offline state, connected players, slot names, and games.
  - Progress bars (checks completed / total checks per slot).
  - Live item/hint feed (filterable by player).
  - Copyable connect string (`host:port`) and quick links to the room's built-in web tracker.

#### Phase B — Companion Python Archipelago Container in Docker Compose
- Add an `archipelago` service to `docker-compose.yml` based on an isolated Python image running Archipelago from source/release.
- Share dedicated volumes between containers:
  - `./ap-data/custom_worlds` → `.apworld` files
  - `./ap-data/players` → generated/uploaded `.yaml` files
  - `./ap-data/output` → generated `.zip` seed packages & spoiler logs
- Expose the multiworld port range (e.g. `38281` or `38280-38299/tcp`).
- Keep the control bridge internal-only on the Docker network (e.g. a small FastAPI/Flask helper inside the Archipelago container not exposed to the host internet, authenticated with a shared secret from `.env`).

#### Phase C — Seed Generation, Room Lifecycle & `.apworld` Management
- **Send YAML to Room Builder:** Add a button in `YamlEditorView` to save/queue a player YAML into a room draft.
- **Generate Multiworld:** Node asks the internal Archipelago helper to run `Generate.py` on the room's selected YAMLs, streaming stdout/stderr logs to the UI and storing the resulting `.zip` seed + spoiler log (admin-only spoiler download toggle).
- **Room Start / Stop / Restart:** Launch `MultiServer.py` processes on allocated ports, persist PID/state, expose live room console logs, and auto-show the room in the Phase A tracker view.
- **`.apworld` Manager (Admin only):** List installed `.apworld` files in `custom_worlds/`, show version/modified date, upload `.apworld` zips (validate extension + max size), or remove old versions. Optionally flag games in the Library grid/list that are already installed on your server!

- **Checklist:**
  - [ ] Phase A: Add `Rooms` tab + WebSocket client for live Archipelago room status/checks/hints
  - [ ] Phase B: Build isolated Python `archipelago` companion Dockerfile & internal API
  - [ ] Phase B: Wire shared volumes & port range in `docker-compose.yml`
  - [ ] Phase C: Connect `YAML Editor` drafts to room generation queue
  - [ ] Phase C: Add seed generation log streaming, spoiler access controls, and start/stop controls
  - [ ] Phase C: Add admin-only `.apworld` manager + "Installed on Server" library filter

---

### 4. Platform Filter (Steam / Switch / N64 / PS1 / …)

**Goal:** Add a **Platform** facet to the left `FilterSidebar` (next to Stability / PR Status / AI Disclosure) so games can be filtered by the system they run on, e.g. *PC (Steam)*, *Nintendo Switch*, *N64*, *SNES*, *GBA*, *PS1*, *PS2*, *GameCube*.

- **Data sources (combined, in priority order):**
  1. **Manual admin override** per game (stored server-side, e.g. `data/platform-overrides.json` or SQLite) for wrong/missing matches.
  2. **Title hints** from the sheet, e.g. `(SNES)`, `(GBA)`, `(N64)` (currently stripped by `cleanTitleForSearch`, so parse them *before* stripping).
  3. **IGDB `platforms.name`** (already fetched in `queryIgdb`) and Steam fallback (`PC (Steam)`).
- **Normalization:** Map raw names to a canonical list + family grouping, e.g.
  - *Nintendo*: NES, SNES, N64, GameCube, Wii, Wii U, Switch, Game Boy / GBC, GBA, DS, 3DS
  - *PlayStation*: PS1, PS2, PS3, PS4, PS5, PSP, Vita
  - *Sega*: Master System, Genesis / Mega Drive, Saturn, Dreamcast, Game Gear
  - *PC*: Steam, GOG, itch.io, Other PC
  - *Xbox*, *Other / Unknown*
  - Show family as a collapsible group with individual systems inside; show counts like the other facets.
- **Important constraint:** Metadata is currently loaded **lazily per visible card** (`useMetadataLoader` + `IntersectionObserver`), so filtering on platform needs metadata for *all* games. Options:
  - Include resolved platforms in `GET /api/catalog` from the server-side metadata cache, and
  - Reuse the **"Warm Cover Cache"** background crawl (§1) to resolve metadata for every game up front.
  - Games with unknown platform go into an *Unknown* bucket (never silently hidden).
- **Note:** IGDB lists *every* platform a game released on. For Archipelago what matters is the version the APWorld targets (e.g. *Ocarina of Time* → N64, not 3DS). Prefer title hints / overrides over IGDB when present; optionally let the APWorld setup-guide text hint at the emulator/system.
- **Checklist:**
  - [ ] Add `platforms: string[]` (canonical) + `platformSource` to the catalog/game model
  - [ ] Parse platform hints from sheet titles before cleaning
  - [ ] Platform normalization table (raw name → canonical system → family)
  - [ ] Ship platforms with `/api/catalog` from server metadata cache; warm cache for all games
  - [ ] `Platform` facet in `FilterSidebar` (grouped by family, with counts) + persist selection in preferences
  - [ ] Admin override UI in `GameDetailDrawer`
  - [ ] Optional: platform column in List view + platform sort

---

## Nice-to-Have Backlog

- **Subpath / reverse-proxy base path support:** Allow optional `BASE_PATH` env var (for hosting at `domain.com/archipelago/` via Caddy/Nginx/Traefik instead of a subdomain).
- **Automated snapshot schedule:** Optional daily cron/interval in the server to snapshot the Google Sheet automatically and track changelog history over time.
- **Tools / Meta / Hint Games tab:** Parse the sheet's `"Tools, Meta Games, & Hint Games"` tab (`gid=857819707`) as a browseable section alongside Playable Worlds.
- **Server-side Discord webhook:** Optional webhook URL in `.env` to post updates when new rooms spin up or newly added `Stable` worlds appear on the sheet.
- **Multi-user collection sharing:** Allow marking a custom collection as "Shared with Friends" once user accounts are added.

---

## Local Linux / Docker Reference

See **`DEPLOY.md`** for the full guide.

- **Server folder:** `~/archipelago-library` containing `docker-compose.yml`, `.env`, `update.sh` (copied from `deploy/`) and `data/`.
- **Start:** `docker compose up -d`
- **Update:** `./update.sh` (pulls the newest `ghcr.io/maiky93/archipelago-library:latest`, recreates the container, keeps `./data`).
- **Health check:** `GET /api/health` returns `{ ok, version, igdbConfigured, hasSnapshot, baselineDate }`.
- **Important files to keep backed up:**
  - `.env`
  - `data/catalog-history.json` (snapshot history)
  - `data/metadata-cache.json` (cover metadata cache)
  - `data/covers/` (once local cover caching is implemented)
  - Future user DB & `ap-data/` volumes
