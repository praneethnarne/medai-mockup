#!/bin/sh
# Fetches the two model files from the published site's branch and checks that they are the ones this
# version of the source expects. For a fresh clone, or for GitHub's own tests.
set -eu
cd "$(dirname "$0")/.."
git fetch -q origin gh-pages # no --depth: it would cut off the history that rollback.sh needs
for m in pad_ft_effb0_phoneaug ham_effb0_colab; do
  want=$(sed -n 's/.*"version": *"\([0-9a-f]*\)".*/\1/p' "public/models/$m.json" | head -1)
  tmp=$(mktemp)
  git show "FETCH_HEAD:models/$m.onnx" > "$tmp"
  got=$( (sha256sum "$tmp" 2>/dev/null || shasum -a 256 "$tmp") | cut -c1-12)
  if [ "$got" != "$want" ]; then
    rm -f "$tmp"
    echo "$m: the published file is version $got, but this source needs $want. Publish first, or make the file (README)."
    exit 1
  fi
  mv "$tmp" "public/models/$m.onnx"
  chmod 644 "public/models/$m.onnx"
  echo "$m $got"
done
