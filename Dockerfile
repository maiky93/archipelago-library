# syntax=docker/dockerfile:1

ARG NODE_VERSION=24

# ---------------------------------------------------------------------------
# Build stage: runs on the build machine's native platform (fast, no emulation).
# All production dependencies are pure JavaScript, so the output is portable
# to every target architecture (amd64 / arm64).
# ---------------------------------------------------------------------------
FROM --platform=$BUILDPLATFORM node:${NODE_VERSION}-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build \
 && npm prune --omit=dev --no-audit --no-fund

# ---------------------------------------------------------------------------
# Runtime stage
# ---------------------------------------------------------------------------
FROM node:${NODE_VERSION}-slim AS runtime

ARG APP_VERSION=dev
ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/app/data \
    STATIC_DIR=/app/dist \
    APP_VERSION=${APP_VERSION} \
    PUID=1000 \
    PGID=1000

WORKDIR /app

COPY --from=build /app/package.json ./package.json
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/dist-server ./dist-server

# The server starts as root only to fix ownership of the (bind-mounted) data
# folder, then immediately drops to PUID:PGID. See server/index.ts.
VOLUME ["/app/data"]
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "--enable-source-maps", "dist-server/server.mjs"]
