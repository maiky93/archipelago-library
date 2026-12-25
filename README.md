# Archipelago Library

A self-hosted, Steam-style library for the community **Archipelago** multiworld randomizer worlds. It pulls data live from the community Google Sheet and adds cover art, filters, collections, and a YAML editor. The goal is to also generate, host, and track multiworld games for a group of friends from the same page.

- **Deploying / updating:** see [DEPLOY.md](DEPLOY.md)
- **What's next:** see [ROADMAP.md](ROADMAP.md)

## Quick start (development)

Requires Node.js 22+.

```bash
npm install
cp .env.example .env   # optional: Twitch/IGDB keys for better cover art
npm run dev            # http://localhost:3000
```

| Script | What it does |
|---|---|
| `npm run dev` | Express API + Vite dev server with hot reload |
| `npm run lint` | TypeScript typecheck |
| `npm run build` | Build the SPA (`dist/`) and bundle the server (`dist-server/server.mjs`) |
| `npm start` | Run the production build |

## Project layout

```
server/            Express backend
  index.ts         entry point (privilege drop, startup, graceful shutdown)
  app.ts           express app, middleware, static/Vite serving
  config.ts        environment-driven settings
  storage.ts       confined DATA_DIR helpers (atomic JSON writes)
  catalog/         Google Sheet parsing, snapshot history, caching
  metadata/        IGDB + Steam cover art lookup with persistent cache
  routes/          HTTP routes
src/               React 19 + Tailwind v4 SPA
deploy/            production docker-compose, .env template, update script
scripts/           build helpers
```

Runtime data (snapshots, caches, and later users and rooms) lives in `data/`, or in `DATA_DIR` if that's set. In Docker it lives in `/app/data`.
