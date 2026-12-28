#!/usr/bin/env bash
# Read-only. No Docker engine, root, cluster access or maintenance lock needed.
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
source scripts/lib/compose-ingress.sh
compose_preflight
echo "入口配置检查通过：仅 caddy 10.42.1.1:18080 → 80/tcp，Caddyfile.traefik 只读。"
