# Archipelago Unofficial Games Library

A sleek, Steam-inspired dark launcher web app for browsing, filtering, and organizing unofficial **Archipelago** multiworld randomizer games pulled live from the community Google Sheet, enriched with cover art and metadata via an IGDB server proxy and resilient fallbacks.

---

### User Review & Critical Decisions

> [!IMPORTANT]
> Your Phase 1 choices are locked in below. Before we start building, please confirm the two remaining technical choices (or say "Proceed" to accept the recommended defaults).

- **Confirmed — Data Source**: Live fetch from the public Google Sheet CSV export (`1iuzDTOAvdoNe8Ne8i461qGNucg5OuEoF-Ikqs8aUQZw`), plus smart detection/fetching of the playable games tab alongside the Welcome/FAQ definitions tab you attached.
- **Confirmed — Cover Art & Metadata**: Server-side **IGDB API v4** proxy (Twitch Client Credentials flow, respecting the 4 req/sec rate limit) with graceful key-less fallbacks when credentials are missing or a game isn't matched.
- **Confirmed — Visual Aesthetic**: Dark launcher aesthetic inspired by Steam (cool charcoal-slate surfaces, crisp electric-blue primary accent, clean flat hierarchy, poster-first grid).
- **Confirmed — V1 Feature Scope**:
  - Multi-facet filters for **Stability** (`Stable`, `Unstable`, `Broken in Main`), **PR Status** (`Core`, `Merged`, `In Review`, `Not PRing`), and **AI Disclosure** (`Unknown`, `None`, `Consulted`, `Minimal`, `Moderate`, `Extensive`).
  - **18+ / Unrated (After Dark)** visibility toggle (hidden by default for safe browsing).
  - **Slide-over game detail drawer** with APWorld download links, Archipelago / After Dark Discord links, setup notes, safety reminder, and metadata.
  - **Grid / List view modes** with editable size slider, search, and sorting.
  - **Favorites, Played tracker, and Custom Collections**.
- **Open Choice 1 — Persistence for Collections & Tracker**:
  - *Recommended default*: **Browser `localStorage`** for instant zero-login setup (with optional JSON export/import backup so you never lose your collections).
  - *Alternative*: **Firebase Firestore + Google Sign-In** if you want favorites, played status, and collections synced across multiple devices.
- **Open Choice 2 — Cover Art API Keys**:
  - The IGDB server proxy reads `TWITCH_CLIENT_ID` and `TWITCH_CLIENT_SECRET` from server environment secrets (never exposed in the browser or UI inputs).
  - *Recommended default*: **Automatic fallback chain** so the library looks great even before Twitch keys are added — `IGDB v4` → `Steam Store Search` public artwork (`library_600x900.jpg` key-less fallback) → styled typographic poster cards.

> [!NOTE]
> **Attachment Analysis Finding**: The CSV you uploaded is the **Welcome / FAQ tab** of the Archipelago Games Sheet. It provides exact official definitions for Stability, PR Status, and AI Disclosure tags (plus Discord/AD invite URLs and custom-world safety warnings), which we will embed directly into our interactive filter tooltips and detail drawer. To display the actual games catalog, the server will fetch the spreadsheet's HTML tab index (or target `gid`) to locate the **Playable Worlds** sheet tab automatically and parse its headers dynamically so column reorders won't break the app.

---

### 1. Overview & Core Concept

- **What It Does**: Transforms a dense, unfilterable community Google Sheet into a fast, visual game launcher library. Users can scan hundreds of unofficial APWorlds by cover art, filter by host-readiness and disclosure tags, inspect APWorld & Discord links in a slide-over drawer, and curate personal multiworld lists.
- **Target Audience / Persona**: Archipelago players and multiworld hosts who want to discover new unofficial games, check stability before hosting a room, and keep track of games they've already played or want to pitch to friends.
- **Key Value**: Eliminates the spreadsheet friction noted in the sheet's own FAQ ("File → Make a Copy → Convert to Table just to sort"). Gives instant sorting, filtering, safe After Dark gating, real cover art, and persistent personal organization in one clean viewport.

---

### 2. User Experience & Visual Design

#### Key User Flows

