#!/bin/sh
# Publishes the site on GitHub Pages: https://praneethnarne.github.io/medai-mockup/
# Builds here, because the model files are not on the source branches, and replaces the gh-pages
# branch with that build. No other branch and no local file is touched.
set -eu
cd "$(dirname "$0")/.."
for m in pad_ft_effb0_phoneaug ham_effb0_colab; do
  [ -f "public/models/$m.onnx" ] || { echo "Missing public/models/$m.onnx: without it the site makes its results up. See README."; exit 1; }
done
[ -z "$(git status --porcelain)" ] || { echo "Commit your changes first."; exit 1; }
npm test
SITE_BASE=/medai-mockup/ npm run build
index=$(mktemp -u)
trap 'rm -f "$index"' EXIT
export GIT_INDEX_FILE="$index"
git --work-tree=dist add -Af .
git rm -q --cached --ignore-unmatch .DS_Store
commit=$(git commit-tree "$(git write-tree)" -m "Site built from $(git rev-parse --short HEAD)")
git push -f origin "$commit:refs/heads/gh-pages"
