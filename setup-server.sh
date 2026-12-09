#!/usr/bin/env bash
# One-command setup for a fresh Ubuntu server (DigitalOcean, Hetzner, AWS Lightsail...).
# Installs Docker, starts OpenWA (WhatsApp) and the CRM, and prints your links and password.
# Run as root:   bash pg-crm-demo/setup-server.sh
# Safe to run again: it updates what's there instead of starting over.
set -euo pipefail

CRM_DIR="$(cd "$(dirname "$0")" && pwd)"
OWA_DIR=/opt/openwa
say() { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }

if [ "$(id -u)" -ne 0 ]; then echo "Please run as root (or with sudo)."; exit 1; fi

say "1/6  Installing basics"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y >/dev/null
apt-get install -y git curl openssl >/dev/null

say "2/6  Installing Docker (skipped if already there)"
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh >/dev/null
fi
systemctl enable --now docker >/dev/null 2>&1 || true

# Small servers need swap so the WhatsApp engine (Chromium) can build and run
if ! swapon --show | grep -q .; then
  say "      Adding 2 GB swap memory"
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

say "3/6  Downloading and starting OpenWA (first time takes 5-15 minutes)"
if [ ! -d "$OWA_DIR/.git" ]; then
  git clone --depth 1 https://github.com/rmyndharis/OpenWA.git "$OWA_DIR"
fi
cat > "$OWA_DIR/.env" <<EOF
# Written by pg-crm setup-server.sh
# Map hidden WhatsApp ids back to phone numbers, so replies match the right lead
RESOLVE_LID_TO_PHONE=true
# Let OpenWA send reply webhooks to the CRM container on the private Docker network
SSRF_ALLOWED_HOSTS=pg-crm
EOF
( cd "$OWA_DIR" && docker compose -f docker-compose.dev.yml up -d --build )

say "4/6  Waiting for OpenWA's API key"
KEY=""
for _ in $(seq 1 120); do
  KEY="$(docker exec openwa-api cat /app/data/.api-key 2>/dev/null || true)"
  [ -n "$KEY" ] && break
  sleep 3
done
if [ -z "$KEY" ]; then echo "OpenWA didn't start. Check with: docker logs openwa-api"; exit 1; fi

say "5/6  Configuring the CRM"
cd "$CRM_DIR"
[ -f .env ] || cp .env.example .env
set_env() { # set_env KEY VALUE  (replaces the line or adds it)
  local k="$1" v="$2"
  if grep -q "^$k=" .env; then sed -i "s|^$k=.*|$k=$v|" .env; else echo "$k=$v" >> .env; fi
}
get_env() { grep -E "^$1=" .env | head -1 | cut -d= -f2- | sed 's/[[:space:]]#.*$//' | tr -d '[:space:]'; }

set_env WHATSAPP_PROVIDER openwa
set_env OPENWA_API_KEY "$KEY"
set_env OPENWA_SESSION_ID ""
PASS="$(get_env DASHBOARD_PASSWORD || true)"
if [ -z "$PASS" ]; then PASS="$(openssl rand -base64 12 | tr -dc 'A-Za-z0-9' | head -c 10)"; set_env DASHBOARD_PASSWORD "$PASS"; fi
TOKEN="$(get_env OPENWA_WEBHOOK_TOKEN || true)"
if [ -z "$TOKEN" ] || [ "$TOKEN" = "pick-any-random-word" ]; then set_env OPENWA_WEBHOOK_TOKEN "$(openssl rand -hex 12)"; fi
mkdir -p data

say "6/6  Starting the CRM"
docker compose -f docker-compose.server.yml up -d --build

IP="$(curl -s -4 --max-time 5 https://ifconfig.me || hostname -I | awk '{print $1}')"
cat <<EOF

────────────────────────────────────────────────────────
  All set! Open these in your browser:

  Dashboard         http://$IP
  Connect WhatsApp  http://$IP/whatsapp
  Enquiry form      http://$IP/enquiry   (public, share this)
  Walk-in QR codes  http://$IP/qr

  Dashboard login:  any username, password: $PASS

  Next: open "Connect WhatsApp" and scan the QR code
  with the phone that should send messages.
────────────────────────────────────────────────────────
  Useful later:
    Restart CRM:   cd $CRM_DIR && docker compose -f docker-compose.server.yml restart
    CRM logs:      docker logs -f pg-crm
    OpenWA logs:   docker logs -f openwa-api
EOF
