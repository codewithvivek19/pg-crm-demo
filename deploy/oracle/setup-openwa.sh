#!/usr/bin/env bash
# Installs OpenWA (WhatsApp gateway) on an Oracle Cloud Always Free Ubuntu VM, with HTTPS,
# so the CRM on Render can send WhatsApp messages and receive leads' replies 24/7.
#
# Run on the VM:
#   curl -fsSL https://raw.githubusercontent.com/codewithvivek19/pg-crm-demo/main/deploy/oracle/setup-openwa.sh | sudo bash -s -- <OPENWA_API_KEY>
#
# Safe to run again: it updates OpenWA and keeps the WhatsApp login and data.
set -euo pipefail

KEY="${1:-${OPENWA_API_KEY:-}}"
DIR=/opt/openwa
say() { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
die() { printf '\n\033[1;31mError: %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" = 0 ] || die "run with sudo"
[ ${#KEY} -ge 32 ] || die "pass the OpenWA API key (32+ characters) as the first argument"

say "1/6  Opening ports 80 and 443 in the VM firewall"
# Oracle's Ubuntu images reject everything except SSH in iptables, even when the VCN allows it.
for p in 80 443; do
  iptables -C INPUT -p tcp --dport "$p" -m conntrack --ctstate NEW -j ACCEPT 2>/dev/null \
    || iptables -I INPUT 1 -p tcp --dport "$p" -m conntrack --ctstate NEW -j ACCEPT
done
DEBIAN_FRONTEND=noninteractive apt-get install -y -qq iptables-persistent >/dev/null 2>&1 || true
netfilter-persistent save >/dev/null 2>&1 || true

say "2/6  Installing Docker"
if ! command -v docker >/dev/null; then curl -fsSL https://get.docker.com | sh >/dev/null; fi
systemctl enable --now docker >/dev/null

say "3/6  Downloading OpenWA"
if [ -d "$DIR/.git" ]; then git -C "$DIR" pull -q --ff-only; else git clone -q --depth 1 https://github.com/rmyndharis/OpenWA.git "$DIR"; fi

say "4/6  Writing OpenWA settings"
# Baileys: connects without a browser, light and works on Arm. The key only applies on first boot.
cat > "$DIR/.env" <<EOF
ENGINE_TYPE=baileys
API_MASTER_KEY=$KEY
TZ=Asia/Kolkata
AUTO_START_SESSIONS=true
BAILEYS_MARK_ONLINE_ON_CONNECT=false
EOF
chmod 600 "$DIR/.env"

say "5/6  Building and starting OpenWA (first time: 10-15 minutes)"
cd "$DIR" && docker compose up -d --build openwa-api
for i in $(seq 1 90); do
  curl -s -o /dev/null http://127.0.0.1:2785/ && break
  [ "$i" = 90 ] && die "OpenWA did not start. See: sudo docker logs openwa-api"
  sleep 5
done

say "6/6  Setting up HTTPS"
IP="$(curl -fsS https://api.ipify.org || curl -fsS https://ifconfig.me)"
HOST="openwa-$(echo "$IP" | tr . -).sslip.io"
mkdir -p /opt/openwa-caddy
cat > /opt/openwa-caddy/Caddyfile <<EOF
$HOST {
  reverse_proxy 127.0.0.1:2785
}
EOF
docker rm -f openwa-caddy >/dev/null 2>&1 || true
docker run -d --name openwa-caddy --restart unless-stopped --network host \
  -v /opt/openwa-caddy/Caddyfile:/etc/caddy/Caddyfile:ro -v openwa-caddy-data:/data caddy:2 >/dev/null
for i in $(seq 1 30); do
  curl -s -o /dev/null "https://$HOST/" && break
  [ "$i" = 30 ] && die "HTTPS not working yet. Check ports 80/443 are open in the VCN security list, then run this script again."
  sleep 4
done

cat <<EOF

  OpenWA is running 24/7 and restarts on its own after a reboot.

  OpenWA URL:   https://$HOST
  Dashboard:    https://$HOST  (log in with your API key)

  Next: send the OpenWA URL to whoever manages the CRM on Render
  (it goes in OPENWA_URL), then open the CRM → Integrations → WhatsApp
  → OpenWA → Connect WhatsApp and scan the QR with the spare phone.

  Logs:    sudo docker logs -f openwa-api
  Update:  run this same command again
EOF
