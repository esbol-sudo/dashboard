#!/usr/bin/env bash
# Restore a dump made by backup.sh. Replaces the current database contents.
# Usage: restore.sh /var/backups/lifeos/lifeos-20261110T080000Z.dump
set -euo pipefail
cd /opt/lifeos
export COMPOSE_FILE=docker-compose.yml:docker-compose.homelab.yml
export TS_IP="${TS_IP:-$(tailscale ip -4 | head -n1)}"
dump="${1:?usage: restore.sh <file.dump>}"
[ -f "$dump" ] || { echo "no such file: $dump" >&2; exit 1; }
set -a
# shellcheck disable=SC1091
source .env
set +a

read -r -p "Replace the LifeOS database with $(basename "$dump")? Type 'restore': " answer
[ "$answer" = "restore" ] || { echo "cancelled"; exit 1; }

docker compose stop api worker
docker compose exec -T db pg_restore -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" --clean --if-exists < "$dump"
docker compose start api worker
echo "restored $(basename "$dump")"
