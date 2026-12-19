#!/usr/bin/env bash
# Run once as root on a fresh Ubuntu x86-64 VPS with Docker and Compose installed.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
[[ $EUID -eq 0 && $(uname -m) == x86_64 ]] || { echo "Use root on an x86-64 VPS"; exit 1; }
domain=${1:-}
[[ "$domain" =~ ^[A-Za-z0-9][A-Za-z0-9.-]*\.[A-Za-z]{2,}$ ]] || { echo "Expected a public DNS name"; exit 1; }
docker info >/dev/null
docker compose version
if id marketdeploy >/dev/null 2>&1 || [[ -e /home/marketdeploy ]]; then
    echo "marketdeploy already exists. Aborting to protect existing credentials."
    exit 1
fi
ssh-keygen -l -f deploy.pub >/dev/null
read -r kind key _ < deploy.pub
[[ "$kind" == ssh-ed25519 && "$key" =~ ^[A-Za-z0-9+/=]+$ ]] || exit 1
useradd --create-home --shell /bin/bash --user-group --groups docker marketdeploy
base=/home/marketdeploy
app=$base/marketplace
install -d -m 700 -o marketdeploy -g marketdeploy "$app" "$base/.ssh"
install -m 755 release.sh "$app/"
install -m 644 compose.prod.yaml Caddyfile "$app/"
printf 'DOMAIN=%s\nDB_PASSWORD=%s\n' "$domain" "$(openssl rand -hex 32)" > "$app/.env"
printf 'restrict,command="%s/release.sh" %s %s\n' "$app" "$kind" "$key" > "$base/.ssh/authorized_keys"
chown marketdeploy:marketdeploy "$app/.env" "$base/.ssh/authorized_keys"
echo "Setup finished. No application has been deployed yet."
echo "For VPS_KNOWN_HOSTS, replace VPS_IPV4 with the exact VPS_HOST value:"
awk '{ print "VPS_IPV4", $1, $2 }' /etc/ssh/ssh_host_ed25519_key.pub
