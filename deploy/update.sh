#!/usr/bin/env bash
# Pull the newest published image(s) and restart only what changed.
# Usage: ./update.sh            (run from the folder containing docker-compose.yml)
set -euo pipefail
cd "$(dirname "$0")"

echo "==> Pulling latest images..."
docker compose pull

echo "==> Restarting changed containers..."
docker compose up -d --remove-orphans

echo "==> Cleaning up old images..."
docker image prune -f >/dev/null

echo "==> Running version:"
sleep 3
curl -fsS "http://localhost:${HOST_PORT:-3000}/api/health" || echo "(health check not reachable yet, try again in a few seconds)"
echo
