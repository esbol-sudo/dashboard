#!/usr/bin/env bash
# Generates deploy/.env.prod with fresh random secrets (gitignored). Run once on your Mac,
# fill in the empty values, then copy it to the laptop as /opt/lifeos/.env.
# Usage: deploy/make-env.sh <host>.<tailnet>.ts.net
set -euo pipefail
host="${1:?usage: make-env.sh <host>.<tailnet>.ts.net}"
out="$(dirname "$0")/.env.prod"
[ -e "$out" ] && { echo "$out already exists, not overwriting" >&2; exit 1; }

rand() { python3 -c "import secrets; print(secrets.token_urlsafe($1))"; }
pg_pass="$(rand 24)"

umask 077
cat > "$out" <<EOF
ENV=prod
# TLS is terminated by 'tailscale serve'; Caddy speaks plain HTTP on localhost
PUBLIC_URL=https://${host}
SITE_ADDRESS=:80
WEB_PORT=8080

POSTGRES_USER=lifeos
POSTGRES_PASSWORD=${pg_pass}
POSTGRES_DB=lifeos
DATABASE_URL=postgresql+asyncpg://lifeos:${pg_pass}@db:5432/lifeos

SECRET_KEY=$(rand 48)
DEV_AUTH_BYPASS=false

# --- fill these in (required in prod) ---
ALLOWED_EMAIL=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
ANTHROPIC_API_KEY=

LLM_MODEL_SCORING=claude-opus-5-5
LLM_MODEL_RESUME=claude-opus-5-5
DAILY_JOBS_LIMIT=15

# backups (deploy/backup.sh)
BACKUP_DIR=/var/backups/lifeos
BACKUP_KEEP_DAYS=14
HEALTHCHECK_URL=
EOF
echo "wrote $out (mode 600). Fill in the empty values, then:"
echo "  scp $out deploy@${host%%.*}:/opt/lifeos/.env"