1. **First Load & Live Sync**:
   - The app opens immediately to the full 1440px launcher workspace with skeleton poster cards matching exact final dimensions (zero layout shift).
   - The backend fetches and parses the live Google Sheet tabs, caches the normalized catalog (with a manual **Refresh Sheet** button and last-synced timestamp), and progressively enriches visible cards with cover art and metadata.
2. **Browse, Resize & Switch Views**:
   - Toggle cleanly between **Poster Grid** (`2:3` vertical box art) and **Dense List** (`38px–48px` tabular rows with mini cover thumbnail, game title, Stability, PR Status, AI Disclosure, Played toggle, and Favorite button).
   - Drag the continuous **Size Slider** in the library toolbar to scale grid cards smoothly from compact shelf (`~130px` wide) to showcase posters (`~280px` wide), or list row density from compact to comfortable.
3. **Search, Filter & Sort**:
   - Left sidebar (`256px` wide, collapsible on smaller viewports) holds instant search, **Collections** (`All Games`, `Favorites`, `Played`, `Unplayed`, plus user-created custom collections), **Stability**, **PR Status**, **AI Disclosure**, **18+/After Dark** toggle, and a **Clear Filters** reset button.
   - Sort dropdown supports Title (A–Z / Z–A), Stability tier, PR Status, Release Year (when enriched), Favorites first, and Recently Played.
4. **Inspect Game Details & Take Action**:
   - Clicking any game opens a right-side **Slide-Over Detail Drawer** displaying: full cover art / blurred backdrop scrim, game summary & genres (when matched via IGDB/Steam), APWorld stability/PR/disclosure context with plain-English definitions pulled from the FAQ, original sheet notes, **Favorite** & **Played** toggles, **Add to Collection** selector, **APWorld / GitHub / Docs** external links, **Discord / After Dark** thread links (with server invite hint), and a concise reminder to place `.apworld` files in `custom_worlds` and only download from trusted sources.
5. **Organize Personal Lists**:
   - Users can create, rename, and delete custom collections (e.g., *"Next Multiworld"*, *"Co-op Night"*, *"Short Syncs"*), quickly assign games from either the card quick-action overlay or the detail drawer, and export/import their library state as JSON.
6. **Empty, Loading & Error States**:
   - *Loading*: Matching poster/row skeletons during initial sheet fetch; subtle non-blocking shimmer while cover art resolves.
   - *Empty*: Clear message when filters match zero games with a one-click **Reset Filters** action.
   - *Error*: Friendly inline banner with **Retry Sync** if the Google Sheet is temporarily unreachable, falling back cleanly to the last cached snapshot.

#### Visual Identity & Theme

- **Aesthetic Direction**: **Dark Launcher Minimalism** — modeled on the clarity and craft of modern desktop game launchers (Steam Library / Playnite), avoiding neon sci-fi clutter, fake telemetry tickers, or nested rounded card sandwiches.
- **Color Palette & Mood** (60 / 30 / 10 cool neutral distribution, strictly cool-tinted neutrals):
  - *60% Dominant Canvas (`--background`)*: Deep obsidian-slate `#0E1116` for the main library viewport.
  - *30% Structural Surfaces (`--surface` / `--sidebar`)*: Matte blue-slate `#151A22` sidebar & toolbar, `#1B222C` elevated drawer/menu, subtle `1px solid #252E3B` hairlines (single elevation depth, never nested borders).
  - *10% Accent (`--primary`)*: Crisp Steam-inspired sky-cerulean `#3B9EEB` (hover `#54AEF3`) reserved strictly for primary actions, active collection states, focus rings, and slider tracks.
  - *Semantic State Colors (always paired with explicit text labels — never color alone)*:
    - Stable / Core / Merged: `#34D399` text/subtle marker
    - Unstable / In Review: `#F59E0B` text/subtle marker
    - Broken in Main / 18+ Warning: `#F87171` text/subtle marker
    - Muted metadata: `#8B98AB` (maintaining WCAG AA contrast ≥ 4.5:1 against `#151A22` and `#0E1116`)
