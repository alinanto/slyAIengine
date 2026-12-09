#!/usr/bin/env bash
# Builds and uploads the game. Usage: deploy/deploy.sh user@server
# Assumes the remote user can write /var/www/scotland-yard and /opt/scotland-yard
# (or adjust the paths) and may run `sudo systemctl restart scotland-yard`.
set -euo pipefail
TARGET=${1:?usage: deploy/deploy.sh user@server}
BASE_PATH=${BASE_PATH:-/scotland-yard/}
cd "$(dirname "$0")/../UI"

npm ci
npm test
BASE_PATH="$BASE_PATH" npm run build

# Static front end
rsync -av --delete dist/ "$TARGET:/var/www/scotland-yard/"
# Game server: server code + the shared rules engine and map
rsync -av --delete --exclude data --exclude '*.test.js' \
  --include 'server/***' --include 'src/' --include 'src/game/***' --include 'src/OGmap.js' \
  --include package.json --include package-lock.json --exclude '*' \
  ./ "$TARGET:/opt/scotland-yard/"
ssh "$TARGET" 'cd /opt/scotland-yard && npm ci --omit=dev && sudo systemctl restart scotland-yard'
echo "Deployed. Check: curl -s https://<your-site>${BASE_PATH}api/games/XXXXX (expects a 404 JSON error)"
