#!/bin/sh
# Undoes a release.   sh tools/rollback.sh            lists the published versions
#                     sh tools/rollback.sh <version>  puts that one back, as a new version on top
set -eu
cd "$(dirname "$0")/.."
SITE=https://praneethnarne.github.io/medai-mockup/
git fetch -q origin gh-pages
now=$(git rev-parse FETCH_HEAD)
if [ $# -eq 0 ]; then
  echo "Published versions, newest (live) first:"
  git log -10 --format='  %h  %cd  %s' --date=format:'%d %b %Y %H:%M' "$now"
  echo "To put one back: sh tools/rollback.sh <version>"
  exit 0
fi
git merge-base --is-ancestor "$1" "$now" 2>/dev/null || { echo "$1 is not one of the published versions. Run this without a version to see them."; exit 1; }
[ "$(git rev-parse "$1^{tree}")" != "$(git rev-parse "$now^{tree}")" ] || { echo "$1 is what is live already."; exit 1; }
commit=$(git commit-tree "$1^{tree}" -p "$now" -m "Back to $(git rev-parse --short "$1"): $(git log -1 --format=%s "$1")")
git push origin "$commit:refs/heads/gh-pages"
site=$(git show "$commit:version.json" 2>/dev/null | sed -n 's/.*"site": *"\([^"]*\)".*/\1/p')
if [ -n "$site" ]; then sh tools/wait-live.sh "$SITE" "$site"; else echo "Pushed. That version is too old to say its number, so look at $SITE yourself in a minute."; fi
