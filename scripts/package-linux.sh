#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
[[ $(uname -sm) == 'Linux x86_64' ]] || { echo '需要 Linux x86_64'; exit 1; }
version=$(bun -p 'require("./nsh.json").version')
out=.nsh/out
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
nsh package --target linux --out "$stage"
python3 scripts/package-notices.py "$stage/vadu"
# 手动下载和应用内更新使用同一份带许可声明的归档。
test -x "$stage/vadu/vadu"
test -s "$stage/vadu/nsh/bundle.nshc"
test -s "$stage/vadu/nsh/assets/nsh-updater.json"
test -s "$stage/vadu/assets/licenses/Rust-dependencies.txt"
mkdir -p "$out"
tar -czf "$out/vadu-linux-x86_64.tar.gz" -C "$stage" vadu
cp "$out/vadu-linux-x86_64.tar.gz" "$out/vadu-$version-linux-x86_64.tar.gz"
