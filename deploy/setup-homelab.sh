#!/usr/bin/env bash
# One-time (idempotent) setup of an Ubuntu/Debian laptop as the LifeOS homelab server.
# Run on the laptop:  sudo bash setup-homelab.sh
#
# Installs Docker (official repo) + Tailscale, creates the 'deploy' user that CI uses,
# lets Docker bind to the Tailscale IP at boot,
# keeps the laptop awake with the lid closed, rotates Docker logs, enables security
# updates and a nightly database backup. Re-running is safe.
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "run with sudo" >&2; exit 1; }
export DEBIAN_FRONTEND=noninteractive
. /etc/os-release   # ID=ubuntu|debian, VERSION_CODENAME
APP=/opt/lifeos
BACKUPS=/var/backups/lifeos

step() { printf '\n==> %s\n' "$*"; }

step "base packages"
apt-get update
apt-get install -y ca-certificates curl gnupg unattended-upgrades

step "Docker Engine + compose plugin (official repository)"
if ! command -v docker >/dev/null || ! docker compose version >/dev/null 2>&1; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL "https://download.docker.com/linux/${ID}/gpg" -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] \
https://download.docker.com/linux/${ID} ${VERSION_CODENAME} stable" > /etc/apt/sources.list.d/docker.list
  apt-get update
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
mkdir -p /etc/docker
cat > /etc/docker/daemon.json <<'JSON'
{ "log-driver": "json-file", "log-opts": { "max-size": "10m", "max-file": "3" } }
JSON
systemctl enable docker
systemctl restart docker

step "allow binding to the Tailscale IP before tailscaled is up (boot order)"
echo 'net.ipv4.ip_nonlocal_bind=1' > /etc/sysctl.d/90-lifeos.conf
sysctl --system >/dev/null
mkdir -p /etc/systemd/system/docker.service.d
cat > /etc/systemd/system/docker.service.d/10-after-tailscale.conf <<'CONF'
[Unit]
Wants=tailscaled.service
After=tailscaled.service
CONF
systemctl daemon-reload

step "Tailscale"
if ! command -v tailscale >/dev/null; then
  curl -fsSL https://tailscale.com/install.sh | sh
fi
systemctl enable --now tailscaled

step "OpenSSH on :2222 for people on the tailnet: keys only, no browser check"
# Tailscale SSH owns port 22 on the tailnet IP (CI uses it); OpenSSH also listens on
# 2222, which Tailscale SSH doesn't touch.
apt-get install -y openssh-server
cat >/etc/ssh/sshd_config.d/10-lifeos.conf <<'SSHD'
Port 22
Port 2222
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
PubkeyAuthentication yes
SSHD
# Ubuntu 24.04 starts sshd from ssh.socket, which ignores Port: use the service instead
systemctl disable --now ssh.socket 2>/dev/null || true
systemctl enable ssh
systemctl restart ssh

step "deploy user (CI logs in as this user over Tailscale SSH)"
id deploy >/dev/null 2>&1 || useradd -m -s /bin/bash deploy
usermod -aG docker deploy
install -d -o deploy -g deploy "$APP" "$APP/deploy"
install -d -o deploy -g deploy -m 750 "$BACKUPS"

step "keep the laptop awake (lid closed, no suspend)"
mkdir -p /etc/systemd/logind.conf.d
cat > /etc/systemd/logind.conf.d/90-lifeos.conf <<'EOF'
[Login]
HandleLidSwitch=ignore
HandleLidSwitchExternalPower=ignore
HandleLidSwitchDocked=ignore
EOF
systemctl mask sleep.target suspend.target hibernate.target hybrid-sleep.target
systemctl restart systemd-logind || true

step "automatic security updates"
cat > /etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
EOF

step "nightly database backup (03:30 local time)"
cat > /etc/systemd/system/lifeos-backup.service <<EOF
[Unit]
Description=LifeOS Postgres backup
After=docker.service
Requires=docker.service
ConditionPathExists=$APP/deploy/backup.sh

[Service]
Type=oneshot
User=deploy
ExecStart=$APP/deploy/backup.sh
EOF
cat > /etc/systemd/system/lifeos-backup.timer <<'EOF'
[Unit]
Description=Nightly LifeOS Postgres backup

[Timer]
OnCalendar=*-*-* 03:30:00
Persistent=true

[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload
systemctl enable --now lifeos-backup.timer

cat <<'EOF'

==> base setup done. Remaining manual steps (see deploy/README.md):
  1. sudo tailscale up --ssh --advertise-tags=tag:homelab --hostname=lifeos
     and put your Mac's public key into ~/.ssh/authorized_keys (ssh -p 2222)
  2. on your Mac: terraform -chdir=infra/dns apply -var tailscale_ip=<tailscale ip -4 here>
  3. copy .env to /opt/lifeos/.env (deploy/make-env.sh + terraform output caddy_env)
  4. push to main, or run the first deploy by hand
EOF