- **Typography & Hierarchy** (anti-defaulting pairing, optical compensation on dark backgrounds):
  - *Display / Brand / Titles*: `Outfit` (600–700 weight, `text-wrap: balance` on drawer titles, slight `+0.01em` tracking on dark surfaces).
  - *Body / UI Controls*: `Plus Jakarta Sans` (400–500 weight, `13px–15px` crisp scannability for dense library lists and sidebar filters).
  - *Counts / Years / Indices*: `JetBrains Mono` with `font-variant-numeric: tabular-nums` for right-aligned game counts, release years, and row counts.
- **Top Bar Contract & Layout Architecture**:
  - Clean single-row top bar with 3 focused zones separated by `gap-8`:
    1. *Brand wordmark* (`Archipelago Library`, single line, no subtitle pill or pulsing dot).
    2. *Concise single-line nav links* (`Library`, `Collections`, `Guide & FAQ`, `Sheet Source`).
    3. *1 primary action* (`Sync Sheet` button).
  - Library workspace toolbar sits directly below the top bar inside the main canvas: Search input, Sort selector, `Grid | List` segmented switch, **Size Slider**, and visible game count.
- **Zero-Pill Metadata & Restraint**:
  - No static pill enclosures or colored capsule badge sandwiches on cards or list rows. Static metadata (Stability, PR Status, AI Disclosure, Year) renders as clean unboxed inline text with typographic separators (`·`) or aligned table columns.
  - Interactive filter toggles and view switchers use clean flat `<button>` segments with subtle active surface shifts.
  - Zero `//` headers, zero decorative pulsing dots, zero thick left accent borders (`border-l-4`).
- **Interactive Feedback & Motion**:
  - Poster hover: subtle `transform: scale(1.03)` (`160ms cubic-bezier(0.16, 1, 0.3, 1)`) revealing a dark gradient scrim (`from-black/85 via-black/40 to-transparent`) with title and quick Favorite/Played toggles.
  - Drawer open/close: crisp compositor-only `transform` + backdrop `opacity` transition (`200ms`).
  - Full `prefers-reduced-motion` support and visible keyboard focus rings (`focus-visible:ring-2`).

---

### 3. Key Product Decisions & Trade-Offs

- **Decision 1: Header-Driven Sheet Parsing & Multi-Tab Auto-Discovery**
  - *Chosen Approach*: The backend downloads the sheet's public tab metadata + CSV export (`export?format=csv&gid=...`), locates the game catalog tab dynamically, parses FAQ definitions from the Welcome tab (`gid=58422002`), and maps columns flexibly by header keyword matching (title, stability, PR status, disclosure, 18+/unrated, notes, links).
  - *Why*: Community spreadsheets occasionally add/reorder columns or tabs; dynamic mapping prevents brittle index bugs and keeps data fresh whenever maintainers update the sheet. Also bypasses browser CORS restrictions completely.
  - *Alternatives Considered*: Hardcoding the uploaded CSV (rejected because it only contained the Welcome/FAQ tab and goes stale); Google Sheets OAuth API (rejected per user choice for frictionless zero-login public access).

- **Decision 2: Server-Side IGDB Proxy with Smart Rate-Limiting & Fallbacks**
  - *Chosen Approach*: A dedicated backend metadata service manages Twitch OAuth token caching, queues IGDB v4 queries strictly under **4 requests/sec** (max concurrent cap), normalizes game titles (stripping annotations like `(Demo)`, `(SNES)`, `APWorld`, edition tags), caches matched results on the server disk/memory for repeat loads, and falls back gracefully:
    1. **IGDB API v4** (`t_cover_big_2x` portrait art, summary, genres, release year, platforms) when `TWITCH_CLIENT_ID` & `TWITCH_CLIENT_SECRET` are set.
    2. **Steam Store Search API** (key-less public search returning `library_600x900.jpg` Steam vertical posters & short descriptions) when IGDB credentials aren't configured or return no match.
    3. **Styled Typographic Cover Card** (deterministic cool-toned palette hash, clean title typography, platform/series hint) whenever neither external source matches—ensuring zero broken images.
  - *Why*: Never exposes Twitch secrets to the client, avoids `429 Too Many Requests` failures when loading hundreds of games, and guarantees a polished Steam-like poster grid out of the box even without manual API keys.
  - *Alternatives Considered*: Calling IGDB from the browser (impossible due to CORS and secret exposure); requiring keys before rendering anything (creates a dead empty screen).

