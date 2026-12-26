#!/bin/sh
# wait-live.sh SITE VERSION: waits up to five minutes for GitHub to serve that version, then checks it in Chrome.
set -eu
cd "$(dirname "$0")/.."
i=0
until curl -fsS "$1version.json?t=$(date +%s)" 2>/dev/null | grep -q "\"site\": \"$2\""; do
  i=$((i + 1))
  [ "$i" -lt 60 ] || { echo "Pushed, but $1 still doesn't show version $2 after five minutes. Look at the Pages runs on GitHub."; exit 1; }
  sleep 5
done
echo "Version $2 is live. Checking it."
npm run -s check -- "$1" || { echo "The live site has a problem. To undo: sh tools/rollback.sh"; exit 1; }
