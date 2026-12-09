#!/usr/bin/env bash
# Starts OpenWA (WhatsApp) and the CRM inside a GitHub Codespace.
# Runs automatically every time the codespace starts. Safe to run again by hand:
#   bash .devcontainer/start.sh
set -uo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
OWA_DIR=/workspaces/.openwa          # outside the repo, kept while the codespace exists
LOG=/tmp/crm-start.log
exec > >(tee -a "$LOG") 2>&1
say() { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }

say "Waiting for Docker"
for _ in $(seq 1 60); do docker info >/dev/null 2>&1 && break; sleep 2; done
docker info >/dev/null 2>&1 || { echo "Docker didn't start. Rebuild the codespace."; exit 1; }

say "Starting OpenWA (first start builds it: 5-10 minutes)"
if [ ! -d "$OWA_DIR/.git" ]; then
  git clone --depth 1 https://github.com/rmyndharis/OpenWA.git "$OWA_DIR"
fi
cat > "$OWA_DIR/.env" <<EOF
RESOLVE_LID_TO_PHONE=true
SSRF_ALLOWED_HOSTS=pg-crm
EOF
( cd "$OWA_DIR" && docker compose -f docker-compose.dev.yml up -d --build ) || { echo "OpenWA failed to start"; exit 1; }

say "Getting OpenWA's API key"
KEY=""
for _ in $(seq 1 120); do
  KEY="$(docker exec openwa-api cat /app/data/.api-key 2>/dev/null || true)"
  [ -n "$KEY" ] && break; sleep 3
done
[ -n "$KEY" ] || { echo "OpenWA didn't give an API key. See: docker logs openwa-api"; exit 1; }

say "Configuring the CRM"
cd "$REPO"
[ -f .env ] || cp .env.codespace .env
set_env() { local k="$1" v="$2"
  if grep -q "^$k=" .env; then sed -i "s|^$k=.*|$k=$v|" .env; else echo "$k=$v" >> .env; fi; }
get_env() { grep -E "^$1=" .env | head -1 | cut -d= -f2- | sed 's/[[:space:]]#.*$//' | tr -d '[:space:]'; }
set_env OPENWA_API_KEY "$KEY"
[ -n "$(get_env OPENWA_WEBHOOK_TOKEN || true)" ] || set_env OPENWA_WEBHOOK_TOKEN "$(openssl rand -hex 12)"
PASS="${DASHBOARD_PASSWORD:-}"
if [ -z "$PASS" ]; then
  PASS="$(get_env DASHBOARD_PASSWORD || true)"
  if [ -z "$PASS" ]; then PASS="$(openssl rand -base64 12 | tr -dc 'A-Za-z0-9' | head -c 10)"; set_env DASHBOARD_PASSWORD "$PASS"; fi
fi
mkdir -p data

say "Starting the CRM"
CRM_PORT=3000 docker compose -f docker-compose.server.yml up -d --build || { echo "CRM failed to start"; exit 1; }

# Make the link reachable from any phone (needs the port to be Public)
if [ -n "${CODESPACE_NAME:-}" ]; then
  gh codespace ports visibility 3000:public -c "$CODESPACE_NAME" >/dev/null 2>&1 \
    && PUB="yes" || PUB="no"
  URL="https://${CODESPACE_NAME}-3000.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
else
  PUB="n/a"; URL="http://localhost:3000"
fi

VOICE="Demo (simulated)"; [ -n "${BOLNA_API_KEY:-}$(get_env BOLNA_API_KEY || true)" ] && VOICE="Live via Bolna"

cat > LINKS.txt <<EOF

────────────────────────────────────────────────────────
  Lead CRM is running

  Dashboard         $URL
  Connect WhatsApp  $URL/whatsapp
  Enquiry form      $URL/enquiry   (share this with leads)
  Walk-in QR codes  $URL/qr

  Dashboard login:  any username, password: $PASS
  AI calls:         $VOICE
$( [ "$PUB" = "no" ] && printf '\n  ⚠ One manual step: open the PORTS tab below, right-click port 3000\n    → Port Visibility → Public. Otherwise only you can open the links.\n' )
  First time? Open "Connect WhatsApp" and scan the QR code
  with the phone that should send messages.
────────────────────────────────────────────────────────
  The codespace stops after it's idle for a while. To bring it back,
  open it again from github.com → your repo → Code → Codespaces.
EOF
cat LINKS.txt