- **Decision 3: Lazy Viewport-Aware Enrichment**
  - *Chosen Approach*: Only request cover art & metadata for games currently visible (or near the viewport) via `IntersectionObserver` plus lightweight client-side batching.
  - *Why*: The unofficial sheet lists hundreds of games. Fetching only visible titles makes initial page load instant and minimizes API traffic and rate-limit wait times.

- **Decision 4: Persistence Strategy (`localStorage` vs. Firestore)**
  - *Chosen Approach*: Recommend `localStorage` with JSON export/import backup as the default for V1 (with clean abstraction so upgrading to Firebase Firestore later is straightforward if you request cross-device sync).
  - *Why*: Keeps the app instantly usable with zero account wall while honoring all privacy and offline reliability expectations.

- **Decision 5: 18+ / After Dark Safety Default**
  - *Chosen Approach*: Games flagged as `18+` / `Unrated` / `AD` are hidden by default and unlocked via an explicit toggle in the sidebar, with an informational link to the separate Archipelago After Dark Discord server note from the FAQ.
  - *Why*: Matches community expectations from the spreadsheet itself and keeps the default library view safe to browse and screen-share.

---

### 4. Technical Architecture & Data Strategy *(Technical Reference)*

#### Architecture & Component Diagram

```text
┌────────────────────────────────────────────────────────────────────────┐
│                           Browser (React SPA)                          │
│                                                                        │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │ Top Bar: Brand Wordmark  │  Library / Collections / FAQ  │ Sync  │  │
│  └──────────────────────────────────────────────────────────────────┘  │
│  ┌──────────────┐  ┌────────────────────────────────────────────────┐  │
│  │ Filter       │  │ Library Toolbar (Search · Sort · Grid/List ·   │  │
│  │ Sidebar      │  │                 Size Slider · Count)           │  │
│  │              │  ├────────────────────────────────────────────────┤  │
│  │ • Collection │  │                                                │  │
│  │ • Stability  │  │  Resizable Poster Grid  ◄──►  Dense List Table │  │
│  │ • PR Status  │  │  (IntersectionObserver lazy cover enrichment)  │  │
│  │ • Disclosure │  │                                                │  │
│  │ • 18+ Toggle │  └────────────────────────────────────────────────┘  │
│  └──────────────┘                                                      │
│                                  │ clicks game                         │
│                                  ▼                                     │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │ Slide-Over Detail Drawer (Cover · Summary · Tags · Links · Notes │  │
│  │                           Favorite / Played / Add to Collection) │  │
│  └──────────────────────────────────────────────────────────────────┘  │
│                                  │                                     │
│  ┌───────────────────────────────┴──────────────────────────────────┐  │
│  │ Client State & localStorage (Favorites, Played, Collections,     │  │
│  │                              View Mode, Size, Active Filters)    │  │
│  └──────────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │ /api/*
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│                        Express Server (server.ts)                      │
│                                                                        │
│  GET  /api/catalog      ──► Fetches & parses live Google Sheet CSV     │
│                             (auto-discovers games tab + FAQ tab,       │
│                              10-min TTL memory cache + ?refresh=true)  │
│                                                                        │
│  POST /api/metadata     ──► Batched cover & metadata lookup            │
│                             (1) IGDB v4 via cached Twitch OAuth token  │
│                                 [4 req/s throttled queue]              │
│                             (2) Steam Store Search fallback (no key)   │
│                             (3) Persistent server lookup cache         │
└───────────────────────────────┬────────────────────────────────────────┘
                                │
          ┌─────────────────────┴─────────────────────┐
          ▼                                           ▼
  Google Sheets Public CSV                    IGDB v4 / Twitch OAuth
  (1iuzDTOAvdoNe8Ne8i461qGNucg5OuEoF)         & Steam Store Search API
```

#### Data Model & State

- **Catalog Entry (`GameRecord`)**:
  - Normalized ID (slug from title + series/variant), display title, clean search title (stripped of AP suffixes for accurate artwork lookup), series/group, Stability tag, PR Status tag, AI Disclosure tag, `isAdult` (18+/Unrated flag), developer/author notes, raw spreadsheet links categorized into `apworld` / `github` / `setupGuide` / `discord` / `other`.
