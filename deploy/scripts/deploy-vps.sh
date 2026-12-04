#!/usr/bin/env bash
# ==========================================================
# Learn AI — Safe VPS Upgrade & Automatic Rollback Script
# Usage: ./deploy/scripts/deploy-vps.sh
# ==========================================================

set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$APP_DIR"

if [[ ! -f ".env.production" ]]; then
  echo "ERROR: .env.production not found in $APP_DIR"
  echo "Please copy .env.example -> .env.production and fill in your secrets first."
  exit 1
fi

echo "==> 1. Tagging current image as learn-ai:previous (for instant rollback)..."
if docker image inspect learn-ai:latest >/dev/null 2>&1; then
  docker tag learn-ai:latest learn-ai:previous
fi

echo "==> 2. Building new production Docker image..."
docker compose --env-file .env.production build

echo "==> 3. Restarting Learn AI container..."
docker compose --env-file .env.production up -d

echo "==> 4. Waiting for health check (http://127.0.0.1:3000/api/health)..."
HEALTH_OK=false
for i in $(seq 1 20); do
  if curl -fsS http://127.0.0.1:3000/api/health >/dev/null 2>&1; then
    HEALTH_OK=true
    break
  fi
  sleep 2
done

if [[ "$HEALTH_OK" == "true" ]]; then
  echo "==> SUCCESS: Learn AI is live and healthy!"
  docker image prune -f >/dev/null 2>&1 || true
  exit 0
fi

echo "==> WARNING: Health check failed! Rolling back to learn-ai:previous..."
if docker image inspect learn-ai:previous >/dev/null 2>&1; then
  docker tag learn-ai:previous learn-ai:latest
  docker compose --env-file .env.production up -d --no-build
  echo "==> Rollback complete. Previous version restored."
else
  echo "==> No previous image available to rollback."
fi
exit 1
