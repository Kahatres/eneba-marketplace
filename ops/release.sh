#!/usr/bin/env bash
# Install with compose.prod.yaml and Caddyfile in the deploy user's ~/marketplace.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
exec 9>.deploy.lock
flock -w 120 9
[[ -s .env ]] || { echo "Missing VPS configuration" >&2; exit 1; }
domain=$(sed -n 's/^DOMAIN=//p' .env)
[[ "$domain" =~ ^[a-zA-Z0-9.-]+$ && "$domain" == *.* ]] || exit 2
command=${SSH_ORIGINAL_COMMAND:-${1:-}}
previous=""
if [[ -f active ]]; then read -r previous < active; fi
if [[ "$command" == rollback ]]; then
    read -r candidate < previous
    [[ "$candidate" =~ ^[a-f0-9]{40}$ ]] || exit 2
elif [[ "$command" =~ ^deploy[[:space:]]([a-f0-9]{40})$ ]]; then
    candidate=${BASH_REMATCH[1]}
    docker image load
else
    echo "Expected deploy <commit> or rollback" >&2
    exit 2
fi
activate() {
    local tag=$1 actual
    actual=$(docker image inspect -f '{{index .Config.Labels "org.opencontainers.image.revision"}}' "eneba-marketplace:$tag") || return 1
    [[ "$actual" == "$tag" ]] || return 1
    REVISION="$tag" docker compose --env-file .env -f compose.prod.yaml up -d --wait --wait-timeout 150 || return 1
    for _ in {1..18}; do
        if curl -fsS --max-time 6 --resolve "$domain:443:127.0.0.1" "https://$domain/api/health" |
            python3 -c 'import json,sys; d=json.load(sys.stdin); sys.exit(d.get("status")!="ok" or d.get("revision")!=sys.argv[1])' "$tag" 2>/dev/null; then
            return 0
        fi
        sleep 4
    done
    return 1
}
if activate "$candidate"; then
    if [[ -n "$previous" && "$previous" != "$candidate" ]]; then
        echo "$previous" > previous.tmp
        mv previous.tmp previous
    fi
    echo "$candidate" > active.tmp
    mv active.tmp active
    echo "Healthy HTTPS release: $candidate"
    exit 0
fi
echo "Release failed: $candidate" >&2
if [[ "$previous" =~ ^[a-f0-9]{40}$ && "$previous" != "$candidate" ]]; then
    if activate "$previous"; then
        echo "Restored $previous" >&2
    else
        echo "RESTORE FAILED. Check VPS logs." >&2
    fi
else
    echo "No different known-good release to restore." >&2
fi
exit 1