- **Enriched Artwork Metadata (`GameMetadata`)**:
  - Source (`igdb` | `steam` | `none`), portrait cover URL (`t_cover_big_2x` or `library_600x900.jpg`), hero/banner screenshot URL (for drawer backdrop), summary text, genres, release year, platforms, external store/IGDB link, and `fetchedAt` timestamp.
- **User Library State (Persisted locally or in Firestore if chosen)**:
  - `favorites`: set of game IDs.
  - `played`: map of game ID → `{ played: boolean, playedAt?: string, note?: string }`.
  - `collections`: list of `{ id, name, gameIds[] }`.
  - `preferences`: `{ viewMode: 'grid' | 'list', cardSize: number, listDensity: number, showAdult: boolean, sortBy: string }`.
- **FAQ Reference Definitions (`FaqContent`)**:
  - Stability, PR Status, and AI Disclosure glossary text plus official Discord & After Dark invite links and custom-world safety notice parsed from the Welcome tab.

#### Interactive Component & State Mapping

- **Top Bar**: Switches active view (`Library` | `Collections` | `Guide & FAQ`), opens original sheet externally, and triggers `Sync Sheet` (`GET /api/catalog?refresh=true`) with inline loading feedback.
- **Filter Sidebar**: Toggling any Stability, PR Status, Disclosure, Collection, or `18+ / After Dark` switch updates derived `filteredGames` synchronously in memory and persists user toggles. On mobile widths, collapses neatly into an accessible slide-out filter drawer.
- **Library Toolbar**: Debounced search input filters title, notes, and series instantaneously; Sort selector reorders results deterministically; `Grid | List` toggle switches layouts while preserving scroll context; **Size Slider** binds a single CSS grid-column/row-height variable for fluid compositor-friendly resizing.
- **Poster Grid & Dense List**: Cards observe viewport entry to enqueue `/api/metadata` lookups in small batches (10–15 titles per batch). Hover/focus quick actions let users toggle Favorite or Played directly without opening the drawer. Clicking an image/row opens the Detail Drawer. Broken external images automatically swap to styled typographic fallback covers via `onError` (Zero-Broken-Image Policy).
- **Detail Drawer & Collections Manager**: Mutates Favorite, Played, personal notes, and custom Collection memberships immediately. Displays full tag definitions pulled from the FAQ tab. Supports Escape key close and focus return. Includes a clean JSON Export/Import dialog inside the **Collections** view for backing up personal lists.

#### Key Sequences & Integrations

1. **Google Sheet Discovery & Sync**:
   - Server fetches the public spreadsheet HTML to enumerate tab names & `gid` values (looking for the playable worlds catalog tab + Welcome FAQ tab `58422002`).
   - Downloads CSV via `https://docs.google.com/spreadsheets/d/<ID>/export?format=csv&gid=<TAB_GID>`, parses multiline quoted CSV fields safely (plus hyperlink extraction if present via HTML/gviz table fallback so Discord/APWorld links embedded as rich cell hyperlinks aren't lost!).
   - *Important engineering detail*: Plain CSV exports drop Excel/Sheets rich hyperlink URLs when cells display anchor text like `"GitHub"` or `"Thread"`. Using Google's public `/gviz/tq?tqx=out:json` or `pubhtml`/HTML export alongside CSV lets us preserve actual clickable URLs for APWorld downloads and Discord threads!
2. **Cover Art Enrichment Pipeline**:
   - Client sends `{ titles: [...] }` to `POST /api/metadata`.
   - Server returns cached matches immediately; uncached titles enter a throttled FIFO queue (`250ms` spacing = ≤ 4 req/s for IGDB).
   - If Twitch credentials exist (`TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`), server fetches/caches an OAuth app token (`https://id.twitch.tv/oauth2/token`) and queries `https://api.igdb.com/v4/games` with `fields name,summary,first_release_date,genres.name,platforms.name,cover.image_id,screenshots.image_id,url;`.
   - Any missing match or unconfigured key smoothly tries Steam Store Search (`https://store.steampowered.com/api/storesearch/?term=...&l=english&cc=US`) to grab high-res vertical Steam library artwork (`library_600x900.jpg`).
   - Results (including confirmed misses with TTL) are cached server-side so external APIs aren't spammed on repeat visits.
