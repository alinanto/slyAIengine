#!/usr/bin/env bash
# Builds the game on this machine and uploads it. Usage:
#   deploy/deploy.sh <ssh-host>        (an alias from your ~/.ssh/config)
# One-time server setup (directories, systemd unit, Apache include) is
# described in deploy/README.md. Nothing host-specific lives in the repo.
set -euo pipefail
TARGET=${1:?usage: deploy/deploy.sh <ssh-host>}
BASE_PATH=${BASE_PATH:-/scotland-yard/}
cd "$(dirname "$0")/../UI"

npm ci
npm test
npm run lint
BASE_PATH="$BASE_PATH" npm run build

echo "== uploading front end"
rsync -rlt --delete --chmod=D775,F664 dist/ "$TARGET:/var/www/scotland-yard/"

echo "== uploading game server"
# Server code, the shared rules engine + map, and its only runtime
# dependency (ws, pure JS with no dependencies of its own). No npm on the server.
rsync -rlt --delete --chmod=D755,F644 \
  --exclude 'server/data' --exclude '*.test.js' \
  --include 'server/***' --include 'src/' --include 'src/game/***' --include 'src/OGmap.js' \
  --include 'node_modules/' --include 'node_modules/ws/***' \
  --include 'package.json' --exclude '*' \
  ./ "$TARGET:/opt/scotland-yard/"

echo "== restarting service"
ssh "$TARGET" 'sudo systemctl restart scotland-yard && sleep 1 && systemctl is-active scotland-yard \
  && curl -s -o /dev/null -w "local API: HTTP %{http_code} (404 expected)\n" http://127.0.0.1:8787/api/games/XXXXX'
