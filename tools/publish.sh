#!/bin/sh
# Publishes the site on GitHub Pages: https://praneethnarne.github.io/medai-mockup/
# Builds here, because the model files are not on the source branches, checks the build in a real
# Chrome, and adds it to the gh-pages branch as a new version. Every published version stays there, so
# tools/rollback.sh can bring one back. No other branch and no local file is touched.
set -eu
cd "$(dirname "$0")/.."
SITE=https://praneethnarne.github.io/medai-mockup/
for m in pad_ft_effb0_phoneaug ham_effb0_colab; do
  [ -f "public/models/$m.onnx" ] || { echo "Missing public/models/$m.onnx: without it the site makes its results up. Run tools/get-models.sh."; exit 1; }
done
[ -z "$(git status --porcelain)" ] || { echo "Commit your changes first."; exit 1; }
git fetch -q origin main
[ "$(git rev-parse HEAD)" = "$(git rev-parse FETCH_HEAD)" ] || { echo "This is not the newest main on GitHub. Merge or pull first."; exit 1; }
npm test
npm run build:pages
npm run check
git fetch -q origin gh-pages
index=$(mktemp -u)
trap 'rm -f "$index"' EXIT
export GIT_INDEX_FILE="$index"
git --work-tree=dist add -Af .
git rm -q --cached --ignore-unmatch .DS_Store
commit=$(git commit-tree "$(git write-tree)" -p FETCH_HEAD -m "Site built from $(git rev-parse --short HEAD)")
unset GIT_INDEX_FILE
git push origin "$commit:refs/heads/gh-pages"
sh tools/wait-live.sh "$SITE" "$(git rev-parse --short HEAD)"
