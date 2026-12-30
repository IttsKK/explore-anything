#!/bin/sh
# Sets up Explore Anything for the ChatGPT and Claude desktop apps on a Mac, for someone without Node:
#   curl -fsSL <address>/install.sh | sh
# EXPLORE_ZIP says where the package is. Changes only ~/.explore-anything and the two apps' own settings.
set -eu
zip=${EXPLORE_ZIP:-https://github.com/IttsKK/explore-anything/releases/latest/download/explore-anything-for-chatgpt.zip}
home=${EXPLORE_HOME:-$HOME/.explore-anything}
[ "$(uname)" = Darwin ] || { echo "This line is for Macs. On Windows, use the download instead."; exit 1; }
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT

# 22.20 or later: one already here, or else its own copy from nodejs.org, checked against their list.
# (Not the one inside ChatGPT: Claude would stop working the day ChatGPT is deleted.)
good() { "$1" -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 20) ? 0 : 1)' 2>/dev/null; }
node=
for n in "$(command -v node || true)" /opt/homebrew/bin/node /usr/local/bin/node "$home/node/bin/node"; do
  if [ -n "$n" ] && [ -x "$n" ] && good "$n"; then node=$n; break; fi
done
if [ -z "$node" ]; then
  echo "Getting what it needs to run (about 50 MB)..."
  case $(uname -m) in arm64) arch=arm64 ;; *) arch=x64 ;; esac
  from=https://nodejs.org/dist/latest-v24.x
  curl -fsSL "$from/SHASUMS256.txt" -o "$work/sums"
  file=$(sed -n "s/.*  \(node-v[0-9.]*-darwin-$arch\.tar\.gz\)$/\1/p" "$work/sums")
  curl -fsSL "$from/$file" -o "$work/$file"
  (cd "$work" && grep "  $file\$" sums | shasum -a 256 -c - >/dev/null) || { echo "That download was damaged. Please try again."; exit 1; }
  rm -rf "$home/node"; mkdir -p "$home/node"
  tar -xzf "$work/$file" -C "$home/node" --strip-components 1
  node=$home/node/bin/node
fi

echo "Getting Explore Anything..."
curl -fsSL "$zip" -o "$work/package.zip"
unzip -q "$work/package.zip" -d "$work"
"$node" "$work/Explore Anything/node_modules/explore-anything/dist/cli.mjs" setup --browser --only chatgpt,claude -y </dev/null
