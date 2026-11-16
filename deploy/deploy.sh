#!/usr/bin/env bash
# Runs ON the homelab laptop (CI calls it over Tailscale SSH): pull an image tag, restart.
# Usage: deploy.sh [image-tag]      default: latest
set -euo pipefail
cd /opt/lifeos
export COMPOSE_FILE=docker-compose.yml:docker-compose.homelab.yml
# Caddy binds only to the laptop's Tailscale address (docker-compose.homelab.yml)
export TS_IP="${TS_IP:-$(tailscale ip -4 | head -n1)}"

TAG="${1:-latest}"
PREFIX="${IMAGE_PREFIX:-ghcr.io/kenes0403/dashboard}"
# shell env beats .env for compose interpolation, so this pins the exact build
export BACKEND_IMAGE="${PREFIX}-backend:${TAG}"
export WEB_IMAGE="${PREFIX}-web:${TAG}"

echo "==> deploying ${TAG}"
docker compose pull migrate api worker web
# migrate runs first (api/worker depend on it); --no-build: only CI-built images run here
docker compose up -d --no-build --remove-orphans

echo "==> waiting for the API"
for _ in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:8000/health >/dev/null; then
    echo "==> healthy"
    docker image prune -f >/dev/null
    exit 0
  fi
  sleep 2
done
echo "!! API did not become healthy" >&2
docker compose ps
docker compose logs --tail 50 migrate api
exit 1
