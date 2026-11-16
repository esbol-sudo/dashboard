#!/usr/bin/env bash
# Nightly Postgres dump on the laptop (systemd timer lifeos-backup, see setup-homelab.sh).
# Keeps BACKUP_KEEP_DAYS of dumps in BACKUP_DIR. Copy them off the laptop now and then:
# a disk failure takes the database and its local backups together.
set -euo pipefail
cd /opt/lifeos
export COMPOSE_FILE=docker-compose.yml:docker-compose.homelab.yml
export TS_IP="${TS_IP:-$(tailscale ip -4 | head -n1)}"
set -a
# shellcheck disable=SC1091
source .env
set +a

dir="${BACKUP_DIR:-/var/backups/lifeos}"
keep="${BACKUP_KEEP_DAYS:-14}"
ts="$(date -u +%Y%m%dT%H%M%SZ)"
out="${dir}/lifeos-${ts}.dump"

mkdir -p "$dir"
docker compose exec -T db pg_dump -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" -Fc > "${out}.part"
mv "${out}.part" "$out"   # never leave a half-written file that looks complete
find "$dir" -name 'lifeos-*.dump' -mtime +"$keep" -delete

echo "$(date -u +%FT%TZ) backup ok: $(basename "$out") ($(du -h "$out" | cut -f1))"
# optional dead-man switch (e.g. healthchecks.io): HEALTHCHECK_URL in .env
if [ -n "${HEALTHCHECK_URL:-}" ]; then curl -fsS -m 10 "$HEALTHCHECK_URL" >/dev/null || true; fi
